
import mongoose, { type FilterQuery, Types } from 'mongoose';
import bcrypt from 'bcrypt';
import { createHash, timingSafeEqual } from 'node:crypto';
import { WORKER_STATUS } from './worker.constant';
import { TWorker } from './worker.interface';
import { Worker } from './worker.model';
import { WorkerCodeCounter } from './workerCodeCounter.model';
import Booking from '../Booking/booking.model';
import { TrialEligibility } from '../Booking/trialEligibility.model';
import { Car } from '../Car/car.model';
import { Customer } from '../Customer/customer.model';
import Flat from '../Flat/flat.model';
import Membership from '../Membership/membership.model';
import WashService from '../WashService/washService.model';
import { User } from '../Auth/auth.model';
import { AttendanceServices } from '../Attendance/attendance.service';
import { getScheduledDateTime } from '../../app/utils/scheduledDateTime';
import AppError from '../../app/errors/AppError';
import {
  PaymentTransaction,
  type IPaymentTransaction,
} from '../payment/paymentTransaction.model';
import { WalletService } from '../payment/wallet.service';
import { NotificationService } from '../Notification/notification.service';
import { Company } from '../Company/company.model';
import { isCarQrWorkflowEnabled } from '../Company/saas.types';
import { Society } from '../Society/society.model';
import { currentTenantContext, runWithTenantContext } from '../../app/tenancy/tenantContext';
import { ImageUploadService } from '../Upload/imageUpload.service';
import { BookingService } from '../Booking/booking.service';
import { isWorkerArrivalOverdue } from '../Booking/bookingAssignment.utils';
import { LeaveRequest } from './leaveRequest.model';
import { assertCashCollectedBeforeCompletion } from './cashCollection.validation';
import { getWorkerCashTransactionFilter } from './workerCashTransactions.utils';

const getIndiaDateKey = (date: Date) => {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value;

  return `${part('year')}-${part('month')}-${part('day')}`;
};

const getReferenceId = (value: unknown) => {
  if (typeof value === 'object' && value !== null && '_id' in value) {
    return String(value._id);
  }
  return String(value ?? '');
};

const validateWorkerSocieties = async (societyIds: string[]) => {
  const societies = await Society.find({
    _id: { $in: societyIds },
    isDeleted: false,
  }).select('_id');
  if (societies.length !== societyIds.length) {
    throw new AppError(
      400,
      'Every worker society must be active and within your assigned societies.',
    );
  }
};

const createWorkerIntoDB = async (payload: TWorker) => {
  const email = payload.email.toLowerCase().trim();
  if (!payload.societyIds?.length) {
    throw new AppError(400, 'Assign the worker to at least one society.');
  }
  await validateWorkerSocieties(payload.societyIds.map(String));

  const existingWorker = await Worker.findOne({ email });
  if (existingWorker) {
    throw new Error('Worker with this email already exists');
  }

  const normalizedName = payload.name.trim().replace(/\s+/g, ' ');
  const prefix =
    normalizedName
      .replace(/[^a-z0-9]/gi, '')
      .slice(0, 3)
      .toUpperCase()
      .padEnd(3, 'X');
  const year = new Date().getFullYear();
  const counterKey = `${prefix}-${year}`;
  const counter = await WorkerCodeCounter.findOneAndUpdate(
    {key: counterKey},
    {$inc: {sequence: 1}},
    {upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true},
  );
  if (!counter || counter.sequence > 9999) {
    throw new AppError(409, 'Worker code sequence limit reached for this prefix and year.');
  }
  const workerCode = `${prefix}${year}${String(counter.sequence).padStart(4, '0')}`;

  return Worker.create({
    ...payload,
    email,
    workerCode,
    status: payload.status || WORKER_STATUS.ACTIVE,
    verificationStatus: 'Pending',
    verifiedAt: null,
    verifiedBy: null,
  });
};

const getAllWorkersFromDB = async (query: Record<string, unknown>) => {
  const filter: Record<string, unknown> = {};
  const status = query.status;
  if (status === WORKER_STATUS.ACTIVE || status === WORKER_STATUS.INACTIVE) {
    filter.status = status;
  }

  const searchTerm =
    typeof query.searchTerm === 'string'
      ? query.searchTerm.trim()
      : typeof query.search === 'string'
        ? query.search.trim()
        : '';
  if (searchTerm && searchTerm.length <= 100) {
    const literalSearchTerm = searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchConditions: Record<string, unknown>[] = [
      ...['workerCode', 'name', 'email', 'phone', 'address', 'status'].map((field) => ({
        [field]: { $regex: literalSearchTerm, $options: 'i' },
      })),
    ];
    const numericSearch = Number(searchTerm);
    if (Number.isFinite(numericSearch)) {
      searchConditions.push({ monthlySalary: numericSearch });
    }
    filter.$or = searchConditions;
  }

  const allowedSortFields: Record<string, string> = {
    workerCode: 'workerCode',
    name: 'name',
    email: 'email',
    phone: 'phone',
    address: 'address',
    monthlySalary: 'monthlySalary',
    status: 'status',
    verificationStatus: 'verificationStatus',
    createdAt: 'createdAt',
    lastActiveAt: 'lastActiveAt',
  };
  const sortBy =
    typeof query.sortBy === 'string' ? query.sortBy : 'createdAt';
  const sortField = allowedSortFields[sortBy] ?? 'createdAt';
  const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
  const sortOptions: Record<string, 1 | -1> = {
    [sortField]: sortDirection,
  };
  if (sortField !== '_id') sortOptions._id = -1;

  const paginationRequested =
    query.page !== undefined || query.limit !== undefined;
  const requestedPage = Number(query.page);
  const requestedLimit = Number(query.limit);
  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;
  const limit =
    Number.isSafeInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, 100)
      : 25;

  const baseQuery = Worker.find(filter)
    .select('-password')
    .sort(sortOptions);
  if (paginationRequested) {
    baseQuery.skip((page - 1) * limit).limit(limit);
  }
  const [total, data] = await Promise.all([
    Worker.countDocuments(filter),
    baseQuery,
  ]);
  const metaLimit = paginationRequested ? limit : Math.max(1, total);
  const totalPages = paginationRequested
    ? Math.ceil(total / limit)
    : total > 0
      ? 1
      : 0;

  return {
    meta: {
      page,
      limit: metaLimit,
      total,
      totalPage: totalPages,
      totalPages,
    },
    data,
  };
};

const getWorkerStatsFromDB = async () => {
  const [total, active, inactive] = await Promise.all([
    Worker.countDocuments(),
    Worker.countDocuments({ status: 'ACTIVE' }),
    Worker.countDocuments({ status: 'INACTIVE' }),
  ]);

  return { total, active, inactive };
};

const getSingleWorkerFromDB = async (id: string) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new Error('Invalid worker ID');
  }

  const worker = await Worker.findById(id).select('-password');

  if (!worker) throw new Error('Worker not found');

  return worker;
};

const updateWorkerInDB = async (
  id: string,
  payload: Partial<TWorker>,
) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new Error('Invalid worker ID');
  }

  if (payload.email) payload.email = payload.email.toLowerCase().trim();

  const worker = await Worker.findById(id).select('+password');

  if (!worker) throw new Error('Worker not found');
  delete payload.workerCode;
  delete payload._id;
  delete payload.createdAt;
  delete payload.updatedAt;
  const deactivating =
    worker.status === WORKER_STATUS.ACTIVE &&
    payload.status === WORKER_STATUS.INACTIVE;
  if (
    deactivating &&
    (await Booking.exists({
      workerId: worker._id,
      status: 'InProgress',
      isDeleted: { $ne: true },
    }))
  ) {
    throw new AppError(
      409,
      "Complete the worker's in-progress job before deactivation.",
    );
  }
  if (payload.societyIds) {
    const previousSocietyIds = (worker.societyIds ?? []).map(String);
    const nextSocietyIds = payload.societyIds.map(String);
    const addedSocietyIds = nextSocietyIds.filter(
      (societyId) => !previousSocietyIds.includes(societyId),
    );
    if (addedSocietyIds.length) {
      await validateWorkerSocieties(addedSocietyIds);
    }

    const removedSocietyIds = previousSocietyIds.filter(
      (societyId) => !nextSocietyIds.includes(societyId),
    );
    if (removedSocietyIds.length) {
      const companyId = currentTenantContext()?.companyId;
      const [activeBooking, activeMembership] = await runWithTenantContext(
        companyId ? { companyId } : {},
        () =>
          Promise.all([
            Booking.exists({
              workerId: worker._id,
              societyId: { $in: removedSocietyIds },
              status: { $nin: ['Completed', 'Cancelled'] },
              isDeleted: { $ne: true },
            }),
            Membership.exists({
              workerId: worker._id,
              societyId: { $in: removedSocietyIds },
              status: 'Active',
              isDeleted: false,
            }),
          ]),
      );
      if (activeBooking || activeMembership) {
        throw new AppError(
          409,
          "Reassign or complete the worker's active bookings and memberships before removing a society.",
        );
      }
    }
  }

  if (payload.email && payload.email !== worker.email) {
    const duplicate = await Worker.findOne({
      email: payload.email,
      _id: { $ne: id },
    });

    if (duplicate) throw new Error('Email already exists');
  }

  Object.assign(worker, payload);
  await worker.save();

  const result = worker.toObject() as Record<string, unknown>;
  delete result.password;
  if (deactivating) {
    result.assignmentRecovery =
      await BookingService.reassignWorkerBookings(String(worker._id));
  }

  return result;
};

const verifyWorkerIdentity = async (id: string, adminId: string) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'Invalid worker ID');
  }
  if (!mongoose.Types.ObjectId.isValid(adminId)) {
    throw new AppError(401, 'Authenticated administrator not found');
  }

  const worker = await Worker.findByIdAndUpdate(
    id,
    {
      $set: {
        verificationStatus: 'Verified',
        verifiedAt: new Date(),
        verifiedBy: new mongoose.Types.ObjectId(adminId),
      },
    },
    { new: true, runValidators: true },
  ).select('-password');
  if (!worker) throw new AppError(404, 'Worker not found');
  await NotificationService.notifyUsers(
    {
      eventKey: `worker:${id}:verified:${worker.verifiedAt?.toISOString()}`,
      type: 'worker.verified',
      title: 'Worker account approved',
      body: 'Your worker account is approved and ready to use.',
      actorId: adminId,
      actorRole: 'ADMIN',
      referenceId: id,
      referenceType: 'worker',
      action: 'open.profile',
      deepLink: 'deverp://profile',
      createdAt: worker.verifiedAt ?? new Date(),
    },
    [{ id, role: 'WORKER' }],
  );
  return worker;
};

const updateMyProfile = async (
  id: string,
  payload: Partial<Pick<TWorker, 'name' | 'email' | 'phone' | 'address' | 'imageUrl'>> & {
    currentPassword?: string;
    newPassword?: string;
    confirmPassword?: string;
  },
) => {
  if (payload.newPassword) {
    if (!payload.currentPassword || payload.newPassword !== payload.confirmPassword) {
      throw new AppError(400, 'Current password and matching new password are required');
    }
    const worker = await Worker.findById(id).select('+password');
    if (!worker) throw new AppError(404, 'Worker not found');
    if (!(await bcrypt.compare(payload.currentPassword, worker.password))) {
      throw new AppError(400, 'Current password is incorrect');
    }
    worker.password = payload.newPassword;
    worker.sessionVersion = Number(worker.sessionVersion ?? 0) + 1;
    await worker.save();
  }
  const { currentPassword, newPassword, confirmPassword, ...profilePayload } = payload;
  void currentPassword; void newPassword; void confirmPassword;
  return updateWorkerInDB(id, profilePayload);
};

const deleteWorkerFromDB = async (id: string) => {
  return updateWorkerInDB(id, { status: WORKER_STATUS.INACTIVE });
};

const workerLoginFromDB = async (email: string, password: string) => {
  const worker = await Worker.isWorkerExistsByEmail(
    email.toLowerCase().trim(),
  );

  if (!worker) {
    throw new Error('Invalid email or password');
  }

  if (worker.status !== WORKER_STATUS.ACTIVE) {
    throw new Error('Worker account is inactive');
  }
  if (worker.verificationStatus === 'Pending') {
    throw new AppError(
      403,
      'Worker identity and uniform must be verified before access is enabled.',
    );
  }
  const company = await Company.findOne({
    _id: worker.companyId,
    status: 'ACTIVE',
  }).select('_id');
  if (!company) throw new Error('Worker company is inactive or unavailable');

  const isPasswordMatched = await Worker.isPasswordMatched(
    password,
    worker.password,
  );

  if (!isPasswordMatched) {
    throw new Error('Invalid email or password');
  }

  // Return Mongoose document; controller calls toObject()
  return worker;
};

const getWorkerDashboard = async (workerId: string) => {
  if (!Types.ObjectId.isValid(workerId)) {
    throw new Error("Invalid worker ID");
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const baseFilter = {
    workerId: new Types.ObjectId(workerId),
    isDeleted: false,
  };

  const [
    assignedBookings,
    pendingJobs,
    completedJobs,
    todayJobs,
    recentBookings,
  ] = await Promise.all([
    Booking.countDocuments({
      ...baseFilter,
      status: { $ne: "Cancelled" },
    }),

    Booking.countDocuments({
      ...baseFilter,
      status: { $in: ["Pending", "Confirmed"] },
    }),

    Booking.countDocuments({
      ...baseFilter,
      status: "Completed",
    }),

    Booking.countDocuments({
      ...baseFilter,
      bookingDate: {
        $gte: today,
        $lt: tomorrow,
      },
      status: { $ne: "Cancelled" },
    }),

    Booking.find(baseFilter)
      .populate("societyId")
      .populate("flatId")
      .populate("carId")
      .populate("serviceId")
      .populate("complimentaryServiceId")
      .populate("membershipId", "includedWashes usedWashes reservedWashes")
      .sort({ bookingDate: -1, bookingTime: 1 })
      .limit(5)
      .lean(),
  ]);

  return {
    assignedBookings,
    pendingJobs,
    completedJobs,
    todayJobs,
    recentBookings,
  };
};



const getAssignedBookingsFromDB = async (
  workerId: string,
  query: Record<string, unknown>,
) => {
  if (!Types.ObjectId.isValid(workerId)) {
    throw new Error('Invalid worker ID');
  }

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 10));
  const skip = (page - 1) * limit;

  const filter: Record<string, any> = {
    workerId: new Types.ObjectId(workerId),
    isDeleted: false,
  };

  const allowedStatuses = [
    'Pending',
    'Confirmed',
    'Completed',
    'Cancelled',
  ];

  if (
    typeof query.status === 'string' &&
    query.status !== 'All' &&
    [...allowedStatuses, 'InProgress'].includes(query.status)
  ) {
    filter.status = query.status;
  }

  const dateFilter: Record<string, Date> = {};
  if (typeof query.from === 'string') {
    const from = new Date(query.from);
    if (Number.isNaN(from.getTime())) {
      throw new Error('Invalid schedule start date');
    }
    dateFilter.$gte = from;
  }
  if (typeof query.toExclusive === 'string') {
    const toExclusive = new Date(query.toExclusive);
    if (Number.isNaN(toExclusive.getTime())) {
      throw new Error('Invalid schedule end date');
    }
    dateFilter.$lt = toExclusive;
  }
  if (Object.keys(dateFilter).length) {
    filter.bookingDate = dateFilter;
  }

  const search =
    typeof query.search === 'string' ? query.search.trim() : '';

  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchConditions: Record<string, unknown>[] = [
      { bookingId: { $regex: escapedSearch, $options: 'i' } },
      { serviceNameSnapshot: { $regex: escapedSearch, $options: 'i' } },
      { bookingTime: { $regex: escapedSearch, $options: 'i' } },
      { status: { $regex: escapedSearch, $options: 'i' } },
      { workStatus: { $regex: escapedSearch, $options: 'i' } },
    ];

    if (Types.ObjectId.isValid(search)) {
      searchConditions.push({ _id: new Types.ObjectId(search) });
    }

    const [carIds, societyIds, flatIds, serviceIds] = await Promise.all([
      Car.find({
        $or: [
          { registrationNumber: { $regex: escapedSearch, $options: 'i' } },
          { make: { $regex: escapedSearch, $options: 'i' } },
          { model: { $regex: escapedSearch, $options: 'i' } },
        ],
      }).distinct('_id'),
      Society.find({ name: { $regex: escapedSearch, $options: 'i' } }).distinct('_id'),
      Flat.find({ flatNumber: { $regex: escapedSearch, $options: 'i' } }).distinct('_id'),
      WashService.find({ name: { $regex: escapedSearch, $options: 'i' } }).distinct('_id'),
    ]);

    if (carIds.length) searchConditions.push({ carId: { $in: carIds } });
    if (societyIds.length) searchConditions.push({ societyId: { $in: societyIds } });
    if (flatIds.length) searchConditions.push({ flatId: { $in: flatIds } });
    if (serviceIds.length) searchConditions.push({ serviceId: { $in: serviceIds } });
    filter.$or = searchConditions;
  }

  const calendarFilter = { ...filter };
  if (typeof query.selectedDate === 'string') {
    const selectedDate = new Date(query.selectedDate);
    if (Number.isNaN(selectedDate.getTime())) {
      throw new Error('Invalid selected schedule date');
    }
    const nextDate = new Date(selectedDate);
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);
    filter.bookingDate = { $gte: selectedDate, $lt: nextDate };
  }

  const allowedSortFields: Record<string, string> = {
    _id: '_id',
    bookingDate: 'bookingDate',
    bookingTime: 'bookingTime',
    carId: 'carId',
    societyId: 'societyId',
    flatId: 'flatId',
    serviceNameSnapshot: 'serviceNameSnapshot',
    bookingKind: 'bookingKind',
    amountPayable: 'amountPayable',
    status: 'status',
    workStatus: 'workStatus',
    totalWorkingSeconds: 'totalWorkingSeconds',
  };
  const sortField =
    allowedSortFields[String(query.sortBy ?? '')] ?? 'bookingDate';
  const sortDirection = query.sortOrder === 'asc' ? 1 : -1;
  const sortOptions: Record<string, 1 | -1> = {
    [sortField]: sortDirection,
  };
  if (sortField !== '_id') sortOptions._id = -1;

  const [data, total, dailyRows, summaryRows] = await Promise.all([
    Booking.find(filter)
      .populate('societyId')
      .populate('flatId')
      .populate('carId')
      .populate('customerId', 'name email phone address imageUrl')
      .populate('serviceId')
      .populate('complimentaryServiceId')
      .populate({
        path: 'membershipId',
        select:
          'planId planNameSnapshot startDate endDate status paymentStatus includedWashes usedWashes reservedWashes',
        populate: {path: 'planId', select: 'name'},
      })
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .lean(),

    Booking.countDocuments(filter),
    Booking.aggregate([
      { $match: calendarFilter },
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
    ]),
    Booking.aggregate([
      { $match: calendarFilter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          pending: {
            $sum: {
              $cond: [{ $in: ['$status', ['Pending', 'Confirmed']] }, 1, 0],
            },
          },
          completed: {
            $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] },
          },
          cancelled: {
            $sum: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  return {
    meta: {
      page,
      limit,
      total,
      totalPage: Math.ceil(total / limit),
      dailyCounts: Object.fromEntries(
        dailyRows.map((row: { _id: string; count: number }) => [
          row._id,
          row.count,
        ]),
      ),
      summary: summaryRows[0] ?? {
        total: 0,
        pending: 0,
        completed: 0,
        cancelled: 0,
      },
    },
    data: data.map(booking => {
      const verifiedAt = booking.vehicleQrVerifiedAt;
      const inspectionCompletedAt = booking.vehicleInspectionCompletedAt;
      const populatedCustomer =
        booking.customerId &&
        typeof booking.customerId === "object"
          ? booking.customerId
          : null;
      const populatedCar =
        booking.carId && typeof booking.carId === "object"
          ? booking.carId
          : null;
      const customerFallback =
        !populatedCustomer && populatedCar
          ? {
              name:
                (populatedCar as any).ownerName ||
                "Customer",
              phone: (populatedCar as any).ownerPhone || "",
              email: (populatedCar as any).ownerEmail || "",
              address: "",
              imageUrl: (populatedCar as any).imageUrl || "",
            }
          : null;
      return {
        ...booking,
        ...(customerFallback ? { customerId: customerFallback } : {}),
        vehicleQrVerifiedForWorker: Boolean(
          verifiedAt &&
            getIndiaDateKey(verifiedAt) === getIndiaDateKey(new Date()) &&
            String(booking.vehicleQrVerifiedBy) === workerId &&
            getReferenceId(booking.vehicleQrVerifiedCarId) ===
              getReferenceId(booking.carId),
        ),
        vehicleInspectionCompletedForWorker: Boolean(
          inspectionCompletedAt &&
            getIndiaDateKey(inspectionCompletedAt) ===
              getIndiaDateKey(new Date()) &&
            String(booking.vehicleInspectionCompletedByWorker) === workerId,
        ),
      };
    }),
  };
};

const getMyCashTransactionsFromDB = async (
  workerId: string,
  filters: {
    page?: number;
    limit?: number;
    status?: 'Pending' | 'Paid' | 'Failed' | 'Refunded';
    from?: string;
    to?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  },
) => {
  if (!Types.ObjectId.isValid(workerId)) {
    throw new AppError(400, 'Invalid worker ID');
  }
  const page = Math.max(1, Math.floor(Number(filters.page) || 1));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(filters.limit) || 20)));
  const workerObjectId = new Types.ObjectId(workerId);
  const query: Record<string, unknown> =
    getWorkerCashTransactionFilter(workerObjectId);
  if (filters.status) query.status = filters.status;
  const createdAt: Record<string, Date> = {};
  if (filters.from) {
    createdAt.$gte = new Date(`${filters.from}T00:00:00.000Z`);
  }
  if (filters.to) {
    const endDate = new Date(`${filters.to}T00:00:00.000Z`);
    endDate.setUTCDate(endDate.getUTCDate() + 1);
    createdAt.$lt = endDate;
  }
  if (Object.keys(createdAt).length) query.createdAt = createdAt;

  const allowedSortFields: Record<string, string> = {
    createdAt: 'createdAt',
    receivedAt: 'receivedAt',
    customerName: 'customerSort.name',
    customerPhone: 'customerSort.phone',
    customerEmail: 'customerSort.email',
    serviceName: 'bookingSort.serviceNameSnapshot',
    bookingDate: 'bookingSort.bookingDate',
    bookingTime: 'bookingSort.bookingTime',
    registrationNumber: 'carSort.registrationNumber',
    carMake: 'carSort.make',
    carModel: 'carSort.model',
    recordedBy: 'recordedBySortName',
    amount: 'amount',
    status: 'status',
    reference: 'reference',
  };
  const sortField =
    allowedSortFields[filters.sortBy ?? 'createdAt'] ?? 'createdAt';
  const sortDirection = filters.sortOrder === 'asc' ? 1 : -1;

  const [sortedIds, total, totals] = await Promise.all([
    PaymentTransaction.aggregate<{ _id: Types.ObjectId }>([
      {$match: query as FilterQuery<IPaymentTransaction>},
      {
        $lookup: {
          from: Customer.collection.name,
          localField: 'customerId',
          foreignField: '_id',
          as: 'customerSort',
        },
      },
      {
        $lookup: {
          from: Booking.collection.name,
          localField: 'bookingId',
          foreignField: '_id',
          as: 'bookingSort',
        },
      },
      {$unwind: {path: '$bookingSort', preserveNullAndEmptyArrays: true}},
      {
        $lookup: {
          from: Car.collection.name,
          localField: 'bookingSort.carId',
          foreignField: '_id',
          as: 'carSort',
        },
      },
      {
        $lookup: {
          from: Worker.collection.name,
          localField: 'recordedByWorker',
          foreignField: '_id',
          as: 'recordedWorkerSort',
        },
      },
      {
        $lookup: {
          from: User.collection.name,
          localField: 'recordedBy',
          foreignField: '_id',
          as: 'recordedUserSort',
        },
      },
      {$unwind: {path: '$customerSort', preserveNullAndEmptyArrays: true}},
      {$unwind: {path: '$carSort', preserveNullAndEmptyArrays: true}},
      {$unwind: {path: '$recordedWorkerSort', preserveNullAndEmptyArrays: true}},
      {$unwind: {path: '$recordedUserSort', preserveNullAndEmptyArrays: true}},
      {
        $addFields: {
          receivedAt: {$ifNull: ['$verifiedAt', '$createdAt']},
          recordedBySortName: {
            $ifNull: ['$recordedWorkerSort.name', '$recordedUserSort.name'],
          },
        },
      },
      {$sort: {[sortField]: sortDirection, _id: -1}},
      {$skip: (page - 1) * limit},
      {$limit: limit},
      {$project: {_id: 1}},
    ]),
    PaymentTransaction.countDocuments(query),
    PaymentTransaction.aggregate([
      {$match: query},
      {
        $group: {
          _id: null,
          transactionCount: {$sum: 1},
          paidCount: {$sum: {$cond: [{$eq: ['$status', 'Paid']}, 1, 0]}},
          paidAmount: {
            $sum: {$cond: [{$eq: ['$status', 'Paid']}, '$amount', 0]},
          },
          refundedAmount: {
            $sum: {$cond: [{$eq: ['$status', 'Refunded']}, '$amount', 0]},
          },
        },
      },
    ]),
  ]);
  const populatedTransactions =
    sortedIds.length
      ? await PaymentTransaction.find({
          _id: { $in: sortedIds.map((item) => item._id) },
        })
      .populate({
        path: 'bookingId',
        select: 'bookingDate bookingTime serviceNameSnapshot status paymentType paymentMethod carId',
        populate: {path: 'carId', select: 'registrationNumber make model'},
      })
      .populate('customerId', 'name email phone')
      .populate('recordedByWorker', 'name')
      .populate('recordedBy', 'name')
      : [];
  const transactionsById = new Map<string, (typeof populatedTransactions)[number]>();
  populatedTransactions.forEach((transaction) => {
    transactionsById.set(String(transaction._id), transaction);
  });
  const data = sortedIds.flatMap((item) => {
    const transaction = transactionsById.get(String(item._id));
    return transaction ? [transaction] : [];
  });
  return {
    data,
    summary: totals[0] ?? {
      transactionCount: 0,
      paidCount: 0,
      paidAmount: 0,
      refundedAmount: 0,
    },
    meta: {page, limit, total, totalPages: Math.ceil(total / limit)},
  };
};

type TWorkAction = "start" | "stop" | "resume" | "done";
type TCleaningProgress = {
  beforePhoto?: string;
  afterPhoto?: string;
  cleaningChecklist?: {
    exteriorWash: boolean;
    interiorCleaning: boolean;
    dashboard: boolean;
    tyreDressing: boolean;
    vacuumCleaning: boolean;
  };
  vehicleInspection?: {
    vehicleCategoryMatches: 'Yes' | 'No';
    heavyDirt: 'Yes' | 'No';
    petHairOrStains: 'Yes' | 'No';
    preExistingDamage: 'Yes' | 'No';
    serviceApplicable: 'Yes' | 'No';
    waterAvailable: 'Yes' | 'No';
    electricityAvailable: 'Yes' | 'No';
    additionalServiceRequested: 'Yes' | 'No';
    notes?: string;
  };
  workerNotes?: string;
};

const updateAssignedBookingProgress = async (
  workerId: string,
  bookingId: string,
  progress: TCleaningProgress,
  publicApiOrigin: string,
) => {
  if (!Types.ObjectId.isValid(workerId) || !Types.ObjectId.isValid(bookingId)) {
    throw new AppError(400, 'Invalid worker or booking ID');
  }

  const attendance = await AttendanceServices.getMyAttendance(workerId);
  if (!attendance || attendance.punchOutAt) {
    throw new AppError(400, 'Punch in before updating assigned work');
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    workerId: new Types.ObjectId(workerId),
    isDeleted: false,
  });
  if (!booking) throw new AppError(404, 'Assigned booking not found');
  if (getIndiaDateKey(booking.bookingDate) !== getIndiaDateKey(new Date())) {
    throw new AppError(400, 'Cleaning details can only be updated on the booking date');
  }
  const isWorkStarted = ['Working', 'Paused'].includes(
    booking.workStatus || 'NotStarted',
  );
  if (
    progress.vehicleInspection &&
    (isWorkStarted || booking.workStatus === 'Completed')
  ) {
    throw new AppError(409, 'Vehicle inspection cannot be changed after work starts');
  }
  if (
    !isWorkStarted &&
    Object.keys(progress).some(
      key => key !== 'beforePhoto' && key !== 'vehicleInspection',
    )
  ) {
    throw new AppError(400, 'Start work before updating cleaning details');
  }

  const [beforePhoto, afterPhoto] = await Promise.all([
    progress.beforePhoto?.startsWith('data:')
      ? ImageUploadService.uploadDataUrl(progress.beforePhoto, publicApiOrigin)
      : undefined,
    progress.afterPhoto?.startsWith('data:')
      ? ImageUploadService.uploadDataUrl(progress.afterPhoto, publicApiOrigin)
      : undefined,
  ]);
  const updates: Record<string, unknown> = {};
  if (progress.beforePhoto !== undefined) {
    updates.beforePhoto = beforePhoto?.url ?? progress.beforePhoto;
  }
  if (progress.afterPhoto !== undefined) {
    updates.afterPhoto = afterPhoto?.url ?? progress.afterPhoto;
  }
  if (progress.cleaningChecklist) updates.cleaningChecklist = progress.cleaningChecklist;
  if (progress.workerNotes !== undefined) updates.workerNotes = progress.workerNotes;
  if (progress.vehicleInspection) {
    updates.vehicleInspection = progress.vehicleInspection;
    updates.vehicleInspectionCompletedAt = new Date();
    updates.vehicleInspectionCompletedByWorker = new Types.ObjectId(workerId);
  }

  const notifyProgress =
    progress.beforePhoto !== undefined ||
    progress.afterPhoto !== undefined ||
    progress.cleaningChecklist !== undefined ||
    progress.workerNotes !== undefined;
  if (!isWorkStarted && Object.keys(updates).length) {
    const updatedBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        workerId: new Types.ObjectId(workerId),
        status: { $in: ['Pending', 'Confirmed'] },
        workStatus: 'NotStarted',
        isDeleted: false,
      },
      { $set: updates },
      { new: true, runValidators: true },
    );
    if (!updatedBooking) {
      throw new AppError(409, 'Booking work state changed; refresh before saving');
    }
    if (notifyProgress) {
      await NotificationService.notifyBookingEvent(
        bookingId,
        'booking.progress',
        { id: workerId, role: 'WORKER' },
      );
    }
    return updatedBooking;
  }

  Object.assign(booking, updates);
  await booking.save();
  if (notifyProgress) {
    await NotificationService.notifyBookingEvent(
      bookingId,
      'booking.progress',
      { id: workerId, role: 'WORKER' },
    );
  }
  return booking;
};

const verifyAssignedVehicleQr = async (
  workerId: string,
  bookingId: string,
  qrToken: string,
) => {
  if (!Types.ObjectId.isValid(workerId) || !Types.ObjectId.isValid(bookingId)) {
    throw new AppError(400, 'Invalid worker or booking ID');
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    workerId: new Types.ObjectId(workerId),
    isDeleted: false,
  });
  if (!booking) throw new AppError(404, 'Assigned booking not found');
  if (
    booking.status === 'Cancelled' ||
    booking.status === 'Completed' ||
    (booking.workStatus || 'NotStarted') !== 'NotStarted'
  ) {
    throw new AppError(400, 'Vehicle QR can only be verified before work starts');
  }

  const now = new Date();
  const scheduledStartTime = getScheduledDateTime(
    booking.bookingDate,
    booking.bookingTime,
  );
  if (getIndiaDateKey(scheduledStartTime) !== getIndiaDateKey(now)) {
    throw new AppError(400, 'Vehicle QR can only be verified on the booking date');
  }

  const car = await Car.findOne({
    qrToken,
    isDeleted: false,
    status: 'Active',
    verificationStatus: 'VERIFIED',
  }).select('_id registrationNumber make model');
  if (!car) {
    throw new AppError(400, 'This QR code is invalid or the car is not active and verified');
  }
  if (String(car._id) !== String(booking.carId)) {
    throw new AppError(400, 'This QR code does not match the vehicle assigned to this booking');
  }

  const updatedBooking = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      workerId: new Types.ObjectId(workerId),
      status: { $nin: ['Cancelled', 'Completed'] },
      workStatus: 'NotStarted',
      vehicleQrVerifiedAt: null,
      customerAttendanceStatus: { $nin: ['NoShowReported', 'NoShowConfirmed'] },
      isDeleted: false,
    },
    {
      $set: {
        vehicleQrVerifiedAt: now,
        vehicleQrVerifiedBy: new Types.ObjectId(workerId),
        vehicleQrVerifiedCarId: new Types.ObjectId(String(booking.carId)),
        customerAttendanceStatus: 'Present',
      },
    },
    { new: true, runValidators: true },
  );
  if (!updatedBooking) {
    throw new AppError(
      409,
      'This booking changed or was reported as a no-show. Refresh before continuing.',
    );
  }

  return {
    bookingId: String(booking._id),
    verifiedAt: now,
    car: {
      registrationNumber: car.registrationNumber,
      make: car.make,
      model: car.model,
    },
  };
};

const updateAssignedBookingWork = async (
  workerId: string,
  bookingId: string,
  action: TWorkAction,
  cashReceived?: boolean,
  completionOtp?: string,
  latitude?: number,
  longitude?: number,
) => {
  if (!Types.ObjectId.isValid(workerId)) {
    throw new Error("Invalid worker ID");
  }

  if (!Types.ObjectId.isValid(bookingId)) {
    throw new Error("Invalid booking ID");
  }

  const attendance = await AttendanceServices.getMyAttendance(workerId);
  if (!attendance || attendance.punchOutAt) {
    throw new Error('Punch in before updating assigned work');
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    workerId: new Types.ObjectId(workerId),
    isDeleted: false,
  }).select('+completionOtpHash +completionOtpExpiresAt +completionOtpAttempts');

  if (!booking) {
    throw new Error("Assigned booking not found");
  }
  const now = new Date();
  const currentStatus = booking.workStatus || "NotStarted";
  if (action !== "stop") {
    const unresolvedPause = await LeaveRequest.exists({
      workerId: new Types.ObjectId(workerId),
      bookingId: booking._id,
      requestType: "TaskPause",
      status: { $in: ["Pending", "Approved"] },
      isDeleted: false,
      ...(booking.assignedAt
        ? { createdAt: { $gt: booking.assignedAt } }
        : {}),
    });
    if (unresolvedPause) {
      throw new AppError(
        409,
        "This task is paused until an administrator reassigns it to you.",
      );
    }
  }
  if (action === 'done') {
    const storedHash = booking.completionOtpHash;
    const expiresAt = booking.completionOtpExpiresAt;
    const actualHash = completionOtp
      ? createHash('sha256').update(completionOtp).digest()
      : null;
    const expectedHash = storedHash ? Buffer.from(storedHash, 'hex') : null;
    const isValidOtp =
      actualHash !== null &&
      expectedHash !== null &&
      expectedHash.length === actualHash.length &&
      timingSafeEqual(expectedHash, actualHash);
    if (
      !isValidOtp ||
      !expiresAt ||
      expiresAt.getTime() <= now.getTime() ||
      (booking.completionOtpAttempts ?? 0) >= 5
    ) {
      if (storedHash && !isValidOtp) {
        await Booking.updateOne(
          {
            _id: booking._id,
            workerId: new Types.ObjectId(workerId),
            completionOtpHash: storedHash,
            completionOtpAttempts: { $lt: 5 },
          },
          { $inc: { completionOtpAttempts: 1 } },
        );
      }
      throw new AppError(400, 'A valid, unexpired customer completion OTP is required.');
    }
  }
  const isUnpaidCashBooking =
    booking.paymentMethod === 'Cash' &&
    booking.paymentStatus !== 'Paid';
  let cashTransaction: InstanceType<typeof PaymentTransaction> | undefined;
  if (cashReceived !== undefined && !isUnpaidCashBooking) {
    throw new AppError(400, 'Cash collection status is not required for this booking');
  }
  const originalWorkState = {
    status: booking.status,
    workStatus: currentStatus,
    currentWorkStartedAt: booking.currentWorkStartedAt,
    workSessions: booking.workSessions.map((session) => ({
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      durationSeconds: session.durationSeconds,
    })),
    totalWorkingSeconds: booking.totalWorkingSeconds,
    workCompletedAt: booking.workCompletedAt,
  };
  const restoreOriginalWorkState = () =>
    Booking.updateOne(
      { _id: booking._id, status: "Completed", workStatus: "Completed" },
      {
        $set: {
          status: originalWorkState.status,
          workStatus: originalWorkState.workStatus,
          currentWorkStartedAt: originalWorkState.currentWorkStartedAt,
          workSessions: originalWorkState.workSessions,
          totalWorkingSeconds: originalWorkState.totalWorkingSeconds,
          workCompletedAt: originalWorkState.workCompletedAt,
        },
      },
    );

  if (booking.status === "Cancelled" || booking.status === "Completed") {
    throw new Error("This booking can no longer be modified");
  }
  if (
    booking.customerAttendanceStatus === 'NoShowReported' ||
    booking.customerAttendanceStatus === 'NoShowConfirmed'
  ) {
    throw new AppError(
      409,
      'This booking has a customer no-show report and must be reviewed by an administrator before work can start.',
    );
  }

  if (currentStatus === "Completed") {
    throw new Error("Work is already completed");
  }

  const scheduledStartTime = getScheduledDateTime(
    booking.bookingDate,
    booking.bookingTime,
  );
  if (getIndiaDateKey(scheduledStartTime) !== getIndiaDateKey(now)) {
    throw new AppError(400, 'Work actions are only allowed on the booking date');
  }

  if (action === "start") {
    if (currentStatus !== "NotStarted") {
      throw new Error("Work has already been started");
    }
    if (
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      throw new AppError(400, "Current location latitude and longitude are required to start work");
    }

    if (!["Pending", "Confirmed"].includes(booking.status)) {
      throw new Error("Only pending or confirmed bookings can be started");
    }

    const companyId = currentTenantContext()?.companyId;
    const company = companyId
      ? await Company.findById(companyId)
          .select("features.workerCarScan features.customerCarQr")
          .lean()
      : null;
    if (isCarQrWorkflowEnabled(company?.features)) {
      const qrVerifiedToday =
        booking.vehicleQrVerifiedAt &&
        getIndiaDateKey(booking.vehicleQrVerifiedAt) === getIndiaDateKey(now);
      if (
        !qrVerifiedToday ||
        String(booking.vehicleQrVerifiedBy) !== workerId ||
        String(booking.vehicleQrVerifiedCarId) !== String(booking.carId)
      ) {
        throw new AppError(
          400,
          "Scan and verify the customer's car QR code before starting work",
        );
      }
    }

    const verifiedCar = await Car.exists({
      _id: booking.carId,
      isDeleted: false,
      status: 'Active',
      verificationStatus: 'VERIFIED',
    });
    if (!verifiedCar) {
      throw new AppError(400, 'The assigned car is no longer active and verified');
    }

    if (!booking.beforePhoto) {
      throw new AppError(400, 'Add a before-cleaning photo before starting work');
    }
    if (
      !booking.vehicleInspection ||
      !booking.vehicleInspectionCompletedAt ||
      getIndiaDateKey(booking.vehicleInspectionCompletedAt) !==
        getIndiaDateKey(now) ||
      String(booking.vehicleInspectionCompletedByWorker) !== workerId
    ) {
      throw new AppError(400, 'Complete the vehicle inspection before starting work');
    }
    if (
      booking.vehicleInspection.vehicleCategoryMatches !== 'Yes' ||
      booking.vehicleInspection.serviceApplicable !== 'Yes'
    ) {
      throw new AppError(
        409,
        'The vehicle category or selected service does not match this booking. Contact an administrator before starting.',
      );
    }

    booking.status = "InProgress";
    booking.workStatus = "Working";
    booking.currentWorkStartedAt = now;

    booking.workSessions.push({
      startedAt: now,
      endedAt: null,
      durationSeconds: 0,
      latitude,
      longitude,
    } as any);
  } else if (action === "resume") {
    if (currentStatus !== "Paused") {
      throw new Error("Only paused work can be resumed");
    }

    booking.workStatus = "Working";
    booking.currentWorkStartedAt = now;

    booking.workSessions.push({
      startedAt: now,
      endedAt: null,
      durationSeconds: 0,
    } as any);
  } else if (action === "stop" || action === "done") {
    if (currentStatus !== "Working" && currentStatus !== "Paused") {
      throw new Error("Start work before performing this action");
    }

    if (
      action === "done" &&
      booking.paymentType === "Individual" &&
      booking.paymentStatus !== "Paid" &&
      booking.paymentMethod !== "Cash"
    ) {
      throw new Error("Individual booking must be paid before work can be completed");
    }
    assertCashCollectedBeforeCompletion(
      action,
      isUnpaidCashBooking,
      cashReceived,
    );
    if (action === 'done') {
      const checklist = booking.cleaningChecklist;
      if (
        !booking.afterPhoto ||
        !checklist ||
        ![
          checklist.exteriorWash,
          checklist.interiorCleaning,
          checklist.dashboard,
          checklist.tyreDressing,
          checklist.vacuumCleaning,
        ].every(Boolean)
      ) {
        throw new AppError(
          400,
          'Add an after-cleaning photo and complete every checklist item before finishing',
        );
      }
    }

    if (action === 'done' && isUnpaidCashBooking && cashReceived) {
      cashTransaction = await PaymentTransaction.create({
        bookingId: booking._id,
        customerId: booking.customerId,
        amount: booking.amountPayable,
        currency: 'inr',
        provider: 'Cash',
        status: 'Pending',
        recordedByWorker: new Types.ObjectId(workerId),
      });
    }

    if (currentStatus === "Working") {
      const startedAt = booking.currentWorkStartedAt;

      if (!startedAt) {
        throw new Error("Active work session start time is missing");
      }

      const durationSeconds = Math.max(
        0,
        Math.floor((now.getTime() - startedAt.getTime()) / 1000),
      );

      const sessions = booking.workSessions;
      const activeSession = sessions[sessions.length - 1];

      if (!activeSession || activeSession.endedAt) {
        throw new Error("Active work session not found");
      }

      activeSession.endedAt = now;
      activeSession.durationSeconds = durationSeconds;

      booking.totalWorkingSeconds =
        (booking.totalWorkingSeconds || 0) + durationSeconds;

      booking.currentWorkStartedAt = null;
    }

    if (action === "stop") {
      booking.workStatus = "Paused";
    } else {
      booking.workStatus = "Completed";
      booking.status = "Completed";
      booking.workCompletedAt = now;
    }
  } else {
    throw new Error("Invalid work action");
  }

  if (action === "done") {
    const cashCollectionUpdate =
      isUnpaidCashBooking && typeof cashReceived === 'boolean'
        ? {
            cashCollectionStatus: cashReceived
              ? 'Received'
              : 'NotReceived',
            cashCollectionUpdatedAt: now,
            cashCollectionUpdatedByWorker: new Types.ObjectId(workerId),
            cashCollectionReportedStatus: cashReceived
              ? 'Received'
              : 'NotReceived',
            cashCollectionReportedAt: now,
            cashCollectionReportedByWorker: new Types.ObjectId(workerId),
            ...(cashReceived && cashTransaction
              ? {
                  paymentStatus: 'Paid',
                  paymentReference: String(cashTransaction._id),
                }
              : {}),
          }
        : {};
    const completedBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        workerId: new Types.ObjectId(workerId),
        isDeleted: false,
        status: "InProgress",
        workStatus: currentStatus,
        paymentStatus: booking.paymentStatus,
        paymentMethod: booking.paymentMethod,
        completionOtpHash: booking.completionOtpHash,
        completionOtpExpiresAt: { $gt: now },
        completionOtpAttempts: { $lt: 5 },
      },
      {
        $set: {
          status: "Completed",
          workStatus: "Completed",
          currentWorkStartedAt: null,
          workSessions: booking.workSessions.map((session) => ({
            startedAt: session.startedAt,
            endedAt: session.endedAt,
            durationSeconds: session.durationSeconds,
          })),
          totalWorkingSeconds: booking.totalWorkingSeconds,
          workCompletedAt: now,
          customerSatisfactionStatus: 'Pending',
          ...cashCollectionUpdate,
        },
        $unset: {
          completionOtpHash: 1,
          completionOtpExpiresAt: 1,
          completionOtpIssuedAt: 1,
          completionOtpAttempts: 1,
        },
      },
      { new: true, runValidators: true },
    );

    if (!completedBooking) {
      if (cashTransaction) {
        cashTransaction.status = 'Failed';
        await cashTransaction.save();
      }
      throw new Error('Booking work state changed; reload and try again');
    }

    if (completedBooking.bookingKind === 'Trial') {
      const eligibilityUpdate = await TrialEligibility.updateOne(
        { bookingId: completedBooking._id, status: 'Reserved' },
        { $set: { status: 'Used', usedAt: now } },
        { runValidators: true },
      );
      if (eligibilityUpdate.modifiedCount !== 1) {
        await restoreOriginalWorkState();
        if (cashTransaction) {
          cashTransaction.status = 'Failed';
          await cashTransaction.save();
        }
        throw new AppError(
          500,
          'Trial eligibility could not be consumed; the booking was not completed.',
        );
      }
    }

    if (cashTransaction) {
      cashTransaction.status = 'Paid';
      cashTransaction.verifiedAt = now;
      await cashTransaction.save();
      await WalletService.applyPaymentRewards(cashTransaction._id);
      if (booking.customerId) {
        await NotificationService.sendCustomerNotification(
          booking.customerId,
          'CarWash cash payment received',
          `Your INR ${cashTransaction.amount} cash payment for your booking has been recorded.`,
        );
      }
    }

    if (booking.paymentType === "Membership") {
      if (!booking.membershipId) {
        await restoreOriginalWorkState();
        throw new Error("Membership booking is missing its membership");
      }

      let membershipUpdate;
      try {
        membershipUpdate = await Membership.updateOne(
          {
            _id: booking.membershipId,
            status: { $in: ["Active", "Expired"] },
            paymentStatus: "Paid",
            reservedWashes: { $gt: 0 },
            $expr: {
              $lt: [
                { $ifNull: ["$usedWashes", 0] },
                { $ifNull: ["$includedWashes", 0] },
              ],
            },
          },
          {
            $inc: { reservedWashes: -1, usedWashes: 1 },
            $pull: {
              reservedBookingDates: booking.bookingDate
                .toISOString()
                .slice(0, 10),
            },
            $addToSet: {
              usedBookingDates: booking.bookingDate
                .toISOString()
                .slice(0, 10),
            },
          },
        );
      } catch (error) {
        await restoreOriginalWorkState();
        throw error;
      }

      if (!membershipUpdate.modifiedCount) {
        await restoreOriginalWorkState();
        throw new Error(
          "Paid membership reservation not found; work cannot be completed",
        );
      }
    }
  } else {
    const updatedBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        workerId: new Types.ObjectId(workerId),
        isDeleted: false,
        status: originalWorkState.status,
        workStatus: originalWorkState.workStatus,
        ...(action === 'start'
          ? {
              vehicleInspectionCompletedAt: booking.vehicleInspectionCompletedAt,
              vehicleInspectionCompletedByWorker: new Types.ObjectId(workerId),
              'vehicleInspection.vehicleCategoryMatches': 'Yes',
              'vehicleInspection.serviceApplicable': 'Yes',
            }
          : {}),
      },
      {
        $set: {
          status: booking.status,
          workStatus: booking.workStatus,
          currentWorkStartedAt: booking.currentWorkStartedAt,
          workSessions: booking.workSessions.map((session) => ({
            startedAt: session.startedAt,
            endedAt: session.endedAt,
            durationSeconds: session.durationSeconds,
          })),
          totalWorkingSeconds: booking.totalWorkingSeconds,
          workCompletedAt: booking.workCompletedAt,
        },
      },
      { new: true, runValidators: true },
    );
    if (!updatedBooking) {
      throw new Error('Booking work state changed; reload and try again');
    }
  }

  const eventAction =
    action === 'start'
      ? 'booking.started'
      : action === 'done'
        ? 'booking.completed'
        : 'booking.progress';
  await NotificationService.notifyBookingEvent(
    bookingId,
    eventAction,
    { id: workerId, role: 'WORKER' },
  );
  return {
    bookingId: String(booking._id),
    status: booking.status,
    workStatus: booking.workStatus,
    currentWorkStartedAt: booking.currentWorkStartedAt,
    totalWorkingSeconds: booking.totalWorkingSeconds,
    workCompletedAt: booking.workCompletedAt,
    workSessions: booking.workSessions,
  };
};

const reportCustomerNoShow = async (workerId: string, bookingId: string) => {
  if (!Types.ObjectId.isValid(workerId) || !Types.ObjectId.isValid(bookingId)) {
    throw new AppError(400, 'Invalid worker or booking ID');
  }

  const attendance = await AttendanceServices.getMyAttendance(workerId);
  if (!attendance || attendance.punchOutAt) {
    throw new AppError(400, 'Punch in before reporting a customer no-show');
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    workerId: new Types.ObjectId(workerId),
    isDeleted: false,
  });
  if (!booking) throw new AppError(404, 'Assigned booking not found');
  if (
    !['Pending', 'Confirmed'].includes(booking.status) ||
    booking.workStatus !== 'NotStarted'
  ) {
    throw new AppError(409, 'Only a booking that has not started can be reported');
  }
  if (booking.vehicleQrVerifiedAt) {
    throw new AppError(
      409,
      'The vehicle was already verified for this booking; a no-show cannot be reported.',
    );
  }

  const now = new Date();
  const scheduledAt = getScheduledDateTime(
    booking.bookingDate,
    booking.bookingTime,
  );
  if (getIndiaDateKey(scheduledAt) !== getIndiaDateKey(now)) {
    throw new AppError(400, 'No-shows can only be reported on the booking date');
  }
  if (!isWorkerArrivalOverdue(scheduledAt, now)) {
    throw new AppError(
      400,
      'Wait 15 minutes after the scheduled start time before reporting a no-show.',
    );
  }

  const reported = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      workerId: new Types.ObjectId(workerId),
      status: { $in: ['Pending', 'Confirmed'] },
      workStatus: 'NotStarted',
      customerAttendanceStatus: { $in: ['Pending', null] },
      vehicleQrVerifiedAt: null,
      isDeleted: false,
    },
    {
      $set: {
        customerAttendanceStatus: 'NoShowReported',
        customerNoShowReportedAt: now,
        customerNoShowReportedByWorker: new Types.ObjectId(workerId),
        ...(booking.bookingKind === 'Trial'
          ? { trialReviewStatus: 'Pending' }
          : {}),
      },
    },
    { new: true, runValidators: true },
  );
  if (!reported) {
    throw new AppError(
      409,
      'This booking changed or already has an attendance report. Refresh and try again.',
    );
  }

  if (booking.customerId) {
    await NotificationService.sendCustomerNotification(
      booking.customerId,
      'Customer availability needs review',
      'Your worker reported that you were unavailable for the booking. Contact support if this is incorrect. No no-show fee has been applied.',
    );
  }
  await NotificationService.notifyBookingEvent(
    bookingId,
    'booking.no_show_reported',
    { id: workerId, role: 'WORKER' },
  );

  return reported;
};

const updateAssignedBookingEta = async (
  workerId: string,
  bookingId: string,
  etaMinutes: number,
) => {
  if (!Types.ObjectId.isValid(workerId) || !Types.ObjectId.isValid(bookingId)) {
    throw new AppError(400, 'Invalid worker or booking ID');
  }
  const attendance = await AttendanceServices.getMyAttendance(workerId);
  if (!attendance || attendance.punchOutAt) {
    throw new AppError(400, 'Punch in before sharing an arrival estimate');
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    workerId: new Types.ObjectId(workerId),
    isDeleted: false,
  });
  if (!booking) throw new AppError(404, 'Assigned booking not found');
  if (
    !['Pending', 'Confirmed'].includes(booking.status) ||
    booking.workStatus !== 'NotStarted' ||
    booking.customerAttendanceStatus === 'NoShowReported' ||
    booking.customerAttendanceStatus === 'NoShowConfirmed'
  ) {
    throw new AppError(409, 'An ETA can only be shared before service starts');
  }

  const now = new Date();
  const scheduledAt = getScheduledDateTime(
    booking.bookingDate,
    booking.bookingTime,
  );
  if (getIndiaDateKey(scheduledAt) !== getIndiaDateKey(now)) {
    throw new AppError(400, 'Arrival estimates can only be shared on the booking date');
  }

  const etaAt = new Date(now.getTime() + etaMinutes * 60_000);
  const updatedBooking = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      workerId: new Types.ObjectId(workerId),
      status: { $in: ['Pending', 'Confirmed'] },
      workStatus: 'NotStarted',
      customerAttendanceStatus: { $nin: ['NoShowReported', 'NoShowConfirmed'] },
      isDeleted: false,
    },
    {
      $set: {
        workerEtaAt: etaAt,
        workerEtaUpdatedAt: now,
        workerEtaUpdatedBy: new Types.ObjectId(workerId),
      },
    },
    { new: true, runValidators: true },
  );
  if (!updatedBooking) {
    throw new AppError(409, 'Booking changed before the ETA was saved. Refresh and retry.');
  }

  if (booking.customerId) {
    await NotificationService.sendCustomerNotification(
      booking.customerId,
      'Worker arrival estimate updated',
      `Your worker shared a manual arrival estimate of ${etaMinutes} minutes (${etaAt.toLocaleTimeString('en-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
      })} India time). Traffic changes may affect arrival.`,
    );
  }

  return {
    bookingId: String(updatedBooking._id),
    workerEtaAt: updatedBooking.workerEtaAt,
    workerEtaUpdatedAt: updatedBooking.workerEtaUpdatedAt,
  };
};

export const WorkerServices = {
  createWorkerIntoDB,
  getAllWorkersFromDB,
  getWorkerStatsFromDB,
  getSingleWorkerFromDB,
  updateWorkerInDB,
  verifyWorkerIdentity,
  updateMyProfile,
  deleteWorkerFromDB,
  workerLoginFromDB,
  getWorkerDashboard,
  getAssignedBookingsFromDB,
  verifyAssignedVehicleQr,
  getMyCashTransactionsFromDB,
  updateAssignedBookingProgress,
  updateAssignedBookingWork,
  reportCustomerNoShow,
  updateAssignedBookingEta,
};
