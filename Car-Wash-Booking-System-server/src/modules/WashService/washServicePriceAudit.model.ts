import { model, Schema, Types } from "mongoose";
import { applyTenantScope } from "../../app/tenancy/tenantContext";

export interface IWashServicePriceAudit {
  washServiceId: Types.ObjectId;
  previousPrice: number;
  newPrice: number;
  changedBy: Types.ObjectId;
  createdAt?: Date;
}

const washServicePriceAuditSchema = new Schema<IWashServicePriceAudit>(
  {
    washServiceId: {
      type: Schema.Types.ObjectId,
      ref: "WashService",
      required: true,
      index: true,
    },
    previousPrice: { type: Number, required: true, min: 0 },
    newPrice: { type: Number, required: true, min: 0 },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

washServicePriceAuditSchema.index({ washServiceId: 1, createdAt: -1 });
applyTenantScope(washServicePriceAuditSchema);

export const WashServicePriceAudit = model<IWashServicePriceAudit>(
  "WashServicePriceAudit",
  washServicePriceAuditSchema,
);
