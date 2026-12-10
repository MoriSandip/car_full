import { z } from 'zod';
import {
  MAX_IMAGE_DATA_URL_LENGTH,
  MAX_IMAGE_SIZE_BYTES,
} from '../../app/utils/imageStorage';

const selfie = z
  .string()
  .min(1, 'A selfie is required')
  .max(MAX_IMAGE_DATA_URL_LENGTH, 'Selfie must be 15 MB or smaller')
  .regex(
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/,
    'Selfie must be a JPEG, PNG, or WebP image',
  )
  .refine(
    (value) =>
      Math.floor(((value.length - value.indexOf(',') - 1) * 3) / 4) <=
      MAX_IMAGE_SIZE_BYTES,
    {
      message: 'Selfie must be 15 MB or smaller',
    },
  );

const punchValidationSchema = z.object({
  body: z.object({
    selfie,
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
  }).refine(
    ({ latitude, longitude }) =>
      (latitude === undefined) === (longitude === undefined),
    "Provide both location coordinates or neither.",
  ),
});

export const AttendanceValidation = { punchValidationSchema };
