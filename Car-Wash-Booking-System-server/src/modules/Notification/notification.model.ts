import { Schema, model, Types } from 'mongoose';

export type NotificationRole =
  | 'CUSTOMER'
  | 'WORKER'
  | 'ADMIN'
  | 'SUPER_ADMIN'
  | 'SYSTEM';

export interface INotification {
  eventKey: string;
  type: string;
  title: string;
  body: string;
  actorId?: Types.ObjectId;
  actorRole: NotificationRole;
  recipientId: Types.ObjectId;
  recipientRole: Exclude<NotificationRole, 'SYSTEM'>;
  referenceId?: Types.ObjectId;
  referenceType?: string;
  action: string;
  deepLink?: string;
  readAt?: Date | null;
  pushStatus: 'pending' | 'sent' | 'failed';
  pushErrorCode?: string;
  pushAttempts: number;
  pushSentAt?: Date | null;
}

const notificationSchema = new Schema<INotification>(
  {
    eventKey: { type: String, required: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    actorId: { type: Schema.Types.ObjectId, default: null },
    actorRole: {
      type: String,
      enum: ['CUSTOMER', 'WORKER', 'ADMIN', 'SUPER_ADMIN', 'SYSTEM'],
      required: true,
    },
    recipientId: { type: Schema.Types.ObjectId, required: true, index: true },
    recipientRole: {
      type: String,
      enum: ['CUSTOMER', 'WORKER', 'ADMIN', 'SUPER_ADMIN'],
      required: true,
    },
    referenceId: { type: Schema.Types.ObjectId, default: null },
    referenceType: { type: String, default: '' },
    action: { type: String, required: true },
    deepLink: { type: String, default: '' },
    readAt: { type: Date, default: null },
    pushStatus: {
      type: String,
      enum: ['pending', 'sent', 'failed'],
      default: 'pending',
    },
    pushErrorCode: { type: String, default: '' },
    pushAttempts: { type: Number, default: 0 },
    pushSentAt: { type: Date, default: null },
  },
  { timestamps: true },
);

notificationSchema.index({ eventKey: 1, recipientId: 1 }, { unique: true });
notificationSchema.index({ recipientId: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, readAt: 1 });

export const Notification = model<INotification>(
  'Notification',
  notificationSchema,
);
