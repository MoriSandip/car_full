import { model, Schema, Types } from "mongoose";
import { applyTenantScope } from "../../app/tenancy/tenantContext";

export type AnnouncementRecipientType = "All Users" | "Customers Only" | "Workers Only";

export interface IAnnouncement {
  title: string;
  description: string;
  recipientType: AnnouncementRecipientType;
  recipientCount: number;
  sentBy: Types.ObjectId;
  status: "Sent";
}

const announcementSchema = new Schema<IAnnouncement>(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    recipientType: {
      type: String,
      enum: ["All Users", "Customers Only", "Workers Only"],
      required: true,
    },
    recipientCount: { type: Number, required: true, min: 0, default: 0 },
    sentBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    status: { type: String, enum: ["Sent"], default: "Sent" },
  },
  { timestamps: true },
);

announcementSchema.index({ createdAt: -1 });
applyTenantScope(announcementSchema);

export const Announcement = model<IAnnouncement>("Announcement", announcementSchema);
