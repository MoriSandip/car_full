import { model, Schema, Types } from "mongoose";

export type AdminAuditAction =
  | "COMPANY_CREATED"
  | "COMPANY_STATUS_UPDATED"
  | "ADMIN_CREATED"
  | "ADMIN_ACCOUNT_UPDATED"
  | "ADMIN_STATUS_UPDATED"
  | "ADMIN_PASSWORD_RESET_REQUESTED"
  | "ADMIN_ROLE_CREATED"
  | "ADMIN_ROLE_UPDATED"
  | "ADMIN_ROLE_DELETED"
  | "ADMIN_ROLE_ASSIGNED"
  | "ADMIN_LOGIN_SUCCEEDED"
  | "ADMIN_LOGIN_FAILED"
  | "SUPER_ADMIN_BOOTSTRAPPED"
  | "SUPER_ADMIN_SESSION_REVOKED"
  | "SUPER_ADMIN_SESSIONS_REVOKED"
  | "PLAN_CREATED"
  | "PLAN_UPDATED"
  | "COMPANY_SUBSCRIPTION_UPDATED"
  | "COMPANY_FEATURES_UPDATED"
  | "COMPANY_BRANDING_UPDATED"
  | "COMPANY_REPORT_EXPORTED"
  | "COMPANY_DATA_IMPORTED"
  | "SUPPORT_SESSION_STARTED"
  | "SUPPORT_SESSION_ENDED"
  | "SUPPORT_SESSION_READ"
  | "SUPPORT_SESSION_ACTION"
  | "SUPPORT_REQUEST_CREATED"
  | "SUPPORT_REQUEST_CLOSED"
  | "SUPPORT_REQUEST_RESOLVED"
  | "SUPPORT_REQUEST_REOPENED"
  | "DATA_DELETION_REQUEST_CREATED"
  | "DATA_DELETION_REQUEST_CANCELLED"
  | "DATA_DELETION_APPROVED"
  | "DATA_DELETION_REQUEST_REJECTED";

export interface IAdminAuditLog {
  action: AdminAuditAction;
  actorId?: Types.ObjectId;
  actorEmail?: string;
  actorRole: string;
  targetType: "Company" | "Admin" | "AdminRole" | "PlatformPlan";
  targetId?: Types.ObjectId;
  companyId?: Types.ObjectId;
  details?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
  createdAt?: Date;
}

const adminAuditLogSchema = new Schema<IAdminAuditLog>(
  {
    action: { type: String, required: true, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User" },
    actorEmail: { type: String, trim: true, lowercase: true },
    actorRole: { type: String, required: true, default: "admin" },
    targetType: {
      type: String,
      enum: ["Company", "Admin", "AdminRole", "PlatformPlan"],
      required: true,
    },
    targetId: { type: Schema.Types.ObjectId },
    companyId: { type: Schema.Types.ObjectId, ref: "Company", index: true },
    details: { type: Schema.Types.Mixed, default: {} },
    ip: { type: String, maxlength: 100 },
    userAgent: { type: String, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

adminAuditLogSchema.index({ createdAt: -1, _id: -1 });
adminAuditLogSchema.index({ companyId: 1, createdAt: -1, _id: -1 });

export const AdminAuditLog = model<IAdminAuditLog>(
  "AdminAuditLog",
  adminAuditLogSchema,
);
