import httpStatus from "http-status";
import catchAsync from "../../app/utils/catchAsync";
import sendResponse from "../../app/utils/sendResponse";
import AppError from "../../app/errors/AppError";
import { UserActivityLog } from "./activityLog.model";
import {
  getActivitySource,
  sanitizeActivityPagePath,
} from "./activityLog.utils";

const recordPageView = catchAsync(async (req, res) => {
  const actor = req.activityActor;
  if (!actor) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      "Authenticated user activity could not be identified.",
    );
  }
  await UserActivityLog.create({
    actorId: actor.id,
    actorName: actor.name,
    actorEmail: actor.email,
    actorRole: actor.role,
    companyId: actor.companyId || undefined,
    method: "PAGE_VIEW",
    path: sanitizeActivityPagePath(String(req.body.path)),
    statusCode: httpStatus.OK,
    source: getActivitySource(req.get("x-client-platform")),
    ip: req.ip,
    userAgent: req.get("user-agent"),
    durationMs: 0,
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Page visit recorded.",
    data: null,
  });
});

export const ActivityController = { recordPageView };
