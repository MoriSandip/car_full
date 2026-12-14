import { z } from "zod";
import { isValidImageReference } from "../../app/utils/imageStorage";
import { SUPPORTABLE_ADMIN_PAGES } from "../Settings/settings.constants";
import { companyFeatureKeys } from "./saas.types";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ID");
const domainName = z
  .string()
  .trim()
  .max(253)
  .regex(
    /^(?=.{1,253}$)(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/i,
  )
  .or(z.literal(""));

const limitsSchema = z.object({
  maxBookingsPerMonth: z.number().int().min(0).nullable(),
  maxWorkers: z.number().int().min(0).nullable(),
  maxSocieties: z.number().int().min(0).nullable(),
}).strict();

const featuresSchema = z.object(
  Object.fromEntries(companyFeatureKeys.map((key) => [key, z.boolean()])),
).strict();

const createCompanySchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(120),
      email: z.string().trim().email().max(254),
      phone: z.string().trim().min(1).max(30),
      address: z.string().trim().min(1).max(250),
      city: z.string().trim().min(1).max(100),
      state: z.string().trim().max(100).optional(),
      pincode: z.string().trim().max(20).optional(),
    })
    .strict(),
});

const updateCompanyStatusSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({ status: z.enum(["ACTIVE", "INACTIVE"]) }).strict(),
});

const createPlanSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(80),
    description: z.string().trim().max(500).optional(),
    price: z.number().finite().min(0),
    currency: z.string().trim().length(3).default("INR"),
    billingInterval: z.enum(["MONTHLY", "YEARLY"]),
    limits: limitsSchema,
    features: featuresSchema,
    isActive: z.boolean().optional(),
  }).strict(),
});

const updatePlanSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    name: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(500).optional(),
    price: z.number().finite().min(0).optional(),
    currency: z.string().trim().length(3).optional(),
    billingInterval: z.enum(["MONTHLY", "YEARLY"]).optional(),
    limits: limitsSchema.partial().optional(),
    features: featuresSchema.partial().optional(),
    isActive: z.boolean().optional(),
  }).strict().refine((body) => Object.keys(body).length > 0, "Provide at least one plan field."),
});

const updateSubscriptionSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    planId: objectId.nullable(),
    status: z.enum(["TRIAL", "ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED"]),
    paymentStatus: z.enum(["UNPAID", "PENDING", "PAID", "OVERDUE"]),
    startedAt: z.coerce.date().nullable().optional(),
    renewalAt: z.coerce.date().nullable().optional(),
    price: z.number().finite().min(0).optional(),
    notes: z.string().trim().max(1000).optional(),
  }).strict(),
});

const updateFeaturesSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    features: featuresSchema.partial(),
  }).strict(),
});

const updateBrandingSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    logoUrl: z
      .string()
      .trim()
      .max(2048)
      .refine(isValidImageReference, "Invalid logo URL or local image path")
      .or(z.literal(""))
      .optional(),
    appName: z.string().trim().max(120).optional(),
    supportEmail: z.string().trim().email().max(254).or(z.literal("")).optional(),
    supportPhone: z.string().trim().max(30).optional(),
    customDomain: domainName.optional(),
  }).strict().refine((body) => Object.keys(body).length > 0, "Provide at least one branding field."),
});

const companyReportsSchema = z.object({
  query: z.object({
    from: z.coerce.date(),
    to: z.coerce.date(),
    companyId: objectId.optional(),
  }).refine(({ from, to }) => from <= to, {
    message: "The start date must be on or before the end date.",
  }),
});

const companyImportSchema = z.object({
  params: z.object({
    id: objectId,
    type: z.enum(["customers", "vehicles", "services", "workers"]),
  }),
  body: z.object({
    rows: z.array(z.record(z.string(), z.string())).min(1).max(500),
  }).strict(),
});

const supportSessionParamsSchema = z.object({
  params: z.object({ id: objectId }),
});

const createSupportRequestSchema = z.object({
  body: z.object({
    requestedPage: z.enum(SUPPORTABLE_ADMIN_PAGES),
    accessLevel: z.enum(["VIEW", "EDIT"]),
    description: z.string().trim().min(10).max(2000),
  }).strict(),
});

const supportRequestIdSchema = z.object({
  params: z.object({ id: objectId }),
});

const supportRequestListSchema = z.object({
  query: z.object({
    status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sortBy: z.enum([
      "companyId", "openedBy", "requestedPage", "accessLevel", "description",
      "status", "createdAt", "updatedAt",
    ]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }).strict(),
});

const mySupportRequestListSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sortBy: z.enum([
      "requestedPage", "accessLevel", "description", "status", "createdAt", "updatedAt",
    ]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }).strict(),
});

const supportRequestReopenSchema = z.object({
  params: z.object({ id: objectId }),
});

const dataDeletionTargetType = z.enum([
  "society",
  "flat",
  "car",
  "customer",
  "worker",
  "wash-service",
  "plan",
  "membership",
  "booking",
  "worker-shift",
  "attendance",
  "leave",
  "payroll",
  "inventory-item",
  "inventory-supplier",
  "inventory-stock",
  "inventory-purchase-order",
  "offer",
  "complaint",
  "payment-transaction",
]);

const createDataDeletionRequestSchema = z.object({
  body: z.object({
    targetType: dataDeletionTargetType,
    targetId: objectId,
    recordLabel: z.string().trim().min(1).max(500),
    reason: z.string().trim().min(10).max(2000),
  }).strict(),
});

const dataDeletionRequestIdSchema = z.object({
  params: z.object({ id: objectId }),
});

const dataDeletionReviewSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    reviewNote: z.string().trim().max(2000).optional().default(""),
    cascade: z.boolean().optional().default(false),
  }).strict(),
});

const dataDeletionListSchema = z.object({
  query: z.object({
    status: z.enum(["PENDING", "APPROVED", "REJECTED", "CANCELLED"]).optional(),
    companyId: objectId.optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }).strict(),
});

export const CompanyValidation = {
  createCompanySchema,
  updateCompanyStatusSchema,
  createPlanSchema,
  updatePlanSchema,
  updateSubscriptionSchema,
  updateFeaturesSchema,
  updateBrandingSchema,
  companyReportsSchema,
  companyImportSchema,
  supportSessionParamsSchema,
  createSupportRequestSchema,
  supportRequestIdSchema,
  supportRequestListSchema,
  mySupportRequestListSchema,
  supportRequestReopenSchema,
  createDataDeletionRequestSchema,
  dataDeletionRequestIdSchema,
  dataDeletionReviewSchema,
  dataDeletionListSchema,
};
