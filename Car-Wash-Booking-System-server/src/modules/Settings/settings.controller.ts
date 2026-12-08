import { Request } from "express";
import httpStatus from "http-status";
import catchAsync from "../../app/utils/catchAsync";
import sendResponse from "../../app/utils/sendResponse";
import { SettingsService } from "./settings.service";
import { AdminAuditLogService } from "./auditLog.service";
import { ActivityLogService } from "./activityLog.service";

const getAuditActor = (req: Request) => ({
  actorId: String(req.user?.userId ?? ""),
  actorEmail: req.user?.email,
  actorRole: req.activityActor?.role === "SUPER_ADMIN" ? "superadmin" : "admin",
  ip: req.ip,
  userAgent: req.get("user-agent"),
});

const getCompanyId = (companyId: unknown) => {
  if (typeof companyId === "string") return companyId;
  if (companyId && typeof companyId === "object" && "_id" in companyId) {
    return String(companyId._id);
  }
  return companyId ? String(companyId) : undefined;
};

const getPublicSettings = catchAsync(async (req, res) => {
  const settings = await SettingsService.getPublicSettings(
    typeof req.query.societyId === "string" ? req.query.societyId : undefined,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Application settings retrieved.",
    data: settings,
  });
});

const getMyAccess = catchAsync(async (req, res) => {
  const access = (req as Request & { supportMode?: boolean }).supportMode
    ? await SettingsService.getSupportModeAdminAccess()
    : await SettingsService.getMyAdminAccess(
        String(req.user?.userId ?? ""),
      );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Administrator access retrieved.",
    data: access,
  });
});

const listSocieties = catchAsync(async (req, res) => {
  const societies = await SettingsService.listSocieties(
    typeof req.query.companyId === "string" ? req.query.companyId : undefined,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Societies retrieved.",
    data: societies,
  });
});

const listRoles = catchAsync(async (_req, res) => {
  const roles = await SettingsService.listRoles();
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Administrator roles retrieved.",
    data: roles,
  });
});

const createRole = catchAsync(async (req, res) => {
  const role = await SettingsService.createRole(req.body);
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "ADMIN_ROLE_CREATED",
    targetType: "AdminRole",
    targetId: role._id,
    details: { name: role.name },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Administrator role created.",
    data: role,
  });
});

const updateRole = catchAsync(async (req, res) => {
  const role = await SettingsService.updateRole(req.params.id, req.body);
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "ADMIN_ROLE_UPDATED",
    targetType: "AdminRole",
    targetId: role._id,
    details: {
      name: role.name,
      isActive: role.isActive,
      changedFields: Object.keys(req.body),
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Administrator role updated.",
    data: role,
  });
});

const deleteRole = catchAsync(async (req, res) => {
  const role = await SettingsService.deleteRole(req.params.id);
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "ADMIN_ROLE_DELETED",
    targetType: "AdminRole",
    targetId: role._id,
    details: { name: role.name },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Administrator role deleted.",
    data: role,
  });
});

const listAdminUsers = catchAsync(async (req, res) => {
  const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
  const users = await SettingsService.listAdminUsers(
    hasPagination
      ? {
          page: Number(req.query.page ?? 1),
          limit: Number(req.query.limit ?? 25),
          search: typeof req.query.search === "string" ? req.query.search : undefined,
          sortBy: typeof req.query.sortBy === "string" ? req.query.sortBy : undefined,
          sortOrder: req.query.sortOrder === "desc" ? "desc" : "asc",
        }
      : undefined,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Administrator accounts retrieved.",
    data: users,
  });
});

const updateAdminAccount = catchAsync(async (req, res) => {
  const user = await SettingsService.updateAdminAccount(
    req.params.id,
    req.body,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "ADMIN_ACCOUNT_UPDATED",
    targetType: "Admin",
    targetId: req.params.id,
    companyId: getCompanyId(user?.companyId),
    details: { changedFields: Object.keys(req.body) },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Administrator account updated.",
    data: user,
  });
});

const assignAdminRole = catchAsync(async (req, res) => {
  const user = await SettingsService.assignAdminRole(
    req.params.id,
    req.body.adminRoleId,
    req.body.companyId,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "ADMIN_ROLE_ASSIGNED",
    targetType: "Admin",
    targetId: req.params.id,
    companyId: getCompanyId(user?.companyId),
    details: {
      adminRoleId: req.body.adminRoleId,
    },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Administrator access updated.",
    data: user,
  });
});

const updateAdminStatus = catchAsync(async (req, res) => {
  const user = await SettingsService.updateAdminStatus(
    req.params.id,
    req.body.status,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "ADMIN_STATUS_UPDATED",
    targetType: "Admin",
    targetId: req.params.id,
    companyId: getCompanyId(user?.companyId),
    details: { status: req.body.status },
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Administrator status updated.",
    data: user,
  });
});

const requestAdminPasswordReset = catchAsync(async (req, res) => {
  const result = await SettingsService.requestAdminPasswordReset(
    req.params.id,
  );
  await AdminAuditLogService.recordAdminAuditEvent({
    ...getAuditActor(req),
    action: "ADMIN_PASSWORD_RESET_REQUESTED",
    targetType: "Admin",
    targetId: req.params.id,
    companyId: result.companyId,
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: result.message,
    data: null,
  });
});

const getAdminAuditLogs = catchAsync(async (req, res) => {
  const logs = await AdminAuditLogService.getAdminAuditLogs({
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 50),
    sortBy: typeof req.query.sortBy === "string" ? req.query.sortBy : undefined,
    sortOrder: req.query.sortOrder === "asc" ? "asc" : "desc",
    companyId:
      typeof req.query.companyId === "string" ? req.query.companyId : undefined,
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Super Admin audit history retrieved.",
    data: logs,
  });
});

const getActivityLogs = catchAsync(async (req, res) => {
  const logs = await ActivityLogService.getActivityLogs({
    page: Number(req.query.page ?? 1),
    limit: Number(req.query.limit ?? 50),
    role: typeof req.query.role === "string" ? req.query.role : undefined,
    source: typeof req.query.source === "string" ? req.query.source : undefined,
    method: typeof req.query.method === "string" ? req.query.method : undefined,
    statusCode: req.query.statusCode
      ? Number(req.query.statusCode)
      : undefined,
    from: typeof req.query.from === "string" ? req.query.from : undefined,
    to: typeof req.query.to === "string" ? req.query.to : undefined,
    search: typeof req.query.search === "string" ? req.query.search : undefined,
    companyId:
      typeof req.query.companyId === "string" ? req.query.companyId : undefined,
    sortBy: typeof req.query.sortBy === "string" ? req.query.sortBy : undefined,
    sortOrder: req.query.sortOrder === "asc" ? "asc" : "desc",
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Platform user activity retrieved.",
    data: logs,
  });
});

const getConfig = catchAsync(async (req, res) => {
  const config = await SettingsService.getConfig(
    typeof req.query.societyId === "string" ? req.query.societyId : undefined,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Application configuration retrieved.",
    data: config,
  });
});

const updateConfig = catchAsync(async (req, res) => {
  const config = await SettingsService.updateConfig(
    req.body.societyId,
    req.body.settings,
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Application configuration updated.",
    data: config,
  });
});

const resetSocietyConfig = catchAsync(async (req, res) => {
  const config = await SettingsService.resetSocietyConfig(
    String(req.query.societyId),
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Society settings reset to global defaults.",
    data: config,
  });
});

export const SettingsController = {
  getPublicSettings,
  getMyAccess,
  listSocieties,
  listRoles,
  createRole,
  updateRole,
  deleteRole,
  listAdminUsers,
  updateAdminAccount,
  assignAdminRole,
  updateAdminStatus,
  requestAdminPasswordReset,
  getAdminAuditLogs,
  getActivityLogs,
  getConfig,
  updateConfig,
  resetSocietyConfig,
};
