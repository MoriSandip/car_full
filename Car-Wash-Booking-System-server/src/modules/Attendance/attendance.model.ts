import mongoose, { Schema, Types } from 'mongoose';
import { applyTenantScope } from '../../app/tenancy/tenantContext';

export interface IAttendance {
  workerId: Types.ObjectId;
  societyId: Types.ObjectId;
  dateKey: string;
  punchInAt: Date;
  punchInSelfie: string;
  punchInLatitude?: number | null;
  punchInLongitude?: number | null;
  punchInDistanceMeters?: number | null;
  punchOutAt?: Date | null;
  punchOutSelfie?: string | null;
  punchOutLatitude?: number | null;
  punchOutLongitude?: number | null;
  punchOutDistanceMeters?: number | null;
  isDeleted?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const attendanceSchema = new Schema<IAttendance>(
  {
    workerId: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      required: true,
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: "Society",
      required: true,
      index: true,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    punchInAt: { type: Date, required: true },
    punchInSelfie: { type: String, required: true, select: false },
    punchInLatitude: { type: Number, default: null, min: -90, max: 90 },
    punchInLongitude: { type: Number, default: null, min: -180, max: 180 },
    punchInDistanceMeters: { type: Number, default: null, min: 0 },
    punchOutAt: { type: Date, default: null },
    punchOutSelfie: { type: String, default: null, select: false },
    punchOutLatitude: { type: Number, default: null, min: -90, max: 90 },
    punchOutLongitude: { type: Number, default: null, min: -180, max: 180 },
    punchOutDistanceMeters: { type: Number, default: null, min: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

attendanceSchema.index({ workerId: 1, dateKey: 1 }, { unique: true });

applyTenantScope(attendanceSchema);

export const Attendance = mongoose.model<IAttendance>(
  'Attendance',
  attendanceSchema,
);
