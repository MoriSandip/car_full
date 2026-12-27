import { api } from './api';
import type { AppUser } from './auth.slice';
import type {
  Booking,
  Car,
  Flat,
  Society,
  WashService,
  Slot,
  Membership,
  MembershipOffer,
  MembershipPlan,
} from './types';

type ListEnvelope<T> = {
  success: boolean;
  data: T[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPage: number;
    adminUpdates?: number;
    unread?: number;
  };
};
type ApiEnvelope<T> = {
  success: boolean;
  data: T;
};

type RawListResponse<T> = {
  success: boolean;
  data?:
    | T[]
    | {
        data?: T[];
        result?: T[];
        results?: T[];
        docs?: T[];
        items?: T[];
        meta?: ListEnvelope<T>['meta'];
      };
  meta?: ListEnvelope<T>['meta'];
};

export type CustomerSupportMessage = {
  _id: string;
  senderRole: 'CUSTOMER' | 'ADMIN';
  senderId: string | { name?: string };
  message: string;
  createdAt: string;
};

export type CustomerPromotion = {
  _id: string;
  title: string;
  description?: string;
  imageUrl?: string;
  kind?: 'Offer' | 'Advertisement';
  startDate: string;
  endDate: string;
  discountType?: 'Percentage' | 'Fixed';
  discountValue?: number;
  planId?: string | {name?: string; price?: number};
};

export type CustomerSupportTicket = {
  _id: string;
  ticketNo: string;
  bookingId:
    | string
    | {
        _id: string;
        bookingDate?: string;
        bookingTime?: string;
        serviceNameSnapshot?: string;
        beforePhoto?: string;
        afterPhoto?: string;
        carId?:
          | string
          | { registrationNumber?: string; make?: string; model?: string };
      }
    | null;
  category:
    | 'Booking'
    | 'Booking modification'
    | 'Location change'
    | 'Add-on billing'
    | 'Customer availability'
    | 'Payment'
    | 'Service quality'
    | 'Damage claim'
    | 'Re-service'
    | 'Membership'
    | 'Other';
  subject: string;
  status: 'Open' | 'InProgress' | 'Resolved' | 'Closed';
  priority: 'Low' | 'Normal' | 'High';
  messages: CustomerSupportMessage[];
  evidenceUrls?: string[];
  lastMessageAt: string;
  lastCustomerMessageAt?: string;
  adminLastViewedAt?: string | null;
  customerLastViewedAt?: string | null;
  lastAdminActivityAt?: string | null;
  isNewForAdmin?: boolean;
  resolvedAt?: string | null;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CustomerAppSettings = {
  general: {
    appName: string;
    supportEmail: string;
    supportPhone: string;
  };
  booking: {
    allowSameDayBookings: boolean;
    maxAdvanceDays: number;
    cancellationCutoffHours: number;
    reschedulingCutoffHours: number;
  };
  operations: {
    bookingSuspended: boolean;
    suspensionReason: string;
    weatherPause: boolean;
    weatherMessage: string;
    waterAvailable: boolean;
    equipmentAvailable: boolean;
  };
};

export type CustomerPaymentTransaction = {
  _id: string;
  bookingId?: {
    _id: string;
    bookingDate: string;
    bookingTime: string;
    serviceNameSnapshot: string;
    status: string;
    paymentType?: string;
  };
  membershipId?: {
    _id: string;
    startDate: string;
    endDate: string;
    status: string;
  };
  amount: number;
  refundedAmount?: number;
  purpose?: 'Booking' | 'Membership' | 'WalletRecharge';
  provider: 'Stripe' | 'Cash' | 'UPI' | 'Wallet';
  status: 'Pending' | 'Paid' | 'Failed' | 'Refunded';
  refundRequestStatus?: 'Pending' | 'Approved' | 'Rejected';
  refundRequestReason?: string;
  refundRequestDecisionReason?: string;
  reference?: string;
  recordedByWorker?: { name?: string };
  createdAt: string;
};

export type CustomerPaymentHistory = {
  success: boolean;
  data: CustomerPaymentTransaction[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    summary?: {
      paidAmount: number;
      pendingAmount: number;
      cashPaidAmount: number;
      onlinePaidAmount: number;
    };
  };
};

export type CustomerWalletTransaction = {
  _id: string;
  type:
    | 'Recharge'
    | 'BookingPayment'
    | 'ReferralReward'
    | 'LoyaltyEarn'
    | 'LoyaltyRedemption'
    | 'Refund';
  balanceChange: number;
  pointsChange: number;
  balanceAfter: number;
  pointsAfter: number;
  description: string;
  createdAt: string;
};

export type CustomerWallet = {
  balance: number;
  loyaltyPoints: number;
  transactions: CustomerWalletTransaction[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};

const normalizeList = <T>(response: RawListResponse<T>): ListEnvelope<T> => {
  if (Array.isArray(response.data)) {
    return {
      success: response.success,
      data: response.data,
      meta: response.meta,
    };
  }
  const nested = response.data;
  const rows =
    nested?.data ??
    nested?.result ??
    nested?.results ??
    nested?.docs ??
    nested?.items ??
    [];
  return {
    success: response.success,
    data: rows,
    meta: response.meta ?? nested?.meta,
  };
};

export type CustomerBookingPayload = {
  societyId: string;
  flatId: string;
  carId: string;
  serviceId: string;
  slotId?: string;
  bookingDate: string;
  startDate?: string;
  endDate?: string;
  bookingTime?: string;
  schedulingPreference?: 'Any' | 'Window' | 'Fixed';
  preferredTimeStart?: string;
  preferredTimeEnd?: string;
  paymentType: 'Individual' | 'Membership';
  paymentMethod?: 'Stripe' | 'Cash';
  membershipId?: string;
  remarks?: string;
};

export type FreeTrialSocietyOption = {
  societyId: string;
  societyName: string;
  trialAvailable: boolean;
  unavailableReason?: string;
  travelFee: number | null;
  trialWashService: {
    _id: string;
    name: string;
    durationMinutes: number;
    requiresWater?: boolean;
  } | null;
  cars: Array<{
    _id: string;
    flatId: string;
    registrationNumber: string;
    make?: string;
    model?: string;
    eligible: boolean;
    unavailableReason?: string;
  }>;
};

export type CustomerBookingBatchResult = {
  created: Booking[];
  failures: { bookingDate: string; message: string }[];
};

export type MonthlyBookingReminder = {
  _id: string;
  sourceBookingId: string;
  serviceNameSnapshot: string;
  bookingTime: string;
  nextOccurrenceDate: string;
  nextReminderAt: string;
  endDate: string;
  status: 'Active' | 'Cancelled' | 'Completed';
};

export type SocietyPayload = {
  name: string;
  address: string;
  city: string;
  state?: string;
  pincode?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  description?: string;
  latitude?: number | null;
  longitude?: number | null;
};

export type FlatPayload = {
  societyId: string;
  flatNumber: string;
  block?: string;
  floorNumber?: number;
  flatType: string;
  area?: number;
  status: 'Available' | 'Occupied' | 'Maintenance';
  description?: string;
};

export type CarPayload = {
  societyId: string;
  flatId: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  registrationNumber: string;
  make: string;
  model: string;
  color: string;
  imageUrl?: string;
  carType: Car['carType'];
  parkingSlot?: string;
  status: 'Active' | 'Inactive' | 'Maintenance';
  description?: string;
};

export const customerApi = api.injectEndpoints({
  endpoints: builder => ({
    getMyReferral: builder.query<
      ApiEnvelope<{
        code: string;
        rewardAmount: number;
        totalReferrals: number;
        completedReferrals: number;
        pendingReferrals: number;
        earnedAmount: number;
        referrals: unknown[];
      }>,
      void
    >({
      query: () => '/offers/referral/me',
      providesTags: ['Offers'],
    }),
    getActiveAdvertisements: builder.query<
      ApiEnvelope<Array<{
        _id: string;
        title: string;
        description?: string;
        imageUrl?: string;
        startDate: string;
        endDate: string;
      }>>,
      void
    >({
      query: () => '/offers/advertisements',
      providesTags: ['Offers'],
    }),
    getCustomerPromotions: builder.query<
      ApiEnvelope<CustomerPromotion[]>,
      void
    >({
      query: () => '/offers/available',
      providesTags: ['Offers'],
    }),
    dismissAdvertisement: builder.mutation<
      ApiEnvelope<unknown>,
      string
    >({
      query: id => ({
        url: `/offers/advertisements/${id}/dismiss`,
        method: 'POST',
      }),
      invalidatesTags: ['Offers'],
    }),
    getCustomerProfile: builder.query<ApiEnvelope<AppUser>, void>({
      query: () => '/customers/me',
      providesTags: ['Profile'],
    }),
    updateCustomerProfile: builder.mutation<
      ApiEnvelope<AppUser>,
      Partial<Pick<AppUser, 'name' | 'email' | 'phone' | 'address'>> & {
        currentPassword?: string;
        newPassword?: string;
        confirmPassword?: string;
        hideOffersAndAds?: boolean;
      }
    >({
      query: body => ({ url: '/customers/me', method: 'PATCH', body }),
      invalidatesTags: ['Profile', 'Offers'],
    }),
    deleteCustomerAccount: builder.mutation<ApiEnvelope<unknown>, void>({
      query: () => ({ url: '/customers/me', method: 'DELETE' }),
      invalidatesTags: ['Profile'],
    }),
    getMyCars: builder.query<
      ListEnvelope<Car>,
      { page?: number; limit?: number } | void
    >({
      query: params => ({
        url: '/cars/my',
        params: params ?? {},
      }),
      transformResponse: (response: RawListResponse<Car>) =>
        normalizeList(response),
      providesTags: ['Cars'],
    }),
    getMyCarQr: builder.query<
      ApiEnvelope<{ registrationNumber: string; qrCodeImage: string }>,
      string
    >({
      query: id => `/cars/${id}/qr`,
    }),
    uploadImage: builder.mutation<
      ApiEnvelope<{ url: string; path?: string }>,
      FormData
    >({
      query: body => ({ url: '/uploads/images', method: 'POST', body }),
    }),
    createCustomerCar: builder.mutation<ApiEnvelope<Car>, CarPayload>({
      query: body => ({ url: '/cars', method: 'POST', body }),
      invalidatesTags: ['Cars'],
    }),
    updateCustomerCar: builder.mutation<
      ApiEnvelope<Car>,
      { id: string; body: Partial<CarPayload> }
    >({
      query: ({ id, body }) => ({ url: `/cars/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Cars'],
    }),
    deleteCustomerCar: builder.mutation<ApiEnvelope<unknown>, string>({
      query: id => ({ url: `/cars/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Cars'],
    }),
    getMySocieties: builder.query<
      ListEnvelope<Society>,
      { page?: number; limit?: number } | void
    >({
      query: params => ({
        url: '/societies/my',
        params: params ?? {},
      }),
      transformResponse: (response: RawListResponse<Society>) =>
        normalizeList(response),
      providesTags: ['Societies'],
    }),
    createCustomerSociety: builder.mutation<
      ApiEnvelope<Society>,
      SocietyPayload
    >({
      query: body => ({ url: '/societies', method: 'POST', body }),
      invalidatesTags: ['Societies'],
    }),
    getMyFlats: builder.query<
      ListEnvelope<Flat>,
      { page?: number; limit?: number } | void
    >({
      query: params => ({
        url: '/flats/my',
        params: params ?? {},
      }),
      transformResponse: (response: RawListResponse<Flat>) =>
        normalizeList(response),
      providesTags: ['Flats'],
    }),
    createCustomerFlat: builder.mutation<ApiEnvelope<Flat>, FlatPayload>({
      query: body => ({ url: '/flats', method: 'POST', body }),
      invalidatesTags: ['Flats'],
    }),
    updateCustomerFlat: builder.mutation<
      ApiEnvelope<Flat>,
      { id: string; body: Partial<FlatPayload> }
    >({
      query: ({ id, body }) => ({ url: `/flats/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Flats'],
    }),
    deleteCustomerFlat: builder.mutation<ApiEnvelope<unknown>, string>({
      query: id => ({ url: `/flats/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Flats'],
    }),
    getWashServices: builder.query<ListEnvelope<WashService>, string | void>({
      query: societyId => ({
        url: '/wash-services',
        params: {
          status: 'Active',
          page: 1,
          limit: 100,
          ...(societyId ? { societyId } : {}),
        },
      }),
      transformResponse: (response: RawListResponse<WashService>) =>
        normalizeList(response),
      providesTags: ['Services'],
    }),
    getAvailableSlots: builder.query<
      ListEnvelope<Slot>,
      { serviceId: string; societyId: string; from: string; to: string }
    >({
      query: params => ({ url: '/bookings/availability', params }),
      transformResponse: (response: RawListResponse<Slot>) =>
        normalizeList(response),
      providesTags: ['Slots'],
    }),
    getMyBookings: builder.query<
      ListEnvelope<Booking>,
      {
        page?: number;
        limit?: number;
        paymentType?: 'Individual' | 'Membership';
      } | void
    >({
      query: params => ({
        url: '/bookings/mine',
        params: params ?? { page: 1, limit: 100 },
      }),
      transformResponse: (response: RawListResponse<Booking>) =>
        normalizeList(response),
      providesTags: ['Bookings'],
    }),
    getMyScheduleOffers: builder.query<
      ApiEnvelope<Booking[]>,
      void
    >({
      query: () => ({url: '/bookings/schedule-offers/mine'}),
      providesTags: ['Bookings'],
    }),
    getMySupportTickets: builder.query<
      ListEnvelope<CustomerSupportTicket>,
      void
    >({
      query: () => ({
        url: '/complaints/mine',
        params: { page: 1, limit: 100 },
      }),
      transformResponse: (response: RawListResponse<CustomerSupportTicket>) =>
        normalizeList(response),
      providesTags: result =>
        result
          ? [
              ...result.data.map(({ _id }) => ({
                type: 'Complaints' as const,
                id: _id,
              })),
              { type: 'Complaints' as const, id: 'CUSTOMER_LIST' },
            ]
          : [{ type: 'Complaints' as const, id: 'CUSTOMER_LIST' }],
    }),
    getPublicAppSettings: builder.query<
      ApiEnvelope<CustomerAppSettings>,
      string | void
    >({
        query: societyId => ({
          url: '/settings/public',
          params: societyId ? { societyId } : undefined,
        }),
      }),
    getMySupportTicket: builder.query<
      ApiEnvelope<CustomerSupportTicket>,
      string
    >({
      query: id => `/complaints/mine/${id}`,
      providesTags: (_result, _error, id) => [{ type: 'Complaints', id }],
    }),
    createSupportTicket: builder.mutation<
      ApiEnvelope<CustomerSupportTicket>,
      {
        category: CustomerSupportTicket['category'];
        subject: string;
        message: string;
        bookingId?: string;
        evidence?: string[];
      }
    >({
      query: body => ({ url: '/complaints', method: 'POST', body }),
      invalidatesTags: [{ type: 'Complaints', id: 'CUSTOMER_LIST' }],
    }),
    replyToSupportTicket: builder.mutation<
      ApiEnvelope<CustomerSupportTicket>,
      { id: string; message: string }
    >({
      query: ({ id, message }) => ({
        url: `/complaints/mine/${id}/replies`,
        method: 'POST',
        body: { message },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Complaints', id },
        { type: 'Complaints', id: 'CUSTOMER_LIST' },
      ],
    }),
    markMySupportTicketViewed: builder.mutation<
      ApiEnvelope<CustomerSupportTicket>,
      {id: string}
    >({
      query: ({id}) => ({
        url: `/complaints/mine/${id}/viewed`,
        method: 'POST',
      }),
      invalidatesTags: (_result, _error, {id}) => [
        {type: 'Complaints', id},
        {type: 'Complaints', id: 'CUSTOMER_LIST'},
      ],
    }),
    getMyPaymentTransactions: builder.query<
      CustomerPaymentHistory,
      {
        page?: number;
        limit?: number;
        status?: string;
        provider?: string;
      } | void
    >({
      query: params => ({
        url: '/payment/my-transactions',
        params: params || {},
      }),
      providesTags: ['PaymentTransactions'],
    }),
    requestPaymentRefund: builder.mutation<
      ApiEnvelope<CustomerPaymentTransaction>,
      { transactionId: string; reason: string }
    >({
      query: ({transactionId, ...body}) => ({
        url: `/payment/transactions/${transactionId}/refund-request`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['PaymentTransactions'],
    }),
    getMyWallet: builder.query<ApiEnvelope<CustomerWallet>, void>({
      query: () => '/payment/wallet',
      providesTags: ['Wallet'],
    }),
    createWalletRechargeCheckout: builder.mutation<
      ApiEnvelope<{ url: string | null; sessionId: string; alreadyPaid?: boolean }>,
      { amount: number }
    >({
      query: body => ({
        url: '/payment/wallet/recharge-checkout',
        method: 'POST',
        body,
      }),
    }),
    redeemWalletLoyaltyPoints: builder.mutation<
      ApiEnvelope<CustomerWalletTransaction>,
      { points: number; requestId: string }
    >({
      query: body => ({
        url: '/payment/wallet/redeem-points',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Wallet'],
    }),
    payBookingWithWallet: builder.mutation<
      ApiEnvelope<Booking>,
      { bookingId: string }
    >({
      query: body => ({
        url: '/payment/wallet/pay-booking',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Wallet', 'Bookings'],
    }),
    getMyMonthlyBookingReminders: builder.query<
      ListEnvelope<MonthlyBookingReminder>,
      void
    >({
      query: () => '/bookings/recurring-reminders/mine',
      transformResponse: (response: RawListResponse<MonthlyBookingReminder>) =>
        normalizeList(response),
      providesTags: ['Bookings'],
    }),
    createMonthlyBookingReminder: builder.mutation<
      ApiEnvelope<MonthlyBookingReminder>,
      { bookingId: string; endDate: string }
    >({
      query: body => ({
        url: '/bookings/recurring-reminders',
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Bookings'],
    }),
    cancelMonthlyBookingReminder: builder.mutation<
      ApiEnvelope<MonthlyBookingReminder>,
      string
    >({
      query: id => ({
        url: `/bookings/recurring-reminders/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Bookings'],
    }),
    createCashReceiptLink: builder.mutation<
      ApiEnvelope<{ url: string; expiresInSeconds: number }>,
      string
    >({
      query: bookingId => ({
        url: `/payment/bookings/${bookingId}/receipt-link`,
        method: 'POST',
      }),
    }),
    updateCustomerBooking: builder.mutation<
      ApiEnvelope<Booking>,
      {
        id: string;
        body: {
          bookingDate: string;
          bookingTime?: string;
          slotId?: string;
        };
      }
    >({
      query: ({ id, body }) => ({
        url: `/bookings/${id}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Bookings', 'Slots'],
    }),
    respondToBookingScheduleOffer: builder.mutation<
      ApiEnvelope<Booking>,
      { id: string; decision: 'accept' | 'decline' }
    >({
      query: ({ id, decision }) => ({
        url: `/bookings/${id}/schedule-offer/response`,
        method: 'PATCH',
        body: { decision },
      }),
      invalidatesTags: ['Bookings', 'Slots'],
    }),
    submitBookingReview: builder.mutation<
      ApiEnvelope<Booking>,
      { id: string; rating: number; review?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/bookings/${id}/review`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Bookings'],
    }),
    requestBookingCompletionCode: builder.mutation<
      ApiEnvelope<{code: string; expiresAt: string}>,
      string
    >({
      query: id => ({
        url: `/bookings/${id}/completion-code`,
        method: 'POST',
        body: {},
      }),
    }),
    submitBookingSatisfaction: builder.mutation<
      ApiEnvelope<Booking>,
      {id: string; status: 'Satisfied' | 'NeedsFollowUp'; note?: string}
    >({
      query: ({id, ...body}) => ({
        url: `/bookings/${id}/satisfaction`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Bookings'],
    }),
    createCustomerBooking: builder.mutation<
      ApiEnvelope<Booking>,
      CustomerBookingPayload
    >({
      query: body => ({ url: '/bookings', method: 'POST', body }),
      invalidatesTags: ['Bookings', 'Slots', 'Memberships'],
    }),
    getFreeTrialOptions: builder.query<
      ApiEnvelope<FreeTrialSocietyOption[]>,
      void
    >({
      query: () => ({url: '/bookings/trials/options'}),
      providesTags: ['Bookings'],
    }),
    getFreeTrialStatus: builder.query<
      ApiEnvelope<{trialUsed: boolean}>,
      void
    >({
      query: () => ({url: '/bookings/trials/status'}),
      providesTags: ['Bookings'],
    }),
    getFreeTrialAvailability: builder.query<
      ApiEnvelope<Slot[]>,
      {carId: string; date: string}
    >({
      query: ({carId, date}) => ({
        url: '/bookings/trials/availability',
        params: {carId, date},
      }),
      providesTags: ['Slots'],
    }),
    createFreeTrialBooking: builder.mutation<
      ApiEnvelope<Booking>,
      {carId: string; bookingDate: string; bookingTime: string}
    >({
      query: body => ({url: '/bookings/trials', method: 'POST', body}),
      invalidatesTags: ['Bookings', 'Slots', 'Memberships'],
    }),
    createCustomerBookingsBatch: builder.mutation<
      ApiEnvelope<CustomerBookingBatchResult>,
      {bookings: CustomerBookingPayload[]}
    >({
      query: body => ({url: '/bookings/batch', method: 'POST', body}),
      invalidatesTags: ['Bookings', 'Slots', 'Memberships'],
    }),
    startStripeBookingCheckout: builder.mutation<
      ApiEnvelope<{ url: string | null; sessionId: string; alreadyPaid?: boolean }>,
      { bookingId: string }
    >({
      query: body => ({
        url: '/payment/stripe/booking-checkout',
        method: 'POST',
        body,
      }),
    }),
    startStripeBookingsCheckout: builder.mutation<
      ApiEnvelope<{url: string | null; sessionId: string; alreadyPaid?: boolean}>,
      {bookingIds: string[]}
    >({
      query: body => ({
        url: '/payment/stripe/bookings-checkout',
        method: 'POST',
        body,
      }),
    }),
    confirmStripeBookingPayment: builder.mutation<
      ApiEnvelope<Booking>,
      { sessionId: string }
    >({
      query: body => ({ url: '/payment/stripe/confirm', method: 'POST', body }),
      invalidatesTags: ['Bookings'],
    }),
    getMyMemberships: builder.query<
      ListEnvelope<Membership>,
      { page?: number; limit?: number } | void
    >({
      query: params => ({
        url: '/memberships/mine',
        params: params ?? {},
      }),
      transformResponse: (response: RawListResponse<Membership>) =>
        normalizeList(response),
      providesTags: ['Memberships'],
    }),
    getMembershipPlans: builder.query<
      ListEnvelope<MembershipPlan>,
      { carId: string }
    >({
      query: ({ carId }) => ({
        url: '/memberships/plans',
        params: { carId },
      }),
      transformResponse: (response: RawListResponse<MembershipPlan>) =>
        normalizeList(response),
      providesTags: ['Plans'],
    }),
    getMembershipOffers: builder.query<ListEnvelope<MembershipOffer>, string>({
      query: planId => ({
        url: '/offers',
        params: { planId, status: 'Active' },
      }),
      transformResponse: (response: RawListResponse<MembershipOffer>) => {
        const now = Date.now();
        return {
          ...normalizeList(response),
          data: normalizeList(response).data.filter(
            offer =>
              new Date(offer.startDate).getTime() <= now &&
              new Date(offer.endDate).getTime() >= now,
          ),
        };
      },
      providesTags: ['Offers'],
    }),
    purchaseMembership: builder.mutation<
      ApiEnvelope<Membership>,
      {
        carId: string;
        planId: string;
        offerId?: string;
        couponCode?: string;
        referralCode?: string;
        startDate?: string;
        paymentMethod?: 'Stripe' | 'Cash';
      }
    >({
      query: body => ({ url: '/memberships/purchase', method: 'POST', body }),
      invalidatesTags: ['Memberships'],
    }),
    startStripeMembershipCheckout: builder.mutation<
      ApiEnvelope<{ url: string | null; sessionId: string; alreadyPaid?: boolean }>,
      { membershipId: string }
    >({
      query: body => ({
        url: '/payment/stripe/membership-checkout',
        method: 'POST',
        body,
      }),
    }),
    confirmStripeMembershipPayment: builder.mutation<
      ApiEnvelope<Membership>,
      { sessionId: string }
    >({
      query: body => ({ url: '/payment/stripe/confirm', method: 'POST', body }),
      invalidatesTags: ['Memberships'],
    }),
  }),
});

export const {
  useGetMyReferralQuery,
  useGetCustomerProfileQuery,
  useUpdateCustomerProfileMutation,
  useDeleteCustomerAccountMutation,
  useGetMyCarsQuery,
  useGetMyCarQrQuery,
  useUploadImageMutation,
  useCreateCustomerCarMutation,
  useUpdateCustomerCarMutation,
  useDeleteCustomerCarMutation,
  useGetMySocietiesQuery,
  useCreateCustomerSocietyMutation,
  useGetMyFlatsQuery,
  useCreateCustomerFlatMutation,
  useUpdateCustomerFlatMutation,
  useDeleteCustomerFlatMutation,
  useGetWashServicesQuery,
  useGetAvailableSlotsQuery,
  useGetMyBookingsQuery,
  useGetMyScheduleOffersQuery,
  useGetMySupportTicketsQuery,
  useGetPublicAppSettingsQuery,
  useGetMySupportTicketQuery,
  useCreateSupportTicketMutation,
  useReplyToSupportTicketMutation,
  useMarkMySupportTicketViewedMutation,
  useGetMyPaymentTransactionsQuery,
  useRequestPaymentRefundMutation,
  useGetMyWalletQuery,
  useCreateWalletRechargeCheckoutMutation,
  useRedeemWalletLoyaltyPointsMutation,
  usePayBookingWithWalletMutation,
  useGetMyMonthlyBookingRemindersQuery,
  useCreateMonthlyBookingReminderMutation,
  useCancelMonthlyBookingReminderMutation,
  useCreateCashReceiptLinkMutation,
  useUpdateCustomerBookingMutation,
  useRespondToBookingScheduleOfferMutation,
  useSubmitBookingReviewMutation,
  useRequestBookingCompletionCodeMutation,
  useSubmitBookingSatisfactionMutation,
  useCreateCustomerBookingMutation,
  useGetFreeTrialOptionsQuery,
  useGetFreeTrialStatusQuery,
  useGetFreeTrialAvailabilityQuery,
  useCreateFreeTrialBookingMutation,
  useCreateCustomerBookingsBatchMutation,
  useStartStripeBookingCheckoutMutation,
  useStartStripeBookingsCheckoutMutation,
  useConfirmStripeBookingPaymentMutation,
  useGetMyMembershipsQuery,
  useLazyGetMyMembershipsQuery,
  useGetMembershipPlansQuery,
  useGetMembershipOffersQuery,
  useGetActiveAdvertisementsQuery,
  useGetCustomerPromotionsQuery,
  useDismissAdvertisementMutation,
  usePurchaseMembershipMutation,
  useStartStripeMembershipCheckoutMutation,
  useConfirmStripeMembershipPaymentMutation,
} = customerApi;
