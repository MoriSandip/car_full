import { NextFunction, Request, Response } from "express";
import httpStatus from "http-status";
import { Types } from "mongoose";
import AppError from "../errors/AppError";
import catchAsync from "../utils/catchAsync";
import { Company } from "../../modules/Company/company.model";
import { Society } from "../../modules/Society/society.model";
import auth from "./auth";
import { runWithTenantContext } from "../tenancy/tenantContext";

const publicCompanyContext = catchAsync(
  async (req: Request, _res: Response, next: NextFunction) => {
    const companyId =
      typeof req.query.companyId === "string" ? req.query.companyId : undefined;
    const societyId =
      typeof req.query.societyId === "string" ? req.query.societyId : undefined;

    let company;
    if (companyId) {
      if (!Types.ObjectId.isValid(companyId)) {
        throw new AppError(httpStatus.BAD_REQUEST, "Invalid companyId.");
      }
      company = await Company.findOne({ _id: companyId, status: "ACTIVE" }).select(
        "_id",
      );
    } else if (societyId) {
      if (!Types.ObjectId.isValid(societyId)) {
        throw new AppError(httpStatus.BAD_REQUEST, "Invalid societyId.");
      }
      const society = await Society.findOne({
        _id: societyId,
        isDeleted: false,
      }).select("companyId");
      if (society?.companyId) {
        company = await Company.findOne({
          _id: society.companyId,
          status: "ACTIVE",
        }).select("_id");
      }
    } else {
      company = await Company.findOne({
        isDefault: true,
        status: "ACTIVE",
      }).select("_id");
    }

    if (!company) {
      throw new AppError(
        httpStatus.NOT_FOUND,
        "An active company is required to load this public resource.",
      );
    }
    return runWithTenantContext({ companyId: company._id }, () => next());
  },
);

export const optionalCompanyAuth =
  (...roles: string[]) =>
  (req: Request, res: Response, next: NextFunction) => {
    if (req.headers.authorization) {
      return auth(...roles)(req, res, next);
    }
    return publicCompanyContext(req, res, next);
  };
