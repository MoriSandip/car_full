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
import { SuperAdminSession } from '../../modules/Auth/superAdminSession.model';
import { isSuperAdminSessionActive } from '../../modules/Auth/superAdminSession.utils';
import {
  adminPermissionsForPath,
  companyFeaturesForPath,
  isCompanySelfServiceEndpoint,
  isSuperAdminPlatformRequest,
  isSuperAdminOnlyRequest,
  isSupportPageRequestAllowed,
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
  role = '',
) => {
  if (!supportMode) {
    const disabledFeature = companyFeaturesForPath(
      req.originalUrl,
      req.method,
      req.body,
      role,
    ).find(
      (feature) => company.features?.[feature] === false,
    );
    if (disabledFeature) {
      throw new AppError(
        httpStatus.FORBIDDEN,
        `The ${disabledFeature} module is disabled for this company.`,
      );
    }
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
        supportPage?: string;
      };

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
        if (
          Number(decoded.sessionVersion ?? 0) !==
          Number(worker.sessionVersion ?? 0)
        ) {
          throw new AppError(
            httpStatus.UNAUTHORIZED,
            'Your session has been revoked. Please sign in again.',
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
        assertCompanyAccess(company, req, false, role);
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
        const now = new Date();
        await Worker.updateOne(
          {
            _id: worker._id,
            $or: [
              { lastActiveAt: null },
              { lastActiveAt: { $lt: new Date(now.getTime() - 5 * 60 * 1000) } },
            ],
          },
          { $set: { lastActiveAt: now } },
        );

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
        if (
          Number(decoded.sessionVersion ?? 0) !==
          Number(customer.sessionVersion ?? 0)
        ) {
          throw new AppError(
            httpStatus.UNAUTHORIZED,
            'Your session has been revoked. Please sign in again.',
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
        assertCompanyAccess(company, req, false, role);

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

      if (role === USER_ROLE.superadmin) {
        const sessionId =
          typeof decoded.sessionId === 'string' ? decoded.sessionId : '';
        if (!sessionId) {
          throw new AppError(
            httpStatus.UNAUTHORIZED,
            'Please sign in again to activate session management.',
          );
        }
        const now = new Date();
        const session = await SuperAdminSession.findOne({
          _id: sessionId,
          userId: user._id,
          sessionVersion: user.sessionVersion ?? 0,
        }).select('expiresAt revokedAt lastSeenAt');
        if (!session || !isSuperAdminSessionActive(session, now)) {
          throw new AppError(
            httpStatus.UNAUTHORIZED,
            'This session has ended. Please sign in again.',
          );
        }
        if (session.lastSeenAt.getTime() < now.getTime() - 5 * 60 * 1000) {
          await SuperAdminSession.updateOne(
            {
              _id: sessionId,
              userId: user._id,
              revokedAt: null,
              lastSeenAt: { $lt: new Date(now.getTime() - 5 * 60 * 1000) },
            },
            { $set: { lastSeenAt: now } },
          );
        }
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
          isExitRequest,
        );
        if (!supportSession) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Support session is invalid, expired, or has ended.',
          );
        }
        req.user = { ...decoded, role: USER_ROLE.admin };
        supportRequest.supportMode = true;
        supportRequest.supportSessionId = String(supportSession._id);
        supportRequest.supportPage = supportSession.requestedPage;
        req.activityActor = {
          ...req.activityActor,
          companyId: String(supportSession.companyId),
        };

        if (isExitRequest) {
          return runWithTenantContext(
            {
              companyId: supportSession.companyId,
              supportMode: true,
              supportSessionId: supportSession._id,
            },
            () => next(),
          );
        }

        const platformAdministration =
          isSuperAdminOnlyRequest(req.method, req.originalUrl, req.body) &&
          !requestPath.startsWith('/settings/roles');
        const supportCompany =
          !platformAdministration
            ? await Company.findById(supportSession.companyId).select('features')
            : null;

        await AdminAuditLogService.recordAdminAuditEvent({
          actorId: user._id,
          actorEmail: user.email,
          actorRole: 'super-admin',
          action: 'SUPPORT_SESSION_ACTION',
          targetType: 'Company',
          targetId: supportSession.companyId,
          companyId: supportSession.companyId,
          ip: req.ip,
          userAgent: req.get('user-agent'),
          details: {
            method: req.method,
            path: requestPath,
            allowed: !platformAdministration && Boolean(supportCompany),
          },
        });
        if (platformAdministration) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            'Company support sessions cannot access platform administration.',
          );
        }
        if (
          !isSupportPageRequestAllowed(
            supportSession.requestedPage,
            supportSession.accessLevel,
            req.method,
            requestPath,
          )
        ) {
          throw new AppError(
            httpStatus.FORBIDDEN,
            supportSession.accessLevel === 'VIEW'
              ? 'This support ticket grants view-only access.'
              : 'This support ticket does not grant access to this company page.',
          );
        }
        if (!supportCompany) {
          throw new AppError(httpStatus.NOT_FOUND, 'Support company was not found.');
        }
        assertCompanyAccess(supportCompany, req, true, role);
        return runWithTenantContext(
          {
            companyId: supportSession.companyId,
            supportMode: true,
            supportSessionId: supportSession._id,
            supportPage: supportSession.requestedPage,
            supportEditAllowed: supportSession.accessLevel === 'EDIT',
          },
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
        const isCompanySelfServiceRequest = isCompanySelfServiceEndpoint(
          req.method,
          requestPath,
        );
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
          assertCompanyAccess(company, req, false, role);
          tenantContext.companyId = company._id;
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
          !isCompanySelfServiceRequest &&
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
            const modules = adminPermissionsForPath(
              req.originalUrl,
              req.method,
            );
            const allowed = modules.some((module) => {
              const permission = adminRole.permissions?.[module];
              return req.method === 'GET'
                ? permission?.view || permission?.manage
                : permission?.manage;
            });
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
