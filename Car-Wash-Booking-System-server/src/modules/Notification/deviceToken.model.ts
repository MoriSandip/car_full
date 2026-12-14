import { Schema, model, Types } from 'mongoose';
import type { NotificationRole } from './notification.model';

export type DeviceRole = Exclude<NotificationRole, 'SYSTEM'>;

export interface IDeviceToken {
  userId: Types.ObjectId;
  role: DeviceRole;
  token: string;
  platform: 'android' | 'ios' | 'web';
  deviceId?: string;
  active: boolean;
  lastSeenAt: Date;
}

const deviceTokenSchema = new Schema<IDeviceToken>(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    role: {
      type: String,
      enum: ['CUSTOMER', 'WORKER', 'ADMIN', 'SUPER_ADMIN'],
      required: true,
    },
    token: { type: String, required: true },
    platform: { type: String, enum: ['android', 'ios', 'web'], required: true },
    deviceId: { type: String, trim: true, maxlength: 128 },
    active: { type: Boolean, default: true },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

deviceTokenSchema.index({ userId: 1, role: 1, token: 1 }, { unique: true });
deviceTokenSchema.index({ token: 1, active: 1 });

export const DeviceToken = model<IDeviceToken>(
  'DeviceToken',
  deviceTokenSchema,
);
