import { z } from 'zod';
import { MAX_IMAGE_BASE64_LENGTH } from '../../app/utils/imageStorage';

const userValidationSchema = z.object({
  body: z.object({
    name: z.string({
      error: 'name must be string',
    }),
    imageUrl: z.string({
      error: 'imageUrl must be string',
    }),
    email: z
      .string({
        error: 'email must be string',
      })
      .email(),
    password: z
      .string()
      .min(8, { message: 'Password must be at least 8 characters' })
      .max(20, { message: 'Password can not be more than 20 characters' }),
    phone: z.string({
      error: 'phone must be string',
    }),
    role: z.enum(['admin', 'user', 'worker']).default('user'),
    companyId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    adminRoleId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  }),
});

const loginValidationSchema = z.object({
  body: z.object({
    email: z
      .string({
        error: 'email must be string',
      })
      .email(),
    password: z.string({ error: 'Password is required' }),
  }),
});

const superAdminLoginValidationSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(1).max(128),
  }).strict(),
});

const superAdminSessionIdValidationSchema = z.object({
  params: z.object({
    sessionId: z.string().uuid(),
  }),
});

const superAdminRegistrationValidationSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(7).max(30),
    password: z.string().min(12).max(128),
    setupSecret: z.string().min(32).max(256),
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
  }).strict(),
});

export const UserValidation = {
  userValidationSchema,
  loginValidationSchema,
  superAdminLoginValidationSchema,
  superAdminSessionIdValidationSchema,
  superAdminRegistrationValidationSchema,
};
