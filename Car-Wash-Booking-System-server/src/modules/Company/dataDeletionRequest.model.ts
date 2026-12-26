import { model, Schema, Types } from "mongoose";

export const DATA_DELETION_TARGET_TYPES = [
  "society",
  "flat",
  "car",
  "customer",
  "worker",
  "wash-service",
  "plan",
  "membership",
  "booking",
  "worker-shift",
  "attendance",
  "leave",
  "payroll",
  "inventory-item",
  "inventory-supplier",
  "inventory-stock",
  "inventory-purchase-order",
  "offer",
  "complaint",
  "payment-transaction",
] as const;

export type DataDeletionTargetType =
  (typeof DATA_DELETION_TARGET_TYPES)[number];

export const DATA_DELETION_REQUEST_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
] as const;

export type DataDeletionRequestStatus =
  (typeof DATA_DELETION_REQUEST_STATUSES)[number];

export interface IDataDeletionRequest {
  companyId: Types.ObjectId;
  requestedBy: Types.ObjectId;
  targetType: DataDeletionTargetType;
  targetId: Types.ObjectId;
  recordLabel: string;
  reason: string;
  status: DataDeletionRequestStatus;
  reviewedBy?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  reviewNote?: string;
  softDeletedAt?: Date | null;
  softDeleted: boolean;
  dependencySummary: Array<{
    targetType: string;
    label: string;
    count: number;
    childIds: string[];
  }>;
  cascadeApproved: boolean;
  cascadeTargets: Array<{
    targetType: string;
    targetId: string;
    recordLabel: string;
  }>;
}

const dataDeletionRequestSchema = new Schema<IDataDeletionRequest>(
  {
    companyId: {
      type: Schema.Types.ObjectId,
      ref: "Company",
      required: true,
      index: true,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    targetType: {
      type: String,
      enum: DATA_DELETION_TARGET_TYPES,
      required: true,
      index: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    recordLabel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    status: {
      type: String,
      enum: DATA_DELETION_REQUEST_STATUSES,
      default: "PENDING",
      index: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, maxlength: 2000, default: "" },
    softDeletedAt: { type: Date, default: null },
    softDeleted: { type: Boolean, default: false },
    dependencySummary: {
      type: [
        new Schema(
          {
            targetType: { type: String, required: true },
            label: { type: String, required: true },
            count: { type: Number, required: true, min: 0 },
            childIds: { type: [String], default: [] },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    cascadeApproved: { type: Boolean, default: false },
    cascadeTargets: {
      type: [
        new Schema(
          {
            targetType: { type: String, required: true },
            targetId: { type: String, required: true },
            recordLabel: { type: String, required: true, default: "" },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true, versionKey: false },
);

dataDeletionRequestSchema.index({ companyId: 1, status: 1, createdAt: -1 });
dataDeletionRequestSchema.index({ targetType: 1, targetId: 1, status: 1 });

export const DataDeletionRequest = model<IDataDeletionRequest>(
  "DataDeletionRequest",
  dataDeletionRequestSchema,
);
