import mongoose, { Types } from "mongoose";
import Plan from "../PlanCharges/plan.model";
import { TOffer } from "./offer.interface";
import Offer from "./offer.model";
import CouponRedemption from "./couponRedemption.model";
import Referral from "./referral.model";
import { Customer } from "../Customer/customer.model";
import { currentTenantContext } from "../../app/tenancy/tenantContext";
import { Car } from "../Car/car.model";
import AppError from "../../app/errors/AppError";
import Booking from "../Booking/booking.model";
import { CouponCustomerUsage } from "./couponCustomerUsage.model";

type TOfferPayload = {
  planId?: string;
  title?: string;
  description?: string;
  discountType?: TOffer["discountType"];
  discountValue?: number;
  startDate?: Date;
  endDate?: Date;
  status?: TOffer["status"];
  couponCode?: string;
  usageLimit?: number | null;
  perCustomerLimit?: number;
  redeemedCount?: number;
  imageUrl?: string;
  kind?: "Offer" | "Advertisement";
};

const ensurePlan = async (planId: string) => {
  if (!Types.ObjectId.isValid(planId)) throw new Error("Invalid Plan ID");
  const plan = await Plan.findOne({
    _id: planId,
    isDeleted: false,
    status: "Active",
  }).select("_id");
  if (!plan) throw new Error("Active plan not found");
};

const getAllowedPlanIds = async () => {
  const societyIds = currentTenantContext()?.societyIds;
  if (!societyIds) return undefined;
  return Plan.distinct("_id", {
    societyId: { $in: societyIds },
    isDeleted: false,
  });
};

const getOfferPlanScope = (allowedPlanIds?: unknown[]) =>
  allowedPlanIds
    ? {
        $or: [
          { planId: { $in: allowedPlanIds } },
          { kind: "Advertisement", planId: { $exists: false } },
        ],
      }
    : {};

const createOffer = async (payload: TOfferPayload) => {
  const kind = payload.kind ?? "Offer";
  if (kind === "Offer") {
    if (!payload.planId) throw new Error("Plan is required");
    if (!payload.discountType || payload.discountValue === undefined) {
      throw new Error("Discount type and value are required for an offer");
    }
    await ensurePlan(payload.planId);
  } else if (payload.planId) {
    await ensurePlan(payload.planId);
  }
  const normalized = {
    ...payload,
    couponCode: payload.couponCode?.trim().toUpperCase() || undefined,
  };
  if (normalized.couponCode) {
    const existing = await Offer.findOne({
      couponCode: normalized.couponCode,
      isDeleted: false,
    }).select("_id");
    if (existing) throw new Error("Coupon code already exists");
  }
  return Offer.create(normalized);
};

const getOffers = async (
  query: Record<string, unknown>,
  customerRequest = false,
) => {
  const filter: Record<string, unknown> = { isDeleted: false };
  if (
    typeof query.kind === "string" &&
    ["Offer", "Advertisement"].includes(query.kind)
  ) {
    if (query.kind === "Advertisement") {
      filter.kind = "Advertisement";
    } else {
      const offerKindFilter = {
        $or: [{ kind: "Offer" }, { kind: { $exists: false } }],
      };
      if (Array.isArray(filter.$and)) {
        (filter.$and as Record<string, unknown>[]).push(offerKindFilter);
      } else {
        filter.$and = [offerKindFilter];
      }
    }
  }
  if (customerRequest) {
    const now = new Date();
    filter.status = "Active";
    filter.startDate = { $lte: now };
    filter.endDate = { $gte: now };
  }
  const allowedPlanIds = await getAllowedPlanIds();
  if (typeof query.planId === "string" && query.planId) {
    if (!Types.ObjectId.isValid(query.planId)) throw new Error("Invalid Plan ID");
    if (
      allowedPlanIds &&
      !allowedPlanIds.some((id) => String(id) === query.planId)
    ) {
      throw new AppError(403, "The selected plan is outside your society access.");
    }
    filter.planId = query.planId;
  } else if (allowedPlanIds) {
    const planScope = getOfferPlanScope(allowedPlanIds);
    if (Array.isArray(filter.$and)) {
      (filter.$and as Record<string, unknown>[]).push(planScope);
    } else {
      filter.$and = [planScope];
    }
  }
  if (
    !customerRequest &&
    typeof query.status === "string" &&
    ["Active", "Inactive"].includes(query.status)
  ) {
    filter.status = query.status;
  }
  if (typeof query.search === "string" && query.search.trim()) {
    const search = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matchingPlans = await Plan.find({
      name: { $regex: search, $options: "i" },
      isDeleted: false,
    }).distinct("_id");
    const searchFilter = { $or: [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
      ...(matchingPlans.length ? [{ planId: { $in: matchingPlans } }] : []),
    ] };
    if (Array.isArray(filter.$and)) {
      (filter.$and as Record<string, unknown>[]).push(searchFilter);
    } else {
      filter.$or = searchFilter.$or;
    }
  }
  const sortFields: Record<string, string> = {
    title: "title",
    description: "description",
    planId: "planId",
    discountType: "discountType",
    discountValue: "discountValue",
    startDate: "startDate",
    endDate: "endDate",
    status: "status",
  };
  const sortBy =
    typeof query.sortBy === "string" && sortFields[query.sortBy]
      ? sortFields[query.sortBy]
      : "createdAt";
  const sortOrder: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const paginated = query.page !== undefined || query.limit !== undefined;
  const offersQuery = Offer.find(filter)
    .populate({
      path: "planId",
      select: "name price societyId status",
      populate: { path: "societyId", select: "name city" },
    })
    .sort({ [sortBy]: sortOrder, _id: 1 });
  if (!paginated) return offersQuery;

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
  const [result, total] = await Promise.all([
    offersQuery.skip((page - 1) * limit).limit(limit),
    Offer.countDocuments(filter),
  ]);
  return {
    result,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const getOffer = async (id: string, customerRequest = false) => {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid Offer ID");
  const allowedPlanIds = await getAllowedPlanIds();
  const now = new Date();
  const offer = await Offer.findOne({
    _id: id,
    isDeleted: false,
    ...(customerRequest
      ? {
          status: "Active",
          startDate: { $lte: now },
          endDate: { $gte: now },
        }
      : {}),
    ...getOfferPlanScope(allowedPlanIds),
  }).populate(
    "planId",
    "name price societyId",
  );
  if (!offer) throw new Error("Offer not found");
  return offer;
};

const updateOffer = async (id: string, payload: TOfferPayload) => {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid Offer ID");
  const allowedPlanIds = await getAllowedPlanIds();
  const existing = await Offer.findOne({
    _id: id,
    isDeleted: false,
    ...getOfferPlanScope(allowedPlanIds),
  });
  if (!existing) throw new Error("Offer not found");
  if (
    payload.planId &&
    String(existing.planId) !== payload.planId
  ) {
    await ensurePlan(payload.planId);
  }

  const mergedStartDate = payload.startDate ?? existing.startDate;
  const mergedEndDate = payload.endDate ?? existing.endDate;
  if (mergedEndDate < mergedStartDate) {
    throw new Error("End date must be on or after start date");
  }
  const kind = payload.kind ?? existing.kind ?? "Offer";
  const planId = payload.planId ?? (existing.planId ? String(existing.planId) : undefined);
  const discountType = payload.discountType ?? existing.discountType;
  const discountValue = payload.discountValue ?? existing.discountValue;
  if (kind === "Offer" && (!planId || !discountType || discountValue === undefined)) {
    throw new Error("Plan, discount type and discount value are required for an offer");
  }
  if (discountType === "Percentage" && discountValue !== undefined && discountValue > 100) {
    throw new Error("Percentage discount cannot exceed 100%");
  }
  if (payload.couponCode) {
    const duplicate = await Offer.findOne({
      _id: { $ne: id },
      couponCode: payload.couponCode.trim().toUpperCase(),
      isDeleted: false,
    }).select("_id");
    if (duplicate) throw new Error("Coupon code already exists");
  }
  const updates = {
    ...payload,
    couponCode: payload.couponCode
      ? payload.couponCode.trim().toUpperCase()
      : payload.couponCode === ""
        ? undefined
        : existing.couponCode,
  };
  if (payload.usageLimit === null) {
    delete (updates as { usageLimit?: number }).usageLimit;
  }

  const updateOperations: Record<string, unknown> = {
    $set: updates,
  };
  if (payload.usageLimit === null) {
    delete (updates as { usageLimit?: number }).usageLimit;
    updateOperations.$unset = { usageLimit: 1 };
  }
  return Offer.findOneAndUpdate(
    {
      _id: id,
      isDeleted: false,
      ...getOfferPlanScope(allowedPlanIds),
    },
    updateOperations,
    { new: true, runValidators: true },
  ).populate("planId", "name price societyId");
};

const deleteOffer = async (id: string) => {
  if (!Types.ObjectId.isValid(id)) throw new Error("Invalid Offer ID");
  const allowedPlanIds = await getAllowedPlanIds();
  const offer = await Offer.findOneAndUpdate(
    {
      _id: id,
      isDeleted: false,
      ...getOfferPlanScope(allowedPlanIds),
    },
    { $set: { isDeleted: true, status: "Inactive" } },
    { new: true },
  );
  if (!offer) throw new Error("Offer not found");
  return offer;
};

const validateCoupon = async (
  customerId: string,
  planId: string,
  couponCode: string,
) => {
  if (!Types.ObjectId.isValid(customerId) || !Types.ObjectId.isValid(planId)) {
    throw new Error("Invalid coupon request");
  }
  const code = couponCode.trim().toUpperCase();
  const offer = await Offer.findOne({
    kind: "Offer",
    couponCode: code,
    planId,
    status: "Active",
    isDeleted: false,
    startDate: { $lte: new Date() },
    endDate: { $gte: new Date() },
  }).populate("planId", "name price");
  if (!offer) throw new Error("Coupon is invalid or not applicable to this plan");
  if (!offer.planId || !offer.discountType || offer.discountValue === undefined) {
    throw new AppError(409, "This offer is not configured for coupon redemption.");
  }
  if (offer.usageLimit && offer.redeemedCount >= offer.usageLimit) {
    throw new Error("Coupon usage limit has been reached");
  }
  if (offer.perCustomerLimit) {
    const customerUses = await CouponRedemption.countDocuments({
      offerId: offer._id,
      customerId,
      status: { $ne: "Released" },
    });
    if (customerUses >= offer.perCustomerLimit) {
      throw new Error("You have already used this coupon");
    }
  }
  const plan = offer.planId as unknown as { price?: number };
  const baseAmount = Number(plan?.price ?? 0);
  const discount =
    offer.discountType === "Percentage"
      ? (baseAmount * offer.discountValue) / 100
      : offer.discountValue;
  return {
    offerId: String(offer._id),
    code,
    discountType: offer.discountType,
    discountValue: offer.discountValue,
    discountAmount: Math.max(0, Math.min(baseAmount, discount)),
  };
};

const recordCouponRedemption = async (
  customerId: string,
  offerId: string,
  membershipId: string,
) => {
  if (
    !Types.ObjectId.isValid(customerId) ||
    !Types.ObjectId.isValid(offerId) ||
    !Types.ObjectId.isValid(membershipId)
  ) {
    throw new AppError(400, "Invalid coupon redemption reference.");
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const existing = await CouponRedemption.findOne({ membershipId }).session(
        session,
      );
      if (existing) return;
      const now = new Date();
      const offer = await Offer.findOneAndUpdate(
        {
          _id: offerId,
          kind: "Offer",
          status: "Active",
          isDeleted: false,
          startDate: { $lte: now },
          endDate: { $gte: now },
          $expr: {
            $or: [
              { $eq: [{ $ifNull: ["$usageLimit", null] }, null] },
              { $lt: ["$redeemedCount", "$usageLimit"] },
            ],
          },
        },
        { $inc: { redeemedCount: 1 } },
        { new: true, session, runValidators: true },
      );
      if (!offer) {
        throw new AppError(409, "Coupon usage limit has been reached.");
      }

      const perCustomerLimit = offer.perCustomerLimit ?? 1;
      const usage = await CouponCustomerUsage.findOneAndUpdate(
        {
          offerId: offer._id,
          customerId: new Types.ObjectId(customerId),
          usageCount: { $lt: perCustomerLimit },
        },
        { $inc: { usageCount: 1 } },
        { new: true, session, runValidators: true },
      );
      if (!usage) {
        const existingUses = await CouponRedemption.countDocuments({
          offerId: offer._id,
          customerId,
          status: { $ne: "Released" },
        }).session(session);
        if (existingUses >= perCustomerLimit) {
          throw new AppError(409, "You have already used this coupon.");
        }
        await CouponCustomerUsage.create(
          [
            {
              offerId: offer._id,
              customerId: new Types.ObjectId(customerId),
              usageCount: existingUses + 1,
            },
          ],
          { session },
        );
      }
      await CouponRedemption.create(
        [
          {
            customerId,
            offerId: offer._id,
            membershipId,
            status: "Reserved",
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }
};

const consumeCouponRedemption = async (membershipId: string) => {
  if (!Types.ObjectId.isValid(membershipId)) {
    throw new AppError(400, "Invalid membership ID.");
  }
  await CouponRedemption.updateOne(
    { membershipId, status: "Reserved" },
    { $set: { status: "Consumed" } },
  );
};

const releaseCouponRedemption = async (membershipId: string) => {
  if (!Types.ObjectId.isValid(membershipId)) {
    throw new AppError(400, "Invalid membership ID.");
  }
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const redemption = await CouponRedemption.findOneAndUpdate(
        { membershipId, status: "Reserved" },
        { $set: { status: "Released" } },
        { new: true, session },
      );
      if (!redemption) return;
      const offerUpdate = await Offer.updateOne(
        { _id: redemption.offerId, redeemedCount: { $gt: 0 } },
        { $inc: { redeemedCount: -1 } },
        { session },
      );
      const customerUsageUpdate = await CouponCustomerUsage.updateOne(
        {
          offerId: redemption.offerId,
          customerId: redemption.customerId,
          usageCount: { $gt: 0 },
        },
        { $inc: { usageCount: -1 } },
        { session },
      );
      if (!offerUpdate.modifiedCount || !customerUsageUpdate.modifiedCount) {
        throw new AppError(409, "Coupon usage counters could not be released.");
      }
    });
  } finally {
    await session.endSession();
  }
};

const generateReferralCode = async (customerId: string) => {
  const customer = await Customer.findById(customerId).select("_id name");
  if (!customer) throw new Error("Customer not found");
  if (customer.referralCode) return customer.referralCode;
  const namePart = String(customer.name)
    .replace(/[^A-Z0]/gi, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, "X");
  let code = "";
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const suffix = Math.random().toString(36).replace(/[^a-z0-9]/gi, "").toUpperCase().slice(0, 5).padEnd(5, "0");
    code = `${namePart}${suffix}`;
    const existing = await Customer.findOne({ referralCode: code }).select("_id");
    if (!existing) break;
  }
  customer.referralCode = code;
  await customer.save();
  return code;
};

const getReferralSummary = async (customerId: string) => {
  if (!Types.ObjectId.isValid(customerId)) throw new Error("Invalid customer");
  const code = await generateReferralCode(customerId);
  const referrals = await Referral.find({ referrerId: customerId })
    .populate("referredId", "name email")
    .sort({ createdAt: -1 })
    .lean();
  const completed = referrals.filter((item) => item.status === "Completed");
  return {
    code,
    rewardAmount: 100,
    totalReferrals: referrals.length,
    completedReferrals: completed.length,
    pendingReferrals: referrals.filter((item) => item.status === "Pending").length,
    earnedAmount: completed.reduce((sum, item) => sum + Number(item.rewardAmount || 0), 0),
    referrals,
  };
};

const getReferralList = async (query: Record<string, unknown> = {}) => {
  const societyIds = currentTenantContext()?.societyIds;
  let filter: Record<string, unknown> = {};
  if (societyIds) {
    const [carCustomerIds, bookingCustomerIds] = await Promise.all([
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
    filter = {
      referrerId: { $in: customerIds },
      referredId: { $in: customerIds },
    };
  }
  const sortFields: Record<string, string> = {
    referrerId: "referrerId",
    referredId: "referredId",
    code: "code",
    rewardAmount: "rewardAmount",
    status: "status",
    createdAt: "createdAt",
  };
  const sortBy =
    typeof query.sortBy === "string" && sortFields[query.sortBy]
      ? sortFields[query.sortBy]
      : "createdAt";
  const sortOrder: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const paginated = query.page !== undefined || query.limit !== undefined;
  const referralsQuery = Referral.find(filter)
    .populate("referrerId", "name email phone")
    .populate("referredId", "name email phone")
    .sort({ [sortBy]: sortOrder, _id: 1 });
  if (paginated) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const [result, total] = await Promise.all([
      referralsQuery.skip((page - 1) * limit).limit(limit).lean(),
      Referral.countDocuments(filter),
    ]);
    return {
      result,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  if (!societyIds) {
    return referralsQuery.lean();
  }
  return referralsQuery.lean();
};

const redeemReferralCode = async (referredId: string, rawCode: string) => {
  if (!Types.ObjectId.isValid(referredId)) throw new Error("Invalid customer");
  const code = rawCode.trim().toUpperCase();
  if (!code) throw new Error("Referral code is required");
  const referrer = await Customer.findOne({ referralCode: code }).select("_id name");
  if (!referrer) throw new Error("Referral code is invalid");
  if (String(referrer._id) === referredId) throw new Error("You cannot refer yourself");
  const existing = await Referral.findOne({ referredId });
  if (existing) return existing;
  return Referral.create({ referrerId: referrer._id, referredId, code });
};

const applyReferralDiscount = async (
  referredId: string,
  membershipId: string,
  amount: number,
) => {
  if (!Types.ObjectId.isValid(membershipId)) {
    throw new AppError(400, "Invalid membership ID");
  }
  const membershipObjectId = new Types.ObjectId(membershipId);
  const referral = await Referral.findOneAndUpdate(
    {
      referredId,
      status: "Pending",
      $or: [
        { membershipId: { $exists: false } },
        { membershipId: null },
        { membershipId: membershipObjectId },
      ],
    },
    { $set: { membershipId: membershipObjectId } },
    { new: true },
  );
  if (!referral) return { amount, referralReward: 0 };
  const referralReward = Math.min(Number(referral.rewardAmount || 100), amount);
  return { amount: Math.max(0, amount - referralReward), referralReward };
};

const getActiveAdvertisements = async (customerId: string) => {
  if (!Types.ObjectId.isValid(customerId)) throw new AppError(400, "Invalid customer");
  const customer = await Customer.findById(customerId).select("hideOffersAndAds");
  if (!customer || customer.hideOffersAndAds) return [];
  const now = new Date();
  return Offer.find({
    isDeleted: false,
    status: "Active",
    kind: "Advertisement",
    startDate: { $lte: now },
    endDate: { $gte: now },
    viewedByCustomerIds: { $ne: new Types.ObjectId(customerId) },
  }).sort({ createdAt: -1 }).lean();
};

const getCustomerPromotions = async () => {
  const now = new Date();
  return Offer.find({
    isDeleted: false,
    status: "Active",
    startDate: { $lte: now },
    endDate: { $gte: now },
  })
    .populate("planId", "name price")
    .sort({ createdAt: -1 })
    .lean();
};

const markAdvertisementViewed = async (customerId: string, offerId: string) => {
  if (!Types.ObjectId.isValid(customerId) || !Types.ObjectId.isValid(offerId)) {
    throw new AppError(400, "Invalid customer or advertisement");
  }
  return Offer.findOneAndUpdate(
    { _id: offerId, isDeleted: false, kind: "Advertisement" },
    { $addToSet: { viewedByCustomerIds: new Types.ObjectId(customerId) } },
    { new: true },
  );
};

export const OfferServices = {
  createOffer,
  getOffers,
  getOffer,
  updateOffer,
  deleteOffer,
  validateCoupon,
  recordCouponRedemption,
  consumeCouponRedemption,
  releaseCouponRedemption,
  getReferralSummary,
  getReferralList,
  redeemReferralCode,
  applyReferralDiscount,
  getActiveAdvertisements,
  getCustomerPromotions,
  markAdvertisementViewed,
};
