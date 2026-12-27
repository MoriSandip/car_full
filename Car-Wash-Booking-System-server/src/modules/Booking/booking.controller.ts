import { Request, Response } from "express";
import { Buffer } from "node:buffer";
import httpStatus from "http-status";
import { BookingService } from "./booking.service";
import { BookingReminderService } from "./bookingReminder.service";
import catchAsync from "../../app/utils/catchAsync";
import sendResponse from "../../app/utils/sendResponse";
import config from "../../app/config";
import { timingSafeEqual } from "node:crypto";

const bookingListParams = (req: Request, customerId?: string) => ({
  searchTerm: String(req.query.searchTerm ?? ""),
  page: Number(req.query.page) || 1,
  limit: Number(req.query.limit) || 10,
  status: req.query.status ? String(req.query.status) : undefined,
  paymentType: req.query.paymentType
    ? String(req.query.paymentType)
    : undefined,
  bookingKind: req.query.bookingKind
    ? String(req.query.bookingKind)
    : undefined,
  societyId: req.query.societyId ? String(req.query.societyId) : undefined,
  from: req.query.from ? String(req.query.from) : undefined,
  to: req.query.to ? String(req.query.to) : undefined,
  toExclusive: req.query.toExclusive
    ? String(req.query.toExclusive)
    : undefined,
  selectedDate: req.query.selectedDate
    ? String(req.query.selectedDate)
    : undefined,
  sortBy: req.query.sortBy ? String(req.query.sortBy) : undefined,
  sortOrder: req.query.sortOrder ? String(req.query.sortOrder) : undefined,
  assigned: req.query.assigned ? String(req.query.assigned) : undefined,
  customerId,
});

const create = catchAsync(async (req: Request, res: Response) => {
  const customerId =
    req.user?.role === "CUSTOMER" ? String(req.user.sub) : undefined;
  const result = await BookingService.createBooking({
    ...req.body,
    customerId,
  });
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: "Booking created successfully",
    data: result,
  });
});

const listTrialOptions = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.getTrialBookingOptions(
    String(req.user?.sub ?? ''),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Trial booking options retrieved successfully',
    data: result,
  });
});

const trialStatus = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.getTrialBookingStatus(
    String(req.user?.sub ?? ''),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Trial booking status retrieved successfully',
    data: result,
  });
});

const trialAvailability = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.getTrialBookingAvailability(
    String(req.user?.sub ?? ''),
    String(req.query.carId ?? ''),
    String(req.query.date ?? ''),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Trial booking times retrieved successfully',
    data: result,
  });
});

const createTrial = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.createTrialBooking(
    String(req.user?.sub ?? ''),
    req.body,
  );
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Free trial booking created successfully',
    data: result,
  });
});

const createBatch = catchAsync(async (req: Request, res: Response) => {
  const customerId =
    req.user?.role === "CUSTOMER" ? String(req.user.sub) : undefined;
  const result = await BookingService.createBookingsBatch(
    req.body.bookings,
    customerId,
    res.locals.bookingQuota,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Booking range processed.",
    data: result,
  });
});

const createComplimentary = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.createComplimentaryBooking({
    ...req.body,
    adminId: String(
      req.user?.userId ?? req.user?._id ?? req.user?.id ?? req.user?.sub ?? "",
    ),
  });
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: "Complimentary membership service allocated successfully",
    data: result,
  });
});

const grantMembershipWashRecovery = catchAsync(
  async (req: Request, res: Response) => {
    const adminId = String(
      req.user?.userId ?? req.user?._id ?? req.user?.id ?? req.user?.sub ?? "",
    );
    const result = await BookingService.grantMembershipWashRecovery(
      req.params.id,
      { ...req.body, adminId },
    );
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "Make-up wash scheduled successfully",
      data: result,
    });
  },
);

const autoAssignUnassigned = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.autoAssignUnassignedBookings(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Automatic worker assignment completed.",
    data: result,
  });
});

const list = catchAsync(async (req: Request, res: Response) => {
  const customerId =
    req.user?.role === "CUSTOMER" ? String(req.user.sub) : undefined;
  const result = await BookingService.getBookings(
    bookingListParams(req, customerId),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Bookings retrieved successfully",
    data: result,
  });
});

const listMine = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.getBookings(
    bookingListParams(req, String(req.user.sub)),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Your bookings retrieved successfully",
    data: result,
  });
});

const listScheduleOffersMine = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.getMyScheduleOffers(
    String(req.user.sub),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Schedule requests retrieved successfully",
    data: result,
  });
});

const availability = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.getCustomerAvailableSlots({
    societyId: String(req.query.societyId ?? ""),
    serviceId: String(req.query.serviceId ?? ""),
    from: String(req.query.from ?? ""),
    to: String(req.query.to ?? ""),
  });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Available booking slots retrieved successfully",
    data: result,
  });
});

const stats = catchAsync(async (_req: Request, res: Response) => {
  const result = await BookingService.getBookingStats();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Booking statistics retrieved successfully",
    data: result,
  });
});

const getOne = catchAsync(async (req: Request, res: Response) => {
  const customerId =
    req.user?.role === "CUSTOMER" ? String(req.user.sub) : undefined;
  const result = await BookingService.getBookingById(req.params.id, customerId);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Booking retrieved successfully",
    data: result,
  });
});

const update = catchAsync(async (req: Request, res: Response) => {
  const customerId =
    req.user?.role === "CUSTOMER" ? String(req.user.sub) : undefined;
  const result = await BookingService.updateBooking(
    req.params.id,
    req.body,
    customerId,
    String(req.user?.userId ?? req.user?.sub ?? ''),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Booking updated successfully",
    data: result,
  });
});

const createScheduleOffer = catchAsync(async (req: Request, res: Response) => {
  const adminId = String(
    req.user?.userId ?? req.user?._id ?? req.user?.id ?? req.user?.sub ?? '',
  );
  const result = await BookingService.createBookingScheduleOffer(
    req.params.id,
    adminId,
    req.body,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Alternative schedule offered to the customer.',
    data: result,
  });
});

const respondToScheduleOffer = catchAsync(
  async (req: Request, res: Response) => {
    const result = await BookingService.respondToBookingScheduleOffer(
      req.params.id,
      String(req.user?.sub ?? ''),
      req.body.decision,
    );
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message:
        req.body.decision === 'accept'
          ? 'Alternative schedule accepted.'
          : 'Alternative schedule declined.',
      data: result,
    });
  },
);

const submitReview = catchAsync(async (req: Request, res: Response) => {
  if (req.user?.role !== "CUSTOMER") {
    throw new Error("Only customers can review bookings");
  }
  const result = await BookingService.submitBookingReview(
    req.params.id,
    String(req.user.sub),
    req.body.rating,
    req.body.review,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Booking review submitted successfully",
    data: result,
  });
});

const requestCustomerCompletionCode = catchAsync(
  async (req: Request, res: Response) => {
    const result = await BookingService.requestCustomerCompletionCode(
      req.params.id,
      String(req.user?.sub ?? ''),
    );
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: 'Service completion code generated successfully',
      data: result,
    });
  },
);

const submitCustomerSatisfaction = catchAsync(
  async (req: Request, res: Response) => {
    const result = await BookingService.submitCustomerSatisfaction(
      req.params.id,
      String(req.user?.sub ?? ''),
      req.body.status,
      req.body.note,
    );
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: 'Service satisfaction submitted successfully',
      data: result,
    });
  },
);

const createMonthlyReminder = catchAsync(
  async (req: Request, res: Response) => {
    const result = await BookingReminderService.createMonthlyBookingReminder(
      String(req.user.sub),
      req.body.bookingId,
      req.body.endDate,
    );
    sendResponse(res, {
      statusCode: httpStatus.CREATED,
      success: true,
      message: "Monthly rebooking reminder created successfully",
      data: result,
    });
  },
);

const listMonthlyReminders = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingReminderService.getMonthlyBookingReminders(
    String(req.user.sub),
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Monthly rebooking reminders retrieved successfully",
    data: result,
  });
});

const cancelMonthlyReminder = catchAsync(
  async (req: Request, res: Response) => {
    const result = await BookingReminderService.cancelMonthlyBookingReminder(
      String(req.user.sub),
      req.params.id,
    );
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "Monthly rebooking reminder cancelled successfully",
      data: result,
    });
  },
);

const runScheduledReminders = catchAsync(
  async (req: Request, res: Response) => {
    const secret = config.cron_secret;
    if (!secret) {
      res.status(httpStatus.SERVICE_UNAVAILABLE).json({
        success: false,
        message: "CRON_SECRET is not configured",
      });
      return;
    }

    const expected = Buffer.from(`Bearer ${secret}`);
    const actual = Buffer.from(req.get("authorization") ?? "");
    if (
      expected.length !== actual.length ||
      !timingSafeEqual(expected, actual)
    ) {
      res.status(httpStatus.UNAUTHORIZED).json({
        success: false,
        message: "Unauthorized scheduled reminder request",
      });
      return;
    }

    const result = await BookingReminderService.runDueReminders();
    res
      .status(
        result.failures > 0 ? httpStatus.INTERNAL_SERVER_ERROR : httpStatus.OK,
      )
      .json({
        success: result.failures === 0,
        data: result,
      });
  },
);

const changeStatus = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.changeBookingStatus(
    req.params.id,
    req.body,
    String(req.user?.userId ?? req.user?.sub ?? ''),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Booking status updated successfully",
    data: result,
  });
});

const reviewCustomerNoShow = catchAsync(async (req: Request, res: Response) => {
  const adminId = String(
    req.user?.userId ?? req.user?._id ?? req.user?.id ?? req.user?.sub ?? '',
  );
  const result = await BookingService.reviewCustomerNoShow(
    req.params.id,
    adminId,
    req.body,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Customer no-show report reviewed successfully',
    data: result,
  });
});

const reviewTrialEligibility = catchAsync(
  async (req: Request, res: Response) => {
    const adminId = String(
      req.user?.userId ?? req.user?._id ?? req.user?.id ?? req.user?.sub ?? '',
    );
    const result = await BookingService.reviewTrialEligibility(
      req.params.id,
      adminId,
      req.body,
    );
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message:
        req.body.decision === 'allowRetry'
          ? 'Trial retry allowed.'
          : 'Trial marked as consumed.',
      data: result,
    });
  },
);

const remove = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.deleteBooking(
    req.params.id,
    String(req.user?.userId ?? req.user?.sub ?? ''),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Booking deleted successfully",
    data: result,
  });
});

const assignWorker = catchAsync(async (req: Request, res: Response) => {
  const user = (req as any).user;

  const adminId = user?.userId ?? user?._id ?? user?.id;

  if (!adminId) {
    return sendResponse(res, {
      statusCode: httpStatus.UNAUTHORIZED,
      success: false,
      message: "Authenticated admin ID not found",
      data: null,
    });
  }

  const result = await BookingService.assignWorkerToBooking(
    req.params.id,
    req.body.workerId,
    String(adminId),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Worker assigned successfully",
    data: result,
  });
});

const getReplacementWorkerRoster = catchAsync(
  async (req: Request, res: Response) => {
    const data = await BookingService.getReplacementWorkerRoster(
      req.params.id,
      undefined,
      req.query.crossSociety === 'true',
    );
    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "Worker availability retrieved.",
      data,
    });
  },
);

const assignWorkerToMembershipBookings = catchAsync(
  async (req: Request, res: Response) => {
    const adminId = req.user?.userId ?? req.user?._id ?? req.user?.id;

    if (!adminId) {
      return sendResponse(res, {
        statusCode: httpStatus.UNAUTHORIZED,
        success: false,
        message: "Authenticated admin ID not found",
        data: null,
      });
    }

    const result = await BookingService.assignWorkerToMembershipBookings(
      req.params.membershipId,
      req.body.workerId,
      req.body.startDate,
      req.body.endDate,
      String(adminId),
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: `${result.assignedCount} membership wash(es) assigned; ${result.pauseRequestCount} sent to Pause Task Requests; ${result.unassignedCount} still need worker coverage`,
      data: result,
    });
  },
);

const assignWorkerToBookingRange = catchAsync(
  async (req: Request, res: Response) => {
    const adminId = req.user?.userId ?? req.user?._id ?? req.user?.id;

    if (!adminId) {
      return sendResponse(res, {
        statusCode: httpStatus.UNAUTHORIZED,
        success: false,
        message: "Authenticated admin ID not found",
        data: null,
      });
    }

    const result = await BookingService.assignWorkerToBookingRange(
      req.body.bookingIds,
      req.body.workerId,
      req.body.startDate,
      req.body.endDate,
      String(adminId),
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: `${result.assignedCount} booking(s) assigned; ${result.pauseRequestCount} sent to Pause Task Requests; ${result.failedCount} failed`,
      data: result,
    });
  },
);

const unassignWorkerFromMembershipBookings = catchAsync(
  async (req: Request, res: Response) => {
    const result = await BookingService.unassignWorkerFromMembershipBookings(
      req.params.membershipId,
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: `Worker removed from membership; ${result.unassignedCount} upcoming wash(es) unassigned`,
      data: result,
    });
  },
);

const unassignWorker = catchAsync(async (req: Request, res: Response) => {
  const result = await BookingService.unassignWorkerFromBooking(req.params.id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Worker unassigned successfully",
    data: result,
  });
});

export const BookingController = {
  create,
  listTrialOptions,
  trialStatus,
  trialAvailability,
  createTrial,
  createBatch,
  createComplimentary,
  grantMembershipWashRecovery,
  autoAssignUnassigned,
  list,
  listMine,
  listScheduleOffersMine,
  availability,
  stats,
  getOne,
  update,
  createScheduleOffer,
  respondToScheduleOffer,
  submitReview,
  requestCustomerCompletionCode,
  submitCustomerSatisfaction,
  createMonthlyReminder,
  listMonthlyReminders,
  cancelMonthlyReminder,
  runScheduledReminders,
  changeStatus,
  reviewCustomerNoShow,
  reviewTrialEligibility,
  remove,
  assignWorker,
  getReplacementWorkerRoster,
  assignWorkerToBookingRange,
  assignWorkerToMembershipBookings,
  unassignWorkerFromMembershipBookings,
  unassignWorker,
};
