import { Schema, model } from 'mongoose';
import { applyTenantScope } from '../../app/tenancy/tenantContext';
import { TSlots, slotModel } from './slots.interface';

const slotsSchema = new Schema<TSlots, slotModel>(
  {
    service: {
      type: Schema.Types.ObjectId,
      ref: 'Service',
    },
    washServiceId: {
      type: Schema.Types.ObjectId,
      ref: 'WashService',
    },
    date: { type: Date },
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
    isBooked: {
      type: String,
      enum: ['booked', 'available', 'canceled'],
      default: 'available',
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

slotsSchema.statics.isSlotByCustomId = async function (id: string) {
  return await Slot.findById(id);
};

applyTenantScope(slotsSchema);

export const Slot = model<TSlots, slotModel>('Slot', slotsSchema);
