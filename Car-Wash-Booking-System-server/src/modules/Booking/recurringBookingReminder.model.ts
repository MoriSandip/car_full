import { model, Schema, Types } from 'mongoose';
import { applyTenantScope } from '../../app/tenancy/tenantContext';

export interface IRecurringBookingReminder {
  customerId: Types.ObjectId;
  societyId: Types.ObjectId;
  sourceBookingId: Types.ObjectId;
  serviceNameSnapshot: string;
  bookingTime: string;
  dayOfMonth: number;
  endDate: Date;
  nextOccurrenceDate: Date;
  nextReminderAt: Date;
  status: 'Active' | 'Cancelled' | 'Completed';
  reminderClaimedAt?: Date | null;
  isDeleted?: boolean;
}

const recurringBookingReminderSchema = new Schema<IRecurringBookingReminder>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
      required: true,
      index: true,
    },
    sourceBookingId: {
      type: Schema.Types.ObjectId,
      ref: 'NewBooking',
      required: true,
      unique: true,
    },
    serviceNameSnapshot: { type: String, required: true, trim: true },
    bookingTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    dayOfMonth: { type: Number, required: true, min: 1, max: 31 },
    endDate: { type: Date, required: true },
    nextOccurrenceDate: { type: Date, required: true },
    nextReminderAt: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['Active', 'Cancelled', 'Completed'],
      default: 'Active',
      index: true,
    },
    reminderClaimedAt: { type: Date, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, versionKey: false },
);

recurringBookingReminderSchema.index({
  status: 1,
  nextReminderAt: 1,
});

applyTenantScope(recurringBookingReminderSchema);

export const RecurringBookingReminder = model<IRecurringBookingReminder>(
  'RecurringBookingReminder',
  recurringBookingReminderSchema,
);
