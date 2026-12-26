import { model, Schema, Types } from "mongoose";

type SuperAdminBootstrap = {
  _id: string;
  userId?: Types.ObjectId;
  createdAt?: Date;
};

const superAdminBootstrapSchema = new Schema<SuperAdminBootstrap>(
  {
    _id: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false },
);

export const SuperAdminBootstrapMarker = model<SuperAdminBootstrap>(
  "SuperAdminBootstrap",
  superAdminBootstrapSchema,
);
