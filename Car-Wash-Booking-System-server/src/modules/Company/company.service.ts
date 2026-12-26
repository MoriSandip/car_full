import { Types, models } from "mongoose";
import AppError from "../../app/errors/AppError";
import { Company } from "./company.model";
import { AppSettingsRecord } from "../Settings/appSettings.model";
import { Society } from "../Society/society.model";
import { Car } from "../Car/car.model";
import { InventoryItem } from "../Inventory/inventoryItem.model";
import { InventoryPurchaseOrder } from "../Inventory/inventoryPurchaseOrder.model";
import { User } from "../Auth/auth.model";
import { Customer } from "../Customer/customer.model";
import { Worker } from "../Worker/worker.model";
import Booking from "../Booking/booking.model";
import { Slot } from "../slots/slots.model";
import WashService from "../WashService/washService.model";
import { PaymentTransaction } from "../payment/paymentTransaction.model";
import config from "../../app/config";

type CompanyCount = {
  _id: Types.ObjectId;
  count: number;
};

const countsByCompany = (rows: CompanyCount[]) =>
  new Map(rows.map((row) => [String(row._id), row.count]));

const countPipeline = (companyIds: Types.ObjectId[], filter = {}) => [
  {
    $match: {
      companyId: { $in: companyIds },
      ...filter,
    },
  },
  { $group: { _id: "$companyId", count: { $sum: 1 } } },
];

const listCompanies = async (query: Record<string, unknown> = {}) => {
  const search =
    typeof query.search === "string" ? query.search.trim().slice(0, 100) : "";
  const filter: Record<string, unknown> = {};
  if (query.excludeDefault === "true" || query.excludeDefault === true) {
    filter.isDefault = { $ne: true };
  }
  if (search) {
    const literalSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: literalSearch, $options: "i" } },
      { email: { $regex: literalSearch, $options: "i" } },
      { city: { $regex: literalSearch, $options: "i" } },
      { state: { $regex: literalSearch, $options: "i" } },
      { status: { $regex: literalSearch, $options: "i" } },
    ];
  }
  const sortFields: Record<string, string> = {
    name: "name",
    email: "email",
    phone: "phone",
    city: "city",
    state: "state",
    status: "status",
    subscriptionStatus: "subscriptionStatus",
  };
  const sortField =
    typeof query.sortBy === "string" && sortFields[query.sortBy]
      ? sortFields[query.sortBy]
      : "name";
  const sortDirection: 1 | -1 = query.sortOrder === "desc" ? -1 : 1;
  const sort: Record<string, 1 | -1> = {
    isDefault: -1,
    [sortField]: sortDirection,
  };
  const paginated = query.page !== undefined || query.limit !== undefined;
  const companiesQuery = Company.find(filter)
    .populate("planId", "name price currency billingInterval")
    .sort(sort);
  if (!paginated) return companiesQuery.lean();

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
  const [result, total] = await Promise.all([
    companiesQuery.skip((page - 1) * limit).limit(limit).lean(),
    Company.countDocuments(filter),
  ]);
  return {
    result,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const listActiveCompaniesForRegistration = async () =>
  Company.find({ status: "ACTIVE" })
    .select("name city")
    .sort({ name: 1 })
    .lean();

const createCompany = async (
  payload: {
    name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    state?: string;
    pincode?: string;
  },
  createdBy: string,
) => {
  const email = payload.email.trim().toLowerCase();
  if (await Company.exists({ email })) {
    throw new AppError(409, "A company with this email already exists.");
  }
  return Company.create({
    ...payload,
    email,
    status: "ACTIVE",
    isDefault: false,
    createdBy: new Types.ObjectId(createdBy),
  });
};

const updateCompanyStatus = async (
  id: string,
  status: "ACTIVE" | "INACTIVE",
) => {
  const company = await Company.findOneAndUpdate(
    { _id: id, isDefault: false },
    { $set: { status } },
    { new: true, runValidators: true },
  );
  if (!company) throw new AppError(404, "Company not found.");
  return company;
};

const getPlatformOverview = async () => {
  const companies = await Company.find().sort({ name: 1 }).lean();
  const companyIds = companies.map((company) => company._id);

  const [
    bookingRows,
    customerRows,
    workerRows,
    activeAdminRows,
    societyRows,
    serviceRows,
    slotRows,
    revenueRows,
  ] = await Promise.all([
    Booking.aggregate(countPipeline(companyIds, { isDeleted: { $ne: true } })),
    Customer.aggregate(countPipeline(companyIds)),
    Worker.aggregate(countPipeline(companyIds, { status: "ACTIVE" })),
    User.aggregate(
      countPipeline(companyIds, {
        role: "admin",
        adminRoleId: { $ne: null },
        isDeleted: { $ne: true },
        userStatus: { $nin: ["blocked", "block"] },
      }),
    ),
    Society.aggregate(countPipeline(companyIds, { isDeleted: { $ne: true } })),
    WashService.aggregate(
      countPipeline(companyIds, {
        status: "Active",
        isDeleted: { $ne: true },
      }),
    ),
    Slot.aggregate(
      countPipeline(companyIds, {
        isBooked: "available",
        isDeleted: { $ne: true },
        date: { $gte: new Date() },
      }),
    ),
    PaymentTransaction.aggregate([
      {
        $match: {
          companyId: { $in: companyIds },
          status: "Paid",
        },
      },
      {
        $group: {
          _id: "$companyId",
          amount: { $sum: "$amount" },
        },
      },
    ]),
  ]);

  const bookings = countsByCompany(bookingRows);
  const customers = countsByCompany(customerRows);
  const workers = countsByCompany(workerRows);
  const administrators = countsByCompany(activeAdminRows);
  const societies = countsByCompany(societyRows);
  const services = countsByCompany(serviceRows);
  const slots = countsByCompany(slotRows);
  const revenue = new Map(
    revenueRows.map((row: { _id: Types.ObjectId; amount: number }) => [
      String(row._id),
      row.amount,
    ]),
  );
  const paymentGatewayConfigured = Boolean(
    (config.stripe_secret_key && config.stripe_webhook_secret) ||
      (config.amr_pay_id && config.amr_pay_key && config.amr_pay_verify_url),
  );

  const companyStats = companies.map((company) => {
    const companyId = String(company._id);
    const counts = {
      bookings: bookings.get(companyId) ?? 0,
      customers: customers.get(companyId) ?? 0,
      workers: workers.get(companyId) ?? 0,
      revenue: revenue.get(companyId) ?? 0,
    };
    const checklist = [
      { key: "company", label: "Company profile", done: true },
      {
        key: "admin",
        label: "Active company administrator",
        done: (administrators.get(companyId) ?? 0) > 0,
        count: administrators.get(companyId) ?? 0,
      },
      {
        key: "society",
        label: "Society added",
        done: (societies.get(companyId) ?? 0) > 0,
        count: societies.get(companyId) ?? 0,
      },
      {
        key: "service",
        label: "Active wash service and pricing",
        done: (services.get(companyId) ?? 0) > 0,
        count: services.get(companyId) ?? 0,
      },
      {
        key: "slots",
        label: "Available booking slots",
        done: (slots.get(companyId) ?? 0) > 0,
        count: slots.get(companyId) ?? 0,
      },
      {
        key: "workers",
        label: "Active worker",
        done: (workers.get(companyId) ?? 0) > 0,
        count: workers.get(companyId) ?? 0,
      },
      {
        key: "payments",
        label: "Platform payment gateway configured",
        done: paymentGatewayConfigured,
      },
    ];
    const completedSteps = checklist.filter((item) => item.done).length;

    return {
      company: {
        _id: company._id,
        name: company.name,
        status: company.status,
        isDefault: company.isDefault,
      },
      ...counts,
      onboarding: {
        completedSteps,
        totalSteps: checklist.length,
        percentage: Math.round((completedSteps / checklist.length) * 100),
        checklist,
      },
    };
  });

  return {
    metrics: {
      totalCompanies: companies.length,
      activeCompanies: companies.filter((company) => company.status === "ACTIVE")
        .length,
      bookings: companyStats.reduce((total, company) => total + company.bookings, 0),
      customers: companyStats.reduce((total, company) => total + company.customers, 0),
      activeWorkers: companyStats.reduce((total, company) => total + company.workers, 0),
      paidRevenue: companyStats.reduce((total, company) => total + company.revenue, 0),
      currency: "INR",
    },
    companies: companyStats,
  };
};

const ensureDefaultCompanyAndMigrateLegacyData = async () => {
  const company = await Company.findOneAndUpdate(
    { isDefault: true },
    {
      $setOnInsert: {
        name: "Default Company",
        email: "legacy-company@internal.invalid",
        phone: "N/A",
        address: "Legacy records",
        city: "N/A",
        state: "",
        pincode: "",
        status: "ACTIVE",
        isDefault: true,
      },
    },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  if (!company) throw new Error("Unable to initialize the default company.");

  const scopedModels = Object.values(models).filter(
    (model) => model.schema.path("companyId"),
  );
  for (const model of scopedModels) {
    const filter: Record<string, unknown> = {
      $or: [{ companyId: { $exists: false } }, { companyId: null }],
    };
    if (model.modelName === "User") {
      filter.$and = [
        {
          $or: [
            { role: { $ne: "admin" } },
            { adminRoleId: { $ne: null } },
          ],
        },
      ];
    }
    await model.updateMany(filter, { $set: { companyId: company._id } });
  }

  const legacyUniqueIndexes = [
    { model: Car, field: "registrationNumber" },
    { model: InventoryItem, field: "sku" },
    { model: InventoryPurchaseOrder, field: "orderNumber" },
  ];
  for (const { model, field } of legacyUniqueIndexes) {
    const indexes = await model.collection.indexes();
    const legacyIndexes = indexes.filter(
      (index) =>
        index.unique &&
        Object.keys(index.key).length === 1 &&
        index.key[field] === 1,
    );
    for (const index of legacyIndexes) {
      if (index.name) await model.collection.dropIndex(index.name);
    }
    await model.createIndexes();
  }

  if (AppSettingsRecord && Society) {
    await AppSettingsRecord.updateOne(
      { scopeKey: "global" },
      {
        $set: {
          scopeKey: `company:${company._id}:global`,
          companyId: company._id,
        },
      },
    );

    const legacyOverrides = await AppSettingsRecord
      .find({ scopeKey: /^society:/ })
      .select("_id scopeKey societyId")
      .lean();
    for (const override of legacyOverrides) {
      const societyId =
        override.societyId ?? String(override.scopeKey).slice("society:".length);
      if (!Types.ObjectId.isValid(String(societyId))) continue;
      const society = await Society
        .findById(societyId)
        .select("companyId")
        .lean();
      if (!society?.companyId) continue;
      await AppSettingsRecord.updateOne(
        { _id: override._id },
        {
          $set: {
            scopeKey: `company:${society.companyId}:society:${societyId}`,
            companyId: society.companyId,
          },
        },
      );
    }
  }
};

export const CompanyService = {
  listCompanies,
  listActiveCompaniesForRegistration,
  getPlatformOverview,
  createCompany,
  updateCompanyStatus,
  ensureDefaultCompanyAndMigrateLegacyData,
};
