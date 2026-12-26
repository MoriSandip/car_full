import { Types } from "mongoose";
import AppError from "../../app/errors/AppError";
import { User } from "../Auth/auth.model";
import { Society } from "../Society/society.model";
import { AdminRole } from "./adminRole.model";
import { AppSettingsRecord } from "./appSettings.model";
import { Company } from "../Company/company.model";
import { PasswordResetService } from "../Auth/passwordReset.service";
import { currentTenantContext } from "../../app/tenancy/tenantContext";
import {
  ADMIN_PERMISSION_MODULES,
  AdminPermissions,
  AppSettings,
  AppSettingsPatch,
  DEFAULT_APP_SETTINGS,
  emptyAdminPermissions,
  superAdminPermissions,
  SUPPORTABLE_ADMIN_PAGES,
  supportModeAdminPermissions,
} from "./settings.constants";
import {
  companyFeaturesWithDefaults,
  type CompanyFeatures,
} from "../Company/saas.types";

const isSettingsEmpty = (settings: AppSettingsPatch) =>
  Object.keys(settings.general ?? {}).length === 0 &&
  Object.keys(settings.booking ?? {}).length === 0 &&
  Object.keys(settings.operations ?? {}).length === 0;

const mergeSettings = (
  base: AppSettings,
  patch?: AppSettingsPatch,
): AppSettings => ({
  general: { ...base.general, ...patch?.general },
  booking: { ...base.booking, ...patch?.booking },
  operations: { ...base.operations, ...patch?.operations },
});

const globalSettingsScopeKey = () => {
  const context = currentTenantContext();
  return context?.companyId
    ? `company:${context.companyId}:global`
    : "platform:global";
};

const getGlobalSettings = async () => {
  const scopeKey = globalSettingsScopeKey();
  const companyId = currentTenantContext()?.companyId ?? null;
  const record = await AppSettingsRecord.findOneAndUpdate(
    { scopeKey },
    {
      $setOnInsert: {
        scopeKey,
        societyId: null,
        companyId,
        settings: DEFAULT_APP_SETTINGS,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  return mergeSettings(DEFAULT_APP_SETTINGS, record.settings);
};

const assertActiveSociety = async (societyId: string) => {
  if (!Types.ObjectId.isValid(societyId)) {
    throw new AppError(400, "A valid societyId is required.");
  }
  const society = await Society.findOne({
    _id: societyId,
    isDeleted: false,
  }).select("_id companyId");
  if (!society) throw new AppError(404, "Society not found.");
  return society;
};

const getConfig = async (societyId?: string) => {
  const global = await getGlobalSettings();
  if (!societyId) {
    return { global, societyOverride: null, effective: global };
  }

  const society = await assertActiveSociety(societyId);
  const override = await AppSettingsRecord.findOne({
    scopeKey: `company:${society.companyId}:society:${societyId}`,
  }).lean();
  const societyOverride = override?.settings ?? null;
  return {
    global,
    societyOverride,
    effective: mergeSettings(global, societyOverride ?? undefined),
  };
};

const getPublicSettings = async (societyId?: string) => {
  const { effective } = await getConfig(societyId);
  return effective;
};

const updateConfig = async (
  societyId: string | undefined,
  settingsInput: Omit<AppSettings, "operations"> & {
    operations?: AppSettings["operations"];
  },
) => {
  const global = await getGlobalSettings();
  const currentSettings = societyId
    ? (await getConfig(societyId)).effective
    : global;
  const settings: AppSettings = {
    ...settingsInput,
    operations: settingsInput.operations ?? currentSettings.operations,
  };
  if (!societyId) {
    const scopeKey = globalSettingsScopeKey();
    await AppSettingsRecord.updateOne(
      { scopeKey },
      {
        $set: {
          settings,
          societyId: null,
          companyId: currentTenantContext()?.companyId ?? null,
        },
        $setOnInsert: { scopeKey },
      },
      { upsert: true, runValidators: true },
    );
    return getConfig();
  }

  const society = await assertActiveSociety(societyId);
  const scopeKey = `company:${society.companyId}:society:${societyId}`;
  const override: AppSettingsPatch = {};
  const general: NonNullable<AppSettingsPatch["general"]> = {};
  const booking: NonNullable<AppSettingsPatch["booking"]> = {};
  if (settings.general.appName !== global.general.appName) {
    general.appName = settings.general.appName;
  }
  if (settings.general.supportEmail !== global.general.supportEmail) {
    general.supportEmail = settings.general.supportEmail;
  }
  if (settings.general.supportPhone !== global.general.supportPhone) {
    general.supportPhone = settings.general.supportPhone;
  }
  if (
    settings.booking.allowSameDayBookings !==
    global.booking.allowSameDayBookings
  ) {
    booking.allowSameDayBookings = settings.booking.allowSameDayBookings;
  }
  if (settings.booking.maxAdvanceDays !== global.booking.maxAdvanceDays) {
    booking.maxAdvanceDays = settings.booking.maxAdvanceDays;
  }
  if (
    settings.booking.cancellationCutoffHours !==
    global.booking.cancellationCutoffHours
  ) {
    booking.cancellationCutoffHours =
      settings.booking.cancellationCutoffHours;
  }
  if (
    settings.booking.reschedulingCutoffHours !==
    global.booking.reschedulingCutoffHours
  ) {
    booking.reschedulingCutoffHours =
      settings.booking.reschedulingCutoffHours;
  }
  if (
    JSON.stringify(settings.operations) !== JSON.stringify(global.operations)
  ) {
    override.operations = settings.operations;
  }
  if (Object.keys(general).length > 0) override.general = general;
  if (Object.keys(booking).length > 0) override.booking = booking;
  if (isSettingsEmpty(override)) {
    await AppSettingsRecord.deleteOne({ scopeKey });
    return getConfig(societyId);
  }

  await AppSettingsRecord.updateOne(
    { scopeKey },
    {
      $set: { settings: override, societyId, companyId: society.companyId },
      $setOnInsert: { scopeKey },
    },
    { upsert: true, runValidators: true },
  );
  return getConfig(societyId);
};

const resetSocietyConfig = async (societyId: string) => {
  const society = await assertActiveSociety(societyId);
  await AppSettingsRecord.deleteOne({
    scopeKey: `company:${society.companyId}:society:${societyId}`,
  });
  return getConfig(societyId);
};

const normalizedPermissions = (
  permissions?: Partial<AdminPermissions>,
): AdminPermissions => {
  const defaults = emptyAdminPermissions();
  for (const module of ADMIN_PERMISSION_MODULES) {
    defaults[module] = {
      view: Boolean(permissions?.[module]?.view),
      manage: Boolean(permissions?.[module]?.manage),
    };
  }
  return defaults;
};

const getMyAdminAccess = async (userId: string) => {
  const user = await User.findOne({
    _id: userId,
    role: { $in: ["admin", "superadmin"] },
  }).select("role adminRoleId companyId");
  if (!user) throw new AppError(404, "Administrator account not found.");
  if (user.role === "superadmin") {
    return {
      isSuperAdmin: true,
      role: null,
      permissions: superAdminPermissions(),
      features: null,
      supportMode: false,
      societies: [],
    };
  }
  const company = user.companyId
    ? await Company.findById(user.companyId).select("features subscriptionStatus subscriptionRenewalAt")
    : null;
  if (!company) throw new AppError(403, "Administrator company is unavailable.");
  const role = await AdminRole.findOne({
    _id: user.adminRoleId,
    isActive: true,
  }).select("name permissions");
  if (!role) {
    throw new AppError(403, "Your administrator role is inactive.");
  }
  const societies = await Society.find({
    companyId: company._id,
    isDeleted: false,
  })
    .select("name status latitude longitude")
    .sort({ name: 1 })
    .lean();
  return {
    isSuperAdmin: false,
    role: { _id: role._id, name: role.name },
    permissions: normalizedPermissions(role.permissions),
    features: company.features as CompanyFeatures,
    subscriptionStatus: company.subscriptionStatus,
    subscriptionRenewalAt: company.subscriptionRenewalAt,
    supportMode: false,
    societies,
  };
};

const getSupportModeAdminAccess = async () => {
  const context = currentTenantContext();
  const companyId = context?.companyId;
  if (!companyId) throw new AppError(403, "Support company context is unavailable.");
  const company = await Company.findById(companyId).select("_id features");
  if (!company) throw new AppError(404, "Support company was not found.");
  const supportPage = SUPPORTABLE_ADMIN_PAGES.find(
    (page) => page === context.supportPage,
  );
  if (!supportPage) {
    throw new AppError(403, "Support page context is unavailable.");
  }
  const permissions = supportModeAdminPermissions(
    supportPage,
    context.supportEditAllowed ?? false,
  );
  return {
    isSuperAdmin: false,
    role: { _id: "support", name: "Isolated Support Session" },
    permissions,
    features: companyFeaturesWithDefaults(company.features),
    supportMode: true,
    supportPage: context.supportPage,
    supportEditAllowed: context.supportEditAllowed ?? false,
  };
};

const listSocieties = async (companyId?: string) => {
  const context = currentTenantContext();
  if (context?.isSuperAdmin) {
    if (!companyId || !Types.ObjectId.isValid(companyId)) {
      throw new AppError(400, "A valid companyId is required.");
    }
    const companyExists = await Company.exists({
      _id: companyId,
      status: "ACTIVE",
    });
    if (!companyExists) throw new AppError(404, "Active company not found.");
  }
  return Society.find({
    isDeleted: false,
    ...(companyId ? { companyId } : {}),
  })
    .select("name status")
    .sort({ name: 1 })
    .lean();
};

const listRoles = async () =>
  AdminRole.find().select("name description permissions isActive createdAt updatedAt").sort({
    name: 1,
  });

const createRole = async (payload: {
  name: string;
  description?: string;
  permissions: AdminPermissions;
}) => {
  const name = payload.name.trim();
  const nameKey = name.toLowerCase();
  if (nameKey === "super admin") {
    throw new AppError(400, "Super Admin is a reserved system role.");
  }
  if (await AdminRole.exists({ nameKey })) {
    throw new AppError(409, "A role with this name already exists.");
  }
  return AdminRole.create({
    name,
    nameKey,
    description: payload.description?.trim() ?? "",
    permissions: normalizedPermissions(payload.permissions),
  });
};

const updateRole = async (
  id: string,
  payload: {
    name?: string;
    description?: string;
    permissions?: AdminPermissions;
    isActive?: boolean;
  },
) => {
  const role = await AdminRole.findById(id);
  if (!role) throw new AppError(404, "Administrator role not found.");

  if (payload.name) {
    const name = payload.name.trim();
    const nameKey = name.toLowerCase();
    if (nameKey === "super admin") {
      throw new AppError(400, "Super Admin is a reserved system role.");
    }
    if (
      await AdminRole.exists({
        _id: { $ne: id },
        nameKey,
      })
    ) {
      throw new AppError(409, "A role with this name already exists.");
    }
    role.name = name;
    role.nameKey = nameKey;
  }
  if (payload.description !== undefined) {
    role.description = payload.description.trim();
  }
  if (payload.permissions) {
    role.permissions = normalizedPermissions(payload.permissions);
  }
  if (payload.isActive !== undefined) {
    if (!payload.isActive && (await User.exists({ adminRoleId: id }))) {
      throw new AppError(
        409,
        "Reassign administrators before deactivating this role.",
      );
    }
    role.isActive = payload.isActive;
  }
  await role.save();
  return role;
};

const deleteRole = async (id: string) => {
  if (await User.exists({ adminRoleId: id })) {
    throw new AppError(409, "Reassign administrators before deleting this role.");
  }
  const role = await AdminRole.findByIdAndDelete(id);
  if (!role) throw new AppError(404, "Administrator role not found.");
  return role;
};

const listAdminUsers = async (options?: {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}) => {
  const search = options?.search?.trim();
  const filter: Record<string, unknown> = {
    role: "admin",
    isDeleted: { $ne: true },
  };
  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = new RegExp(escapedSearch, "i");
    const [companyIds, roleIds] = await Promise.all([
      Company.find({ name: expression }).distinct("_id"),
      AdminRole.find({ name: expression }).distinct("_id"),
    ]);
    filter.$or = [
      { name: expression },
      { email: expression },
      { userStatus: expression },
      { companyId: { $in: companyIds } },
      { adminRoleId: { $in: roleIds } },
    ];
  }
  const sortFields: Record<string, string> = {
    name: "name",
    email: "email",
    companyId: "companyId.name",
    adminRoleId: "adminRoleId.name",
    userStatus: "userStatus",
  };
  const sortField = sortFields[options?.sortBy ?? "name"] ?? "name";
  const sortDirection = options?.sortOrder === "desc" ? -1 : 1;
  const query = User.find(filter)
    .select("name email phone userStatus adminRoleId companyId societyIds")
    .populate("adminRoleId", "name")
    .populate("companyId", "name")
    .sort({ name: 1, _id: 1 });

  if (!options || (options.page === undefined && options.limit === undefined)) {
    return query.lean();
  }

  const page = options.page ?? 1;
  const limit = options.limit ?? 25;
  const [items, total] = await Promise.all([
    User.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: Company.collection.name,
          localField: "companyId",
          foreignField: "_id",
          pipeline: [{ $project: { name: 1 } }],
          as: "companyLookup",
        },
      },
      {
        $lookup: {
          from: AdminRole.collection.name,
          localField: "adminRoleId",
          foreignField: "_id",
          pipeline: [{ $project: { name: 1 } }],
          as: "roleLookup",
        },
      },
      {
        $addFields: {
          companyId: { $ifNull: [{ $arrayElemAt: ["$companyLookup", 0] }, null] },
          adminRoleId: { $ifNull: [{ $arrayElemAt: ["$roleLookup", 0] }, null] },
        },
      },
      { $sort: { [sortField]: sortDirection, _id: sortDirection } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      {
        $project: {
          name: 1,
          email: 1,
          phone: 1,
          userStatus: 1,
          adminRoleId: 1,
          companyId: 1,
          societyIds: 1,
        },
      },
    ]),
    User.countDocuments(filter),
  ]);
  return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
};

const updateAdminAccount = async (
  userId: string,
  payload: {
    name?: string;
    phone?: string;
    adminRoleId?: string;
    companyId?: string;
  },
) => {
  const user = await User.findOne({
    _id: userId,
    role: "admin",
    isDeleted: { $ne: true },
  });
  if (!user) throw new AppError(404, "Administrator account not found.");

  const companyChanged =
    payload.companyId !== undefined &&
    String(user.companyId ?? "") !== payload.companyId;
  const roleChanged =
    payload.adminRoleId !== undefined &&
    String(user.adminRoleId ?? "") !== payload.adminRoleId;

  if (companyChanged || roleChanged) {
    if (!payload.companyId || !payload.adminRoleId) {
      throw new AppError(400, "Select both a company and permission role.");
    }
    if (!Types.ObjectId.isValid(payload.companyId)) {
      throw new AppError(400, "Invalid company.");
    }
    if (!Types.ObjectId.isValid(payload.adminRoleId)) {
      throw new AppError(400, "Invalid administrator role.");
    }
    const [company, role] = await Promise.all([
      Company.findOne({ _id: payload.companyId, status: "ACTIVE" }).select("_id"),
      AdminRole.findOne({ _id: payload.adminRoleId, isActive: true }).select("_id"),
    ]);
    if (!company) throw new AppError(404, "Active company not found.");
    if (!role) throw new AppError(404, "Active administrator role not found.");

    user.companyId = company._id;
    user.adminRoleId = role._id;
    if (companyChanged) user.societyIds = [];
    user.sessionVersion = (user.sessionVersion ?? 0) + 1;
  }

  if (payload.name !== undefined) user.name = payload.name;
  if (payload.phone !== undefined) user.phone = payload.phone;
  await user.save();

  return User.findById(user._id)
    .select("name email phone userStatus adminRoleId companyId societyIds")
    .populate("adminRoleId", "name")
    .populate("companyId", "name")
    .lean();
};

const assignAdminRole = async (
  userId: string,
  adminRoleId: string,
  companyId: string,
) => {
  const user = await User.findOne({
    _id: userId,
    role: "admin",
    isDeleted: { $ne: true },
  });
  if (!user) throw new AppError(404, "Administrator account not found.");

  if (!Types.ObjectId.isValid(adminRoleId)) {
    throw new AppError(400, "Invalid administrator role.");
  }
  const role = await AdminRole.findOne({ _id: adminRoleId, isActive: true });
  if (!role) throw new AppError(404, "Active administrator role not found.");
  if (!Types.ObjectId.isValid(companyId)) {
    throw new AppError(
      400,
      "Select an active company before assigning an administrator role.",
    );
  }
  const company = await Company.findOne({
    _id: companyId,
    status: "ACTIVE",
  }).select("_id");
  if (!company) throw new AppError(404, "Active company not found.");

  user.companyId = company._id;
  user.societyIds = [];
  user.adminRoleId = new Types.ObjectId(adminRoleId);
  user.sessionVersion = (user.sessionVersion ?? 0) + 1;
  await user.save();
  return User.findById(user._id)
    .select("name email userStatus adminRoleId companyId societyIds")
    .populate("adminRoleId", "name")
    .populate("companyId", "name")
    .lean();
};

const updateAdminStatus = async (
  userId: string,
  status: "ACTIVE" | "INACTIVE",
) => {
  const user = await User.findOne({
    _id: userId,
    role: "admin",
    adminRoleId: { $exists: true, $ne: null },
    companyId: { $exists: true, $ne: null },
    isDeleted: { $ne: true },
  });
  if (!user) throw new AppError(404, "Company administrator not found.");

  user.userStatus = status === "ACTIVE" ? "active" : "blocked";
  user.sessionVersion = (user.sessionVersion ?? 0) + 1;
  await user.save();
  return User.findById(user._id)
    .select("name email userStatus adminRoleId companyId societyIds")
    .populate("adminRoleId", "name")
    .populate("companyId", "name")
    .lean();
};

const requestAdminPasswordReset = async (userId: string) => {
  const user = await User.findOne({
    _id: userId,
    role: "admin",
    adminRoleId: { $exists: true, $ne: null },
    companyId: { $exists: true, $ne: null },
    isDeleted: { $ne: true },
  }).select("email userStatus");
  if (!user) throw new AppError(404, "Company administrator not found.");
  if (["blocked", "block"].includes(String(user.userStatus))) {
    throw new AppError(
      409,
      "Activate the administrator account before requesting a password reset.",
    );
  }
  const message = await PasswordResetService.requestPasswordReset(
    user.email,
    "ADMIN",
  );
  return { message, companyId: String(user.companyId) };
};

export const SettingsService = {
  getConfig,
  getPublicSettings,
  updateConfig,
  resetSocietyConfig,
  getMyAdminAccess,
  getSupportModeAdminAccess,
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
};
