import { Request } from "express";
import httpStatus from "http-status";
import catchAsync from "../../app/utils/catchAsync";
import sendResponse from "../../app/utils/sendResponse";
import { AdminAuditLogService } from "../Settings/auditLog.service";
import AppError from "../../app/errors/AppError";
import { CompanySaasService } from "./companySaas.service";
import { CompanyService } from "./company.service";
import { defaultCompanyFeatures } from "./saas.types";
import { Company } from "./company.model";
import { currentTenantContext } from "../../app/tenancy/tenantContext";
import { DataDeletionService } from "./dataDeletion.service";

const getAuditActor = (req: Request) => ({
  actorId: String(req.user?.userId ?? ""),
  actorEmail: req.user?.email,
  actorRole: "admin",
  ip: req.ip,
  userAgent: req.get("user-agent"),
});

const getReportFilters = (req: Request) => ({
  from: new Date(String(req.query.from)),
  to: new Date(String(req.query.to)),
  companyId:
    typeof req.query.companyId === "string" ? req.query.companyId : undefined,
});

const listCompanies = catchAsync(async (req, res) => {
  const listed = await CompanyService.listCompanies(req.query);
  const companies = Array.isArray(listed) ? listed : listed.result;
  const usage = await CompanySaasService.getCompanyUsage(
    companies.map((company) => String(company._id)),
  );
  const data = companies.map((company) => ({
    ...company,
    subscriptionStatus: company.subscriptionStatus ?? "UNASSIGNED",
    paymentStatus: company.paymentStatus ?? "UNPAID",
    subscriptionPrice: company.subscriptionPrice ?? 0,
    subscriptionCurrency: company.subscriptionCurrency ?? "INR",
    limits: {
      maxBookingsPerMonth: null,
      maxWorkers: null,
      maxSocieties: null,
      ...company.limits,
    },
    features: { ...defaultCompanyFeatures(), ...company.features },
    branding: {
      logoUrl: "",
      appName: "",
      supportEmail: "",
      supportPhone: "",
      customDomain: "",
      ...company.branding,
    },
    usage: usage[String(company._id)],
  }));
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Companies retrieved.",
    data,
    ...(!Array.isArray(listed) ? { meta: listed.meta } : {}),
  });
});

const getPlatformOverview = catchAsync(async (_req, res) => {
  const overview = await CompanyService.getPlatformOverview();
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Platform overview retrieved.",
    data: overview,
  });
});

const listActiveCompaniesForRegistration = catchAsync(async (_req, res) => {
  const companies = await CompanyService.listActiveCompaniesForRegistration();
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Companies available for registration retrieved.",
    data: companies,
  });
});

const createCompany = catchAsync(async (req, res) => {
  const company = await CompanyService.createCompany(
    req.body,
    String(req.user?.userId ?? ""),
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "COMPANY_CREATED",
    targetType: "Company",
    targetId: company._id,
    companyId: company._id,
    details: { name: company.name },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Company registered.",
    data: company,
  });
});

const updateCompanyStatus = catchAsync(async (req, res) => {
  const company = await CompanyService.updateCompanyStatus(
    req.params.id,
    req.body.status,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "COMPANY_STATUS_UPDATED",
    targetType: "Company",
    targetId: company._id,
    companyId: company._id,
    details: { status: company.status },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company status updated.",
    data: company,
  });
});

const listPlans = catchAsync(async (req, res) => {
  const listed = await CompanySaasService.listPlans(req.query);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Subscription plans retrieved.",
    data: Array.isArray(listed) ? listed : listed.result,
    ...(!Array.isArray(listed) ? { meta: listed.meta } : {}),
  });
});

const createPlan = catchAsync(async (req, res) => {
  const plan = await CompanySaasService.createPlan(req.body);
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "PLAN_CREATED",
    targetType: "PlatformPlan",
    targetId: plan._id,
    details: { name: plan.name, price: plan.price, currency: plan.currency },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Subscription plan created.",
    data: plan,
  });
});

const updatePlan = catchAsync(async (req, res) => {
  const plan = await CompanySaasService.updatePlan(req.params.id, req.body);
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "PLAN_UPDATED",
    targetType: "PlatformPlan",
    targetId: plan._id,
    details: { changedFields: Object.keys(req.body) },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Subscription plan updated.",
    data: plan,
  });
});

const updateSubscription = catchAsync(async (req, res) => {
  const company = await CompanySaasService.updateSubscription(
    req.params.id,
    req.body,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "COMPANY_SUBSCRIPTION_UPDATED",
    targetType: "Company",
    targetId: company._id,
    companyId: company._id,
    details: {
      planId: company.planId ? String(company.planId) : null,
      status: company.subscriptionStatus,
      paymentStatus: company.paymentStatus,
      renewalAt: company.subscriptionRenewalAt?.toISOString() ?? null,
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company subscription updated.",
    data: company,
  });
});

const updateCompanyFeatures = catchAsync(async (req, res) => {
  const company = await CompanySaasService.updateCompanyFeatures(
    req.params.id,
    req.body.features,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "COMPANY_FEATURES_UPDATED",
    targetType: "Company",
    targetId: company._id,
    companyId: company._id,
    details: { features: req.body.features },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company feature controls updated.",
    data: company,
  });
});

const updateCompanyBranding = catchAsync(async (req, res) => {
  const company = await CompanySaasService.updateCompanyBranding(
    req.params.id,
    req.body,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "COMPANY_BRANDING_UPDATED",
    targetType: "Company",
    targetId: company._id,
    companyId: company._id,
    details: { changedFields: Object.keys(req.body) },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company branding updated.",
    data: company,
  });
});

const getPublicBranding = catchAsync(async (req, res) => {
  const branding = await CompanySaasService.getPublicBranding(
    typeof req.query.companyId === "string" ? req.query.companyId : undefined,
    req.get("host") ?? "",
  );
  if (!branding) throw new AppError(httpStatus.NOT_FOUND, "Company not found.");
  sendResponse(res, {
    success: true,
    statusCode: branding ? httpStatus.OK : httpStatus.NOT_FOUND,
    message: "Company branding retrieved.",
    data: branding,
  });
});

const getMyFeatures = catchAsync(async (_req, res) => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Company feature access is unavailable.",
    );
  }
  const company = await Company.findById(companyId).select("features").lean();
  if (!company) throw new AppError(httpStatus.NOT_FOUND, "Company not found.");

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company features retrieved.",
    data: {
      features: { ...defaultCompanyFeatures(), ...company.features },
    },
  });
});

const getMyCompany = catchAsync(async (_req, res) => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Company details are unavailable.",
    );
  }
  const company = await Company.findById(companyId)
    .select("_id name email phone address city state pincode status createdAt")
    .lean();
  if (!company) throw new AppError(httpStatus.NOT_FOUND, "Company not found.");

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company details retrieved.",
    data: company,
  });
});

const getCompanyReports = catchAsync(async (req, res) => {
  const { from, to, companyId } = getReportFilters(req);
  const rows = await CompanySaasService.getCompanyReports({
    from,
    to,
    companyId,
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company report retrieved.",
    data: { from, to, rows },
  });
});

const exportCompanyReports = catchAsync(async (req, res) => {
  const { from, to, companyId } = getReportFilters(req);
  const rows = await CompanySaasService.getCompanyReports({
    from,
    to,
    companyId,
  });
  const csv = CompanySaasService.reportsToCsv(rows, from, to);
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "COMPANY_REPORT_EXPORTED",
    targetType: "Company",
    ...(companyId ? { targetId: companyId, companyId } : {}),
    details: { from: from.toISOString(), to: to.toISOString(), companyCount: rows.length },
  });
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="company-report-${from.toISOString().slice(0, 10)}-${to.toISOString().slice(0, 10)}.csv"`,
  );
  res.status(httpStatus.OK).send(csv);
});

const importCompanyData = catchAsync(async (req, res) => {
  const result = await CompanySaasService.importRows(
    req.params.id,
    String(req.user?.userId ?? ""),
    req.params.type as "customers" | "vehicles" | "services" | "workers",
    req.body.rows,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "COMPANY_DATA_IMPORTED",
    targetType: "Company",
    targetId: req.params.id,
    companyId: req.params.id,
    details: {
      type: result.type,
      total: result.total,
      created: result.created,
      failed: result.failed,
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company data import finished.",
    data: result,
  });
});

const startSupportSession = catchAsync(async (req, res) => {
  const session = await CompanySaasService.startSupportSession(
    String(req.user?.userId ?? ""),
    req.params.id,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "SUPPORT_SESSION_STARTED",
    targetType: "Company",
    targetId: session.company._id,
    companyId: session.company._id,
    details: {
      sessionId: session.id,
      supportRequestId: req.params.id,
      requestedPage: session.requestedPage,
      accessLevel: session.accessLevel,
      expiresAt: session.expiresAt.toISOString(),
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Temporary isolated company support session started.",
    data: session,
  });
});

const createSupportRequest = catchAsync(async (req, res) => {
  if (req.user?.role !== "admin") {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Only a company Admin can request Super Admin support.",
    );
  }
  const supportRequest = await CompanySaasService.createSupportRequest(
    String(req.user.userId ?? ""),
    req.body,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "SUPPORT_REQUEST_CREATED",
    targetType: "Company",
    targetId: supportRequest.companyId,
    companyId: supportRequest.companyId,
    details: {
      requestId: String(supportRequest._id),
      requestedPage: supportRequest.requestedPage,
      accessLevel: supportRequest.accessLevel,
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Support request sent to the Super Admin.",
    data: supportRequest,
  });
});

const listMySupportRequests = catchAsync(async (req, res) => {
  const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
  const requests = await CompanySaasService.listMySupportRequests(
    hasPagination
      ? {
          page: Number(req.query.page ?? 1),
          limit: Number(req.query.limit ?? 25),
          sortBy: typeof req.query.sortBy === "string" ? req.query.sortBy : undefined,
          sortOrder: req.query.sortOrder === "asc" ? "asc" : "desc",
        }
      : undefined,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Your company support requests retrieved.",
    data: requests,
  });
});

const closeMySupportRequest = catchAsync(async (req, res) => {
  if (req.user?.role !== "admin") {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Only a company Admin can revoke a support request.",
    );
  }
  const supportRequest = await CompanySaasService.closeMySupportRequest(
    String(req.user.userId ?? ""),
    req.params.id,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "SUPPORT_REQUEST_CLOSED",
    targetType: "Company",
    targetId: supportRequest.companyId,
    companyId: supportRequest.companyId,
    details: { requestId: String(supportRequest._id), revokedByAdmin: true },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Support access revoked by the company Admin.",
    data: supportRequest,
  });
});

const reopenMySupportRequest = catchAsync(async (req, res) => {
  if (req.user?.role !== "admin") {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Only a company Admin can reopen a support request.",
    );
  }
  const supportRequest = await CompanySaasService.reopenMySupportRequest(
    String(req.user.userId ?? ""),
    req.params.id,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "SUPPORT_REQUEST_REOPENED",
    targetType: "Company",
    targetId: supportRequest.companyId,
    companyId: supportRequest.companyId,
    details: { requestId: String(supportRequest._id) },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Support ticket reopened.",
    data: supportRequest,
  });
});

const listSupportRequests = catchAsync(async (req, res) => {
  const requests = await CompanySaasService.listSupportRequests(
    typeof req.query.status === "string"
      ? req.query.status as
          | "OPEN"
          | "IN_PROGRESS"
          | "RESOLVED"
          | "CLOSED"
      : undefined,
    req.query.page !== undefined || req.query.limit !== undefined
      ? {
          page: Number(req.query.page ?? 1),
          limit: Number(req.query.limit ?? 25),
          sortBy: typeof req.query.sortBy === "string" ? req.query.sortBy : undefined,
          sortOrder: req.query.sortOrder === "asc" ? "asc" : "desc",
        }
      : undefined,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company support requests retrieved.",
    data: requests,
  });
});

const resolveSupportRequest = catchAsync(async (req, res) => {
  const supportRequest = await CompanySaasService.resolveSupportRequest(
    req.params.id,
    String(req.user?.userId ?? ""),
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    actorRole: "super-admin",
    action: "SUPPORT_REQUEST_RESOLVED",
    targetType: "Company",
    targetId: supportRequest.companyId,
    companyId: supportRequest.companyId,
    details: { requestId: String(supportRequest._id) },
  });

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Company support request resolved.",
    data: supportRequest,
  });
});

const createDataDeletionRequest = catchAsync(async (req, res) => {
  if (req.user?.role !== "admin") {
    throw new AppError(httpStatus.FORBIDDEN, "Only a company Admin can request deletion.");
  }
  const request = await DataDeletionService.createRequest(
    String(req.user.userId ?? ""),
    req.body,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "DATA_DELETION_REQUEST_CREATED",
    targetType: "Company",
    targetId: request.companyId,
    companyId: request.companyId,
    details: {
      requestId: String(request._id),
      deletionTargetType: request.targetType,
      deletionTargetId: String(request.targetId),
      recordLabel: request.recordLabel,
      reason: request.reason,
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Deletion request sent to the Super Admin.",
    data: request,
  });
});

const listMyDataDeletionRequests = catchAsync(async (req, res) => {
  const result = await DataDeletionService.listMyRequests({
    status: typeof req.query.status === "string"
      ? req.query.status as "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED"
      : undefined,
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 25),
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Your data deletion requests retrieved.",
    data: result,
  });
});

const cancelMyDataDeletionRequest = catchAsync(async (req, res) => {
  const request = await DataDeletionService.cancelMyRequest(
    String(req.user?.userId ?? ""),
    req.params.id,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "DATA_DELETION_REQUEST_CANCELLED",
    targetType: "Company",
    targetId: request.companyId,
    companyId: request.companyId,
    details: {
      requestId: String(request._id),
      deletionTargetType: request.targetType,
      deletionTargetId: String(request.targetId),
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Deletion request cancelled.",
    data: request,
  });
});

const listDataDeletionRequests = catchAsync(async (req, res) => {
  const result = await DataDeletionService.listRequests({
    status: typeof req.query.status === "string"
      ? req.query.status as "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED"
      : undefined,
    companyId: typeof req.query.companyId === "string" ? req.query.companyId : undefined,
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 25),
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Data deletion requests retrieved.",
    data: result,
  });
});

const approveDataDeletionRequest = catchAsync(async (req, res) => {
  const request = await DataDeletionService.approveRequest(
    String(req.user?.userId ?? ""),
    req.params.id,
    typeof req.body.reviewNote === "string" ? req.body.reviewNote : "",
    req.body.cascade === true,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    actorId: String(req.user?.userId ?? ""),
    actorEmail: req.user?.email,
    actorRole: "super-admin",
    ip: req.ip,
    userAgent: req.get("user-agent"),
    action: "DATA_DELETION_APPROVED",
    targetType: "Company",
    targetId: request.companyId,
    companyId: request.companyId,
    details: {
      requestId: String(request._id),
      deletionTargetType: request.targetType,
      deletionTargetId: String(request.targetId),
      recordLabel: request.recordLabel,
      softDeleted: true,
      cascadeApproved: request.cascadeApproved,
      cascadeChildCount: request.cascadeTargets.length,
      cascadeTargets: request.cascadeTargets,
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Data record soft deleted.",
    data: request,
  });
});

const rejectDataDeletionRequest = catchAsync(async (req, res) => {
  const request = await DataDeletionService.rejectRequest(
    String(req.user?.userId ?? ""),
    req.params.id,
    typeof req.body.reviewNote === "string" ? req.body.reviewNote : "",
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    actorId: String(req.user?.userId ?? ""),
    actorEmail: req.user?.email,
    actorRole: "super-admin",
    ip: req.ip,
    userAgent: req.get("user-agent"),
    action: "DATA_DELETION_REQUEST_REJECTED",
    targetType: "Company",
    targetId: request.companyId,
    companyId: request.companyId,
    details: {
      requestId: String(request._id),
      deletionTargetType: request.targetType,
      deletionTargetId: String(request.targetId),
      reviewNote: request.reviewNote,
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Deletion request rejected.",
    data: request,
  });
});

const endSupportSession = catchAsync(async (req, res) => {
  const sessionId = (req as Request & { supportSessionId?: string }).supportSessionId;
  if (!sessionId) {
    throw new AppError(httpStatus.FORBIDDEN, "Support session context is missing.");
  }
  const session = await CompanySaasService.endSupportSession(
    sessionId,
    String(req.user?.userId ?? ""),
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "SUPPORT_SESSION_ENDED",
    targetType: "Company",
    targetId: session.companyId,
    companyId: session.companyId,
    details: { sessionId: String(session._id) },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Support session ended.",
    data: null,
  });
});

export const CompanyController = {
  listCompanies,
  getPlatformOverview,
  listActiveCompaniesForRegistration,
  createCompany,
  updateCompanyStatus,
  listPlans,
  createPlan,
  updatePlan,
  updateSubscription,
  updateCompanyFeatures,
  updateCompanyBranding,
  getPublicBranding,
  getMyFeatures,
  getMyCompany,
  getCompanyReports,
  exportCompanyReports,
  importCompanyData,
  startSupportSession,
  createSupportRequest,
  listMySupportRequests,
  closeMySupportRequest,
  reopenMySupportRequest,
  listSupportRequests,
  resolveSupportRequest,
  endSupportSession,
  createDataDeletionRequest,
  listMyDataDeletionRequests,
  cancelMyDataDeletionRequest,
  listDataDeletionRequests,
  approveDataDeletionRequest,
  rejectDataDeletionRequest,
};
