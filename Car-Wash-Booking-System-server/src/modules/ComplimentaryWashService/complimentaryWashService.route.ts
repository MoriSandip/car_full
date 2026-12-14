import express from "express";
import validateRequest from "../../app/middlewares/validateRequest";
import auth from "../../app/middlewares/auth";
import { USER_ROLE } from "../Auth/auth.constant";
import { ComplimentaryWashServiceController } from "./complimentaryWashService.controller";
import {
  complimentaryWashServiceIdValidationSchema,
  createComplimentaryWashServiceValidationSchema,
  updateComplimentaryWashServiceValidationSchema,
} from "./complimentaryWashService.validation";

const route = express.Router();

route.post(
  "/",
  auth(USER_ROLE.admin),
  validateRequest(createComplimentaryWashServiceValidationSchema),
  ComplimentaryWashServiceController.create,
);

route.get("/", auth(USER_ROLE.admin), ComplimentaryWashServiceController.list);

route.get(
  "/:id",
  auth(USER_ROLE.admin),
  validateRequest(complimentaryWashServiceIdValidationSchema),
  ComplimentaryWashServiceController.getOne,
);

route.put(
  "/:id",
  auth(USER_ROLE.admin),
  validateRequest(complimentaryWashServiceIdValidationSchema),
  validateRequest(updateComplimentaryWashServiceValidationSchema),
  ComplimentaryWashServiceController.update,
);

route.delete(
  "/:id",
  auth(USER_ROLE.admin),
  validateRequest(complimentaryWashServiceIdValidationSchema),
  ComplimentaryWashServiceController.remove,
);

export const complimentaryWashServiceRoute = route;
