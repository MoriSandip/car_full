import { Types } from "mongoose";
import Plan from "./plan.model";
import { Society } from "../Society/society.model";
import WashService from "../WashService/washService.model";

type TPlanPayload = {
  societyId?: string;
  name?: string;
  description?: string;
  billingCycle?: "Monthly" | "Quarterly" | "Half-Yearly" | "Yearly" | "Custom";
  price?: number;
  includedWashes?: number;
  validityDays?: number;
  dailyWashServiceId?: string;
  services?: string[];
  status?: "Active" | "Inactive";
};

const ensureActiveSociety = async (societyId: string) => {
  if (!Types.ObjectId.isValid(societyId)) throw new Error("Invalid Society ID");
  const society = await Society.findOne({
    _id: societyId,
    isDeleted: { $ne: true },
  }).select("_id status");
  if (!society) throw new Error("Society not found or deleted");
  if (society.status !== "VERIFIED") {
    throw new Error("Selected Society is not verified by admin yet");
  }
};

const normalizePayload = (payload: TPlanPayload) => {
  const normalized = { ...payload };
  if (normalized.name !== undefined) normalized.name = normalized.name.trim();
  if (normalized.description !== undefined) normalized.description = normalized.description.trim();
  if (normalized.services !== undefined) {
    normalized.services = [...new Map(
      normalized.services.map((service) => [service.trim().toLowerCase(), service.trim()])
    ).values()].filter(Boolean);
  }
  return normalized;
};

const validatePlanSchedule = async (plan: {
  billingCycle?: TPlanPayload["billingCycle"];
  status?: TPlanPayload["status"];
  includedWashes?: number;
  validityDays?: number;
  dailyWashServiceId?: string;
}) => {
  if (plan.status === "Inactive") return undefined;
  if (
    plan.billingCycle === "Monthly" &&
    (
      !Number.isInteger(plan.validityDays) ||
      !Number.isInteger(plan.includedWashes) ||
      Number(plan.includedWashes) < Number(plan.validityDays)
    )
  ) {
    throw new Error("Monthly plans must include at least one wash for every validity day");
  }
  if (!plan.dailyWashServiceId || !Types.ObjectId.isValid(plan.dailyWashServiceId)) {
    throw new Error("A membership wash service is required for every active plan");
  }
  const service = await WashService.findOne({
    _id: plan.dailyWashServiceId,
    status: "Active",
    isDeleted: false,
  }).select("_id name");
  if (!service) throw new Error("Active membership WashService not found");
  return String(service.name);
};

const createPlan = async (payload: TPlanPayload) => {
  const normalized = normalizePayload(payload);
  if (!normalized.societyId) throw new Error("Society is required");
  await ensureActiveSociety(normalized.societyId);
  const washServiceName = await validatePlanSchedule({
    ...normalized,
    status: normalized.status ?? "Active",
  });
  const services = normalized.services || [];
  if (
    washServiceName &&
    !services.some((service) => service.toLowerCase() === washServiceName.toLowerCase())
  ) {
    services.push(washServiceName);
  }
  return Plan.create({ ...normalized, services });
};

const getAllPlans = async (query: Record<string, unknown>) => {
  const filter: Record<string, any> = { isDeleted: false };
  if (typeof query.societyId === "string" && query.societyId) {
    if (!Types.ObjectId.isValid(query.societyId)) throw new Error("Invalid Society ID");
    filter.societyId = query.societyId;
  }
  if (typeof query.status === "string" && ["Active", "Inactive"].includes(query.status)) {
    filter.status = query.status;
  }
  if (typeof query.search === "string" && query.search.trim()) {
    const search = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matchingSocieties = await Society.find({
      $or: [
        { name: { $regex: search, $options: "i" } },
        { city: { $regex: search, $options: "i" } },
      ],
      isDeleted: { $ne: true },
    }).select("_id");
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
      { services: { $regex: search, $options: "i" } },
      { societyId: { $in: matchingSocieties.map(({ _id }) => _id) } },
    ];
  }
  const sortFields: Record<string, string> = {
    society: "societyId",
    name: "name",
    billingCycle: "billingCycle",
    price: "price",
    includedWashes: "includedWashes",
    validityDays: "validityDays",
    services: "services",
    status: "status",
    createdAt: "createdAt",
  };
  const sortBy =
    typeof query.sortBy === "string" && sortFields[query.sortBy]
      ? sortFields[query.sortBy]
      : "createdAt";
  const sortOrder = query.sortOrder === "asc" ? 1 : -1;
  const hasPagination = query.limit !== undefined;
  const page = Math.max(1, Math.floor(Number(query.page) || 1));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(query.limit) || 25)));
  const [result, total] = await Promise.all([
    Plan.find(filter)
    .populate("societyId", "name city")
    .populate("dailyWashServiceId", "name price durationMinutes status")
      .sort({ [sortBy]: sortOrder, _id: 1 })
      .skip(hasPagination ? (page - 1) * limit : 0)
      .limit(hasPagination ? limit : 0),
    hasPagination ? Plan.countDocuments(filter) : Promise.resolve(0),
  ]);
  if (!hasPagination) return result;
  return {
    result,
    total,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const getSinglePlan = async (id: string) => {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid Plan ID");
  const plan = await Plan.findOne({ _id: id, isDeleted: false })
    .populate("societyId", "name city address")
    .populate("dailyWashServiceId", "name price durationMinutes status");
  if (!plan) throw new Error("Plan not found");
  return plan;
};

const updatePlan = async (id: string, payload: TPlanPayload) => {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid Plan ID");
  const existing = await Plan.findOne({ _id: id, isDeleted: false });
  if (!existing) throw new Error("Plan not found");
  const normalized = normalizePayload(payload);
  await ensureActiveSociety(
    normalized.societyId || String(existing.societyId),
  );
  const washServiceName = await validatePlanSchedule({
    billingCycle: normalized.billingCycle ?? existing.billingCycle,
    status: normalized.status ?? existing.status,
    includedWashes: normalized.includedWashes ?? existing.includedWashes,
    validityDays: normalized.validityDays ?? existing.validityDays,
    dailyWashServiceId:
      normalized.dailyWashServiceId ?? String(existing.dailyWashServiceId ?? ""),
  });
  const services = normalized.services
    ? [...normalized.services]
    : [...(existing.services || [])];
  if (
    washServiceName &&
    !services.some((service) => service.toLowerCase() === washServiceName.toLowerCase())
  ) {
    services.push(washServiceName);
  }
  return Plan.findByIdAndUpdate(
    id,
    { ...normalized, services },
    { new: true, runValidators: true },
  )
    .populate("societyId", "name city")
    .populate("dailyWashServiceId", "name price durationMinutes status");
};

const deletePlan = async (id: string) => {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid Plan ID");
  const plan = await Plan.findOneAndUpdate(
    { _id: id, isDeleted: false },
    { $set: { isDeleted: true } },
    { new: true }
  );
  if (!plan) throw new Error("Plan not found");
  return plan;
};

export const PlanServices = { createPlan, getAllPlans, getSinglePlan, updatePlan, deletePlan };
