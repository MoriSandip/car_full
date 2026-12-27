import { Types } from 'mongoose';

export type TBookingPaymentType = 'Membership' | 'Individual';
export type TBookingKind = 'Standard' | 'Complimentary' | 'Trial';
export type TTrialReviewStatus = 'Pending' | 'RetryAllowed' | 'Consumed';

export interface IWorkSession {
  startedAt: Date;
  endedAt: Date | null;
  durationSeconds: number;
  latitude?: number;
  longitude?: number;
}

export interface ICleaningChecklist {
  exteriorWash: boolean;
  interiorCleaning: boolean;
  dashboard: boolean;
  tyreDressing: boolean;
  vacuumCleaning: boolean;
}

export type TVehicleInspectionAnswer = 'Yes' | 'No';

export interface IVehicleInspection {
  vehicleCategoryMatches: TVehicleInspectionAnswer;
  heavyDirt: TVehicleInspectionAnswer;
  petHairOrStains: TVehicleInspectionAnswer;
  preExistingDamage: TVehicleInspectionAnswer;
  serviceApplicable: TVehicleInspectionAnswer;
  waterAvailable: TVehicleInspectionAnswer;
  electricityAvailable: TVehicleInspectionAnswer;
  additionalServiceRequested: TVehicleInspectionAnswer;
  notes?: string;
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

export type TScheduleOfferStatus =
  | 'Pending'
  | 'Accepting'
  | 'Accepted'
  | 'Declined'
  | 'Expired';

export interface IScheduleOffer {
  originalBookingDate: Date;
  originalBookingTime: string;
  proposedBookingDate: Date;
  proposedBookingTime: string;
  reason: string;
  offeredBy: Types.ObjectId | string;
  offeredAt: Date;
  expiresAt: Date;
  status: TScheduleOfferStatus;
  respondedAt?: Date | null;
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
export type TCashSettlementStatus = 'Verified' | 'Disputed';
export type TAssignmentResponseStatus = 'Pending' | 'Accepted' | 'Declined';
export type TCustomerAttendanceStatus =
  | 'Pending'
  | 'Present'
  | 'NoShowReported'
  | 'NoShowConfirmed';

export interface IBooking {
  createdAt?: Date;
  updatedAt?: Date;
  customerId?: Types.ObjectId | string;
  societyId: any;
  flatId: any;
  carId: any;
  serviceId?: any;
  complimentaryServiceId?: Types.ObjectId | string;
  slotId?: Types.ObjectId | string;
  membershipId?: Types.ObjectId | string;
  complimentaryAllocatedBy?: Types.ObjectId | string;
  complimentaryAllocatedAt?: Date | null;
  trialTravelFeeSnapshot?: number;
  trialReviewStatus?: TTrialReviewStatus;
  trialReviewedAt?: Date | null;
  trialReviewedBy?: Types.ObjectId | null;
  trialReviewNote?: string;
  serviceRecoveryHistory?: IServiceRecoveryRecord[];

  bookingDate: Date;
  startDate?: Date;
  endDate?: Date;
  bookingTime: string;
  schedulingPreference?: 'Any' | 'Window' | 'Fixed';
  preferredTimeStart?: string;
  preferredTimeEnd?: string;
  scheduleOffer?: IScheduleOffer;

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
  cashCollectionReportedStatus?: TCashCollectionStatus;
  cashCollectionReportedAt?: Date | null;
  cashCollectionReportedByWorker?: Types.ObjectId | null;
  cashSettlementStatus?: TCashSettlementStatus;
  cashSettlementUpdatedAt?: Date | null;
  cashSettlementUpdatedBy?: Types.ObjectId | null;
  cashSettlementReference?: string;
  cashSettlementNote?: string;
  cashSettlementHistory?: Array<{
    status: TCashSettlementStatus;
    actorId: Types.ObjectId;
    note: string;
    reference?: string;
    createdAt: Date;
  }>;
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
  vehicleInspection?: IVehicleInspection;
  vehicleInspectionCompletedAt?: Date | null;
  vehicleInspectionCompletedByWorker?: Types.ObjectId | null;
  workerEtaAt?: Date | null;
  workerEtaUpdatedAt?: Date | null;
  workerEtaUpdatedBy?: Types.ObjectId | null;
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
  customerSatisfactionStatus?: 'Pending' | 'Satisfied' | 'NeedsFollowUp';
  customerSatisfactionNote?: string;
  customerSatisfactionAt?: Date | null;
  completionOtpHash?: string;
  completionOtpExpiresAt?: Date | null;
  completionOtpIssuedAt?: Date | null;
  completionOtpAttempts?: number;
}
