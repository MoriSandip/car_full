import httpStatus from 'http-status';
import type { Request, Response } from 'express';
import catchAsync from '../../app/utils/catchAsync';
import sendResponse from '../../app/utils/sendResponse';
import { Notification, NotificationRole } from './notification.model';
import { DeviceRole } from './deviceToken.model';
import { NotificationService } from './notification.service';

const identity = (request: Request): { id: string; role: DeviceRole } => {
  const role = String(request.user?.role || '');
  const id =
    role === 'CUSTOMER' || role === 'WORKER'
      ? String(request.user?.sub || '')
      : String(request.user?.userId || request.user?.sub || '');
  if (!id) throw new Error('Authenticated notification account is missing.');

  const normalizedRole =
    role === 'CUSTOMER'
      ? 'CUSTOMER'
      : role === 'WORKER'
        ? 'WORKER'
        : role === 'superadmin'
          ? 'SUPER_ADMIN'
          : 'ADMIN';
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

export const NotificationController = {
  registerDevice,
  unregisterDevice,
  list,
  markRead,
  markAllRead,
};
