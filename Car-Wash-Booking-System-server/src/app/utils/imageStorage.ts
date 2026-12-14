import path from 'node:path';
import type { Request } from 'express';
import httpStatus from 'http-status';
import AppError from '../errors/AppError';
import config from '../config';

export const IMAGE_UPLOAD_DIRECTORY = path.resolve(
  process.cwd(),
  'uploads/images',
);
export const MAX_IMAGE_SIZE_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_BASE64_LENGTH =
  Math.ceil((MAX_IMAGE_SIZE_BYTES * 4) / 3) + 4;
export const MAX_IMAGE_DATA_URL_LENGTH = MAX_IMAGE_BASE64_LENGTH + 32;

export const isValidImageReference = (value: string) => {
  if (/^\/?(?:api\/v\d+\/)?uploads\/images\/[A-Za-z0-9._-]+$/.test(value)) {
    return true;
  }

  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

export const getPublicApiOrigin = (
  request: Pick<Request, 'get' | 'protocol'>,
) => {
  const requestHost = request.get('host');
  const requestOrigin = requestHost
    ? `${request.protocol}://${requestHost}`
    : '';
  const ngrokPublicOrigin = process.env.NGROK_PUBLIC_ORIGIN?.trim();
  const configuredOrigin = config.api_public_url?.trim();
  const preferConfiguredOrigin =
    process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const origin =
    ngrokPublicOrigin ||
    (preferConfiguredOrigin
      ? configuredOrigin || requestOrigin
      : requestOrigin || configuredOrigin);

  if (!origin) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'The public API address is not configured for image uploads.',
    );
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'The public API address is invalid for image uploads.',
    );
  }
  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'The public API address must use HTTP or HTTPS.',
    );
  }

  return parsedOrigin.origin;
};
