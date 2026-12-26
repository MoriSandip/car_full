import { Schema, Types } from "mongoose";
import AppError from "../../app/errors/AppError";
import { currentTenantContext, runWithTenantContext } from "../../app/tenancy/tenantContext";
import { Customer } from "../Customer/customer.model";
import { Car } from "../Car/car.model";
import { Society } from "../Society/society.model";
import Flat from "../Flat/flat.model";
import { Worker } from "../Worker/worker.model";
import WashService from "../WashService/washService.model";
import Plan from "../PlanCharges/plan.model";
import Membership from "../Membership/membership.model";
import Booking from "../Booking/booking.model";
import { WorkerShift } from "../Worker/workerShift.model";
import { Attendance } from "../Attendance/attendance.model";
import { LeaveRequest } from "../Worker/leaveRequest.model";
import { Payroll } from "../Worker/payroll.model";
import { InventoryItem } from "../Inventory/inventoryItem.model";
import { InventorySupplier } from "../Inventory/inventorySupplier.model";
import { InventoryStock } from "../Inventory/inventoryStock.model";
import { InventoryPurchaseOrder } from "../Inventory/inventoryPurchaseOrder.model";
import Offer from "../Offer/offer.model";
import { Complaint } from "../Complaint/complaint.model";
import { PaymentTransaction } from "../payment/paymentTransaction.model";
import { RecurringBookingReminder } from "../Booking/recurringBookingReminder.model";
import { InventoryLedger } from "../Inventory/inventoryLedger.model";
import CouponRedemption from "../Offer/couponRedemption.model";
import { CouponCustomerUsage } from "../Offer/couponCustomerUsage.model";
import { User } from "../Auth/auth.model";
import {
  DataDeletionRequest,
  DATA_DELETION_TARGET_TYPES,
  type DataDeletionRequestStatus,
  type DataDeletionTargetType,
} from "./dataDeletionRequest.model";

type TargetDocument = { isDeleted?: boolean };
type TargetModel = {
  schema: Schema;
  // eslint-disable-next-line no-unused-vars
  findOne(...args: unknown[]): PromiseLike<TargetDocument | null>;
  // eslint-disable-next-line no-unused-vars
  findByIdAndUpdate(...args: unknown[]): PromiseLike<unknown>;
  // eslint-disable-next-line no-unused-vars
  updateMany(...args: unknown[]): PromiseLike<unknown>;
};

const targetModels = ({
  society: Society,
  flat: Flat,
  car: Car,
  customer: Customer,
  worker: Worker,
  "wash-service": WashService,
  plan: Plan,
  membership: Membership,
  booking: Booking,
  "worker-shift": WorkerShift,
  attendance: Attendance,
  leave: LeaveRequest,
  payroll: Payroll,
  "inventory-item": InventoryItem,
  "inventory-supplier": InventorySupplier,
  "inventory-stock": InventoryStock,
  "inventory-purchase-order": InventoryPurchaseOrder,
  offer: Offer,
  complaint: Complaint,
  "payment-transaction": PaymentTransaction,
} as unknown) as Partial<Record<DataDeletionTargetType, TargetModel>>;

const statusUpdate: Partial<Record<DataDeletionTargetType, Record<string, unknown>>> = {
  worker: { status: "INACTIVE" },
  customer: { status: "INACTIVE" },
  car: { status: "Inactive" },
  membership: { status: "Cancelled" },
  booking: { status: "Cancelled" },
  complaint: { status: "Closed" },
  "inventory-purchase-order": { status: "Cancelled" },
};

type DependencyEntry = {
  targetType: string;
  label: string;
  count: number;
  childIds: string[];
};

type DependencyQueryModel = {
  schema: Schema;
  // eslint-disable-next-line no-unused-vars
  find(...args: unknown[]): {
    // eslint-disable-next-line no-unused-vars
    select(...args: unknown[]): {
      lean(): Promise<Array<{ _id: unknown }>>;
    };
  };
  // eslint-disable-next-line no-unused-vars
  updateMany(...args: unknown[]): PromiseLike<unknown>;
};

const dependencyEntries = async (
  targetType: DataDeletionTargetType,
  targetId: string,
): Promise<DependencyEntry[]> => {
  const id = new Types.ObjectId(targetId);
  const specs: Array<{
    targetType: string;
    label: string;
    model: DependencyQueryModel;
    filter: Record<string, unknown>;
  }> = [];

  const add = (
    childType: string,
    label: string,
    model: unknown,
    filter: Record<string, unknown>,
  ) => specs.push({
    targetType: childType,
    label,
    model: model as DependencyQueryModel,
    filter,
  });

  if (targetType === "society") {
    add("flat", "Flats", Flat, { societyId: id });
    add("car", "Cars", Car, { societyId: id });
    add("booking", "Bookings", Booking, { societyId: id });
    add("membership", "Memberships", Membership, { societyId: id });
    add("plan", "Plans", Plan, { societyId: id });
    add("worker", "Workers", Worker, { societyIds: id });
    add("worker-shift", "Worker shifts", WorkerShift, { societyId: id });
    add("attendance", "Attendance records", Attendance, { societyId: id });
    add("inventory-stock", "Inventory stock", InventoryStock, { societyId: id });
    add("inventory-purchase-order", "Purchase orders", InventoryPurchaseOrder, { societyId: id });
    add("inventory-ledger", "Inventory ledger entries", InventoryLedger, { societyId: id });
    add("recurring-reminder", "Recurring booking reminders", RecurringBookingReminder, { societyId: id });
  } else if (targetType === "flat") {
    add("car", "Cars", Car, { flatId: id });
    add("booking", "Bookings", Booking, { flatId: id });
    add("membership", "Memberships", Membership, { flatId: id });
  } else if (targetType === "car") {
    add("booking", "Bookings", Booking, { carId: id });
    add("membership", "Memberships", Membership, { carId: id });
  } else if (targetType === "customer") {
    add("car", "Cars", Car, { createdBy: id });
    add("booking", "Bookings", Booking, { customerId: id });
    add("complaint", "Complaints", Complaint, { customerId: id });
    add("recurring-reminder", "Recurring booking reminders", RecurringBookingReminder, { customerId: id });
  } else if (targetType === "worker") {
    add("booking", "Bookings", Booking, { workerId: id });
    add("membership", "Memberships", Membership, { workerId: id });
    add("worker-shift", "Worker shifts", WorkerShift, { workerId: id });
    add("attendance", "Attendance records", Attendance, { workerId: id });
    add("leave", "Leave requests", LeaveRequest, { workerId: id });
    add("payroll", "Payroll records", Payroll, { workerId: id });
  } else if (targetType === "wash-service") {
    add("booking", "Bookings", Booking, { serviceId: id });
    add("plan", "Plans", Plan, { services: id });
    add("plan", "Plans", Plan, { dailyWashServiceId: id });
    add("membership", "Memberships", Membership, { dailyWashServiceIdSnapshot: id });
  } else if (targetType === "plan") {
    add("membership", "Memberships", Membership, { planId: id });
    add("offer", "Offers", Offer, { planId: id });
  } else if (targetType === "membership") {
    add("booking", "Bookings", Booking, { membershipId: id });
    add("payment-transaction", "Payment transactions", PaymentTransaction, { membershipId: id });
    add("coupon-redemption", "Coupon redemptions", CouponRedemption, { membershipId: id });
  } else if (targetType === "booking") {
    add("payment-transaction", "Payment transactions", PaymentTransaction, { bookingId: id });
    add("complaint", "Complaints", Complaint, { bookingId: id });
    add("recurring-reminder", "Recurring booking reminders", RecurringBookingReminder, { sourceBookingId: id });
  } else if (targetType === "inventory-item") {
    add("inventory-stock", "Inventory stock", InventoryStock, { itemId: id });
    add("inventory-ledger", "Inventory ledger entries", InventoryLedger, { itemId: id });
  } else if (targetType === "inventory-supplier") {
    add("inventory-purchase-order", "Purchase orders", InventoryPurchaseOrder, { supplierId: id });
  } else if (targetType === "offer") {
    add("membership", "Memberships", Membership, { offerId: id });
    add("coupon-usage", "Coupon usage records", CouponCustomerUsage, { offerId: id });
    add("coupon-redemption", "Coupon redemptions", CouponRedemption, { offerId: id });
  }

  const entries: DependencyEntry[] = [];
  for (const spec of specs) {
    const records = await spec.model
      .find({ ...spec.filter, isDeleted: { $ne: true } })
      .select("_id")
      .lean();
    if (records.length > 0) {
      entries.push({
        targetType: spec.targetType,
        label: spec.label,
        count: records.length,
        childIds: records.slice(0, 100).map((record) => String(record._id)),
      });
    }
  }
  return entries;
};

const createRequest = async (
  actorId: string,
  input: {
    targetType: DataDeletionTargetType;
    targetId: string;
    recordLabel: string;
    reason: string;
  },
) => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) throw new AppError(403, "Administrator company context is unavailable.");
  if (!(DATA_DELETION_TARGET_TYPES as readonly string[]).includes(input.targetType)) {
    throw new AppError(400, "Invalid delete target type.");
  }
  const admin = await User.findById(actorId).select("companyId");
  if (!admin || String(admin.companyId) !== String(companyId)) {
    throw new AppError(403, "Only a company administrator can request deletion.");
  }
  const model = targetModels[input.targetType];
  if (!model) throw new AppError(400, "This record type is not delete-supported.");
  const record = await model.findOne({ _id: input.targetId });
  if (!record) throw new AppError(404, "The selected record was not found.");
  if (record.isDeleted === true) throw new AppError(409, "This record is already soft deleted.");
  const duplicate = await DataDeletionRequest.exists({
    companyId,
    targetType: input.targetType,
    targetId: input.targetId,
    status: "PENDING",
  });
  if (duplicate) throw new AppError(409, "A pending deletion request already exists for this record.");
  const dependencySummary = await dependencyEntries(input.targetType, input.targetId);
  return DataDeletionRequest.create({
    companyId,
    requestedBy: new Types.ObjectId(actorId),
    targetType: input.targetType,
    targetId: new Types.ObjectId(input.targetId),
    recordLabel: input.recordLabel,
    reason: input.reason,
    dependencySummary,
  });
};

const listMyRequests = async (options: {
  status?: DataDeletionRequestStatus;
  page?: number;
  limit?: number;
}) => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) throw new AppError(403, "Administrator company context is unavailable.");
  const filter: Record<string, unknown> = { companyId };
  if (options.status) filter.status = options.status;
  const page = options.page ?? 1;
  const limit = options.limit ?? 25;
  const [items, total] = await Promise.all([
    DataDeletionRequest.find(filter)
      .populate("requestedBy", "name email")
      .populate("reviewedBy", "name email")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    DataDeletionRequest.countDocuments(filter),
  ]);
  return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
};

const cancelMyRequest = async (actorId: string, requestId: string) => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) throw new AppError(403, "Administrator company context is unavailable.");
  const request = await DataDeletionRequest.findOneAndUpdate(
    { _id: requestId, companyId, requestedBy: actorId, status: "PENDING" },
    { $set: { status: "CANCELLED", reviewedBy: null, reviewedAt: new Date(), reviewNote: "Cancelled by requesting Admin." } },
    { new: true },
  );
  if (!request) throw new AppError(404, "Pending deletion request not found.");
  return request;
};

const listRequests = async (options: {
  status?: DataDeletionRequestStatus;
  companyId?: string;
  page?: number;
  limit?: number;
}) => {
  const filter: Record<string, unknown> = {};
  if (options.status) filter.status = options.status;
  if (options.companyId) filter.companyId = options.companyId;
  const page = options.page ?? 1;
  const limit = options.limit ?? 25;
  const [items, total] = await Promise.all([
    DataDeletionRequest.find(filter)
      .populate("companyId", "name email")
      .populate("requestedBy", "name email")
      .populate("reviewedBy", "name email")
      .sort({ status: 1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    DataDeletionRequest.countDocuments(filter),
  ]);
  return { items, total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) };
};

const approveRequest = async (
  reviewerId: string,
  requestId: string,
  reviewNote: string,
  cascade: boolean,
) => {
  const request = await DataDeletionRequest.findOne({
    _id: requestId,
    status: "PENDING",
  });
  if (!request) throw new AppError(404, "Pending deletion request not found.");
  const model = targetModels[request.targetType];
  if (!model) throw new AppError(400, "This record type is not delete-supported.");

  const currentDependencies = await runWithTenantContext(
    { companyId: request.companyId },
    async () => dependencyEntries(request.targetType, String(request.targetId)),
  );
  if (!cascade && currentDependencies.length > 0) {
    const summary = currentDependencies
      .map(({ label, count }) => `${count} ${label}`)
      .join(", ");
    throw new AppError(
      409,
      `Cannot parent-only soft delete: linked records exist (${summary}). Approve with cascade deletion instead.`,
    );
  }

  await runWithTenantContext(
    { companyId: request.companyId },
    async () => {
      const record = await model.findOne({ _id: request.targetId });
      if (!record) throw new AppError(404, "The selected record no longer exists.");
      if (record.isDeleted === true) {
        throw new AppError(409, "The selected record is already soft deleted.");
      }

      if (cascade) {
        const cascadeTargets: Array<{
          targetType: string;
          targetId: string;
          recordLabel: string;
        }> = [];
        for (const dependency of currentDependencies) {
          const childModel =
            targetModels[dependency.targetType as DataDeletionTargetType] ??
            ({
              "recurring-reminder": RecurringBookingReminder,
              "inventory-ledger": InventoryLedger,
              "coupon-redemption": CouponRedemption,
              "coupon-usage": CouponCustomerUsage,
              "payment-transaction": PaymentTransaction,
            } as Record<string, TargetModel>)[dependency.targetType];
          if (!childModel) continue;
          const childIds = dependency.childIds.map((childId) =>
            new Types.ObjectId(childId),
          );
          if (childIds.length === 0) continue;
          const childUpdate: Record<string, unknown> = {};
          if (childModel.schema.path("isDeleted")) {
            childUpdate.isDeleted = true;
          }
          Object.assign(
            childUpdate,
            statusUpdate[
              dependency.targetType as DataDeletionTargetType
            ] ?? {},
          );
          if (dependency.targetType === "recurring-reminder") {
            childUpdate.status = "Cancelled";
          }
          if (dependency.targetType === "coupon-redemption") {
            childUpdate.status = "Released";
          }
          if (Object.keys(childUpdate).length === 0) continue;
          await childModel.updateMany(
            { _id: { $in: childIds } },
            { $set: childUpdate },
          );
          for (const childId of childIds) {
            cascadeTargets.push({
              targetType: dependency.targetType,
              targetId: String(childId),
              recordLabel: dependency.label,
            });
          }
        }
        request.cascadeTargets = cascadeTargets;
        request.cascadeApproved = true;
      }

      const schema = model.schema;
      const update: Record<string, unknown> = {};
      if (schema.path("isDeleted")) update.isDeleted = true;
      Object.assign(update, statusUpdate[request.targetType] ?? {});
      if (Object.keys(update).length === 0) {
        throw new AppError(
          409,
          "This record type has no supported soft-delete status.",
        );
      }
      await model.findByIdAndUpdate(request.targetId, { $set: update });
    },
  );

  request.status = "APPROVED";
  request.reviewedBy = new Types.ObjectId(reviewerId);
  request.reviewedAt = new Date();
  request.reviewNote = reviewNote.trim();
  request.dependencySummary = currentDependencies;
  if (!cascade) request.cascadeTargets = [];
  request.softDeleted = true;
  request.softDeletedAt = new Date();
  await request.save();
  return request;
};

const rejectRequest = async (
  reviewerId: string,
  requestId: string,
  reviewNote: string,
) => {
  const request = await DataDeletionRequest.findOneAndUpdate(
    { _id: requestId, status: "PENDING" },
    {
      $set: {
        status: "REJECTED",
        reviewedBy: new Types.ObjectId(reviewerId),
        reviewedAt: new Date(),
        reviewNote: reviewNote.trim(),
        softDeleted: false,
      },
    },
    { new: true },
  );
  if (!request) throw new AppError(404, "Pending deletion request not found.");
  return request;
};

export const DataDeletionService = {
  createRequest,
  listMyRequests,
  cancelMyRequest,
  listRequests,
  approveRequest,
  rejectRequest,
};
