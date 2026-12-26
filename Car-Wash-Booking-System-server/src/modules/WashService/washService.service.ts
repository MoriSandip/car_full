
import mongoose, { FilterQuery, Types } from "mongoose";
import WashService from "./washService.model";
import { IWashService } from "./washService.interface";
import AppError from "../../app/errors/AppError";
import { WashServicePriceAudit } from "./washServicePriceAudit.model";
import { SettingsService } from "../Settings/settings.service";
import { getLocationServicePrice } from "../Booking/bookingOperations.utils";

type ListParams = {
  searchTerm?: string;
  page?: number;
  limit?: number;
  status?: string;
  societyId?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
};

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const createWashService = async (payload: IWashService) => {
  const name = payload.name.trim();

  const exists = await WashService.findOne({
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
    isDeleted: false,
  });

  if (exists) {
    throw new Error("A wash service with this name already exists");
  }

  return WashService.create({ ...payload, name });
};

const getWashServices = async (params: ListParams) => {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 10));
  const sortFields: Record<string, string> = {
    name: "name",
    description: "description",
    price: "price",
    durationMinutes: "durationMinutes",
    requiresWater: "requiresWater",
    status: "status",
  };
  const sortBy =
    params.sortBy && sortFields[params.sortBy]
      ? sortFields[params.sortBy]
      : "createdAt";
  const sortDirection = params.sortOrder === "asc" ? 1 : -1;

  const filter: FilterQuery<IWashService> = {
    isDeleted: false,
  };

  if (
    params.status &&
    ["Active", "Inactive"].includes(params.status)
  ) {
    filter.status = params.status as IWashService["status"];
  }

  if (params.searchTerm?.trim()) {
    const term = escapeRegex(params.searchTerm.trim());

    filter.$or = [
      { name: { $regex: term, $options: "i" } },
      { description: { $regex: term, $options: "i" } },
    ];
  }

  const [data, total] = await Promise.all([
    WashService.find(filter)
      .sort({ [sortBy]: sortDirection, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    WashService.countDocuments(filter),
  ]);

  const operations = params.societyId
    ? (await SettingsService.getPublicSettings(params.societyId)).operations
    : null;
  return {
    data: operations
      ? data.map((service) => ({
          ...service.toObject(),
          price: getLocationServicePrice(
            Number(service.price),
            String(service._id),
            operations,
          ),
        }))
      : data,
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
    },
  };
};

const getWashServiceById = async (id: string) => {
  const service = await WashService.findOne({
    _id: id,
    isDeleted: false,
  });

  if (!service) throw new Error("Wash service not found");

  return service;
};

const updateWashService = async (
  id: string,
  payload: Partial<IWashService>,
  adminId: string,
) => {
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(adminId)) {
    throw new AppError(400, "Invalid wash service or administrator ID");
  }
  if (payload.name) {
    const exists = await WashService.findOne({
      _id: { $ne: id },
      name: {
        $regex: `^${escapeRegex(payload.name.trim())}$`,
        $options: "i",
      },
      isDeleted: false,
    });

    if (exists) {
      throw new Error("A wash service with this name already exists");
    }

    payload.name = payload.name.trim();
  }

  const session = await mongoose.startSession();
  let updated: Awaited<ReturnType<typeof WashService.findById>> = null;
  try {
    await session.withTransaction(async () => {
      const current = await WashService.findOne({
        _id: id,
        isDeleted: false,
      }).session(session);
      if (!current) throw new Error("Wash service not found");
      updated = await WashService.findOneAndUpdate(
        { _id: id, isDeleted: false, price: current.price },
        { $set: payload },
        { new: true, runValidators: true, session },
      );
      if (!updated) {
        throw new AppError(
          409,
          "Wash service changed concurrently; refresh and try again.",
        );
      }
      if (payload.price !== undefined && payload.price !== current.price) {
        await WashServicePriceAudit.create(
          [
            {
              washServiceId: current._id,
              previousPrice: current.price,
              newPrice: payload.price,
              changedBy: new Types.ObjectId(adminId),
            },
          ],
          { session },
        );
      }
    });
  } finally {
    await session.endSession();
  }
  return updated;
};

const getWashServicePriceHistory = async (id: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid wash service ID");
  }
  const service = await WashService.findOne({ _id: id, isDeleted: false }).select("_id");
  if (!service) throw new Error("Wash service not found");
  return WashServicePriceAudit.find({ washServiceId: service._id })
    .populate("changedBy", "name email")
    .sort({ createdAt: -1 });
};

const deleteWashService = async (id: string) => {
  const deleted = await WashService.findOneAndUpdate(
    { _id: id, isDeleted: false },
    { $set: { isDeleted: true, status: "Inactive" } },
    { new: true }
  );

  if (!deleted) throw new Error("Wash service not found");

  return deleted;
};

const getWashServiceStats = async () => {
  const [total, active, inactive, totalValue] = await Promise.all([
    WashService.countDocuments({ isDeleted: false }),
    WashService.countDocuments({
      isDeleted: false,
      status: "Active",
    }),
    WashService.countDocuments({
      isDeleted: false,
      status: "Inactive",
    }),
    WashService.aggregate([
      { $match: { isDeleted: false } },
      { $group: { _id: null, total: { $sum: "$price" } } },
    ]).then(([result]) => Number(result?.total ?? 0)),
  ]);

  return { total, active, inactive, totalValue };
};

export const WashServiceService = {
  createWashService,
  getWashServices,
  getWashServiceById,
  updateWashService,
  getWashServicePriceHistory,
  deleteWashService,
  getWashServiceStats,
};
