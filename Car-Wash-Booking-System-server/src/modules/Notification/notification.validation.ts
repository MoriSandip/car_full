import { z } from 'zod';

const deviceTokenSchema = z.object({
  body: z.object({
    token: z.string().trim().min(20).max(4096),
    platform: z.enum(['android', 'ios', 'web']),
    deviceId: z.string().trim().max(128).optional(),
  }),
});

const markReadSchema = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
});

const listSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    unreadOnly: z.enum(['true', 'false']).optional(),
  }),
});

export const NotificationValidation = {
  deviceTokenSchema,
  markReadSchema,
  listSchema,
};
