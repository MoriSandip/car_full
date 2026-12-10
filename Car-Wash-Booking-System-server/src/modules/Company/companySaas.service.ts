import { createHash, randomBytes } from "node:crypto";
import { Types } from "mongoose";
import { z } from "zod";
import AppError from "../../app/errors/AppError";
import {
  currentTenantContext,
  runWithTenantContext,
} from "../../app/tenancy/tenantContext";
import { Customer } from "../Customer/customer.model";
import { Car } from "../Car/car.model";
import { Society } from "../Society/society.model";
import Flat from "../Flat/flat.model";
import { Worker } from "../Worker/worker.model";
import WashService from "../WashService/washService.model";
import Booking from "../Booking/booking.model";
import { PaymentTransaction } from "../payment/paymentTransaction.model";
import { Company } from "./company.model";
import { CompanySupportSession } from "./companySupportSession.model";
import {
  CompanySupportRequest,
  type CompanySupportRequestStatus,
} from "./companySupportRequest.model";
import {
  createCompanySupportSandbox,
  dropCompanySupportSandbox,
  dropOrphanedCompanySupportSandboxes,
} from "./companySupportSandbox.service";
import { PlatformPlan, type IPlatformPlan } from "./platformPlan.model";
import {
  companyFeatureKeys,
  CompanyFeatures,
  companyFeaturesWithDefaults,
  defaultCompanyFeatures,
  restrictCompanyFeaturesToPlan,
} from "./saas.types";
import { User } from "../Auth/auth.model";
import { AdminRole } from "../Settings/adminRole.model";
import {
  SUPPORTABLE_ADMIN_PAGES,
} from "../Settings/settings.constants";

const numberText = (minimum: number) =>
  z.string().regex(/^\d+(\.\d+)?$/).refine((value) => Number(value) >= minimum);

const importRowSchemas = {
  customers: z.object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(1).max(30),
    address: z.string().trim().max(250).optional(),
    password: z.string().min(8).max(128).optional().or(z.literal("")),
  }).strict(),
  workers: z.object({
    name: z.string().trim().min(1).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(1).max(30),
    address: z.string().trim().max(250).optional(),
    monthlySalary: numberText(0),
    password: z.string().min(8).max(128),
  }).strict(),
  services: z.object({
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(1000).optional(),
    price: numberText(0),
    durationMinutes: numberText(1).refine((value) => Number.isInteger(Number(value))),
  }).strict(),
  vehicles: z.object({
    societyId: z.string().regex(/^[a-f\d]{24}$/i),
    flatId: z.string().regex(/^[a-f\d]{24}$/i),
    ownerName: z.string().trim().min(1).max(100),
    ownerPhone: z.string().trim().min(1).max(20),
    ownerEmail: z.string().trim().email().max(254).or(z.literal("")).optional(),
    registrationNumber: z.string().trim().min(1).max(30),
    make: z.string().trim().min(1).max(60),
    model: z.string().trim().min(1).max(60),
    color: z.string().trim().min(1).max(40),
    carType: z.enum(["Hatchback", "Sedan", "SUV", "MUV", "Luxury", "Other"]),
  }).strict(),
};

const listPlans = async (query: Record<string, unknown> = {}) => {
  const sortFields: Record<string, string> = {
    name: "name",
    description: "description",
    price: "price",
    billingInterval: "billingInterval",
    isActive: "isActive",
    maxBookingsPerMonth: "limits.maxBookingsPerMonth",
    maxWorkers: "limits.maxWorkers",
    maxSocieties: "limits.maxSocieties",
  };
  const sortField =
    typeof query.sortBy === "string" && sortFields[query.sortBy]
      ? sortFields[query.sortBy]
      : "price";
  const sortDirection: 1 | -1 = query.sortOrder === "desc" ? -1 : 1;
  const paginated = query.page !== undefined || query.limit !== undefined;
  const plansQuery = PlatformPlan.find().sort({
    [sortField]: sortDirection,
    name: 1,
  });
  if (!paginated) {
    const plans = await plansQuery.lean();
    return plans.map((plan) => ({
      ...plan,
      features: companyFeaturesWithDefaults(plan.features),
    }));
  }

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
  const [result, total] = await Promise.all([
    plansQuery.skip((page - 1) * limit).limit(limit).lean(),
    PlatformPlan.countDocuments(),
  ]);
  return {
    result: result.map((plan) => ({
      ...plan,
      features: companyFeaturesWithDefaults(plan.features),
    })),
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getCompanyUsage = async (companyIds: string[]) => {
  const ids = companyIds
    .filter((id) => Types.ObjectId.isValid(id))
    .map((id) => new Types.ObjectId(id));
  if (ids.length === 0) return {};
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const [bookings, workers, societies] = await Promise.all([
    Booking.aggregate([
      {
        $match: {
          companyId: { $in: ids },
          createdAt: { $gte: monthStart, $lt: nextMonth },
          isDeleted: { $ne: true },
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
    Worker.aggregate([
      { $match: { companyId: { $in: ids }, status: "ACTIVE" } },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
    Society.aggregate([
      {
        $match: {
          companyId: { $in: ids },
          isDeleted: { $ne: true },
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
  ]);
  const toMap = (rows: Array<{ _id: Types.ObjectId; count: number }>) =>
    new Map(rows.map((row) => [String(row._id), row.count]));
  const bookingMap = toMap(bookings);
  const workerMap = toMap(workers);
  const societyMap = toMap(societies);
  return Object.fromEntries(
    ids.map((id) => [
      String(id),
      {
        bookingsThisMonth: bookingMap.get(String(id)) ?? 0,
        activeWorkers: workerMap.get(String(id)) ?? 0,
        societies: societyMap.get(String(id)) ?? 0,
      },
    ]),
  );
};

const createPlan = async (payload: Partial<IPlatformPlan>) => {
  if (payload.name && await PlatformPlan.exists({ name: payload.name.trim() })) {
    throw new AppError(409, "A subscription plan with this name already exists.");
  }
  return PlatformPlan.create(payload);
};

const updatePlan = async (id: string, payload: Partial<IPlatformPlan>) => {
  const plan = await PlatformPlan.findById(id);
  if (!plan) throw new AppError(404, "Subscription plan not found.");
  if (
    payload.name &&
    await PlatformPlan.exists({ _id: { $ne: plan._id }, name: payload.name.trim() })
  ) {
    throw new AppError(409, "A subscription plan with this name already exists.");
  }
  const previousFeatures = companyFeaturesWithDefaults(plan.features);
  if (payload.limits) {
    plan.limits = { ...plan.limits, ...payload.limits };
  }
  if (payload.features) {
    plan.features = { ...plan.features, ...payload.features };
  }
  const fields: Partial<IPlatformPlan> = { ...payload };
  delete fields.limits;
  delete fields.features;
  Object.assign(plan, fields);
  await plan.save();
  if (payload.features) {
    const changedOrDisabledFeatures = Object.fromEntries(
      companyFeatureKeys
        .filter(
          (key) =>
            !plan.features[key] ||
            previousFeatures[key] !== plan.features[key],
        )
        .map((key) => [`features.${key}`, plan.features[key]]),
    );
    if (Object.keys(changedOrDisabledFeatures).length) {
      await Company.updateMany(
        { planId: plan._id, isDefault: false },
        { $set: changedOrDisabledFeatures },
      );
    }
  }
  if (payload.limits) {
    await Company.updateMany(
      { planId: plan._id, isDefault: false },
      { $set: { limits: { ...plan.limits } } },
    );
  }
  return plan;
};

const updateSubscription = async (
  companyId: string,
  payload: {
    planId: string | null;
    status: "UNASSIGNED" | "TRIAL" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELLED";
    paymentStatus: "UNPAID" | "PENDING" | "PAID" | "OVERDUE";
    startedAt?: Date | null;
    renewalAt?: Date | null;
    price?: number;
    notes?: string;
  },
) => {
  const company = await Company.findOne({ _id: companyId, isDefault: false });
  if (!company) throw new AppError(404, "Company not found.");

  if (!payload.planId) {
    company.planId = null;
    company.subscriptionStatus = "UNASSIGNED";
    company.paymentStatus = "UNPAID";
    company.subscriptionStartedAt = null;
    company.subscriptionRenewalAt = null;
    company.subscriptionPrice = 0;
    company.subscriptionCurrency = "INR";
    company.subscriptionNotes = "";
    company.limits = {
      maxBookingsPerMonth: null,
      maxWorkers: null,
      maxSocieties: null,
    };
    company.features = defaultCompanyFeatures();
  } else {
    if (!Types.ObjectId.isValid(payload.planId)) {
      throw new AppError(400, "Invalid subscription plan.");
    }
    const plan = await PlatformPlan.findById(payload.planId).lean();
    if (
      !plan ||
      (!plan.isActive && String(company.planId ?? "") !== String(plan._id))
    ) {
      throw new AppError(404, "Active subscription plan not found.");
    }
    const samePlan = String(company.planId ?? "") === String(plan._id);
    company.planId = plan._id;
    company.subscriptionStatus = payload.status;
    company.paymentStatus = payload.paymentStatus;
    company.subscriptionStartedAt = payload.startedAt ?? new Date();
    company.subscriptionRenewalAt = payload.renewalAt ?? null;
    company.subscriptionPrice = payload.price ?? plan.price;
    company.subscriptionCurrency = plan.currency;
    company.subscriptionNotes = payload.notes ?? "";
    company.limits = { ...plan.limits };
    const planFeatures = companyFeaturesWithDefaults(plan.features);
    company.features = samePlan
      ? restrictCompanyFeaturesToPlan(
          { ...defaultCompanyFeatures(), ...company.features },
          planFeatures,
        )
      : planFeatures;
  }

  await company.save();
  return company;
};

const updateCompanyFeatures = async (
  companyId: string,
  features: Partial<CompanyFeatures>,
) => {
  const company = await Company.findOne({ _id: companyId, isDefault: false });
  if (!company) throw new AppError(404, "Company not found.");
  const requestedFeatures = {
    ...defaultCompanyFeatures(),
    ...company.features,
    ...features,
  };
  if (company.planId) {
    const plan = await PlatformPlan.findById(company.planId)
      .select("features")
      .lean();
    if (!plan) {
      throw new AppError(409, "The company's subscription plan is unavailable.");
    }
    const planFeatures = companyFeaturesWithDefaults(plan.features);
    const excludedFeatures = companyFeatureKeys.filter(
      (key) =>
        requestedFeatures[key] === true &&
        planFeatures[key] !== true,
    );
    if (excludedFeatures.length > 0) {
      throw new AppError(
        409,
        `These modules are not included in the company's assigned plan: ${excludedFeatures.join(", ")}. Update the plan catalog first.`,
      );
    }
    company.features = restrictCompanyFeaturesToPlan(
      requestedFeatures,
      planFeatures,
    );
  } else {
    company.features = requestedFeatures;
  }
  await company.save();
  return company;
};

const updateCompanyBranding = async (
  companyId: string,
  branding: Partial<{
    logoUrl: string;
    appName: string;
    supportEmail: string;
    supportPhone: string;
    customDomain: string;
  }>,
) => {
  const company = await Company.findOne({ _id: companyId, isDefault: false });
  if (!company) throw new AppError(404, "Company not found.");

  const customDomain = branding.customDomain?.trim().toLowerCase();
  if (customDomain) {
    const duplicate = await Company.exists({
      _id: { $ne: company._id },
      "branding.customDomain": customDomain,
    });
    if (duplicate) throw new AppError(409, "That custom domain is already assigned.");
  }

  const currentBranding = company.branding ?? {
    logoUrl: "",
    appName: "",
    supportEmail: "",
    supportPhone: "",
    customDomain: "",
  };
  company.branding = {
    ...currentBranding,
    ...branding,
    customDomain: customDomain ?? currentBranding.customDomain,
  };
  await company.save();
  return company;
};

const getPublicBranding = async (companyId: string | undefined, host: string) => {
  const normalizedHost = host.toLowerCase().split(":")[0];
  const company = companyId && Types.ObjectId.isValid(companyId)
    ? await Company.findOne({ _id: companyId, status: "ACTIVE" })
        .select("name branding")
        .lean()
    : await Company.findOne({
        status: "ACTIVE",
        "branding.customDomain": normalizedHost,
      })
        .select("name branding")
        .lean();
  if (!company) return null;
  const branding = {
    logoUrl: company.branding?.logoUrl ?? "",
    appName: company.branding?.appName ?? "",
    supportEmail: company.branding?.supportEmail ?? "",
    supportPhone: company.branding?.supportPhone ?? "",
    customDomain: company.branding?.customDomain ?? "",
  };
  return {
    companyId: company._id,
    companyName: company.name,
    branding,
  };
};

const getCompanyReports = async ({
  from,
  to,
  companyId,
}: {
  from: Date;
  to: Date;
  companyId?: string;
}) => {
  const companies = await Company.find({
    ...(companyId ? { _id: companyId } : {}),
  })
    .sort({ name: 1 })
    .lean();
  const companyIds = companies.map((company) => company._id);
  const toExclusive = new Date(to);
  toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
  const dateFilter = { $gte: from, $lt: toExclusive };
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));

  const [bookings, payments, customers, workers, societies, monthlyBookings] = await Promise.all([
    Booking.aggregate([
      {
        $match: {
          companyId: { $in: companyIds },
          createdAt: dateFilter,
          isDeleted: { $ne: true },
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
    PaymentTransaction.aggregate([
      {
        $match: {
          companyId: { $in: companyIds },
          createdAt: dateFilter,
        },
      },
      {
        $group: {
          _id: "$companyId",
          paidRevenue: {
            $sum: {
              $cond: [
                { $eq: ["$status", "Paid"] },
                {
                  $subtract: [
                    "$amount",
                    { $ifNull: ["$refundedAmount", 0] },
                  ],
                },
                0,
              ],
            },
          },
          refundedAmount: {
            $sum: {
              $cond: [
                { $eq: ["$status", "Refunded"] },
                {
                  $cond: [
                    { $gt: [{ $ifNull: ["$refundedAmount", 0] }, 0] },
                    "$refundedAmount",
                    "$amount",
                  ],
                },
                { $ifNull: ["$refundedAmount", 0] },
              ],
            },
          },
          successfulPayments: {
            $sum: { $cond: [{ $eq: ["$status", "Paid"] }, 1, 0] },
          },
          paymentAttempts: { $sum: 1 },
          failedPayments: {
            $sum: { $cond: [{ $eq: ["$status", "Failed"] }, 1, 0] },
          },
          refundedPayments: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ["$status", "Refunded"] },
                    { $gt: [{ $ifNull: ["$refundedAmount", 0] }, 0] },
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
    Customer.aggregate([
      {
        $match: {
          companyId: { $in: companyIds },
          createdAt: dateFilter,
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
    Worker.aggregate([
      {
        $match: {
          companyId: { $in: companyIds },
          status: "ACTIVE",
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
    Society.aggregate([
      {
        $match: {
          companyId: { $in: companyIds },
          isDeleted: { $ne: true },
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
    Booking.aggregate([
      {
        $match: {
          companyId: { $in: companyIds },
          createdAt: { $gte: monthStart, $lt: nextMonth },
          isDeleted: { $ne: true },
        },
      },
      { $group: { _id: "$companyId", count: { $sum: 1 } } },
    ]),
  ]);
  const bookingMap = new Map(bookings.map((item) => [String(item._id), item.count]));
  const paymentMap = new Map(payments.map((item) => [String(item._id), item]));
  const customerMap = new Map(customers.map((item) => [String(item._id), item.count]));
  const workerMap = new Map(workers.map((item) => [String(item._id), item.count]));
  const societyMap = new Map(societies.map((item) => [String(item._id), item.count]));
  const monthlyBookingMap = new Map(
    monthlyBookings.map((item) => [String(item._id), item.count]),
  );

  return companies.map((company) => {
    const companyKey = String(company._id);
    const payment = paymentMap.get(companyKey);
    return {
      companyId: companyKey,
      companyName: company.name,
      bookings: bookingMap.get(companyKey) ?? 0,
      bookingsThisMonth: monthlyBookingMap.get(companyKey) ?? 0,
      customersCreated: customerMap.get(companyKey) ?? 0,
      activeWorkers: workerMap.get(companyKey) ?? 0,
      societies: societyMap.get(companyKey) ?? 0,
      paidRevenue: payment?.paidRevenue ?? 0,
      refundedAmount: payment?.refundedAmount ?? 0,
      successfulPayments: payment?.successfulPayments ?? 0,
      paymentAttempts: payment?.paymentAttempts ?? 0,
      failedPayments: payment?.failedPayments ?? 0,
      refundedPayments: payment?.refundedPayments ?? 0,
      currency: "INR",
      limits: {
        maxBookingsPerMonth: company.limits?.maxBookingsPerMonth ?? null,
        maxWorkers: company.limits?.maxWorkers ?? null,
        maxSocieties: company.limits?.maxSocieties ?? null,
      },
    };
  });
};

const csvCell = (value: string | number) => {
  const text = String(value);
  const safeText =
    typeof value === "string" && /^[=+\-@\t\r]/.test(text)
      ? `'${text}`
      : text;
  return `"${safeText.replace(/"/g, '""')}"`;
};

const reportsToCsv = (
  rows: Awaited<ReturnType<typeof getCompanyReports>>,
  from: Date,
  to: Date,
) => {
  const headings = [
    "companyId",
    "companyName",
    "from",
    "to",
    "bookings",
    "bookingsThisMonth",
    "customersCreated",
    "activeWorkers",
    "societies",
    "paidRevenue",
    "refundedAmount",
    "successfulPayments",
    "paymentAttempts",
    "failedPayments",
    "refundedPayments",
    "currency",
    "maxBookingsPerMonth",
    "maxWorkers",
    "maxSocieties",
  ];
  const lines = rows.map((row) =>
    [
      row.companyId,
      row.companyName,
      from.toISOString().slice(0, 10),
      to.toISOString().slice(0, 10),
      row.bookings,
      row.bookingsThisMonth,
      row.customersCreated,
      row.activeWorkers,
      row.societies,
      row.paidRevenue,
      row.refundedAmount,
      row.successfulPayments,
      row.paymentAttempts,
      row.failedPayments,
      row.refundedPayments,
      row.currency,
      row.limits.maxBookingsPerMonth ?? "Unlimited",
      row.limits.maxWorkers ?? "Unlimited",
      row.limits.maxSocieties ?? "Unlimited",
    ]
      .map(csvCell)
      .join(","),
  );
  return [headings.map(csvCell).join(","), ...lines].join("\r\n");
};

const importRows = async (
  companyId: string,
  actorId: string,
  type: "customers" | "vehicles" | "services" | "workers",
  rows: Array<Record<string, string>>,
) => {
  if (!Types.ObjectId.isValid(companyId)) throw new AppError(400, "Invalid company.");
  const company = await Company.findById(companyId).select("_id");
  if (!company) throw new AppError(404, "Company not found.");

  return runWithTenantContext({ companyId: company._id }, async () => {
    let created = 0;
    let activeWorkers = type === "workers"
      ? await Worker.countDocuments({ status: "ACTIVE" })
      : 0;
    const workerLimit = type === "workers"
      ? (await Company.findById(companyId).select("limits"))?.limits?.maxWorkers
      : null;
    const errors: Array<{ row: number; message: string }> = [];
    for (const [index, row] of rows.entries()) {
      const validation = importRowSchemas[type].safeParse(row);
      if (!validation.success) {
        errors.push({
          row: index + 2,
          message: validation.error.issues
            .map((issue) => `${issue.path.join(".") || "row"}: ${issue.message}`)
            .join("; "),
        });
        continue;
      }
      const validRow = validation.data as Record<string, string>;
      try {
        if (
          type === "workers" &&
          workerLimit !== null &&
          workerLimit !== undefined &&
          activeWorkers >= workerLimit
        ) {
          errors.push({
            row: index + 2,
            message: `The company has reached its active worker plan limit (${workerLimit}).`,
          });
          continue;
        }
        if (type === "customers") {
          await Customer.create({
            name: validRow.name.trim(),
            email: validRow.email.trim().toLowerCase(),
            phone: validRow.phone.trim(),
            address: validRow.address?.trim() ?? "",
            password: validRow.password || randomBytes(32).toString("base64url"),
            status: "ACTIVE",
          });
        } else if (type === "workers") {
          await Worker.create({
            name: validRow.name.trim(),
            email: validRow.email.trim().toLowerCase(),
            phone: validRow.phone.trim(),
            address: validRow.address?.trim() ?? "",
            monthlySalary: Number(validRow.monthlySalary),
            password: validRow.password,
            status: "ACTIVE",
          });
        } else if (type === "services") {
          await WashService.create({
            name: validRow.name.trim(),
            description: validRow.description?.trim() ?? "",
            price: Number(validRow.price),
            durationMinutes: Number(validRow.durationMinutes),
            status: "Active",
          });
        } else {
          const society = await Society.findOne({
            _id: validRow.societyId,
            isDeleted: { $ne: true },
          }).select("_id");
          const flat = await Flat.findOne({
            _id: validRow.flatId,
            societyId: validRow.societyId,
            isDeleted: { $ne: true },
          }).select("_id");
          if (!society || !flat) {
            throw new AppError(400, "Society or flat does not belong to this company.");
          }
          await Car.create({
            societyId: society._id,
            flatId: flat._id,
            ownerName: validRow.ownerName.trim(),
            ownerPhone: validRow.ownerPhone.trim(),
            ownerEmail: validRow.ownerEmail?.trim().toLowerCase() ?? "",
            registrationNumber: validRow.registrationNumber.trim().toUpperCase(),
            make: validRow.make.trim(),
            model: validRow.model.trim(),
            color: validRow.color.trim(),
            carType: validRow.carType,
            status: "Active",
            verificationStatus: "VERIFIED",
            verifiedBy: new Types.ObjectId(actorId),
            verifiedAt: new Date(),
            qrToken: randomBytes(32).toString("hex"),
            createdBy: new Types.ObjectId(actorId),
            createdByRole: "admin",
            isDeleted: false,
          });
        }
        created += 1;
        if (type === "workers") activeWorkers += 1;
      } catch (error) {
        if (error instanceof AppError) {
          errors.push({ row: index + 2, message: error.message });
          continue;
        }
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === 11000
        ) {
          errors.push({
            row: index + 2,
            message: "Duplicate unique value (email, phone, or registration number).",
          });
          continue;
        }
        if (
          typeof error === "object" &&
          error !== null &&
          "name" in error &&
          error.name === "ValidationError" &&
          "message" in error &&
          typeof error.message === "string"
        ) {
          errors.push({ row: index + 2, message: error.message });
          continue;
        }
        throw error;
      }
    }
    return { type, total: rows.length, created, failed: errors.length, errors };
  });
};

const createSupportRequest = async (
  actorId: string,
  input: {
    requestedPage: string;
    accessLevel: "VIEW" | "EDIT";
    description: string;
  },
) => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) {
    throw new AppError(403, "Administrator company context is unavailable.");
  }
  if (!(SUPPORTABLE_ADMIN_PAGES as readonly string[]).includes(input.requestedPage)) {
    throw new AppError(400, "Select a valid company page for support.");
  }
  const requestedPage = input.requestedPage as
    (typeof SUPPORTABLE_ADMIN_PAGES)[number];
  const admin = await User.findById(actorId).select("adminRoleId companyId");
  if (!admin || String(admin.companyId) !== String(companyId)) {
    throw new AppError(403, "Only a company administrator can request support.");
  }
  const role = await AdminRole.findOne({
    _id: admin.adminRoleId,
    isActive: true,
  }).select("permissions");
  const pagePermission = role?.permissions?.[requestedPage];
  if (
    (!pagePermission?.view && !pagePermission?.manage) ||
    (input.accessLevel === "EDIT" && !pagePermission.manage)
  ) {
    throw new AppError(
      403,
      "You cannot grant support access beyond your own page permissions.",
    );
  }
  const openRequest = await CompanySupportRequest.exists({
    companyId,
    requestedPage,
    status: { $in: ["OPEN", "IN_PROGRESS"] },
  });
  if (openRequest) {
    throw new AppError(
      409,
      "An active support request already exists for this page.",
    );
  }
  return CompanySupportRequest.create({
    companyId,
    openedBy: new Types.ObjectId(actorId),
    requestedPage,
    accessLevel: input.accessLevel,
    description: input.description.trim(),
  });
};

const listMySupportRequests = async (options?: {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}) => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) {
    throw new AppError(403, "Administrator company context is unavailable.");
  }
  const filter = { companyId };
  const sortFields: Record<string, string> = {
    requestedPage: "requestedPage",
    accessLevel: "accessLevel",
    description: "description",
    status: "status",
    createdAt: "createdAt",
    updatedAt: "updatedAt",
  };
  const sortField = sortFields[options?.sortBy ?? "createdAt"] ?? "createdAt";
  const sortDirection = options?.sortOrder === "asc" ? 1 : -1;
  const query = CompanySupportRequest.find(filter)
    .sort({ [sortField]: sortDirection, _id: sortDirection });
  if (!options) return query.limit(100).lean();

  const page = options.page ?? 1;
  const limit = options.limit ?? 25;
  const [items, total, counts] = await Promise.all([
    query.skip((page - 1) * limit).limit(limit).lean(),
    CompanySupportRequest.countDocuments(filter),
    Promise.all(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map(async (status) => [
      status,
      await CompanySupportRequest.countDocuments({ ...filter, status }),
    ] as const)),
  ]);
  return {
    items,
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    counts: Object.fromEntries(counts),
  };
};

const revokeSupportRequestSessions = async (requestId: Types.ObjectId) => {
  const activeSessions = await CompanySupportSession.find({
    supportRequestId: requestId,
    endedAt: null,
  }).select("_id");
  if (!activeSessions.length) return;
  await CompanySupportSession.updateMany(
    { _id: { $in: activeSessions.map(({ _id }) => _id) } },
    { $set: { endedAt: new Date() } },
  );
  await Promise.all(
    activeSessions.map(({ _id }) => dropCompanySupportSandbox(_id)),
  );
};

const closeMySupportRequest = async (actorId: string, requestId: string) => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) {
    throw new AppError(403, "Administrator company context is unavailable.");
  }
  const request = await CompanySupportRequest.findOneAndUpdate(
    {
      _id: requestId,
      companyId,
      status: { $in: ["OPEN", "IN_PROGRESS"] },
    },
    {
      $set: {
        status: "CLOSED",
        closedBy: new Types.ObjectId(actorId),
        closedAt: new Date(),
      },
    },
    { new: true },
  );
  if (!request) {
    throw new AppError(404, "Active company support request not found.");
  }
  await revokeSupportRequestSessions(request._id);
  return request;
};

const reopenMySupportRequest = async (actorId: string, requestId: string) => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) {
    throw new AppError(403, "Administrator company context is unavailable.");
  }
  const admin = await User.findById(actorId).select("companyId");
  if (!admin || String(admin.companyId) !== String(companyId)) {
    throw new AppError(403, "Only a company administrator can reopen support.");
  }
  const request = await CompanySupportRequest.findOneAndUpdate(
    {
      _id: requestId,
      companyId,
      status: { $in: ["RESOLVED", "CLOSED"] },
    },
    {
      $set: {
        status: "OPEN",
        reopenedBy: new Types.ObjectId(actorId),
        reopenedAt: new Date(),
        closedBy: null,
        closedAt: null,
      },
      $unset: { resolvedBy: "", resolvedAt: "" },
    },
    { new: true },
  );
  if (!request) {
    throw new AppError(
      404,
      "Resolved or closed company support request was not found.",
    );
  }
  await revokeSupportRequestSessions(request._id);
  return request;
};

const listSupportRequests = async (
  status?: CompanySupportRequestStatus,
  options?: {
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
  },
) => {
  const filter = status ? { status } : {};
  const sortFields: Record<string, string> = {
    companyId: "companyId.name",
    openedBy: "openedBy.name",
    requestedPage: "requestedPage",
    accessLevel: "accessLevel",
    description: "description",
    status: "status",
    createdAt: "createdAt",
    updatedAt: "updatedAt",
  };
  const sortField = sortFields[options?.sortBy ?? "createdAt"] ?? "createdAt";
  const sortDirection = options?.sortOrder === "asc" ? 1 : -1;
  const query = CompanySupportRequest.find(filter)
    .populate("companyId", "name email")
    .populate("openedBy", "name email")
    .sort({ [sortField]: sortDirection, _id: sortDirection });
  if (!options) return query.limit(200).lean();

  const page = options.page ?? 1;
  const limit = options.limit ?? 25;
  const [items, total, counts] = await Promise.all([
    CompanySupportRequest.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: Company.collection.name,
          localField: "companyId",
          foreignField: "_id",
          pipeline: [{ $project: { name: 1, email: 1 } }],
          as: "companyLookup",
        },
      },
      {
        $lookup: {
          from: User.collection.name,
          localField: "openedBy",
          foreignField: "_id",
          pipeline: [{ $project: { name: 1, email: 1 } }],
          as: "openerLookup",
        },
      },
      {
        $addFields: {
          companyId: { $ifNull: [{ $arrayElemAt: ["$companyLookup", 0] }, null] },
          openedBy: { $ifNull: [{ $arrayElemAt: ["$openerLookup", 0] }, null] },
        },
      },
      { $sort: { [sortField]: sortDirection, _id: sortDirection } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $project: { companyLookup: 0, openerLookup: 0 } },
    ]),
    CompanySupportRequest.countDocuments(filter),
    Promise.all(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].map(async (requestStatus) => [
      requestStatus,
      await CompanySupportRequest.countDocuments({
        ...filter,
        status: requestStatus,
      }),
    ] as const)),
  ]);
  return {
    items,
    total,
    page,
    limit,
    pages: Math.max(1, Math.ceil(total / limit)),
    counts: Object.fromEntries(counts),
  };
};

const resolveSupportRequest = async (
  requestId: string,
  resolvedBy?: string,
) => {
  const request = await CompanySupportRequest.findOneAndUpdate(
    { _id: requestId, status: { $in: ["OPEN", "IN_PROGRESS"] } },
    {
      $set: {
        status: "RESOLVED",
        resolvedBy: resolvedBy ? new Types.ObjectId(resolvedBy) : null,
        resolvedAt: new Date(),
      },
    },
    { new: true },
  );
  if (!request) {
    throw new AppError(404, "Active company support request not found.");
  }
  await revokeSupportRequestSessions(request._id);
  return request;
};

const startSupportSession = async (actorId: string, requestId: string) => {
  const supportRequest = await CompanySupportRequest.findOne({
    _id: requestId,
    status: { $in: ["OPEN", "IN_PROGRESS"] },
  });
  if (!supportRequest) {
    throw new AppError(404, "No active Admin support ticket grants access.");
  }
  const activeSession = await CompanySupportSession.exists({
    supportRequestId: supportRequest._id,
    endedAt: null,
    expiresAt: { $gt: new Date() },
  });
  if (activeSession) {
    const existingSession = await CompanySupportSession.findOne({
      _id: activeSession._id,
      endedAt: null,
      expiresAt: { $gt: new Date() },
    });
    if (!existingSession || String(existingSession.actorId) !== actorId) {
      throw new AppError(409, "This support ticket already has an active session.");
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    const session = await CompanySupportSession.findOneAndUpdate(
      {
        _id: existingSession._id,
        actorId,
        endedAt: null,
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          tokenHash: createHash("sha256").update(token).digest("hex"),
          expiresAt,
        },
      },
      { new: true },
    );
    if (!session) {
      throw new AppError(409, "This support ticket already has an active session.");
    }
    const company = await Company.findById(session.companyId).select("_id name");
    if (!company) throw new AppError(404, "Support company was not found.");
    return {
      id: String(session._id),
      token,
      expiresAt,
      requestedPage: session.requestedPage,
      accessLevel: session.accessLevel,
      company: { _id: company._id, name: company.name },
    };
  }
  const company = await Company.findById(supportRequest.companyId).select("_id name");
  if (!company) throw new AppError(404, "Support company was not found.");
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  const session = await CompanySupportSession.create({
    actorId: new Types.ObjectId(actorId),
    companyId: company._id,
    supportRequestId: supportRequest._id,
    requestedPage: supportRequest.requestedPage,
    accessLevel: supportRequest.accessLevel,
    tokenHash: createHash("sha256").update(token).digest("hex"),
    expiresAt,
  });
  try {
    await createCompanySupportSandbox(
      company._id,
      session._id,
    );
    supportRequest.status = "IN_PROGRESS";
    await supportRequest.save();
  } catch (error) {
    await CompanySupportSession.updateOne(
      { _id: session._id },
      { $set: { endedAt: new Date() } },
    );
    await dropCompanySupportSandbox(session._id);
    throw error;
  }
  return {
    id: String(session._id),
    token,
    expiresAt,
    requestedPage: session.requestedPage,
    accessLevel: session.accessLevel,
    company: { _id: company._id, name: company.name },
  };
};

const findSupportSession = (
  token: string,
  actorId: string,
  includeExpired = false,
  includeEnded = false,
) =>
  CompanySupportSession.findOne({
    tokenHash: createHash("sha256").update(token).digest("hex"),
    actorId,
    ...(includeEnded ? {} : { endedAt: null }),
    ...(includeExpired ? {} : { expiresAt: { $gt: new Date() } }),
  }).select("+tokenHash").then(async (session) => {
    if (!session) return null;
    const request = await CompanySupportRequest.findOne({
      _id: session.supportRequestId,
      status: { $in: ["OPEN", "IN_PROGRESS"] },
      companyId: session.companyId,
    }).select("_id");
    return request ? session : null;
  });

const endSupportSession = async (id: string, actorId: string) => {
  const session = await CompanySupportSession.findOneAndUpdate(
    { _id: id, actorId, endedAt: null },
    { $set: { endedAt: new Date() } },
    { new: true },
  );
  const endedSession =
    session ??
    (await CompanySupportSession.findOne({ _id: id, actorId }));
  if (!endedSession) {
    throw new AppError(404, "Support session was not found.");
  }
  await dropCompanySupportSandbox(id);
  return endedSession;
};

const cleanupSupportSandboxes = async () => {
  const activeSessions = await CompanySupportSession.find({
    endedAt: null,
    expiresAt: { $gt: new Date() },
  }).select("_id").lean();
  return dropOrphanedCompanySupportSandboxes(
    activeSessions.map((session) => String(session._id)),
  );
};

export const CompanySaasService = {
  listPlans,
  getCompanyUsage,
  createPlan,
  updatePlan,
  updateSubscription,
  updateCompanyFeatures,
  updateCompanyBranding,
  getPublicBranding,
  getCompanyReports,
  reportsToCsv,
  importRows,
  startSupportSession,
  createSupportRequest,
  listMySupportRequests,
  closeMySupportRequest,
  reopenMySupportRequest,
  listSupportRequests,
  resolveSupportRequest,
  findSupportSession,
  endSupportSession,
  cleanupSupportSandboxes,
};
