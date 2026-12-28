import { createSign, randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import nodemailer from 'nodemailer';
import config from '../../app/config';
import { Customer } from '../Customer/customer.model';
import { User } from '../Auth/auth.model';
import Booking from '../Booking/booking.model';
import { Car } from '../Car/car.model';
import { Worker } from '../Worker/worker.model';
import { DeviceToken, DeviceRole } from './deviceToken.model';
import { INotification, Notification, NotificationRole } from './notification.model';
import { currentTenantContext } from '../../app/tenancy/tenantContext';

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_TOKEN_AUDIENCE = 'https://oauth2.googleapis.com/token';
const GOOGLE_TOKEN_SKEW_MS = 60_000;

let cachedAccessToken = '';
let cachedAccessTokenExpiresAt = 0;

type NotificationRecipient = {
  id: string;
  role: Exclude<NotificationRole, 'SYSTEM'>;
};

type NotificationEvent = {
  eventKey: string;
  type: string;
  title: string;
  body: string;
  actorId?: string;
  actorRole: NotificationRole;
  referenceId?: string;
  referenceType?: string;
  action: string;
  deepLink?: string;
  createdAt?: Date;
};

type BookingActor = {
  id?: string;
  role: 'CUSTOMER' | 'WORKER' | 'ADMIN' | 'SUPER_ADMIN' | 'SYSTEM';
};

const serviceCopyTypeSource = (service: string) => service;
type ServiceCopy = typeof serviceCopyTypeSource;

const bookingEventCopy: Record<
  string,
  { title: string; body: ServiceCopy }
> = {
  'booking.created': {
    title: 'New service booking',
    body: service => `A customer booked ${service}.`,
  },
  'booking.cancelled': {
    title: 'Booking cancelled',
    body: service => `The ${service} booking was cancelled.`,
  },
  'booking.rescheduled': {
    title: 'Booking rescheduled',
    body: service => `The schedule for ${service} has changed.`,
  },
  'booking.schedule_offer_created': {
    title: 'Action needed: alternative booking time',
    body: service => `Please review an alternative time for your ${service} booking.`,
  },
  'booking.schedule_offer_accepted': {
    title: 'Customer accepted new booking time',
    body: service => `The customer accepted the proposed time for ${service}.`,
  },
  'booking.schedule_offer_declined': {
    title: 'Customer declined new booking time',
    body: service => `The customer declined the proposed time for ${service}.`,
  },
  'booking.assigned': {
    title: 'New booking assigned',
    body: service => `You have been assigned a ${service} booking.`,
  },
  'booking.assignment_accepted': {
    title: 'Worker accepted the booking',
    body: service => `The assigned worker accepted the ${service} booking.`,
  },
  'booking.assignment_declined': {
    title: 'Worker declined the booking',
    body: service => `The assigned worker declined the ${service} booking.`,
  },
  'booking.status_changed': {
    title: 'Booking status updated',
    body: service => `The status of your ${service} booking has changed.`,
  },
  'booking.started': {
    title: 'Service started',
    body: service => `The worker has started your ${service} service.`,
  },
  'booking.progress': {
    title: 'Service progress updated',
    body: service => `There is an update to your ${service} service.`,
  },
  'booking.completed': {
    title: 'Service completed',
    body: service => `Your ${service} service is complete.`,
  },
  'booking.reviewed': {
    title: 'Customer left a review',
    body: service => `A customer submitted feedback for ${service}.`,
  },
  'booking.satisfaction_submitted': {
    title: 'Customer service feedback',
    body: service => `A customer shared feedback about ${service}.`,
  },
  'booking.no_show_reported': {
    title: 'Customer availability needs review',
    body: service => `A worker reported an availability issue for ${service}.`,
  },
  'payment.succeeded': {
    title: 'Booking payment confirmed',
    body: service => `Payment for the ${service} booking was confirmed.`,
  },
  'payment.failed': {
    title: 'Booking payment failed',
    body: service => `Payment for the ${service} booking could not be completed.`,
  },
  'payment.refunded': {
    title: 'Booking payment refunded',
    body: service => `A payment for the ${service} booking was refunded.`,
  },
  'payment.refund_rejected': {
    title: 'Refund request reviewed',
    body: service => `The refund request for the ${service} booking was not approved.`,
  },
};

export const bookingNotificationRecipientMatrix: Record<
  string,
  Partial<Record<BookingActor['role'], Array<'CUSTOMER' | 'WORKER' | 'ADMIN'>>>
> = {
  'booking.created': {
    CUSTOMER: ['WORKER', 'ADMIN'],
    ADMIN: ['CUSTOMER', 'WORKER'],
    SYSTEM: ['WORKER', 'ADMIN'],
  },
  'booking.cancelled': {
    CUSTOMER: ['WORKER', 'ADMIN'],
    ADMIN: ['CUSTOMER', 'WORKER'],
    SYSTEM: ['CUSTOMER', 'WORKER', 'ADMIN'],
  },
  'booking.rescheduled': {
    CUSTOMER: ['WORKER', 'ADMIN'],
    ADMIN: ['CUSTOMER', 'WORKER'],
    SYSTEM: ['CUSTOMER', 'WORKER', 'ADMIN'],
  },
  'booking.schedule_offer_created': {
    ADMIN: ['CUSTOMER'],
  },
  'booking.schedule_offer_accepted': {
    CUSTOMER: ['ADMIN'],
  },
  'booking.schedule_offer_declined': {
    CUSTOMER: ['ADMIN'],
  },
  'booking.assigned': {
    ADMIN: ['CUSTOMER', 'WORKER'],
    SYSTEM: ['CUSTOMER', 'WORKER'],
  },
  'booking.assignment_accepted': {
    WORKER: ['CUSTOMER', 'ADMIN'],
  },
  'booking.assignment_declined': {
    WORKER: ['CUSTOMER', 'ADMIN'],
  },
  'booking.status_changed': {
    ADMIN: ['CUSTOMER', 'WORKER'],
    SYSTEM: ['CUSTOMER', 'WORKER', 'ADMIN'],
  },
  'booking.started': {
    WORKER: ['CUSTOMER', 'ADMIN'],
  },
  'booking.progress': {
    WORKER: ['CUSTOMER', 'ADMIN'],
  },
  'booking.completed': {
    WORKER: ['CUSTOMER', 'ADMIN'],
    ADMIN: ['CUSTOMER', 'WORKER'],
  },
  'booking.reviewed': {
    CUSTOMER: ['WORKER', 'ADMIN'],
  },
  'booking.satisfaction_submitted': {
    CUSTOMER: ['WORKER', 'ADMIN'],
  },
  'booking.no_show_reported': {
    WORKER: ['CUSTOMER', 'ADMIN'],
  },
  'payment.succeeded': {
    ADMIN: ['CUSTOMER', 'WORKER'],
    SYSTEM: ['CUSTOMER', 'WORKER', 'ADMIN'],
  },
  'payment.failed': {
    SYSTEM: ['CUSTOMER', 'WORKER', 'ADMIN'],
  },
  'payment.refunded': {
    ADMIN: ['CUSTOMER', 'WORKER'],
    SYSTEM: ['CUSTOMER', 'WORKER', 'ADMIN'],
  },
  'payment.refund_rejected': {
    ADMIN: ['CUSTOMER'],
  },
};

export const getBookingNotificationRoles = (
  action: string,
  actorRole: BookingActor['role'],
) =>
  bookingNotificationRecipientMatrix[action]?.[
    actorRole === 'SUPER_ADMIN' ? 'ADMIN' : actorRole
  ] ?? [];

const encodeBase64Url = (value: string | Buffer) =>
  Buffer.from(value).toString('base64url');

const getFcmAccessToken = async () => {
  if (
    cachedAccessToken &&
    cachedAccessTokenExpiresAt - GOOGLE_TOKEN_SKEW_MS > Date.now()
  ) {
    return cachedAccessToken;
  }
  if (!config.fcm_client_email || !config.fcm_private_key) {
    throw new Error('FCM_NOT_CONFIGURED');
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const header = encodeBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = encodeBase64Url(
    JSON.stringify({
      iss: config.fcm_client_email,
      scope: FCM_SCOPE,
      aud: GOOGLE_TOKEN_AUDIENCE,
      iat: issuedAt,
      exp: issuedAt + 3600,
    }),
  );
  const unsignedAssertion = `${header}.${claimSet}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsignedAssertion);
  let signature: string;
  try {
    signature = signer.sign(config.fcm_private_key).toString('base64url');
  } catch {
    throw new Error('FCM_PRIVATE_KEY_INVALID');
  }
  const assertion = `${unsignedAssertion}.${signature}`;
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const tokenResult = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!response.ok || !tokenResult.access_token) {
    throw new Error(`FCM_OAUTH_ERROR_${response.status}`);
  }
  cachedAccessToken = tokenResult.access_token;
  cachedAccessTokenExpiresAt =
    Date.now() + Number(tokenResult.expires_in || 3600) * 1000;
  return cachedAccessToken;
};

const sendFcmMessage = async (
  token: string,
  notification: INotification & { _id: unknown; createdAt?: Date },
) => {
  if (!config.fcm_project_id) throw new Error('FCM_NOT_CONFIGURED');
  const accessToken = await getFcmAccessToken();
  const data = Object.fromEntries(
    Object.entries({
      notificationId: String(notification._id),
      type: notification.type,
      title: notification.title,
      body: notification.body,
      actorId: notification.actorId ? String(notification.actorId) : '',
      actorRole: notification.actorRole,
      recipientId: String(notification.recipientId),
      recipientRole: notification.recipientRole,
      referenceId: notification.referenceId
        ? String(notification.referenceId)
        : '',
      referenceType: notification.referenceType || '',
      action: notification.action,
      deepLink: notification.deepLink || '',
      createdAt: notification.createdAt?.toISOString() || new Date().toISOString(),
    }).map(([key, value]) => [key, String(value)]),
  );
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(
      config.fcm_project_id,
    )}/messages:send`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${accessToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token,
          notification: { title: notification.title, body: notification.body },
          data,
          android: {
            priority: 'HIGH',
            notification: {
              channel_id: 'deverp_notifications_v2',
              sound: 'default',
              default_vibrate_timings: true,
            },
          },
          apns: {
            headers: { 'apns-priority': '10' },
            payload: { aps: { sound: 'default' } },
          },
        },
      }),
    },
  );
  const result = (await response.json().catch(() => ({}))) as {
    error?: { status?: string };
  };
  if (!response.ok) {
    const errorCode = result.error?.status || `FCM_HTTP_${response.status}`;
    if (errorCode === 'UNREGISTERED' || errorCode === 'NOT_FOUND') {
      await DeviceToken.updateOne({ token }, { $set: { active: false } });
    }
    throw new Error(errorCode);
  }
};

const sendNotificationEmail = async (
  recipient: string | undefined,
  subject: string,
  text: string,
) => {
  if (!recipient) return;
  const { smtp_host, smtp_port, smtp_user, smtp_password, smtp_from } = config;
  if (!smtp_host || !smtp_user || !smtp_password || !smtp_from) {
    console.warn('Email notification skipped because SMTP is not configured.');
    return;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtp_host,
      port: smtp_port,
      secure: smtp_port === 465,
      auth: { user: smtp_user, pass: smtp_password },
    });
    await transporter.sendMail({ from: smtp_from, to: recipient, subject, text });
  } catch (error) {
    const errorType = error instanceof Error ? error.name : 'UnknownError';
    console.error(`Email notification failed (${errorType}).`);
  }
};

const sendNotificationEmailOrThrow = async (
  recipient: string | undefined,
  subject: string,
  text: string,
) => {
  if (!recipient) throw new Error('Notification recipient email is missing');
  const { smtp_host, smtp_port, smtp_user, smtp_password, smtp_from } = config;
  if (!smtp_host || !smtp_user || !smtp_password || !smtp_from) {
    throw new Error('SMTP is not configured for email notifications');
  }

  const transporter = nodemailer.createTransport({
    host: smtp_host,
    port: smtp_port,
    secure: smtp_port === 465,
    auth: { user: smtp_user, pass: smtp_password },
  });
  await transporter.sendMail({ from: smtp_from, to: recipient, subject, text });
};

const sendCustomerPaymentEmail = async (
  customerId: unknown,
  subject: string,
  text: string,
) => {
  try {
    const customer = await Customer.findById(customerId).select('email');
    await sendNotificationEmail(customer?.email, subject, text);
  } catch (error) {
    const errorType = error instanceof Error ? error.name : 'UnknownError';
    console.error(`Customer notification lookup failed (${errorType}).`);
  }
};

const registerDeviceToken = async (input: {
  userId: string;
  role: DeviceRole;
  token: string;
  platform: 'android' | 'ios' | 'web';
  deviceId?: string;
}) => {
  const now = new Date();
  if (input.deviceId) {
    await DeviceToken.deleteMany({
      userId: input.userId,
      role: input.role,
      deviceId: input.deviceId,
      token: { $ne: input.token },
    });
  }
  await DeviceToken.findOneAndUpdate(
    { userId: input.userId, role: input.role, token: input.token },
    {
      $set: {
        platform: input.platform,
        deviceId: input.deviceId,
        active: true,
        lastSeenAt: now,
      },
    },
    { upsert: true, new: true, runValidators: true },
  );
};

const unregisterDeviceToken = async (
  userId: string,
  role: DeviceRole,
  token?: string,
) => {
  await DeviceToken.deleteMany({
    userId,
    role,
    ...(token ? { token } : {}),
  });
};

const dispatchNotification = async (
  event: NotificationEvent,
  recipients: NotificationRecipient[],
) => {
  const uniqueRecipients = new Map<string, NotificationRecipient>();
  for (const recipient of recipients) {
    if (
      !recipient.id ||
      (event.actorId === recipient.id &&
        event.actorRole === recipient.role)
    ) {
      continue;
    }
    uniqueRecipients.set(`${recipient.role}:${recipient.id}`, recipient);
  }

  const dispatches = await Promise.all(
    [...uniqueRecipients.values()].map(async recipient => {
      const filter = {
        eventKey: event.eventKey,
        recipientId: recipient.id,
      };
      const notification = await Notification.findOneAndUpdate(
        filter,
        {
          $setOnInsert: {
            ...event,
            recipientId: recipient.id,
            recipientRole: recipient.role,
            readAt: null,
            pushStatus: 'pending',
            pushAttempts: 0,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      );
      if (notification.pushStatus === 'sent') return notification;

      const tokens = await DeviceToken.find({
        userId: recipient.id,
        role: recipient.role,
        active: true,
      }).select('token');
      if (!tokens.length) {
        await Notification.updateOne(
          { _id: notification._id },
          {
            $set: { pushStatus: 'pending', pushErrorCode: 'NO_ACTIVE_DEVICE' },
            $inc: { pushAttempts: 1 },
          },
        );
        console.warn('Notification push was not attempted.', {
          recipientRole: recipient.role,
          errorCode: 'NO_ACTIVE_DEVICE',
        });
        return notification;
      }

      const outcomes = await Promise.allSettled(
        tokens.map(({ token }) => sendFcmMessage(token, notification)),
      );
      const successfulDevices = outcomes.filter(
        outcome => outcome.status === 'fulfilled',
      ).length;
      const succeeded = successfulDevices > 0;
      const errors = outcomes
        .filter((outcome): outcome is PromiseRejectedResult => outcome.status === 'rejected')
        .map(outcome =>
          outcome.reason instanceof Error
            ? outcome.reason.message
            : 'FCM_DELIVERY_FAILED',
        );
      const errorCodes = [...new Set(errors)];
      await Notification.updateOne(
        { _id: notification._id },
        {
          $set: {
            pushStatus: succeeded ? 'sent' : 'failed',
            pushErrorCode: succeeded ? '' : errorCodes[0] || 'FCM_DELIVERY_FAILED',
            ...(succeeded ? { pushSentAt: new Date() } : {}),
          },
          $inc: { pushAttempts: 1 },
        },
      );
      const deliveryLog = {
        recipientRole: recipient.role,
        successfulDevices,
        failedDevices: outcomes.length - successfulDevices,
        ...(errorCodes.length ? { errorCodes } : {}),
      };
      if (!succeeded) {
        console.error('Notification push failed.', deliveryLog);
      } else if (errorCodes.length) {
        console.warn('Notification push partially failed.', deliveryLog);
      } else {
        console.info('FCM accepted notification push.', deliveryLog);
      }
      return notification;
    }),
  );
  return dispatches;
};

const notificationCopy = (action: string, serviceName: string) => {
  const copy = bookingEventCopy[action] || {
    title: 'Booking updated',
    body: (service: string) => `There is an update to your ${service} booking.`,
  };
  return { title: copy.title, body: copy.body(serviceName || 'service') };
};

const getBookingRecipients = async (
  booking: {
    customerId?: unknown;
    workerId?: unknown;
    societyId?: unknown;
  },
  action: string,
  actor: BookingActor,
): Promise<NotificationRecipient[]> => {
  const recipientRoles =
    getBookingNotificationRoles(action, actor.role);
  const recipients: NotificationRecipient[] = [];
  const customerId = booking.customerId ? String(booking.customerId) : '';
  const workerId = booking.workerId ? String(booking.workerId) : '';

  if (recipientRoles.includes('CUSTOMER') && customerId) {
    recipients.push({ id: customerId, role: 'CUSTOMER' });
  }
  if (recipientRoles.includes('WORKER') && workerId) {
    recipients.push({ id: workerId, role: 'WORKER' });
  }
  if (recipientRoles.includes('ADMIN')) {
    const tenantCompanyId = currentTenantContext()?.companyId;
    const adminScopes = [
      ...(booking.societyId ? [{ societyIds: booking.societyId }] : []),
      ...(tenantCompanyId ? [{ companyId: tenantCompanyId }] : []),
    ];
    if (!adminScopes.length) return recipients;
    const admins = await User.find({
      role: 'admin',
      isDeleted: { $ne: true },
      $or: adminScopes,
    }).select('_id');
    recipients.push(
      ...admins.map(admin => ({ id: String(admin._id), role: 'ADMIN' as const })),
    );
  }
  return recipients;
};

const notifyBookingEvent = async (
  bookingId: string,
  action: string,
  actor: BookingActor,
  eventKeySuffix?: string,
) => {
  try {
  const booking = await Booking.findOne({
    _id: bookingId,
    ...(action === 'booking.deleted' ? {} : { isDeleted: { $ne: true } }),
  }).select(
    'customerId workerId societyId carId serviceNameSnapshot bookingDate startDate endDate bookingTime status workStatus paymentStatus paymentMethod updatedAt',
  );
  if (!booking) return [];
  const [car, customer, worker] = await Promise.all([
    booking.carId
      ? Car.findById(booking.carId).select('make model registrationNumber').lean()
      : null,
    booking.customerId
      ? Customer.findById(booking.customerId).select('name').lean()
      : null,
    booking.workerId
      ? Worker.findById(booking.workerId).select('name').lean()
      : null,
  ]);
  const copy = notificationCopy(action, booking.serviceNameSnapshot);
  const formatDate = (date?: Date | null) =>
    date
      ? date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
      : '';
  const vehicleName = [car?.make, car?.model].filter(Boolean).join(' ');
  const dateRange =
    booking.startDate && booking.endDate
      ? `${formatDate(booking.startDate)} - ${formatDate(booking.endDate)}`
      : formatDate(booking.bookingDate);
  const detailParts = [
    `Booking ID: ${booking._id}`,
    vehicleName || car?.registrationNumber
      ? `Vehicle: ${[vehicleName, car?.registrationNumber]
          .filter(Boolean)
          .join(' · ')}`
      : '',
    customer?.name ? `Customer: ${customer.name}` : '',
    worker?.name ? `Worker: ${worker.name}` : '',
    dateRange ? `Date: ${dateRange}` : '',
    booking.bookingTime ? `Time: ${booking.bookingTime}` : '',
    booking.status ? `Status: ${booking.status}` : '',
    booking.workStatus ? `Work: ${booking.workStatus}` : '',
    booking.paymentStatus ? `Payment: ${booking.paymentStatus}` : '',
  ].filter(Boolean);
  const recipients = await getBookingRecipients(booking, action, actor);
  if (!recipients.length) return [];
  const event: NotificationEvent = {
    eventKey: `${bookingId}:${action}:${eventKeySuffix || booking.updatedAt?.toISOString() || Date.now()}`,
    type: action,
    title: copy.title,
    body: `${copy.body} ${detailParts.join(' · ')}`,
    actorId: actor.id,
    actorRole: actor.role,
    referenceId: bookingId,
    referenceType: 'booking',
    action,
    deepLink: `deverp://booking/${bookingId}`,
    createdAt: booking.updatedAt || new Date(),
  };
  return dispatchNotification(event, recipients);
  } catch (error) {
    console.error('Booking push notification could not be recorded.', {
      bookingId,
      action,
      error: error instanceof Error ? error.message : 'Unknown notification error',
    });
    return [];
  }
};

const notifyBookingCreated = (
  bookingId: string,
  actor: BookingActor = { role: 'SYSTEM' },
) =>
  notifyBookingEvent(
    bookingId,
    'booking.created',
    actor,
  );

const notifyBookingAssigned = (
  bookingId: string,
  actor: BookingActor = { role: 'SYSTEM' },
) => notifyBookingEvent(bookingId, 'booking.assigned', actor);

const notifyUsers = (
  event: NotificationEvent,
  recipients: NotificationRecipient[],
) =>
  dispatchNotification(event, recipients).catch(error => {
    console.error('Push notification could not be recorded.', {
      action: event.action,
      referenceId: event.referenceId,
      error: error instanceof Error ? error.message : 'Unknown notification error',
    });
    return [];
  });

const notifyCustomer = (
  customerId: unknown,
  title: string,
  body: string,
  reference?: { id: string; type: string },
) => {
  if (!customerId) return Promise.resolve([]);
  const recipientId = String(customerId);
  return notifyUsers(
    {
      eventKey: `customer:${recipientId}:${randomUUID()}`,
      type: 'customer.update',
      title,
      body,
      actorRole: 'SYSTEM',
      referenceId: reference?.id,
      referenceType: reference?.type || 'notification',
      action: 'customer.update',
      createdAt: new Date(),
    },
    [{ id: recipientId, role: 'CUSTOMER' }],
  );
};

export const NotificationService = {
  sendNotificationEmail,
  sendNotificationEmailOrThrow,
  sendCustomerPaymentEmail,
  notifyCustomer,
  registerDeviceToken,
  unregisterDeviceToken,
  dispatchNotification,
  notifyBookingEvent,
  notifyBookingCreated,
  notifyBookingAssigned,
  notifyUsers,
};
