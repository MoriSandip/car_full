import { Router } from "express";
import auth from "../../app/middlewares/auth";
import validateRequest from "../../app/middlewares/validateRequest";
import { ActivityController } from "./activity.controller";
import { activityPageViewSchema } from "./settings.validation";

const router = Router();

router.post(
  "/page-view",
  auth("admin", "CUSTOMER", "WORKER"),
  validateRequest(activityPageViewSchema),
  ActivityController.recordPageView,
);

export const activityRoute = router;
