import { Types } from "mongoose";
import type {
  CompanyBranding,
  CompanyFeatures,
  CompanyLimits,
  SubscriptionPaymentStatus,
  SubscriptionStatus,
} from "./saas.types";

export type TCompany = {
  _id?: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state?: string;
  pincode?: string;
  status: "ACTIVE" | "INACTIVE";
  isDefault: boolean;
  createdBy?: Types.ObjectId;
  planId?: Types.ObjectId | null;
  subscriptionStatus?: SubscriptionStatus;
  paymentStatus?: SubscriptionPaymentStatus;
  subscriptionStartedAt?: Date | null;
  subscriptionRenewalAt?: Date | null;
  subscriptionPrice?: number;
  subscriptionCurrency?: string;
  subscriptionNotes?: string;
  limits?: CompanyLimits;
  features?: CompanyFeatures;
  branding?: CompanyBranding;
  createdAt?: Date;
  updatedAt?: Date;
};
