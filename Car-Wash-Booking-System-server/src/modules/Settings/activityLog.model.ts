import { model, Schema, Types } from "mongoose";

export type ActivityActorRole =
  | "ADMIN"
  | "SUPER_ADMIN"
  | "CUSTOMER"
  | "WORKER"
  | "USER";

export type ActivitySource = "web" | "mobile" | "unknown";

export interface IUserActivityLog {
  actorId?: Types.ObjectId;
  actorName?: string;
  actorEmail?: string;
  actorRole: ActivityActorRole;
  companyId?: Types.ObjectId;
  method: string;
  path: string;
  statusCode: number;
  source: ActivitySource;
  ip?: string;
  userAgent?: string;
  durationMs: number;
  createdAt?: Date;
}

const userActivityLogSchema = new Schema<IUserActivityLog>(
  {
    actorId: { type: Schema.Types.ObjectId },
    actorName: { type: String, trim: true, maxlength: 120 },
    actorEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
    actorRole: {
      type: String,
      enum: ["ADMIN", "SUPER_ADMIN", "CUSTOMER", "WORKER", "USER"],
      required: true,
      index: true,
    },
    companyId: { type: Schema.Types.ObjectId, ref: "Company", index: true },
    method: { type: String, required: true, maxlength: 10 },
    path: { type: String, required: true, maxlength: 500 },
    statusCode: { type: Number, required: true },
    source: {
      type: String,
      enum: ["web", "mobile", "unknown"],
      required: true,
      index: true,
    },
    ip: { type: String, maxlength: 100 },
    userAgent: { type: String, maxlength: 500 },
    durationMs: { type: Number, min: 0, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

userActivityLogSchema.index({ createdAt: -1, _id: -1 });
userActivityLogSchema.index({ actorId: 1, createdAt: -1 });
userActivityLogSchema.index({ actorRole: 1, createdAt: -1 });
userActivityLogSchema.index({ companyId: 1, createdAt: -1 });

export const UserActivityLog = model<IUserActivityLog>(
  "UserActivityLog",
  userActivityLogSchema,
);
