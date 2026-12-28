export type RelatedEntity =
  | string
  | {
      _id?: string;
      name?: string;
      flatNumber?: string;
      block?: string;
      registrationNumber?: string;
      make?: string;
      model?: string;
      imageUrl?: string;
      city?: string;
      state?: string;
      pincode?: string;
      latitude?: number | null;
      longitude?: number | null;
      email?: string;
      phone?: string;
      address?: string;
      status?: string;
      color?: string;
      carType?: string;
      parkingSlot?: string;
      ownerName?: string;
      ownerPhone?: string;
      ownerEmail?: string;
    };

export type Car = {
  _id: string;
  societyId: RelatedEntity;
  flatId: RelatedEntity;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  registrationNumber: string;
  make: string;
  model: string;
  color: string;
  imageUrl?: string;
  carType: 'Hatchback' | 'Sedan' | 'SUV' | 'MUV' | 'Luxury' | 'Other';
  parkingSlot?: string;
  status: string;
  description?: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  verificationNote?: string;
};

export type Society = {
  _id: string;
  name: string;
  address: string;
  city: string;
  state?: string;
  pincode?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  description?: string;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  verificationNote?: string;
};

export type Flat = {
  _id: string;
  societyId: RelatedEntity;
  flatNumber: string;
  block?: string;
  floorNumber?: number;
  flatType?: string;
  area?: number;
  status: 'Available' | 'Occupied' | 'Maintenance';
  description?: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  verificationNote?: string;
};

export type WashService = {
  _id: string;
  name: string;
  description?: string;
  price: number;
  durationMinutes: number;
  requiresWater?: boolean;
  status: 'Active' | 'Inactive';
};

export type Slot = {
  _id: string;
  date: string;
  startTime: string;
  endTime: string;
  isBooked: 'available' | 'booked' | 'canceled';
  isVirtual?: boolean;
  washServiceId?: RelatedEntity;
};

export type Booking = {
  _id: string;
  societyId: RelatedEntity;
  flatId: RelatedEntity;
  carId: RelatedEntity;
  customerId?: RelatedEntity;
  workerId?: RelatedEntity;
  serviceId?: RelatedEntity;
  complimentaryServiceId?: RelatedEntity;
  slotId?: RelatedEntity;
  bookingDate: string;
  startDate?: string;
  endDate?: string;
  bookingTime: string;
  schedulingPreference?: 'Any' | 'Window' | 'Fixed';
  preferredTimeStart?: string;
  preferredTimeEnd?: string;
  scheduleOffer?: {
    originalBookingDate: string;
    originalBookingTime: string;
    proposedBookingDate: string;
    proposedBookingTime: string;
    reason: string;
    expiresAt: string;
    status: 'Pending' | 'Accepting' | 'Accepted' | 'Declined' | 'Expired';
  };
  bookingKind?: 'Standard' | 'Complimentary' | 'Trial';
  trialTravelFeeSnapshot?: number;
  trialReviewStatus?: 'Pending' | 'RetryAllowed' | 'Consumed';
  trialReviewNote?: string;
  serviceNameSnapshot: string;
  servicePriceSnapshot: number;
  amountPayable: number;
  paymentStatus: string;
  paymentType: string;
  paymentMethod?: 'Stripe' | 'Cash' | 'UPI' | 'Wallet';
  cashCollectionStatus?: 'NotRecorded' | 'Received' | 'NotReceived';
  cashCollectionUpdatedAt?: string | null;
  cashCollectionUpdatedByWorker?: RelatedEntity;
  cashCollectionUpdatedByAdmin?: RelatedEntity;
  membershipId?: string | {
    _id?: string;
    planId?: RelatedEntity;
    planNameSnapshot?: string;
    startDate?: string;
    endDate?: string;
    status?: string;
    paymentStatus?: string;
    includedWashes?: number;
    usedWashes?: number;
    reservedWashes?: number;
  };
  status: 'Pending' | 'Confirmed' | 'InProgress' | 'Completed' | 'Cancelled';
  customerAttendanceStatus?:
    | 'Pending'
    | 'Present'
    | 'NoShowReported'
    | 'NoShowConfirmed';
  customerNoShowReportedAt?: string | null;
  customerNoShowReviewNote?: string;
  assignmentResponseStatus?: 'Pending' | 'Accepted' | 'Declined';
  assignmentResponseDeadline?: string | null;
  workStatus?: 'NotStarted' | 'Working' | 'Paused' | 'Completed';
  currentWorkStartedAt?: string | null;
  vehicleQrVerifiedForWorker?: boolean;
  vehicleQrVerifiedAt?: string | null;
  vehicleQrVerifiedBy?: string | null;
  vehicleQrVerifiedCarId?: string | null;
  totalWorkingSeconds?: number;
  workCompletedAt?: string | null;
  workSessions?: {
    startedAt: string;
    endedAt?: string | null;
    durationSeconds?: number;
  }[];
  beforePhoto?: string;
  afterPhoto?: string;
  cleaningChecklist?: {
    exteriorWash: boolean;
    interiorCleaning: boolean;
    dashboard: boolean;
    tyreDressing: boolean;
    vacuumCleaning: boolean;
  };
  vehicleInspection?: {
    vehicleCategoryMatches: 'Yes' | 'No';
    heavyDirt: 'Yes' | 'No';
    petHairOrStains: 'Yes' | 'No';
    preExistingDamage: 'Yes' | 'No';
    serviceApplicable: 'Yes' | 'No';
    waterAvailable: 'Yes' | 'No';
    electricityAvailable: 'Yes' | 'No';
    additionalServiceRequested: 'Yes' | 'No';
    notes?: string;
  };
  vehicleInspectionCompletedAt?: string | null;
  vehicleInspectionCompletedForWorker?: boolean;
  vehicleInspectionCompletedByWorker?: RelatedEntity;
  workerNotes?: string;
  customerRating?: number;
  customerReview?: string;
  reviewedAt?: string;
  customerSatisfactionStatus?: 'Pending' | 'Satisfied' | 'NeedsFollowUp';
  customerSatisfactionNote?: string;
  customerSatisfactionAt?: string | null;
  remarks?: string;
  workerEtaAt?: string | null;
  workerEtaUpdatedAt?: string | null;
};

export type Membership = {
  _id: string;
  createdAt?: string;
  carId: RelatedEntity;
  flatId: RelatedEntity;
  planId:
    | string
    | (Exclude<RelatedEntity, string> & {
        dailyWashServiceId?: RelatedEntity;
        billingCycle?: string;
      });
  societyId: RelatedEntity;
  dailyWashServiceIdSnapshot?: RelatedEntity | null;
  startDate: string;
  endDate: string;
  totalAmount: number;
  includedWashes: number;
  usedWashes: number;
  reservedWashes: number;
  planNameSnapshot?: string;
  planValidityDays?: number;
  planServicesSnapshot?: string[];
  daysRemaining?: number;
  renewalDueDate?: string;
  renewalDueSoon?: boolean;
  remainingWashes?: number;
  completedWashes?: number;
  scheduledWashes?: number;
  washHistory?: {
    _id: string;
    bookingDate: string;
    bookingTime: string;
    serviceNameSnapshot: string;
    status: string;
    workStatus?: string;
    workCompletedAt?: string | null;
    totalWorkingSeconds?: number;
  }[];
  paymentStatus: 'Pending' | 'Paid' | 'Failed' | 'Refunded';
  paymentMethod?: 'Stripe' | 'Cash' | 'UPI';
  status: 'Pending' | 'Active' | 'Expired' | 'Cancelled';
};

export type MembershipPlan = {
  _id: string;
  name: string;
  description?: string;
  societyId: RelatedEntity;
  price: number;
  includedWashes: number;
  validityDays: number;
  billingCycle: string;
  dailyWashServiceId?: RelatedEntity;
  services: string[];
};

export type MembershipOffer = {
  _id: string;
  title: string;
  planId: RelatedEntity;
  discountType: 'Percentage' | 'Fixed';
  discountValue: number;
  startDate: string;
  endDate: string;
  couponCode?: string;
};

export type WorkerDashboard = {
  assignedBookings: number;
  pendingJobs: number;
  completedJobs: number;
  todayJobs: number;
  recentBookings: Booking[];
};

export type WorkerAttendance = {
  _id: string;
  societyId?: string;
  dateKey: string;
  punchInAt: string;
  punchInSelfie: string;
  punchInLatitude?: number;
  punchInLongitude?: number;
  punchInDistanceMeters?: number;
  punchOutAt?: string | null;
  punchOutSelfie?: string | null;
  punchOutLatitude?: number | null;
  punchOutLongitude?: number | null;
  punchOutDistanceMeters?: number | null;
};
