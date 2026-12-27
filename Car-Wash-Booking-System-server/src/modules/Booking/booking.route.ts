import express from "express";
import validateRequest from "../../app/middlewares/validateRequest";
import auth from "../../app/middlewares/auth";
import { enforceCompanyQuota } from "../../app/middlewares/companyQuota";
import { USER_ROLE } from "../Auth/auth.constant";
import { BookingController } from "./booking.controller";
import {
  autoAssignBookingsValidationSchema,
  assignWorkerValidationSchema,
  assignMembershipWorkerRangeValidationSchema,
  assignWorkerRangeValidationSchema,
  bookingWorkerRosterValidationSchema,
  createBookingScheduleOfferValidationSchema,
  bookingReviewValidationSchema,
  customerCompletionCodeValidationSchema,
  customerSatisfactionValidationSchema,
  createMonthlyBookingReminderValidationSchema,
  createBookingValidationSchema,
  createTrialBookingValidationSchema,
  trialBookingAvailabilityValidationSchema,
  trialEligibilityReviewValidationSchema,
  customerAvailabilityValidationSchema,
  createComplimentaryBookingValidationSchema,
  createBookingsBatchValidationSchema,
  customerNoShowReviewValidationSchema,
  grantMembershipWashRecoveryValidationSchema,
  updateBookingStatusValidationSchema,
  updateBookingValidationSchema,
  respondToBookingScheduleOfferValidationSchema,
} from "./booking.validation";

const route = express.Router();

// GET routes
route.get(
  "/trials/status",
  auth("CUSTOMER"),
  BookingController.trialStatus,
);
route.get(
  "/trials/options",
  auth("CUSTOMER"),
  BookingController.listTrialOptions,
);
route.get(
  "/trials/availability",
  auth("CUSTOMER"),
  validateRequest(trialBookingAvailabilityValidationSchema),
  BookingController.trialAvailability,
);

route.get(
  "/recurring-reminders/mine",
  auth("CUSTOMER"),
  BookingController.listMonthlyReminders,
);

route.post(
  "/recurring-reminders",
  auth("CUSTOMER"),
  validateRequest(createMonthlyBookingReminderValidationSchema),
  BookingController.createMonthlyReminder,
);

route.delete(
  "/recurring-reminders/:id",
  auth("CUSTOMER"),
  BookingController.cancelMonthlyReminder,
);

route.get("/stats", auth(USER_ROLE.admin), BookingController.stats);

route.get("/mine", auth("CUSTOMER"), BookingController.listMine);
route.get(
  "/schedule-offers/mine",
  auth("CUSTOMER"),
  BookingController.listScheduleOffersMine,
);

route.get(
  "/availability",
  auth("CUSTOMER"),
  validateRequest(customerAvailabilityValidationSchema),
  BookingController.availability,
);

route.get("/", auth(USER_ROLE.admin, "CUSTOMER"), BookingController.list);

route.get("/:id", auth(USER_ROLE.admin, "CUSTOMER"), BookingController.getOne);

route.get(
  "/:id/worker-roster",
  auth(USER_ROLE.admin),
  validateRequest(bookingWorkerRosterValidationSchema),
  BookingController.getReplacementWorkerRoster,
);

route.post(
  "/auto-assign",
  auth(USER_ROLE.admin),
  validateRequest(autoAssignBookingsValidationSchema),
  BookingController.autoAssignUnassigned,
);

route.post(
  "/complimentary",
  auth(USER_ROLE.admin),
  validateRequest(createComplimentaryBookingValidationSchema),
  BookingController.createComplimentary,
);

route.post(
  "/trials",
  auth("CUSTOMER"),
  enforceCompanyQuota("bookings"),
  validateRequest(createTrialBookingValidationSchema),
  BookingController.createTrial,
);

route.post(
  "/:id/make-up",
  auth(USER_ROLE.admin),
  validateRequest(grantMembershipWashRecoveryValidationSchema),
  BookingController.grantMembershipWashRecovery,
);

route.post(
  "/batch",
  auth(USER_ROLE.admin, "CUSTOMER"),
  enforceCompanyQuota("bookings"),
  validateRequest(createBookingsBatchValidationSchema),
  BookingController.createBatch,
);

// POST — Admin and customer
route.post(
  "/",
  auth(USER_ROLE.admin, "CUSTOMER"),
  enforceCompanyQuota("bookings"),
  validateRequest(createBookingValidationSchema),
  BookingController.create,
);

// PATCH — Admin only
route.patch(
  "/:id/schedule-offer/response",
  auth("CUSTOMER"),
  validateRequest(respondToBookingScheduleOfferValidationSchema),
  BookingController.respondToScheduleOffer,
);

route.post(
  "/:id/schedule-offer",
  auth(USER_ROLE.admin),
  validateRequest(createBookingScheduleOfferValidationSchema),
  BookingController.createScheduleOffer,
);

route.patch(
  "/:id/status",
  auth(USER_ROLE.admin),
  validateRequest(updateBookingStatusValidationSchema),
  BookingController.changeStatus,
);

route.patch(
  '/:id/customer-no-show-review',
  auth(USER_ROLE.admin),
  validateRequest(customerNoShowReviewValidationSchema),
  BookingController.reviewCustomerNoShow,
);

route.patch(
  '/:id/trial-review',
  auth(USER_ROLE.admin),
  validateRequest(trialEligibilityReviewValidationSchema),
  BookingController.reviewTrialEligibility,
);

// PUT — Admin only
route.patch(
  "/:id",
  auth(USER_ROLE.admin, "CUSTOMER"),
  validateRequest(updateBookingValidationSchema),
  BookingController.update,
);

route.post(
  "/:id/review",
  auth("CUSTOMER"),
  validateRequest(bookingReviewValidationSchema),
  BookingController.submitReview,
);

route.post(
  '/:id/completion-code',
  auth('CUSTOMER'),
  validateRequest(customerCompletionCodeValidationSchema),
  BookingController.requestCustomerCompletionCode,
);

route.post(
  '/:id/satisfaction',
  auth('CUSTOMER'),
  validateRequest(customerSatisfactionValidationSchema),
  BookingController.submitCustomerSatisfaction,
);

route.put(
  "/:id",
  auth(USER_ROLE.admin),
  validateRequest(updateBookingValidationSchema),
  BookingController.update,
);

// DELETE — Admin only
route.delete("/:id", auth(USER_ROLE.admin), BookingController.remove);

// PATCH — Assign worker to booking (Admin only)
route.patch(
  "/assign-worker/range",
  auth(USER_ROLE.admin),
  validateRequest(assignWorkerRangeValidationSchema),
  BookingController.assignWorkerToBookingRange,
);

route.patch(
  "/memberships/:membershipId/assign-worker",
  auth(USER_ROLE.admin),
  validateRequest(assignMembershipWorkerRangeValidationSchema),
  BookingController.assignWorkerToMembershipBookings,
);

route.patch(
  "/:id/assign-worker",
  auth(USER_ROLE.admin),
  validateRequest(assignWorkerValidationSchema),
  BookingController.assignWorker,
);

export const bookingNewRoute = route;
