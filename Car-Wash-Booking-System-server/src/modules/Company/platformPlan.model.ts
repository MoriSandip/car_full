import { model, Schema } from "mongoose";
import {
  companyFeatureKeys,
  CompanyFeatures,
  CompanyLimits,
  defaultCompanyFeatures,
} from "./saas.types";

export interface IPlatformPlan {
  name: string;
  description?: string;
  price: number;
  currency: string;
  billingInterval: "MONTHLY" | "YEARLY";
  limits: CompanyLimits;
  features: CompanyFeatures;
  isActive: boolean;
}

const limitsSchema = new Schema<CompanyLimits>(
  {
    maxBookingsPerMonth: { type: Number, min: 0, default: null },
    maxWorkers: { type: Number, min: 0, default: null },
    maxSocieties: { type: Number, min: 0, default: null },
  },
  { _id: false },
);

const defaultFeatures = defaultCompanyFeatures();
const featuresSchema = new Schema<CompanyFeatures>(
  Object.fromEntries(
    companyFeatureKeys.map((key) => [
      key,
      { type: Boolean, default: defaultFeatures[key] },
    ]),
  ),
  { _id: false },
);

const platformPlanSchema = new Schema<IPlatformPlan>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, trim: true, maxlength: 500, default: "" },
    price: { type: Number, required: true, min: 0 },
    currency: { type: String, trim: true, uppercase: true, default: "INR" },
    billingInterval: {
      type: String,
      enum: ["MONTHLY", "YEARLY"],
      default: "MONTHLY",
      required: true,
    },
    limits: { type: limitsSchema, default: () => ({}) },
    features: { type: featuresSchema, default: () => defaultCompanyFeatures() },
    isActive: { type: Boolean, default: true, required: true },
  },
  { timestamps: true },
);

platformPlanSchema.index({ name: 1 }, { unique: true });

export const PlatformPlan = model<IPlatformPlan>(
  "PlatformPlan",
  platformPlanSchema,
);
