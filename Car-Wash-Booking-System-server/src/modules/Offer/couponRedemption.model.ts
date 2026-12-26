import { model, Schema } from "mongoose";
import { applyTenantScope } from "../../app/tenancy/tenantContext";

const couponRedemptionSchema = new Schema(
  {
    offerId: { type: Schema.Types.ObjectId, ref: "Offer", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    membershipId: { type: Schema.Types.ObjectId, ref: "Membership", unique: true, sparse: true },
    status: {
      type: String,
      enum: ["Reserved", "Consumed", "Released"],
      default: "Consumed",
      index: true,
    },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, versionKey: false },
);

couponRedemptionSchema.index({ offerId: 1, customerId: 1 });

applyTenantScope(couponRedemptionSchema);

export default model("CouponRedemption", couponRedemptionSchema);
