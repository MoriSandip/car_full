import { Schema, model } from 'mongoose';
import { applyTenantScope } from '../../app/tenancy/tenantContext';
import { IBooking } from './booking.interface';

const bookingSchema = new Schema<IBooking>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      index: true,
    },
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
      required: true,
    },
    flatId: {
      type: Schema.Types.ObjectId,
      ref: 'Flat',
      required: true,
    },
    carId: {
      type: Schema.Types.ObjectId,
      ref: 'Car',
      required: true,
    },
    serviceId: {
      type: Schema.Types.ObjectId,
      ref: 'WashService',
    },
    complimentaryServiceId: {
      type: Schema.Types.ObjectId,
      ref: 'ComplimentaryWashService',
      default: null,
    },
    slotId: {
      type: Schema.Types.ObjectId,
      ref: 'Slot',
    },
    membershipId: {
      type: Schema.Types.ObjectId,
      ref: 'Membership',
    },
    complimentaryAllocatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    complimentaryAllocatedAt: {
      type: Date,
      default: null,
    },
    serviceRecoveryHistory: {
      type: [
        {
          originalBookingDate: { type: Date, required: true },
          originalBookingTime: {
            type: String,
            required: true,
            match: /^([01]\d|2[0-3]):[0-5]\d$/,
          },
          recoveryBookingDate: { type: Date, required: true },
          recoveryBookingTime: {
            type: String,
            required: true,
            match: /^([01]\d|2[0-3]):[0-5]\d$/,
          },
          reason: { type: String, required: true, trim: true, maxlength: 500 },
          grantedBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          grantedAt: { type: Date, required: true },
          membershipExtendedUntil: { type: Date, default: null },
        },
      ],
      default: [],
    },

    bookingDate: {
      type: Date,
      required: true,
    },
    startDate: {
      type: Date,
    },
    endDate: {
      type: Date,
    },
    bookingTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    schedulingPreference: {
      type: String,
      enum: ['Any', 'Window', 'Fixed'],
    },
    preferredTimeStart: {
      type: String,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    preferredTimeEnd: {
      type: String,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    scheduleOffer: {
      type: new Schema(
        {
          originalBookingDate: { type: Date, required: true },
          originalBookingTime: {
            type: String,
            required: true,
            match: /^([01]\d|2[0-3]):[0-5]\d$/,
          },
          proposedBookingDate: { type: Date, required: true },
          proposedBookingTime: {
            type: String,
            required: true,
            match: /^([01]\d|2[0-3]):[0-5]\d$/,
          },
          reason: { type: String, trim: true, maxlength: 500, required: true },
          offeredBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
          },
          offeredAt: { type: Date, required: true },
          expiresAt: { type: Date, required: true },
          status: {
            type: String,
            enum: ['Pending', 'Accepting', 'Accepted', 'Declined', 'Expired'],
            required: true,
          },
          respondedAt: { type: Date, default: null },
        },
        { _id: false },
      ),
      default: undefined,
    },

    paymentType: {
      type: String,
      enum: ['Membership', 'Individual'],
      required: true,
    },
    bookingKind: {
      type: String,
      enum: ['Standard', 'Complimentary', 'Trial'],
      default: 'Standard',
      index: true,
    },
    serviceNameSnapshot: {
      type: String,
      required: true,
    },
    servicePriceSnapshot: {
      type: Number,
      required: true,
    },
    serviceDurationSnapshot: {
      type: Number,
      min: 1,
    },
    amountPayable: {
      type: Number,
      required: true,
      min: 0,
    },
    trialTravelFeeSnapshot: {
      type: Number,
      min: 0,
    },
    trialReviewStatus: {
      type: String,
      enum: ['Pending', 'RetryAllowed', 'Consumed'],
    },
    trialReviewedAt: {
      type: Date,
      default: null,
    },
    trialReviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    trialReviewNote: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    paymentStatus: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
      default: 'Pending',
    },
    paymentMethod: {
      type: String,
      enum: ['Stripe', 'Cash', 'UPI', 'Wallet'],
    },
    paymentReference: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    cashCollectionStatus: {
      type: String,
      enum: ['NotRecorded', 'Received', 'NotReceived'],
    },
    cashCollectionUpdatedAt: {
      type: Date,
      default: null,
    },
    cashCollectionUpdatedByWorker: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
    },
    cashCollectionUpdatedByAdmin: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cashCollectionReportedStatus: {
      type: String,
      enum: ['NotRecorded', 'Received', 'NotReceived'],
    },
    cashCollectionReportedAt: {
      type: Date,
      default: null,
    },
    cashCollectionReportedByWorker: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
    },
    cashSettlementStatus: {
      type: String,
      enum: ['Verified', 'Disputed'],
    },
    cashSettlementUpdatedAt: {
      type: Date,
      default: null,
    },
    cashSettlementUpdatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cashSettlementReference: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    cashSettlementNote: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    cashSettlementHistory: [
      {
        status: {
          type: String,
          enum: ['Verified', 'Disputed'],
          required: true,
        },
        actorId: {
          type: Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
        note: { type: String, trim: true, maxlength: 500, required: true },
        reference: { type: String, trim: true, maxlength: 120 },
        createdAt: { type: Date, required: true },
      },
    ],
    status: {
      type: String,
      enum: ['Pending', 'Confirmed', 'InProgress', 'Completed', 'Cancelled'],
      default: 'Pending',
    },
    remarks: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    workerId: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignmentSource: {
      type: String,
      enum: ['Manual', 'Automatic'],
      default: null,
    },
    assignmentResponseStatus: {
      type: String,
      enum: ['Pending', 'Accepted', 'Declined'],
      default: null,
    },
    assignmentResponseDeadline: {
      type: Date,
      default: null,
    },
    assignmentRespondedAt: {
      type: Date,
      default: null,
    },
    declinedWorkerIds: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Worker' }],
      default: [],
    },

    workStatus: {
      type: String,
      enum: ['NotStarted', 'Working', 'Paused', 'Completed'],
      default: 'NotStarted',
    },
    currentWorkStartedAt: {
      type: Date,
      default: null,
    },
    workSessions: [
      {
        startedAt: {
          type: Date,
          required: true,
        },
        endedAt: {
          type: Date,
          default: null,
        },
        durationSeconds: {
          type: Number,
          default: 0,
          min: 0,
        },
        latitude: { type: Number, min: -90, max: 90, default: null },
        longitude: { type: Number, min: -180, max: 180, default: null },
      },
    ],
    totalWorkingSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    workCompletedAt: {
      type: Date,
      default: null,
    },
    beforePhoto: { type: String, default: '' },
    afterPhoto: { type: String, default: '' },
    cleaningChecklist: {
      exteriorWash: { type: Boolean, default: false },
      interiorCleaning: { type: Boolean, default: false },
      dashboard: { type: Boolean, default: false },
      tyreDressing: { type: Boolean, default: false },
      vacuumCleaning: { type: Boolean, default: false },
    },
    vehicleInspection: {
      type: new Schema(
        {
          vehicleCategoryMatches: { type: String, enum: ['Yes', 'No'], required: true },
          heavyDirt: { type: String, enum: ['Yes', 'No'], required: true },
          petHairOrStains: { type: String, enum: ['Yes', 'No'], required: true },
          preExistingDamage: { type: String, enum: ['Yes', 'No'], required: true },
          serviceApplicable: { type: String, enum: ['Yes', 'No'], required: true },
          waterAvailable: { type: String, enum: ['Yes', 'No'], required: true },
          electricityAvailable: { type: String, enum: ['Yes', 'No'], required: true },
          additionalServiceRequested: { type: String, enum: ['Yes', 'No'], required: true },
          notes: { type: String, trim: true, maxlength: 1000, default: '' },
        },
        { _id: false },
      ),
      default: undefined,
    },
    vehicleInspectionCompletedAt: { type: Date, default: null },
    vehicleInspectionCompletedByWorker: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
    },
    workerEtaAt: { type: Date, default: null },
    workerEtaUpdatedAt: { type: Date, default: null },
    workerEtaUpdatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
    },
    workerNotes: { type: String, trim: true, maxlength: 1000, default: '' },
    vehicleQrVerifiedAt: { type: Date, default: null },
    vehicleQrVerifiedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
    },
    vehicleQrVerifiedCarId: {
      type: Schema.Types.ObjectId,
      ref: 'Car',
      default: null,
    },
    customerAttendanceStatus: {
      type: String,
      enum: ['Pending', 'Present', 'NoShowReported', 'NoShowConfirmed'],
      default: 'Pending',
      index: true,
    },
    customerNoShowReportedAt: { type: Date, default: null },
    customerNoShowReportedByWorker: {
      type: Schema.Types.ObjectId,
      ref: 'Worker',
      default: null,
    },
    customerNoShowReviewedAt: { type: Date, default: null },
    customerNoShowReviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    customerNoShowReviewNote: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    reminder24hSentAt: { type: Date, default: null },
    reminder24hClaimedAt: { type: Date, default: null },
    customerRating: { type: Number, min: 1, max: 5 },
    customerReview: { type: String, trim: true, maxlength: 1000, default: '' },
    reviewedAt: { type: Date },
    customerSatisfactionStatus: {
      type: String,
      enum: ['Pending', 'Satisfied', 'NeedsFollowUp'],
      default: 'Pending',
    },
    customerSatisfactionNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    customerSatisfactionAt: { type: Date, default: null },
    completionOtpHash: { type: String, select: false, default: undefined },
    completionOtpExpiresAt: {
      type: Date,
      select: false,
      default: undefined,
    },
    completionOtpIssuedAt: {
      type: Date,
      select: false,
      default: undefined,
    },
    completionOtpAttempts: {
      type: Number,
      select: false,
      default: 0,
    },
  },
  { timestamps: true },
);

bookingSchema.pre('validate', function () {
  if (this.bookingKind === 'Complimentary') {
    if (!this.complimentaryServiceId && !this.serviceId) {
      this.invalidate(
        'complimentaryServiceId',
        'A complimentary booking must have a free wash service.',
      );
    }
    return;
  }

  if (!this.serviceId) {
    this.invalidate('serviceId', 'A booking must have a wash service.');
  }
});

bookingSchema.index({ bookingDate: 1, bookingTime: 1, status: 1 });
bookingSchema.index({ carId: 1, bookingDate: 1 });
bookingSchema.index({ societyId: 1, isDeleted: 1 });
bookingSchema.index({ customerId: 1, isDeleted: 1 });
bookingSchema.index({
  workerId: 1,
  bookingDate: 1,
  status: 1,
  isDeleted: 1,
});
bookingSchema.index({
  bookingDate: 1,
  status: 1,
  reminder24hSentAt: 1,
});
bookingSchema.index({
  assignmentResponseStatus: 1,
  assignmentResponseDeadline: 1,
  status: 1,
  workStatus: 1,
});

applyTenantScope(bookingSchema);

const Booking = model<IBooking>('NewBooking', bookingSchema);

export default Booking;
