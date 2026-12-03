import { model, Schema, Types } from "mongoose";
import { SUPPORTABLE_ADMIN_PAGES } from "../Settings/settings.constants";

export interface ICompanySupportSession {
  actorId: Types.ObjectId;
  companyId: Types.ObjectId;
  supportRequestId: Types.ObjectId;
  requestedPage: (typeof SUPPORTABLE_ADMIN_PAGES)[number];
  accessLevel: "VIEW" | "EDIT";
  tokenHash: string;
  expiresAt: Date;
  endedAt?: Date;
}

const companySupportSessionSchema = new Schema<ICompanySupportSession>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    companyId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
    supportRequestId: {
      type: Schema.Types.ObjectId,
      ref: "CompanySupportRequest",
      required: true,
      index: true,
    },
    requestedPage: { type: String, enum: SUPPORTABLE_ADMIN_PAGES, required: true },
    accessLevel: { type: String, enum: ["VIEW", "EDIT"], required: true },
    tokenHash: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false },
);

export const CompanySupportSession = model<ICompanySupportSession>(
  "CompanySupportSession",
  companySupportSessionSchema,
);
