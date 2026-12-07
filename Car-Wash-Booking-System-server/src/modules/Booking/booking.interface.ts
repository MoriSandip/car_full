import { Types } from 'mongoose';

export type TBookingPaymentType = 'Membership' | 'Individual';
export type TBookingKind = 'Standard' | 'Complimentary';

export interface IWorkSession {
  startedAt: Date;
  endedAt: Date | null;
  durationSeconds: number;
}

export interface ICleaningChecklist {
  exteriorWash: boolean;
  interiorCleaning: boolean;
  dashboard: boolean;
  tyreDressing: boolean;
  vacuumCleaning: boolean;
}

export interface IServiceRecoveryRecord {
  originalBookingDate: Date;
  originalBookingTime: string;
  recoveryBookingDate: Date;
  recoveryBookingTime: string;
  reason: string;
  grantedBy: Types.ObjectId | string;
  grantedAt: Date;
  membershipExtendedUntil?: Date | null;
}

export type TWorkStatus = 'NotStarted' | 'Working' | 'Paused' | 'Completed';

export type TBookingStatus =
  | 'Pending'
  | 'Confirmed'
  | 'InProgress'
  | 'Completed'
  | 'Cancelled';

export type TBookingPaymentStatus = 'Pending' | 'Paid' | 'Failed' | 'Refunded';
export type TBookingPaymentMethod = 'Stripe' | 'Cash' | 'UPI' | 'Wallet';
export type TCashCollectionStatus = 'NotRecorded' | 'Received' | 'NotReceived';
export type TAssignmentResponseStatus = 'Pending' | 'Accepted' | 'Declined';
export type TCustomerAttendanceStatus =
  | 'Pending'
  | 'Present'
  | 'NoShowReported'
  | 'NoShowConfirmed';

export interface IBooking {
  customerId?: Types.ObjectId | string;
  societyId: any;
  flatId: any;
  carId: any;
  serviceId: any;
  slotId?: Types.ObjectId | string;
  membershipId?: Types.ObjectId | string;
  complimentaryAllocatedBy?: Types.ObjectId | string;
  complimentaryAllocatedAt?: Date | null;
  serviceRecoveryHistory?: IServiceRecoveryRecord[];

  bookingDate: Date;
  bookingTime: string;

  paymentType: TBookingPaymentType;
  bookingKind?: TBookingKind;
  serviceNameSnapshot: string;
  servicePriceSnapshot: number;
  serviceDurationSnapshot?: number;
  amountPayable: number;

  paymentStatus: TBookingPaymentStatus;
  paymentMethod?: TBookingPaymentMethod;
  paymentReference?: string;
  cashCollectionStatus?: TCashCollectionStatus;
  cashCollectionUpdatedAt?: Date | null;
  cashCollectionUpdatedByWorker?: Types.ObjectId | null;
  cashCollectionUpdatedByAdmin?: Types.ObjectId | null;
  status: TBookingStatus;
  remarks?: string;
  isDeleted?: boolean;

  // NEW: Worker assignment
  workerId?: any | null;
  assignedAt?: Date | null;
  assignedBy?: any | null;
  assignmentSource?: 'Manual' | 'Automatic';
  assignmentResponseStatus?: TAssignmentResponseStatus;
  assignmentResponseDeadline?: Date | null;
  assignmentRespondedAt?: Date | null;
  declinedWorkerIds?: Array<Types.ObjectId | string>;
  workStatus: TWorkStatus;
  currentWorkStartedAt: Date | null;
  workSessions: IWorkSession[];
  totalWorkingSeconds: number;
  workCompletedAt: Date | null;
  beforePhoto?: string;
  afterPhoto?: string;
  cleaningChecklist?: ICleaningChecklist;
  workerNotes?: string;
  vehicleQrVerifiedAt?: Date | null;
  vehicleQrVerifiedBy?: Types.ObjectId | null;
  vehicleQrVerifiedCarId?: Types.ObjectId | null;
  customerAttendanceStatus?: TCustomerAttendanceStatus;
  customerNoShowReportedAt?: Date | null;
  customerNoShowReportedByWorker?: Types.ObjectId | null;
  customerNoShowReviewedAt?: Date | null;
  customerNoShowReviewedBy?: Types.ObjectId | null;
  customerNoShowReviewNote?: string;
  reminder24hSentAt?: Date | null;
  reminder24hClaimedAt?: Date | null;
  customerRating?: number;
  customerReview?: string;
  reviewedAt?: Date;
}
