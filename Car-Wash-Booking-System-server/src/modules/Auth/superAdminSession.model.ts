import { model, Schema, Types } from 'mongoose';

export interface ISuperAdminSession {
  _id: string;
  userId: Types.ObjectId;
  sessionVersion: number;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  revokedAt?: Date | null;
}

const superAdminSessionSchema = new Schema<ISuperAdminSession>(
  {
    _id: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sessionVersion: { type: Number, required: true, min: 0 },
    ip: { type: String, maxlength: 100 },
    userAgent: { type: String, maxlength: 500 },
    createdAt: { type: Date, required: true },
    lastSeenAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
  },
  { versionKey: false },
);

superAdminSessionSchema.index({ userId: 1, sessionVersion: 1, expiresAt: 1 });
superAdminSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const SuperAdminSession = model<ISuperAdminSession>(
  'SuperAdminSession',
  superAdminSessionSchema,
);
