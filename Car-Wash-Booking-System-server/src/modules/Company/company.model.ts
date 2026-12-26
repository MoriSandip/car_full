import { model, Schema } from "mongoose";
import { TCompany } from "./company.interface";
import {
  companyFeatureKeys,
  defaultCompanyFeatures,
  type CompanyFeatures,
} from "./saas.types";

const defaultFeatures = defaultCompanyFeatures();
const companyFeaturesSchema = new Schema<CompanyFeatures>(
  Object.fromEntries(
    companyFeatureKeys.map((key) => [
      key,
      { type: Boolean, default: defaultFeatures[key] },
    ]),
  ),
  { _id: false },
);

const companyLimitsSchema = new Schema(
  {
    maxBookingsPerMonth: { type: Number, min: 0, default: null },
    maxWorkers: { type: Number, min: 0, default: null },
    maxSocieties: { type: Number, min: 0, default: null },
  },
  { _id: false },
);

const companyBrandingSchema = new Schema(
  {
    logoUrl: { type: String, trim: true, maxlength: 2048, default: "" },
    appName: { type: String, trim: true, maxlength: 120, default: "" },
    supportEmail: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    supportPhone: { type: String, trim: true, maxlength: 30, default: "" },
    customDomain: { type: String, trim: true, lowercase: true, maxlength: 253, default: "" },
  },
  { _id: false },
);

const companySchema = new Schema<TCompany>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    address: { type: String, required: true, trim: true, maxlength: 250 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    state: { type: String, trim: true, maxlength: 100, default: "" },
    pincode: { type: String, trim: true, maxlength: 20, default: "" },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE"],
      default: "ACTIVE",
      required: true,
    },
    isDefault: { type: Boolean, default: false, immutable: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    planId: { type: Schema.Types.ObjectId, ref: "PlatformPlan", default: null },
    subscriptionStatus: {
      type: String,
      enum: ["UNASSIGNED", "TRIAL", "ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED"],
      default: "UNASSIGNED",
    },
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PENDING", "PAID", "OVERDUE"],
      default: "UNPAID",
    },
    subscriptionStartedAt: { type: Date, default: null },
    subscriptionRenewalAt: { type: Date, default: null },
    subscriptionPrice: { type: Number, min: 0, default: 0 },
    subscriptionCurrency: { type: String, trim: true, uppercase: true, default: "INR" },
    subscriptionNotes: { type: String, trim: true, maxlength: 1000, default: "" },
    limits: { type: companyLimitsSchema, default: () => ({}) },
    features: { type: companyFeaturesSchema, default: () => defaultCompanyFeatures() },
    branding: { type: companyBrandingSchema, default: () => ({}) },
  },
  { timestamps: true },
);

companySchema.index(
  { isDefault: 1 },
  { unique: true, partialFilterExpression: { isDefault: true } },
);
companySchema.index({ email: 1 }, { unique: true });
companySchema.index(
  { "branding.customDomain": 1 },
  {
    unique: true,
    partialFilterExpression: {
      "branding.customDomain": { $type: "string", $gt: "" },
    },
  },
);

export const Company = model<TCompany>("Company", companySchema);
