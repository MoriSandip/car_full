import { NextFunction, Request, Response } from 'express';
import httpStatus from 'http-status';
import jwt, { JwtPayload } from 'jsonwebtoken';

import config from '../config';
import AppError from '../errors/AppError';
import catchAsync from '../utils/catchAsync';
import { User } from '../../modules/Auth/auth.model';
import { USER_ROLE } from '../../modules/Auth/auth.constant';
import { Worker } from '../../modules/Worker/worker.model';
import { Customer } from '../../modules/Customer/customer.model';
import { AdminRole } from '../../modules/Settings/adminRole.model';
import { Company } from '../../modules/Company/company.model';
import { CompanySaasService } from '../../modules/Company/companySaas.service';
import { runWithTenantContext } from '../tenancy/tenantContext';
import { AdminAuditLogService } from '../../modules/Settings/auditLog.service';
import { Society } from '../../modules/Society/society.model';
import {
  adminPermissionForPath,
  companyFeatureForPath,
  isSuperAdminPlatformRequest,
  isSuperAdminOnlyRequest,
} from '../../modules/Settings/settings.constants';

const assertCompanyAccess = (
  company: {
    features?: Record<string, boolean>;
    planId?: unknown;
    subscriptionStatus?: string;
    paymentStatus?: string;
    subscriptionRenewalAt?: Date | null;
  },
  req: Request,
  supportMode = false,
) => {
  const feature = companyFeatureForPath(req.originalUrl);
  if (feature && company.features?.[feature] === false) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      `The ${feature} module is disabled for this company.`,
    );
  }
  if (supportMode || req.method === 'GET' || !company.planId) return;

  const expired =
    company.subscriptionRenewalAt &&
    company.subscriptionRenewalAt.getTime() < Date.now();
  if (
    ['PAST_DUE', 'SUSPENDED', 'CANCELLED', 'UNASSIGNED'].includes(
      String(company.subscriptionStatus ?? ''),
    ) ||
    company.paymentStatus === 'OVERDUE' ||
    expired
  ) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      'The company subscription is inactive or expired. Contact a Super Admin.',
    );
  }
};

const auth = (...requiredRoles: string[]) => {
  return catchAsync(
    async (req: Request, res: Response, next: NextFunction) => {
      const supportRequest = req as Request & {
        supportMode?: boolean;
        supportSessionId?: string;
      };
      if (supportRequest.supportMode && supportRequest.supportSessionId) {
        if (requiredRoles.length > 0 && !requiredRoles.includes("admin")) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            "Support sessions can only access administrator read views.",
          );
        }
        return next();
      }

      const authorization = req.headers.authorization;

      if (!authorization) {
        throw new AppError(
          httpStatus.UNAUTHORIZED,
          'You are not authorized!',
        );
      }

      const token = authorization.replace(/^Bearer\s+/i, '').trim();

      let decoded: JwtPayload;

      try {
        const payload = jwt.verify(
          token,
          config.jwt_access_secret as string,
        );

        if (typeof payload === 'string') {
          throw new Error('Invalid JWT payload');
        }

        decoded = payload as JwtPayload;
      } catch {
        throw new AppError(
          httpStatus.UNAUTHORIZED,
          'Invalid or expired access token!',
        );
      }

      const role = String(decoded.role ?? '');

      // Validate required roles for the route.
      if (
        requiredRoles.length > 0 &&
        !requiredRoles.includes(role) &&
        !(role === USER_ROLE.superadmin && requiredRoles.includes(USER_ROLE.admin))
      ) {
        throw new AppError(
          httpStatus.FORBIDDEN,
          'You are not authorized for this resource!',
        );
      }

      // WORKER authentication.
      if (role === 'WORKER') {
        if (req.get('x-support-session')) {
          throw new AppError(httpStatus.FORBIDDEN, 'Support sessions require a Super Admin account.');
        }
        if (!decoded.sub) {
          throw new AppError(
            httpStatus.UNAUTHORIZED,
            'Worker ID missing from access token!',
          );
        }

        const worker = await Worker.findById(decoded.sub);

        if (!worker) {
          throw new AppError(
            httpStatus.UNAUTHORIZED,
            'Worker account not found!',
          );
        }
        req.activityActor = {
          id: String(worker._id),
          name: worker.name,
          email: worker.email,
          role: 'WORKER',
          companyId: String(worker.companyId ?? ''),
        };

        if (worker.status !== 'ACTIVE') {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Worker account is inactive!',
          );
        }
        const societyIds = worker.societyIds ?? [];
        if (societyIds.length === 0) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Worker is not assigned to a society.',
          );
        }
        const company = await Company.findOne({
          _id: worker.companyId,
          status: 'ACTIVE',
        }).select('_id features planId subscriptionStatus paymentStatus subscriptionRenewalAt');
        if (!company) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Worker company is inactive or unavailable.',
          );
        }
        assertCompanyAccess(company, req);
        const validSocietyIds = await Society.distinct('_id', {
          _id: { $in: societyIds },
          companyId: company._id,
          isDeleted: { $ne: true },
        });
        if (validSocietyIds.length === 0) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Worker has no active society assignment. Contact an administrator.',
          );
        }

        (req as any).user = decoded;
        (req as any).worker = worker;

        return runWithTenantContext(
          { companyId: company._id, societyIds: validSocietyIds },
          () => next(),
        );
      }

      // CUSTOMER authentication.
      if (role === 'CUSTOMER') {
        if (req.get('x-support-session')) {
          throw new AppError(httpStatus.FORBIDDEN, 'Support sessions require a Super Admin account.');
        }
        if (!decoded.sub) {
          throw new AppError(
            httpStatus.UNAUTHORIZED,
            'Customer ID missing from access token!',
          );
        }

        const customer = await Customer.findById(decoded.sub);

        if (!customer) {
          throw new AppError(
            httpStatus.UNAUTHORIZED,
            'Customer account not found!',
          );
        }
        req.activityActor = {
          id: String(customer._id),
          name: customer.name,
          email: customer.email,
          role: 'CUSTOMER',
          companyId: String(customer.companyId ?? ''),
        };

        if (customer.status !== 'ACTIVE') {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Customer account is inactive!',
          );
        }
        const company = await Company.findOne({
          _id: customer.companyId,
          status: 'ACTIVE',
        }).select('_id features planId subscriptionStatus paymentStatus subscriptionRenewalAt');
        if (!company) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Customer company is inactive or unavailable.',
          );
        }
        assertCompanyAccess(company, req);

        (req as any).user = decoded;
        (req as any).customer = customer;

        return runWithTenantContext({ companyId: company._id }, () => next());
      }

      // Existing Admin/User authentication.
      if (
        role !== USER_ROLE.admin &&
        role !== USER_ROLE.superadmin &&
        role !== USER_ROLE.user
      ) {
        throw new AppError(
          httpStatus.UNAUTHORIZED,
          'Invalid user role!',
        );
      }

      if (!decoded.userId) {
        throw new AppError(
          httpStatus.UNAUTHORIZED,
          'User ID missing from access token!',
        );
      }

      const user = await User.findById(decoded.userId);

      if (!user) {
        throw new AppError(
          httpStatus.NOT_FOUND,
          'This user is not found!',
        );
      }

      req.activityActor = {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role:
          user.role === USER_ROLE.superadmin
            ? 'SUPER_ADMIN'
            : user.role === USER_ROLE.admin
              ? 'ADMIN'
              : 'USER',
        companyId: String(user.companyId ?? ''),
      };

      if (user.isDeleted) {
        throw new AppError(
          httpStatus.FORBIDDEN,
          'This user is deleted!',
        );
      }

      if (['blocked', 'block'].includes(String(user.userStatus))) {
        throw new AppError(
          httpStatus.FORBIDDEN,
          'This user is blocked!',
        );
      }

      if (user.role !== role) {
        throw new AppError(
          httpStatus.FORBIDDEN,
          'Your permissions have changed. Please sign in again.',
        );
      }
      if (
        (role === USER_ROLE.admin || role === USER_ROLE.superadmin) &&
        Number(decoded.sessionVersion ?? 0) !== Number(user.sessionVersion ?? 0)
      ) {
        throw new AppError(
          httpStatus.UNAUTHORIZED,
          'Your session has been revoked. Please sign in again.',
        );
      }

      const supportToken = req.get('x-support-session');
      if (supportToken) {
        if (role !== USER_ROLE.superadmin) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Only a Super Admin can use a support session.',
          );
        }
        const requestPath = req.originalUrl.split('?')[0].replace(/^\/api\/v\d+/, '');
        const isExitRequest =
          req.method === 'POST' &&
          requestPath === '/companies/support-sessions/exit';
        const supportSession = await CompanySaasService.findSupportSession(
          supportToken,
          String(user._id),
          isExitRequest,
        );
        if (!supportSession) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Support session is invalid, expired, or has ended.',
          );
        }
        req.user = decoded;
        supportRequest.supportMode = true;
        supportRequest.supportSessionId = String(supportSession._id);
        req.activityActor = {
          ...req.activityActor,
          companyId: String(supportSession.companyId),
        };

        if (isExitRequest) {
          return runWithTenantContext(
            { companyId: supportSession.companyId, supportMode: true },
            () => next(),
          );
        }

        const platformAdministration =
          isSuperAdminOnlyRequest(req.method, req.originalUrl, req.body);
        const supportCompany =
          req.method === 'GET' && !platformAdministration
            ? await Company.findById(supportSession.companyId).select('features')
            : null;
        const feature = companyFeatureForPath(req.originalUrl);
        const featureAllowed =
          !feature || supportCompany?.features?.[feature] !== false;
        const supportReadAllowed =
          req.method === 'GET' &&
          !platformAdministration &&
          Boolean(supportCompany) &&
          featureAllowed;

        await AdminAuditLogService.recordAdminAuditEvent({
          actorId: user._id,
          actorEmail: user.email,
          actorRole: 'admin',
          action: 'SUPPORT_SESSION_READ',
          targetType: 'Company',
          targetId: supportSession.companyId,
          companyId: supportSession.companyId,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          details: {
            method: req.method,
            path: requestPath,
            allowed: supportReadAllowed,
          },
        });
        if (
          req.method !== 'GET' ||
          platformAdministration
        ) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Support sessions are read-only and cannot access platform administration.',
          );
        }
        if (!supportCompany) {
          throw new AppError(httpStatus.NOT_FOUND, 'Support company was not found.');
        }
        assertCompanyAccess(supportCompany, req, true);
        return runWithTenantContext(
          { companyId: supportSession.companyId, supportMode: true },
          () => next(),
        );
      }

      let tenantContext: {
        companyId?: import('mongoose').Types.ObjectId;
        societyIds?: import('mongoose').Types.ObjectId[];
        isSuperAdmin?: boolean;
      } = {};
      if (role === USER_ROLE.admin || role === USER_ROLE.superadmin) {
        const isSuperAdmin = role === USER_ROLE.superadmin;
        tenantContext = { isSuperAdmin };
        const requestPath = req.originalUrl
          .split('?')[0]
          .replace(/^\/api\/v\d+/, '');
        if (
          isSuperAdmin &&
          !isSuperAdminPlatformRequest(
            req.method,
            req.originalUrl,
            req.body,
          )
        ) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Super Admin accounts are limited to platform and company administration.',
          );
        }
        if (!isSuperAdmin) {
          const assignedSocietyIds = user.societyIds ?? [];
          const canBootstrapSociety =
            req.method === 'POST' &&
            requestPath === '/societies' &&
            assignedSocietyIds.length === 0;
          if (!user.companyId) {
            throw new AppError(
              httpStatus.FORBIDDEN,
              'Administrator account is not assigned to a company.',
            );
          }
          const company = await Company.findOne({
            _id: user.companyId,
            status: 'ACTIVE',
          }).select('_id features planId subscriptionStatus paymentStatus subscriptionRenewalAt');
          if (!company) {
            throw new AppError(
              httpStatus.FORBIDDEN,
              'Administrator company is inactive or unavailable.',
            );
          }
          assertCompanyAccess(company, req);
          tenantContext.companyId = company._id;
          if (
            !(req.method === 'GET' && requestPath === '/settings/me/access') &&
            !canBootstrapSociety
          ) {
            if (assignedSocietyIds.length === 0) {
              throw new AppError(
                httpStatus.FORBIDDEN,
                'Administrator account is not assigned to a society.',
              );
            }
            const validSocietyIds = await Society.distinct('_id', {
              _id: { $in: assignedSocietyIds },
              companyId: company._id,
              isDeleted: { $ne: true },
            });
            if (validSocietyIds.length === 0) {
              throw new AppError(
                httpStatus.FORBIDDEN,
                'Administrator has no active society assignment. Contact a Super Admin.',
              );
            }
            tenantContext.societyIds = validSocietyIds;
          }
        }
        const isActivityPageView =
          req.method === 'POST' && requestPath === '/activity/page-view';
        if (isSuperAdminOnlyRequest(req.method, req.originalUrl, req.body)) {
          if (!isSuperAdmin) {
            throw new AppError(
              httpStatus.FORBIDDEN,
              'Only a Super Admin can manage administrator roles and access.',
            );
          }
        } else if (
          !isActivityPageView &&
          (req.method !== 'GET' ||
            !req.originalUrl.split('?')[0].endsWith('/settings/me/access'))
        ) {
          if (!isSuperAdmin) {
            const adminRole = await AdminRole.findOne({
              _id: user.adminRoleId,
              isActive: true,
            }).select('permissions');
            if (!adminRole) {
              throw new AppError(
                httpStatus.FORBIDDEN,
                'Your administrator role is inactive. Contact a Super Admin.',
              );
            }
            const module = adminPermissionForPath(req.originalUrl);
            const permission = module
              ? adminRole.permissions?.[module]
              : undefined;
            const allowed =
              req.method === 'GET'
                ? permission?.view || permission?.manage
                : permission?.manage;
            if (!allowed) {
              throw new AppError(
                httpStatus.FORBIDDEN,
                'Your administrator role does not allow this action.',
              );
            }
          }
          const requestPath = req.originalUrl.split('?')[0].replace(/^\/api\/v\d+/, '');
          const updateBody =
            typeof req.body === 'object' && req.body !== null
              ? (req.body as Record<string, unknown>)
              : undefined;
          const changesSuperAdminState =
            requestPath.startsWith('/user/') &&
            req.method === 'PATCH' &&
            ((typeof updateBody?.role === 'string' &&
              updateBody.role !== USER_ROLE.superadmin) ||
              ['blocked', 'block'].includes(String(updateBody?.userStatus)));
          if (changesSuperAdminState) {
            const targetUserId = requestPath.split('/').pop();
            const target = targetUserId
              ? await User.findById(targetUserId).select('role adminRoleId')
              : null;
            if (target?.role === USER_ROLE.superadmin) {
              if (!isSuperAdmin) {
                throw new AppError(
                  httpStatus.FORBIDDEN,
                  'Only a Super Admin can change a Super Admin account.',
                );
              }
              const otherActiveSuperAdmins = await User.countDocuments({
                _id: { $ne: target._id },
                role: USER_ROLE.superadmin,
                isDeleted: { $ne: true },
                userStatus: { $nin: ['blocked', 'block'] },
              });
              if (otherActiveSuperAdmins === 0) {
                throw new AppError(
                  httpStatus.CONFLICT,
                  'At least one active Super Admin must remain in the system.',
                );
              }
            }
          }
        }
      }

      (req as any).user = decoded;

      return runWithTenantContext(tenantContext, () => next());
    },
  );
};

export default auth;
