import { z } from 'zod';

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

export const UserValidation = {
  userValidationSchema,
  loginValidationSchema,
};
