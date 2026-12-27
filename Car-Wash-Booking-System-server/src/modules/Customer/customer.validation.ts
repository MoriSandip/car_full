import { z } from 'zod';
import {
  isValidImageReference,
  MAX_IMAGE_BASE64_LENGTH,
} from '../../app/utils/imageStorage';
import { CUSTOMER_STATUS } from './customer.constant';

const registerCustomerValidationSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters'),
    email: z.string().trim().email('Enter a valid email'),
    phone: z.string().trim().min(10, 'Enter a valid phone number'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    companyId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    address: z.string().trim().optional(),
    hideOffersAndAds: z.boolean().optional(),
    profileImage: z
      .object({
        image: z
          .string()
          .min(4)
          .max(MAX_IMAGE_BASE64_LENGTH)
          .regex(/^[A-Za-z0-9+/]+={0,2}$/),
        mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
      })
      .optional(),
  }),
});

const customerLoginValidationSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Enter a valid email'),
    password: z.string().min(1, 'Password is required'),
  }),
});

const updateCustomerValidationSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).optional(),
      email: z.string().trim().email().optional(),
      phone: z.string().trim().min(10).optional(),
      address: z.string().trim().optional(),
      currentPassword: z.string().optional(),
      newPassword: z.string().min(8).optional(),
      confirmPassword: z.string().min(8).optional(),
      imageUrl: z
        .string()
        .trim()
        .max(2048)
        .refine(isValidImageReference, 'Invalid image URL or local image path')
        .optional()
        .or(z.literal('')),
      status: z.nativeEnum(CUSTOMER_STATUS).optional(),
    })
    .superRefine((data, ctx) => {
      if (data.newPassword || data.confirmPassword || data.currentPassword) {
        if (!data.currentPassword || !data.newPassword || !data.confirmPassword) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Current password, new password and confirm password are required' });
        } else if (data.newPassword !== data.confirmPassword) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['confirmPassword'], message: 'Confirm password must match new password' });
        }
      }
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field is required',
    }),
});

const updateMyProfileValidationSchema = z.object({
    body: z
      .object({
        name: z.string().trim().min(2).optional(),
        email: z.string().trim().email().optional(),
        phone: z.string().trim().min(10).optional(),
        address: z.string().trim().optional(),
        hideOffersAndAds: z.boolean().optional(),
        imageUrl: z
          .string()
          .trim()
          .max(2048)
          .refine(
            isValidImageReference,
            'Invalid image URL or local image path',
          )
          .optional()
          .or(z.literal('')),
      })
      .refine((data) => Object.keys(data).length > 0, {
        message: 'At least one profile field is required',
      }),
});

export const CustomerValidation = {
  registerCustomerValidationSchema,
  customerLoginValidationSchema,
  updateCustomerValidationSchema,
    updateMyProfileValidationSchema,
};