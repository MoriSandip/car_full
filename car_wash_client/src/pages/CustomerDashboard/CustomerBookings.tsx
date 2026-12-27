import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Droplets, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Link, useSearchParams } from "react-router-dom";

import { Button } from "@/components/ui/button";
import ImagePreview from "@/components/ImagePreview";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import ListImage from "@/components/ListImage";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useGetMyCarsQuery, type TCar } from "@/redux/features/car/carApi";
import {
  useCreateBookingMutation,
  useCreateBookingsBatchMutation,
  useGetCustomerAvailableSlotsQuery,
  useGetBookingsQuery,
  useGetMyScheduleOffersQuery,
  useUpdateBookingMutation,
  useRespondToBookingScheduleOfferMutation,
  useSubmitBookingReviewMutation,
  useRequestBookingCompletionCodeMutation,
  useSubmitBookingSatisfactionMutation,
  useStartStripeBookingCheckoutMutation,
  useStartStripeBookingsCheckoutMutation,
  useConfirmStripeBookingPaymentMutation,
  useGetMonthlyBookingRemindersQuery,
  useCreateMonthlyBookingReminderMutation,
  useCancelMonthlyBookingReminderMutation,
  type BookingNew,
  type BookingPayload,
  type MonthlyBookingReminder,
} from "@/redux/features/bookingNew/bookingNewApi";
import {
  useGetWashServicesQuery,
  type WashService,
} from "@/redux/features/washService/washServiceApi";
import {
  useGetCustomerMembershipsQuery,
  type TMembership,
} from "@/redux/features/membership/membershipApi";
import {
  useGetMyCompanyFeaturesQuery,
  useGetPublicAppSettingsQuery,
} from "@/redux/features/settings/settingsApi";
import {
  useCreateCashReceiptLinkMutation,
  usePayBookingWithWalletMutation,
} from "@/redux/features/payment/transactionsApi";

type RelatedValue =
  | string
  | {
      _id?: string;
      id?: string;
      name?: string;
      city?: string;
      flatNumber?: string;
      block?: string;
      registrationNumber?: string;
      make?: string;
      model?: string;
    };

type CustomerCar = TCar & {
  societyId: RelatedValue;
  flatId: RelatedValue;
};

type CustomerBooking = BookingNew;

type ApiEnvelope<T> = {
  data?: T | { data?: T; result?: T; results?: T; docs?: T; items?: T };
  result?: T;
  results?: T;
  docs?: T;
  items?: T;
};

type BookingForm = {
  carId: string;
  serviceId: string;
  paymentType: "Individual" | "Membership";
  paymentMethod: "Stripe" | "Cash" | "UPI";
  schedulingPreference: "Any" | "Window" | "Fixed";
  preferredTimeStart: string;
  preferredTimeEnd: string;
  membershipId: string;
  startDate: string;
  endDate: string;
  remarks: string;
};

const emptyForm: BookingForm = {
  carId: "",
  serviceId: "",
  paymentType: "Individual",
  paymentMethod: "Stripe",
  schedulingPreference: "Any",
  preferredTimeStart: "",
  preferredTimeEnd: "",
  membershipId: "",
  startDate: "",
  endDate: "",
  remarks: "",
};

const getArray = <T,>(response: unknown): T[] => {
  if (Array.isArray(response)) return response as T[];
  if (!response || typeof response !== "object") return [];

  const envelope = response as ApiEnvelope<T[]>;
  const candidates = [
    envelope.data,
    envelope.result,
    envelope.results,
    envelope.docs,
    envelope.items,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) return candidate;
    if (candidate && typeof candidate === "object") {
      const nested = candidate as Record<string, unknown>;
      for (const value of [
        nested.data,
        nested.result,
        nested.results,
        nested.docs,
        nested.items,
      ]) {
        if (Array.isArray(value)) return value;
      }
    }
  }

  return [];
};

const idOf = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  const record = value as { _id?: string; id?: string };
  return record._id || record.id || "";
};

const requestedAvailabilityLabel = (booking: BookingNew) => {
  if (booking.schedulingPreference === "Window") {
    return `Available ${booking.preferredTimeStart}–${booking.preferredTimeEnd}`;
  }
  if (booking.schedulingPreference === "Fixed") {
    return `Fixed time ${booking.preferredTimeStart || booking.bookingTime}`;
  }
  return "Any operating time";
};

const getMembershipWashServiceId = (membership?: TMembership) => {
  if (!membership) return "";
  const snapshotId = idOf(membership.dailyWashServiceIdSnapshot);
  if (snapshotId) return snapshotId;
  return typeof membership.planId === "object"
    ? idOf(membership.planId.dailyWashServiceId)
    : "";
};

const labelOf = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "—";

  const record = value as Record<string, unknown>;
  if (typeof record.registrationNumber === "string") {
    return record.registrationNumber;
  }
  if (typeof record.name === "string") return record.name;
  if (typeof record.flatNumber === "string") {
    return `${record.block ? `${record.block} · ` : ""}${record.flatNumber}`;
  }
  if (typeof record.make === "string" || typeof record.model === "string") {
    return [record.make, record.model].filter(Boolean).join(" ");
  }
  return "—";
};

const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
};

const formatDateOnly = (value: string) => {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
};

const formatWorkTimestamp = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
};

const formatWorkDuration = (value?: number) => {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return [
    Math.floor(seconds / 3600),
    Math.floor((seconds % 3600) / 60),
    seconds % 60,
  ]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
};

const statusClass = (status: string) => {
  switch (status) {
    case "Confirmed":
    case "Completed":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "InProgress":
      return "border-blue-200 bg-blue-50 text-blue-700";
    case "Cancelled":
      return "border-red-200 bg-red-50 text-red-700";
    default:
      return "border-amber-200 bg-amber-50 text-amber-700";
  }
};

const today = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: string) =>
    parts.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
};

const tomorrow = () => {
  const date = new Date(`${today()}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

const CUSTOMER_RESCHEDULE_NOTICE_MS = 24 * 60 * 60_000;

const getIndiaBookingTimestamp = (date: string, time: string) => {
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeParts = /^(\d{2}):(\d{2})$/.exec(time);
  if (!dateParts || !timeParts) return Number.NaN;

  const scheduledAtUtc = Date.UTC(
    Number(dateParts[1]),
    Number(dateParts[2]) - 1,
    Number(dateParts[3]),
    Number(timeParts[1]),
    Number(timeParts[2]),
  );
  return scheduledAtUtc - (5 * 60 + 30) * 60_000;
};

const toLocalDateInput = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

const maxBookingEndDate = (startDate: string) => {
  if (!startDate) return undefined;
  const maxDate = new Date(`${startDate}T12:00:00`);
  maxDate.setDate(maxDate.getDate() + 30);
  return toLocalDateInput(maxDate);
};

const addDaysToDateKey = (dateKey: string, days: number) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

const maxSingleWashBookingDate = () => addDaysToDateKey(today(), 3);

const getDateRange = (startDate: string, endDate: string) => {
  if (!startDate || !endDate || startDate > endDate) return [];

  const dates: string[] = [];
  const current = new Date(`${startDate}T12:00:00`);
  const end = new Date(`${endDate}T12:00:00`);
  while (current <= end) {
    dates.push(toLocalDateInput(current));
    current.setDate(current.getDate() + 1);
  }
  return dates;
};

const BookingReview = ({ booking }: { booking: BookingNew }) => {
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [submitReview, reviewState] = useSubmitBookingReviewMutation();
  const [submitSatisfaction, satisfactionState] =
    useSubmitBookingSatisfactionMutation();
  const submitSatisfactionChoice = async (
    status: "Satisfied" | "NeedsFollowUp",
  ) => {
    try {
      await submitSatisfaction({ id: booking._id, status }).unwrap();
      toast.success(
        status === "Satisfied"
          ? "Thanks for confirming the service."
          : "Thanks. Please open support to request a re-service or report damage.",
      );
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Could not save your confirmation.");
    }
  };
  const save = async () => {
    if (!rating) {
      toast.error("Choose a rating from 1 to 5.");
      return;
    }
    try {
      await submitReview({
        id: booking._id,
        rating,
        ...(review.trim() ? { review: review.trim() } : {}),
      }).unwrap();
      toast.success("Thank you for your review.");
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Unable to submit your review.");
    }
  };

  return (
    <div className="mt-3 max-w-lg space-y-2">
      {booking.customerSatisfactionStatus &&
      booking.customerSatisfactionStatus !== "Pending" ? (
        <p className="text-sm text-slate-600">
          Service confirmation:{" "}
          {booking.customerSatisfactionStatus === "Satisfied"
            ? "Satisfied"
            : "Needs follow-up"}
        </p>
      ) : (
        <div className="space-y-2 rounded-md border p-3">
          <p className="text-sm font-medium text-slate-700">
            Are you satisfied with this service?
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={satisfactionState.isLoading}
              onClick={() => void submitSatisfactionChoice("Satisfied")}
            >
              Yes, satisfied
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={satisfactionState.isLoading}
              onClick={() => void submitSatisfactionChoice("NeedsFollowUp")}
            >
              I need follow-up
            </Button>
          </div>
        </div>
      )}
      {booking.customerRating ? (
        <p className="text-sm text-slate-600">
          Your rating: {"★".repeat(booking.customerRating)}
          {"☆".repeat(5 - booking.customerRating)}
          {booking.customerReview ? ` · ${booking.customerReview}` : ""}
        </p>
      ) : (
        <>
      <p className="text-sm font-medium text-slate-700">Rate this cleaning</p>
      <div className="flex items-center gap-1" role="group" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            className="text-2xl text-amber-500"
            aria-label={`${value} stars`}
            onClick={() => setRating(value)}
          >
            {value <= rating ? "★" : "☆"}
          </button>
        ))}
      </div>
      <Textarea
        value={review}
        onChange={(event) => setReview(event.target.value)}
        maxLength={1000}
        placeholder="Write an optional review"
      />
      <Button size="sm" onClick={save} disabled={reviewState.isLoading}>
        {reviewState.isLoading ? "Submitting…" : "Submit review"}
      </Button>
        </>
      )}
    </div>
  );
};

const BookingCompletionCode = ({ booking }: { booking: BookingNew }) => {
  const [code, setCode] = useState("");
  const [requestCode, requestState] = useRequestBookingCompletionCodeMutation();
  const request = async () => {
    try {
      const response = await requestCode(booking._id).unwrap();
      setCode(response.data.code);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Could not request the completion code.");
    }
  };
  return (
    <div className="mt-2 space-y-2">
      <Button
        size="sm"
        variant="outline"
        disabled={requestState.isLoading}
        onClick={() => void request()}
      >
        {requestState.isLoading ? "Generating code…" : "Show service completion code"}
      </Button>
      {code ? (
        <p className="rounded border bg-slate-50 p-2 text-sm">
          Give this one-time code to your worker:{" "}
          <strong className="font-mono text-lg tracking-widest">{code}</strong>
          <span className="block text-xs text-slate-500">
            Valid for 10 minutes. A new code can be requested after 60 seconds.
          </span>
        </p>
      ) : null}
    </div>
  );
};

type CustomerBookingsProps = {
  openBookingOnLoad?: boolean;
  bookingMode?: "Individual" | "Membership";
  initialHistoryType?: "Requests";
};

const CustomerBookings = ({
  openBookingOnLoad = false,
  bookingMode,
  initialHistoryType,
}: CustomerBookingsProps) => {
  const { data: companyFeaturesResponse } = useGetMyCompanyFeaturesQuery();
  const companyFeatures = companyFeaturesResponse?.data?.features;
  const canLoadSocieties = companyFeatures?.societies === true;
  const canLoadMemberships = companyFeatures?.memberships === true;
  const [searchParams] = useSearchParams();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<BookingForm>({
    ...emptyForm,
    paymentType: bookingMode ?? "Individual",
  });
  const isMembershipFlow =
    bookingMode === "Membership" || form.paymentType === "Membership";
  const [formError, setFormError] = useState("");
  const [rescheduleBooking, setRescheduleBooking] =
    useState<CustomerBooking | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [detailBooking, setDetailBooking] = useState<CustomerBooking | null>(
    null,
  );
  const [historyCarId, setHistoryCarId] = useState("all");
  const [historyPaymentType, setHistoryPaymentType] = useState<
    "All" | "Individual" | "Membership" | "Requests"
  >(initialHistoryType ?? bookingMode ?? "All");
  const [monthlyReminderBooking, setMonthlyReminderBooking] =
    useState<CustomerBooking | null>(null);
  const [monthlyReminderEndDate, setMonthlyReminderEndDate] = useState("");

  useEffect(() => {
    setHistoryPaymentType(bookingMode ?? "All");
  }, [bookingMode]);

  useEffect(() => {
    if (openBookingOnLoad) {
      setDialogOpen(true);
      setForm((current) => ({
        ...current,
        paymentType: bookingMode ?? current.paymentType,
        membershipId: "",
      }));
    }
  }, [bookingMode, openBookingOnLoad]);
  useEffect(() => {
    if (
      companyFeatures &&
      !canLoadMemberships &&
      bookingMode !== "Membership"
    ) {
      setForm((current) =>
        current.paymentType === "Membership"
          ? { ...current, paymentType: "Individual", membershipId: "" }
          : current,
      );
    }
  }, [bookingMode, canLoadMemberships, companyFeatures]);

  const {
    currentData: bookingsResponse,
    isLoading: bookingsLoading,
    isFetching: bookingsFetching,
    isError: bookingsError,
    refetch: refetchBookings,
  } = useGetBookingsQuery(
    {
      page: 1,
      limit: 100,
      ...(historyPaymentType === "All" || historyPaymentType === "Requests"
        ? {}
        : { paymentType: historyPaymentType }),
    },
    { pollingInterval: 30_000 },
  );
  const scheduleOffersQuery = useGetMyScheduleOffersQuery();
  const [startCheckout, checkoutState] =
    useStartStripeBookingCheckoutMutation();
  const [startBookingsCheckout] =
    useStartStripeBookingsCheckoutMutation();
  const [createReceiptLink, receiptState] = useCreateCashReceiptLinkMutation();
  const [payWithWallet, walletPaymentState] = usePayBookingWithWalletMutation();
  const [confirmCheckout] = useConfirmStripeBookingPaymentMutation();
  const {
    data: carsResponse,
    isLoading: carsLoading,
    isError: carsError,
    refetch: refetchCars,
  } = useGetMyCarsQuery(undefined, { skip: !canLoadSocieties });
  const {
    data: memberships = [],
    isLoading: membershipsLoading,
    isError: membershipsError,
    refetch: refetchMemberships,
  } = useGetCustomerMembershipsQuery(undefined, {
    skip: !canLoadMemberships,
  });
  const [createBookingsBatch, createBatchState] =
    useCreateBookingsBatchMutation();
  const [createBooking, createBookingState] = useCreateBookingMutation();
  const isBookingMutationLoading =
    createBatchState.isLoading || createBookingState.isLoading;
  const [updateBooking, updateBookingState] = useUpdateBookingMutation();
  const [respondToScheduleOfferMutation, scheduleOfferState] =
    useRespondToBookingScheduleOfferMutation();
  const {
    data: monthlyRemindersResponse,
    isError: monthlyRemindersError,
    refetch: refetchMonthlyReminders,
  } = useGetMonthlyBookingRemindersQuery();
  const [createMonthlyReminder, createMonthlyReminderState] =
    useCreateMonthlyBookingReminderMutation();
  const [cancelMonthlyReminder] = useCancelMonthlyBookingReminderMutation();
  const monthlyReminders = useMemo(
    () => getArray<MonthlyBookingReminder>(monthlyRemindersResponse),
    [monthlyRemindersResponse],
  );
  const paymentSessionId = searchParams.get("session_id");

  useEffect(() => {
    if (!paymentSessionId) return;

    confirmCheckout({ sessionId: paymentSessionId })
      .unwrap()
      .then(() => {
        toast.success("Payment confirmed.");
        refetchBookings();
        window.history.replaceState({}, "", window.location.pathname);
      })
      .catch(() => {
        toast.error(
          "Payment is not confirmed yet. Refresh your bookings shortly.",
        );
        refetchBookings();
        window.history.replaceState({}, "", window.location.pathname);
      });
  }, [paymentSessionId, confirmCheckout, refetchBookings]);

  const startBookingPayment = async (bookingId: string) => {
    try {
      const checkout = await startCheckout({ bookingId }).unwrap();
      if (checkout.data.alreadyPaid) {
        toast.success("This booking is already paid.");
        await refetchBookings();
        return;
      }
      if (!checkout.data.url) {
        throw new Error("Checkout URL is unavailable.");
      }
      window.location.assign(checkout.data.url);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Unable to start online payment.");
    }
  };

  const startWalletPayment = async (bookingId: string) => {
    try {
      await payWithWallet({ bookingId }).unwrap();
      toast.success("Booking paid from your wallet.");
      await refetchBookings();
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(
        response.data?.message || "Wallet payment could not be completed.",
      );
    }
  };

  const downloadCashReceipt = async (bookingId: string) => {
    try {
      const result = await createReceiptLink(bookingId).unwrap();
      window.location.assign(result.url);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(
        response.data?.message || "Cash receipt could not be opened.",
      );
    }
  };

  const saveReschedule = async () => {
    if (!rescheduleBooking || !rescheduleDate) {
      toast.error("Choose an available service date.");
      return;
    }
    if (rescheduleSlotsQuery.isFetching) {
      toast.error("Wait for service availability to finish loading.");
      return;
    }
    if (rescheduleSlotsQuery.isError) {
      toast.error("Could not check availability. Retry before rescheduling.");
      return;
    }
    if (!hasRescheduleAvailability) {
      toast.error(
        "No service hours meet the 24-hour notice requirement for this date.",
      );
      return;
    }
    try {
      await updateBooking({
        id: rescheduleBooking._id,
        body: {
          bookingDate: rescheduleDate,
        },
      }).unwrap();
      toast.success("Booking rescheduled.");
      setRescheduleBooking(null);
      refetchBookings();
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Unable to reschedule booking.");
    }
  };

  const respondToScheduleOffer = async (
    bookingId: string,
    decision: "accept" | "decline",
  ) => {
    try {
      await respondToScheduleOfferMutation({
        id: bookingId,
        decision,
      }).unwrap();
      toast.success(
        decision === "accept"
          ? "Alternative time accepted; your booking is updated."
          : "Offer declined; your current schedule remains unchanged.",
      );
      await refetchBookings();
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(
        response.data?.message || "Unable to respond to the schedule offer.",
      );
    }
  };

  const saveMonthlyReminder = async () => {
    if (!monthlyReminderBooking || !monthlyReminderEndDate) {
      toast.error("Choose an end date for monthly reminders.");
      return;
    }
    try {
      await createMonthlyReminder({
        bookingId: monthlyReminderBooking._id,
        endDate: monthlyReminderEndDate,
      }).unwrap();
      toast.success("Monthly rebooking reminders are set.");
      setMonthlyReminderBooking(null);
      setMonthlyReminderEndDate("");
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Unable to set monthly reminders.");
    }
  };

  const stopMonthlyReminder = async (reminderId: string) => {
    try {
      await cancelMonthlyReminder(reminderId).unwrap();
      toast.success("Monthly rebooking reminders stopped.");
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(
        response.data?.message || "Unable to stop monthly reminders.",
      );
    }
  };

  const bookings = useMemo(
    () =>
      historyPaymentType === "Requests"
        ? (scheduleOffersQuery.data?.data ?? []).filter(
            (booking) =>
              booking.scheduleOffer?.status === "Pending",
          )
        : getArray<CustomerBooking>(bookingsResponse),
    [bookingsResponse, historyPaymentType, scheduleOffersQuery.data],
  );
  const totalBookings = bookingsResponse?.data?.meta?.total ?? bookings.length;
  const verifiedCars = useMemo(
    () =>
      getArray<CustomerCar>(carsResponse).filter(
        (car) =>
          car.verificationStatus === "VERIFIED" && car.status === "Active",
      ),
    [carsResponse],
  );
  const customerCars = useMemo(
    () => getArray<CustomerCar>(carsResponse),
    [carsResponse],
  );
  const historyBookings = useMemo(
    () => {
      const carBookings =
        historyCarId === "all"
        ? bookings
        : bookings.filter((booking) => idOf(booking.carId) === historyCarId);
      return historyPaymentType === "Requests"
        ? carBookings.filter((booking) => Boolean(booking.scheduleOffer))
        : carBookings;
    },
    [bookings, historyCarId, historyPaymentType],
  );
  const selectedHistoryCar = customerCars.find(
    (car) => car._id === historyCarId,
  );
  const selectedCar = useMemo(
    () => verifiedCars.find((car) => car._id === form.carId),
    [verifiedCars, form.carId],
  );
  const publicSettingsQuery = useGetPublicAppSettingsQuery(
    idOf(selectedCar?.societyId),
    { skip: !selectedCar },
  );
  const {
    data: servicesResponse,
    isLoading: servicesLoading,
    isError: servicesError,
    refetch: refetchServices,
  } = useGetWashServicesQuery({
    status: "Active",
    page: 1,
    limit: 100,
    societyId: idOf(selectedCar?.societyId),
  }, {
    skip: !selectedCar,
  });
  const rangeDates = useMemo(
    () =>
      isMembershipFlow
        ? getDateRange(form.startDate, form.endDate)
        : form.startDate
          ? [form.startDate]
          : [],
    [form.endDate, form.startDate, isMembershipFlow],
  );
  const eligibleMemberships = useMemo(() => {
    if (!selectedCar || rangeDates.length === 0) return [];

    return memberships.filter((membership) => {
      const startDate = new Date(membership.startDate).getTime();
      const endDate = new Date(membership.endDate).getTime();
      const remainingWashes =
        Number(membership.includedWashes ?? 0) -
        Number(membership.usedWashes ?? 0) -
        Number(membership.reservedWashes ?? 0);

      return (
        !membership.isDeleted &&
        membership.status === "Active" &&
        membership.paymentStatus === "Paid" &&
        idOf(membership.carId) === selectedCar._id &&
        idOf(membership.societyId) === idOf(selectedCar.societyId) &&
        idOf(membership.flatId) === idOf(selectedCar.flatId) &&
        Number.isFinite(startDate) &&
        Number.isFinite(endDate) &&
        rangeDates.every((date) => {
          const bookingDate = new Date(date).getTime();
          return (
            Number.isFinite(bookingDate) &&
            startDate <= bookingDate &&
            endDate >= bookingDate
          );
        }) &&
        remainingWashes > 0
      );
    });
  }, [memberships, rangeDates, selectedCar]);
  const selectedMembership = eligibleMemberships.find(
    (membership) => membership._id === form.membershipId,
  );
  const membershipServiceId =
    getMembershipWashServiceId(selectedMembership);
  const bookingServiceId = isMembershipFlow
    ? membershipServiceId
    : form.serviceId;
  const availabilityEndDate = isMembershipFlow
    ? form.endDate
    : form.startDate;
  const availableSlotsQuery = useGetCustomerAvailableSlotsQuery(
    {
      societyId: idOf(selectedCar?.societyId),
      serviceId: bookingServiceId,
      from: form.startDate,
      to: availabilityEndDate,
    },
    {
      skip:
        !dialogOpen ||
        !selectedCar ||
        !bookingServiceId ||
        !form.startDate ||
        (isMembershipFlow &&
          (!form.endDate || form.startDate > form.endDate)),
    },
  );
  const availableSlots = useMemo(
    () => availableSlotsQuery.currentData?.data ?? [],
    [availableSlotsQuery.currentData],
  );
  const bookableDates = useMemo(
    () =>
      [
        ...new Set(
          availableSlots
            .filter(
              (slot) =>
                rangeDates.includes(slot.date.slice(0, 10)) &&
                slot.isBooked === "available" &&
                getIndiaBookingTimestamp(
                  slot.date.slice(0, 10),
                  slot.startTime,
                ) > Date.now(),
            )
            .map((slot) => slot.date.slice(0, 10)),
        ),
      ].sort(),
    [availableSlots, rangeDates],
  );
  const rescheduleSocietyId = idOf(rescheduleBooking?.societyId);
  const rescheduleServiceId = idOf(rescheduleBooking?.serviceId);
  const rescheduleSlotsQuery = useGetCustomerAvailableSlotsQuery(
    {
      societyId: rescheduleSocietyId,
      serviceId: rescheduleServiceId,
      from: rescheduleDate,
      to: rescheduleDate,
    },
    {
      skip:
        !rescheduleBooking ||
        !rescheduleSocietyId ||
        !rescheduleServiceId ||
        !rescheduleDate,
    },
  );
  const rescheduleSlots = rescheduleSlotsQuery.currentData?.data ?? [];
  const eligibleRescheduleSlots = rescheduleSlots.filter(
    (slot) =>
      slot.date.slice(0, 10) === rescheduleDate &&
      getIndiaBookingTimestamp(slot.date.slice(0, 10), slot.startTime) >=
        Date.now() + CUSTOMER_RESCHEDULE_NOTICE_MS,
  );
  const hasRescheduleAvailability = eligibleRescheduleSlots.length > 0;
  const isMembershipPayment =
    isMembershipFlow &&
    Boolean(selectedMembership) &&
    Boolean(membershipServiceId);
  const services = useMemo(
    () =>
      getArray<WashService>(servicesResponse).filter(
        (service) => service.status === "Active",
      ),
    [servicesResponse],
  );
  const selectedService = services.find(
    (service) => service._id === bookingServiceId,
  );
  const operations = publicSettingsQuery.data?.data?.operations;
  const operationsNotice = operations?.bookingSuspended
    ? operations.suspensionReason || "Bookings are temporarily suspended at this location."
    : operations?.weatherPause
      ? operations.weatherMessage || "Bookings are paused due to weather at this location."
      : operations?.equipmentAvailable === false
        ? "Bookings are temporarily unavailable because essential equipment is being serviced."
        : operations?.waterAvailable === false &&
            selectedService?.requiresWater !== false
          ? "Water is temporarily unavailable at this location. Choose a waterless service if available."
          : "";
  const openForm = () => {
    setForm({
      ...emptyForm,
      paymentType: bookingMode ?? "Individual",
    });
    setFormError("");
    setDialogOpen(true);
  };

  const closeForm = () => {
    if (isBookingMutationLoading) return;
    setDialogOpen(false);
    setFormError("");
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    if (
      !selectedCar ||
      !idOf(selectedCar.societyId) ||
      !idOf(selectedCar.flatId)
    ) {
      setFormError(
        "Choose one of your verified cars with its flat and society.",
      );
      return;
    }
    if (
      (!isMembershipFlow && !bookingServiceId) ||
      !form.startDate ||
      (isMembershipFlow && !form.endDate)
    ) {
      setFormError(
        isMembershipFlow
          ? "Select a date range."
          : "Select a service and booking date.",
      );
      return;
    }
    if (availableSlotsQuery.isFetching) {
      setFormError("Wait for service availability to finish loading.");
      return;
    }
    if (availableSlotsQuery.isError) {
      setFormError(
        "Could not load service availability. Retry before booking.",
      );
      return;
    }
    if (
      !isMembershipFlow &&
      (form.startDate < today() ||
        form.startDate > maxSingleWashBookingDate())
    ) {
      setFormError(
        "Single Wash bookings are available only from today through the next 3 days.",
      );
      return;
    }
    if (isMembershipFlow && form.startDate > form.endDate) {
      setFormError("The end date must be on or after the start date.");
      return;
    }
    if (rangeDates.length === 0) {
      setFormError("Choose a valid date range.");
      return;
    }
    if (
      form.schedulingPreference === "Fixed" &&
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.preferredTimeStart)
    ) {
      setFormError("Choose a valid fixed service time.");
      return;
    }
    if (
      form.schedulingPreference === "Window" &&
      (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.preferredTimeStart) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(form.preferredTimeEnd) ||
        form.preferredTimeStart >= form.preferredTimeEnd)
    ) {
      setFormError("Choose a valid availability window with an end after its start.");
      return;
    }
    if (isMembershipFlow && !selectedMembership) {
      setFormError(
        "Choose an eligible purchased membership for this car and date range.",
      );
      return;
    }
    if (isMembershipFlow && !membershipServiceId) {
      setFormError(
        "This membership has no daily wash service configured. Contact support.",
      );
      return;
    }
    if (bookableDates.length === 0) {
      setFormError(
        isMembershipFlow
          ? "No service hours are available for this date range. Choose other dates."
          : "No service hours are available on this date. Choose another date.",
      );
      return;
    }

    const createdBookings: BookingNew[] = [];
    const failures: {
      date: string;
      message: string;
      kind: "booking" | "checkout";
    }[] = [];
    const bookingPayload: BookingPayload = {
      societyId: idOf(selectedCar.societyId),
      flatId: idOf(selectedCar.flatId),
      carId: selectedCar._id,
      serviceId: bookingServiceId,
      bookingDate: isMembershipFlow ? bookableDates[0] : form.startDate,
      ...(isMembershipFlow
        ? { startDate: form.startDate, endDate: form.endDate }
        : {}),
      schedulingPreference: form.schedulingPreference,
      ...(form.schedulingPreference !== "Any"
        ? { preferredTimeStart: form.preferredTimeStart }
        : {}),
      ...(form.schedulingPreference === "Window"
        ? { preferredTimeEnd: form.preferredTimeEnd }
        : {}),
      ...(form.schedulingPreference === "Fixed"
        ? { bookingTime: form.preferredTimeStart }
        : {}),
      paymentType: form.paymentType,
      ...(form.paymentType === "Individual"
        ? { paymentMethod: form.paymentMethod }
        : {}),
      ...(form.paymentType === "Membership" && selectedMembership
        ? { membershipId: selectedMembership._id }
        : {}),
      remarks: form.remarks.trim(),
    };

    try {
      if (isMembershipFlow) {
        const result = await createBookingsBatch({
          bookings: [bookingPayload],
        }).unwrap();
        createdBookings.push(...result.data.created);
        failures.push(
          ...result.data.failures.map(({ bookingDate, message }) => ({
            date: bookingDate,
            message: /monthly booking plan limit/i.test(message)
              ? "Booking could not be created. Please try again or contact support."
              : message,
            kind: "booking" as const,
          })),
        );
      } else {
        const result = await createBooking(bookingPayload).unwrap();
        createdBookings.push(result.data);
      }
    } catch (error) {
      const response = error as {
        data?: { message?: string; error?: { message?: string } };
      };
      const message =
        response.data?.message ||
        response.data?.error?.message ||
        "Booking could not be created.";
      failures.push({
        date: bookingPayload.bookingDate,
        message: /monthly booking plan limit/i.test(message)
          ? "Booking could not be created. Please try again or contact support."
          : message,
        kind: "booking",
      });
    }

    refetchBookings();
    if (form.paymentType === "Membership") refetchMemberships();

    if (form.paymentType === "Individual") {
      const payableBookingIds = createdBookings
        .filter((booking) => booking.amountPayable > 0)
        .map((booking) => booking._id);
      if (
        payableBookingIds.length > 0 &&
        ["Stripe", "UPI"].includes(form.paymentMethod)
      ) {
        try {
          const checkout = await startBookingsCheckout({
            bookingIds: payableBookingIds,
          }).unwrap();
          if (!checkout.data.alreadyPaid) {
            if (!checkout.data.url) {
              throw new Error("Checkout URL is unavailable.");
            }
            window.open(checkout.data.url, "_blank", "noopener,noreferrer");
          }
        } catch {
          failures.push({
            date: createdBookings[0].bookingDate.slice(0, 10),
            message: "Booking range created, but checkout could not be opened.",
            kind: "checkout",
          });
        }
      }
    }

    if (createdBookings.length > 0) {
      setDialogOpen(false);
      setForm({ ...emptyForm });
    } else {
      const failureMessage = failures[0]
        ? `${formatDate(failures[0].date)}: ${failures[0].message}`
        : "";
      setFormError(
        failureMessage ||
          "No selected service dates could be booked. Choose other dates or retry.",
      );
      return;
    }

    const unavailableDates = rangeDates.filter(
      (date) => !bookableDates.includes(date),
    );
    if (failures.length > 0 || unavailableDates.length > 0) {
      const bookingFailureCount = failures.filter(
        (failure) => failure.kind === "booking",
      ).length;
      const checkoutFailureCount = failures.filter(
        (failure) => failure.kind === "checkout",
      ).length;
      const failureDetails = failures
        .map((failure) =>
          failure.kind === "checkout"
            ? failure.message
            : `${formatDate(failure.date)}: ${failure.message}`,
        )
        .join(" · ");
      const summaryParts = [`Created ${createdBookings.length} booking(s).`];
      if (unavailableDates.length > 0) {
        summaryParts.push(
          `Skipped ${unavailableDates.length} date(s) with no available service hours.`,
        );
      }
      if (bookingFailureCount > 0) {
        summaryParts.push(`${bookingFailureCount} other booking(s) failed.`);
      }
      if (checkoutFailureCount > 0) {
        summaryParts.push(
          `${checkoutFailureCount} checkout(s) could not be opened.`,
        );
      }
      if (failureDetails) summaryParts.push(failureDetails);
      if (failures.length > 0) {
        toast.error(summaryParts.join(" "));
      } else {
        toast.warning(summaryParts.join(" "));
      }
    } else {
      toast.success(`Created ${createdBookings.length} booking(s).`);
    }
  };

  const retryLoad = () => {
    refetchBookings();
    refetchMonthlyReminders();
    refetchCars();
    refetchMemberships();
    refetchServices();
  };

  const loading = bookingsLoading || carsLoading || servicesLoading;
  const hasLoadError = bookingsError || carsError || servicesError;

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {bookingMode === "Membership"
              ? "Book with a Membership"
              : bookingMode === "Individual"
                ? "Book a Single Wash"
                : "My Bookings"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {bookingMode === "Membership"
              ? "Choose an eligible purchased membership and the dates you want washed."
              : bookingMode === "Individual"
                ? "Book and pay for each selected wash date individually."
                : "Review your one-time washes and appointments covered by purchased memberships."}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={retryLoad}
            disabled={bookingsFetching}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${bookingsFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
          {bookingMode ? (
            <Button type="button" onClick={openForm}>
              <Droplets className="mr-2 h-4 w-4" />
              {bookingMode === "Membership"
                ? "Book with Membership"
                : "Book a Single Wash"}
            </Button>
          ) : (
            <>
              <Button asChild variant="outline">
                <Link to="/customer/bookings/single-wash">
                  <Droplets className="mr-2 h-4 w-4" />
                  Single Wash
                </Link>
              </Button>
              {canLoadMemberships && (
                <Button asChild>
                  <Link to="/customer/bookings/membership-wash">
                    <Droplets className="mr-2 h-4 w-4" />
                    Membership Wash
                  </Link>
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {hasLoadError && (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-medium text-red-800">
              Unable to load your booking information
            </p>
            <p className="mt-1 text-sm text-red-700">
              Please check your connection and try again.
            </p>
          </div>
          <Button variant="outline" onClick={retryLoad}>
            Try again
          </Button>
        </div>
      )}

      {verifiedCars.length === 0 && !carsLoading && !carsError && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Add a car and wait for it to be verified before booking a wash.
        </div>
      )}

      <div className="counter-card-grid">
        {[
          ["Total bookings", totalBookings],
          [
            "Pending",
            bookings.filter((booking) => booking.status === "Pending").length,
          ],
          [
            "In progress",
            bookings.filter((booking) =>
              ["Confirmed", "InProgress"].includes(booking.status),
            ).length,
          ],
          [
            "Completed",
            bookings.filter((booking) => booking.status === "Completed").length,
          ],
        ].map(([title, count]) => (
          <Card key={title}>
            <CardHeader className="pb-2">
              <CardDescription>{title}</CardDescription>
              <CardTitle className="text-2xl">
                {loading ? "…" : count}
              </CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monthly rebooking reminders</CardTitle>
          <CardDescription>
            Get an email 24 hours before your next monthly wash date. This only
            reminds you to book; it does not reserve a slot or charge you.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {monthlyRemindersError ? (
            <p className="text-sm text-red-700">
              Monthly reminders could not be loaded. Refresh and try again.
            </p>
          ) : monthlyReminders.filter(
              (reminder) => reminder.status === "Active",
            ).length === 0 ? (
            <p className="text-sm text-slate-500">
              No active monthly reminders.
            </p>
          ) : (
            <ul className="space-y-2">
              {monthlyReminders
                .filter((reminder) => reminder.status === "Active")
                .map((reminder) => (
                  <li
                    key={reminder._id}
                    className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="text-sm">
                      <p className="font-medium">
                        {reminder.serviceNameSnapshot} ·{" "}
                        {formatDateOnly(reminder.nextOccurrenceDate)}
                      </p>
                      <p className="text-slate-500">
                        Monthly at {reminder.bookingTime}; ends{" "}
                        {formatDateOnly(reminder.endDate)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => stopMonthlyReminder(reminder._id)}
                    >
                      Stop reminders
                    </Button>
                  </li>
                ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-hidden border-border/70 shadow-sm">
        <CardContent className="space-y-5">
          <div className="space-y-3">
            <CollapsibleFilterPanel
              className="max-w-none"
              title={
                <div>
                  <CardTitle>Booking history</CardTitle>
                  <CardDescription>
                    Select a car to see its cleaning status, photos and wash
                    history.
                  </CardDescription>
                </div>
              }
              hasActiveFilters={historyCarId !== "all"}
            >
              <div className="space-y-2">
                <Label htmlFor="history-car-filter">Car history</Label>
                <Select value={historyCarId} onValueChange={setHistoryCarId}>
                  <SelectTrigger id="history-car-filter">
                    <SelectValue placeholder="Select a car" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All cars</SelectItem>
                    {customerCars.map((car) => (
                      <SelectItem key={car._id} value={car._id}>
                        {labelOf(car)}
                        {car.make || car.model
                          ? ` · ${[car.make, car.model].filter(Boolean).join(" ")}`
                          : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CollapsibleFilterPanel>
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">
                Wash type report
              </p>
              <div
                aria-label="Wash type report"
                className="flex flex-wrap gap-2"
                role="tablist"
              >
                <Button
                  type="button"
                  role="tab"
                  aria-selected={historyPaymentType === "All"}
                  variant={historyPaymentType === "All" ? "default" : "outline"}
                  onClick={() => setHistoryPaymentType("All")}
                >
                  All 
                </Button>
                <Button
                  type="button"
                  role="tab"
                  aria-selected={historyPaymentType === "Individual"}
                  variant={
                    historyPaymentType === "Individual" ? "default" : "outline"
                  }
                  onClick={() => setHistoryPaymentType("Individual")}
                >
                  Single wash
                </Button>
                <Button
                  type="button"
                  role="tab"
                  aria-selected={historyPaymentType === "Membership"}
                  variant={
                    historyPaymentType === "Membership" ? "default" : "outline"
                  }
                  onClick={() => setHistoryPaymentType("Membership")}
                >
                  Membership wash
                </Button>
                <Button
                  type="button"
                  role="tab"
                  aria-selected={historyPaymentType === "Requests"}
                  variant={
                    historyPaymentType === "Requests" ? "default" : "outline"
                  }
                  onClick={() => setHistoryPaymentType("Requests")}
                >
                  Schedule requests
                </Button>
              </div>
            </div>
            {selectedHistoryCar ? (
              <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/30 p-4 text-sm sm:grid-cols-4">
                <p>
                  <span className="text-muted-foreground">Car:</span>{" "}
                  <strong className="text-foreground">
                    {labelOf(selectedHistoryCar)}
                  </strong>
                </p>
                <p>
                  <span className="text-muted-foreground">Total washes:</span>{" "}
                  <strong className="text-foreground">
                    {historyBookings.length}
                  </strong>
                </p>
                <p>
                  <span className="text-muted-foreground">In progress:</span>{" "}
                  <strong className="text-foreground">
                    {
                      historyBookings.filter(
                        (booking) =>
                          ["Working", "Paused"].includes(
                            booking.workStatus || "",
                          ) || booking.status === "InProgress",
                      ).length
                    }
                  </strong>
                </p>
                <p>
                  <span className="text-muted-foreground">Completed:</span>{" "}
                  <strong className="text-foreground">
                    {
                      historyBookings.filter(
                        (booking) =>
                          booking.status === "Completed" ||
                          booking.workStatus === "Completed",
                      ).length
                    }
                  </strong>
                </p>
              </div>
            ) : null}
          </div>
          {bookingsLoading || (bookingsFetching && bookings.length === 0) ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Loading your bookings…
            </p>
          ) : bookings.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <CalendarDays className="h-10 w-10 text-primary/40" />
              <h2 className="mt-3 font-semibold text-foreground">
                {historyPaymentType === "All"
                  ? "No bookings yet"
                  : historyPaymentType === "Individual"
                    ? "No single wash bookings yet"
                    : historyPaymentType === "Membership"
                      ? "No membership wash bookings yet"
                      : "No schedule requests"}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {historyPaymentType === "All"
                  ? "Schedule your first car wash to see it here."
                  : historyPaymentType === "Requests"
                    ? "When an admin asks you to approve a schedule change, it will appear here."
                    : `There are no ${
                        historyPaymentType === "Individual"
                          ? "single wash"
                          : "membership wash"
                      } bookings to show.`}
              </p>
              <Button
                className="mt-4"
                onClick={openForm}
                disabled={verifiedCars.length === 0}
              >
                Book a Wash
              </Button>
            </div>
          ) : historyBookings.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
              No wash history found for this car yet.
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm [&>div]:rounded-xl [&>div]:border-0 [&>div]:bg-transparent [&>div]:shadow-none">
              <Table className="min-w-[1120px] [&_td]:text-foreground [&_th]:text-muted-foreground">
                <TableHeader className="bg-muted/40 [&_tr]:border-border">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-12">Date / Time</TableHead>
                    <TableHead className="h-12">Service</TableHead>
                    <TableHead className="h-12">Car / Location</TableHead>
                    <TableHead className="h-12">Payment type</TableHead>
                    <TableHead className="h-12">Amount</TableHead>
                    <TableHead className="h-12">Payment</TableHead>
                    <TableHead className="h-12">Status</TableHead>
                    <TableHead className="h-12 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historyBookings.map((booking) => (
                    <TableRow
                      key={booking._id}
                      className={
                        booking.bookingKind === "Complimentary"
                          ? "bg-primary/5 hover:bg-primary/10"
                          : booking.serviceRecoveryHistory?.length
                            ? "bg-accent/40 hover:bg-accent/70"
                            : "hover:bg-muted/40"
                      }
                    >
                      <TableCell className="whitespace-nowrap">
                        <div className="font-medium text-foreground">
                          {formatDate(booking.bookingDate)}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {idOf(booking.workerId)
                            ? booking.bookingTime
                            : booking.schedulingPreference === "Fixed"
                              ? booking.preferredTimeStart || booking.bookingTime
                              : "Final time after worker assignment"}
                        </div>
                        {booking.schedulingPreference &&
                        booking.schedulingPreference !== "Any" ? (
                          <div className="mt-1 text-xs text-muted-foreground">
                            {requestedAvailabilityLabel(booking)}
                          </div>
                        ) : null}
                        {booking.scheduleOffer?.status === "Pending" ? (
                          <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
                            <span className="font-semibold">
                              Alternative offered:
                            </span>{" "}
                            {formatDate(
                              booking.scheduleOffer.proposedBookingDate,
                            )}{" "}
                            at {booking.scheduleOffer.proposedBookingTime}.{" "}
                            {booking.scheduleOffer.reason}{" "}
                            {Date.parse(booking.scheduleOffer.expiresAt) <=
                            Date.now()
                              ? "This offer expired; your current schedule remains unchanged."
                              : "Your current schedule remains unchanged until you respond."}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="min-w-[220px]">
                        <div className="flex flex-wrap items-center gap-2 font-medium">
                          {booking.bookingKind === "Complimentary" && (
                            <span className="rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                              FREE PLAN
                            </span>
                          )}
                          {booking.bookingKind === "Trial" && (
                            <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                              INTRODUCTORY TRIAL · TRAVEL FEE CASH
                            </span>
                          )}
                          {(booking.serviceRecoveryHistory?.length ?? 0) >
                            0 && (
                            <span className="rounded-full border border-accent-foreground/10 bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
                              MAKE-UP WASH
                            </span>
                          )}
                          <span>
                            {booking.serviceNameSnapshot ||
                              labelOf(booking.serviceId)}
                          </span>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          Cleaning:{" "}
                          {
                            {
                              NotStarted: "Not started",
                              Working: "In progress",
                              Paused: "Paused",
                              Completed: "Completed",
                            }[booking.workStatus || "NotStarted"]
                          }
                        </div>
                        {booking.status === "Completed" && (
                          <BookingReview booking={booking} />
                        )}
                        {booking.status === "InProgress" && (
                          <BookingCompletionCode booking={booking} />
                        )}
                      </TableCell>
                      <TableCell className="min-w-[210px]">
                        <div className="flex items-center gap-3">
                          {typeof booking.carId !== "string" ? (
                            <ListImage
                              source={booking.carId?.imageUrl}
                              alt={`${labelOf(booking.carId)} car`}
                              className="h-11 w-14 rounded-md border border-border"
                            />
                          ) : null}
                          <div>
                            <div className="font-medium">
                              {labelOf(booking.carId)}
                            </div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {labelOf(booking.societyId)} ·{" "}
                              {labelOf(booking.flatId)}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
                          {booking.paymentType === "Membership"
                            ? "Membership-covered wash"
                            : "One-time wash"}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-semibold">
                        {booking.bookingKind === "Complimentary"
                          ? "Free plan service"
                          : booking.amountPayable === 0
                            ? "Covered by membership"
                            : `₹${Number(booking.amountPayable).toLocaleString("en-IN")}`}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                            booking.paymentStatus === "Paid"
                              ? "bg-emerald-500/10 text-emerald-700"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {booking.paymentStatus}
                        </span>
                        {booking.paymentMethod === "Cash" && (
                          <div className="mt-1 text-xs text-muted-foreground">
                            Cash:{" "}
                            {booking.cashCollectionStatus ||
                              (booking.paymentStatus === "Paid"
                                ? "Received"
                                : "NotRecorded")}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusClass(
                            booking.status,
                          )}`}
                        >
                          {booking.status === "InProgress"
                            ? "In progress"
                            : booking.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex min-w-40 flex-wrap justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDetailBooking(booking)}
                          >
                            Details
                          </Button>
                          {booking.scheduleOffer?.status === "Pending" &&
                          Date.parse(booking.scheduleOffer.expiresAt) >
                            Date.now() ? (
                            <>
                              <Button
                                size="sm"
                                disabled={scheduleOfferState.isLoading}
                                onClick={() =>
                                  void respondToScheduleOffer(
                                    booking._id,
                                    "accept",
                                  )
                                }
                              >
                                Accept time
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={scheduleOfferState.isLoading}
                                onClick={() =>
                                  void respondToScheduleOffer(
                                    booking._id,
                                    "decline",
                                  )
                                }
                              >
                                Keep current
                              </Button>
                            </>
                          ) : null}
                          {booking.status !== "Cancelled" &&
                            !monthlyReminders.some(
                              (reminder) =>
                                reminder.status === "Active" &&
                                idOf(reminder.sourceBookingId) === booking._id,
                            ) && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setMonthlyReminderBooking(booking);
                                  setMonthlyReminderEndDate("");
                                }}
                              >
                                Repeat monthly
                              </Button>
                            )}
                          {booking.paymentType === "Individual" &&
                            booking.paymentStatus !== "Paid" &&
                            booking.paymentMethod !== "Cash" &&
                            !["Cancelled", "Completed"].includes(
                              booking.status,
                            ) && (
                              <Button
                                size="sm"
                                disabled={checkoutState.isLoading}
                                onClick={() => startBookingPayment(booking._id)}
                              >
                                {checkoutState.isLoading ? "Opening…" : "Pay"}
                              </Button>
                            )}
                          {booking.paymentType === "Individual" &&
                            booking.paymentStatus !== "Paid" &&
                            booking.paymentMethod !== "Cash" &&
                            !["Cancelled", "Completed"].includes(
                              booking.status,
                            ) && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={walletPaymentState.isLoading}
                                onClick={() => startWalletPayment(booking._id)}
                              >
                                {walletPaymentState.isLoading
                                  ? "Paying…"
                                  : "Wallet"}
                              </Button>
                            )}
                          {booking.paymentMethod === "Cash" &&
                            booking.paymentStatus === "Paid" &&
                            (booking.cashCollectionStatus === "Received" ||
                              (!booking.cashCollectionStatus &&
                                booking.paymentStatus === "Paid")) && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={receiptState.isLoading}
                                onClick={() => downloadCashReceipt(booking._id)}
                              >
                                {receiptState.isLoading
                                  ? "Preparing…"
                                  : "Receipt PDF"}
                              </Button>
                            )}
                          {!["Cancelled", "Completed", "InProgress"].includes(
                            booking.status,
                          ) && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setRescheduleBooking(booking);
                                setRescheduleDate(tomorrow());
                                if (
                                  getIndiaBookingTimestamp(
                                    booking.bookingDate.slice(0, 10),
                                    booking.bookingTime,
                                  ) <
                                  Date.now() + CUSTOMER_RESCHEDULE_NOTICE_MS
                                ) {
                                  toast.error(
                                    "Bookings can only be rescheduled at least 24 hours before their start time.",
                                  );
                                  setRescheduleBooking(null);
                                  return;
                                }
                              }}
                            >
                              Reschedule
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(monthlyReminderBooking)}
        onOpenChange={(open) => {
          if (!open && !createMonthlyReminderState.isLoading) {
            setMonthlyReminderBooking(null);
            setMonthlyReminderEndDate("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Set monthly rebooking reminders</DialogTitle>
            <DialogDescription>
              We’ll email you 24 hours before each monthly date to remind you to
              book this service. No booking or payment will be created.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="monthly-reminder-end-date">
              Last reminder date
            </Label>
            <input
              id="monthly-reminder-end-date"
              type="date"
              value={monthlyReminderEndDate}
              onChange={(event) =>
                setMonthlyReminderEndDate(event.target.value)
              }
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setMonthlyReminderBooking(null)}
              disabled={createMonthlyReminderState.isLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={saveMonthlyReminder}
              disabled={
                !monthlyReminderEndDate || createMonthlyReminderState.isLoading
              }
            >
              {createMonthlyReminderState.isLoading
                ? "Saving…"
                : "Set reminders"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(detailBooking)}
        onOpenChange={(open) => {
          if (!open) setDetailBooking(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Booking details & work timeline</DialogTitle>
            <DialogDescription>
              Worker updates and session start/stop times are shown in India
              time.
            </DialogDescription>
          </DialogHeader>
          {detailBooking ? (
            <div className="space-y-5">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {[
                  ["Booking ID", detailBooking._id],
                  [
                    "Service",
                    detailBooking.serviceNameSnapshot ||
                      labelOf(detailBooking.serviceId),
                  ],
                  [
                    "Scheduled",
                    `${formatDate(detailBooking.bookingDate)} · ${
                      idOf(detailBooking.workerId)
                        ? detailBooking.bookingTime
                        : detailBooking.schedulingPreference === "Fixed"
                          ? detailBooking.preferredTimeStart ||
                            detailBooking.bookingTime
                          : "Final time after worker assignment"
                    }`,
                  ],
                  ...(detailBooking.schedulingPreference &&
                  detailBooking.schedulingPreference !== "Any"
                    ? [[
                        "Requested availability",
                        requestedAvailabilityLabel(detailBooking),
                      ]]
                    : []),
                  ...(!idOf(detailBooking.workerId) &&
                  !["Completed", "Cancelled"].includes(detailBooking.status)
                    ? [["Worker assignment", "Pending"]]
                    : []),
                  ["Vehicle", labelOf(detailBooking.carId)],
                  [
                    "Location",
                    `${labelOf(detailBooking.societyId)} · ${labelOf(detailBooking.flatId)}`,
                  ],
                  ["Booking status", detailBooking.status],
                  ...(detailBooking.customerAttendanceStatus &&
                  detailBooking.customerAttendanceStatus !== "Pending"
                    ? [[
                        "Customer availability",
                        detailBooking.customerAttendanceStatus === "Present"
                          ? "Present / vehicle verified"
                          : detailBooking.customerAttendanceStatus ===
                              "NoShowReported"
                            ? "No-show reported; awaiting review"
                            : "No-show confirmed",
                      ]]
                    : []),
                  ["Work status", detailBooking.workStatus || "Not started"],
                  [
                    "Payment",
                    `${detailBooking.paymentType === "Membership" ? "Membership-covered wash" : "One-time wash"} · ${detailBooking.paymentStatus}`,
                  ],
                  ...(detailBooking.paymentMethod === "Cash"
                    ? [
                        [
                          "Cash collection",
                          detailBooking.cashCollectionStatus ||
                            (detailBooking.paymentStatus === "Paid"
                              ? "Received"
                              : "NotRecorded"),
                        ],
                      ]
                    : []),
                  [
                    "Amount",
                    `₹${Number(detailBooking.amountPayable || 0).toFixed(2)}`,
                  ],
                  [
                    "Worker arrival estimate",
                    detailBooking.workerEtaAt &&
                    !Number.isNaN(new Date(detailBooking.workerEtaAt).getTime())
                      ? new Date(detailBooking.workerEtaAt).toLocaleTimeString(
                          "en-IN",
                          {
                            timeZone: "Asia/Kolkata",
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )
                      : "Not shared yet",
                  ],
                  ["Booking note", detailBooking.remarks || "No booking note"],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="break-words font-medium text-slate-900">
                      {value}
                    </dd>
                  </div>
                ))}
              </dl>
              {typeof detailBooking.carId !== "string" ? (
                <section className="space-y-3">
                  <h3 className="font-semibold">Vehicle details</h3>
                  {detailBooking.carId.imageUrl ? (
                    <ImagePreview
                      src={detailBooking.carId.imageUrl}
                      alt={`${labelOf(detailBooking.carId)} car`}
                      className="h-48 w-full rounded-lg object-cover"
                    />
                  ) : null}
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    {[
                      ["Registration", detailBooking.carId.registrationNumber],
                      [
                        "Make / model",
                        [detailBooking.carId.make, detailBooking.carId.model]
                          .filter(Boolean)
                          .join(" "),
                      ],
                      ["Color", detailBooking.carId.color],
                      ["Vehicle type", detailBooking.carId.carType],
                      ["Parking", detailBooking.carId.parkingSlot],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="font-medium text-slate-900">
                          {value || "—"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ) : null}
              {typeof detailBooking.workerId !== "string" &&
              detailBooking.workerId ? (
                <section className="space-y-3 rounded-lg border p-4">
                  <h3 className="font-semibold">Assigned wash professional</h3>
                  <div className="flex items-center gap-3">
                    {detailBooking.workerId.imageUrl ? (
                      <ImagePreview
                        src={detailBooking.workerId.imageUrl}
                        alt={`${detailBooking.workerId.name || "Worker"} profile`}
                        className="h-14 w-14 rounded-full object-cover"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {detailBooking.workerId.name || "Assigned worker"}
                      </p>
                      <p className="text-sm text-slate-600">
                        {detailBooking.workerId.status || "Worker"}
                      </p>
                    </div>
                  </div>
                  <dl className="grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-500">Phone</dt>
                      <dd className="break-all font-medium">
                        {detailBooking.workerId.phone || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Email</dt>
                      <dd className="break-all font-medium">
                        {detailBooking.workerId.email || "—"}
                      </dd>
                    </div>
                  </dl>
                </section>
              ) : (
                <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                  A worker has not been assigned yet.
                </p>
              )}
              <section>
                <h3 className="mb-2 font-semibold">Cleaning photos</h3>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    ["Before cleaning", detailBooking.beforePhoto],
                    ["After cleaning", detailBooking.afterPhoto],
                  ].map(([label, photo]) => (
                    <figure key={label}>
                      <figcaption className="mb-1 text-sm text-slate-500">
                        {label}
                      </figcaption>
                      {photo ? (
                        <ImagePreview
                          src={photo}
                          alt={label}
                          className="h-40 w-full rounded-md object-cover"
                        />
                      ) : (
                        <p className="flex h-40 items-center justify-center rounded-md bg-slate-100 text-sm text-slate-500">
                          Not uploaded
                        </p>
                      )}
                    </figure>
                  ))}
                </div>
              </section>
              <section>
                <h3 className="mb-2 font-semibold">Cleaning checklist</h3>
                <ul className="grid gap-2 text-sm sm:grid-cols-2">
                  {[
                    ["Exterior wash", "exteriorWash"],
                    ["Interior cleaning", "interiorCleaning"],
                    ["Dashboard", "dashboard"],
                    ["Tyre dressing", "tyreDressing"],
                    ["Vacuum cleaning", "vacuumCleaning"],
                  ].map(([label, key]) => {
                    const checked =
                      detailBooking.cleaningChecklist?.[
                        key as keyof NonNullable<
                          BookingNew["cleaningChecklist"]
                        >
                      ] ?? false;
                    return (
                      <li
                        key={key}
                        className="flex justify-between rounded bg-slate-50 px-3 py-2"
                      >
                        <span>{label}</span>
                        <span
                          className={
                            checked
                              ? "font-medium text-emerald-700"
                              : "text-slate-500"
                          }
                        >
                          {checked ? "Done" : "Pending"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
              <section>
                <h3 className="mb-2 font-semibold">Worker notes</h3>
                <p className="whitespace-pre-wrap text-sm text-slate-600">
                  {detailBooking.workerNotes || "No worker notes"}
                </p>
              </section>
              <section>
                <h3 className="mb-2 font-semibold">
                  Work timeline (India time)
                </h3>
                <ol className="space-y-3 border-l pl-4 text-sm">
                  {(detailBooking.workSessions || []).map((session, index) => (
                    <li key={`${session.startedAt}-${index}`}>
                      <p className="font-medium">
                        {index === 0 ? "Work started" : "Work resumed"}
                      </p>
                      <p className="text-slate-500">
                        {formatWorkTimestamp(session.startedAt)}
                      </p>
                      {session.endedAt ? (
                        <>
                          <p className="mt-1 font-medium">
                            {detailBooking.workStatus === "Completed" &&
                            index ===
                              (detailBooking.workSessions?.length || 0) - 1
                              ? "Work completed"
                              : "Work stopped / paused"}
                          </p>
                          <p className="text-slate-500">
                            {formatWorkTimestamp(session.endedAt)} · Session
                            duration:{" "}
                            {formatWorkDuration(session.durationSeconds)}
                          </p>
                        </>
                      ) : (
                        <p className="text-emerald-700">
                          Active since {formatWorkTimestamp(session.startedAt)}
                        </p>
                      )}
                    </li>
                  ))}
                  {!detailBooking.workSessions?.length &&
                  detailBooking.workCompletedAt ? (
                    <li>
                      <p className="font-medium">Work completed</p>
                      <p className="text-slate-500">
                        {formatWorkTimestamp(detailBooking.workCompletedAt)}
                      </p>
                    </li>
                  ) : null}
                  {!detailBooking.workSessions?.length &&
                  !detailBooking.workCompletedAt ? (
                    <li className="text-slate-500">
                      No work sessions recorded yet.
                    </li>
                  ) : null}
                </ol>
                <p className="mt-3 text-sm font-medium">
                  Total working time:{" "}
                  {formatWorkDuration(detailBooking.totalWorkingSeconds)}
                </p>
              </section>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailBooking(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(rescheduleBooking)}
        onOpenChange={(open) => {
          if (!open) {
            setRescheduleBooking(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reschedule your wash</DialogTitle>
            <DialogDescription>
              Choose an available service date at least 24 hours ahead. The
              service will be scheduled within your society’s operating hours.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="customer-reschedule-date">New date</Label>
              <input
                id="customer-reschedule-date"
                type="date"
                min={tomorrow()}
                value={rescheduleDate}
                onChange={(event) => setRescheduleDate(event.target.value)}
                className="h-10 w-full rounded-md border bg-background px-3"
              />
            </div>
            <div className="space-y-2">
              {rescheduleSlotsQuery.isError ? (
                <p className="text-xs text-red-700" role="alert">
                  Availability could not be loaded. Close and retry.
                </p>
              ) : null}
              {!rescheduleSlotsQuery.isFetching &&
              !rescheduleSlotsQuery.isError &&
              !hasRescheduleAvailability ? (
                <p className="text-xs text-amber-700" role="status">
                  No service hours meet the 24-hour notice requirement for
                  this date.
                </p>
              ) : null}
              {rescheduleSlotsQuery.isFetching ? (
                <p className="text-xs text-slate-500" role="status">
                  Checking service availability…
                </p>
              ) : null}
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRescheduleBooking(null)}
              disabled={updateBookingState.isLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={saveReschedule}
              disabled={
                !rescheduleDate ||
                !hasRescheduleAvailability ||
                updateBookingState.isLoading
              }
            >
              {updateBookingState.isLoading ? "Saving..." : "Save date"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (open) setDialogOpen(true);
          else closeForm();
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <form onSubmit={handleSubmit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>
                {bookingMode === "Membership"
                  ? "Book a membership wash"
                  : "Book a single wash"}
              </DialogTitle>
              <DialogDescription>
                {bookingMode === "Membership"
                  ? "Choose an eligible membership, service dates, and when your car is available."
                  : "Choose a service, dates, and when your car is available. Flexible times are matched to worker capacity; fixed requests are not moved automatically."}
              </DialogDescription>
            </DialogHeader>

            {formError && (
              <div
                role="alert"
                className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
              >
                {formError}
              </div>
            )}

            <section className="space-y-4">
              <h3 className="border-b pb-2 text-sm font-semibold">
              Vehicle and wash details
              </h3>
              <div className="form-fields-grid grid gap-4">
                <div className="space-y-2">
                  <Label htmlFor="booking-car">Car *</Label>
                  <Select
                    value={form.carId}
                    onValueChange={(carId) =>
                      setForm((current) => ({
                        ...current,
                        carId,
                        serviceId: "",
                        paymentType: bookingMode ?? "Individual",
                        membershipId: "",
                      }))
                    }
                  >
                    <SelectTrigger id="booking-car">
                      <SelectValue placeholder="Choose your verified car" />
                    </SelectTrigger>
                    <SelectContent>
                      {verifiedCars.map((car) => (
                        <SelectItem key={car._id} value={car._id}>
                          {[car.registrationNumber, car.make, car.model]
                            .filter(Boolean)
                            .join(" · ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {form.carId && (
                    <div className="flex items-center gap-3 text-xs text-slate-500">
                      {selectedCar?.imageUrl ? (
                        <ImagePreview
                          src={selectedCar.imageUrl}
                          alt={`${selectedCar.registrationNumber} car`}
                          className="h-16 w-24 rounded object-cover"
                        />
                      ) : null}
                      <span>
                        {labelOf(selectedCar?.societyId)} ·{" "}
                        {labelOf(selectedCar?.flatId)}
                      </span>
                    </div>
                  )}
                  {selectedCar ? (
                    <p className="text-xs text-muted-foreground">
                      This booking uses the car's verified service location.
                      Request location changes through Support; they require
                      coverage approval before the booking is updated.
                    </p>
                  ) : null}
                </div>

                {isMembershipFlow ? (
                  <p className="text-sm text-slate-600">
                    The daily wash service is included with your selected
                    membership plan.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="booking-service">
                      Wash service (per selected day) *
                    </Label>
                    <Select
                      value={form.serviceId}
                      onValueChange={(serviceId) =>
                        setForm((current) => ({
                          ...current,
                          serviceId,
                          paymentType: bookingMode ?? "Individual",
                          membershipId: "",
                        }))
                      }
                    >
                      <SelectTrigger id="booking-service">
                        <SelectValue placeholder="Choose a wash service" />
                      </SelectTrigger>
                      <SelectContent>
                        {services.map((service) => (
                          <SelectItem key={service._id} value={service._id}>
                            {service.name} · ₹{service.price}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {form.serviceId && (
                      <p className="text-xs text-slate-500">
                        {
                          services.find(
                            (service) => service._id === form.serviceId,
                          )?.description
                        }
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-2">
                  {!bookingMode && (
                    <>
                      <Label htmlFor="booking-payment-type">
                        How to pay for this wash? *
                      </Label>
                      <Select
                        value={form.paymentType}
                        onValueChange={(
                          paymentType: "Individual" | "Membership",
                        ) =>
                          setForm((current) => ({
                            ...current,
                            paymentType,
                            startDate:
                              paymentType === "Individual"
                                ? ""
                                : current.startDate,
                            endDate:
                              paymentType === "Individual"
                                ? ""
                                : current.endDate,
                            membershipId:
                              paymentType === "Membership"
                                ? current.membershipId
                                : "",
                          }))
                        }
                      >
                        <SelectTrigger id="booking-payment-type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Individual">
                            Pay individually (one-time)
                          </SelectItem>
                          {eligibleMemberships.length > 0 && (
                            <SelectItem value="Membership">
                              Use purchased membership
                            </SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                    </>
                  )}
                  {(bookingMode === "Membership" ||
                    (!bookingMode && form.paymentType === "Membership")) &&
                    (eligibleMemberships.length > 0 ? (
                      <div className="space-y-2">
                        <Label htmlFor="booking-membership">
                          Eligible membership *
                        </Label>
                        <Select
                          value={form.membershipId}
                          onValueChange={(membershipId) =>
                            setForm((current) => ({ ...current, membershipId }))
                          }
                        >
                          <SelectTrigger id="booking-membership">
                            <SelectValue placeholder="Choose a purchased membership" />
                          </SelectTrigger>
                          <SelectContent>
                            {eligibleMemberships.map((membership) => {
                              const plan = membership.planId;
                              const planName =
                                typeof plan === "object" && plan.name
                                  ? plan.name
                                  : "Purchased membership";
                              const remainingWashes =
                                Number(membership.includedWashes ?? 0) -
                                Number(membership.usedWashes ?? 0) -
                                Number(membership.reservedWashes ?? 0);

                              return (
                                <SelectItem
                                  key={membership._id}
                                  value={membership._id}
                                >
                                  {planName} · {remainingWashes} washes
                                  remaining
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        {membershipsLoading
                          ? "Loading your purchased memberships…"
                          : membershipsError
                            ? "Could not load memberships. Try refreshing before booking."
                            : rangeDates.length === 0
                              ? "Choose dates first to check membership eligibility."
                              : "No active, paid membership with enough washes for the selected dates matches this car."}
                      </p>
                    ))}
                  {canLoadMemberships && bookingMode !== "Membership" && (
                    <p className="text-xs text-slate-500">
                      Want a multi-wash plan instead?{" "}
                      <Link
                        to="/customer/memberships"
                        className="font-medium text-primary underline underline-offset-2"
                      >
                        Browse Membership Plans
                      </Link>
                      .
                    </p>
                  )}
                </div>
                {form.paymentType === "Individual" && (
                  <div className="space-y-2">
                    <Label htmlFor="booking-individual-payment">
                      Payment method *
                    </Label>
                    <Select
                      value={form.paymentMethod}
                      onValueChange={(
                        paymentMethod: "Stripe" | "Cash" | "UPI",
                      ) =>
                        setForm((current) => ({ ...current, paymentMethod }))
                      }
                    >
                      <SelectTrigger id="booking-individual-payment">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="UPI">Pay online with UPI</SelectItem>
                        <SelectItem value="Stripe">
                          Pay online by card
                        </SelectItem>
                        <SelectItem value="Cash">
                          Pay offline (cash or UPI)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </section>

            <section className="space-y-4">
              <div className="border-b pb-2">
                <Label>
                  {isMembershipFlow ? "Wash date range *" : "Wash date *"}
                </Label>
                <p className="mt-1 text-xs text-slate-500">
                  {isMembershipFlow
                    ? "Choose a date range covered by your membership. Your society’s configured operating hours and available workers determine the service schedule."
                    : "Choose one date, from today through the next 3 days. Your society’s configured operating hours and available workers determine the service schedule."}
                </p>
              </div>
              {isMembershipFlow ? (
                <div className="form-fields-grid grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="booking-start-date">Start date *</Label>
                    <input
                      id="booking-start-date"
                      type="date"
                      min={today()}
                      value={form.startDate}
                      onChange={(event) =>
                        setForm((current) => {
                          const maxEndDate = maxBookingEndDate(
                            event.target.value,
                          );
                          return {
                            ...current,
                            startDate: event.target.value,
                            endDate:
                              current.endDate &&
                              (current.endDate < event.target.value ||
                                (maxEndDate &&
                                  current.endDate > maxEndDate))
                                ? maxEndDate || event.target.value
                                : current.endDate,
                            paymentType: bookingMode ?? "Individual",
                            membershipId: "",
                          };
                        })
                      }
                      className="h-10 w-full rounded-md border bg-background px-3"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="booking-end-date">End date *</Label>
                    <input
                      id="booking-end-date"
                      type="date"
                      min={form.startDate || today()}
                      value={form.endDate}
                      max={maxBookingEndDate(form.startDate)}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          endDate: event.target.value,
                          paymentType: bookingMode ?? "Individual",
                          membershipId: "",
                        }))
                      }
                      className="h-10 w-full rounded-md border bg-background px-3"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="booking-date">Booking date *</Label>
                  <input
                    id="booking-date"
                    type="date"
                    min={today()}
                    max={maxSingleWashBookingDate()}
                    value={form.startDate}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        startDate: event.target.value,
                        endDate: "",
                        paymentType: "Individual",
                        membershipId: "",
                      }))
                    }
                    className="h-10 w-full rounded-md border bg-background px-3"
                  />
                </div>
              )}
              <div className="space-y-3 rounded-lg border p-3">
                <div className="space-y-1">
                  <Label htmlFor="booking-scheduling-preference">
                    When is your car available?
                  </Label>
                  <Select
                    value={form.schedulingPreference}
                    onValueChange={(value: "Any" | "Window" | "Fixed") =>
                      setForm((current) => ({
                        ...current,
                        schedulingPreference: value,
                      }))
                    }
                  >
                    <SelectTrigger id="booking-scheduling-preference">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Any">
                        Any time during operating hours
                      </SelectItem>
                      <SelectItem value="Window">
                        Flexible availability window
                      </SelectItem>
                      <SelectItem value="Fixed">Fixed start time</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {form.schedulingPreference !== "Any" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="booking-preferred-time-start">
                        {form.schedulingPreference === "Fixed"
                          ? "Service time *"
                          : "Available from *"}
                      </Label>
                      <input
                        id="booking-preferred-time-start"
                        type="time"
                        required
                        value={form.preferredTimeStart}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            preferredTimeStart: event.target.value,
                          }))
                        }
                        className="h-10 w-full rounded-md border bg-background px-3"
                      />
                    </div>
                    {form.schedulingPreference === "Window" ? (
                      <div className="space-y-2">
                        <Label htmlFor="booking-preferred-time-end">
                          Available until *
                        </Label>
                        <input
                          id="booking-preferred-time-end"
                          type="time"
                          required
                          value={form.preferredTimeEnd}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              preferredTimeEnd: event.target.value,
                            }))
                          }
                          className="h-10 w-full rounded-md border bg-background px-3"
                        />
                      </div>
                    ) : null}
                  </div>
                ) : null}
                <p className="text-xs text-slate-600">
                  {form.schedulingPreference === "Window"
                    ? "The wash will start within this window and finish before it ends, subject to worker availability."
                    : form.schedulingPreference === "Fixed"
                      ? "A fixed-time request will not be moved automatically. If no worker is available, admin coordination is required."
                      : "The system will choose a time that fits operating hours and available worker capacity."}
                </p>
              </div>
              {availableSlotsQuery.isError ? (
                <p className="text-xs text-red-700" role="alert">
                  Service availability could not be loaded. Retry before
                  booking.
                </p>
              ) : null}
              {operationsNotice ? (
                <p className="text-xs text-amber-700" role="status">
                  {operationsNotice}
                </p>
              ) : null}
              {availableSlotsQuery.isFetching ? (
                <p className="text-xs text-slate-500" role="status">
                  Checking service availability…
                </p>
              ) : null}
              {!availableSlotsQuery.isFetching &&
              !availableSlotsQuery.isError &&
              rangeDates.length > 0 ? (
                <p className="text-xs text-slate-600" role="status">
                  {bookableDates.length} date(s) have operating hours. The
                  service time will follow your preference and worker availability.
                </p>
              ) : null}
            </section>

            <div className="space-y-2">
              <Label htmlFor="booking-remarks">
                Gate, entry, and parking instructions (optional)
              </Label>
              <Textarea
                id="booking-remarks"
                maxLength={1000}
                placeholder="Help the worker find your vehicle: gate/security instructions, parking access, etc."
                value={form.remarks}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    remarks: event.target.value,
                  }))
                }
              />
            </div>

            {isMembershipPayment ? (
              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                <span className="text-slate-500">Covered by membership</span>
                <span className="float-right font-semibold text-slate-900">
                  ₹0
                </span>
              </div>
            ) : selectedService ? (
              <div className="rounded-lg bg-slate-50 p-3 text-sm">
                <span className="text-slate-500">Amount due</span>
                <span className="float-right font-semibold text-slate-900">
                  ₹{selectedService.price}
                </span>
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={closeForm}
                disabled={isBookingMutationLoading}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  isBookingMutationLoading ||
                  verifiedCars.length === 0 ||
                  (!isMembershipFlow && services.length === 0) ||
                  (isMembershipFlow &&
                    (!selectedMembership || !membershipServiceId))
                }
              >
                {isBookingMutationLoading ? "Booking…" : "Confirm booking"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomerBookings;
