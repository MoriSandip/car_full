import { model, Schema, Types } from "mongoose";
import { SUPPORTABLE_ADMIN_PAGES } from "../Settings/settings.constants";

export const COMPANY_SUPPORT_REQUEST_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
] as const;

export type CompanySupportRequestStatus =
  (typeof COMPANY_SUPPORT_REQUEST_STATUSES)[number];

export interface ICompanySupportRequest {
  companyId: Types.ObjectId;
  openedBy: Types.ObjectId;
  requestedPage: (typeof SUPPORTABLE_ADMIN_PAGES)[number];
  accessLevel: "VIEW" | "EDIT";
  description: string;
  status: CompanySupportRequestStatus;
  closedBy?: Types.ObjectId | null;
  closedAt?: Date | null;
  resolvedBy?: Types.ObjectId | null;
  resolvedAt?: Date | null;
  reopenedBy?: Types.ObjectId | null;
  reopenedAt?: Date | null;
}

const companySupportRequestSchema = new Schema<ICompanySupportRequest>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    openedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    requestedPage: {
      type: String,
      enum: SUPPORTABLE_ADMIN_PAGES,
      required: true,
    },
    accessLevel: { type: String, enum: ["VIEW", "EDIT"], required: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: COMPANY_SUPPORT_REQUEST_STATUSES,
      default: "OPEN",
      index: true,
    },
    closedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    closedAt: { type: Date, default: null },
    resolvedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    resolvedAt: { type: Date, default: null },
    reopenedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reopenedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

companySupportRequestSchema.index({ status: 1, createdAt: -1 });
companySupportRequestSchema.index({ companyId: 1, createdAt: -1 });

export const CompanySupportRequest = model<ICompanySupportRequest>(
  "CompanySupportRequest",
  companySupportRequestSchema,
);
