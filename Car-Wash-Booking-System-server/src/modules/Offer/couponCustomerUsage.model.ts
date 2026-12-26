import { model, Schema, Types } from "mongoose";
import { applyTenantScope } from "../../app/tenancy/tenantContext";

export interface ICouponCustomerUsage {
  offerId: Types.ObjectId;
  customerId: Types.ObjectId;
  usageCount: number;
  isDeleted?: boolean;
}

const couponCustomerUsageSchema = new Schema<ICouponCustomerUsage>(
  {
    offerId: {
      type: Schema.Types.ObjectId,
      ref: "Offer",
      required: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },
    usageCount: { type: Number, required: true, min: 0 },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, versionKey: false },
);

couponCustomerUsageSchema.index(
  { offerId: 1, customerId: 1 },
  { unique: true },
);
applyTenantScope(couponCustomerUsageSchema);

export const CouponCustomerUsage = model<ICouponCustomerUsage>(
  "CouponCustomerUsage",
  couponCustomerUsageSchema,
);
