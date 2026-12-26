import { model, Schema, Types } from "mongoose";
import { applyTenantScope } from "../../app/tenancy/tenantContext";

export type TLeaveRequest = {
  createdAt?: Date;
  updatedAt?: Date;
  workerId: Types.ObjectId;
  startDate: string;
  endDate: string;
  leaveType: "Paid" | "Unpaid";
  halfDay: boolean;
  reason: string;
  requestType: "Leave" | "TaskPause";
  bookingId?: Types.ObjectId;
  status: "Pending" | "Approved" | "Rejected" | "Cancelled";
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  reviewNote?: string;
  isDeleted?: boolean;
};

const leaveRequestSchema = new Schema<TLeaveRequest>(
  {
    workerId: { type: Schema.Types.ObjectId, ref: "Worker", required: true, index: true },
    startDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    endDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    leaveType: { type: String, enum: ["Paid", "Unpaid"], required: true },
    halfDay: { type: Boolean, default: false },
    reason: { type: String, required: true, trim: true, maxlength: 1000 },
    requestType: {
      type: String,
      enum: ["Leave", "TaskPause"],
      default: "Leave",
      index: true,
    },
    bookingId: { type: Schema.Types.ObjectId, ref: "NewBooking", default: null },
    status: { type: String, enum: ["Pending", "Approved", "Rejected", "Cancelled"], default: "Pending", index: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: Date,
    reviewNote: { type: String, trim: true, maxlength: 1000 },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, versionKey: false },
);

leaveRequestSchema.index({ workerId: 1, startDate: 1, endDate: 1, status: 1 });

applyTenantScope(leaveRequestSchema);

export const LeaveRequest = model<TLeaveRequest>("LeaveRequest", leaveRequestSchema);
