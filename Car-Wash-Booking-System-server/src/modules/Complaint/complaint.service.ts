import { Types } from "mongoose";
import AppError from "../../app/errors/AppError";
import Booking from "../Booking/booking.model";
import { Customer } from "../Customer/customer.model";
import { User } from "../Auth/auth.model";
import { Car } from "../Car/car.model";
import { currentTenantContext } from "../../app/tenancy/tenantContext";
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  Complaint,
} from "./complaint.model";
import { isComplaintUnreadByAdmin } from "./complaint.utils";
import { ImageUploadService } from "../Upload/imageUpload.service";
import { NotificationService } from "../Notification/notification.service";

type TCreateComplaint = {
  category: string;
  subject: string;
  message: string;
  bookingId?: string;
  evidence?: string[];
};

type TComplaintStatus = (typeof COMPLAINT_STATUSES)[number];
type TComplaintPriority = (typeof COMPLAINT_PRIORITIES)[number];

type TReply = {
  message: string;
  status?: TComplaintStatus;
  priority?: TComplaintPriority;
};

const ticketNumberFor = (id: Types.ObjectId) =>
  `CS-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${id.toString().slice(-8).toUpperCase()}`;

const appendMessage = (
  ticket: InstanceType<typeof Complaint>,
  senderRole: "CUSTOMER" | "ADMIN",
  senderId: string,
  content: string,
) => {
  ticket.messages.push({
    senderRole,
    senderId: new Types.ObjectId(senderId),
    message: content.trim(),
    createdAt: new Date(),
  });
  ticket.lastMessageAt = new Date();
  if (senderRole === "CUSTOMER") {
    ticket.lastCustomerMessageAt = ticket.lastMessageAt;
  }
};

const setTicketState = (
  ticket: InstanceType<typeof Complaint>,
  status?: TComplaintStatus,
  priority?: TComplaintPriority,
) => {
  if (status) {
    ticket.status = status;
    ticket.resolvedAt = status === "Resolved" ? new Date() : null;
    ticket.closedAt = status === "Closed" ? new Date() : null;
  }
  if (priority) ticket.priority = priority;
};

const getAdminComplaintScope = async () => {
  const societyIds = currentTenantContext()?.societyIds;
  if (!societyIds) return undefined;
  const [bookingIds, carCustomerIds, bookingCustomerIds] = await Promise.all([
    Booking.distinct("_id", { societyId: { $in: societyIds } }),
    Car.distinct("createdBy", {
      societyId: { $in: societyIds },
      createdByRole: "CUSTOMER",
      isDeleted: false,
    }),
    Booking.distinct("customerId", {
      societyId: { $in: societyIds },
      isDeleted: { $ne: true },
    }),
  ]);
  const customerIds = [...new Set([...carCustomerIds, ...bookingCustomerIds])];
  return {
    $or: [
      { bookingId: { $in: bookingIds } },
      { bookingId: null, customerId: { $in: customerIds } },
    ],
  };
};

const dispatchComplaintNotification = async (
  ticket: {
    _id: Types.ObjectId;
    customerId: Types.ObjectId;
    bookingId?: Types.ObjectId | null;
    updatedAt?: Date;
  },
  action:
    | "support.created"
    | "support.customer_message"
    | "support.admin_reply"
    | "support.updated",
  actorId: string | undefined,
  actorRole: "CUSTOMER" | "ADMIN",
) => {
  const recipients: Array<{ id: string; role: "CUSTOMER" | "ADMIN" }> = [];
  if (actorRole === "ADMIN") {
    recipients.push({ id: String(ticket.customerId), role: "CUSTOMER" });
  } else {
    const [customer, booking] = await Promise.all([
      Customer.findById(ticket.customerId).select("companyId"),
      ticket.bookingId
        ? Booking.findById(ticket.bookingId).select("societyId")
        : Promise.resolve(null),
    ]);
    const companyId =
      currentTenantContext()?.companyId || String(customer?.companyId || "");
    const adminScopes: Record<string, unknown>[] = [];
    if (booking?.societyId) adminScopes.push({ societyIds: booking.societyId });
    if (companyId) adminScopes.push({ companyId });
    if (adminScopes.length) {
      const admins = await User.find({
        role: "admin",
        isDeleted: { $ne: true },
        $or: adminScopes,
      }).select("_id");
      recipients.push(
        ...admins.map((admin) => ({ id: String(admin._id), role: "ADMIN" as const })),
      );
    }
  }

  const copy = {
    "support.created": ["New customer support request", "A customer opened a support request."],
    "support.customer_message": ["New support message", "A customer replied to a support request."],
    "support.admin_reply": ["Support team replied", "The support team replied to your request."],
    "support.updated": ["Support request updated", "The support team updated your request."],
  }[action];
  await NotificationService.notifyUsers(
    {
      eventKey: `${ticket._id}:${action}:${ticket.updatedAt?.getTime() || Date.now()}`,
      type: action,
      title: copy[0],
      body: copy[1],
      ...(actorId ? { actorId } : {}),
      actorRole,
      referenceId: String(ticket._id),
      referenceType: "complaint",
      action,
      deepLink: `deverp://support/${ticket._id}`,
      createdAt: ticket.updatedAt || new Date(),
    },
    recipients,
  );
};

const notifyComplaint = async (
  ...parameters: Parameters<typeof dispatchComplaintNotification>
) => {
  try {
    await dispatchComplaintNotification(...parameters);
  } catch (error) {
    console.error("Complaint notification could not be recorded.", {
      error: error instanceof Error ? error.message : "Unknown notification error",
    });
  }
};

const assertAdminComplaintAccess = async (
  ticket: { bookingId?: Types.ObjectId | null; customerId: Types.ObjectId },
) => {
  if (!currentTenantContext()?.societyIds) return;
  const inScope = ticket.bookingId
    ? await Booking.exists({ _id: ticket.bookingId })
    : Boolean(
        (await Car.exists({
          createdBy: ticket.customerId,
          createdByRole: "CUSTOMER",
          isDeleted: false,
        })) ||
          (await Booking.exists({ customerId: ticket.customerId })),
      );
  if (!inScope) throw new AppError(404, "Support ticket not found.");
};

const createCustomerComplaint = async (
  customerId: string,
  payload: TCreateComplaint,
  publicApiOrigin?: string,
) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new AppError(401, "Customer authentication is required.");
  }
  if (payload.bookingId) {
    const booking = await Booking.findOne({
      _id: payload.bookingId,
      customerId,
      isDeleted: { $ne: true },
    }).select("_id status");
    if (!booking) {
      throw new AppError(404, "Booking not found for this customer.");
    }
    if (
      ['Damage claim', 'Re-service'].includes(payload.category) &&
      booking.status !== 'Completed'
    ) {
      throw new AppError(
        409,
        'Damage claims and re-service requests are available after service completion.',
      );
    }
  }
  const evidenceUrls = await Promise.all(
    (payload.evidence ?? []).map(async (image) => {
      if (!publicApiOrigin) {
        throw new AppError(500, "The public image upload address is not configured.");
      }
      return (await ImageUploadService.uploadDataUrl(image, publicApiOrigin)).url;
    }),
  );
  const id = new Types.ObjectId();
  const ticket = await Complaint.create({
    _id: id,
    ticketNo: ticketNumberFor(id),
    customerId,
    bookingId: payload.bookingId ?? null,
    category: payload.category,
    subject: payload.subject.trim(),
    status: "Open",
    priority: "Normal",
    messages: [
      {
        senderRole: "CUSTOMER",
        senderId: customerId,
        message: payload.message.trim(),
        createdAt: new Date(),
      },
    ],
    evidenceUrls,
    lastMessageAt: new Date(),
    lastCustomerMessageAt: new Date(),
  });
  await notifyComplaint(ticket, "support.created", customerId, "CUSTOMER");
  return ticket;
};

const getCustomerComplaints = async (
  customerId: string,
  filters: { page: number; limit: number; status?: string },
) => {
  const page = Math.max(1, Math.floor(filters.page));
  const limit = Math.min(100, Math.max(1, Math.floor(filters.limit)));
  const query = {
    customerId,
    ...(filters.status ? { status: filters.status } : {}),
  };
  const [data, total] = await Promise.all([
    Complaint.find(query)
      .select("ticketNo category subject status priority bookingId lastMessageAt lastCustomerMessageAt adminLastViewedAt customerLastViewedAt lastAdminActivityAt resolvedAt closedAt createdAt updatedAt")
      .populate("bookingId", "bookingDate bookingTime serviceNameSnapshot")
      .sort({ lastMessageAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Complaint.countDocuments(query),
  ]);
  const adminUpdates = await Complaint.countDocuments({
    customerId,
    $expr: {
      $or: [
        {
          $gt: [
            { $ifNull: ["$adminLastViewedAt", new Date(0)] },
            { $ifNull: ["$customerLastViewedAt", new Date(0)] },
          ],
        },
        {
          $gt: [
            { $ifNull: ["$lastAdminActivityAt", new Date(0)] },
            { $ifNull: ["$customerLastViewedAt", new Date(0)] },
          ],
        },
      ],
    },
  });
  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      adminUpdates,
    },
  };
};

const getCustomerComplaint = async (customerId: string, id: string) => {
  const ticket = await Complaint.findOne({ _id: id, customerId })
    .populate({
      path: "bookingId",
      select:
        "bookingDate bookingTime serviceNameSnapshot beforePhoto afterPhoto carId",
      populate: { path: "carId", select: "registrationNumber make model" },
    })
    .lean();
  if (!ticket) throw new AppError(404, "Support ticket not found.");
  return ticket;
};

const markCustomerComplaintViewed = async (customerId: string, id: string) => {
  const ticket = await Complaint.findOneAndUpdate(
    { _id: id, customerId },
    { $set: { customerLastViewedAt: new Date() } },
    { new: true },
  );
  if (!ticket) throw new AppError(404, "Support ticket not found.");
  return ticket;
};

const replyAsCustomer = async (
  customerId: string,
  id: string,
  content: string,
) => {
  const ticket = await Complaint.findOne({ _id: id, customerId });
  if (!ticket) throw new AppError(404, "Support ticket not found.");
  if (ticket.status === "Closed") {
    throw new AppError(409, "This ticket is closed and cannot receive replies.");
  }
  appendMessage(ticket, "CUSTOMER", customerId, content);
  if (ticket.status === "Resolved") {
    setTicketState(ticket, "Open");
  }
  await ticket.save();
  await notifyComplaint(ticket, "support.customer_message", customerId, "CUSTOMER");
  return ticket;
};

const getAdminComplaints = async (filters: {
  page: number;
  limit: number;
  status?: string;
  category?: string;
  search?: string;
}) => {
  const page = Math.max(1, Math.floor(filters.page));
  const limit = Math.min(100, Math.max(1, Math.floor(filters.limit)));
  const query: Record<string, unknown> = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.category ? { category: filters.category } : {}),
  };
  const clauses: Record<string, unknown>[] = [];
  const accessScope = await getAdminComplaintScope();
  if (accessScope) clauses.push(accessScope);
  const search = filters.search?.trim();
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matchingCustomers = await Customer.find({
      $or: [
        { name: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
      ],
    }).select("_id");
    clauses.push({
      $or: [
        { ticketNo: { $regex: escaped, $options: "i" } },
        { subject: { $regex: escaped, $options: "i" } },
        { customerId: { $in: matchingCustomers.map(({ _id }) => _id) } },
      ],
    });
  }
  if (clauses.length) query.$and = clauses;
  const unreadQuery = {
    ...query,
    $and: [
      ...(Array.isArray(query.$and) ? query.$and : []),
      {
        $expr: {
          $gt: [
            { $ifNull: ["$lastCustomerMessageAt", "$lastMessageAt"] },
            { $ifNull: ["$adminLastViewedAt", new Date(0)] },
          ],
        },
      },
    ],
  };
  const [data, total, unread] = await Promise.all([
    Complaint.find(query)
      .populate("customerId", "name email phone")
      .populate("bookingId", "bookingDate bookingTime serviceNameSnapshot")
      .sort({ lastMessageAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Complaint.countDocuments(query),
    Complaint.countDocuments(unreadQuery),
  ]);
  return {
    data: data.map((ticket) => ({
      ...ticket,
      isNewForAdmin: isComplaintUnreadByAdmin(
        ticket.lastCustomerMessageAt ?? ticket.lastMessageAt,
        ticket.adminLastViewedAt,
      ),
    })),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      unread,
    },
  };
};

const getAdminComplaint = async (id: string) => {
  const ticket = await Complaint.findById(id);
  if (!ticket) throw new AppError(404, "Support ticket not found.");
  await assertAdminComplaintAccess(ticket);
  await ticket.populate("customerId", "name email phone");
  await ticket.populate({
    path: "bookingId",
    select:
      "bookingDate bookingTime serviceNameSnapshot beforePhoto afterPhoto carId",
    populate: { path: "carId", select: "registrationNumber make model" },
  });
  return ticket.toObject();
};

const markAdminComplaintViewed = async (id: string) => {
  const ticket = await Complaint.findById(id);
  if (!ticket) throw new AppError(404, "Support ticket not found.");
  await assertAdminComplaintAccess(ticket);
  ticket.adminLastViewedAt = new Date();
  await ticket.save();
  return ticket;
};

const replyAsAdmin = async (adminId: string, id: string, payload: TReply) => {
  if (!Types.ObjectId.isValid(adminId)) {
    throw new AppError(401, "Administrator authentication is required.");
  }
  const ticket = await Complaint.findById(id);
  if (!ticket) throw new AppError(404, "Support ticket not found.");
  await assertAdminComplaintAccess(ticket);
  appendMessage(ticket, "ADMIN", adminId, payload.message);
  setTicketState(ticket, payload.status ?? "InProgress", payload.priority);
  ticket.adminLastViewedAt = new Date();
  ticket.lastAdminActivityAt = ticket.adminLastViewedAt;
  await ticket.save();
  await notifyComplaint(ticket, "support.admin_reply", adminId, "ADMIN");
  return ticket;
};

const updateAdminComplaint = async (
  adminId: string,
  id: string,
  payload: { status?: TComplaintStatus; priority?: TComplaintPriority },
) => {
  const ticket = await Complaint.findById(id);
  if (!ticket) throw new AppError(404, "Support ticket not found.");
  await assertAdminComplaintAccess(ticket);
  setTicketState(ticket, payload.status, payload.priority);
  ticket.adminLastViewedAt = new Date();
  ticket.lastAdminActivityAt = ticket.adminLastViewedAt;
  await ticket.save();
  await notifyComplaint(ticket, "support.updated", adminId, "ADMIN");
  return ticket;
};

export const ComplaintService = {
  createCustomerComplaint,
  getCustomerComplaints,
  getCustomerComplaint,
  markCustomerComplaintViewed,
  replyAsCustomer,
  getAdminComplaints,
  getAdminComplaint,
  markAdminComplaintViewed,
  replyAsAdmin,
  updateAdminComplaint,
};
