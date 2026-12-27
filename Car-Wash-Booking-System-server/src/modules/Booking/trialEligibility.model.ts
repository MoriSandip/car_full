import { Schema, model } from 'mongoose';
import { applyTenantScope } from '../../app/tenancy/tenantContext';

export type TTrialEligibility = {
  companyId?: Schema.Types.ObjectId;
  phoneKey: string;
  vehicleKey: string;
  bookingId: Schema.Types.ObjectId;
  customerId: Schema.Types.ObjectId;
  societyId: Schema.Types.ObjectId;
  status: 'Reserved' | 'Used';
  usedAt?: Date | null;
};

const trialEligibilitySchema = new Schema<TTrialEligibility>(
  {
    phoneKey: { type: String, required: true, select: false },
    vehicleKey: { type: String, required: true, select: false },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'NewBooking',
      required: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
      required: true,
    },
    status: {
      type: String,
      enum: ['Reserved', 'Used'],
      default: 'Reserved',
      required: true,
    },
    usedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

trialEligibilitySchema.index(
  { companyId: 1, phoneKey: 1 },
  { unique: true, name: 'unique_trial_phone_per_company' },
);
trialEligibilitySchema.index(
  { companyId: 1, vehicleKey: 1 },
  { unique: true, name: 'unique_trial_vehicle_per_company' },
);
trialEligibilitySchema.index({ bookingId: 1 }, { unique: true });

applyTenantScope(trialEligibilitySchema);

export const TrialEligibility = model<TTrialEligibility>(
  'TrialEligibility',
  trialEligibilitySchema,
);
