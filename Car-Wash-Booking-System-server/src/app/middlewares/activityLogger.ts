import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { UserActivityLog } from "../../modules/Settings/activityLog.model";
import {
  getActivityPath,
  getActivitySource,
} from "../../modules/Settings/activityLog.utils";

const ignoredPaths = new Set([
  "/settings/activity-logs",
  "/activity/page-view",
  "/payment/stripe/webhook",
]);

export const activityLogger = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const startedAt = Date.now();
  res.once("finish", () => {
    const actor = req.activityActor;
    const path = getActivityPath(req.originalUrl);
    const requestPath = req.originalUrl
      .split("?")[0]
      .replace(/^\/api\/v\d+/, "");
    if (!actor || ignoredPaths.has(path) || ignoredPaths.has(requestPath)) return;

    const actorId =
      actor.id && Types.ObjectId.isValid(actor.id)
        ? new Types.ObjectId(actor.id)
        : undefined;
    const companyId =
      actor.companyId && Types.ObjectId.isValid(actor.companyId)
        ? new Types.ObjectId(actor.companyId)
        : undefined;
    void UserActivityLog.create({
      actorId,
      actorName: actor.name,
      actorEmail: actor.email,
      actorRole: actor.role,
      companyId,
      method: req.method,
      path,
      statusCode: res.statusCode,
      source: getActivitySource(req.get("x-client-platform")),
      ip: req.ip,
      userAgent: req.get("user-agent"),
      durationMs: Math.max(0, Date.now() - startedAt),
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Unknown error";
      process.stderr.write(`Could not persist user activity log: ${message}\n`);
    });
  });
  next();
};
