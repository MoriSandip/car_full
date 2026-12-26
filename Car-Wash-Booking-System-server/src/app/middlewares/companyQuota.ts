import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import AppError from "../errors/AppError";
import catchAsync from "../utils/catchAsync";
import {
  currentTenantContext,
  runWithTenantContext,
} from "../tenancy/tenantContext";
import { Company } from "../../modules/Company/company.model";
import Booking from "../../modules/Booking/booking.model";
import { Society } from "../../modules/Society/society.model";
import { Worker } from "../../modules/Worker/worker.model";

type Quota = "bookings" | "workers" | "societies";

const quotaConfiguration: Record<
  Quota,
  {
    limitField: "maxBookingsPerMonth" | "maxWorkers" | "maxSocieties";
    label: string;
  }
> = {
  bookings: { limitField: "maxBookingsPerMonth", label: "monthly booking" },
  workers: { limitField: "maxWorkers", label: "active worker" },
  societies: { limitField: "maxSocieties", label: "society" },
};

export const enforceCompanyQuota = (quota: Quota) =>
  catchAsync(async (_req: Request, res: Response, next: NextFunction) => {
    if (quota === "bookings" && _req.user?.role === "CUSTOMER") {
      next();
      return;
    }
    if (
      quota === "workers" &&
      _req.method === "PATCH" &&
      (_req.body?.status !== "ACTIVE" ||
        !Types.ObjectId.isValid(_req.params.id ?? ""))
    ) {
      next();
      return;
    }
    const companyId = currentTenantContext()?.companyId;
    if (!companyId) {
      next();
      return;
    }

    const company = await Company.findById(companyId).select("limits");
    if (!company) throw new AppError(404, "Company not found.");
    const { limitField, label } = quotaConfiguration[quota];
    const limit = company.limits?.[limitField];
    if (limit === null || limit === undefined) {
      next();
      return;
    }

    let used: number;
    if (quota === "bookings") {
      const now = new Date();
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
      used = await runWithTenantContext({ companyId }, () =>
        Booking.countDocuments({
          createdAt: { $gte: monthStart, $lt: nextMonth },
          isDeleted: { $ne: true },
        }),
      );
    } else if (quota === "workers") {
      if (
        _req.method === "PATCH" &&
        _req.params.id &&
        Types.ObjectId.isValid(_req.params.id)
      ) {
        const worker = await Worker.findById(_req.params.id).select("status");
        if (worker?.status === "ACTIVE") {
          next();
          return;
        }
      }
      used = await runWithTenantContext({ companyId }, () =>
        Worker.countDocuments({ status: "ACTIVE" }),
      );
    } else {
      used = await runWithTenantContext({ companyId }, () =>
        Society.countDocuments({ isDeleted: { $ne: true } }),
      );
    }

    if (quota === "bookings" && Array.isArray(_req.body?.bookings)) {
      res.locals.bookingQuota = {
        remaining: Math.max(0, limit - used),
        limit,
      };
      next();
      return;
    }

    if (used >= limit) {
      throw new AppError(
        409,
        `The company has reached its ${label} plan limit (${limit}).`,
      );
    }
    next();
  });
