import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import httpStatus from 'http-status';
import AppError from '../../app/errors/AppError';
import {
  IMAGE_UPLOAD_DIRECTORY,
  MAX_IMAGE_BASE64_LENGTH,
  MAX_IMAGE_SIZE_BYTES,
} from '../../app/utils/imageStorage';
const MIME_SIGNATURES = {
  'image/jpeg': (image: Buffer) =>
    image.length >= 3 &&
    image[0] === 0xff &&
    image[1] === 0xd8 &&
    image[2] === 0xff,
  'image/png': (image: Buffer) =>
    image.length >= 8 &&
    image.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ),
  'image/webp': (image: Buffer) =>
    image.length >= 12 &&
    image.toString('ascii', 0, 4) === 'RIFF' &&
    image.toString('ascii', 8, 12) === 'WEBP',
};
const IMAGE_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
} as const;
const isAllowedMimeType = (
  mimeType: string,
): mimeType is keyof typeof MIME_SIGNATURES => mimeType in MIME_SIGNATURES;

const storeImage = async (
  image: Buffer,
  mimeType: string,
  publicApiOrigin: string,
) => {
  if (
    !isAllowedMimeType(mimeType) ||
    image.length === 0 ||
    image.length > MAX_IMAGE_SIZE_BYTES ||
    !MIME_SIGNATURES[mimeType](image)
  ) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'Image content does not match an allowed image type or size.',
    );
  }
  if (process.env.VERCEL) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      'Local image storage requires a persistent server filesystem; Vercel serverless storage is not persistent.',
    );
  }

  await mkdir(IMAGE_UPLOAD_DIRECTORY, { recursive: true });
  const filename = `${randomUUID()}${IMAGE_EXTENSIONS[mimeType]}`;
  await writeFile(
    path.join(IMAGE_UPLOAD_DIRECTORY, filename),
    image,
    { flag: 'wx' },
  );

  const imagePath = `/uploads/images/${filename}`;
  return {
    url: new URL(imagePath, publicApiOrigin).toString(),
    path: imagePath,
  };
};

const uploadImageBuffer = async (
  image: Buffer,
  mimeType: string,
  publicApiOrigin: string,
) => storeImage(image, mimeType, publicApiOrigin);

const uploadImage = async (
  base64Image: string,
  mimeType: string,
  publicApiOrigin: string,
) => {
  const isValidBase64 =
    base64Image.length > 0 &&
    base64Image.length <= MAX_IMAGE_BASE64_LENGTH &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(base64Image) &&
    base64Image.length % 4 === 0;
  if (!isValidBase64) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid image upload.');
  }

  const image = Buffer.from(base64Image, 'base64');
  if (image.toString('base64') !== base64Image) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid image upload.');
  }
  return storeImage(image, mimeType, publicApiOrigin);
};

const uploadDataUrl = async (imageDataUrl: string, publicApiOrigin: string) => {
  const match =
    /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(
      imageDataUrl,
    );
  if (!match) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid image upload.');
  }
  return uploadImage(match[2], match[1], publicApiOrigin);
};

export const ImageUploadService = {
  uploadImage,
  uploadImageBuffer,
  uploadDataUrl,
};
