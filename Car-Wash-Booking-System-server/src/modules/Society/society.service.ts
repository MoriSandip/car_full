import httpStatus from "http-status";
import AppError from "../../app/errors/AppError";
import { TSociety } from "./society.interface";
import { Society } from "./society.model";
import { User } from "../Auth/auth.model";
import { NotificationService } from "../Notification/notification.service";

const createSocietyIntoDB = async (
  payload: TSociety,
  userRole: string,
  userId: string,
) => {
  const isAdmin =
    userRole === "admin" ||
    userRole === "ADMIN" ||
    userRole === "superadmin";
  const isCustomer = userRole === "CUSTOMER";

  if (!isAdmin && !isCustomer) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      "Only admin or customer can create a society",
    );
  }

  const society = await Society.create({
    ...payload,

    // Never trust status sent by frontend.
    status: isAdmin ? "VERIFIED" : "PENDING",

    createdBy: userId,
    createdByRole: isAdmin ? "ADMIN" : "CUSTOMER",

    ...(isAdmin
      ? {
          verifiedBy: userId,
          verifiedAt: new Date(),
        }
      : {}),

    verificationNote: undefined,
    isDeleted: false,
  });
  if (isCustomer) {
    const admins = await User.find({
      role: { $in: ["admin", "superadmin"] },
      isDeleted: { $ne: true },
    }).select("_id");
    await NotificationService.notifyUsers(
      {
        eventKey: `society.created:${society._id}`,
        type: "society.created",
        title: "New society submitted",
        body: `A customer submitted society ${society.name} for verification.`,
        actorId: userId,
        actorRole: "CUSTOMER",
        referenceId: String(society._id),
        referenceType: "Society",
        action: "society.created",
        deepLink: "/dashboard/societies",
      },
      admins.map((admin) => ({
        id: String(admin._id),
        role: "ADMIN",
      })),
    );
  }
  return society;
};

const getSocietyList = async (
  filter: Record<string, unknown>,
  query: Record<string, unknown>,
) => {
  const statusFilter = { ...filter };
  if (typeof query.search === "string" && query.search.trim()) {
    const search = query.search.trim();
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { address: { $regex: search, $options: "i" } },
      { city: { $regex: search, $options: "i" } },
      { state: { $regex: search, $options: "i" } },
      { pincode: { $regex: search, $options: "i" } },
      { contactPerson: { $regex: search, $options: "i" } },
      { phone: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
    ];
  }

  const allowedSortFields = [
    "name",
    "address",
    "city",
    "state",
    "contactPerson",
    "phone",
    "email",
    "status",
    "createdAt",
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
    Society.countDocuments(filter),
    Society.countDocuments(statusFilter),
    Society.countDocuments({ ...statusFilter, status: "PENDING" }),
    Society.countDocuments({ ...statusFilter, status: "VERIFIED" }),
    Society.countDocuments({ ...statusFilter, status: "REJECTED" }),
  ]);
  let societiesQuery = Society.find(filter).sort(sort);
  if (limit) {
    societiesQuery = societiesQuery.skip((page - 1) * limit).limit(limit);
  }
  const result = await societiesQuery;

  return {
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
      : { total, allTotal, pending, verified, rejected },
    result,
  };
};

const getAllSocietyFromDB = async (
  query: Record<string, unknown> = {},
) => {
  return getSocietyList({ isDeleted: { $ne: true } }, query);
};

const getSingleSocietyFromDB = async (id: string) => {
  const result = await Society.findOne({
    _id: id,
    isDeleted: { $ne: true },
  });

  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, "Society not found");
  }

  return result;
};

const updateSocietyIntoDB = async (
  id: string,
  payload: Partial<TSociety>,
) => {
  if ("latitude" in payload || "longitude" in payload) {
    const current = await Society.findOne({
      _id: id,
      isDeleted: { $ne: true },
    }).select("latitude longitude");
    if (!current) throw new AppError(httpStatus.NOT_FOUND, "Society not found");
    const latitude =
      payload.latitude === undefined ? current.latitude : payload.latitude;
    const longitude =
      payload.longitude === undefined ? current.longitude : payload.longitude;
    if ((latitude == null) !== (longitude == null)) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        "Latitude and longitude must be set or cleared together.",
      );
    }
  }
  const result = await Society.findOneAndUpdate(
    { _id: id, isDeleted: { $ne: true } },
    payload,
    { new: true, runValidators: true },
  );

  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, "Society not found");
  }

  return result;
};

const deleteSocietyFromDB = async (id: string) => {
  const result = await Society.findOneAndUpdate(
    { _id: id, isDeleted: { $ne: true } },
    { isDeleted: true },
    { new: true },
  );

  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, "Society not found");
  }

  return result;
};
const getMySocietiesFromDB = async (
  customerId: string,
  query: Record<string, unknown> = {},
) => {
  return getSocietyList(
    {
      createdBy: customerId,
      createdByRole: "CUSTOMER",
      isDeleted: { $ne: true },
    },
    query,
  );
};

const verifySocietyIntoDB = async (
  id: string,
  adminId: string,
) => {
  const result = await Society.findOneAndUpdate(
    {
      _id: id,
      isDeleted: { $ne: true },
      status: "PENDING",
    },
    {
      $set: {
        status: "VERIFIED",
        verifiedBy: adminId,
        verifiedAt: new Date(),
      },
      $unset: {
        verificationNote: 1,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!result) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      "Pending society not found",
    );
  }

  return result;
};

const rejectSocietyIntoDB = async (
  id: string,
  adminId: string,
  note: string,
) => {
  const result = await Society.findOneAndUpdate(
    {
      _id: id,
      isDeleted: { $ne: true },
      status: "PENDING",
    },
    {
      $set: {
        status: "REJECTED",
        verifiedBy: adminId,
        verifiedAt: new Date(),
        verificationNote: note,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!result) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      "Pending society not found",
    );
  }

  return result;
};
export const SocietyServices = {
  createSocietyIntoDB,
  getAllSocietyFromDB,
  getSingleSocietyFromDB,
  updateSocietyIntoDB,
  deleteSocietyFromDB,
  getMySocietiesFromDB,
  verifySocietyIntoDB,
  rejectSocietyIntoDB,
   
};