import { model, Schema, Types } from "mongoose";

export interface ICompanySupportSession {
  actorId: Types.ObjectId;
  companyId: Types.ObjectId;
  tokenHash: string;
  expiresAt: Date;
  endedAt?: Date;
}

const companySupportSessionSchema = new Schema<ICompanySupportSession>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    companyId: { type: Schema.Types.ObjectId, ref: "Company", required: true },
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
