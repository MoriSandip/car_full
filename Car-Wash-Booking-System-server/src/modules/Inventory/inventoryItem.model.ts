import { model, Schema } from "mongoose";
import { applyTenantScope } from "../../app/tenancy/tenantContext";

export const INVENTORY_UNITS = [
  "ml",
  "L",
  "g",
  "kg",
  "piece",
  "pack",
  "bottle",
  "box",
  "other",
] as const;

const inventoryItemSchema = new Schema(
  {
    sku: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    category: { type: String, required: true, trim: true, maxlength: 80 },
    unit: { type: String, enum: INVENTORY_UNITS, required: true },
    defaultUnitCost: { type: Number, min: 0, default: 0 },
    reorderLevel: { type: Number, min: 0, default: 0 },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true, versionKey: false },
);

inventoryItemSchema.index(
  { companyId: 1, sku: 1 },
  {
    unique: true,
    partialFilterExpression: { isDeleted: false },
    name: "unique_active_inventory_sku_per_company",
  },
);
inventoryItemSchema.index({ category: 1, isActive: 1, isDeleted: 1 });

applyTenantScope(inventoryItemSchema);

export const InventoryItem = model("InventoryItem", inventoryItemSchema);
