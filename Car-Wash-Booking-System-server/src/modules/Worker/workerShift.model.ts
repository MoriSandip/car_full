import { model, Schema, Types } from "mongoose";
import { applyTenantScope } from "../../app/tenancy/tenantContext";

export type TWorkerShift = {
  workerId: Types.ObjectId;
  societyId: Types.ObjectId;
  shiftDate: string;
  startTime: string;
  endTime: string;
  assignedBy: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
  isDeleted?: boolean;
};

const workerShiftSchema = new Schema<TWorkerShift>(
  {
    workerId: {
      type: Schema.Types.ObjectId,
      ref: "Worker",
      required: true,
      index: true,
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: "Society",
      required: true,
      index: true,
    },
    shiftDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    startTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    endTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, versionKey: false },
);

workerShiftSchema.index({ workerId: 1, shiftDate: 1 }, { unique: true });
workerShiftSchema.index({ societyId: 1, shiftDate: 1, startTime: 1 });
applyTenantScope(workerShiftSchema);

export const WorkerShift = model<TWorkerShift>(
  "WorkerShift",
  workerShiftSchema,
);
