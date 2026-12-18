import { Types } from "mongoose";
import Flat from "./flat.model";
import { Society } from "../Society/society.model";
import { User } from "../Auth/auth.model";
import { NotificationService } from "../Notification/notification.service";

type TFlatPayload = {
  societyId?: string;
  flatNumber?: string;
  block?: string;
  floorNumber?: number;
  flatType?: string;
  area?: number;
  status?: "Available" | "Occupied" | "Maintenance";
  description?: string;
};

type TCreatorRole = "ADMIN" | "CUSTOMER";

const isAdminRole = (role: TCreatorRole) => role === "ADMIN";

const ownerFilter = (userId: string, role: TCreatorRole) => {
  if (isAdminRole(role)) return {};
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error("Invalid customer ID");
  }
  return {
    createdBy: new Types.ObjectId(userId),
    createdByRole: { $in: ["customer", "CUSTOMER"] },
  };
};

const ensureActiveSociety = async (societyId: string) => {
  if (!Types.ObjectId.isValid(societyId)) {
    throw new Error("Invalid Society ID");
  }

  const society = await Society.findOne({
    _id: societyId,
    isDeleted: { $ne: true },
  });

  if (!society) {
    throw new Error("Society not found or deleted");
  }
};

const normalizePayload = (payload: TFlatPayload) => {
  const normalized = { ...payload };

  if (normalized.flatNumber) {
    normalized.flatNumber = normalized.flatNumber.trim().toUpperCase();
  }

  if (normalized.block !== undefined) {
    normalized.block = normalized.block.trim();
  }

  return normalized;
};

const createFlat = async (
  payload: TFlatPayload,
  userId: string,
  userRole: TCreatorRole
) => {
  if (!Types.ObjectId.isValid(userId)) {
    throw new Error("Invalid user ID");
  }

  const normalized = normalizePayload(payload);

  if (!normalized.societyId) {
    throw new Error("Society is required");
  }

  await ensureActiveSociety(normalized.societyId);

  const isAdmin = isAdminRole(userRole);

  const flat = await Flat.create({
    ...normalized,
    createdBy: new Types.ObjectId(userId),
    createdByRole: isAdmin ? "admin" : "CUSTOMER",
    verificationStatus: isAdmin ? "VERIFIED" : "PENDING",
    verifiedBy: isAdmin ? new Types.ObjectId(userId) : null,
    verifiedAt: isAdmin ? new Date() : null,
    verificationNote: "",
    isDeleted: false,
  });

  if (!isAdmin) {
    const admins = await User.find({
      role: { $in: ["admin", "superadmin"] },
      isDeleted: { $ne: true },
    }).select("_id");
    await NotificationService.notifyUsers(
      {
        eventKey: `flat.created:${flat._id}`,
        type: "flat.created",
        title: "New flat submitted",
        body: `A customer submitted flat ${normalized.flatNumber} for verification.`,
        actorId: userId,
        actorRole: "CUSTOMER",
        referenceId: String(flat._id),
        referenceType: "Flat",
        action: "flat.created",
        deepLink: "/dashboard/flats",
      },
      admins.map((admin) => ({
        id: String(admin._id),
        role: "ADMIN",
      })),
    );
  }

  return flat;
};

const getFlatList = async (
  filter: Record<string, unknown>,
  query: Record<string, unknown>,
  statusFilter: Record<string, unknown> = filter,
) => {
  const allowedSortFields = [
    "flatNumber",
    "block",
    "floorNumber",
    "flatType",
    "area",
    "status",
    "verificationStatus",
    "verificationNote",
    "createdAt",
    "societyId",
  ];
  const sortBy =
    typeof query.sortBy === "string" &&
    allowedSortFields.includes(query.sortBy)
      ? query.sortBy
      : "createdAt";
  const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const page = Math.max(1, Number(query.page) || 1);
  const requestedLimit = Number(query.limit);
  const limit =
    Number.isFinite(requestedLimit) && requestedLimit > 0
      ? Math.min(100, Math.floor(requestedLimit))
      : undefined;
  const sort = { [sortBy]: sortDirection, _id: sortDirection };
  const [total, allTotal, pending, verified, rejected] = await Promise.all([
    Flat.countDocuments(filter),
    Flat.countDocuments(statusFilter),
    Flat.countDocuments({ ...statusFilter, verificationStatus: "PENDING" }),
    Flat.countDocuments({ ...statusFilter, verificationStatus: "VERIFIED" }),
    Flat.countDocuments({ ...statusFilter, verificationStatus: "REJECTED" }),
  ]);

  let flatsQuery = Flat.find(filter).sort(sort);
  if (limit) {
    flatsQuery = flatsQuery.skip((page - 1) * limit).limit(limit);
  }
  const result = await flatsQuery
    .populate("societyId", "name city")
    .populate("createdBy", "name email")
    .populate("verifiedBy", "name email");

  return {
    result,
    total,
    meta: limit
      ? {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          allTotal,
          pending,
          verified,
          rejected,
        }
      : undefined,
  };
};

const getAllFlats = async (query: Record<string, unknown>) => {
  const filter: Record<string, unknown> = { isDeleted: false };
  if (typeof query.societyId === "string" && query.societyId) {
    if (!Types.ObjectId.isValid(query.societyId)) {
      throw new Error("Invalid Society ID");
    }

    filter.societyId = query.societyId;
  }

  if (
    typeof query.status === "string" &&
    ["Available", "Occupied", "Maintenance"].includes(query.status)
  ) {
    filter.status = query.status;
  }

  if (
    typeof query.verificationStatus === "string" &&
    ["PENDING", "VERIFIED", "REJECTED"].includes(
      query.verificationStatus
    )
  ) {
    filter.verificationStatus = query.verificationStatus;
  }

  if (typeof query.block === "string" && query.block.trim()) {
    filter.block = {
      $regex: query.block.trim(),
      $options: "i",
    };
  }

  if (typeof query.search === "string" && query.search.trim()) {
    const search = query.search.trim();

    filter.$or = [
      { flatNumber: { $regex: search, $options: "i" } },
      { block: { $regex: search, $options: "i" } },
      { flatType: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
    ];
  }

  return getFlatList(filter, query);
};

const getMyFlats = async (
  customerId: string,
  query: Record<string, unknown> = {},
) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new Error("Invalid customer ID");
  }

  const statusFilter: Record<string, unknown> = {
    createdBy: new Types.ObjectId(customerId),
    createdByRole: { $in: ["customer", "CUSTOMER"] },
    isDeleted: { $ne: true },
  };
  const filter: Record<string, unknown> = { ...statusFilter };
  if (
    typeof query.verificationStatus === "string" &&
    ["PENDING", "VERIFIED", "REJECTED"].includes(query.verificationStatus)
  ) {
    filter.verificationStatus = query.verificationStatus;
  }
  if (typeof query.search === "string" && query.search.trim()) {
    const search = query.search.trim();
    const societyIds = await Society.find({
      name: { $regex: search, $options: "i" },
      isDeleted: { $ne: true },
    }).distinct("_id");
    filter.$or = [
      { flatNumber: { $regex: search, $options: "i" } },
      { block: { $regex: search, $options: "i" } },
      { flatType: { $regex: search, $options: "i" } },
      { societyId: { $in: societyIds } },
    ];
  }
  return getFlatList(filter, query, statusFilter);
};

const getSingleFlat = async (id: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid Flat ID");
  }

  const flat = await Flat.findOne({
    _id: id,
    isDeleted: false,
  })
    .populate("societyId", "name city address")
    .populate("createdBy", "name email")
    .populate("verifiedBy", "name email");

  if (!flat) {
    throw new Error("Flat not found");
  }

  return flat;
};

const updateFlat = async (
  id: string,
  payload: TFlatPayload,
  userId: string,
  role: TCreatorRole,
) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid Flat ID");
  }

  const flat = await Flat.findOne({
    _id: id,
    isDeleted: false,
    ...ownerFilter(userId, role),
  });

  if (!flat) {
    throw new Error("Flat not found");
  }

  // Do not let editing a flat silently bypass verification.
  const normalized = normalizePayload(payload);

  if (normalized.societyId) {
    await ensureActiveSociety(normalized.societyId);
  }

  const updateData: Record<string, unknown> = { ...normalized };

  // If an admin edits a rejected/pending flat, it stays in its
  // existing verification state until the admin verifies it.
  delete updateData.verificationStatus;
  delete updateData.createdBy;
  delete updateData.createdByRole;
  delete updateData.verifiedBy;
  delete updateData.verifiedAt;
  delete updateData.verificationNote;
  delete updateData.isDeleted;

  const rejected = await Flat.findOneAndUpdate(
    { _id: id, isDeleted: false, ...ownerFilter(userId, role) },
    updateData,
    {
      new: true,
      runValidators: true,
    },
  )
    .populate("societyId", "name city")
    .populate("createdBy", "name email")
    .populate("verifiedBy", "name email");

  if (rejected?.createdBy) {
    await NotificationService.notifyUsers(
      {
        eventKey: `flat.rejected:${id}`,
        type: "flat.rejected",
        title: "Flat rejected",
        body: `Your flat ${rejected.flatNumber} was rejected. Reason: ${note}`,
        actorId: adminId,
        actorRole: "ADMIN",
        referenceId: id,
        referenceType: "Flat",
        action: "flat.rejected",
        deepLink: "/customer/flats",
      },
      [{
        id: String((rejected.createdBy as any)._id ?? rejected.createdBy),
        role: "CUSTOMER",
      }],
    );
  }
  return rejected;
};

const verifyFlat = async (id: string, adminId: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid Flat ID");
  }

  if (!Types.ObjectId.isValid(adminId)) {
    throw new Error("Invalid admin ID");
  }

  const flat = await Flat.findOne({
    _id: id,
    isDeleted: false,
  });

  if (!flat) {
    throw new Error("Flat not found");
  }

  if (flat.verificationStatus !== "PENDING") {
    throw new Error("Only pending flats can be verified");
  }

  const verified = await Flat.findOneAndUpdate(
    {
      _id: id,
      isDeleted: false,
      verificationStatus: "PENDING",
    },
    {
      $set: {
        verificationStatus: "VERIFIED",
        verifiedBy: new Types.ObjectId(adminId),
        verifiedAt: new Date(),
        verificationNote: "",
      },
    },
    { new: true, runValidators: true }
  )
    .populate("societyId", "name city")
    .populate("createdBy", "name email")
    .populate("verifiedBy", "name email");

  if (verified?.createdBy) {
    await NotificationService.notifyUsers(
      {
        eventKey: `flat.verified:${id}`,
        type: "flat.verified",
        title: "Flat verified",
        body: `Your flat ${verified.flatNumber} was verified by the admin.`,
        actorId: adminId,
        actorRole: "ADMIN",
        referenceId: id,
        referenceType: "Flat",
        action: "flat.verified",
        deepLink: "/customer/flats",
      },
      [{
        id: String((verified.createdBy as any)._id ?? verified.createdBy),
        role: "CUSTOMER",
      }],
    );
  }
  return verified;
};

const rejectFlat = async (
  id: string,
  adminId: string,
  verificationNote: string
) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid Flat ID");
  }

  if (!Types.ObjectId.isValid(adminId)) {
    throw new Error("Invalid admin ID");
  }

  const note = verificationNote?.trim();

  if (!note) {
    throw new Error("Rejection reason is required");
  }

  const flat = await Flat.findOne({
    _id: id,
    isDeleted: false,
  });

  if (!flat) {
    throw new Error("Flat not found");
  }

  if (flat.verificationStatus !== "PENDING") {
    throw new Error("Only pending flats can be rejected");
  }

  return Flat.findOneAndUpdate(
    {
      _id: id,
      isDeleted: false,
      verificationStatus: "PENDING",
    },
    {
      $set: {
        verificationStatus: "REJECTED",
        verifiedBy: new Types.ObjectId(adminId),
        verifiedAt: null,
        verificationNote: note,
      },
    },
    { new: true, runValidators: true }
  )
    .populate("societyId", "name city")
    .populate("createdBy", "name email")
    .populate("verifiedBy", "name email");
};

const deleteFlat = async (
  id: string,
  userId: string,
  role: TCreatorRole,
) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error("Invalid Flat ID");
  }

  const flat = await Flat.findOneAndUpdate(
    {
      _id: id,
      isDeleted: false,
      ...ownerFilter(userId, role),
    },
    {
      $set: { isDeleted: true },
    },
    { new: true }
  );

  if (!flat) {
    throw new Error("Flat not found");
  }

  return flat;
};


const getVerifiedFlatsBySociety = async (societyId: string) => {
  if (!Types.ObjectId.isValid(societyId)) {
    throw new Error("Invalid Society ID");
  }

  // Society model uses "status", not "verificationStatus".
  const society = await Society.findOne({
    _id: societyId,
    isDeleted: { $ne: true },
    status: "VERIFIED",
  });

  if (!society) {
    throw new Error(
      "Verified society not found. Please check society status and ID."
    );
  }

  // Return only verified, non-deleted flats belonging
  // to the selected verified society.
  return Flat.find({
    societyId: society._id,
    verificationStatus: "VERIFIED",
    isDeleted: { $ne: true },
  })
    .populate("societyId", "name city")
    .sort({ flatNumber: 1 });
};


export const FlatServices = {
  createFlat,
  getAllFlats,
  getMyFlats,
  getSingleFlat,
  updateFlat,
  verifyFlat,
  rejectFlat,
  deleteFlat,
  getVerifiedFlatsBySociety
};