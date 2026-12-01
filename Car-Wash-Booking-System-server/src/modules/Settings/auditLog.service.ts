import { Types } from "mongoose";
import {
  AdminAuditLog,
  AdminAuditAction,
} from "./auditLog.model";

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
}: {
  page: number;
  limit: number;
  companyId?: string;
}) => {
  const filter = companyId
    ? { companyId: new Types.ObjectId(companyId) }
    : {};
  const [items, total] = await Promise.all([
    AdminAuditLog.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate("companyId", "name")
      .lean(),
    AdminAuditLog.countDocuments(filter),
  ]);
  return { items, total, page, limit, pages: Math.ceil(total / limit) };
};

export const AdminAuditLogService = {
  recordAdminAuditEvent,
  getAdminAuditLogs,
};
