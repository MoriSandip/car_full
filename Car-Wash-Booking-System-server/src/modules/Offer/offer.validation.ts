import { z } from "zod";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid Plan ID");
const offerFields = {
  planId: objectId.optional(),
  title: z.string().trim().min(1, "Offer title is required").max(100),
  description: z.string().trim().max(1000).optional().default(""),
  discountType: z.enum(["Percentage", "Fixed"]).optional(),
  discountValue: z.coerce.number().finite().positive("Discount must be greater than zero").optional(),
  couponCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{4,30}$/i, "Coupon code must be 4-30 letters or numbers").optional(),
  usageLimit: z.coerce.number().int().positive().optional(),
  perCustomerLimit: z.coerce.number().int().positive().optional(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  status: z.enum(["Active", "Inactive"]).optional().default("Active"),
  imageUrl: z.string().trim().max(2048).optional(),
  kind: z.enum(["Offer", "Advertisement"]).optional(),
};

const validateDiscount = (data: {
  discountType?: "Percentage" | "Fixed";
  discountValue?: number;
  startDate?: Date;
  endDate?: Date;
}, context: z.RefinementCtx) => {
  if (
    data.discountType === "Percentage" &&
    data.discountValue !== undefined &&
    data.discountValue > 100
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Percentage discount cannot exceed 100%",
      path: ["discountValue"],
    });
  }
  if (
    data.startDate &&
    data.endDate &&
    data.endDate < data.startDate
  ) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: "End date must be on or after start date",
      path: ["endDate"],
    });
  }
};

const validateCreateOffer = (
  data: z.infer<z.ZodObject<typeof offerFields>>,
  context: z.RefinementCtx,
) => {
  if (data.kind !== "Advertisement") {
    if (!data.planId) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Plan is required for an offer",
        path: ["planId"],
      });
    }
    if (!data.discountType || data.discountValue === undefined) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Discount type and value are required for an offer",
        path: ["discountValue"],
      });
    }
  }
  validateDiscount(data, context);
};

export const createOfferValidationSchema = z.object({
  body: z.object(offerFields).superRefine(validateCreateOffer),
});

export const updateOfferValidationSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      planId: objectId.optional(),
      title: offerFields.title.optional(),
      description: z.string().trim().max(1000).optional(),
      discountType: z.enum(["Percentage", "Fixed"]).optional(),
      discountValue: z.coerce.number().finite().positive().optional(),
      couponCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{4,30}$/i, "Coupon code must be 4-30 letters or numbers").optional().or(z.literal("").transform(() => undefined)),
      usageLimit: z.coerce.number().int().positive().nullable().optional(),
      perCustomerLimit: z.coerce.number().int().positive().optional(),
      startDate: z.coerce.date().optional(),
      endDate: z.coerce.date().optional(),
      status: z.enum(["Active", "Inactive"]).optional(),
      imageUrl: z.string().trim().max(2048).optional().or(z.literal("")),
      kind: z.enum(["Offer", "Advertisement"]).optional(),
    })
    .superRefine(validateDiscount)
    .refine((body) => Object.keys(body).length > 0, "Provide at least one field"),
});

export const offerIdValidationSchema = z.object({
  params: z.object({ id: objectId }),
});
