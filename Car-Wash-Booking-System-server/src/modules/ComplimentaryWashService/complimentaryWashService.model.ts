import { Schema, model } from "mongoose";
import { applyTenantScope } from "../../app/tenancy/tenantContext";
import { IComplimentaryWashService } from "./complimentaryWashService.interface";

const complimentaryWashServiceSchema =
  new Schema<IComplimentaryWashService>(
    {
      name: {
        type: String,
        required: true,
        trim: true,
        maxlength: 120,
      },
      description: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: "",
      },
      durationMinutes: {
        type: Number,
        required: true,
        min: 1,
      },
      requiresWater: { type: Boolean, default: true },
      status: {
        type: String,
        enum: ["Active", "Inactive"],
        default: "Active",
        required: true,
      },
      isDeleted: {
        type: Boolean,
        default: false,
      },
    },
    { timestamps: true },
  );

complimentaryWashServiceSchema.index({ name: 1, isDeleted: 1 });
applyTenantScope(complimentaryWashServiceSchema);

const ComplimentaryWashService = model<IComplimentaryWashService>(
  "ComplimentaryWashService",
  complimentaryWashServiceSchema,
);

export default ComplimentaryWashService;
