import { Types } from "mongoose";
import {
  AdminAuditLog,
  AdminAuditAction,
} from "./auditLog.model";
import { Company } from "../Company/company.model";

type RecordAdminAuditEvent = {
  action: AdminAuditAction;
  actorId?: string | Types.ObjectId;
  actorEmail?: string;
  actorRole?: string;
  targetType: "Company" | "Admin" | "AdminRole" | "PlatformPlan";
  targetId?: string | Types.ObjectId;
  companyId?: string | Types.ObjectId;
  details?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
};

const recordAdminAuditEvent = async (event: RecordAdminAuditEvent) => {
  const toObjectId = (value?: string | Types.ObjectId) => {
    if (!value) return undefined;
    return value instanceof Types.ObjectId ? value : new Types.ObjectId(value);
  };
  return AdminAuditLog.create({
    ...event,
    actorId: toObjectId(event.actorId),
    targetId: toObjectId(event.targetId),
    companyId: toObjectId(event.companyId),
    actorEmail: event.actorEmail?.trim().toLowerCase(),
    ip: event.ip?.slice(0, 100),
    userAgent: event.userAgent?.slice(0, 500),
  });
};

const getAdminAuditLogs = async ({
  page,
  limit,
  companyId,
  sortBy,
  sortOrder,
}: {
  page: number;
  limit: number;
  companyId?: string;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}) => {
  const filter = companyId
    ? { companyId: new Types.ObjectId(companyId) }
    : {};
  const sortFields: Record<string, string> = {
    createdAt: "createdAt",
    actorEmail: "actorEmail",
    actorRole: "actorRole",
    action: "action",
    targetType: "targetType",
    targetId: "targetId",
    companyId: "companyId.name",
  };
  const sortField = sortFields[sortBy ?? "createdAt"] ?? "createdAt";
  const sortDirection = sortOrder === "asc" ? 1 : -1;
  const [items, total] = await Promise.all([
    AdminAuditLog.aggregate([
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
        $addFields: {
          companyId: { $ifNull: [{ $arrayElemAt: ["$companyLookup", 0] }, null] },
        },
      },
      { $sort: { [sortField]: sortDirection, _id: sortDirection } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $project: { companyLookup: 0 } },
    ]),
    AdminAuditLog.countDocuments(filter),
  ]);
  return { items, total, page, limit, pages: Math.ceil(total / limit) };
};

export const AdminAuditLogService = {
  recordAdminAuditEvent,
  getAdminAuditLogs,
};
