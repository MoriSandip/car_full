import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import catchAsync from '../../app/utils/catchAsync';
import sendResponse from '../../app/utils/sendResponse';
import { Notification, NotificationRole } from './notification.model';
import { DeviceRole } from './deviceToken.model';
import { NotificationService } from './notification.service';
import { Announcement } from './announcement.model';
import { Customer } from '../Customer/customer.model';
import { Worker } from '../Worker/worker.model';
import AppError from '../../app/errors/AppError';

const identity = (request: Request): { id: string; role: DeviceRole } => {
  const role = String(request.user?.role || '');
  const id =
    role === 'CUSTOMER' || role === 'WORKER'
      ? String(request.user?.sub || '')
      : String(request.user?.userId || request.user?.sub || '');
  if (!id) throw new Error('Authenticated notification account is missing.');

  let normalizedRole: DeviceRole;
  switch (role) {
    case 'CUSTOMER':
      normalizedRole = 'CUSTOMER';
      break;
    case 'WORKER':
      normalizedRole = 'WORKER';
      break;
    case 'admin':
      normalizedRole = 'ADMIN';
      break;
    case 'superadmin':
      normalizedRole = 'SUPER_ADMIN';
      break;
    default:
      throw new AppError(403, 'This account cannot access notifications.');
  }
  return { id, role: normalizedRole };
};

const registerDevice = catchAsync(async (request: Request, response: Response) => {
  const account = identity(request);
  await NotificationService.registerDeviceToken({
    userId: account.id,
    role: account.role,
    token: request.body.token,
    platform: request.body.platform,
    deviceId: request.body.deviceId,
  });
  sendResponse(response, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Notification device registered.',
    data: null,
  });
});

const unregisterDevice = catchAsync(async (request: Request, response: Response) => {
  const account = identity(request);
  const token =
    typeof request.body?.token === 'string' ? request.body.token : undefined;
  await NotificationService.unregisterDeviceToken(
    account.id,
    account.role,
    token,
  );
  sendResponse(response, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Notification device removed.',
    data: null,
  });
});

const list = catchAsync(async (request: Request, response: Response) => {
  const account = identity(request);
  const page = Number(request.query.page) || 1;
  const limit = Number(request.query.limit) || 20;
  const filter = {
    recipientId: account.id,
    recipientRole: account.role as NotificationRole,
    ...(request.query.unreadOnly === 'true' ? { readAt: null } : {}),
  };
  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(
        'type title body actorId actorRole recipientId recipientRole referenceId referenceType action deepLink readAt createdAt',
      ),
    Notification.countDocuments(filter),
    Notification.countDocuments({
      recipientId: account.id,
      recipientRole: account.role,
      readAt: null,
    }),
  ]);
  sendResponse(response, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Notifications retrieved successfully.',
    data: {
      notifications,
      unreadCount,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
  });
});

const markRead = catchAsync(async (request: Request, response: Response) => {
  const account = identity(request);
  const notification = await Notification.findOneAndUpdate(
    {
      _id: request.params.id,
      recipientId: account.id,
      recipientRole: account.role,
    },
    { $set: { readAt: new Date() } },
    { new: true },
  ).select('type title body action deepLink readAt createdAt');
  if (!notification) {
    sendResponse(response, {
      statusCode: httpStatus.NOT_FOUND,
      success: false,
      message: 'Notification not found.',
      data: null,
    });
    return;
  }
  sendResponse(response, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Notification marked as read.',
    data: notification,
  });
});

const markAllRead = catchAsync(async (request: Request, response: Response) => {
  const account = identity(request);
  await Notification.updateMany(
    {
      recipientId: account.id,
      recipientRole: account.role,
      readAt: null,
    },
    { $set: { readAt: new Date() } },
  );
  sendResponse(response, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'All notifications marked as read.',
    data: null,
  });
});

const createAnnouncement = catchAsync(async (request: Request, response: Response) => {
  const title = String(request.body.title ?? "").trim();
  const description = String(request.body.description ?? "").trim();
  const recipientType = String(request.body.recipientType ?? "");
  if (!title || !description) {
    return sendResponse(response, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: "Title and description are required.",
      data: null,
    });
  }
  if (!["All Users", "Customers Only", "Workers Only"].includes(recipientType)) {
    return sendResponse(response, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: "Choose a valid recipient type.",
      data: null,
    });
  }

  const [customers, workers] = await Promise.all([
    ["All Users", "Customers Only"].includes(recipientType)
      ? Customer.find({ status: "ACTIVE", isDeleted: { $ne: true } }).select("_id").lean()
      : [],
    ["All Users", "Workers Only"].includes(recipientType)
      ? Worker.find({ status: "ACTIVE", isDeleted: { $ne: true } }).select("_id").lean()
      : [],
  ]);

  const sentBy = String(request.user?.userId ?? request.user?.sub ?? "");
  const announcement = await Announcement.create({
    title,
    description,
    recipientType,
    recipientCount: customers.length + workers.length,
    sentBy,
  });

  const eventKey = `announcement.${announcement._id}`;
  await NotificationService.dispatchNotification(
    {
      eventKey,
      type: "announcement",
      title,
      body: description,
      actorId: sentBy,
      actorRole: "ADMIN",
      referenceId: String(announcement._id),
      referenceType: "Announcement",
      action: "open_notifications",
      deepLink: "/notifications",
    },
    [
      ...customers.map((customer) => ({
        id: String(customer._id),
        role: "CUSTOMER" as const,
      })),
      ...workers.map((worker) => ({
        id: String(worker._id),
        role: "WORKER" as const,
      })),
    ],
  );

  sendResponse(response, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: "Announcement sent successfully.",
    data: announcement,
  });
});

const listAnnouncements = catchAsync(async (_request: Request, response: Response) => {
  const announcements = await Announcement.find({}).sort({ createdAt: -1 }).limit(200).lean();
  const deliveryRows = announcements.length
    ? await Notification.aggregate<{
        _id: string;
        total: number;
        sent: number;
        pending: number;
        failed: number;
      }>([
        {
          $match: {
            referenceType: "Announcement",
            referenceId: { $in: announcements.map((item) => item._id) },
          },
        },
        {
          $group: {
            _id: "$referenceId",
            total: { $sum: 1 },
            sent: { $sum: { $cond: [{ $eq: ["$pushStatus", "sent"] }, 1, 0] } },
            pending: { $sum: { $cond: [{ $eq: ["$pushStatus", "pending"] }, 1, 0] } },
            failed: { $sum: { $cond: [{ $eq: ["$pushStatus", "failed"] }, 1, 0] } },
          },
        },
      ])
    : [];
  const deliveryById = new Map(
    deliveryRows.map((row) => [String(row._id), row]),
  );
  const data = announcements.map((announcement) => ({
    ...announcement,
    delivery: deliveryById.get(String(announcement._id)) ?? {
      total: 0,
      sent: 0,
      pending: 0,
      failed: 0,
    },
  }));
  sendResponse(response, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Announcement history retrieved.",
    data,
  });
});

export const NotificationController = {
  registerDevice,
  unregisterDevice,
  list,
  markRead,
  markAllRead,
  createAnnouncement,
  listAnnouncements,
};
