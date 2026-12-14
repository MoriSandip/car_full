import { RequestHandler, Router } from 'express';
import { z } from 'zod';
import httpStatus from 'http-status';
import multer from 'multer';
import auth from '../../app/middlewares/auth';
import validateRequest from '../../app/middlewares/validateRequest';
import AppError from '../../app/errors/AppError';
import {
  MAX_IMAGE_BASE64_LENGTH,
  MAX_IMAGE_SIZE_BYTES,
} from '../../app/utils/imageStorage';
import uploadRateLimiter from '../../app/middlewares/uploadRateLimiter';
import { ImageUploadController } from './imageUpload.controller';

const imageUploadValidationSchema = z.object({
  body: z.object({
    image: z
      .string()
      .min(4)
      .max(MAX_IMAGE_BASE64_LENGTH)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  }),
});

const router = Router();
const multipartImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
    fields: 1,
    parts: 2,
  },
  fileFilter: (_request, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      callback(
        new AppError(
          httpStatus.BAD_REQUEST,
          'Choose a JPEG, PNG, or WebP image.',
        ),
      );
      return;
    }
    callback(null, true);
  },
}).single('image');

export const parseImageUpload: RequestHandler = (request, response, next) => {
  multipartImageUpload(request, response, error => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      next(
        new AppError(
          error.code === 'LIMIT_FILE_SIZE' ? 413 : httpStatus.BAD_REQUEST,
          error.code === 'LIMIT_FILE_SIZE'
            ? 'Image must be 15 MB or smaller.'
            : 'Upload one image using the image field.',
        ),
      );
      return;
    }
    next(error);
  });
};

const validateImageUpload: RequestHandler = (request, response, next) => {
  if (request.file) {
    next();
    return;
  }
  validateRequest(imageUploadValidationSchema)(request, response, next);
};

router.post(
  '/images',
  uploadRateLimiter,
  auth('admin', 'user', 'CUSTOMER', 'WORKER'),
  parseImageUpload,
  validateImageUpload,
  ImageUploadController.uploadImage,
);

export const ImageUploadRoutes = router;
