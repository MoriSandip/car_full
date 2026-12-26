
import express from 'express';
import auth from '../../app/middlewares/auth';
import validateRequest from '../../app/middlewares/validateRequest';
import { WorkerControllers } from './worker.controller';
import { WorkerValidation } from './worker.validation';
import { enforceCompanyQuota } from '../../app/middlewares/companyQuota';
import { AttendanceControllers } from '../Attendance/attendance.controller';
import { AttendanceValidation } from '../Attendance/attendance.validation';
import loginRateLimiter from '../../app/middlewares/loginRateLimiter';
import { LeavePayrollControllers } from './leavePayroll.controller';
import { WorkerShiftController } from './workerShift.controller';
import {
  listWorkerShiftsValidation,
  updateWorkerShiftValidation,
  workerShiftIdValidation,
  workerShiftRangeValidation,
  workerShiftValidation,
} from './workerShift.validation';
import {
  createLeaveValidation,
  generatePayrollValidation,
  leaveListQueryValidation,
  leaveIdValidation,
  payrollListQueryValidation,
  reviewLeaveValidation,
  reassignPauseTaskValidation,
  updatePayrollValidation,
} from './leavePayroll.validation';

const router = express.Router();

// Public worker login
router.post(
  '/login',
  loginRateLimiter,
  validateRequest(WorkerValidation.workerLoginValidationSchema),
  WorkerControllers.workerLogin,
);

// Worker dashboard — must come before /:id
router.get(
  '/dashboard',
  auth('WORKER'),
  WorkerControllers.getWorkerDashboard,
);
router.get(
  '/assigned-bookings',
  auth('WORKER'),
  WorkerControllers.getAssignedBookings,
);
router.post(
  '/assigned-bookings/:id/assignment-response',
  auth('WORKER'),
  validateRequest(WorkerValidation.assignmentResponseValidationSchema),
  WorkerControllers.respondToAssignedBooking,
);
router.get(
  '/cash-transactions',
  auth('WORKER'),
  validateRequest(WorkerValidation.cashTransactionListValidationSchema),
  WorkerControllers.getMyCashTransactions,
);
router.get(
  '/me',
  auth('WORKER'),
  WorkerControllers.getMyProfile,
);
router.patch(
  '/me',
  auth('WORKER'),
  validateRequest(WorkerValidation.updateMyProfileValidationSchema),
  WorkerControllers.updateMyProfile,
);
router.patch(
  "/assigned-bookings/:id/work-action",
  auth("WORKER"),
  validateRequest(WorkerValidation.workActionValidationSchema),
  WorkerControllers.updateAssignedBookingWork,
);
router.post(
  '/assigned-bookings/:id/verify-vehicle',
  auth('WORKER'),
  validateRequest(WorkerValidation.verifyAssignedVehicleQrValidationSchema),
  WorkerControllers.verifyAssignedVehicleQr,
);
router.post(
  '/assigned-bookings/:id/customer-no-show',
  auth('WORKER'),
  validateRequest(WorkerValidation.reportCustomerNoShowValidationSchema),
  WorkerControllers.reportCustomerNoShow,
);
router.patch(
  '/assigned-bookings/:id/eta',
  auth('WORKER'),
  validateRequest(WorkerValidation.updateAssignedBookingEtaValidationSchema),
  WorkerControllers.updateAssignedBookingEta,
);
router.patch(
  '/assigned-bookings/:id/progress',
  auth('WORKER'),
  validateRequest(WorkerValidation.cleaningProgressValidationSchema),
  WorkerControllers.updateAssignedBookingProgress,
);

router.get('/attendance/me', auth('WORKER'), AttendanceControllers.getMyAttendance);
router.get(
  '/attendance/my-history',
  auth('WORKER'),
  AttendanceControllers.getMyAttendanceHistory,
);
router.post(
  '/attendance/punch-in',
  auth('WORKER'),
  validateRequest(AttendanceValidation.punchValidationSchema),
  AttendanceControllers.punchIn,
);
router.post(
  '/attendance/punch-out',
  auth('WORKER'),
  validateRequest(AttendanceValidation.punchValidationSchema),
  AttendanceControllers.punchOut,
);
router.get('/attendance', auth('admin'), AttendanceControllers.getDailyReport);
router.get('/shifts/mine', auth('WORKER'), WorkerShiftController.getMyShift);
router.get(
  '/shifts',
  auth('admin'),
  validateRequest(listWorkerShiftsValidation),
  WorkerShiftController.listShifts,
);
router.post(
  '/shifts/range',
  auth('admin'),
  validateRequest(workerShiftRangeValidation),
  WorkerShiftController.createShiftsInRange,
);
router.post(
  '/shifts',
  auth('admin'),
  validateRequest(workerShiftValidation),
  WorkerShiftController.createShift,
);
router.patch(
  '/shifts/:id',
  auth('admin'),
  validateRequest(updateWorkerShiftValidation),
  WorkerShiftController.updateShift,
);
router.delete(
  '/shifts/:id',
  auth('admin'),
  validateRequest(workerShiftIdValidation),
  WorkerShiftController.deleteShift,
);
router.get('/leaves/mine', auth('WORKER'), LeavePayrollControllers.getLeaves);
router.post(
  '/leaves',
  auth('WORKER'),
  validateRequest(createLeaveValidation),
  LeavePayrollControllers.createLeave,
);
router.delete(
  '/leaves/:id',
  auth('WORKER'),
  validateRequest(leaveIdValidation),
  LeavePayrollControllers.cancelLeave,
);
router.get(
  '/leaves',
  auth('admin'),
  validateRequest(leaveListQueryValidation),
  LeavePayrollControllers.getLeaves,
);
router.get(
  '/leaves/:id/available-workers',
  auth('admin'),
  validateRequest(leaveIdValidation),
  LeavePayrollControllers.getPauseTaskWorkerRoster,
);
router.patch(
  '/leaves/:id/reassign',
  auth('admin'),
  validateRequest(reassignPauseTaskValidation),
  LeavePayrollControllers.reassignApprovedPauseTask,
);
router.patch(
  '/leaves/:id/review',
  auth('admin'),
  validateRequest(reviewLeaveValidation),
  LeavePayrollControllers.reviewLeave,
);
router.get('/payroll/mine', auth('WORKER'), LeavePayrollControllers.getPayroll);
router.get(
  '/payroll',
  auth('admin'),
  validateRequest(payrollListQueryValidation),
  LeavePayrollControllers.getPayroll,
);
router.post(
  '/payroll/generate',
  auth('admin'),
  validateRequest(generatePayrollValidation),
  LeavePayrollControllers.generatePayroll,
);
router.patch(
  '/payroll/:id',
  auth('admin'),
  validateRequest(updatePayrollValidation),
  LeavePayrollControllers.updatePayroll,
);

// Admin-only worker management
router.post(
  '/',
  auth('admin'),
  enforceCompanyQuota('workers'),
  validateRequest(WorkerValidation.createWorkerValidationSchema),
  WorkerControllers.createWorker,
);

router.get('/', auth('admin'), WorkerControllers.getAllWorkers);

router.get('/stats', auth('admin'), WorkerControllers.getWorkerStats);

router.get('/:id', auth('admin'), WorkerControllers.getSingleWorker);

router.post(
  '/:id/verification',
  auth('admin'),
  validateRequest(WorkerValidation.verifyWorkerIdentityValidationSchema),
  WorkerControllers.verifyWorkerIdentity,
);

router.patch(
  '/:id',
  auth('admin'),
  enforceCompanyQuota('workers'),
  validateRequest(WorkerValidation.updateWorkerValidationSchema),
  WorkerControllers.updateWorker,
);

router.delete('/:id', auth('admin'), WorkerControllers.deleteWorker);

 
export const workerRoutes = router;
