import mongoose, {
  ClientSession,
  FilterQuery,
  HydratedDocument,
  Types,
} from 'mongoose';
import { createHash, randomInt } from 'node:crypto';
import config from '../../app/config';
import Booking from './booking.model';
import { TrialEligibility } from './trialEligibility.model';
import {
  createTrialIdentityKey,
  isTrialDateEligible,
  minimumTrialBookingDateKey,
  normalizeTrialPhone,
  normalizeTrialVehicleRegistration,
} from './trialEligibility.utils';
import Membership from '../Membership/membership.model';
import Plan from '../PlanCharges/plan.model';
import WashService from '../WashService/washService.model';
import ComplimentaryWashService from '../ComplimentaryWashService/complimentaryWashService.model';
import { Car } from '../Car/car.model';
import { Customer } from '../Customer/customer.model';
import { Society } from '../Society/society.model';
import Flat from '../Flat/flat.model';
import { IBooking } from './booking.interface';
import { Worker } from '../Worker/worker.model';
import { Slot } from '../slots/slots.model';
import { TSlots } from '../slots/slots.interface';
import { NotificationService } from '../Notification/notification.service';
import { getScheduledDateTime } from '../../app/utils/scheduledDateTime';
import AppError from '../../app/errors/AppError';
import { SettingsService } from '../Settings/settings.service';
import {
  estimateTravelBufferMinutes,
  isValidDateKey,
  minutesFromClock,
  shiftCoversBooking,
  isWorkerAvailableForBooking as matchesWorkerAvailability,
} from '../Worker/workerShift.utils';
import { WorkerShift } from '../Worker/workerShift.model';
import { LeaveRequest } from '../Worker/leaveRequest.model';
import { currentTenantContext } from '../../app/tenancy/tenantContext';
import {
  getInclusiveUtcDateKeys,
  isWorkerArrivalOverdue,
  getWorkerAssignmentResponseDeadline,
  selectLeastLoadedWorker,
  selectMonthlyWorkerAssignments,
  filterBookingTimesToWindow,
  isDateWithinRanges,
  WORKER_ASSIGNMENT_RESPONSE_WINDOW_MS,
} from './bookingAssignment.utils';
import {
  generateOperatingTimeSlots,
  isWithinSingleWashAdvanceWindow,
} from './bookingAvailability.utils';
import {
  getBookingOperationsBlockReason,
  getLocationServicePrice,
} from './bookingOperations.utils';
import { normalizeBatchBookingDate } from './bookingBatch.utils';
import type { CreateBookingPayload } from './booking.validation';
import { Company } from '../Company/company.model';

const getBookingDateKey = (date: Date) => date.toISOString().slice(0, 10);
const moveReservedBookingDate = (
  reservedDates: string[] | undefined,
  fromDate: string,
  toDate: string,
) =>
  Array.from(
    new Set([
      ...(reservedDates ?? []).filter((date) => date !== fromDate),
      toDate,
    ]),
  );
const getAssignmentResponseDeadline = (booking: IBooking, now = new Date()) => {
  const bookingStart = getScheduledDateTime(booking.bookingDate, booking.bookingTime);
  return getWorkerAssignmentResponseDeadline(
    bookingStart,
    now,
    WORKER_ASSIGNMENT_RESPONSE_WINDOW_MS,
  );
};

const WORKER_ALLOCATION_LOCK_MS = 60_000;

const acquireWorkerAllocationLock = async (
  workerId: Types.ObjectId | string,
  leaseDurationMs = WORKER_ALLOCATION_LOCK_MS,
) => {
  const lockToken = new Types.ObjectId().toString();
  const now = new Date();
  const lockedWorker = await Worker.findOneAndUpdate(
    {
      _id: workerId,
      status: 'ACTIVE',
      verificationStatus: { $ne: 'Pending' },
      $or: [
        { assignmentLockUntil: null },
        { assignmentLockUntil: { $exists: false } },
        { assignmentLockUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        assignmentLockToken: lockToken,
        assignmentLockUntil: new Date(now.getTime() + leaseDurationMs),
      },
    },
    { new: true },
  )
    .select('_id')
    .lean();

  if (!lockedWorker) return null;

  return async () => {
    try {
      await Worker.updateOne(
        { _id: workerId, assignmentLockToken: lockToken },
        { $unset: { assignmentLockToken: 1, assignmentLockUntil: 1 } },
      );
    } catch (error) {
      console.error('Failed to release a worker allocation lock.', {
        workerId: String(workerId),
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };
};

type ListParams = {
  searchTerm?: string;
  page?: number;
  limit?: number;
  status?: string;
  paymentType?: string;
  bookingKind?: string;
  societyId?: string;
  from?: string;
  to?: string;
  toExclusive?: string;
  selectedDate?: string;
  sortBy?: string;
  sortOrder?: string;
  assigned?: string;
  customerId?: string;
};

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type TCustomerSlotRequest = {
  customerId?: string;
  slotId?: string;
  serviceId: string;
  bookingTime: string;
  serviceDurationMinutes?: number;
};

const reserveCustomerSlot = async (
  data: TCustomerSlotRequest,
  bookingDate: Date,
) => {
  if (!data.slotId) return null;
  if (!data.slotId || !Types.ObjectId.isValid(data.slotId)) {
    throw new Error('Choose an available time slot');
  }

  const startOfDay = new Date(bookingDate);
  startOfDay.setUTCHours(0, 0, 0, 0);
  const endOfDay = new Date(startOfDay);
  endOfDay.setUTCDate(endOfDay.getUTCDate() + 1);

  const slot = await Slot.findOneAndUpdate(
    {
      _id: data.slotId,
      washServiceId: data.serviceId,
      date: { $gte: startOfDay, $lt: endOfDay },
      startTime: data.bookingTime,
      isBooked: 'available',
      isDeleted: { $ne: true },
    },
    { $set: { isBooked: 'booked' } },
    { new: true },
  );

  if (!slot) {
    throw new Error(
      'This time slot is no longer available. Choose another slot',
    );
  }
  const slotStart = minutesFromClock(slot.startTime);
  const slotEnd = minutesFromClock(slot.endTime);
  if (
    slotStart === null ||
    slotEnd === null ||
    slotEnd - slotStart < (data.serviceDurationMinutes ?? 1)
  ) {
    await releaseSlot(slot._id);
    throw new AppError(
      409,
      'This slot is shorter than the selected service duration. Choose another slot.',
    );
  }
  return slot;
};

const releaseSlot = async (slotId?: Types.ObjectId | string) => {
  if (!slotId) return;
  await Slot.updateOne(
    { _id: slotId, isBooked: 'booked' },
    { $set: { isBooked: 'available' } },
  );
};

const validateFutureSchedule = (bookingDate: Date, bookingTime: string) => {
  const scheduledAt = getScheduledDateTime(bookingDate, bookingTime);

  if (scheduledAt.getTime() < Date.now()) {
    throw new AppError(400, 'Booking date and time cannot be in the past');
  }
};

const indiaDateKey = (date: Date) => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: 'year' | 'month' | 'day') =>
    parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};

const validateConfiguredBookingWindow = async (
  societyId: Types.ObjectId | string,
  bookingDate: Date,
  allowSameDayWhenDisabled = false,
) => {
  const settings = await SettingsService.getPublicSettings(String(societyId));
  const bookingDateKey = bookingDate.toISOString().slice(0, 10);
  const todayKey = indiaDateKey(new Date());
  const daysAhead =
    (Date.parse(`${bookingDateKey}T00:00:00.000Z`) -
      Date.parse(`${todayKey}T00:00:00.000Z`)) /
    86_400_000;

  if (
    daysAhead === 0 &&
    !settings.booking.allowSameDayBookings &&
    !allowSameDayWhenDisabled
  ) {
    throw new AppError(400, 'Same-day bookings are currently disabled.');
  }
  if (daysAhead > settings.booking.maxAdvanceDays) {
    throw new AppError(
      400,
      `Bookings can be made up to ${settings.booking.maxAdvanceDays} days in advance.`,
    );
  }

  return settings;
};

const validateOperationalBooking = (
  settings: Awaited<ReturnType<typeof SettingsService.getPublicSettings>>,
  bookingDate: Date,
  bookingTime: string,
  service: { durationMinutes: number; requiresWater?: boolean },
  allowOutsideOperatingHours = false,
) => {
  const reason = getBookingOperationsBlockReason(
    settings.operations,
    bookingDate,
    bookingTime,
    Number(service.durationMinutes),
    service.requiresWater !== false,
    allowOutsideOperatingHours,
  );
  if (reason) throw new AppError(409, reason);
};

const getOperatingBookingTimes = (
  settings: Awaited<ReturnType<typeof SettingsService.getPublicSettings>>,
  bookingDate: Date,
  service: { durationMinutes: number; requiresWater?: boolean },
  additionalTimes: string[] = [],
) =>
  [
    ...new Set([
      ...generateOperatingTimeSlots(
        settings.operations,
        [getBookingDateKey(bookingDate)],
        Number(service.durationMinutes),
      ).map((slot) => slot.startTime),
      ...additionalTimes,
    ]),
  ]
    .sort()
    .filter(
      (bookingTime) =>
        /^([01]\d|2[0-3]):[0-5]\d$/.test(bookingTime) &&
        getScheduledDateTime(bookingDate, bookingTime).getTime() > Date.now() &&
        !getBookingOperationsBlockReason(
          settings.operations,
          bookingDate,
          bookingTime,
          Number(service.durationMinutes),
          service.requiresWater !== false,
        ),
    );

const getDefaultBookingTime = (
  settings: Awaited<ReturnType<typeof SettingsService.getPublicSettings>>,
  bookingDate: Date,
  service: { durationMinutes: number; requiresWater?: boolean },
) => {
  const bookingTime = getOperatingBookingTimes(
    settings,
    bookingDate,
    service,
  )[0];
  if (!bookingTime) {
    throw new AppError(
      409,
      'No service hours are available for this date. Choose another date.',
    );
  }
  return bookingTime;
};

const getCustomerAvailableSlots = async (query: {
  societyId: string;
  serviceId: string;
  from: string;
  to: string;
}) => {
  const { societyId, serviceId, from, to } = query;
  if (
    !Types.ObjectId.isValid(societyId) ||
    !Types.ObjectId.isValid(serviceId) ||
    !isValidDateKey(from) ||
    !isValidDateKey(to)
  ) {
    throw new AppError(400, 'Choose a valid society, service, and date range.');
  }

  const start = new Date(`${from}T00:00:00.000Z`);
  const end = new Date(`${to}T00:00:00.000Z`);
  if (start > end || (end.getTime() - start.getTime()) / 86_400_000 > 30) {
    throw new AppError(400, 'Choose a date range of at most 31 days.');
  }
  const service = await WashService.findOne({
    _id: serviceId,
    status: 'Active',
    isDeleted: false,
  })
    .select('durationMinutes requiresWater')
    .lean();
  if (!service) throw new AppError(404, 'Active wash service not found.');

  const settings = await SettingsService.getPublicSettings(societyId);
  if (
    settings.operations.bookingSuspended ||
    settings.operations.weatherPause ||
    !settings.operations.equipmentAvailable ||
    (!settings.operations.waterAvailable && service.requiresWater !== false)
  ) {
    return [];
  }
  const dateKeys: string[] = [];
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    dateKeys.push(date.toISOString().slice(0, 10));
  }
  const bookableSlots = generateOperatingTimeSlots(
    settings.operations,
    dateKeys,
    Number(service.durationMinutes),
  ).map((slot) => ({
    ...slot,
    _id: `virtual-${slot.date.toISOString().slice(0, 10)}-${slot.startTime}`,
    isBooked: 'available' as const,
    isVirtual: true,
  }));
  const todayKey = indiaDateKey(new Date());
  return bookableSlots.filter((slot) => {
    const slotDate = slot.date.toISOString().slice(0, 10);
    const daysAhead =
      (Date.parse(`${slotDate}T00:00:00.000Z`) -
        Date.parse(`${todayKey}T00:00:00.000Z`)) /
      86_400_000;
    return (
      Number.isFinite(daysAhead) &&
      getScheduledDateTime(slot.date, slot.startTime).getTime() > Date.now() &&
      daysAhead >= 0 &&
      (daysAhead !== 0 || settings.booking.allowSameDayBookings) &&
      daysAhead <= settings.booking.maxAdvanceDays &&
      !getBookingOperationsBlockReason(
        settings.operations,
        slot.date,
        slot.startTime,
        Number(service.durationMinutes),
        service.requiresWater !== false,
      )
    );
  });
};

const validateConfiguredCancellationWindow = async (
  societyId: Types.ObjectId | string,
  bookingDate: Date,
  bookingTime: string,
) => {
  const settings = await SettingsService.getPublicSettings(String(societyId));
  if (settings.booking.cancellationCutoffHours === 0) return;
  const scheduledAt = getScheduledDateTime(bookingDate, bookingTime);
  const cutoffMs = settings.booking.cancellationCutoffHours * 3_600_000;
  if (scheduledAt.getTime() - Date.now() <= cutoffMs) {
    throw new AppError(
      400,
      'This booking is inside the cancellation cutoff window.',
    );
  }
};

const getBookingWorkerAvailability = async <
  T extends {
    _id: unknown;
    isExperienced?: boolean;
    isTrialWorker?: boolean;
    name?: string;
    societyIds?: unknown[];
  },
>(
  booking: HydratedDocument<IBooking>,
  workers: T[],
  session?: ClientSession,
  crossSociety = false,
) => {
  if (!workers.length) return { workers: [], loads: [], roster: [] };

  const bookingDate = new Date(booking.bookingDate);
  const shiftDate = getBookingDateKey(bookingDate);
  const dayStart = new Date(`${shiftDate}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
  const workerIds = workers.map((worker) => worker._id);
  const crossSocietyIds = crossSociety
    ? [
        ...new Set(
          workers.flatMap((worker) =>
            (worker.societyIds ?? []).map((societyId) =>
              typeof societyId === 'object' &&
              societyId &&
              '_id' in societyId
                ? String((societyId as {_id?: unknown})._id)
                : String(societyId),
            ),
          ),
        ),
      ]
    : [];
  const shiftsQuery = WorkerShift.find({
      workerId: { $in: workerIds },
      societyId: crossSociety
        ? { $in: crossSocietyIds }
        : booking.societyId,
      shiftDate,
    })
      .select('workerId startTime endTime')
      .lean();
  const leavesQuery = LeaveRequest.find({
      workerId: { $in: workerIds },
      requestType: { $ne: 'TaskPause' },
      status: 'Approved',
      startDate: { $lte: shiftDate },
      endDate: { $gte: shiftDate },
    })
      .select('workerId')
      .lean();
  const bookingsQuery = Booking.find({
      _id: { $ne: booking._id },
      workerId: { $in: workerIds },
      bookingDate: { $gte: dayStart, $lt: dayEnd },
      status: { $in: ['Pending', 'Confirmed', 'InProgress'] },
      isDeleted: { $ne: true },
    })
      .select(
        'workerId societyId bookingTime serviceDurationSnapshot serviceNameSnapshot status',
      )
      .lean();
  if (session) {
    shiftsQuery.session(session);
    leavesQuery.session(session);
    bookingsQuery.session(session);
  }
  const [shifts, approvedLeaves, existingBookings] = await Promise.all([
    shiftsQuery,
    leavesQuery,
    bookingsQuery,
  ]);
  const societyIds = [
    ...new Set([
      String(booking.societyId),
      ...existingBookings.map((existingBooking) =>
        String(existingBooking.societyId),
      ),
    ]),
  ];
  const societyQuery = Society.find({ _id: { $in: societyIds } })
    .select('_id latitude longitude')
    .lean();
  if (session) societyQuery.session(session);
  const societyLocations = new Map(
    (await societyQuery).map((society) => [
      String(society._id),
      {
        latitude: society.latitude,
        longitude: society.longitude,
      },
    ]),
  );
  const shiftByWorker = new Map(
    shifts.map((shift) => [String(shift.workerId), shift]),
  );
  const workersOnLeave = new Set(
    approvedLeaves.map((leave) => String(leave.workerId)),
  );
  const bookingsByWorker = new Map<
    string,
    Array<{
      bookingTime: string;
      durationMinutes?: number | null;
      travelBufferMinutes?: number | null;
    }>
  >();
  const tasksByWorker = new Map<
    string,
    Array<{
      bookingId: string;
      bookingTime: string;
      serviceNameSnapshot: string;
      status: string;
    }>
  >();
  for (const existingBooking of existingBookings) {
    const workerId = String(existingBooking.workerId);
    const bookings = bookingsByWorker.get(workerId) ?? [];
    bookings.push({
      bookingTime: existingBooking.bookingTime,
      durationMinutes: existingBooking.serviceDurationSnapshot,
      travelBufferMinutes: estimateTravelBufferMinutes(
        booking.societyId,
        existingBooking.societyId,
        societyLocations.get(String(booking.societyId)),
        societyLocations.get(String(existingBooking.societyId)),
        15,
      ),
    });
    bookingsByWorker.set(workerId, bookings);
    if (String(existingBooking.societyId) === String(booking.societyId)) {
      const tasks = tasksByWorker.get(workerId) ?? [];
      tasks.push({
        bookingId: String(existingBooking._id),
        bookingTime: existingBooking.bookingTime,
        serviceNameSnapshot: existingBooking.serviceNameSnapshot,
        status: existingBooking.status,
      });
      tasksByWorker.set(workerId, tasks);
    }
  }
  const availableWorkers = workers.filter((worker) => {
    const workerId = String(worker._id);
    if (
      (booking.bookingKind === 'Complimentary' && !worker.isExperienced)
    ) {
      return false;
    }
    const shift = shiftByWorker.get(workerId);
    return Boolean(
      shift &&
        matchesWorkerAvailability(
          shift,
          {
            bookingTime: booking.bookingTime,
            durationMinutes: Number(booking.serviceDurationSnapshot),
          },
          workersOnLeave.has(workerId),
          bookingsByWorker.get(workerId) ?? [],
          15,
        ),
    );
  });
  const loads = [...bookingsByWorker].map(([workerId, bookings]) => ({
    _id: workerId,
    count: bookings.length,
  }));
  const availableWorkerIds = new Set(
    availableWorkers.map((worker) => String(worker._id)),
  );
  const roster = workers.map((worker) => {
    const workerId = String(worker._id);
    const isAvailable = availableWorkerIds.has(workerId);
    const hasRequiredExperience =
      booking.bookingKind !== 'Complimentary' || worker.isExperienced;
    const shift = shiftByWorker.get(workerId);
    const hasShift = Boolean(shift);
    const shiftCoversTask =
      shift &&
      shiftCoversBooking(
        shift.startTime,
        shift.endTime,
        booking.bookingTime,
        Number(booking.serviceDurationSnapshot),
      );
    const isOnLeave = workersOnLeave.has(workerId);
    return {
      _id: workerId,
      name: worker.name || 'Worker',
      isTrialWorker: Boolean(worker.isTrialWorker),
      isAvailable,
      availabilityStatus: isAvailable
        ? 'Available for this booking'
        : isOnLeave
          ? 'On approved leave'
          : !hasShift
            ? 'No shift today'
            : !hasRequiredExperience
              ? 'Experience required'
              : !shiftCoversTask
                ? 'Shift does not cover booking time'
                : 'Busy at booking time',
      tasks: tasksByWorker.get(workerId) ?? [],
    };
  });
  return { workers: availableWorkers, loads, roster };
};

const getReplacementWorkerRoster = async (
  bookingId: string,
  excludeWorkerId?: string,
  crossSociety = false,
) => {
  if (
    !Types.ObjectId.isValid(bookingId) ||
    (excludeWorkerId && !Types.ObjectId.isValid(excludeWorkerId))
  ) {
    throw new AppError(400, 'Invalid booking or worker ID.');
  }
  const booking = await Booking.findOne({
    _id: bookingId,
    status: { $in: ['Pending', 'Confirmed', 'InProgress'] },
    isDeleted: { $ne: true },
  });
  if (!booking) throw new AppError(404, 'Active booking not found.');

  const tenantSocietyIds = currentTenantContext()?.societyIds;
  const workers = await Worker.find({
    ...(crossSociety
      ? {
          societyIds: {
            $nin: [booking.societyId],
            $exists: true,
            $ne: [],
            ...(tenantSocietyIds?.length
              ? {$in: tenantSocietyIds.map(id => new Types.ObjectId(id))}
              : {}),
          },
        }
      : {societyIds: booking.societyId}),
    status: 'ACTIVE',
    verificationStatus: { $ne: 'Pending' },
  })
    .select('_id name isExperienced isTrialWorker societyIds')
    .lean();
  const availability = await getBookingWorkerAvailability(
    booking,
    workers,
    undefined,
    crossSociety,
  );
  const roster = availability.roster.map((worker) => {
    if (worker._id === excludeWorkerId) {
      return {
        ...worker,
        isAvailable: false,
        availabilityStatus: 'Pause request submitted',
      };
    }
    if (
      booking.workerId &&
      worker._id === String(booking.workerId)
    ) {
      return {
        ...worker,
        isAvailable: false,
        availabilityStatus: 'Currently assigned to this task',
      };
    }
    return worker;
  });
  return booking.bookingKind === 'Trial'
    ? roster.sort(
        (left, right) =>
          Number(right.isTrialWorker) - Number(left.isTrialWorker),
      )
    : roster;
};

const getAvailableReplacementWorkers = async (
  bookingId: string,
  excludeWorkerId?: string,
) => {
  const roster = await getReplacementWorkerRoster(bookingId, excludeWorkerId);
  return roster
    .filter((worker) => worker.isAvailable)
    .map((worker) => ({
    _id: String(worker._id),
    name: worker.name,
    }));
};

const assignTaskPauseReplacement = async (
  bookingId: string,
  sourceWorkerId: string,
  workerId: string,
  adminId: string,
) => {
  if (
    !Types.ObjectId.isValid(bookingId) ||
    !Types.ObjectId.isValid(sourceWorkerId) ||
    !Types.ObjectId.isValid(workerId) ||
    !Types.ObjectId.isValid(adminId)
  ) {
    throw new AppError(400, 'Invalid booking, worker, or administrator ID.');
  }
  const booking = await Booking.findOne({
    _id: bookingId,
    status: { $in: ['Pending', 'Confirmed', 'InProgress'] },
    isDeleted: { $ne: true },
  }).select('_id workerId societyId scheduleOffer');
  if (!booking) {
    throw new AppError(409, 'This booking is no longer active and cannot be reassigned.');
  }
  const replacement = await Worker.findOne({
    _id: workerId,
    societyIds: booking.societyId,
    status: 'ACTIVE',
    verificationStatus: { $ne: 'Pending' },
  }).select('_id');
  if (!replacement) {
    throw new AppError(409, 'The replacement worker is no longer active in this society.');
  }
  const releaseWorkerLock = await acquireWorkerAllocationLock(replacement._id);
  if (!releaseWorkerLock) {
    throw new AppError(409, 'This worker is being assigned another booking. Retry the assignment.');
  }

  try {
    const availableWorkers = await getAvailableReplacementWorkers(
      bookingId,
      sourceWorkerId,
    );
    if (!availableWorkers.some((worker) => worker._id === workerId)) {
      throw new AppError(
        409,
        'The selected worker is not available for this booking. Select an available worker and retry.',
      );
    }

    const assignedAt = new Date();
    const result = await Booking.updateOne(
      {
        _id: booking._id,
        workerId: booking.workerId ?? null,
        status: { $in: ['Pending', 'Confirmed', 'InProgress'] },
        isDeleted: { $ne: true },
        'scheduleOffer.status': { $ne: 'Accepting' },
      },
      {
        $set: {
          workerId: replacement._id,
          assignedAt,
          assignedBy: new Types.ObjectId(adminId),
          assignmentSource: 'Manual',
          assignmentResponseStatus: 'Accepted',
          assignmentResponseDeadline: null,
          assignmentRespondedAt: assignedAt,
          ...(booking.scheduleOffer?.status === 'Pending'
            ? {
                'scheduleOffer.status': 'Expired',
                'scheduleOffer.respondedAt': assignedAt,
              }
            : {}),
        },
        $unset: {
          declinedWorkerIds: 1,
          workerEtaAt: 1,
          workerEtaUpdatedAt: 1,
          workerEtaUpdatedBy: 1,
        },
      },
    );
    if (result.matchedCount !== 1) {
      throw new AppError(
        409,
        'This booking changed before the replacement was assigned. Refresh and retry.',
      );
    }
    return { bookingId: String(booking._id), workerId };
  } finally {
    await releaseWorkerLock();
  }
};

const getAvailableTimeForWorker = async (
  booking: HydratedDocument<IBooking>,
  worker: {
    _id: Types.ObjectId;
    isExperienced?: boolean;
    societyIds?: Types.ObjectId[];
  },
  session?: ClientSession,
) => {
  const flexible =
    booking.schedulingPreference === 'Any' ||
    booking.schedulingPreference === 'Window';
  const settings = flexible
    ? await SettingsService.getPublicSettings(String(booking.societyId))
    : null;
  const isCrossSociety = (worker.societyIds ?? []).every(
    societyId => String(societyId) !== String(booking.societyId),
  );
  const workerSocietyIds = (worker.societyIds ?? []).map(String);
  const shiftsQuery = WorkerShift.find({
    workerId: worker._id,
    societyId: isCrossSociety
      ? {$in: workerSocietyIds}
      : booking.societyId,
    shiftDate: getBookingDateKey(booking.bookingDate),
  })
    .select('startTime')
    .lean();
  if (session) shiftsQuery.session(session);
  const workerShifts = flexible ? await shiftsQuery : [];
  const operatingTimes = flexible
    ? getOperatingBookingTimes(
        settings!,
        booking.bookingDate,
        {
          durationMinutes: Number(booking.serviceDurationSnapshot),
          requiresWater: false,
        },
        workerShifts.map((shift) => shift.startTime),
      )
    : [booking.bookingTime];
  const candidateTimes =
    booking.schedulingPreference === 'Window' &&
    booking.preferredTimeStart &&
    booking.preferredTimeEnd
      ? filterBookingTimesToWindow(
          operatingTimes,
          booking.preferredTimeStart,
          booking.preferredTimeEnd,
          Number(booking.serviceDurationSnapshot),
        )
      : operatingTimes;

  for (const bookingTime of candidateTimes) {
    const candidateBooking =
      bookingTime === booking.bookingTime
        ? booking
        : Booking.hydrate({ ...booking.toObject(), bookingTime });
    const { workers } = await getBookingWorkerAvailability(
      candidateBooking,
      [worker],
      session,
      isCrossSociety,
    );
    if (workers.length) return bookingTime;
  }
  return null;
};

const autoAssignBooking = async (
  booking: HydratedDocument<IBooking>,
  allowLateBackup = false,
  flexibleBookingTime?: boolean,
  preferredWorkerId?: string,
) => {
  if (booking.bookingKind === 'Trial') return null;
  const companyId = booking.get('companyId');
  if (companyId) {
    const company = await Company.findById(companyId)
      .select('features.automaticTaskAssignment')
      .lean();
    if (company?.features?.automaticTaskAssignment === false) return null;
  }
  const now = new Date();
  const scheduledStart = getScheduledDateTime(
    booking.bookingDate,
    booking.bookingTime,
  );
  const canAssignLateBackup =
    allowLateBackup && indiaDateKey(scheduledStart) === indiaDateKey(now);
  const searchFlexibleTimes =
    flexibleBookingTime ??
    (booking.schedulingPreference === 'Any' ||
      booking.schedulingPreference === 'Window');
  if (
    booking.workerId ||
    ['Completed', 'Cancelled', 'InProgress'].includes(booking.status) ||
    (scheduledStart <= now && !canAssignLateBackup)
  ) {
    return null;
  }
  const pendingTaskPause = await LeaveRequest.exists({
    bookingId: booking._id,
    requestType: 'TaskPause',
    status: 'Pending',
    isDeleted: { $ne: true },
  });
  if (pendingTaskPause) return null;
  const societyWorkers = await Worker.find({
    societyIds: booking.societyId,
    status: 'ACTIVE',
    verificationStatus: { $ne: 'Pending' },
    _id: { $nin: booking.declinedWorkerIds ?? [] },
    ...(booking.bookingKind === 'Complimentary' ? { isExperienced: true } : {}),
  })
    .select('_id name email societyIds isExperienced')
    .lean();
  let assignedBookingTime = booking.bookingTime;
  let worker: (typeof societyWorkers)[number] | null = null;
  if (searchFlexibleTimes) {
    const settings = await SettingsService.getPublicSettings(
      String(booking.societyId),
    );
    const workerShifts = societyWorkers.length
      ? await WorkerShift.find({
          workerId: { $in: societyWorkers.map((candidate) => candidate._id) },
          societyId: booking.societyId,
          shiftDate: getBookingDateKey(booking.bookingDate),
        })
          .select('startTime')
          .lean()
      : [];
    const operatingServiceTimes = getOperatingBookingTimes(
      settings,
      booking.bookingDate,
      {
        durationMinutes: Number(booking.serviceDurationSnapshot),
        requiresWater: false,
      },
      workerShifts.map((shift) => shift.startTime),
    );
    const serviceTimes =
      booking.schedulingPreference === 'Window' &&
      booking.preferredTimeStart &&
      booking.preferredTimeEnd
        ? filterBookingTimesToWindow(
            operatingServiceTimes,
            booking.preferredTimeStart,
            booking.preferredTimeEnd,
            Number(booking.serviceDurationSnapshot),
          )
        : operatingServiceTimes;
    for (const bookingTime of serviceTimes) {
      const candidateBooking =
        bookingTime === booking.bookingTime
          ? booking
          : Booking.hydrate({ ...booking.toObject(), bookingTime });
      const { workers, loads } = await getBookingWorkerAvailability(
        candidateBooking,
        societyWorkers,
      );
      worker =
        workers.find(
          (candidate) => String(candidate._id) === preferredWorkerId,
        ) ?? selectLeastLoadedWorker(workers, loads);
      if (worker) {
        assignedBookingTime = bookingTime;
        break;
      }
    }
  } else {
    const { workers, loads } = await getBookingWorkerAvailability(
      booking,
      societyWorkers,
    );
    worker = selectLeastLoadedWorker(workers, loads);
  }
  if (!worker) return null;
  const releaseWorkerLock = await acquireWorkerAllocationLock(worker._id);
  if (!releaseWorkerLock) return null;
  let updatedBooking: HydratedDocument<IBooking> | null = null;
  try {
    const candidateBooking =
      assignedBookingTime === booking.bookingTime
        ? booking
        : Booking.hydrate({ ...booking.toObject(), bookingTime: assignedBookingTime });
    const { workers: stillAvailableWorkers } =
      await getBookingWorkerAvailability(candidateBooking, [worker]);
    if (!stillAvailableWorkers.length) return null;

    const assignedAt = new Date();
    updatedBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        workerId: null,
        status: { $in: ['Pending', 'Confirmed'] },
        ...(booking.scheduleOffer?.status === 'Pending'
          ? { 'scheduleOffer.status': 'Pending' }
          : { 'scheduleOffer.status': { $ne: 'Accepting' } }),
        isDeleted: false,
      },
      {
        $set: {
          workerId: worker._id,
          ...(searchFlexibleTimes ? { bookingTime: assignedBookingTime } : {}),
          assignedAt,
          assignedBy: null,
          assignmentSource: 'Automatic',
          assignmentResponseStatus: 'Accepted',
          assignmentResponseDeadline: null,
          assignmentRespondedAt: assignedAt,
          ...(booking.scheduleOffer?.status === 'Pending'
            ? {
                'scheduleOffer.status': 'Expired',
                'scheduleOffer.respondedAt': assignedAt,
              }
            : {}),
        },
      },
      { new: true, runValidators: true },
    );
  } finally {
    await releaseWorkerLock();
  }
  if (!updatedBooking) return null;
  const notifications = [];
  if (booking.customerId) {
    notifications.push(
      NotificationService.sendCustomerNotification(
        booking.customerId,
        canAssignLateBackup
          ? 'Backup worker assigned to your delayed CarWash booking'
          : 'Worker assigned to your CarWash booking',
        canAssignLateBackup
            ? `A backup worker has been assigned to your delayed booking on ${new Date(updatedBooking.bookingDate).toLocaleDateString()} at ${updatedBooking.bookingTime}.`
            : `A worker has been assigned to your booking on ${new Date(updatedBooking.bookingDate).toLocaleDateString()} at ${updatedBooking.bookingTime}.`,
      ),
    );
  }
  if (worker.email) {
    notifications.push(
      NotificationService.sendNotificationEmail(
        worker.email,
        canAssignLateBackup
          ? 'Backup CarWash job needs your response'
          : 'New CarWash job assigned',
        canAssignLateBackup
          ? `You have been assigned a delayed ${booking.serviceNameSnapshot} booking. Accept or decline within 10 minutes.`
          : `You have been assigned a ${booking.serviceNameSnapshot} booking on ${new Date(updatedBooking.bookingDate).toLocaleDateString()} at ${updatedBooking.bookingTime}. Accept or decline before the booking starts, within 10 minutes.`,
      ),
    );
  }
  await Promise.all(notifications);
  await NotificationService.notifyBookingAssigned(String(updatedBooking._id));
  return updatedBooking;
};

const autoAssignBookingWithoutBlocking = async (
  booking: HydratedDocument<IBooking>,
  flexibleBookingTime?: boolean,
  preferredWorkerId?: string,
) => {
  try {
    return (
      (await autoAssignBooking(
        booking,
        false,
        flexibleBookingTime,
        preferredWorkerId,
      )) ?? booking
    );
  } catch (error) {
    console.error(
      'Booking was created, but automatic worker assignment failed.',
      {
        bookingId: String(booking._id),
        error: error instanceof Error ? error.message : String(error),
      },
    );
    return booking;
  }
};

const reassignWorkerBookings = async (workerId: string) => {
  if (!Types.ObjectId.isValid(workerId)) {
    throw new AppError(400, 'Invalid worker ID.');
  }
  const now = new Date();
  const today = new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const bookings = await Booking.find({
    workerId: new Types.ObjectId(workerId),
    bookingDate: { $gte: today },
    status: { $in: ['Pending', 'Confirmed'] },
    workStatus: { $in: ['NotStarted', null] },
    'scheduleOffer.status': { $ne: 'Accepting' },
    isDeleted: false,
  })
    .select(
      '_id workerId bookingDate bookingTime status workStatus declinedWorkerIds',
    )
    .limit(1000);

  let reassigned = 0;
  let unassigned = 0;
  for (const booking of bookings) {
    if (
      getScheduledDateTime(booking.bookingDate, booking.bookingTime) <= now
    ) {
      continue;
    }
    const unassignedBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        workerId: new Types.ObjectId(workerId),
        status: { $in: ['Pending', 'Confirmed'] },
        workStatus: { $in: ['NotStarted', null] },
        isDeleted: false,
      },
      {
        $set: { workerId: null },
        $unset: {
          assignedAt: 1,
          assignedBy: 1,
          assignmentSource: 1,
          assignmentResponseStatus: 1,
          assignmentResponseDeadline: 1,
          assignmentRespondedAt: 1,
          declinedWorkerIds: 1,
          workerEtaAt: 1,
          workerEtaUpdatedAt: 1,
          workerEtaUpdatedBy: 1,
        },
      },
      { new: true, runValidators: true },
    );
    if (!unassignedBooking) continue;
    if (await autoAssignBooking(unassignedBooking)) reassigned += 1;
    else unassigned += 1;
  }
  const membershipsUnassigned = await Membership.updateMany(
    {
      workerId: new Types.ObjectId(workerId),
      status: 'Active',
      isDeleted: false,
    },
    {
      $set: { workerId: null, assignedAt: null, assignedBy: null },
      $unset: { assignmentSource: 1 },
    },
  );
  return {
    reassigned,
    unassigned,
    membershipsUnassigned: membershipsUnassigned.modifiedCount,
  };
};

const respondToWorkerAssignment = async (
  bookingId: string,
  workerId: string,
  response: 'accept' | 'decline',
) => {
  if (!Types.ObjectId.isValid(bookingId) || !Types.ObjectId.isValid(workerId)) {
    throw new AppError(400, 'Invalid booking or worker ID.');
  }
  const now = new Date();
  const assignmentFilter = {
    _id: new Types.ObjectId(bookingId),
    workerId: new Types.ObjectId(workerId),
    assignmentResponseStatus: 'Pending',
    assignmentResponseDeadline: { $gt: now },
    status: { $in: ['Pending', 'Confirmed'] },
    workStatus: 'NotStarted',
    isDeleted: false,
  };

  if (response === 'accept') {
    const acceptedBooking = await Booking.findOneAndUpdate(
      assignmentFilter,
      {
        $set: {
          assignmentResponseStatus: 'Accepted',
          assignmentRespondedAt: now,
        },
      },
      { new: true, runValidators: true },
    );
    if (!acceptedBooking) {
      throw new AppError(
        409,
        'This assignment is no longer available or its response deadline has passed.',
      );
    }
    await NotificationService.notifyBookingEvent(
      String(acceptedBooking._id),
      'booking.assignment_accepted',
      { id: workerId, role: 'WORKER' },
    );
    return acceptedBooking;
  }

  const declinedBooking = await Booking.findOneAndUpdate(
    assignmentFilter,
    {
      $set: {
        workerId: null,
        assignmentResponseStatus: 'Declined',
        assignmentRespondedAt: now,
      },
      $addToSet: { declinedWorkerIds: new Types.ObjectId(workerId) },
      $unset: {
        assignedAt: 1,
        assignedBy: 1,
        assignmentSource: 1,
        assignmentResponseDeadline: 1,
        workerEtaAt: 1,
        workerEtaUpdatedAt: 1,
        workerEtaUpdatedBy: 1,
      },
    },
    { new: true, runValidators: true },
  );
  if (!declinedBooking) {
    throw new AppError(
      409,
      'This assignment is no longer available or its response deadline has passed.',
    );
  }
  await NotificationService.notifyBookingEvent(
    String(declinedBooking._id),
    'booking.assignment_declined',
    { id: workerId, role: 'WORKER' },
    workerId,
  );
  return (await autoAssignBooking(declinedBooking)) ?? declinedBooking;
};

const reassignExpiredWorkerAssignments = async (now = new Date()) => {
  const pendingAssignments = await Booking.find({
    workerId: { $ne: null },
    assignmentResponseStatus: 'Pending',
    status: { $in: ['Pending', 'Confirmed'] },
    workStatus: 'NotStarted',
    isDeleted: false,
  })
    .select('_id workerId')
    .limit(500)
    .lean();

  let confirmed = 0;
  for (const pending of pendingAssignments) {
    if (!pending.workerId) continue;
    const confirmedBooking = await Booking.findOneAndUpdate(
      {
        _id: pending._id,
        workerId: pending.workerId,
        assignmentResponseStatus: 'Pending',
        status: { $in: ['Pending', 'Confirmed'] },
        workStatus: 'NotStarted',
        isDeleted: false,
      },
      {
        $set: {
          assignmentResponseStatus: 'Accepted',
          assignmentRespondedAt: now,
        },
        $unset: {
          assignmentResponseDeadline: 1,
        },
      },
      { new: true, runValidators: true },
    );
    if (confirmedBooking) confirmed += 1;
  }
  return { processed: pendingAssignments.length, confirmed };
};

const reassignNoShowWorkerAssignments = async (now = new Date()) => {
  const todayKey = indiaDateKey(now);
  const today = new Date(`${todayKey}T00:00:00.000Z`);
  const tomorrow = new Date(today);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const candidates = await Booking.find({
    bookingDate: { $gte: today, $lt: tomorrow },
    assignmentResponseStatus: 'Accepted',
    status: { $in: ['Pending', 'Confirmed'] },
    workStatus: 'NotStarted',
    vehicleQrVerifiedAt: null,
    customerAttendanceStatus: { $nin: ['NoShowReported', 'NoShowConfirmed'] },
    isDeleted: false,
  })
    .select(
      '_id workerId bookingDate bookingTime assignedAt customerId serviceNameSnapshot',
    )
    .limit(500);

  let reassigned = 0;
  let awaitingBackup = 0;
  for (const booking of candidates) {
    if (
      !booking.workerId ||
      !isWorkerArrivalOverdue(
        getScheduledDateTime(booking.bookingDate, booking.bookingTime),
        now,
      )
    ) {
      continue;
    }
    const unassignedBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        workerId: booking.workerId,
        assignedAt: booking.assignedAt,
        assignmentResponseStatus: 'Accepted',
        status: { $in: ['Pending', 'Confirmed'] },
        workStatus: 'NotStarted',
        vehicleQrVerifiedAt: null,
        customerAttendanceStatus: {
          $nin: ['NoShowReported', 'NoShowConfirmed'],
        },
        isDeleted: false,
      },
      {
        $set: {
          workerId: null,
          assignmentResponseStatus: 'Declined',
          assignmentRespondedAt: now,
        },
        $addToSet: { declinedWorkerIds: booking.workerId },
        $unset: {
          assignedAt: 1,
          assignedBy: 1,
          assignmentSource: 1,
          assignmentResponseDeadline: 1,
        },
      },
      { new: true, runValidators: true },
    );
    if (!unassignedBooking) continue;
    if (await autoAssignBooking(unassignedBooking, true)) {
      reassigned += 1;
    } else {
      awaitingBackup += 1;
      if (booking.customerId) {
        await NotificationService.sendCustomerNotification(
          booking.customerId,
          'Your CarWash booking is delayed',
          'Your assigned worker did not check in. We could not find an available backup worker yet; please contact support for help.',
        );
      }
    }
  }
  return { processed: candidates.length, reassigned, awaitingBackup };
};

const autoAssignUnassignedBookings = async (filters: {
  from: string;
  to: string;
  societyId?: string;
}) => {
  if (!isValidDateKey(filters.from) || !isValidDateKey(filters.to)) {
    throw new AppError(400, 'Choose valid YYYY-MM-DD dates.');
  }
  const start = new Date(`${filters.from}T00:00:00.000Z`);
  const end = new Date(`${filters.to}T00:00:00.000Z`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start > end ||
    (end.getTime() - start.getTime()) / 86_400_000 > 30
  ) {
    throw new AppError(400, 'Choose a valid date range of at most 31 days.');
  }
  if (filters.societyId && !Types.ObjectId.isValid(filters.societyId)) {
    throw new AppError(400, 'Society ID is invalid.');
  }
  const endExclusive = new Date(end);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  const query: FilterQuery<IBooking> = {
    bookingDate: { $gte: start, $lt: endExclusive },
    workerId: null,
    status: { $in: ['Pending', 'Confirmed'] },
    isDeleted: false,
    ...(filters.societyId ? { societyId: filters.societyId } : {}),
  };
  let scanned = 0;
  let assigned = 0;
  const cursor = Booking.find(query)
    .sort({ bookingDate: 1, bookingTime: 1, createdAt: 1 })
    .cursor();
  for await (const booking of cursor) {
    scanned += 1;
    if (await autoAssignBooking(booking)) assigned += 1;
  }
  return { scanned, assigned, unassigned: scanned - assigned };
};

const timeFromMinutes = (minutes: number) =>
  `${Math.floor(minutes / 60)
    .toString()
    .padStart(2, '0')}:${(minutes % 60).toString().padStart(2, '0')}`;

type TBookingOperations =
  Awaited<ReturnType<typeof SettingsService.getPublicSettings>>['operations'];

const getMembershipFallbackTime = (
  operations: TBookingOperations,
  bookingDate: Date,
  durationMinutes: number,
  requiresWater: boolean,
) => {
  const dateKey = getBookingDateKey(bookingDate);
  return (
    generateOperatingTimeSlots(operations, [dateKey], durationMinutes).find(
      (slot) =>
        !getBookingOperationsBlockReason(
          operations,
          bookingDate,
          slot.startTime,
          durationMinutes,
          requiresWater,
        ),
    )?.startTime ??
    operations.businessHours.find(
      (hours) => hours.dayOfWeek === bookingDate.getUTCDay(),
    )?.opensAt ??
    '09:00'
  );
};

const getDailyMembershipWorkerOptions = async (
  bookingDate: Date,
  societyId: Types.ObjectId | string,
  durationMinutes: number,
  requiresWater: boolean,
  operations: TBookingOperations,
  workers: Array<{ _id: Types.ObjectId; email?: string }>,
) => {
  const shiftDate = getBookingDateKey(bookingDate);
  const fallbackTime = getMembershipFallbackTime(
    operations,
    bookingDate,
    durationMinutes,
    requiresWater,
  );
  const dayStart = new Date(`${shiftDate}T00:00:00.000Z`);
  const dayEnd = new Date(dayStart);
  dayEnd.setUTCDate(dayEnd.getUTCDate() + 1);
  const workerIds = workers.map((worker) => worker._id);
  const [shifts, approvedLeaves, existingBookings, otherSocietyBookings] =
    await Promise.all([
      WorkerShift.find({ workerId: { $in: workerIds }, societyId, shiftDate })
        .select('workerId startTime endTime')
        .lean(),
      LeaveRequest.find({
        workerId: { $in: workerIds },
        requestType: { $ne: 'TaskPause' },
        status: 'Approved',
        startDate: { $lte: shiftDate },
        endDate: { $gte: shiftDate },
      })
        .select('workerId')
        .lean(),
      Booking.find({
        societyId,
        workerId: { $in: workerIds },
        bookingDate: { $gte: dayStart, $lt: dayEnd },
        status: { $in: ['Pending', 'Confirmed', 'InProgress'] },
        isDeleted: { $ne: true },
      })
        .select('workerId bookingTime serviceDurationSnapshot')
        .lean(),
      Booking.find({
        societyId: { $ne: societyId },
        workerId: { $in: workerIds },
        bookingDate: { $gte: dayStart, $lt: dayEnd },
        status: { $in: ['Pending', 'Confirmed', 'InProgress'] },
        isDeleted: { $ne: true },
      })
        .select('workerId')
        .lean(),
    ]);

  const shiftByWorker = new Map(
    shifts.map((shift) => [String(shift.workerId), shift]),
  );
  const workersOnLeave = new Set(
    approvedLeaves.map((leave) => String(leave.workerId)),
  );
  const workersAtOtherSocieties = new Set(
    otherSocietyBookings.map((booking) => String(booking.workerId)),
  );
  const bookingsByWorker = new Map<
    string,
    Array<{ bookingTime: string; durationMinutes?: number | null }>
  >();
  for (const existing of existingBookings) {
    const workerId = String(existing.workerId);
    const bookings = bookingsByWorker.get(workerId) ?? [];
    bookings.push({
      bookingTime: existing.bookingTime,
      durationMinutes: existing.serviceDurationSnapshot,
    });
    bookingsByWorker.set(workerId, bookings);
  }

  const options: Array<{
    worker: (typeof workers)[number];
    bookingTime: string;
    load: number;
  }> = [];
  for (const worker of workers) {
    const workerId = String(worker._id);
    const shift = shiftByWorker.get(workerId);
    const shiftStart = shift ? minutesFromClock(shift.startTime) : null;
    const shiftEnd = shift ? minutesFromClock(shift.endTime) : null;
    if (
      !shift ||
      shiftStart === null ||
      shiftEnd === null ||
      workersOnLeave.has(workerId) ||
      workersAtOtherSocieties.has(workerId)
    ) {
      continue;
    }

    for (
      let start = shiftStart;
      start + durationMinutes <= shiftEnd;
      start += 15
    ) {
      const bookingTime = timeFromMinutes(start);
      if (
        getScheduledDateTime(bookingDate, bookingTime).getTime() <= Date.now()
      ) {
        continue;
      }
      if (
        getBookingOperationsBlockReason(
          operations,
          bookingDate,
          bookingTime,
          durationMinutes,
          requiresWater,
        )
      ) {
        continue;
      }
      if (
        matchesWorkerAvailability(
          shift,
          { bookingTime, durationMinutes },
          false,
          bookingsByWorker.get(workerId) ?? [],
        )
      ) {
        options.push({
          worker,
          bookingTime,
          load: bookingsByWorker.get(workerId)?.length ?? 0,
        });
        break;
      }
    }
  }

  return { options, fallbackTime };
};

const ensureMonthlyMembershipSchedule = async (membershipId: string) => {
  if (!Types.ObjectId.isValid(membershipId)) {
    throw new AppError(400, 'Invalid membership ID');
  }

  const membership = await Membership.findOne({
    _id: membershipId,
    isDeleted: false,
  }).populate('planId', 'billingCycle dailyWashServiceId');
  if (!membership) throw new AppError(404, 'Membership not found');
  if (membership.status !== 'Active' || membership.paymentStatus !== 'Paid') {
    return { scheduled: 0, assigned: 0, needsCoverage: 0 };
  }

  const plan =
    membership.planId && typeof membership.planId === 'object'
      ? (membership.planId as unknown as {
          billingCycle?: string;
          dailyWashServiceId?: Types.ObjectId | string;
        })
      : null;
  if (plan?.billingCycle !== 'Monthly') {
    return { scheduled: 0, assigned: 0, needsCoverage: 0 };
  }
  if (membership.monthlyScheduleStatus === 'Generated') {
    return { scheduled: 0, assigned: 0, needsCoverage: 0 };
  }

  const validityDays = Number(membership.planValidityDays);
  const startDate = new Date(membership.startDate);
  startDate.setUTCHours(0, 0, 0, 0);
  const endDate = new Date(membership.endDate);
  const startKey = startDate.toISOString().slice(0, 10);
  const endKey = endDate.toISOString().slice(0, 10);
  const dateKeys = getInclusiveUtcDateKeys(startDate, endDate);
  if (
    !Number.isInteger(validityDays) ||
    validityDays < 1 ||
    dateKeys.length !== validityDays ||
    dateKeys[0] !== startKey ||
    Number(membership.includedWashes) < validityDays
  ) {
    throw new AppError(
      400,
      'Monthly membership dates and wash allowance must cover every validity day.',
    );
  }

  const serviceId =
    membership.dailyWashServiceIdSnapshot ?? plan.dailyWashServiceId;
  if (!serviceId || !Types.ObjectId.isValid(String(serviceId))) {
    throw new AppError(
      400,
      'This monthly membership has no configured daily WashService.',
    );
  }
  const [service, car] = await Promise.all([
    WashService.findById(serviceId),
    Car.findOne({ _id: membership.carId, isDeleted: false }).select(
      '_id createdBy',
    ),
  ]);
  if (!service) throw new AppError(404, 'Daily WashService not found');
  if (!car) throw new AppError(404, 'Membership car not found');
  const scheduleSettings = await SettingsService.getPublicSettings(
    String(membership.societyId),
  );

  const staleLockDate = new Date(Date.now() - 30 * 60 * 1000);
  const claimed = await Membership.findOneAndUpdate(
    {
      _id: membership._id,
      status: 'Active',
      paymentStatus: 'Paid',
      isDeleted: false,
      monthlyScheduleStatus: { $ne: 'Generated' },
      $or: [
        { monthlyScheduleStatus: { $ne: 'Generating' } },
        { monthlyScheduleLockAt: { $lt: staleLockDate } },
        { monthlyScheduleLockAt: null },
        { monthlyScheduleLockAt: { $exists: false } },
      ],
    },
    {
      $set: {
        monthlyScheduleStatus: 'Generating',
        monthlyScheduleLockAt: new Date(),
      },
    },
    { new: true },
  );
  if (!claimed) {
    const current = await Membership.findById(membership._id).select(
      'monthlyScheduleStatus',
    );
    if (current?.monthlyScheduleStatus === 'Generated') {
      return { scheduled: dateKeys.length, assigned: 0, needsCoverage: 0 };
    }
    return {
      scheduled: 0,
      assigned: 0,
      needsCoverage: 0,
      inProgress: true,
    };
  }

  try {
    const endExclusive = new Date(`${endKey}T00:00:00.000Z`);
    endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
    let createdCount = 0;
    for (const dateKey of dateKeys) {
      const bookingDate = new Date(`${dateKey}T00:00:00.000Z`);
      const existing = await Booking.findOne({
        membershipId: membership._id,
        bookingDate: {
          $gte: bookingDate,
          $lt: new Date(bookingDate.getTime() + 86_400_000),
        },
        isDeleted: false,
      }).select('_id');
      if (existing) {
        await Membership.updateOne(
          { _id: membership._id, monthlySchedulePendingDates: dateKey },
          { $pull: { monthlySchedulePendingDates: dateKey } },
        );
        continue;
      }

      let latestMembership = await Membership.findById(membership._id).select(
        'reservedBookingDates usedBookingDates monthlySchedulePendingDates',
      );
      if (latestMembership?.monthlySchedulePendingDates?.includes(dateKey)) {
        if (latestMembership.reservedBookingDates?.includes(dateKey)) {
          await Membership.updateOne(
            {
              _id: membership._id,
              reservedWashes: { $gt: 0 },
              reservedBookingDates: dateKey,
              monthlySchedulePendingDates: dateKey,
            },
            {
              $inc: { reservedWashes: -1 },
              $pull: {
                reservedBookingDates: dateKey,
                monthlySchedulePendingDates: dateKey,
              },
            },
          );
        } else {
          await Membership.updateOne(
            { _id: membership._id, monthlySchedulePendingDates: dateKey },
            { $pull: { monthlySchedulePendingDates: dateKey } },
          );
        }
        latestMembership = await Membership.findById(membership._id).select(
          'reservedBookingDates usedBookingDates monthlySchedulePendingDates',
        );
      }
      if (latestMembership?.usedBookingDates?.includes(dateKey)) continue;
      if (latestMembership?.reservedBookingDates?.includes(dateKey)) {
        throw new AppError(
          409,
          `A wash booking for ${dateKey} is already being created.`,
        );
      }

      const reservedMembership = await Membership.findOneAndUpdate(
        {
          _id: membership._id,
          status: 'Active',
          paymentStatus: 'Paid',
          reservedBookingDates: { $ne: dateKey },
          usedBookingDates: { $ne: dateKey },
          monthlySchedulePendingDates: { $ne: dateKey },
          $expr: {
            $lt: [
              {
                $add: [
                  { $ifNull: ['$usedWashes', 0] },
                  { $ifNull: ['$reservedWashes', 0] },
                ],
              },
              Number(membership.includedWashes),
            ],
          },
        },
        {
          $inc: { reservedWashes: 1 },
          $addToSet: {
            reservedBookingDates: dateKey,
            monthlySchedulePendingDates: dateKey,
          },
        },
        { new: true },
      );
      if (!reservedMembership) {
        const [dateBooking, latest] = await Promise.all([
          Booking.findOne({
            membershipId: membership._id,
            bookingDate: {
              $gte: bookingDate,
              $lt: new Date(bookingDate.getTime() + 86_400_000),
            },
            isDeleted: false,
          }).select('_id'),
          Membership.findById(membership._id).select(
            'reservedBookingDates usedBookingDates monthlySchedulePendingDates',
          ),
        ]);
        if (dateBooking || latest?.usedBookingDates?.includes(dateKey))
          continue;
        if (latest?.reservedBookingDates?.includes(dateKey)) {
          // A customer booking may have reserved this date during schedule generation.
          continue;
        }
        throw new AppError(
          409,
          'No membership washes remain for the full daily schedule.',
        );
      }

      try {
        await Booking.create({
          customerId: car.createdBy,
          societyId: membership.societyId,
          flatId: membership.flatId,
          carId: membership.carId,
          serviceId: service._id,
          membershipId: membership._id,
          bookingDate,
          bookingTime: getMembershipFallbackTime(
            scheduleSettings.operations,
            bookingDate,
            Number(service.durationMinutes),
            service.requiresWater !== false,
          ),
          schedulingPreference: 'Any',
          paymentType: 'Membership',
          bookingKind: 'Standard',
          serviceNameSnapshot: service.name,
          servicePriceSnapshot: Number(service.price),
          serviceDurationSnapshot: Number(service.durationMinutes),
          amountPayable: 0,
          paymentStatus: 'Paid',
          status: 'Confirmed',
          remarks: 'Automatically scheduled for the monthly membership.',
        });
      } catch (error) {
        await Membership.updateOne(
          { _id: membership._id, reservedBookingDates: dateKey },
          {
            $inc: { reservedWashes: -1 },
            $pull: {
              reservedBookingDates: dateKey,
              monthlySchedulePendingDates: dateKey,
            },
          },
        );
        throw error;
      }
      await Membership.updateOne(
        { _id: membership._id, monthlySchedulePendingDates: dateKey },
        { $pull: { monthlySchedulePendingDates: dateKey } },
      );
      createdCount += 1;
    }

    const bookings = await Booking.find({
      membershipId: membership._id,
      bookingDate: { $gte: startDate, $lt: endExclusive },
      paymentType: 'Membership',
      bookingKind: { $ne: 'Complimentary' },
      status: { $in: ['Pending', 'Confirmed', 'InProgress'] },
      isDeleted: false,
    }).sort({ bookingDate: 1, bookingTime: 1 });
    let assignedCount = 0;
    const workerEmailsById = new Map<string, string>();
    try {
      const societyWorkers = await Worker.find({
        societyIds: membership.societyId,
        status: 'ACTIVE',
        verificationStatus: { $ne: 'Pending' },
      })
        .select('_id email')
        .lean();
      for (const worker of societyWorkers) {
        if (worker.email) {
          workerEmailsById.set(String(worker._id), worker.email);
        }
      }
      const dailyOptions = new Map<
        string,
        Awaited<ReturnType<typeof getDailyMembershipWorkerOptions>>
      >();
      for (const booking of bookings) {
        if (booking.workerId) continue;
        const dateKey = getBookingDateKey(new Date(booking.bookingDate));
        if (!dailyOptions.has(dateKey)) {
          dailyOptions.set(
            dateKey,
            await getDailyMembershipWorkerOptions(
              new Date(booking.bookingDate),
              membership.societyId,
              Number(booking.serviceDurationSnapshot),
              service.requiresWater !== false,
              scheduleSettings.operations,
              societyWorkers,
            ),
          );
        }
      }

      const unassignedBookings = bookings.filter((booking) => !booking.workerId);
      const assignedWorkerIds = [
        ...new Set(
          bookings
            .filter((booking) => booking.workerId)
            .map((booking) => String(booking.workerId)),
        ),
      ];
      const requiredDates = [
        ...new Set(
          unassignedBookings.map((booking) =>
            getBookingDateKey(new Date(booking.bookingDate)),
          ),
        ),
      ];
      const assignments = selectMonthlyWorkerAssignments(
        requiredDates.map((dateKey) => {
          const dayOptions = dailyOptions.get(dateKey);
          return {
            dateKey,
            fallbackTime: dayOptions?.fallbackTime ?? '09:00',
            options:
              dayOptions?.options.map((option) => ({
                workerId: String(option.worker._id),
                bookingTime: option.bookingTime,
                load: option.load,
              })) ?? [],
          };
        }),
        assignedWorkerIds.length <= 1
          ? assignedWorkerIds[0] ?? String(membership.workerId ?? '')
          : undefined,
      );
      const assignmentByDate = new Map(
        assignments.map((assignment) => [assignment.dateKey, assignment]),
      );

      for (const booking of unassignedBookings) {
        const dateKey = getBookingDateKey(new Date(booking.bookingDate));
        const assignment = assignmentByDate.get(dateKey);
        const preferredWorkerId =
          assignment?.workerId ?? String(membership.workerId ?? '');
        const updatedBooking = await autoAssignBooking(
          booking,
          false,
          true,
          preferredWorkerId,
        );
        if (updatedBooking?.workerId) {
          assignedCount += 1;
          continue;
        }
        await Booking.updateOne(
          { _id: booking._id, workerId: null, isDeleted: false },
          {
            $set: {
              bookingTime:
                assignment?.bookingTime ??
                dailyOptions.get(dateKey)?.fallbackTime ??
                '09:00',
            },
          },
        );
      }

    } catch (error) {
      console.error(
        'Monthly membership bookings were created, but automatic worker assignment failed.',
        {
          membershipId: String(membership._id),
          error: error instanceof Error ? error.message : String(error),
        },
      );
    }

    const finalBookings = await Booking.find({
      membershipId: membership._id,
      bookingDate: { $gte: startDate, $lt: endExclusive },
      paymentType: 'Membership',
      bookingKind: { $ne: 'Complimentary' },
      status: { $ne: 'Cancelled' },
      isDeleted: false,
    }).select('workerId');
    const finalWorkerIds = [
      ...new Set(
        finalBookings
          .filter((booking) => booking.workerId)
          .map((booking) => String(booking.workerId)),
      ),
    ];
    const allAssignedToSameWorker =
      finalBookings.length === dateKeys.length &&
      finalWorkerIds.length === 1 &&
      finalBookings.every((booking) => booking.workerId);
    await Membership.updateOne(
      { _id: membership._id },
      {
        $set: {
          monthlyScheduleStatus: 'Generated',
          monthlyScheduleLockAt: null,
          monthlyScheduleGeneratedAt: new Date(),
          ...(allAssignedToSameWorker
            ? {
                workerId: finalWorkerIds[0],
                assignedAt: new Date(),
                assignedBy: null,
              }
            : { workerId: null, assignedAt: null, assignedBy: null }),
        },
      },
    );

    const needsCoverage = finalBookings.filter(
      (booking) => !booking.workerId,
    ).length;
    const assignedWorkerSummaries = finalWorkerIds.flatMap((workerId) => {
      const email = workerEmailsById.get(workerId);
      return email
        ? [
            {
              email,
              count: finalBookings.filter(
                (booking) => String(booking.workerId) === workerId,
              ).length,
            },
          ]
        : [];
    });
    await Promise.all([
      car.createdBy
        ? NotificationService.sendCustomerNotification(
            car.createdBy,
            'Your monthly CarWash schedule is ready',
            `${finalBookings.length} daily services have been scheduled. ${needsCoverage} still need worker coverage.`,
          )
        : Promise.resolve(),
      ...assignedWorkerSummaries
        .map(({ email, count }) =>
          NotificationService.sendNotificationEmail(
            email,
            'Monthly CarWash schedule assigned',
            `You have been assigned ${count} daily service${count === 1 ? '' : 's'} for a monthly membership.`,
          ),
        ),
    ]);

    return {
      scheduled: createdCount,
      assigned: assignedCount,
      needsCoverage,
    };
  } catch (error) {
    await Membership.updateOne(
      { _id: membership._id, monthlyScheduleStatus: 'Generating' },
      {
        $set: {
          monthlyScheduleStatus: 'NotStarted',
          monthlyScheduleLockAt: null,
        },
      },
    );
    throw error;
  }
};

const createBooking = async (data: any) => {
  const [car, society, flat, service] = await Promise.all([
    Car.findOne({
      _id: data.carId,
      isDeleted: false,
    }),
    Society.findOne({
      _id: data.societyId,
      isDeleted: false,
    }),
    Flat.findOne({
      _id: data.flatId,
      societyId: data.societyId,
      isDeleted: false,
    }),
    WashService.findOne({
      _id: data.serviceId,
      isDeleted: false,
      status: 'Active',
    }),
  ]);

  if (!car) throw new Error('Car not found or inactive');
  if (!society) throw new Error('Society not found');
  if (!flat) throw new Error('Flat not found');
  if (society.status !== 'VERIFIED') {
    throw new Error('Selected Society is not verified by admin yet');
  }

  if (!service) {
    throw new Error('Wash service not found or inactive');
  }

  if (String(car.societyId) !== String(data.societyId)) {
    throw new Error('Car does not belong to selected society');
  }

  if (String(car.flatId) !== String(data.flatId)) {
    throw new Error('Car does not belong to selected flat');
  }

  if (data.customerId) {
    if (
      String(car.createdBy) !== String(data.customerId) ||
      car.createdByRole !== 'CUSTOMER'
    ) {
      throw new Error('You can only book a wash for your own car');
    }

    if (car.verificationStatus !== 'VERIFIED') {
      throw new Error('Your car must be verified before booking a wash');
    }

    if (car.status !== 'Active') {
      throw new Error('Your car must be active before booking a wash');
    }
  }

  const bookingDate = new Date(data.bookingDate);

  if (Number.isNaN(bookingDate.getTime())) {
    throw new Error('Invalid booking date');
  }
  const rangeStartDate = new Date(data.startDate ?? bookingDate);
  const rangeEndDate = new Date(data.endDate ?? bookingDate);
  if (
    Number.isNaN(rangeStartDate.getTime()) ||
    Number.isNaN(rangeEndDate.getTime()) ||
    rangeStartDate > rangeEndDate ||
    bookingDate < rangeStartDate ||
    bookingDate > rangeEndDate
  ) {
    throw new Error('Invalid booking date range');
  }
  if (data.customerId && data.paymentType === 'Individual') {
    if (
      rangeStartDate.toISOString().slice(0, 10) !==
      rangeEndDate.toISOString().slice(0, 10)
    ) {
      throw new AppError(400, 'Single-wash bookings must be for one day.');
    }
    if (!isWithinSingleWashAdvanceWindow(bookingDate)) {
      throw new AppError(
        400,
        'Single-wash bookings are available from today through the next three days.',
      );
    }
  }
  const startOfBookingRange = new Date(rangeStartDate);
  startOfBookingRange.setUTCHours(0, 0, 0, 0);
  const endOfBookingRange = new Date(rangeEndDate);
  endOfBookingRange.setUTCHours(0, 0, 0, 0);
  endOfBookingRange.setUTCDate(endOfBookingRange.getUTCDate() + 1);
  const duplicateBooking = await Booking.exists({
    customerId: data.customerId,
    carId: data.carId,
    status: { $ne: 'Cancelled' },
    isDeleted: false,
    $or: [
      {
        startDate: { $lt: endOfBookingRange },
        endDate: { $gte: startOfBookingRange },
      },
      {
        bookingDate: {
          $gte: startOfBookingRange,
          $lt: endOfBookingRange,
        },
      },
    ],
  });
  if (duplicateBooking) {
    throw new Error(
      data.startDate || data.endDate
        ? 'You already have a booking for this car during the selected date range'
        : 'You already have a booking for this car on the selected date',
    );
  }
  const bookingSettings = await validateConfiguredBookingWindow(
    data.societyId,
    bookingDate,
  );
  const schedulingPreference =
    data.schedulingPreference ?? (data.bookingTime ? 'Fixed' : 'Any');
  const preferredTimeStart =
    data.preferredTimeStart ??
    (schedulingPreference === 'Fixed' ? data.bookingTime : undefined);
  const preferredTimeEnd = data.preferredTimeEnd;
  const serviceDetails = {
    durationMinutes: Number(service.durationMinutes),
    requiresWater: service.requiresWater !== false,
  };
  const bookingTime =
    schedulingPreference === 'Window'
      ? filterBookingTimesToWindow(
          getOperatingBookingTimes(bookingSettings, bookingDate, serviceDetails),
          String(preferredTimeStart),
          String(preferredTimeEnd),
          serviceDetails.durationMinutes,
        )[0]
      : schedulingPreference === 'Fixed'
        ? preferredTimeStart ?? data.bookingTime
        : data.bookingTime ??
          getDefaultBookingTime(bookingSettings, bookingDate, serviceDetails);
  if (!bookingTime) {
    throw new AppError(
      409,
      'No operating service time fits the preferred availability window. Choose a wider window or another date.',
    );
  }
  validateFutureSchedule(bookingDate, bookingTime);
  validateOperationalBooking(
    bookingSettings,
    bookingDate,
    bookingTime,
    service,
  );
  const servicePrice = getLocationServicePrice(
    Number(service.price),
    String(service._id),
    bookingSettings.operations,
  );

  const baseBooking = {
    ...data,
    bookingDate,
    ...(data.startDate && data.endDate
      ? { startDate: rangeStartDate, endDate: rangeEndDate }
      : {}),
    bookingTime,
    schedulingPreference,
    ...(preferredTimeStart ? { preferredTimeStart } : {}),
    ...(preferredTimeEnd ? { preferredTimeEnd } : {}),
    serviceNameSnapshot: service.name,
    servicePriceSnapshot: servicePrice,
    serviceDurationSnapshot: Number(service.durationMinutes),
    remarks: data.remarks ?? '',
  };

  if (data.paymentType === 'Membership') {
    const membership = await Membership.findOne({
      _id: data.membershipId,
      carId: data.carId,
      societyId: data.societyId,
      flatId: data.flatId,
      status: 'Active',
      paymentStatus: 'Paid',
      isDeleted: false,
      startDate: { $lte: rangeStartDate },
      endDate: { $gte: rangeEndDate },
    });

    if (!membership) {
      throw new Error('No active membership matches this car and booking date');
    }
    const membershipServiceId =
      membership.dailyWashServiceIdSnapshot ??
      (await Plan.findById(membership.planId).select('dailyWashServiceId'))
        ?.dailyWashServiceId;
    if (!membershipServiceId) {
      throw new Error(
        'This membership has no configured daily wash service.',
      );
    }
    if (String(membershipServiceId) !== String(service._id)) {
      throw new Error(
        'Membership bookings must use the daily wash service included in the plan.',
      );
    }
    const allowance = Math.max(0, Number(membership.includedWashes ?? 0));
    const bookingDateKey = bookingDate.toISOString().slice(0, 10);
    const startOfBookingDate = new Date(bookingDate);
    startOfBookingDate.setUTCHours(0, 0, 0, 0);
    const endOfBookingDate = new Date(startOfBookingDate);
    endOfBookingDate.setUTCDate(endOfBookingDate.getUTCDate() + 1);
    const existingWash = await Booking.exists({
      membershipId: membership._id,
      bookingDate: { $gte: startOfBookingDate, $lt: endOfBookingDate },
      status: { $ne: 'Cancelled' },
      isDeleted: false,
    });
    if (
      existingWash ||
      membership.usedBookingDates?.includes(bookingDateKey) ||
      membership.reservedBookingDates?.includes(bookingDateKey)
    ) {
      throw new Error(
        'This membership already has a wash booked for this date',
      );
    }

    const reservedMembership = await Membership.findOneAndUpdate(
      {
        _id: membership._id,
        status: 'Active',
        paymentStatus: 'Paid',
        reservedBookingDates: { $ne: bookingDateKey },
        usedBookingDates: { $ne: bookingDateKey },
        $expr: {
          $lt: [
            {
              $add: [
                { $ifNull: ['$usedWashes', 0] },
                { $ifNull: ['$reservedWashes', 0] },
              ],
            },
            allowance,
          ],
        },
      },
      {
        $inc: { reservedWashes: 1 },
        $addToSet: { reservedBookingDates: bookingDateKey },
      },
      { new: true },
    );

    if (!reservedMembership) {
      throw new Error('No membership washes remaining');
    }

    let reservedSlot: Awaited<ReturnType<typeof reserveCustomerSlot>> = null;
    let booking: HydratedDocument<IBooking>;
    try {
      reservedSlot = await reserveCustomerSlot(
        { ...data, serviceDurationMinutes: service.durationMinutes },
        bookingDate,
      );
      booking = await Booking.create({
        ...baseBooking,
        ...(reservedSlot ? { slotId: reservedSlot._id } : {}),
        paymentType: 'Membership',
        amountPayable: 0,
        paymentStatus: 'Paid',
        status: 'Confirmed',
      });
    } catch (error) {
      await releaseSlot(reservedSlot?._id);
      await Membership.updateOne(
        {
          _id: membership._id,
          reservedWashes: { $gt: 0 },
        },
        {
          $inc: { reservedWashes: -1 },
          $pull: { reservedBookingDates: bookingDateKey },
        },
      );

      throw error;
    }
    const assignedBooking = await autoAssignBookingWithoutBlocking(
      booking,
      schedulingPreference !== 'Fixed' && !data.bookingTime,
    );
    await NotificationService.notifyBookingCreated(String(assignedBooking._id), {
      id: data.customerId,
      role: data.customerId ? 'CUSTOMER' : 'SYSTEM',
    });
    return assignedBooking;
  }

  const reservedSlot = await reserveCustomerSlot(
    { ...data, serviceDurationMinutes: service.durationMinutes },
    bookingDate,
  );
  let booking: HydratedDocument<IBooking>;
  try {
    booking = await Booking.create({
      ...baseBooking,
      ...(reservedSlot ? { slotId: reservedSlot._id } : {}),
      paymentType: 'Individual',
      membershipId: undefined,
      paymentMethod: data.paymentMethod ?? 'Stripe',
      ...(data.paymentMethod === 'Cash'
        ? { cashCollectionStatus: 'NotRecorded' }
        : {}),
      amountPayable: servicePrice,
      paymentStatus: 'Pending',
      status: 'Pending',
    });
  } catch (error) {
    await releaseSlot(reservedSlot?._id);
    throw error;
  }
  const assignedBooking = await autoAssignBookingWithoutBlocking(
    booking,
    schedulingPreference !== 'Fixed' && !data.bookingTime,
  );
  await NotificationService.notifyBookingCreated(String(assignedBooking._id), {
    id: data.customerId,
    role: data.customerId ? 'CUSTOMER' : 'SYSTEM',
  });
  return assignedBooking;
};

const getTrialIdentitySecret = () => {
  const secret = config.jwt_refresh_secret;
  if (typeof secret !== 'string' || !secret) {
    throw new AppError(
      503,
      'Trial eligibility checks are unavailable because identity hashing is not configured.',
    );
  }
  return secret;
};

const getTrialPhoneKey = (phone: string) => {
  let normalizedPhone: string;
  try {
    normalizedPhone = normalizeTrialPhone(phone);
  } catch (error) {
    throw new AppError(
      400,
      error instanceof Error ? error.message : 'Trial identity is invalid.',
    );
  }
  return {
    normalizedPhone,
    secret: getTrialIdentitySecret(),
  };
};

const getTrialIdentityKeys = (phone: string, registrationNumber: string) => {
  let normalizedRegistration: string;
  try {
    normalizedRegistration =
      normalizeTrialVehicleRegistration(registrationNumber);
  } catch (error) {
    throw new AppError(
      400,
      error instanceof Error ? error.message : 'Trial identity is invalid.',
    );
  }
  const { normalizedPhone, secret } = getTrialPhoneKey(phone);
  return {
    phoneKey: createTrialIdentityKey(normalizedPhone, secret),
    vehicleKey: createTrialIdentityKey(normalizedRegistration, secret),
  };
};

const hasConsumedTrial = (customerId: string, phoneKey: string) =>
  TrialEligibility.exists({
    status: 'Used',
    $or: [{ customerId: new Types.ObjectId(customerId) }, { phoneKey }],
  });

const getTrialBookingOptions = async (customerId: string) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new AppError(401, 'Customer identity is invalid.');
  }
  const customer = await Customer.findById(customerId).select('phone');
  if (!customer) throw new AppError(404, 'Customer account not found.');
  const { normalizedPhone, secret } = getTrialPhoneKey(customer.phone);
  const phoneKey = createTrialIdentityKey(normalizedPhone, secret);
  const trialUsed = await hasConsumedTrial(customerId, phoneKey);
  if (trialUsed) return [];

  const societies = await Society.find({
    createdBy: customerId,
    createdByRole: 'CUSTOMER',
    isDeleted: { $ne: true },
  })
    .select(
      '_id name status trialTravelFee trialWashServiceId createdBy createdByRole',
    )
    .sort({ name: 1 })
    .lean();
  if (!societies.length) return [];

  const societyIds = societies.map((society) => society._id);
  const [cars, activePlanSocietyIds, phoneRedemption] = await Promise.all([
    Car.find({
      societyId: { $in: societyIds },
      createdBy: customerId,
      createdByRole: 'CUSTOMER',
      isDeleted: false,
    })
      .select(
        '_id societyId flatId registrationNumber make model status verificationStatus',
      )
      .lean(),
    Plan.distinct('societyId', {
      societyId: { $in: societyIds },
      status: 'Active',
      isDeleted: false,
    }),
    TrialEligibility.exists({ phoneKey }),
  ]);
  const serviceIds = societies
    .map((society) => society.trialWashServiceId)
    .filter((id): id is Types.ObjectId => Boolean(id));
  const services = serviceIds.length
    ? await WashService.find({
        _id: { $in: serviceIds },
        status: 'Active',
        isDeleted: false,
      })
        .select('_id name durationMinutes requiresWater')
        .lean()
    : [];
  const servicesById = new Map(
    services.map((service) => [String(service._id), service]),
  );
  const carsBySociety = new Map<string, typeof cars>();
  for (const car of cars) {
    const key = String(car.societyId);
    const societyCars = carsBySociety.get(key) ?? [];
    societyCars.push(car);
    carsBySociety.set(key, societyCars);
  }
  const societiesWithPlans = new Set(activePlanSocietyIds.map(String));

  return Promise.all(
    societies.map(async (society) => {
      const service = society.trialWashServiceId
        ? servicesById.get(String(society.trialWashServiceId))
        : undefined;
      const hasActivePlan = societiesWithPlans.has(String(society._id));
      const configured =
        Boolean(service) &&
        Number.isFinite(society.trialTravelFee) &&
        society.trialTravelFee !== null &&
        society.trialTravelFee !== undefined;
      const societyCars = carsBySociety.get(String(society._id)) ?? [];
      const vehicleKeys = societyCars.map((car) =>
        getTrialIdentityKeys(customer.phone, car.registrationNumber).vehicleKey,
      );
      const existingVehicleKeys = new Set(
        (
          await TrialEligibility.find({
            vehicleKey: { $in: vehicleKeys },
          }).select('+vehicleKey')
        ).map((entry) => String(entry.get('vehicleKey'))),
      );
      const carsForTrial = societyCars.map((car, index) => {
        const verified =
          car.status === 'Active' && car.verificationStatus === 'VERIFIED';
        const carUsed = existingVehicleKeys.has(vehicleKeys[index]);
        const available =
          society.status === 'VERIFIED' &&
          configured &&
          !hasActivePlan &&
          !phoneRedemption &&
          !carUsed &&
          verified;
        const unavailableReason = hasActivePlan
          ? 'A membership plan is active for this society.'
          : society.status !== 'VERIFIED'
            ? 'Society verification is required before booking.'
            : !configured
              ? 'The society trial wash and travel fee are not configured yet.'
              : phoneRedemption
                ? 'This registered phone number has already used or reserved a trial.'
                : carUsed
                  ? 'This vehicle has already used or reserved a trial.'
                  : !verified
                    ? 'The car must be active and verified.'
                    : undefined;
        return {
          _id: car._id,
          flatId: car.flatId,
          registrationNumber: car.registrationNumber,
          make: car.make,
          model: car.model,
          eligible: available,
          unavailableReason,
        };
      });
      const baseReason = hasActivePlan
        ? 'A membership plan is active for this society.'
        : society.status !== 'VERIFIED'
          ? 'Society verification is required before booking.'
          : !configured
            ? 'The society trial wash and travel fee are not configured yet.'
            : phoneRedemption
              ? 'This registered phone number has already used or reserved a trial.'
              : carsForTrial.length === 0
                ? 'Add an active, verified car to book a trial.'
                : undefined;
      return {
        societyId: society._id,
        societyName: society.name,
        trialAvailable: carsForTrial.some((car) => car.eligible),
        unavailableReason: baseReason,
        travelFee: configured ? Number(society.trialTravelFee) : null,
        trialWashService: service
          ? {
              _id: service._id,
              name: service.name,
              durationMinutes: service.durationMinutes,
              requiresWater: service.requiresWater,
            }
          : null,
        cars: carsForTrial,
      };
    }),
  );
};

const getTrialBookingStatus = async (customerId: string) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new AppError(401, 'Customer identity is invalid.');
  }
  const customer = await Customer.findById(customerId).select('phone');
  if (!customer) throw new AppError(404, 'Customer account not found.');
  const { normalizedPhone, secret } = getTrialPhoneKey(customer.phone);
  const phoneKey = createTrialIdentityKey(normalizedPhone, secret);
  const trialUsed = await hasConsumedTrial(customerId, phoneKey);
  return { trialUsed: Boolean(trialUsed) };
};

const getTrialBookingAvailability = async (
  customerId: string,
  carId: string,
  dateKey: string,
) => {
  if (!Types.ObjectId.isValid(carId) || !isValidDateKey(dateKey)) {
    throw new AppError(400, 'Choose a valid car and booking date.');
  }
  const minimumDate = minimumTrialBookingDateKey();
  const bookingDate = new Date(`${dateKey}T00:00:00.000Z`);
  if (!isTrialDateEligible(bookingDate)) {
    throw new AppError(
      400,
      `Free trial bookings must be made at least four calendar days ahead. Earliest available date: ${minimumDate}.`,
    );
  }
  const options = await getTrialBookingOptions(customerId);
  const option = options.find((society) =>
    society.cars.some((car) => String(car._id) === carId && car.eligible),
  );
  if (!option?.trialWashService || option.travelFee === null) {
    const unavailableReason =
      options
        .flatMap((society) => society.cars)
        .find((car) => String(car._id) === carId)?.unavailableReason ??
      'This car is not eligible for a free trial.';
    throw new AppError(409, unavailableReason);
  }
  const slots = await getCustomerAvailableSlots({
    societyId: String(option.societyId),
    serviceId: String(option.trialWashService._id),
    from: dateKey,
    to: dateKey,
  });
  return slots;
};

const createTrialBooking = async (
  customerId: string,
  payload: { carId: string; bookingDate: Date; bookingTime: string },
) => {
  if (!Types.ObjectId.isValid(payload.carId)) {
    throw new AppError(400, 'Choose a valid car.');
  }
  const bookingDate = new Date(payload.bookingDate);
  if (Number.isNaN(bookingDate.getTime())) {
    throw new AppError(400, 'Choose a valid booking date.');
  }
  if (!isTrialDateEligible(bookingDate)) {
    throw new AppError(
      400,
      `Free trial bookings must be made at least four calendar days ahead. Earliest available date: ${minimumTrialBookingDateKey()}.`,
    );
  }
  const options = await getTrialBookingOptions(customerId);
  const option = options.find((society) =>
    society.cars.some(
      (car) => String(car._id) === payload.carId && car.eligible,
    ),
  );
  if (!option?.trialWashService || option.travelFee === null) {
    const unavailableReason =
      options
        .flatMap((society) => society.cars)
        .find((car) => String(car._id) === payload.carId)?.unavailableReason ??
      'This car is not eligible for a free trial.';
    throw new AppError(409, unavailableReason);
  }
  const bookingDateKey = bookingDate.toISOString().slice(0, 10);
  const availableSlots = await getTrialBookingAvailability(
    customerId,
    payload.carId,
    bookingDateKey,
  );
  const availableTime = availableSlots.some(
    (slot) => slot.startTime === payload.bookingTime,
  );
  if (!availableTime) {
    throw new AppError(
      409,
      'That trial time is no longer available. Choose another time.',
    );
  }
  const [customer, car, society, service] = await Promise.all([
    Customer.findById(customerId).select('phone'),
    Car.findOne({
      _id: payload.carId,
      societyId: option.societyId,
      createdBy: customerId,
      createdByRole: 'CUSTOMER',
      status: 'Active',
      verificationStatus: 'VERIFIED',
      isDeleted: false,
    }),
    Society.findOne({
      _id: option.societyId,
      createdBy: customerId,
      createdByRole: 'CUSTOMER',
      status: 'VERIFIED',
      isDeleted: { $ne: true },
    }),
    WashService.findOne({
      _id: option.trialWashService._id,
      status: 'Active',
      isDeleted: false,
    }),
  ]);
  if (!customer || !car || !society || !service) {
    throw new AppError(409, 'Trial booking details changed. Refresh and retry.');
  }
  const { phoneKey, vehicleKey } = getTrialIdentityKeys(
    customer.phone,
    car.registrationNumber,
  );
  const [flat, activePlan, duplicateBooking] = await Promise.all([
    Flat.findOne({
      _id: car.flatId,
      societyId: society._id,
      isDeleted: false,
    }),
    Plan.exists({
      societyId: society._id,
      status: 'Active',
      isDeleted: false,
    }),
    Booking.exists({
      customerId,
      carId: car._id,
      bookingDate: {
        $gte: new Date(`${bookingDateKey}T00:00:00.000Z`),
        $lt: new Date(
          new Date(`${bookingDateKey}T00:00:00.000Z`).getTime() + 86_400_000,
        ),
      },
      status: { $ne: 'Cancelled' },
      isDeleted: false,
    }),
  ]);
  if (!flat) throw new AppError(409, 'The car flat is no longer available.');
  if (activePlan) {
    throw new AppError(
      409,
      'A membership plan is now active for this society. Choose a membership instead.',
    );
  }
  if (duplicateBooking) {
    throw new AppError(409, 'This car already has a booking on that date.');
  }
  const bookingSettings = await validateConfiguredBookingWindow(
    society._id,
    bookingDate,
  );
  validateFutureSchedule(bookingDate, payload.bookingTime);
  validateOperationalBooking(
    bookingSettings,
    bookingDate,
    payload.bookingTime,
    service,
  );

  const bookingId = new Types.ObjectId();
  const session = await mongoose.startSession();
  let createdBooking: HydratedDocument<IBooking> | null = null;
  try {
    await session.withTransaction(async () => {
      const [alreadyUsedPhone, alreadyUsedVehicle, planActivated] =
        await Promise.all([
          TrialEligibility.exists({ phoneKey }).session(session),
          TrialEligibility.exists({ vehicleKey }).session(session),
          Plan.exists({
            societyId: society._id,
            status: 'Active',
            isDeleted: false,
          }).session(session),
        ]);
      if (alreadyUsedPhone || alreadyUsedVehicle) {
        throw new AppError(
          409,
          'This registered phone number or vehicle has already used or reserved a free trial.',
        );
      }
      if (planActivated) {
        throw new AppError(
          409,
          'A membership plan is now active for this society. Choose a membership instead.',
        );
      }
      await TrialEligibility.create(
        [
          {
            phoneKey,
            vehicleKey,
            bookingId,
            customerId: new Types.ObjectId(customerId),
            societyId: society._id,
            status: 'Reserved',
          },
        ],
        { session },
      );
      const [booking] = await Booking.create(
        [
          {
            _id: bookingId,
            customerId: new Types.ObjectId(customerId),
            societyId: society._id,
            flatId: flat._id,
            carId: car._id,
            serviceId: service._id,
            bookingDate,
            bookingTime: payload.bookingTime,
            schedulingPreference: 'Fixed',
            preferredTimeStart: payload.bookingTime,
            paymentType: 'Individual',
            bookingKind: 'Trial',
            serviceNameSnapshot: service.name,
            servicePriceSnapshot: 0,
            serviceDurationSnapshot: Number(service.durationMinutes),
            amountPayable: Number(society.trialTravelFee),
            trialTravelFeeSnapshot: Number(society.trialTravelFee),
            paymentMethod: 'Cash',
            paymentStatus: 'Pending',
            cashCollectionStatus: 'NotRecorded',
            status: 'Pending',
            trialReviewStatus: undefined,
            remarks: 'Free introductory wash; travel fee is collected in cash.',
            isDeleted: false,
          },
        ],
        { session },
      );
      createdBooking = booking;
    });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      throw new AppError(
        409,
        'This registered phone number or vehicle has already used or reserved a free trial.',
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
  if (!createdBooking) {
    throw new AppError(500, 'Trial booking could not be created.');
  }
  await NotificationService.notifyBookingCreated(String(bookingId), {
    id: customerId,
    role: 'CUSTOMER',
  });
  return createdBooking;
};

const reviewTrialEligibility = async (
  bookingId: string,
  adminId: string,
  payload: { decision: 'allowRetry' | 'consume'; note: string },
) => {
  if (!Types.ObjectId.isValid(bookingId) || !Types.ObjectId.isValid(adminId)) {
    throw new AppError(400, 'Invalid trial booking or admin ID.');
  }
  const booking = await Booking.findOne({
    _id: bookingId,
    bookingKind: 'Trial',
    isDeleted: false,
  });
  if (!booking) throw new AppError(404, 'Trial booking not found.');
  if (
    booking.status !== 'Cancelled' &&
    !['NoShowReported', 'NoShowConfirmed'].includes(
      String(booking.customerAttendanceStatus),
    )
  ) {
    throw new AppError(
      409,
      'Trial eligibility can only be reviewed after cancellation or a reported no-show.',
    );
  }
  if (booking.trialReviewStatus === 'Consumed') {
    throw new AppError(409, 'This trial has already been consumed.');
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const eligibility = await TrialEligibility.findOne({
        bookingId: booking._id,
        status: 'Reserved',
      }).session(session);
      if (!eligibility) {
        throw new AppError(
          409,
          'The trial reservation is no longer available for review.',
        );
      }
      if (payload.decision === 'allowRetry') {
        await TrialEligibility.deleteOne({
          _id: eligibility._id,
          status: 'Reserved',
        }).session(session);
      } else {
        const consumed = await TrialEligibility.updateOne(
          { _id: eligibility._id, status: 'Reserved' },
          { $set: { status: 'Used', usedAt: new Date() } },
          { session, runValidators: true },
        );
        if (!consumed.modifiedCount) {
          throw new AppError(409, 'Trial reservation changed; reload and retry.');
        }
      }
      const updated = await Booking.updateOne(
        {
          _id: booking._id,
          bookingKind: 'Trial',
          isDeleted: false,
          trialReviewStatus: { $ne: 'Consumed' },
        },
        {
          $set: {
            trialReviewStatus:
              payload.decision === 'allowRetry' ? 'RetryAllowed' : 'Consumed',
            trialReviewedAt: new Date(),
            trialReviewedBy: new Types.ObjectId(adminId),
            trialReviewNote: payload.note.trim(),
          },
        },
        { session, runValidators: true },
      );
      if (!updated.modifiedCount) {
        throw new AppError(409, 'Trial booking changed; reload and retry.');
      }
    });
  } finally {
    await session.endSession();
  }
  return Booking.findById(booking._id)
    .populate('carId')
    .populate('societyId')
    .populate('flatId')
    .populate('workerId', 'name isTrialWorker');
};

type CreateBookingBatchPayload = Omit<CreateBookingPayload, 'bookingDate'> & {
  bookingDate: Date | string;
};

const createBookingsBatch = async (
  bookings: CreateBookingBatchPayload[],
  customerId?: string,
  quota?: { remaining: number; limit: number },
) => {
  const created: Awaited<ReturnType<typeof createBooking>>[] = [];
  const failures: { bookingDate: string; message: string }[] = [];

  for (const payload of bookings) {
    const {
      date: normalizedBookingDate,
      dateKey: bookingDate,
    } = normalizeBatchBookingDate(payload.bookingDate);
    if (quota && created.length >= quota.remaining) {
      failures.push({
        bookingDate,
        message: `The company has reached its monthly booking plan limit (${quota.limit}).`,
      });
      continue;
    }

    try {
      created.push(
        await createBooking({
          ...payload,
          bookingDate: normalizedBookingDate,
          customerId,
        }),
      );
    } catch (error) {
      failures.push({
        bookingDate,
        message:
          error instanceof Error
            ? error.message
            : 'The booking could not be created.',
      });
    }
  }

  return { created, failures };
};

const createComplimentaryBooking = async (data: {
  membershipId: string;
  complimentaryServiceId: string;
  bookingDate: Date | string;
  bookingTime: string;
  remarks?: string;
  adminId: string;
}) => {
  if (!Types.ObjectId.isValid(data.adminId)) {
    throw new AppError(401, 'Authenticated admin ID not found');
  }

  const bookingDate = new Date(data.bookingDate);
  if (Number.isNaN(bookingDate.getTime())) {
    throw new AppError(400, 'Invalid booking date');
  }
  if (![0, 6].includes(bookingDate.getUTCDay())) {
    throw new AppError(
      400,
      'Complimentary services can only be scheduled on Saturday or Sunday.',
    );
  }

  const membership = await Membership.findOne({
    _id: data.membershipId,
    status: 'Active',
    paymentStatus: 'Paid',
    isDeleted: false,
    startDate: { $lte: bookingDate },
    endDate: { $gte: bookingDate },
  });
  if (!membership) {
    throw new AppError(
      404,
      'An active, paid membership covering this date was not found.',
    );
  }
  const plan = await Plan.findOne({
    _id: membership.planId,
    societyId: membership.societyId,
    isDeleted: false,
  }).select('billingCycle');
  if (!plan || plan.billingCycle !== 'Monthly') {
    throw new AppError(
      400,
      'Complimentary services are available only with a monthly membership.',
    );
  }

  const [car, service] = await Promise.all([
    Car.findOne({
      _id: membership.carId,
      societyId: membership.societyId,
      flatId: membership.flatId,
      isDeleted: false,
      status: 'Active',
      verificationStatus: 'VERIFIED',
    }),
    ComplimentaryWashService.findOne({
      _id: data.complimentaryServiceId,
      isDeleted: false,
      status: 'Active',
    }),
  ]);
  if (!car || car.createdByRole !== 'CUSTOMER') {
    throw new AppError(404, 'The membership customer car is no longer active.');
  }
  if (!service) {
    throw new AppError(404, 'Free wash service not found or inactive.');
  }

  validateFutureSchedule(bookingDate, data.bookingTime);
  const bookingSettings = await validateConfiguredBookingWindow(
    membership.societyId,
    bookingDate,
  );
  validateOperationalBooking(
    bookingSettings,
    bookingDate,
    data.bookingTime,
    service,
  );

  const startOfDay = new Date(bookingDate);
  startOfDay.setUTCHours(0, 0, 0, 0);
  const endOfDay = new Date(startOfDay);
  endOfDay.setUTCDate(endOfDay.getUTCDate() + 1);
  const existingBonus = await Booking.exists({
    membershipId: membership._id,
    bookingKind: 'Complimentary',
    status: { $ne: 'Cancelled' },
    isDeleted: false,
  });
  if (existingBonus) {
    throw new AppError(
      409,
      'This membership already has its complimentary service allocated.',
    );
  }

  const existingCarBooking = await Booking.exists({
    carId: car._id,
    bookingDate: { $gte: startOfDay, $lt: endOfDay },
    status: { $ne: 'Cancelled' },
    isDeleted: false,
  });
  if (existingCarBooking) {
    throw new AppError(
      409,
      'This car already has a service booking on the selected date.',
    );
  }

  const booking = await Booking.create({
    customerId: car.createdBy,
    societyId: membership.societyId,
    flatId: membership.flatId,
    carId: car._id,
    complimentaryServiceId: service._id,
    membershipId: membership._id,
    bookingDate,
    bookingTime: data.bookingTime,
    schedulingPreference: 'Fixed',
    paymentType: 'Membership',
    bookingKind: 'Complimentary',
    serviceNameSnapshot: service.name,
    servicePriceSnapshot: 0,
    serviceDurationSnapshot: Number(service.durationMinutes),
    amountPayable: 0,
    paymentStatus: 'Paid',
    status: 'Confirmed',
    workStatus: 'NotStarted',
    currentWorkStartedAt: null,
    workSessions: [],
    totalWorkingSeconds: 0,
    workCompletedAt: null,
    complimentaryAllocatedBy: new Types.ObjectId(data.adminId),
    complimentaryAllocatedAt: new Date(),
    remarks:
      data.remarks?.trim() ||
      'Complimentary service included with monthly membership.',
    isDeleted: false,
  });

  const assignedBooking = (await autoAssignBooking(booking)) ?? booking;
  await NotificationService.notifyBookingCreated(String(assignedBooking._id), {
    id: data.adminId,
    role: 'ADMIN',
  });
  return assignedBooking;
};

const getBookings = async (params: ListParams) => {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 10));

  const filter: FilterQuery<IBooking> = {
    isDeleted: false,
  };

  if (params.customerId) {
    filter.customerId = params.customerId;
  }

  if (
    params.status &&
    ['Pending', 'Confirmed', 'InProgress', 'Completed', 'Cancelled'].includes(
      params.status,
    )
  ) {
    filter.status = params.status as any;
  }

  if (
    params.paymentType &&
    ['Membership', 'Individual'].includes(params.paymentType)
  ) {
    filter.paymentType = params.paymentType as any;
  }
  if (
    params.bookingKind &&
    ['Standard', 'Complimentary', 'Trial'].includes(params.bookingKind)
  ) {
    filter.bookingKind = params.bookingKind as IBooking['bookingKind'];
  }

  if (params.societyId && Types.ObjectId.isValid(params.societyId)) {
    filter.societyId = params.societyId as any;
  }

  if (params.from || params.to || params.toExclusive) {
    const dateFilter: Record<string, Date> = {};

    if (params.from) dateFilter.$gte = new Date(params.from);
    if (params.toExclusive) {
      dateFilter.$lt = new Date(params.toExclusive);
    } else if (params.to) {
      dateFilter.$lte = new Date(params.to);
    }

    (filter as any).bookingDate = dateFilter;
  }

  if (params.searchTerm?.trim()) {
    const term = escapeRegex(params.searchTerm.trim());
    const searchConditions: FilterQuery<IBooking>[] = [
      {
        serviceNameSnapshot: {
          $regex: term,
          $options: 'i',
        },
      },
      {
        bookingTime: {
          $regex: term,
          $options: 'i',
        },
      },
      {
        remarks: {
          $regex: term,
          $options: 'i',
        },
      },
      { status: { $regex: term, $options: 'i' } },
      { paymentStatus: { $regex: term, $options: 'i' } },
      { paymentType: { $regex: term, $options: 'i' } },
    ];

    if (Types.ObjectId.isValid(params.searchTerm.trim())) {
      searchConditions.push({
        _id: new Types.ObjectId(params.searchTerm.trim()),
      });
    }

    const [carIds, societyIds, flatIds, workerIds] = await Promise.all([
      Car.find({
        $or: [
          { registrationNumber: { $regex: term, $options: 'i' } },
          { make: { $regex: term, $options: 'i' } },
          { model: { $regex: term, $options: 'i' } },
        ],
      }).distinct('_id'),
      Society.find({ name: { $regex: term, $options: 'i' } }).distinct('_id'),
      Flat.find({ flatNumber: { $regex: term, $options: 'i' } }).distinct('_id'),
      Worker.find({
        $or: [
          { name: { $regex: term, $options: 'i' } },
          { email: { $regex: term, $options: 'i' } },
          { phone: { $regex: term, $options: 'i' } },
        ],
      }).distinct('_id'),
    ]);

    if (carIds.length) searchConditions.push({ carId: { $in: carIds } });
    if (societyIds.length) searchConditions.push({ societyId: { $in: societyIds } });
    if (flatIds.length) searchConditions.push({ flatId: { $in: flatIds } });
    if (workerIds.length) searchConditions.push({ workerId: { $in: workerIds } });

    filter.$and = [{ $or: searchConditions }];
  }

  if (params.assigned === 'assigned') {
    filter.workerId = { $exists: true, $ne: null };
  } else if (params.assigned === 'unassigned') {
    filter.$or = [
      { workerId: { $exists: false } },
      { workerId: null },
    ];
  }


  const allowedSortFields: Record<string, string> = {
    _id: '_id',
    bookingDate: 'bookingDate',
    bookingTime: 'bookingTime',
    carId: 'carId',
    flatId: 'flatId',
    societyId: 'societyId',
    serviceNameSnapshot: 'serviceNameSnapshot',
    bookingKind: 'bookingKind',
    paymentType: 'paymentType',
    amountPayable: 'amountPayable',
    paymentStatus: 'paymentStatus',
    status: 'status',
    workStatus: 'workStatus',
    workerId: 'workerId',
  };
  const sortField = allowedSortFields[params.sortBy ?? ''] ?? 'bookingDate';
  const sortDirection = params.sortOrder === 'asc' ? 1 : -1;
  const sortOptions: Record<string, 1 | -1> = {
    [sortField]: sortDirection,
  };
  if (sortField !== '_id') sortOptions._id = -1;

  const summaryFilter: FilterQuery<IBooking> = {
    isDeleted: false,
    ...(params.customerId ? { customerId: params.customerId } : {}),
    ...(params.bookingKind &&
    ['Standard', 'Complimentary', 'Trial'].includes(params.bookingKind)
      ? { bookingKind: params.bookingKind as IBooking['bookingKind'] }
      : {}),
  };
  if (params.from || params.to || params.toExclusive) {
    const summaryDateFilter: Record<string, Date> = {};
    if (params.from) summaryDateFilter.$gte = new Date(params.from);
    if (params.toExclusive) {
      summaryDateFilter.$lt = new Date(params.toExclusive);
    } else if (params.to) {
      summaryDateFilter.$lte = new Date(params.to);
    }
    (summaryFilter as any).bookingDate = summaryDateFilter;
  }

  const [data, total, summaryRows, dailyRows] = await Promise.all([
    Booking.find(filter)
      .populate('carId')
      .populate('societyId')
      .populate('flatId')
      .populate('serviceId')
      .populate('complimentaryServiceId')
      .populate('slotId')
      .populate('membershipId')
      .populate('workerId', 'name email phone status imageUrl')
      .sort(sortOptions)
      .skip((page - 1) * limit)
      .limit(limit),

    Booking.countDocuments(filter),
    Booking.aggregate([
      { $match: summaryFilter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          assigned: {
            $sum: {
              $cond: [
                { $and: [{ $ne: ['$workerId', null] }, { $ne: [{ $type: '$workerId' }, 'missing'] }] },
                1,
                0,
              ],
            },
          },
          active: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $in: ['$workStatus', ['Working', 'Paused']] },
                    { $eq: ['$status', 'InProgress'] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          completed: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ['$status', 'Completed'] },
                    { $eq: ['$workStatus', 'Completed'] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    params.from || params.to || params.toExclusive
      ? Booking.aggregate([
          { $match: summaryFilter },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m-%d',
                  date: '$bookingDate',
                  timezone: 'UTC',
                },
              },
              count: { $sum: 1 },
            },
          },
        ])
      : Promise.resolve([]),
  ]);

  return {
    data,
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
      summary: summaryRows[0] ?? { total: 0, assigned: 0, active: 0, completed: 0 },
      dailyCounts: Object.fromEntries(
        dailyRows.map((row: { _id: string; count: number }) => [row._id, row.count]),
      ),
    },
  };
};

const getMyScheduleOffers = async (customerId: string) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new AppError(400, 'Invalid customer ID.');
  }

  return Booking.find({
    customerId: new Types.ObjectId(customerId),
    isDeleted: false,
    scheduleOffer: {$exists: true},
    'scheduleOffer.status': {$in: ['Pending', 'Accepting']},
  })
    .populate('carId')
    .populate('societyId')
    .populate('flatId')
    .populate('serviceId')
    .populate('workerId', 'name email phone status imageUrl')
    .sort({'scheduleOffer.offeredAt': -1, updatedAt: -1});
};

const getBookingById = async (id: string, customerId?: string) => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error('Invalid booking ID');
  }

  const booking = await Booking.findOne({
    _id: id,
    isDeleted: false,
    ...(customerId ? { customerId } : {}),
  })
    .populate('carId')
    .populate('societyId')
    .populate('flatId')
    .populate('serviceId')
    .populate('complimentaryServiceId')
    .populate('slotId')
    .populate('membershipId')
    .populate('workerId', 'name email phone status imageUrl');

  if (!booking) throw new Error('Booking not found');

  return booking;
};

const grantMembershipWashRecovery = async (
  id: string,
  payload: {
    bookingDate: Date | string;
    bookingTime: string;
    reason: string;
    adminId: string;
  },
) => {
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(payload.adminId)) {
    throw new AppError(400, 'Invalid booking or admin ID');
  }

  const nextDate = new Date(payload.bookingDate);
  if (Number.isNaN(nextDate.getTime())) {
    throw new AppError(400, 'Invalid make-up wash date');
  }
  validateFutureSchedule(nextDate, payload.bookingTime);

  const session = await mongoose.startSession();
  let recoveredBooking: HydratedDocument<IBooking> | null = null;
  try {
    recoveredBooking = await session.withTransaction(async () => {
      const booking = await Booking.findOne({
        _id: id,
        isDeleted: false,
        status: { $in: ['Pending', 'Confirmed'] },
        workStatus: 'NotStarted',
        paymentType: 'Membership',
        paymentStatus: 'Paid',
        bookingKind: { $ne: 'Complimentary' },
      }).session(session);

      if (!booking) {
        throw new AppError(
          409,
          'Only an unstarted, paid membership wash can receive a make-up service.',
        );
      }
      if (!booking.membershipId) {
        throw new AppError(
          409,
          'This membership booking has no linked membership.',
        );
      }

      const membership = await Membership.findOne({
        _id: booking.membershipId,
        carId: booking.carId,
        status: { $in: ['Active', 'Expired'] },
        paymentStatus: 'Paid',
        isDeleted: false,
      }).session(session);
      if (!membership) {
        throw new AppError(
          409,
          'The paid membership is no longer eligible for recovery.',
        );
      }

      const currentSchedule = getScheduledDateTime(
        new Date(booking.bookingDate),
        booking.bookingTime,
      );
      const recoverySchedule = getScheduledDateTime(
        nextDate,
        payload.bookingTime,
      );
      if (recoverySchedule.getTime() <= currentSchedule.getTime()) {
        throw new AppError(
          400,
          'A make-up wash must be scheduled after the original booking.',
        );
      }
      const bookingSettings = await validateConfiguredBookingWindow(
        booking.societyId,
        nextDate,
      );
      if (!booking.serviceId) {
        throw new AppError(409, 'The wash service is no longer available.');
      }
      const service = await WashService.findOne({
        _id: booking.serviceId,
        status: 'Active',
        isDeleted: false,
      })
        .select('durationMinutes requiresWater')
        .session(session);
      if (!service) {
        throw new AppError(409, 'The wash service is no longer available.');
      }
      validateOperationalBooking(
        bookingSettings,
        nextDate,
        payload.bookingTime,
        service,
      );

      const originalDateKey = new Date(booking.bookingDate)
        .toISOString()
        .slice(0, 10);
      const recoveryDateKey = nextDate.toISOString().slice(0, 10);
      if (originalDateKey === recoveryDateKey) {
        throw new AppError(
          400,
          'Choose a different date for the make-up wash.',
        );
      }
      if (nextDate < membership.startDate) {
        throw new AppError(
          400,
          'A make-up wash cannot be scheduled before the membership starts.',
        );
      }

      const recoveryDayStart = new Date(nextDate);
      recoveryDayStart.setUTCHours(0, 0, 0, 0);
      const recoveryDayEnd = new Date(recoveryDayStart);
      recoveryDayEnd.setUTCDate(recoveryDayEnd.getUTCDate() + 1);
      const existingWash = await Booking.exists({
        _id: { $ne: booking._id },
        membershipId: membership._id,
        bookingDate: { $gte: recoveryDayStart, $lt: recoveryDayEnd },
        status: { $ne: 'Cancelled' },
        isDeleted: false,
      }).session(session);
      const reservedDate =
        membership.usedBookingDates?.includes(recoveryDateKey) ||
        membership.reservedBookingDates?.includes(recoveryDateKey);
      if (existingWash || reservedDate) {
        throw new AppError(
          409,
          'This membership already has a wash booked for the selected date.',
        );
      }

      const recoveryDayEndOfDay = new Date(recoveryDayEnd.getTime() - 1);
      const membershipExtendedUntil =
        recoveryDayEndOfDay > membership.endDate ? recoveryDayEndOfDay : null;
      const currentReservedDates = [...(membership.reservedBookingDates ?? [])];
      const nextReservedDates = moveReservedBookingDate(
        currentReservedDates,
        originalDateKey,
        recoveryDateKey,
      );
      const membershipUpdate = await Membership.updateOne(
        {
          _id: membership._id,
          status: { $in: ['Active', 'Expired'] },
          paymentStatus: 'Paid',
          isDeleted: false,
          reservedWashes: { $gt: 0 },
          usedBookingDates: { $ne: recoveryDateKey },
          $and: [
            { reservedBookingDates: currentReservedDates },
            { reservedBookingDates: { $ne: recoveryDateKey } },
          ],
        },
        {
          $set: {
            reservedBookingDates: nextReservedDates,
            ...(membership.status === 'Expired' ? { status: 'Active' } : {}),
          },
          ...(membershipExtendedUntil
            ? { $max: { endDate: membershipExtendedUntil } }
            : {}),
        },
        { session },
      );
      if (!membershipUpdate.matchedCount) {
        throw new AppError(
          409,
          'The membership wash reservation could not be moved.',
        );
      }

      const updatedBooking = await Booking.findOneAndUpdate(
        {
          _id: booking._id,
          status: { $in: ['Pending', 'Confirmed'] },
          workStatus: 'NotStarted',
          isDeleted: false,
        },
        {
          $set: {
            bookingDate: nextDate,
            bookingTime: payload.bookingTime,
            workerId: null,
            assignedAt: null,
            assignedBy: null,
            assignmentResponseStatus: null,
            assignmentResponseDeadline: null,
            assignmentRespondedAt: null,
            vehicleQrVerifiedAt: null,
            vehicleQrVerifiedBy: null,
            vehicleQrVerifiedCarId: null,
            reminder24hSentAt: null,
            reminder24hClaimedAt: null,
          },
          $unset: {
            assignmentSource: 1,
            assignmentResponseDeadline: 1,
            declinedWorkerIds: 1,
            workerEtaAt: 1,
            workerEtaUpdatedAt: 1,
            workerEtaUpdatedBy: 1,
            slotId: 1,
          },
          $push: {
            serviceRecoveryHistory: {
              originalBookingDate: booking.bookingDate,
              originalBookingTime: booking.bookingTime,
              recoveryBookingDate: nextDate,
              recoveryBookingTime: payload.bookingTime,
              reason: payload.reason,
              grantedBy: new Types.ObjectId(payload.adminId),
              grantedAt: new Date(),
              membershipExtendedUntil,
            },
          },
        },
        { new: true, runValidators: true, session },
      );
      if (!updatedBooking) {
        throw new AppError(409, 'The booking changed; refresh and try again.');
      }

      if (booking.slotId) {
        await Slot.updateOne(
          { _id: booking.slotId, isBooked: 'booked' },
          { $set: { isBooked: 'available' } },
          { session },
        );
      }
      return updatedBooking;
    });
  } finally {
    await session.endSession();
  }

  if (!recoveredBooking) {
    throw new AppError(500, 'The make-up wash could not be saved.');
  }

  if (recoveredBooking.customerId) {
    void NotificationService.sendCustomerNotification(
      recoveredBooking.customerId,
      'CarWash make-up wash scheduled',
      `Your missed membership wash has been rescheduled to ${getBookingDateKey(nextDate)} at ${payload.bookingTime}.`,
    );
  }

  return recoveredBooking;
};

const updateBooking = async (
  id: string,
  payload: any,
  customerId?: string,
  actorId?: string,
) => {
  const booking = await Booking.findOne({
    _id: id,
    isDeleted: false,
    ...(customerId ? { customerId } : {}),
  });

  if (!booking) throw new Error('Booking not found');
  const acceptingScheduleOffer = payload.acceptedScheduleOffer === true;
  if (
    acceptingScheduleOffer &&
    (booking.scheduleOffer?.status !== 'Accepting' ||
      booking.scheduleOffer.proposedBookingTime !== payload.bookingTime ||
      getBookingDateKey(booking.scheduleOffer.proposedBookingDate) !==
        getBookingDateKey(new Date(payload.bookingDate)))
  ) {
    throw new AppError(409, 'This schedule offer is no longer available.');
  }

  if (['Completed', 'Cancelled'].includes(booking.status)) {
    throw new Error('Completed or cancelled bookings cannot be edited');
  }
  if (
    booking.customerAttendanceStatus === 'NoShowReported' ||
    booking.customerAttendanceStatus === 'NoShowConfirmed'
  ) {
    throw new AppError(
      409,
      'This booking has a customer no-show report and must be reviewed before it can be changed.',
    );
  }

  const nextDate = payload.bookingDate
    ? new Date(payload.bookingDate)
    : new Date(booking.bookingDate);
  let nextTime = payload.bookingTime ?? booking.bookingTime;
  const flexibleDateOnlyReschedule = Boolean(
    customerId &&
      payload.bookingDate &&
      !payload.bookingTime &&
      booking.schedulingPreference !== 'Fixed',
  );
  const scheduleChanged =
    nextDate.getTime() !== new Date(booking.bookingDate).getTime() ||
    nextTime !== booking.bookingTime ||
    (payload.slotId && String(payload.slotId) !== String(booking.slotId ?? ''));

  if (!scheduleChanged) {
    const updated = await Booking.findOneAndUpdate(
      { _id: id, isDeleted: false, ...(customerId ? { customerId } : {}) },
      {
        $set: {
          ...(payload.remarks !== undefined
            ? { remarks: payload.remarks }
            : {}),
        },
      },
      { new: true, runValidators: true },
    );
    if (!updated) throw new Error('Booking not found');
    return updated;
  }

  if (booking.status === 'InProgress' || booking.workStatus !== 'NotStarted') {
    throw new Error('A started booking cannot be rescheduled');
  }
  if (Number.isNaN(nextDate.getTime())) {
    throw new Error('Invalid booking date');
  }
  const isCustomerReschedule = Boolean(customerId && !acceptingScheduleOffer);
  const bookingSettings = await validateConfiguredBookingWindow(
    booking.societyId,
    nextDate,
    !isCustomerReschedule,
  );
  const service =
    booking.bookingKind === 'Complimentary' &&
    booking.complimentaryServiceId
      ? await ComplimentaryWashService.findOne({
          _id: booking.complimentaryServiceId,
          status: 'Active',
          isDeleted: false,
        }).select('durationMinutes requiresWater')
      : booking.serviceId
        ? await WashService.findOne({
            _id: booking.serviceId,
            status: 'Active',
            isDeleted: false,
          }).select('durationMinutes requiresWater')
        : null;
  if (!service) {
    throw new AppError(409, 'The wash service is no longer available.');
  }
  if (
    isCustomerReschedule &&
    booking.schedulingPreference === 'Fixed' &&
    nextTime !== (booking.preferredTimeStart ?? booking.bookingTime)
  ) {
    throw new AppError(
      400,
      'A fixed-time request cannot be moved without an approved schedule offer.',
    );
  }
  if (
    isCustomerReschedule &&
    booking.schedulingPreference === 'Window' &&
    booking.preferredTimeStart &&
    booking.preferredTimeEnd &&
    !filterBookingTimesToWindow(
      [nextTime],
      booking.preferredTimeStart,
      booking.preferredTimeEnd,
      Number(service.durationMinutes),
    ).length
  ) {
    throw new AppError(
      400,
      'Choose a time within your selected availability window.',
    );
  }
  const currentSchedule = getScheduledDateTime(
    new Date(booking.bookingDate),
    booking.bookingTime,
  );
  const reschedulingCutoff = isCustomerReschedule
    ? Math.max(24, bookingSettings.booking.reschedulingCutoffHours)
    : 0;
  const minimumCustomerSchedule = Date.now() + reschedulingCutoff * 3_600_000;
  if (flexibleDateOnlyReschedule) {
    const operatingTimes = getOperatingBookingTimes(
      bookingSettings,
      nextDate,
      service,
    );
    const preferredTimes =
      booking.schedulingPreference === 'Window' &&
      booking.preferredTimeStart &&
      booking.preferredTimeEnd
        ? filterBookingTimesToWindow(
            operatingTimes,
            booking.preferredTimeStart,
            booking.preferredTimeEnd,
            Number(service.durationMinutes),
          )
        : operatingTimes;
    const availableTimes = preferredTimes.filter(
      (time) =>
        getScheduledDateTime(nextDate, time).getTime() >=
        minimumCustomerSchedule,
    );
    if (!availableTimes.length) {
      throw new AppError(
        409,
        'No service hours meet the rescheduling notice requirement for this date.',
      );
    }
    nextTime = availableTimes[0];
  }
  validateFutureSchedule(nextDate, nextTime);
  validateOperationalBooking(
    bookingSettings,
    nextDate,
    nextTime,
    service,
    !isCustomerReschedule,
  );
  const nextSchedule = getScheduledDateTime(nextDate, nextTime);
  if (
    isCustomerReschedule &&
    nextSchedule.getTime() < minimumCustomerSchedule
  ) {
    throw new AppError(
      400,
      `Customers can only reschedule to a time at least ${reschedulingCutoff} hours away.`,
    );
  }
  if (
    reschedulingCutoff > 0 &&
    currentSchedule.getTime() - Date.now() < reschedulingCutoff * 3_600_000
  ) {
    throw new AppError(
      400,
      'This booking is inside the rescheduling cutoff window.',
    );
  }

  const nextDayStart = new Date(nextDate);
  nextDayStart.setUTCHours(0, 0, 0, 0);
  const nextDayEnd = new Date(nextDayStart);
  nextDayEnd.setUTCDate(nextDayEnd.getUTCDate() + 1);
  const sameCarBookings = await Booking.find({
    _id: { $ne: booking._id },
    carId: booking.carId,
    bookingDate: { $gte: nextDayStart, $lt: nextDayEnd },
    status: { $ne: 'Cancelled' },
    isDeleted: false,
  }).select('_id bookingTime bookingKind serviceId complimentaryServiceId');
  const timeToMinutes = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };
  const nextStart = timeToMinutes(nextTime);
  const nextEnd = nextStart + Number(service.durationMinutes);
  let conflictingSchedule = false;
  for (const otherBooking of sameCarBookings) {
    if (
      String(otherBooking._id) === String(booking._id) ||
      !otherBooking.bookingTime
    ) {
      continue;
    }
    const otherStart = timeToMinutes(otherBooking.bookingTime);
    const otherService =
      otherBooking.bookingKind === 'Complimentary' &&
      otherBooking.complimentaryServiceId
        ? await ComplimentaryWashService.findById(
            otherBooking.complimentaryServiceId,
          ).select('durationMinutes')
        : otherBooking.serviceId
          ? await WashService.findById(otherBooking.serviceId).select(
              'durationMinutes',
            )
          : null;
    const otherEnd =
      otherStart + Number(otherService?.durationMinutes ?? service.durationMinutes);
    if (nextStart < otherEnd && otherStart < nextEnd) {
      conflictingSchedule = true;
      break;
    }
  }
  if (conflictingSchedule) {
    throw new AppError(
      409,
      'This car already has a service booking at the proposed time.',
    );
  }

  let membershipDateChange:
    | {
        membershipId: Types.ObjectId;
        previousReservedDates: string[];
        movedReservedDates: string[];
      }
    | undefined;
  if (booking.paymentType === 'Membership' && booking.membershipId) {
    const oldDateKey = new Date(booking.bookingDate).toISOString().slice(0, 10);
    const nextDateKey = nextDate.toISOString().slice(0, 10);
    const membership = await Membership.findOne({
      _id: booking.membershipId,
      carId: booking.carId,
      status: 'Active',
      paymentStatus: 'Paid',
      isDeleted: false,
      startDate: { $lte: nextDate },
      endDate: { $gte: nextDate },
    });
    if (!membership) {
      throw new Error(
        'Rescheduled date is outside the active membership period',
      );
    }
    if (oldDateKey !== nextDateKey) {
      const nextDayStart = new Date(nextDate);
      nextDayStart.setUTCHours(0, 0, 0, 0);
      const nextDayEnd = new Date(nextDayStart);
      nextDayEnd.setUTCDate(nextDayEnd.getUTCDate() + 1);
      const existingWash = await Booking.exists({
        _id: { $ne: booking._id },
        membershipId: booking.membershipId,
        bookingDate: { $gte: nextDayStart, $lt: nextDayEnd },
        status: { $ne: 'Cancelled' },
        isDeleted: false,
      });
      if (
        existingWash ||
        membership.usedBookingDates?.includes(nextDateKey) ||
        membership.reservedBookingDates?.includes(nextDateKey)
      ) {
        throw new Error(
          'This membership already has a wash booked for this date',
        );
      }

      const previousReservedDates = [
        ...(membership.reservedBookingDates ?? []),
      ];
      const movedReservedDates = moveReservedBookingDate(
        previousReservedDates,
        oldDateKey,
        nextDateKey,
      );
      const movedReservation = await Membership.updateOne(
        {
          _id: membership._id,
          status: 'Active',
          paymentStatus: 'Paid',
          reservedWashes: { $gt: 0 },
          usedBookingDates: { $ne: nextDateKey },
          $and: [
            { reservedBookingDates: previousReservedDates },
            { reservedBookingDates: { $ne: nextDateKey } },
          ],
        },
        { $set: { reservedBookingDates: movedReservedDates } },
      );
      if (!movedReservation.modifiedCount) {
        throw new Error('Membership wash reservation could not be moved');
      }
      membershipDateChange = {
        membershipId: membership._id,
        previousReservedDates,
        movedReservedDates,
      };
    }
  }

  const restoreMembershipDate = async () => {
    if (!membershipDateChange) return;
    await Membership.updateOne(
      {
        _id: membershipDateChange.membershipId,
        reservedBookingDates: membershipDateChange.movedReservedDates,
      },
      {
        $set: {
          reservedBookingDates: membershipDateChange.previousReservedDates,
        },
      },
    );
  };

  let nextSlot: HydratedDocument<TSlots> | null = null;
  if (
    payload.slotId &&
    booking.bookingKind === 'Complimentary' &&
    !booking.serviceId
  ) {
    throw new AppError(
      400,
      'Complimentary services cannot use regular wash-service slots.',
    );
  }
  if (payload.slotId) {
    if (!booking.serviceId) {
      throw new AppError(409, 'The wash service is no longer available.');
    }
    const startOfDay = new Date(nextDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(startOfDay);
    endOfDay.setUTCDate(endOfDay.getUTCDate() + 1);
    const slotQuery: FilterQuery<TSlots> = {
      _id: payload.slotId,
      washServiceId: booking.serviceId,
      date: { $gte: startOfDay, $lt: endOfDay },
      startTime: nextTime,
      isBooked: 'available',
      isDeleted: { $ne: true },
    };
    nextSlot = await Slot.findOneAndUpdate(
      slotQuery,
      { $set: { isBooked: 'booked' } },
      { new: true },
    );
    if (!nextSlot) {
      await restoreMembershipDate();
      throw new Error('The requested reschedule time is no longer available');
    }
    const slotDuration =
      (minutesFromClock(nextSlot.endTime) ?? 0) -
      (minutesFromClock(nextSlot.startTime) ?? 0);
    if (
      slotDuration < Number(booking.serviceDurationSnapshot ?? 1) ||
      nextSlot.startTime !== nextTime
    ) {
      await releaseSlot(nextSlot._id);
      await restoreMembershipDate();
      throw new AppError(
        409,
        'The selected slot does not fit this service duration.',
      );
    }
  }

  let replacementWorker: { _id: Types.ObjectId; email?: string } | undefined;
  try {
    if (customerId || booking.workerId) {
      const societyWorkers = await Worker.find({
        societyIds: booking.societyId,
        status: 'ACTIVE',
        verificationStatus: { $ne: 'Pending' },
      })
        .select('_id name email societyIds isExperienced')
        .lean();
      const workerShifts =
        flexibleDateOnlyReschedule && societyWorkers.length
          ? await WorkerShift.find({
              workerId: { $in: societyWorkers.map((worker) => worker._id) },
              societyId: booking.societyId,
              shiftDate: getBookingDateKey(nextDate),
            })
              .select('startTime')
              .lean()
          : [];
      const operatingTimes = flexibleDateOnlyReschedule
        ? getOperatingBookingTimes(
            bookingSettings,
            nextDate,
            service,
            workerShifts.map((shift) => shift.startTime),
          )
        : [nextTime];
      const preferredTimes =
        flexibleDateOnlyReschedule &&
        booking.schedulingPreference === 'Window' &&
        booking.preferredTimeStart &&
        booking.preferredTimeEnd
          ? filterBookingTimesToWindow(
              operatingTimes,
              booking.preferredTimeStart,
              booking.preferredTimeEnd,
              Number(service.durationMinutes),
            )
          : operatingTimes;
      const candidateTimes = preferredTimes.filter(
        (time) =>
          getScheduledDateTime(nextDate, time).getTime() >=
          minimumCustomerSchedule,
      );
      for (const candidateTime of candidateTimes) {
        const candidateBooking = Booking.hydrate({
          ...booking.toObject(),
          bookingDate: nextDate,
          bookingTime: candidateTime,
          vehicleQrVerifiedAt: null,
          vehicleQrVerifiedBy: null,
          vehicleQrVerifiedCarId: null,
          customerAttendanceStatus: 'Pending',
          customerNoShowReportedAt: null,
          customerNoShowReportedByWorker: null,
          customerNoShowReviewedAt: null,
          customerNoShowReviewedBy: null,
          customerNoShowReviewNote: '',
          ...(nextSlot ? { slotId: nextSlot._id } : {}),
        });
        const { workers, loads } = await getBookingWorkerAvailability(
          candidateBooking,
          societyWorkers,
        );
        replacementWorker =
          workers.find(
            (worker) => String(worker._id) === String(booking.workerId),
          ) ??
          selectLeastLoadedWorker(workers, loads) ??
          undefined;
        if (replacementWorker) {
          nextTime = candidateTime;
          break;
        }
      }
    }
  } catch (error) {
    await releaseSlot(nextSlot?._id);
    await restoreMembershipDate();
    throw error;
  }

  let releaseReplacementWorkerLock: (() => Promise<void>) | undefined;
  if (replacementWorker) {
    const releaseWorkerLock = await acquireWorkerAllocationLock(
      replacementWorker._id,
    );
    if (!releaseWorkerLock) {
      await releaseSlot(nextSlot?._id);
      await restoreMembershipDate();
      throw new AppError(
        409,
        'Worker availability is being updated. Retry the reschedule.',
      );
    }
    releaseReplacementWorkerLock = releaseWorkerLock;
    try {
      const candidateBooking = Booking.hydrate({
        ...booking.toObject(),
        bookingDate: nextDate,
        bookingTime: nextTime,
      });
      const { workers } = await getBookingWorkerAvailability(
        candidateBooking,
        [replacementWorker],
      );
      if (!workers.length) {
        await releaseWorkerLock();
        releaseReplacementWorkerLock = undefined;
        replacementWorker = undefined;
      }
    } catch (error) {
      await releaseWorkerLock();
      await releaseSlot(nextSlot?._id);
      await restoreMembershipDate();
      throw error;
    }
  }

  const clearWorkerAssignment = Boolean(booking.workerId && !replacementWorker);
  const rescheduleTimestamp = new Date();
  const scheduleOfferUpdate = acceptingScheduleOffer
    ? {
        'scheduleOffer.status': 'Accepted',
        'scheduleOffer.respondedAt': rescheduleTimestamp,
      }
    : booking.scheduleOffer?.status === 'Pending'
      ? {
          'scheduleOffer.status': 'Expired',
          'scheduleOffer.respondedAt': rescheduleTimestamp,
        }
      : {};
  let updated: IBooking | null;
  try {
    updated = await Booking.findOneAndUpdate(
      {
        _id: id,
        isDeleted: false,
        ...(customerId ? { customerId } : {}),
        ...(acceptingScheduleOffer
          ? { 'scheduleOffer.status': 'Accepting' }
          : {}),
        status: { $nin: ['Completed', 'Cancelled', 'InProgress'] },
        workStatus: 'NotStarted',
        customerAttendanceStatus: {
          $nin: ['NoShowReported', 'NoShowConfirmed'],
        },
      },
      {
        $set: {
          bookingDate: nextDate,
          bookingTime: nextTime,
          ...(acceptingScheduleOffer
            ? {
                schedulingPreference: 'Fixed',
                preferredTimeStart: nextTime,
              }
            : {}),
          ...scheduleOfferUpdate,
          vehicleQrVerifiedAt: null,
          vehicleQrVerifiedBy: null,
          vehicleQrVerifiedCarId: null,
          ...(nextSlot ? { slotId: nextSlot._id } : {}),
          ...(replacementWorker &&
          String(replacementWorker._id) !== String(booking.workerId)
            ? {
                workerId: replacementWorker._id,
                assignedAt: new Date(),
                assignedBy: null,
                assignmentSource: 'Automatic',
              }
            : {}),
          ...(clearWorkerAssignment ? { workerId: null } : {}),
          ...(replacementWorker
            ? {
                assignmentResponseStatus: 'Accepted',
                assignmentResponseDeadline: null,
                assignmentRespondedAt: new Date(),
              }
            : {}),
          reminder24hSentAt: null,
          reminder24hClaimedAt: null,
          ...(payload.remarks !== undefined
            ? { remarks: payload.remarks }
            : {}),
        },
        $unset: {
          ...(!nextSlot ? { slotId: 1 } : {}),
          ...(acceptingScheduleOffer ? { preferredTimeEnd: 1 } : {}),
          ...(clearWorkerAssignment
            ? {
                assignedAt: 1,
                assignedBy: 1,
                assignmentSource: 1,
                assignmentResponseStatus: 1,
                assignmentResponseDeadline: 1,
                assignmentRespondedAt: 1,
                declinedWorkerIds: 1,
              }
            : {}),
          workerEtaAt: 1,
          workerEtaUpdatedAt: 1,
          workerEtaUpdatedBy: 1,
        },
      },
      { new: true, runValidators: true },
    );
    if (!updated) throw new Error('Booking could not be rescheduled');
  } catch (error) {
    await releaseSlot(nextSlot?._id);
    await restoreMembershipDate();
    throw error;
  } finally {
    if (releaseReplacementWorkerLock) {
      await releaseReplacementWorkerLock();
    }
  }
  await releaseSlot(booking.slotId);
  if (booking.customerId) {
    void NotificationService.sendCustomerNotification(
      booking.customerId,
      'CarWash booking rescheduled',
      `Your booking is now scheduled for ${nextDate.toLocaleDateString()} at ${nextTime}.`,
    );
  }
  if (
    replacementWorker &&
    String(replacementWorker._id) !== String(booking.workerId) &&
    replacementWorker.email
  ) {
    void NotificationService.sendNotificationEmail(
      replacementWorker.email,
      'New CarWash job assigned',
      `You have been assigned a ${booking.serviceNameSnapshot} booking on ${nextDate.toLocaleDateString()} at ${nextTime}.`,
    );
  }
  await NotificationService.notifyBookingEvent(id, 'booking.rescheduled', {
    id: customerId || actorId,
    role: customerId ? 'CUSTOMER' : 'ADMIN',
  });
  return updated;
};

const createBookingScheduleOffer = async (
  id: string,
  adminId: string,
  payload: { bookingDate: Date | string; bookingTime: string; reason: string },
) => {
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(adminId)) {
    throw new AppError(400, 'Invalid booking or admin ID.');
  }
  let booking = await Booking.findOne({ _id: id, isDeleted: false });
  if (!booking) throw new AppError(404, 'Booking not found.');
  if (!booking.customerId) {
    throw new AppError(409, 'This booking has no customer to approve a new time.');
  }
  if (
    ['Completed', 'Cancelled', 'InProgress'].includes(booking.status) ||
    booking.workStatus !== 'NotStarted' ||
    booking.customerAttendanceStatus === 'NoShowReported' ||
    booking.customerAttendanceStatus === 'NoShowConfirmed'
  ) {
    throw new AppError(409, 'This booking cannot be rescheduled.');
  }
  const now = new Date();
  if (booking.scheduleOffer?.status === 'Pending') {
    if (booking.scheduleOffer.expiresAt > now) {
      throw new AppError(409, 'A schedule offer is already awaiting a response.');
    }
    const expiredOffer = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        isDeleted: false,
        updatedAt: booking.updatedAt,
        'scheduleOffer.status': 'Pending',
        'scheduleOffer.expiresAt': { $lte: now },
      },
      {
        $set: {
          'scheduleOffer.status': 'Expired',
          'scheduleOffer.respondedAt': now,
        },
      },
      { new: true, runValidators: true },
    );
    if (!expiredOffer) {
      throw new AppError(409, 'The booking changed. Refresh and try again.');
    }
    booking = expiredOffer;
  }
  if (booking.scheduleOffer?.status === 'Accepting') {
    throw new AppError(409, 'A schedule offer is already awaiting a response.');
  }

  const proposedDate = new Date(payload.bookingDate);
  if (Number.isNaN(proposedDate.getTime())) {
    throw new AppError(400, 'Invalid alternative booking date.');
  }
  if (
    getBookingDateKey(proposedDate) === getBookingDateKey(booking.bookingDate) &&
    payload.bookingTime === booking.bookingTime
  ) {
    throw new AppError(400, 'Choose a different date or time.');
  }
  validateFutureSchedule(proposedDate, payload.bookingTime);
  const bookingSettings = await validateConfiguredBookingWindow(
    booking.societyId,
    proposedDate,
    true,
  );
  const service =
    booking.bookingKind === 'Complimentary' && booking.complimentaryServiceId
      ? await ComplimentaryWashService.findOne({
          _id: booking.complimentaryServiceId,
          status: 'Active',
          isDeleted: false,
        }).select('durationMinutes requiresWater')
      : booking.serviceId
        ? await WashService.findOne({
            _id: booking.serviceId,
            status: 'Active',
            isDeleted: false,
          }).select('durationMinutes requiresWater')
        : null;
  if (!service) {
    throw new AppError(409, 'The wash service is no longer available.');
  }
  validateOperationalBooking(
    bookingSettings,
    proposedDate,
    payload.bookingTime,
    service,
    true,
  );
  const proposedDayStart = new Date(proposedDate);
  proposedDayStart.setUTCHours(0, 0, 0, 0);
  const proposedDayEnd = new Date(proposedDayStart);
  proposedDayEnd.setUTCDate(proposedDayEnd.getUTCDate() + 1);
  const [sameCarBookings, activeMembership] = await Promise.all([
    Booking.find({
      _id: { $ne: booking._id },
      carId: booking.carId,
      bookingDate: { $gte: proposedDayStart, $lt: proposedDayEnd },
      status: { $ne: 'Cancelled' },
      isDeleted: false,
    }).select('_id bookingTime bookingKind serviceId complimentaryServiceId'),
    booking.paymentType === 'Membership' && booking.membershipId
      ? Membership.findOne({
          _id: booking.membershipId,
          carId: booking.carId,
          status: 'Active',
          paymentStatus: 'Paid',
          isDeleted: false,
          startDate: { $lte: proposedDate },
          endDate: { $gte: proposedDate },
        }).select('_id')
      : Promise.resolve(true),
  ]);
  const timeToMinutes = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    return hours * 60 + minutes;
  };
  const proposedStart = timeToMinutes(payload.bookingTime);
  const proposedEnd = proposedStart + Number(service.durationMinutes);
  let conflictingBookingFound = false;
  for (const otherBooking of sameCarBookings) {
    if (
      String(otherBooking._id) === String(booking._id) ||
      !otherBooking.bookingTime
    ) {
      continue;
    }
    const otherStart = timeToMinutes(otherBooking.bookingTime);
    const otherService =
      otherBooking.bookingKind === 'Complimentary' &&
      otherBooking.complimentaryServiceId
        ? await ComplimentaryWashService.findById(
            otherBooking.complimentaryServiceId,
          ).select('durationMinutes')
        : otherBooking.serviceId
          ? await WashService.findById(otherBooking.serviceId).select(
              'durationMinutes',
            )
          : null;
    const otherEnd =
      otherStart + Number(otherService?.durationMinutes ?? service.durationMinutes);
    if (proposedStart < otherEnd && otherStart < proposedEnd) {
      conflictingBookingFound = true;
      break;
    }
  }
  if (conflictingBookingFound) {
    throw new AppError(
      409,
      'This car already has a service booking at the proposed time.',
    );
  }
  if (!activeMembership) {
    throw new AppError(
      409,
      'The alternative date is outside the active membership period.',
    );
  }

  const originalSchedule = getScheduledDateTime(
    booking.bookingDate,
    booking.bookingTime,
  );
  const proposedSchedule = getScheduledDateTime(
    proposedDate,
    payload.bookingTime,
  );
  const responseDeadline =
    originalSchedule > now
      ? originalSchedule
      : new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const expiresAt = new Date(
    Math.min(responseDeadline.getTime(), proposedSchedule.getTime()),
  );
  const updated = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      isDeleted: false,
      status: { $nin: ['Completed', 'Cancelled', 'InProgress'] },
      workStatus: 'NotStarted',
      customerAttendanceStatus: {
        $nin: ['NoShowReported', 'NoShowConfirmed'],
      },
      updatedAt: booking.updatedAt,
    },
    {
      $set: {
        scheduleOffer: {
          originalBookingDate: booking.bookingDate,
          originalBookingTime: booking.bookingTime,
          proposedBookingDate: proposedDate,
          proposedBookingTime: payload.bookingTime,
          reason: payload.reason.trim(),
          offeredBy: new Types.ObjectId(adminId),
          offeredAt: now,
          expiresAt,
          status: 'Pending',
          respondedAt: null,
        },
      },
    },
    { new: true, runValidators: true },
  );
  if (!updated) {
    throw new AppError(409, 'The booking changed. Refresh and try again.');
  }

  await Promise.all([
    NotificationService.notifyBookingEvent(
      id,
      'booking.schedule_offer_created',
      { id: adminId, role: 'ADMIN' },
    ),
    NotificationService.sendCustomerNotification(
      booking.customerId,
      'Action needed: alternative CarWash time',
      `The team proposed ${getBookingDateKey(proposedDate)} at ${payload.bookingTime} for your booking. ${payload.reason.trim()} Accept or decline this change; your current schedule remains unchanged until you accept.`,
    ),
  ]);
  return updated;
};

const respondToBookingScheduleOffer = async (
  id: string,
  customerId: string,
  decision: 'accept' | 'decline',
) => {
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(customerId)) {
    throw new AppError(400, 'Invalid booking or customer ID.');
  }
  const booking = await Booking.findOne({
    _id: id,
    customerId: new Types.ObjectId(customerId),
    isDeleted: false,
  });
  if (!booking) throw new AppError(404, 'Booking not found.');
  const offer = booking.scheduleOffer;
  if (!offer || offer.status !== 'Pending') {
    throw new AppError(409, 'There is no pending schedule offer.');
  }
  if (
    ['Completed', 'Cancelled', 'InProgress'].includes(booking.status) ||
    booking.workStatus !== 'NotStarted' ||
    booking.customerAttendanceStatus === 'NoShowReported' ||
    booking.customerAttendanceStatus === 'NoShowConfirmed'
  ) {
    throw new AppError(409, 'This booking can no longer be rescheduled.');
  }
  const now = new Date();
  if (offer.expiresAt <= now) {
    await Booking.updateOne(
      { _id: booking._id, 'scheduleOffer.status': 'Pending' },
      {
        $set: {
          'scheduleOffer.status': 'Expired',
          'scheduleOffer.respondedAt': now,
        },
      },
    );
    throw new AppError(409, 'This schedule offer has expired.');
  }
  if (
    getBookingDateKey(booking.bookingDate) !==
      getBookingDateKey(offer.originalBookingDate) ||
    booking.bookingTime !== offer.originalBookingTime
  ) {
    await Booking.updateOne(
      { _id: booking._id, 'scheduleOffer.status': 'Pending' },
      {
        $set: {
          'scheduleOffer.status': 'Expired',
          'scheduleOffer.respondedAt': now,
        },
      },
    );
    throw new AppError(409, 'The booking changed; this offer is no longer valid.');
  }

  if (decision === 'decline') {
    const declined = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        customerId: new Types.ObjectId(customerId),
        status: { $nin: ['Completed', 'Cancelled', 'InProgress'] },
        workStatus: 'NotStarted',
        customerAttendanceStatus: {
          $nin: ['NoShowReported', 'NoShowConfirmed'],
        },
        'scheduleOffer.status': 'Pending',
        'scheduleOffer.expiresAt': { $gt: now },
        bookingDate: offer.originalBookingDate,
        bookingTime: offer.originalBookingTime,
      },
      {
        $set: {
          'scheduleOffer.status': 'Declined',
          'scheduleOffer.respondedAt': now,
        },
      },
      { new: true },
    );
    if (!declined) {
      throw new AppError(409, 'The booking changed; refresh and try again.');
    }
    await NotificationService.notifyBookingEvent(
      id,
      'booking.schedule_offer_declined',
      { id: customerId, role: 'CUSTOMER' },
    );
    return declined;
  }

  const accepting = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      customerId: new Types.ObjectId(customerId),
      status: { $nin: ['Completed', 'Cancelled', 'InProgress'] },
      workStatus: 'NotStarted',
      customerAttendanceStatus: {
        $nin: ['NoShowReported', 'NoShowConfirmed'],
      },
      'scheduleOffer.status': 'Pending',
      'scheduleOffer.expiresAt': { $gt: now },
      bookingDate: offer.originalBookingDate,
      bookingTime: offer.originalBookingTime,
    },
    { $set: { 'scheduleOffer.status': 'Accepting' } },
    { new: true },
  );
  if (!accepting) {
    throw new AppError(409, 'The booking changed; refresh and try again.');
  }

  try {
    const updated = await updateBooking(
      id,
      {
        bookingDate: offer.proposedBookingDate,
        bookingTime: offer.proposedBookingTime,
        acceptedScheduleOffer: true,
      },
      customerId,
      customerId,
    );
    await NotificationService.notifyBookingEvent(
      id,
      'booking.schedule_offer_accepted',
      { id: customerId, role: 'CUSTOMER' },
    );
    return updated;
  } catch (error) {
    await Booking.updateOne(
      { _id: booking._id, 'scheduleOffer.status': 'Accepting' },
      {
        $set: {
          'scheduleOffer.status': 'Pending',
          'scheduleOffer.respondedAt': null,
        },
      },
    );
    throw error;
  }
};

const submitBookingReview = async (
  id: string,
  customerId: string,
  rating: number,
  review = '',
) => {
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(customerId)) {
    throw new Error('Invalid booking or customer ID');
  }

  const updated = await Booking.findOneAndUpdate(
    {
      _id: id,
      customerId: new Types.ObjectId(customerId),
      status: 'Completed',
      isDeleted: false,
      customerRating: { $exists: false },
    },
    {
      $set: {
        customerRating: rating,
        customerReview: review,
        reviewedAt: new Date(),
      },
    },
    { new: true, runValidators: true },
  );
  if (updated) {
    await NotificationService.notifyBookingEvent(id, 'booking.reviewed', {
      id: customerId,
      role: 'CUSTOMER',
    });
    return updated;
  }

  const booking = await Booking.findOne({
    _id: id,
    customerId: new Types.ObjectId(customerId),
    isDeleted: false,
  }).select('status customerRating');
  if (!booking) throw new Error('Booking not found');
  if (booking.status !== 'Completed') {
    throw new Error('Only completed bookings can be reviewed');
  }
  throw new Error('A review has already been submitted for this booking');
};

const requestCustomerCompletionCode = async (
  id: string,
  customerId: string,
) => {
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(customerId)) {
    throw new AppError(400, 'Invalid booking or customer ID.');
  }
  const now = new Date();
  const cooldownUntil = new Date(now.getTime() - 60_000);
  const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
  const updated = await Booking.findOneAndUpdate(
    {
      _id: id,
      customerId: new Types.ObjectId(customerId),
      status: 'InProgress',
      isDeleted: false,
      $or: [
        { completionOtpIssuedAt: null },
        { completionOtpIssuedAt: { $lte: cooldownUntil } },
      ],
    },
    {
      $set: {
        completionOtpHash: createHash('sha256').update(code).digest('hex'),
        completionOtpExpiresAt: new Date(now.getTime() + 10 * 60_000),
        completionOtpIssuedAt: now,
        completionOtpAttempts: 0,
      },
    },
    { new: true, runValidators: true },
  ).select('_id');
  if (updated) return { code, expiresAt: new Date(now.getTime() + 10 * 60_000) };

  const booking = await Booking.findOne({
    _id: id,
    customerId: new Types.ObjectId(customerId),
    isDeleted: false,
  }).select('status completionOtpIssuedAt');
  if (!booking) throw new AppError(404, 'Booking not found.');
  if (booking.status !== 'InProgress') {
    throw new AppError(409, 'A completion code is available only while service is in progress.');
  }
  throw new AppError(429, 'Wait 60 seconds before requesting another completion code.');
};

const submitCustomerSatisfaction = async (
  id: string,
  customerId: string,
  status: 'Satisfied' | 'NeedsFollowUp',
  note = '',
) => {
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(customerId)) {
    throw new AppError(400, 'Invalid booking or customer ID.');
  }
  const updated = await Booking.findOneAndUpdate(
    {
      _id: id,
      customerId: new Types.ObjectId(customerId),
      status: 'Completed',
      customerSatisfactionStatus: { $in: ['Pending', null] },
      isDeleted: false,
    },
    {
      $set: {
        customerSatisfactionStatus: status,
        customerSatisfactionNote: note.trim(),
        customerSatisfactionAt: new Date(),
      },
    },
    { new: true, runValidators: true },
  );
  if (updated) {
    await NotificationService.notifyBookingEvent(
      id,
      'booking.satisfaction_submitted',
      { id: customerId, role: 'CUSTOMER' },
    );
    return updated;
  }

  const booking = await Booking.findOne({
    _id: id,
    customerId: new Types.ObjectId(customerId),
    isDeleted: false,
  }).select('status customerSatisfactionStatus');
  if (!booking) throw new AppError(404, 'Booking not found.');
  if (booking.status !== 'Completed') {
    throw new AppError(409, 'Satisfaction can be confirmed after service completion.');
  }
  throw new AppError(409, 'Satisfaction has already been submitted for this booking.');
};

const changeBookingStatus = async (
  id: string,
  payload: any,
  adminId?: string,
) => {
  const booking = await Booking.findOne({
    _id: id,
    isDeleted: false,
  });

  if (!booking) throw new Error('Booking not found');

  if (['Completed', 'Cancelled'].includes(booking.status)) {
    throw new Error('Completed or cancelled bookings are final');
  }

  const nextStatus = payload.status;

  if (
    !['Pending', 'Confirmed', 'InProgress', 'Completed', 'Cancelled'].includes(
      nextStatus,
    )
  ) {
    throw new Error('Invalid booking status');
  }

  if (nextStatus !== booking.status) {
    const allowedTransition =
      (booking.status === 'Pending' &&
        ['Confirmed', 'Cancelled'].includes(nextStatus)) ||
      (booking.status === 'Confirmed' && nextStatus === 'Cancelled');

    if (!allowedTransition) {
      throw new Error(
        'Only workers can start or complete bookings; invalid status transition',
      );
    }
  }

  if (nextStatus === 'Cancelled' && booking.workStatus !== 'NotStarted') {
    throw new Error('Started bookings cannot be cancelled by an admin');
  }
  if (nextStatus === 'Cancelled') {
    if (booking.customerAttendanceStatus !== 'NoShowConfirmed') {
      await validateConfiguredCancellationWindow(
        booking.societyId,
        new Date(booking.bookingDate),
        booking.bookingTime,
      );
    }
  }

  const update: Record<string, unknown> = {
    status: nextStatus,
  };
  if (booking.bookingKind === 'Trial' && nextStatus === 'Cancelled') {
    update.trialReviewStatus = 'Pending';
  }
  if (
    booking.scheduleOffer?.status === 'Pending' &&
    ['InProgress', 'Completed', 'Cancelled'].includes(nextStatus)
  ) {
    update['scheduleOffer.status'] = 'Expired';
    update['scheduleOffer.respondedAt'] = new Date();
  }

  if (payload.paymentStatus) {
    update.paymentStatus = payload.paymentStatus;
  }

  if (payload.remarks !== undefined) {
    update.remarks = payload.remarks;
  }

  const updated = await Booking.findOneAndUpdate(
    {
      _id: id,
      isDeleted: false,
      status: booking.status,
      ...(nextStatus === 'Cancelled' ? { workStatus: 'NotStarted' } : {}),
    },
    { $set: update },
    { new: true, runValidators: true },
  );

  if (!updated) {
    throw new Error('Booking status changed; reload and try again');
  }

  if (nextStatus === 'Cancelled') {
    if (booking.paymentType === 'Membership' && booking.membershipId) {
      const reservation = await Membership.updateOne(
        {
          _id: booking.membershipId,
          reservedWashes: { $gt: 0 },
        },
        {
          $inc: { reservedWashes: -1 },
          $pull: {
            reservedBookingDates: new Date(booking.bookingDate)
              .toISOString()
              .slice(0, 10),
          },
        },
      );

      if (!reservation.modifiedCount) {
        await Booking.updateOne(
          { _id: booking._id, status: 'Cancelled', isDeleted: false },
          { $set: { status: booking.status } },
        );
        throw new Error(
          'Membership reservation not found; booking cannot be cancelled',
        );
      }
    } else if (booking.paymentType === 'Membership') {
      await Booking.updateOne(
        { _id: booking._id, status: 'Cancelled', isDeleted: false },
        { $set: { status: booking.status } },
      );
      throw new Error('Membership booking is missing its membership');
    }

    await releaseSlot(booking.slotId);
  }
  if (updated && nextStatus !== booking.status) {
    if (booking.customerId) {
      await NotificationService.sendCustomerNotification(
        booking.customerId,
        `CarWash booking ${nextStatus.toLowerCase()}`,
        `Your booking for ${booking.serviceNameSnapshot} on ${new Date(booking.bookingDate).toLocaleDateString()} is now ${nextStatus}.`,
      );
    }
    await NotificationService.notifyBookingEvent(
      id,
      nextStatus === 'Cancelled'
        ? 'booking.cancelled'
        : 'booking.status_changed',
      { id: adminId, role: 'ADMIN' },
    );
  }
  return updated;
};

const reviewCustomerNoShow = async (
  id: string,
  adminId: string,
  payload: { decision: 'confirm' | 'clear'; note: string },
) => {
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(adminId)) {
    throw new AppError(400, 'Invalid booking or administrator ID');
  }
  const reviewedAt = new Date();
  const attendanceStatus =
    payload.decision === 'confirm' ? 'NoShowConfirmed' : 'Present';
  const booking = await Booking.findOneAndUpdate(
    {
      _id: id,
      isDeleted: false,
      customerAttendanceStatus: 'NoShowReported',
    },
    {
      $set: {
        customerAttendanceStatus: attendanceStatus,
        customerNoShowReviewedAt: reviewedAt,
        customerNoShowReviewedBy: new Types.ObjectId(adminId),
        customerNoShowReviewNote: payload.note.trim(),
      },
    },
    { new: true, runValidators: true },
  );
  if (!booking) {
    throw new AppError(409, 'No pending customer no-show report was found.');
  }
  if (booking.customerId) {
    await NotificationService.sendCustomerNotification(
      booking.customerId,
      payload.decision === 'confirm'
        ? 'Booking marked as customer no-show'
        : 'Customer availability report cleared',
      payload.decision === 'confirm'
        ? `The no-show report for your booking was confirmed. ${payload.note.trim()}`
        : `The no-show report for your booking was cleared. ${payload.note.trim()}`,
    );
  }
  return booking;
};

const deleteBooking = async (id: string, adminId?: string) => {
  const booking = await Booking.findOne({
    _id: id,
    isDeleted: false,
  });

  if (!booking) throw new Error('Booking not found');
  if (booking.bookingKind === 'Trial') {
    throw new AppError(
      409,
      'Trial bookings must remain in the trial review list; cancel and resolve their eligibility instead.',
    );
  }

  if (
    !['Pending', 'Confirmed'].includes(booking.status) ||
    booking.workStatus !== 'NotStarted'
  ) {
    throw new Error('Only bookings that have not started can be deleted');
  }
  await validateConfiguredCancellationWindow(
    booking.societyId,
    new Date(booking.bookingDate),
    booking.bookingTime,
  );

  const deleted = await Booking.findOneAndUpdate(
    {
      _id: id,
      isDeleted: false,
      status: booking.status,
      workStatus: 'NotStarted',
    },
    { $set: { status: 'Cancelled', isDeleted: true } },
    { new: true, runValidators: true },
  );
  if (!deleted) {
    throw new Error('Booking changed; reload and try again');
  }

  if (booking.paymentType === 'Membership') {
    if (!booking.membershipId) {
      await Booking.updateOne(
        { _id: booking._id, status: 'Cancelled', isDeleted: true },
        { $set: { status: booking.status, isDeleted: false } },
      );
      throw new Error('Membership booking is missing its membership');
    }

    const reservation = await Membership.updateOne(
      { _id: booking.membershipId, reservedWashes: { $gt: 0 } },
      {
        $inc: { reservedWashes: -1 },
        $pull: {
          reservedBookingDates: new Date(booking.bookingDate)
            .toISOString()
            .slice(0, 10),
        },
      },
    );
    if (!reservation.modifiedCount) {
      await Booking.updateOne(
        { _id: booking._id, status: 'Cancelled', isDeleted: true },
        { $set: { status: booking.status, isDeleted: false } },
      );
      throw new Error(
        'Membership reservation not found; booking cannot be deleted',
      );
    }
  }

  await releaseSlot(booking.slotId);
  await NotificationService.notifyBookingEvent(
    id,
    'booking.cancelled',
    { id: adminId, role: 'ADMIN' },
  );
  return deleted;
};

const getBookingStats = async () => {
  const to = new Date();
  to.setUTCHours(23, 59, 59, 999);
  const from = new Date(to);
  from.setUTCDate(from.getUTCDate() - 6);
  from.setUTCHours(0, 0, 0, 0);

  const [
    total,
    pending,
    confirmed,
    inProgress,
    completed,
    cancelled,
    revenue,
    dailyBookings,
  ] = await Promise.all([
    Booking.countDocuments({ isDeleted: false }),
    Booking.countDocuments({ isDeleted: false, status: 'Pending' }),
    Booking.countDocuments({ isDeleted: false, status: 'Confirmed' }),
    Booking.countDocuments({ isDeleted: false, status: 'InProgress' }),
    Booking.countDocuments({ isDeleted: false, status: 'Completed' }),
    Booking.countDocuments({ isDeleted: false, status: 'Cancelled' }),
    Booking.aggregate([
      {
        $match: {
          isDeleted: false,
          paymentStatus: 'Paid',
          paymentType: 'Individual',
        },
      },
      {
        $group: {
          _id: null,
          amount: { $sum: '$amountPayable' },
        },
      },
    ]),
    Booking.aggregate([
      {
        $match: {
          isDeleted: false,
          bookingDate: { $gte: from, $lte: to },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$bookingDate',
              timezone: 'UTC',
            },
          },
          bookings: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          date: '$_id',
          bookings: 1,
        },
      },
    ]),
  ]);

  return {
    total,
    pending,
    confirmed,
    inProgress,
    completed,
    cancelled,
    individualPaidRevenue: revenue[0]?.amount ?? 0,
    dailyBookings,
  };
};

const assignWorkerToBooking = async (
  bookingId: string,
  workerId: string,
  adminId: string,
) => {
  if (!Types.ObjectId.isValid(bookingId)) {
    throw new Error('Invalid booking ID');
  }

  if (!Types.ObjectId.isValid(workerId)) {
    throw new Error('Invalid worker ID');
  }

  if (!Types.ObjectId.isValid(adminId)) {
    throw new Error('Invalid admin ID');
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    isDeleted: false,
  });

  if (!booking) {
    throw new Error('Booking not found');
  }

  const pendingTaskPause = await LeaveRequest.exists({
    bookingId: booking._id,
    requestType: 'TaskPause',
    status: 'Pending',
    isDeleted: { $ne: true },
  });
  if (pendingTaskPause) {
    throw new AppError(
      409,
      'This booking has a pending Pause Task Request. Assign its replacement from Pause Task Requests.',
    );
  }

  if (['Completed', 'Cancelled', 'InProgress'].includes(booking.status)) {
    throw new Error(
      'Started, completed, or cancelled bookings cannot be reassigned',
    );
  }

  // Worker documents are stored in the separate Worker collection.
  // The Worker schema has no role field, so validate by ID and status.
  const worker = await Worker.findOne({
    _id: workerId,
    status: 'ACTIVE',
    verificationStatus: { $ne: 'Pending' },
    ...(currentTenantContext()?.societyIds?.length
      ? {
          societyIds: {
            $in: currentTenantContext()!.societyIds!.map(
              id => new Types.ObjectId(id),
            ),
          },
        }
      : {}),
  }).select('_id name email phone status societyIds isExperienced');

  if (!worker) {
    throw new Error(
      'Active worker not found. Verify the worker ID and status.',
    );
  }
  if (booking.bookingKind === 'Complimentary' && !worker.isExperienced) {
    throw new AppError(
      400,
      'Complimentary membership services must be assigned to an experienced worker.',
    );
  }
  const releaseWorkerLock = await acquireWorkerAllocationLock(worker._id);
  if (!releaseWorkerLock) {
    throw new AppError(
      409,
      'This worker is being assigned another booking. Retry the assignment.',
    );
  }
  let updatedBooking: HydratedDocument<IBooking> | null = null;
  try {
    const assignedBookingTime = await getAvailableTimeForWorker(booking, worker);
    if (!assignedBookingTime) {
      throw new AppError(
        409,
        'Worker is not available for this booking. Check their shift, approved leave, and overlapping work.',
      );
    }

    updatedBooking = await Booking.findOneAndUpdate(
      {
        _id: bookingId,
        workerId: booking.workerId ?? null,
        isDeleted: false,
        status: { $nin: ['Completed', 'Cancelled', 'InProgress'] },
        'scheduleOffer.status': { $ne: 'Accepting' },
      },
      {
        $set: {
          workerId: worker._id,
          ...(booking.schedulingPreference === 'Window' ||
          booking.schedulingPreference === 'Any'
            ? { bookingTime: assignedBookingTime }
            : {}),
          assignedAt: new Date(),
          assignedBy: new Types.ObjectId(adminId),
          assignmentSource: 'Manual',
          assignmentResponseStatus: 'Accepted',
          assignmentResponseDeadline: null,
          assignmentRespondedAt: new Date(),
          ...(booking.scheduleOffer?.status === 'Pending'
            ? {
                'scheduleOffer.status': 'Expired',
                'scheduleOffer.respondedAt': new Date(),
              }
            : {}),
        },
        $unset: { declinedWorkerIds: 1 },
      },
      {
        new: true,
        runValidators: true,
      },
    )
      .populate('workerId', 'name email phone status imageUrl')
      .populate('carId')
      .populate('societyId')
      .populate('flatId')
      .populate('serviceId')
      .populate('complimentaryServiceId');
  } finally {
    await releaseWorkerLock();
  }

  if (!updatedBooking) {
    throw new Error('Booking could not be assigned');
  }

  await Promise.all([
    NotificationService.sendCustomerNotification(
      booking.customerId,
      'Worker assigned to your CarWash booking',
      `A worker has been assigned to your booking on ${new Date(booking.bookingDate).toLocaleDateString()} at ${updatedBooking.bookingTime}.`,
    ),
    NotificationService.sendNotificationEmail(
      worker.email,
      'New CarWash job assigned',
      `You have been assigned a ${booking.serviceNameSnapshot} booking on ${new Date(booking.bookingDate).toLocaleDateString()} at ${updatedBooking.bookingTime}. Accept or decline before the booking starts, within 10 minutes.`,
    ),
  ]);
  await NotificationService.notifyBookingAssigned(bookingId, {
    id: adminId,
    role: 'ADMIN',
  });

  return updatedBooking;
};

const assignWorkerToMembershipBookings = async (
  membershipId: string,
  workerId: string,
  requestedStartDate: string,
  requestedEndDate: string,
  adminId: string,
) => {
  if (
    !Types.ObjectId.isValid(membershipId) ||
    !Types.ObjectId.isValid(workerId) ||
    !Types.ObjectId.isValid(adminId) ||
    !isValidDateKey(requestedStartDate) ||
    !isValidDateKey(requestedEndDate) ||
    requestedStartDate > requestedEndDate
  ) {
    throw new AppError(400, 'Invalid membership, worker, administrator, or date range.');
  }

  const [membership, worker] = await Promise.all([
    Membership.findOne({
      _id: membershipId,
      status: 'Active',
      paymentStatus: 'Paid',
      isDeleted: false,
    }).select('_id carId societyId startDate endDate'),
    Worker.findOne({
      _id: workerId,
      status: 'ACTIVE',
      verificationStatus: { $ne: 'Pending' },
    }).select('_id name email phone status societyIds isExperienced'),
  ]);

  if (!membership) throw new Error('Active paid membership not found');
  if (!worker) {
    throw new Error(
      'Active worker not found. Verify the worker ID and status.',
    );
  }
  if (
    !(worker.societyIds ?? []).some(
      (societyId) => String(societyId) === String(membership.societyId),
    )
  ) {
    throw new Error('Worker is not assigned to this membership society');
  }

  const fromToday = new Date();
  fromToday.setUTCHours(0, 0, 0, 0);
  const requestedStart = new Date(`${requestedStartDate}T00:00:00.000Z`);
  const requestedEnd = new Date(`${requestedEndDate}T23:59:59.999Z`);
  const rangeStart = new Date(
    Math.max(
      fromToday.getTime(),
      membership.startDate.getTime(),
      requestedStart.getTime(),
    ),
  );
  const rangeEnd = new Date(
    Math.min(membership.endDate.getTime(), requestedEnd.getTime()),
  );
  if (rangeStart > rangeEnd) {
    throw new AppError(400, 'The selected date range has no upcoming membership bookings.');
  }
  const rangeStartKey = getBookingDateKey(rangeStart);
  const rangeEndKey = getBookingDateKey(rangeEnd);
  const releaseWorkerLock = await acquireWorkerAllocationLock(
    worker._id,
    10 * 60 * 1000,
  );
  if (!releaseWorkerLock) {
    throw new AppError(
      409,
      'This worker is being assigned another booking. Retry the assignment.',
    );
  }

  const session = await mongoose.startSession();
  let eligibleBookings: HydratedDocument<IBooking>[] = [];
  let assignedCount = 0;
  let pauseRequestCount = 0;
  const pauseRequestDates: string[] = [];
  const coverageGaps: string[] = [];
  try {
    await session.withTransaction(async () => {
      eligibleBookings = [];
      assignedCount = 0;
      pauseRequestCount = 0;
      pauseRequestDates.length = 0;
      coverageGaps.length = 0;
      const currentMembership = await Membership.findOne({
        _id: membership._id,
        status: 'Active',
        paymentStatus: 'Paid',
        isDeleted: false,
      })
        .session(session)
        .select('_id carId societyId startDate endDate');
      const currentWorker = await Worker.findOne({
        _id: worker._id,
        status: 'ACTIVE',
        verificationStatus: { $ne: 'Pending' },
        societyIds: membership.societyId,
      })
        .session(session)
        .select('_id name email phone status societyIds isExperienced');
      if (!currentMembership || !currentWorker) {
        throw new AppError(
          409,
          'Membership or worker eligibility changed; refresh and try again.',
        );
      }

      eligibleBookings = await Booking.find({
        membershipId: currentMembership._id,
        carId: currentMembership.carId,
        paymentType: 'Membership',
        bookingKind: { $ne: 'Complimentary' },
        paymentStatus: 'Paid',
        bookingDate: {
          $gte: rangeStart,
          $lte: rangeEnd,
        },
        status: { $in: ['Pending', 'Confirmed'] },
        workStatus: { $in: ['NotStarted', null] },
        isDeleted: false,
      })
        .sort({ bookingDate: 1, bookingTime: 1, createdAt: 1 })
        .session(session);

      const approvedLeaves = await LeaveRequest.find({
        workerId: currentWorker._id,
        requestType: { $ne: 'TaskPause' },
        status: 'Approved',
        isDeleted: { $ne: true },
        startDate: { $lte: rangeEndKey },
        endDate: { $gte: rangeStartKey },
      })
        .session(session)
        .select('startDate endDate')
        .lean();
      const existingPauseRequests = await LeaveRequest.find({
        bookingId: { $in: eligibleBookings.map((booking) => booking._id) },
        requestType: 'TaskPause',
        status: 'Pending',
        isDeleted: { $ne: true },
      })
        .session(session)
        .select('bookingId')
        .lean();
      const pendingPauseBookingIds = new Set(
        existingPauseRequests.map((request) => String(request.bookingId)),
      );

      const assignedBy = new Types.ObjectId(adminId);
      for (const booking of eligibleBookings) {
        const bookingDate = getBookingDateKey(booking.bookingDate);
        const hasPendingPause = pendingPauseBookingIds.has(String(booking._id));
        if (
          isDateWithinRanges(bookingDate, approvedLeaves) ||
          hasPendingPause
        ) {
          const pausedAt = new Date();
          const pausedBooking = await Booking.updateOne(
            {
              _id: booking._id,
              workerId: booking.workerId ?? null,
              status: { $in: ['Pending', 'Confirmed'] },
              workStatus: { $in: ['NotStarted', null] },
              isDeleted: false,
            },
            {
              $set: {
                workerId: null,
                assignedAt: null,
                assignedBy: null,
                assignmentResponseStatus: null,
                assignmentResponseDeadline: null,
                assignmentRespondedAt: null,
                ...(booking.scheduleOffer?.status === 'Pending'
                  ? {
                      'scheduleOffer.status': 'Expired',
                      'scheduleOffer.respondedAt': pausedAt,
                    }
                  : {}),
              },
              $unset: {
                assignmentSource: 1,
                declinedWorkerIds: 1,
                workerEtaAt: 1,
                workerEtaUpdatedAt: 1,
                workerEtaUpdatedBy: 1,
              },
            },
            { session },
          );
          if (pausedBooking.matchedCount) {
            if (!hasPendingPause) {
              await LeaveRequest.create(
                [
                  {
                    workerId: currentWorker._id,
                    startDate: bookingDate,
                    endDate: bookingDate,
                    leaveType: 'Unpaid',
                    halfDay: false,
                    reason: 'Automatically created because the selected worker has approved leave on this booking date.',
                    requestType: 'TaskPause',
                    bookingId: booking._id,
                    status: 'Pending',
                    isDeleted: false,
                  },
                ],
                { session },
              );
              pendingPauseBookingIds.add(String(booking._id));
            }
            pauseRequestCount += 1;
            pauseRequestDates.push(bookingDate);
          } else if (!booking.workerId) {
            coverageGaps.push(bookingDate);
          }
          continue;
        }

        const availableTime = await getAvailableTimeForWorker(
          booking,
          currentWorker,
          session,
        );
        if (!availableTime) {
          if (!booking.workerId) {
            coverageGaps.push(getBookingDateKey(booking.bookingDate));
          }
          continue;
        }

        const assignedAt = new Date();
        const updatedBooking = await Booking.findOneAndUpdate(
          {
            _id: booking._id,
            workerId: booking.workerId ?? null,
            status: { $in: ['Pending', 'Confirmed'] },
            workStatus: { $in: ['NotStarted', null] },
            isDeleted: false,
          },
          {
            $set: {
              workerId: currentWorker._id,
              bookingTime: availableTime,
              assignedAt,
              assignedBy,
              assignmentSource: 'Manual',
              assignmentResponseStatus: 'Accepted',
              assignmentResponseDeadline: null,
              assignmentRespondedAt: assignedAt,
              ...(booking.scheduleOffer?.status === 'Pending'
                ? {
                    'scheduleOffer.status': 'Expired',
                    'scheduleOffer.respondedAt': assignedAt,
                  }
                : {}),
            },
            $unset: { declinedWorkerIds: 1 },
          },
          { new: true, runValidators: true, session },
        );
        if (updatedBooking) assignedCount += 1;
        else if (!booking.workerId) {
          coverageGaps.push(getBookingDateKey(booking.bookingDate));
        }
      }

      const assignedAt = new Date();
      const assignedMembership = await Membership.findOneAndUpdate(
        {
          _id: currentMembership._id,
          status: 'Active',
          paymentStatus: 'Paid',
          isDeleted: false,
        },
        {
          $set: {
            workerId: currentWorker._id,
            assignedAt,
            assignedBy,
            assignmentSource: 'Manual',
            assignmentResponseStatus: 'Accepted',
            assignmentResponseDeadline: null,
            assignmentRespondedAt: assignedAt,
          },
        },
        { new: true, session },
      );
      if (!assignedMembership) {
        throw new AppError(409, 'Membership is no longer active and paid.');
      }
    });
  } finally {
    await session.endSession();
    await releaseWorkerLock();
  }

  const count = assignedCount;
  const startDate = rangeStart.toLocaleDateString();
  const endDate = rangeEnd.toLocaleDateString();

  if (count > 0) {
    const firstBooking = eligibleBookings[0];
    if (firstBooking.customerId) {
      await NotificationService.sendCustomerNotification(
        firstBooking.customerId,
        'Worker assigned to your CarWash membership',
        `A worker has been assigned to ${count} washes for your membership, from ${startDate} to ${endDate}.${pauseRequestCount ? ` ${pauseRequestCount} wash(es) need an alternative worker because the selected worker is on approved leave.` : ''}`,
      );
    }
  }

  await NotificationService.sendNotificationEmail(
    worker.email,
    'CarWash membership schedule assigned',
    `You have been assigned to this membership from ${startDate} to ${endDate}. ${
      count
        ? `${count} already booked wash(es) are assigned to you.`
        : 'No washes are scheduled yet.'
    } New washes booked against this membership will prefer your schedule when you are available.${
      pauseRequestCount
        ? ` ${pauseRequestCount} wash(es) on your approved leave dates were sent to admin as Pause Task Requests.`
        : ''
    }${
      coverageGaps.length
        ? ` ${coverageGaps.length} booking(s) still need coverage because no matching shift or free time was available.`
        : ''
    }`,
  );

  return {
    membershipId: String(membership._id),
    workerId: String(worker._id),
    assignedCount: count,
    pauseRequestCount,
    pauseRequestDates: [...new Set(pauseRequestDates)],
    unassignedCount: coverageGaps.length,
    unassignedDates: [...new Set(coverageGaps)],
    futureBookingsAutoAssigned: true,
  };
};

const assignWorkerToBookingRange = async (
  bookingIds: string[],
  workerId: string,
  startDate: string,
  endDate: string,
  adminId: string,
) => {
  if (
    !Types.ObjectId.isValid(workerId) ||
    !Types.ObjectId.isValid(adminId) ||
    !isValidDateKey(startDate) ||
    !isValidDateKey(endDate) ||
    startDate > endDate ||
    bookingIds.length < 1 ||
    bookingIds.length > 500 ||
    bookingIds.some((id) => !Types.ObjectId.isValid(id)) ||
    new Set(bookingIds).size !== bookingIds.length
  ) {
    throw new AppError(400, 'Invalid worker, administrator, booking IDs, or date range.');
  }

  const worker = await Worker.findOne({
    _id: workerId,
    status: 'ACTIVE',
    verificationStatus: { $ne: 'Pending' },
  }).select('_id societyIds');
  if (!worker) {
    throw new AppError(404, 'Active worker not found. Verify the worker ID and status.');
  }

  const start = new Date(`${startDate}T00:00:00.000Z`);
  const endExclusive = new Date(`${endDate}T00:00:00.000Z`);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);
  const bookings = await Booking.find({
    _id: { $in: bookingIds },
    bookingDate: { $gte: start, $lt: endExclusive },
    status: { $in: ['Pending', 'Confirmed'] },
    workStatus: { $in: ['NotStarted', null] },
    isDeleted: false,
  }).sort({ bookingDate: 1, bookingTime: 1, createdAt: 1 });
  const eligibleIds = new Set(bookings.map((booking) => String(booking._id)));
  const failedBookings: Array<{
    bookingId: string;
    reason: string;
  }> = bookingIds
    .filter((id) => !eligibleIds.has(id))
    .map((bookingId) => ({
      bookingId,
      reason: 'Booking is no longer eligible or is outside the selected date range.',
    }));

  const approvedLeaves = await LeaveRequest.find({
    workerId: worker._id,
    requestType: { $ne: 'TaskPause' },
    status: 'Approved',
    isDeleted: { $ne: true },
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
  })
    .select('startDate endDate')
    .lean();
  let assignedCount = 0;
  let pauseRequestCount = 0;

  for (const booking of bookings) {
    const bookingId = String(booking._id);
    const bookingDate = getBookingDateKey(booking.bookingDate);
    const pendingTaskPause = await LeaveRequest.exists({
      bookingId: booking._id,
      requestType: 'TaskPause',
      status: 'Pending',
      isDeleted: { $ne: true },
    });

    if (
      isDateWithinRanges(bookingDate, approvedLeaves) ||
      pendingTaskPause
    ) {
      if (
        !(worker.societyIds ?? []).some(
          (societyId) => String(societyId) === String(booking.societyId),
        )
      ) {
        failedBookings.push({
          bookingId,
          reason: 'Worker is not assigned to this booking society.',
        });
        continue;
      }

      const releaseWorkerLock = await acquireWorkerAllocationLock(worker._id);
      if (!releaseWorkerLock) {
        failedBookings.push({
          bookingId,
          reason: 'Worker is being assigned another booking. Retry this task.',
        });
        continue;
      }
      let session: ClientSession | undefined;
      try {
        const activeSession = await mongoose.startSession();
        session = activeSession;
        await activeSession.withTransaction(async () => {
          const updatedBooking = await Booking.findOneAndUpdate(
            {
              _id: booking._id,
              workerId: booking.workerId ?? null,
              status: { $in: ['Pending', 'Confirmed'] },
              workStatus: { $in: ['NotStarted', null] },
              isDeleted: false,
            },
            {
              $set: {
                workerId: null,
                assignedAt: null,
                assignedBy: null,
                assignmentResponseStatus: null,
                assignmentResponseDeadline: null,
                assignmentRespondedAt: null,
                ...(booking.scheduleOffer?.status === 'Pending'
                  ? {
                      'scheduleOffer.status': 'Expired',
                      'scheduleOffer.respondedAt': new Date(),
                    }
                  : {}),
              },
              $unset: {
                assignmentSource: 1,
                declinedWorkerIds: 1,
                workerEtaAt: 1,
                workerEtaUpdatedAt: 1,
                workerEtaUpdatedBy: 1,
              },
            },
            { new: true, session: activeSession },
          );
          if (!updatedBooking) {
            throw new AppError(409, 'Booking changed before it could be sent to Pause Task Requests.');
          }

          const currentPauseRequest = await LeaveRequest.findOne({
            bookingId: booking._id,
            requestType: 'TaskPause',
            status: 'Pending',
            isDeleted: { $ne: true },
          })
            .session(activeSession)
            .select('_id');
          if (!currentPauseRequest) {
            await LeaveRequest.create(
              [
                {
                  workerId: worker._id,
                  startDate: bookingDate,
                  endDate: bookingDate,
                  leaveType: 'Unpaid',
                  halfDay: false,
                  reason: isDateWithinRanges(bookingDate, approvedLeaves)
                    ? 'Automatically created because the selected worker has approved leave on this booking date.'
                    : 'Automatically created because this booking already has a pending task pause request.',
                  requestType: 'TaskPause',
                  bookingId: booking._id,
                  status: 'Pending',
                  isDeleted: false,
                },
              ],
              { session: activeSession },
            );
          }
        });
        pauseRequestCount += 1;
      } catch (error) {
        failedBookings.push({
          bookingId,
          reason:
            error instanceof AppError
              ? error.message
              : 'Could not send this booking to Pause Task Requests. Retry this task.',
        });
      } finally {
        if (session) await session.endSession();
        await releaseWorkerLock();
      }
      continue;
    }

    try {
      await assignWorkerToBooking(bookingId, workerId, adminId);
      assignedCount += 1;
    } catch (error) {
      failedBookings.push({
        bookingId,
        reason:
          error instanceof AppError
            ? error.message
            : 'Could not assign this booking. Verify it and retry.',
      });
    }
  }

  return {
    assignedCount,
    pauseRequestCount,
    failedCount: failedBookings.length,
    failedBookings,
  };
};

const unassignWorkerFromMembershipBookings = async (membershipId: string) => {
  if (!Types.ObjectId.isValid(membershipId)) {
    throw new Error('Invalid membership ID');
  }

  const membership = await Membership.findOne({
    _id: membershipId,
    status: 'Active',
    paymentStatus: 'Paid',
    isDeleted: false,
  }).select('_id carId startDate endDate workerId');

  if (!membership) throw new Error('Active paid membership not found');
  if (!membership.workerId) {
    throw new Error('This membership has no assigned worker');
  }

  const fromToday = new Date();
  fromToday.setUTCHours(0, 0, 0, 0);
  const eligibleRange = {
    $gte: new Date(
      Math.max(fromToday.getTime(), membership.startDate.getTime()),
    ),
    $lte: membership.endDate,
  };
  const activeWorkerId = membership.workerId;
  const releaseWorkerLock = await acquireWorkerAllocationLock(activeWorkerId);
  if (!releaseWorkerLock) {
    throw new AppError(
      409,
      'This worker is being assigned another booking. Retry the unassignment.',
    );
  }
  const session = await mongoose.startSession();
  let modifiedCount = 0;
  try {
    await session.withTransaction(async () => {
      const clearedMembership = await Membership.findOneAndUpdate(
        {
          _id: membership._id,
          workerId: activeWorkerId,
          status: 'Active',
          paymentStatus: 'Paid',
          isDeleted: false,
        },
        {
          $set: {
            workerId: null,
            assignedAt: null,
            assignedBy: null,
          },
        },
        { new: true, session },
      );
      if (!clearedMembership) {
        throw new AppError(
          409,
          'Membership assignment changed; reload and try again.',
        );
      }

      const result = await Booking.updateMany(
        {
          membershipId: membership._id,
          carId: membership.carId,
          workerId: activeWorkerId,
          paymentType: 'Membership',
          paymentStatus: 'Paid',
          bookingDate: eligibleRange,
          status: { $in: ['Pending', 'Confirmed'] },
          workStatus: { $in: ['NotStarted', null] },
          isDeleted: false,
        },
        {
          $set: {
            workerId: null,
            assignedAt: null,
            assignedBy: null,
          },
          $unset: {
            assignmentSource: 1,
            assignmentResponseStatus: 1,
            assignmentResponseDeadline: 1,
            assignmentRespondedAt: 1,
            workerEtaAt: 1,
            workerEtaUpdatedAt: 1,
            workerEtaUpdatedBy: 1,
          },
        },
        { session },
      );
      modifiedCount = result.modifiedCount;
    });
  } finally {
    await session.endSession();
    await releaseWorkerLock();
  }

  return {
    membershipId: String(membership._id),
    unassignedCount: modifiedCount,
    futureBookingsAutoUnassigned: true,
  };
};

const unassignWorkerFromBooking = async (bookingId: string) => {
  if (!Types.ObjectId.isValid(bookingId)) {
    throw new Error('Invalid booking ID');
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    isDeleted: false,
  });

  if (!booking) {
    throw new Error('Booking not found');
  }

  if (['Completed', 'Cancelled'].includes(booking.status)) {
    throw new Error('Completed or cancelled bookings cannot be unassigned');
  }

  if (!(booking as any).workerId) {
    throw new Error('This booking has no assigned worker');
  }

  const updatedBooking = await Booking.findOneAndUpdate(
    {
      _id: bookingId,
      isDeleted: false,
    },
    {
      $set: {
        workerId: null,
        assignedAt: null,
        assignedBy: null,
      },
      $unset: {
        assignmentSource: 1,
        assignmentResponseStatus: 1,
        assignmentResponseDeadline: 1,
        assignmentRespondedAt: 1,
        workerEtaAt: 1,
        workerEtaUpdatedAt: 1,
        workerEtaUpdatedBy: 1,
      },
    },
    {
      new: true,
      runValidators: true,
    },
  )
    .populate('workerId', 'name email phone status imageUrl')
    .populate('carId')
    .populate('societyId')
    .populate('flatId')
    .populate('serviceId')
    .populate('complimentaryServiceId');

  return updatedBooking;
};

export const BookingService = {
  createBooking,
  getTrialBookingOptions,
  getTrialBookingStatus,
  getTrialBookingAvailability,
  createTrialBooking,
  reviewTrialEligibility,
  createBookingsBatch,
  getCustomerAvailableSlots,
  ensureMonthlyMembershipSchedule,
  createComplimentaryBooking,
  grantMembershipWashRecovery,
  autoAssignUnassignedBookings,
  getBookings,
  getMyScheduleOffers,
  getBookingById,
  updateBooking,
  createBookingScheduleOffer,
  respondToBookingScheduleOffer,
  submitBookingReview,
  requestCustomerCompletionCode,
  submitCustomerSatisfaction,
  changeBookingStatus,
  reviewCustomerNoShow,
  deleteBooking,
  getBookingStats,
  assignWorkerToBooking,
  getReplacementWorkerRoster,
  getAvailableReplacementWorkers,
  assignTaskPauseReplacement,
  respondToWorkerAssignment,
  reassignExpiredWorkerAssignments,
  reassignNoShowWorkerAssignments,
  reassignWorkerBookings,
  assignWorkerToMembershipBookings,
  assignWorkerToBookingRange,
  unassignWorkerFromMembershipBookings,
  unassignWorkerFromBooking,
};
