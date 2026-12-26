import { z } from "zod";

const createBody = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional().default(""),
  durationMinutes: z.coerce.number().int().min(1),
  requiresWater: z.boolean().optional().default(true),
  status: z.enum(["Active", "Inactive"]).optional().default("Active"),
});

export const createComplimentaryWashServiceValidationSchema = z.object({
  body: createBody,
});

export const updateComplimentaryWashServiceValidationSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().max(1000).optional(),
    durationMinutes: z.coerce.number().int().min(1).optional(),
    requiresWater: z.boolean().optional(),
    status: z.enum(["Active", "Inactive"]).optional(),
  }),
});

export const complimentaryWashServiceIdValidationSchema = z.object({
  params: z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid free wash service ID"),
  }),
});
