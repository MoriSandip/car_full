import { model, Schema } from 'mongoose';

type TEmailOtpThrottle = {
  _id: string;
  requests: number;
  windowStartedAt: Date;
  lastRequestedAt: Date;
  expiresAt: Date;
};

const emailOtpThrottleSchema = new Schema<TEmailOtpThrottle>(
  {
    _id: { type: String, required: true },
    requests: { type: Number, required: true, default: 0 },
    windowStartedAt: { type: Date, required: true },
    lastRequestedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

emailOtpThrottleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const EmailOtpThrottle = model<TEmailOtpThrottle>(
  'EmailOtpThrottle',
  emailOtpThrottleSchema,
);
