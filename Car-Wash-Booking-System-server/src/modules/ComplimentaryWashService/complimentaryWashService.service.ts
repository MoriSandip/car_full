import { FilterQuery, Types } from "mongoose";
import AppError from "../../app/errors/AppError";
import ComplimentaryWashService from "./complimentaryWashService.model";
import { IComplimentaryWashService } from "./complimentaryWashService.interface";

type ListParams = {
  searchTerm?: string;
  page?: number;
  limit?: number;
  status?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
};

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const createComplimentaryWashService = async (
  payload: IComplimentaryWashService,
) => {
  const name = payload.name.trim();
  const exists = await ComplimentaryWashService.findOne({
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
    isDeleted: false,
  });
  if (exists) {
    throw new AppError(409, "A free wash service with this name already exists.");
  }

  return ComplimentaryWashService.create({ ...payload, name });
};

const getComplimentaryWashServices = async (params: ListParams) => {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 10));
  const allowedSortFields = [
    "name",
    "description",
    "durationMinutes",
    "requiresWater",
    "status",
  ];
  const sortBy =
    params.sortBy && allowedSortFields.includes(params.sortBy)
      ? params.sortBy
      : "name";
  const sortDirection = params.sortOrder === "desc" ? -1 : 1;
  const filter: FilterQuery<IComplimentaryWashService> = {
    isDeleted: false,
  };

  if (params.status && ["Active", "Inactive"].includes(params.status)) {
    filter.status = params.status as IComplimentaryWashService["status"];
  }
  if (params.searchTerm?.trim()) {
    const term = escapeRegex(params.searchTerm.trim());
    filter.$or = [
      { name: { $regex: term, $options: "i" } },
      { description: { $regex: term, $options: "i" } },
    ];
  }

  const [data, total] = await Promise.all([
    ComplimentaryWashService.find(filter)
      .sort({ [sortBy]: sortDirection, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    ComplimentaryWashService.countDocuments(filter),
  ]);
  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
    },
  };
};

const getComplimentaryWashServiceById = async (id: string) => {
  const service = await ComplimentaryWashService.findOne({
    _id: id,
    isDeleted: false,
  });
  if (!service) throw new AppError(404, "Free wash service not found.");
  return service;
};

const updateComplimentaryWashService = async (
  id: string,
  payload: Partial<IComplimentaryWashService>,
) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(400, "Invalid free wash service ID.");
  }
  if (payload.name) {
    const name = payload.name.trim();
    const exists = await ComplimentaryWashService.findOne({
      _id: { $ne: id },
      name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
      isDeleted: false,
    });
    if (exists) {
      throw new AppError(409, "A free wash service with this name already exists.");
    }
    payload.name = name;
  }

  const updated = await ComplimentaryWashService.findOneAndUpdate(
    { _id: id, isDeleted: false },
    { $set: payload },
    { new: true, runValidators: true },
  );
  if (!updated) throw new AppError(404, "Free wash service not found.");
  return updated;
};

const deleteComplimentaryWashService = async (id: string) => {
  const deleted = await ComplimentaryWashService.findOneAndUpdate(
    { _id: id, isDeleted: false },
    { $set: { isDeleted: true, status: "Inactive" } },
    { new: true },
  );
  if (!deleted) throw new AppError(404, "Free wash service not found.");
  return deleted;
};

export const ComplimentaryWashServiceService = {
  createComplimentaryWashService,
  getComplimentaryWashServices,
  getComplimentaryWashServiceById,
  updateComplimentaryWashService,
  deleteComplimentaryWashService,
};
