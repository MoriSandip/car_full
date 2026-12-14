import { Buffer } from 'buffer';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import httpStatus from 'http-status';
import AppError from '../../app/errors/AppError';
import config from '../../app/config';
import { EmailOtpThrottle } from './emailOtpThrottle.model';

const OTP_COOLDOWN_MS = 60 * 1000;
const REQUEST_WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 5;

export const createOtp = () => String(randomInt(100000, 1000000));

export const hashOtp = (
  purpose: string,
  role: string,
  email: string,
  code: string,
) => {
  if (!config.jwt_access_secret) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'Email verification is not configured.',
    );
  }
  return createHmac('sha256', config.jwt_access_secret)
    .update(`${purpose}:${role}:${email}:${code}`)
    .digest('hex');
};

export const enforceEmailOtpThrottle = async (
  email: string,
  retry = 0,
): Promise<void> => {
  if (!config.jwt_access_secret) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'Email verification is not configured.',
    );
  }
  const now = new Date();
  const key = createHmac('sha256', config.jwt_access_secret)
    .update(email)
    .digest('hex');
  const current = await EmailOtpThrottle.findById(key).lean();

  if (!current) {
    try {
      await EmailOtpThrottle.create({
        _id: key,
        requests: 1,
        windowStartedAt: now,
        lastRequestedAt: now,
        expiresAt: new Date(now.getTime() + REQUEST_WINDOW_MS),
      });
      return;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 11000 &&
        retry < 3
      ) {
        return enforceEmailOtpThrottle(email, retry + 1);
      }
      throw error;
    }
  }

  if (now.getTime() - current.lastRequestedAt.getTime() < OTP_COOLDOWN_MS) {
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      'Wait 60 seconds before requesting another code.',
    );
  }

  const windowExpired =
    now.getTime() - current.windowStartedAt.getTime() >= REQUEST_WINDOW_MS;
  if (!windowExpired && current.requests >= MAX_REQUESTS_PER_WINDOW) {
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      'Too many code requests. Please try again in 15 minutes.',
    );
  }

  const changed = windowExpired
    ? await EmailOtpThrottle.updateOne(
        { _id: key, windowStartedAt: current.windowStartedAt },
        {
          $set: {
            requests: 1,
            windowStartedAt: now,
            lastRequestedAt: now,
            expiresAt: new Date(now.getTime() + REQUEST_WINDOW_MS),
          },
        },
      )
    : await EmailOtpThrottle.updateOne(
        {
          _id: key,
          lastRequestedAt: current.lastRequestedAt,
          requests: { $lt: MAX_REQUESTS_PER_WINDOW },
        },
        {
          $inc: { requests: 1 },
          $set: {
            lastRequestedAt: now,
            expiresAt: new Date(now.getTime() + REQUEST_WINDOW_MS),
          },
        },
      );

  if (changed.modifiedCount !== 1) {
    if (retry < 3) {
      return enforceEmailOtpThrottle(email, retry + 1);
    }
    throw new AppError(
      httpStatus.TOO_MANY_REQUESTS,
      'A code was recently requested. Please wait before trying again.',
    );
  }
};

export const safeHashEquals = (left: string, right: string) => {
  const leftBuffer = Buffer.from(left, 'hex');
  const rightBuffer = Buffer.from(right, 'hex');
  if (leftBuffer.length !== rightBuffer.length || leftBuffer.length === 0) {
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
};
