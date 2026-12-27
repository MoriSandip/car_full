import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Download,
  CalendarCheck,
  Clock,
  CheckCircle2,
  Eye,
  Plus,
  Search,
  RefreshCw,
  XCircle,
  WalletCards,
  ChevronDown,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import ImagePreview from "@/components/ImagePreview";
import { resolveImageUrl } from "@/utils/imageUrl";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import RequestSoftDeleteAction from "@/components/layout/RequestSoftDeleteAction";
import ListImage from "@/components/ListImage";
import ListPagination from "@/components/ListPagination";
import IconActionButton from "@/components/IconActionButton";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { useGetCarsQuery } from "@/redux/features/car/carApi";
import { useGetFlatsQuery } from "@/redux/features/flat/flatApi";
import { useGetWashServicesQuery } from "@/redux/features/washService/washServiceApi";
import { useGetComplimentaryWashServicesQuery } from "@/redux/features/complimentaryWashService/complimentaryWashServiceApi";
import { useGetSocietiesQuery } from "@/redux/features/society/societyApi";
import { useGetMembershipsQuery } from "@/redux/features/membership/membershipApi";
import { useGetMyCompanyFeaturesQuery } from "@/redux/features/settings/settingsApi";

import {
  type BookingStatus,
  useChangeBookingStatusMutation,
  useReviewCustomerNoShowMutation,
  useCreateBookingsBatchMutation,
  useCreateComplimentaryBookingMutation,
  useDeleteBookingMutation,
  useGrantMembershipWashRecoveryMutation,
  useGetBookingsQuery,
  useLazyGetBookingsQuery,
  useUpdateBookingMutation,
  useRecordOfflineBookingPaymentMutation,
} from "@/redux/features/bookingNew/bookingNewApi";

// Dynamic API responses are normalized throughout this legacy page.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecord = Record<string, any>;
type PaymentType = "Membership" | "Individual";
type DialogMode = "add" | "view";
type BookingFlow = "manage" | "individual" | "membership" | "complimentary";

type BookingForm = {
  societyId: string;
  flatId: string;
  carId: string;
  serviceId: string;
  membershipId: string;
  startDate: string;
  endDate: string;
  bookingTime: string;
  paymentType: PaymentType;
  remarks: string;
};

type MembershipBookingGroup = {
  id: string;
  name: string;
  bookings: AnyRecord[];
};

type BookingTableRow =
  | { kind: "customer"; group: MembershipBookingGroup }
  | { kind: "booking"; booking: AnyRecord; index: number };

const initialForm: BookingForm = {
  societyId: "",
  flatId: "",
  carId: "",
  serviceId: "",
  membershipId: "",
  startDate: "",
  endDate: "",
  bookingTime: "",
  paymentType: "Individual",
  remarks: "",
};

const bookingStatuses: BookingStatus[] = [
  "Pending",
  "Confirmed",
  "InProgress",
  "Completed",
  "Cancelled",
];

const getArray = (response: unknown): AnyRecord[] => {
  if (Array.isArray(response)) return response;
  if (!response || typeof response !== "object") return [];

  const obj = response as AnyRecord;

  const candidates = [
    obj.data,
    obj.data?.data,
    obj.data?.result,
    obj.data?.results,
    obj.data?.items,
    obj.data?.docs,
    obj.data?.memberships,
    obj.data?.bookings,
    obj.result,
    obj.results,
    obj.items,
    obj.docs,
    obj.memberships,
    obj.bookings,
  ];

  return candidates.find(Array.isArray) ?? [];
};

const idOf = (value: unknown): string => {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (!value || typeof value !== "object") return "";

  const obj = value as AnyRecord;
  const id = obj._id ?? obj.id;

  return id == null ? "" : String(id);
};

const relationId = (item: AnyRecord, keys: string[]): string => {
  for (const key of keys) {
    const value = item?.[key];

    if (value !== undefined && value !== null && value !== "") {
      return idOf(value);
    }
  }

  return "";
};

const membershipWashServiceId = (membership?: AnyRecord): string =>
  idOf(membership?.dailyWashServiceIdSnapshot) ||
  idOf(membership?.planId?.dailyWashServiceId);

const labelOf = (item: AnyRecord, keys: string[]): string => {
  for (const key of keys) {
    const value = item?.[key];

    if (value !== undefined && value !== null && String(value).trim()) {
      return String(value);
    }
  }

  return idOf(item) || "Unnamed";
};

const groupMembershipBookings = (
  bookings: AnyRecord[],
): MembershipBookingGroup[] => {
  const groups = new Map<string, MembershipBookingGroup>();

  bookings.forEach((booking, index) => {
    const customer =
      booking.customerId && typeof booking.customerId === "object"
        ? booking.customerId
        : {};
    const car =
      booking.carId && typeof booking.carId === "object"
        ? booking.carId
        : {};
    const customerId = relationId(booking, ["customerId", "customer"]);
    const ownerEmail = String(car.ownerEmail ?? "").trim().toLowerCase();
    const ownerName = String(car.ownerName ?? car.customerName ?? "").trim();
    const name =
      String(customer.name ?? customer.fullName ?? customer.email ?? "").trim() ||
      ownerName ||
      ownerEmail ||
      (customerId ? `Customer ${customerId}` : "Customer details unavailable");
    const id = customerId
      ? `customer:${customerId}`
      : ownerEmail
        ? `email:${ownerEmail}`
        : ownerName
          ? `name:${ownerName.toLowerCase()}`
          : `booking:${idOf(booking) || index}`;
    const group = groups.get(id) ?? { id, name, bookings: [] };
    group.bookings.push(booking);
    groups.set(id, group);
  });

  return Array.from(groups.values()).sort((left, right) =>
    left.name.localeCompare(right.name),
  );
};

const bookingCarDetails = (booking: AnyRecord): string => {
  const car = booking.carId;
  if (!car) return "—";
  if (typeof car === "string") return car;

  const registration = String(
    car.registrationNumber ?? car.carNumber ?? car.name ?? "",
  ).trim();
  const makeAndModel = [car.make ?? car.brand, car.model]
    .filter(Boolean)
    .join(" ");

  return [registration, makeAndModel].filter(Boolean).join(" — ") ||
    idOf(car) ||
    "—";
};

const errorMessage = (error: unknown, fallback: string): string => {
  if (!error || typeof error !== "object") return fallback;

  const details = error as {
    data?: { message?: unknown; error?: unknown };
    message?: unknown;
  };
  const message =
    details.data?.message ?? details.data?.error ?? details.message;
  return typeof message === "string" ? message : fallback;
};

const formatDate = (value: unknown): string => {
  if (!value) return "—";

  const date = new Date(String(value));

  return Number.isNaN(date.getTime())
    ? String(value)
    : date.toLocaleDateString();
};

const formatWorkTimestamp = (value: unknown): string => {
  if (!value) return "—";
  const date = new Date(String(value));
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

const formatWorkDuration = (value: unknown): string => {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
};

const getDateRange = (startDate: string, endDate: string): string[] => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return [];
  }

  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    start > end ||
    start.toISOString().slice(0, 10) !== startDate ||
    end.toISOString().slice(0, 10) !== endDate
  ) {
    return [];
  }

  const dates: string[] = [];
  for (let timestamp = start.getTime(); timestamp <= end.getTime(); timestamp += 86400000) {
    dates.push(new Date(timestamp).toISOString().slice(0, 10));
  }
  return dates;
};

const localDateInputValue = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const statusClass = (status: string) => {
  switch (status) {
    case "Completed":
      return "bg-green-100 text-green-700";
    case "Cancelled":
      return "bg-red-100 text-red-700";
    case "InProgress":
      return "bg-blue-100 text-blue-700";
    case "Confirmed":
      return "bg-purple-100 text-purple-700";
    default:
      return "bg-amber-100 text-amber-700";
  }
};

const BookingPage: React.FC<{ flow?: BookingFlow }> = ({ flow = "manage" }) => {
  const { data: companyFeaturesResponse } = useGetMyCompanyFeaturesQuery();
  const canImportExport =
    companyFeaturesResponse?.data?.features?.dataImportExport !== false;
  const canReschedule =
    companyFeaturesResponse?.data?.features?.taskRescheduling !== false;
  const [form, setForm] = useState<BookingForm>({ ...initialForm });
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const {
    page,
    setPage,
    sortBy,
    sortOrder,
    sortByColumn,
    pageSize,
  } = useServerTable("bookingDate");
  const [fetchBookings] = useLazyGetBookingsQuery();

  const [formOpen, setFormOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [offlinePaymentOpen, setOfflinePaymentOpen] = useState(false);
  const [complimentaryOpen, setComplimentaryOpen] = useState(false);
  const [complimentaryError, setComplimentaryError] = useState("");
  const [complimentaryForm, setComplimentaryForm] = useState({
    membershipId: "",
    complimentaryServiceId: "",
    bookingDate: "",
    bookingTime: "09:00",
  });
  const [offlinePaymentMethod, setOfflinePaymentMethod] =
    useState<"Cash" | "UPI">("Cash");
  const [offlinePaymentReference, setOfflinePaymentReference] = useState("");
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [makeUpOpen, setMakeUpOpen] = useState(false);
  const [makeUpDate, setMakeUpDate] = useState("");
  const [makeUpTime, setMakeUpTime] = useState("09:00");
  const [makeUpReason, setMakeUpReason] = useState("Worker unavailable");
  const [createdBookingDates, setCreatedBookingDates] = useState<string[]>([]);
  const [isCreatingDateRange, setIsCreatingDateRange] = useState(false);
  const [createSummary, setCreateSummary] = useState<{
    created: number;
    skipped: number;
    failed: number;
  } | null>(null);
  const [dialogMode, setDialogMode] = useState<DialogMode>("add");
  const [selectedBooking, setSelectedBooking] =
    useState<AnyRecord | null>(null);
  const [actionError, setActionError] = useState("");
  const [expandedMembershipGroups, setExpandedMembershipGroups] = useState<
    Record<string, boolean>
  >({});
  const [membershipBookings, setMembershipBookings] = useState<AnyRecord[]>([]);
  const [membershipBookingsLoading, setMembershipBookingsLoading] =
    useState(false);
  const [membershipBookingsError, setMembershipBookingsError] = useState("");

  useEffect(() => {
    if (flow === "complimentary") setComplimentaryOpen(true);
  }, [flow]);

  const {
    data: bookingResponse,
    currentData: currentBookingResponse,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetBookingsQuery({
    searchTerm,
    status: statusFilter === "All" ? undefined : statusFilter,
    paymentType:
      flow === "individual"
        ? "Individual"
        : flow === "membership"
          ? "Membership"
          : undefined,
    page: flow === "membership" ? 1 : page,
    limit: flow === "membership" ? 100 : pageSize,
    sortBy,
    sortOrder,
  });

  useEffect(() => {
    if (flow !== "membership") {
      setMembershipBookings([]);
      setMembershipBookingsError("");
      setMembershipBookingsLoading(false);
      return;
    }

    if (!currentBookingResponse) {
      setMembershipBookings([]);
      setMembershipBookingsError("");
      setMembershipBookingsLoading(true);
      return;
    }

    let isCurrent = true;
    setMembershipBookings([]);
    setMembershipBookingsError("");
    setMembershipBookingsLoading(true);

    const filters = {
      searchTerm,
      status: statusFilter === "All" ? undefined : statusFilter,
      paymentType: "Membership",
      limit: 100,
      sortBy,
      sortOrder,
    };

    const loadMembershipBookings = async () => {
      try {
        const allBookings = getArray(currentBookingResponse);
        const firstPageResponse = currentBookingResponse as AnyRecord;
        const firstPageMeta =
          firstPageResponse.meta ?? firstPageResponse.data?.meta ?? {};
        const pageCount = Math.max(
          1,
          Number(firstPageMeta.totalPage ?? firstPageMeta.totalPages ?? 1),
        );

        for (let bookingPage = 2; bookingPage <= pageCount; bookingPage += 1) {
          const response = await fetchBookings({
            ...filters,
            page: bookingPage,
          }).unwrap();
          allBookings.push(...getArray(response));
        }

        if (isCurrent) setMembershipBookings(allBookings);
      } catch (error: unknown) {
        if (isCurrent) {
          setMembershipBookingsError(
            errorMessage(error, "Unable to load customer booking groups."),
          );
        }
      } finally {
        if (isCurrent) setMembershipBookingsLoading(false);
      }
    };

    void loadMembershipBookings();
    return () => {
      isCurrent = false;
    };
  }, [
    currentBookingResponse,
    fetchBookings,
    flow,
    searchTerm,
    sortBy,
    sortOrder,
    statusFilter,
  ]);

  const { data: societyResponse, isLoading: societiesLoading } =
    useGetSocietiesQuery();

  const { data: flatResponse, isLoading: flatsLoading } =
    useGetFlatsQuery();

  const { data: carResponse, isLoading: carsLoading } =
    useGetCarsQuery();

  const { data: serviceResponse, isLoading: servicesLoading } =
    useGetWashServicesQuery({
      status: "Active",
      page: 1,
      limit: 100,
    });

  // Load active, paid memberships for the Membership booking dropdown.
  const {
    data: membershipResponse,
    isLoading: membershipsLoading,
    isFetching: membershipsFetching,
    isError: membershipsError,
    refetch: refetchMemberships,
  } = useGetMembershipsQuery({
    status: "Active",
    paymentStatus: "Paid",
    societyId: form.societyId || undefined,
    flatId: form.flatId || undefined,
    carId: form.carId || undefined,
    page: 1,
    limit: 100,
  });

  const [createBookingsBatch, createBatchState] =
    useCreateBookingsBatchMutation();
  const [createComplimentaryBooking, complimentaryState] =
    useCreateComplimentaryBookingMutation();
  const { data: bonusMembershipResponse, isLoading: bonusMembershipsLoading } =
    useGetMembershipsQuery({
      status: "Active",
      paymentStatus: "Paid",
      page: 1,
      limit: 100,
    });
  const {
    data: complimentaryServiceResponse,
    isLoading: complimentaryServicesLoading,
    isError: complimentaryServicesError,
    refetch: refetchComplimentaryServices,
  } = useGetComplimentaryWashServicesQuery(
    { status: "Active", page: 1, limit: 100 },
    { skip: flow !== "complimentary" },
  );
  const bookingDates = useMemo(
    () =>
      form.paymentType === "Individual"
        ? form.startDate
          ? [form.startDate]
          : []
        : getDateRange(form.startDate, form.endDate),
    [form.paymentType, form.startDate, form.endDate],
  );

  const [changeStatus, changeStatusState] =
    useChangeBookingStatusMutation();
  const [reviewCustomerNoShow, reviewNoShowState] =
    useReviewCustomerNoShowMutation();

  const [deleteBooking, deleteState] = useDeleteBookingMutation();
  const [updateBooking, updateBookingState] = useUpdateBookingMutation();
  const [grantMakeUpWash, makeUpState] =
    useGrantMembershipWashRecoveryMutation();
  const [recordOfflinePayment, offlinePaymentState] =
    useRecordOfflineBookingPaymentMutation();

  const societies = useMemo(
    () => getArray(societyResponse),
    [societyResponse],
  );

  const flats = useMemo(
    () => getArray(flatResponse),
    [flatResponse],
  );

  const cars = useMemo(
    () => getArray(carResponse),
    [carResponse],
  );

  const services = useMemo(
    () => getArray(serviceResponse),
    [serviceResponse],
  );

  const memberships = useMemo(
    () => getArray(membershipResponse),
    [membershipResponse],
  );

  const bonusMemberships = useMemo(
    () =>
      getArray(bonusMembershipResponse).filter(
        (membership) => membership.planId?.billingCycle === "Monthly",
      ),
    [bonusMembershipResponse],
  );

  const bookings = useMemo(
    () => getArray(bookingResponse),
    [bookingResponse],
  );
  const membershipGroups = useMemo(() => {
    if (flow !== "membership") return [];
    return groupMembershipBookings(membershipBookings);
  }, [flow, membershipBookings]);
  const bookingTableRows = useMemo<BookingTableRow[]>(() => {
    if (flow !== "membership") {
      return bookings.map((booking, index) => ({
        kind: "booking",
        booking,
        index,
      }));
    }

    const firstCustomer = (page - 1) * pageSize;
    return membershipGroups
      .slice(firstCustomer, firstCustomer + pageSize)
      .flatMap((group) => [
        { kind: "customer" as const, group },
        ...(expandedMembershipGroups[group.id]
          ? group.bookings.map((booking, index) => ({
              kind: "booking" as const,
              booking,
              index,
            }))
          : []),
      ]);
  }, [
    bookings,
    expandedMembershipGroups,
    flow,
    membershipGroups,
    page,
    pageSize,
  ]);
  const bookingRangeCards = useMemo(() => {
    const sorted = [...bookings].sort((left, right) => {
      const leftKey = [
        relationId(left, ["customerId", "customer"]),
        relationId(left, ["societyId", "society"]),
        relationId(left, ["flatId", "flat"]),
        relationId(left, ["carId", "car"]),
        String(left.serviceNameSnapshot ?? left.serviceId?.name ?? ""),
        String(left.bookingTime ?? ""),
      ].join("|");
      const rightKey = [
        relationId(right, ["customerId", "customer"]),
        relationId(right, ["societyId", "society"]),
        relationId(right, ["flatId", "flat"]),
        relationId(right, ["carId", "car"]),
        String(right.serviceNameSnapshot ?? right.serviceId?.name ?? ""),
        String(right.bookingTime ?? ""),
      ].join("|");
      if (leftKey !== rightKey) return leftKey.localeCompare(rightKey);
      return String(left.bookingDate).localeCompare(String(right.bookingDate));
    });

    type Range = {
      key: string;
      startDate: string;
      endDate: string;
      bookings: AnyRecord[];
      booking: AnyRecord;
    };
    const cards: Range[] = [];

    sorted.forEach((booking) => {
      const key = [
        relationId(booking, ["customerId", "customer"]),
        relationId(booking, ["societyId", "society"]),
        relationId(booking, ["flatId", "flat"]),
        relationId(booking, ["carId", "car"]),
        String(booking.serviceNameSnapshot ?? booking.serviceId?.name ?? ""),
        String(booking.bookingTime ?? ""),
      ].join("|");
      const date = String(booking.bookingDate).slice(0, 10);
      const card = cards.find((item) => {
        if (item.key !== key) return false;
        const end = new Date(`${item.endDate}T00:00:00Z`);
        end.setUTCDate(end.getUTCDate() + 1);
        return end.toISOString().slice(0, 10) === date;
      });
      if (!card) {
        cards.push({ key, startDate: date, endDate: date, bookings: [booking], booking });
      } else {
        card.endDate = date;
        card.bookings.push(booking);
      }
    });

    return cards;
  }, [bookings]);

  const meta =
    (bookingResponse as AnyRecord | undefined)?.meta ??
    (bookingResponse as AnyRecord | undefined)?.data?.meta ??
    {};

  const totalPages = Math.max(
    1,
    Number(meta.totalPage ?? meta.totalPages ?? 1),
  );

  const totalRecords = Number(meta.total ?? bookings.length);

  const stats = useMemo(() => {
    return {
      total: totalRecords,
      pending: bookings.filter(
        (item) => item.status === "Pending",
      ).length,
      active: bookings.filter((item) =>
        ["Confirmed", "InProgress"].includes(item.status),
      ).length,
      completed: bookings.filter(
        (item) => item.status === "Completed",
      ).length,
    };
  }, [bookings, totalRecords]);

  const updateForm = <K extends keyof BookingForm>(
    key: K,
    value: BookingForm[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const openAddForm = () => {
    setSelectedBooking(null);
    setForm({
      ...initialForm,
      paymentType: flow === "membership" ? "Membership" : "Individual",
    });
    setCreatedBookingDates([]);
    setCreateSummary(null);
    setDialogMode("add");
    setActionError("");
    setFormOpen(true);
  };

  const openViewForm = (booking: AnyRecord) => {
    setSelectedBooking(booking);
    setDialogMode("view");
    setActionError("");
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setSelectedBooking(null);
    setCreatedBookingDates([]);
    setCreateSummary(null);
    setActionError("");
  };

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setActionError("");

    const selectedMembership = filteredMemberships.find(
      (membership) => idOf(membership) === form.membershipId,
    );
    const bookingServiceId =
      form.paymentType === "Membership"
        ? membershipWashServiceId(selectedMembership)
        : form.serviceId;

    if (
      !form.societyId ||
      !form.flatId ||
      !form.carId ||
      !form.startDate ||
      (form.paymentType === "Membership" && !form.endDate) ||
      !form.bookingTime
    ) {
      setActionError("Complete all required fields.");
      return;
    }

    if (bookingDates.length === 0) {
      setActionError("Choose a valid date range with the start date on or before the end date.");
      return;
    }

    if (form.paymentType === "Individual" && !form.serviceId) {
      setActionError("Please select a wash service.");
      return;
    }

    if (
      form.paymentType === "Membership" &&
      !form.membershipId
    ) {
      setActionError("Please select a membership.");
      return;
    }

    if (form.paymentType === "Membership" && !bookingServiceId) {
      setActionError(
        "The selected membership has no daily wash service configured. Contact support.",
      );
      return;
    }

    if (bookingDates.length === 0) {
      setActionError("Choose a valid date range.");
      return;
    }

    const datesToBook = bookingDates.filter(
      (date) => !createdBookingDates.includes(date),
    );
    if (datesToBook.length === 0) {
      setActionError("Bookings have already been created for every selected date.");
      return;
    }

    if (form.paymentType === "Membership") {
      const remainingWashes = selectedMembership
        ? Math.max(
            0,
            Number(selectedMembership.includedWashes ?? 0) -
              Number(selectedMembership.usedWashes ?? 0) -
              Number(selectedMembership.reservedWashes ?? 0),
          )
        : 0;
      if (remainingWashes < 1) {
        setActionError(
          `This membership has ${remainingWashes} washes remaining, but this date range requires one available wash. No booking was created.`,
        );
        return;
      }
    }

    const createdDates = new Set(createdBookingDates);
    const failedDates: { date: string; message: string }[] = [];
    let newlyCreated = 0;

    setIsCreatingDateRange(true);
    try {
      const result = await createBookingsBatch({
        bookings: [{
          societyId: form.societyId,
          flatId: form.flatId,
          carId: form.carId,
          serviceId: bookingServiceId,
          membershipId:
            form.paymentType === "Membership"
              ? form.membershipId
              : undefined,
          bookingDate: datesToBook[0],
          ...(form.paymentType === "Membership"
            ? { startDate: form.startDate, endDate: form.endDate }
            : {}),
          bookingTime: form.bookingTime,
          paymentType: form.paymentType,
          remarks: form.remarks.trim(),
        }],
      }).unwrap();
      if (result.data.created.length > 0) {
        bookingDates.forEach((date) => createdDates.add(date));
      }
      newlyCreated = result.data.created.length;
      failedDates.push(
        ...result.data.failures.map(({ bookingDate, message }) => ({
          date: bookingDate,
          message,
        })),
      );

      setCreatedBookingDates(Array.from(createdDates));
      const summary = {
        created: newlyCreated,
        skipped: 0,
        failed: failedDates.length,
      };
      setCreateSummary(summary);
      refetch();
      refetchMemberships();

      if (failedDates.length > 0) {
        const failures = failedDates
          .map(({ date, message: reason }) => `${formatDate(date)}: ${reason}`)
          .join("; ");
        const message = `Created ${summary.created} booking${summary.created === 1 ? "" : "s"}; skipped ${summary.skipped} date${summary.skipped === 1 ? "" : "s"}; ${summary.failed} booking${summary.failed === 1 ? "" : "s"} failed. Successful dates will not be submitted again. ${failures}`;
        setActionError(message);
        toast.error(message);
      } else {
        setActionError("");
        toast.success(
          `Created ${summary.created} booking${summary.created === 1 ? "" : "s"}; skipped ${summary.skipped} date${summary.skipped === 1 ? "" : "s"}.`,
        );
      }
    } catch (error: unknown) {
      setActionError(
        errorMessage(error, `Created ${newlyCreated} bookings before the request stopped.`),
      );
    } finally {
      setIsCreatingDateRange(false);
    }
  };

  const handleStatusChange = async (
    bookingId: string,
    nextStatus: BookingStatus,
  ) => {
    try {
      await changeStatus({
        id: bookingId,
        body: { status: nextStatus },
      }).unwrap();

      toast.success("Booking status updated.");
      refetch();
    } catch (error: unknown) {
      toast.error(
        errorMessage(error, "Unable to update booking status."),
      );
    }
  };

  const handleNoShowReview = async (
    bookingId: string,
    decision: "confirm" | "clear",
  ) => {
    const note = window.prompt(
      decision === "confirm"
        ? "Add the reason for confirming the customer no-show:"
        : "Add the reason for clearing the customer no-show report:",
    );
    if (!note?.trim()) return;
    try {
      await reviewCustomerNoShow({
        id: bookingId,
        body: { decision, note: note.trim() },
      }).unwrap();
      toast.success("Customer availability report reviewed.");
      refetch();
    } catch (error: unknown) {
      toast.error(errorMessage(error, "Unable to review this no-show report."));
    }
  };

  const submitOfflinePayment = async () => {
    const bookingId = idOf(selectedBooking);
    if (!bookingId) return;

    try {
      await recordOfflinePayment({
        bookingId,
        body: {
          method: offlinePaymentMethod,
          ...(offlinePaymentReference.trim()
            ? { reference: offlinePaymentReference.trim() }
            : {}),
        },
      }).unwrap();
      toast.success("Offline payment recorded.");
      setOfflinePaymentOpen(false);
      setOfflinePaymentReference("");
      setSelectedBooking(null);
      refetch();
    } catch (error) {
      toast.error(errorMessage(error, "Unable to record offline payment."));
    }
  };

  const submitReschedule = async () => {
    const bookingId = selectedBooking ? idOf(selectedBooking) : "";
    if (!bookingId || !rescheduleDate || !rescheduleTime) {
      toast.error("Choose a date and time.");
      return;
    }
    try {
      await updateBooking({
        id: bookingId,
        body: {
          bookingDate: rescheduleDate,
          bookingTime: rescheduleTime,
        },
      }).unwrap();
      toast.success("Booking rescheduled.");
      setRescheduleOpen(false);
      refetch();
    } catch (error) {
      toast.error(errorMessage(error, "Unable to reschedule booking."));
    }
  };

  const submitMakeUpWash = async () => {
    const bookingId = selectedBooking ? idOf(selectedBooking) : "";
    if (!bookingId || !makeUpDate || !makeUpTime || !makeUpReason.trim()) {
      toast.error("Choose a make-up date, time, and reason.");
      return;
    }

    try {
      const response = await grantMakeUpWash({
        id: bookingId,
        body: {
          bookingDate: makeUpDate,
          bookingTime: makeUpTime,
          reason: makeUpReason.trim(),
        },
      }).unwrap();
      const recoveryHistory = response.data?.serviceRecoveryHistory ?? [];
      const extendedUntil =
        recoveryHistory[recoveryHistory.length - 1]?.membershipExtendedUntil;
      toast.success(
        extendedUntil
          ? `Make-up wash scheduled. Membership extended through ${formatDate(extendedUntil)}.`
          : "Make-up wash scheduled; the paid wash has been preserved.",
      );
      setMakeUpOpen(false);
      setSelectedBooking(null);
      refetch();
    } catch (error) {
      toast.error(errorMessage(error, "Unable to schedule the make-up wash."));
    }
  };

  const handleDelete = async () => {
    if (!selectedBooking) return;

    const bookingId = idOf(selectedBooking);

    if (!bookingId) {
      toast.error("Booking ID is missing.");
      return;
    }

    setActionError("");

    try {
      await deleteBooking(bookingId).unwrap();

      toast.success("Booking deleted successfully.");
      setDeleteOpen(false);
      setSelectedBooking(null);

      if (bookings.length === 1 && page > 1) {
        setPage((current) => current - 1);
      } else {
        refetch();
      }
    } catch (error: unknown) {
      setActionError(
        errorMessage(error, "Unable to delete booking."),
      );
    }
  };

  const exportCSV = async () => {
    let exportBookings: AnyRecord[] = [];
    try {
      const filters = {
        searchTerm,
        status: statusFilter === "All" ? undefined : statusFilter,
        paymentType:
          flow === "individual"
            ? "Individual"
            : flow === "membership"
              ? "Membership"
              : undefined,
        limit: 100,
        sortBy,
        sortOrder,
      };
      const firstPage = await fetchBookings({
        ...filters,
        page: 1,
      }).unwrap();
      exportBookings = getArray(firstPage);
      const response = firstPage as AnyRecord;
      const meta = response.meta ?? response.data?.meta ?? {};
      const totalPages = Math.max(1, Number(meta.totalPage ?? meta.totalPages ?? 1));

      for (let exportPage = 2; exportPage <= totalPages; exportPage += 1) {
        const pageResponse = await fetchBookings({
          ...filters,
          page: exportPage,
        }).unwrap();
        exportBookings.push(...getArray(pageResponse));
      }
    } catch (error: unknown) {
      toast.error(errorMessage(error, "Unable to export bookings."));
      return;
    }

    const headers = [
      "Booking ID",
      "Booking Date",
      "Booking Time",
      "Service",
      "Booking Type",
      "Amount",
      "Payment Status",
      "Booking Status",
    ];

    const rows = exportBookings.map((booking) => [
      idOf(booking),
      booking.bookingDate ?? "",
      booking.bookingTime ?? "",
      booking.serviceNameSnapshot ?? booking.serviceId?.name ?? "",
      booking.paymentType ?? "",
      booking.amountPayable ?? "",
      booking.paymentStatus ?? "",
      booking.status ?? "",
    ]);

    const escapeCSV = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCSV).join(","))
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "bookings.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const filteredFlats = flats.filter((flat) => {
    const societyId = relationId(flat, [
      "societyId",
      "society",
      "society_id",
    ]);

    return !societyId || societyId === form.societyId;
  });

  const filteredCars = cars.filter((car) => {
    const societyId = relationId(car, [
      "societyId",
      "society",
      "society_id",
    ]);

    const flatId = relationId(car, [
      "flatId",
      "flat",
      "flat_id",
    ]);

    return (
      (!societyId || societyId === form.societyId) &&
      (!flatId || flatId === form.flatId)
    );
  });

  // Apply relation filtering on the frontend too.
  // This prevents unrelated memberships from appearing if the API
  // does not apply one of the optional query filters.
  const filteredMemberships = memberships.filter((membership) => {
    const societyId = relationId(membership, ["societyId", "society"]);
    const flatId = relationId(membership, ["flatId", "flat"]);
    const carId = relationId(membership, ["carId", "car"]);

    const isActive = membership.status === "Active";
    const isPaid = membership.paymentStatus === "Paid";
    const hasWashes =
      Number(membership.includedWashes ?? 0) -
        Number(membership.usedWashes ?? 0) -
        Number(membership.reservedWashes ?? 0) >
      0;

    return (
      isActive &&
      isPaid &&
      hasWashes &&
      (!societyId || societyId === form.societyId) &&
      (!flatId || flatId === form.flatId) &&
      (!carId || carId === form.carId)
    );
  });
  const selectedMembership = filteredMemberships.find(
    (membership) => idOf(membership) === form.membershipId,
  );
  const selectedMembershipWashServiceId =
    membershipWashServiceId(selectedMembership);
  const selectedMembershipWashService = services.find(
    (service) => idOf(service) === selectedMembershipWashServiceId,
  );

  const loadingOptions =
    societiesLoading ||
    flatsLoading ||
    carsLoading ||
    servicesLoading;

  const membershipDropdownLoading =
    membershipsLoading || membershipsFetching;

  const membershipLabel = (membership: AnyRecord) => {
    const car = membership.carId;
    const plan = membership.planId;

    const registrationNumber =
      car?.registrationNumber ??
      car?.vehicleNumber ??
      "Car";

    const planName =
      plan?.name ??
      plan?.planName ??
      plan?.title ??
      "Membership Plan";

    const remainingWashes = Math.max(
      0,
      Number(membership.includedWashes ?? 0) -
        Number(membership.usedWashes ?? 0) -
        Number(membership.reservedWashes ?? 0),
    );

    return `${registrationNumber} | ${planName} | ${remainingWashes} washes left`;
  };

  const handleAllocateComplimentary = async () => {
    setComplimentaryError("");
    if (
      !complimentaryForm.membershipId ||
      !complimentaryForm.complimentaryServiceId ||
      !complimentaryForm.bookingDate ||
      !complimentaryForm.bookingTime
    ) {
      setComplimentaryError("Choose a membership, service, weekend date, and time.");
      return;
    }

    const weekday = new Date(
      `${complimentaryForm.bookingDate}T00:00:00`,
    ).getDay();
    if (weekday !== 0 && weekday !== 6) {
      setComplimentaryError("Complimentary service dates must be Saturday or Sunday.");
      return;
    }

    try {
      const response = await createComplimentaryBooking({
        ...complimentaryForm,
      }).unwrap();
      toast.success(
        response.data.workerId
          ? "Free service allocated and an experienced worker was assigned."
          : "Free service allocated. Assign an experienced worker from Worker Assignments.",
      );
      setComplimentaryOpen(false);
      setComplimentaryForm({
        membershipId: "",
        complimentaryServiceId: "",
        bookingDate: "",
        bookingTime: "09:00",
      });
      refetch();
    } catch (error) {
      setComplimentaryError(
        errorMessage(error, "Unable to allocate the complimentary service."),
      );
    }
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {flow === "individual"
              ? "Single Wash Bookings"
              : flow === "membership"
                ? "Membership Wash Bookings"
                : flow === "complimentary"
                  ? "Complimentary Services"
                  : "Booking Management"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {flow === "individual"
              ? "Create and manage one-time paid wash bookings."
              : flow === "membership"
                ? "Create and manage washes covered by customer memberships."
                : flow === "complimentary"
                  ? "Allocate complimentary services to eligible memberships."
                  : "Review wash bookings, appointments and booking statuses."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {flow === "complimentary" ? <SupportWriteAction>
            <Button
              variant="outline"
              onClick={() => {
                setComplimentaryError("");
                setComplimentaryOpen(true);
              }}
            >
              Allocate free plan service
            </Button>
          </SupportWriteAction> : null}
          {canImportExport ? <Button
            variant="outline"
            onClick={exportCSV}
            disabled={bookings.length === 0}
          >
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button> : null}

          <Button
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>

          {flow === "individual" || flow === "membership" ? <SupportWriteAction>
            <Button onClick={openAddForm}>
              <Plus className="mr-2 h-4 w-4" />
              {flow === "membership" ? "Add Membership Wash" : "Add Single Wash"}
            </Button>
          </SupportWriteAction> : null}
        </div>
      </div>

      <div className="counter-card-grid">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Total Bookings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold">{stats.total}</p>
              <CalendarCheck className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Pending
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold text-amber-600">
                {stats.pending}
              </p>
              <Clock className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Confirmed / In Progress
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-blue-600">
              {stats.active}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Completed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold text-green-600">
                {stats.completed}
              </p>
              <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={<CardTitle>All Bookings</CardTitle>}
            hasActiveFilters={
              Boolean(searchTerm.trim()) || statusFilter !== "All"
            }
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search bookings..."
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setPage(1);
                }}
              />
              </div>

            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Statuses</SelectItem>
                {bookingStatuses.map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          </CollapsibleFilterPanel>

          {isLoading ? (
            <div className="py-10 text-center text-muted-foreground">
              Loading bookings...
            </div>
          ) : isError ? (
            <div className="space-y-3 py-10 text-center">
              <p className="text-sm text-red-600">
                Failed to load bookings.
              </p>
              <Button variant="outline" onClick={() => refetch()}>
                Try Again
              </Button>
            </div>
          ) : (
            <>
            {bookingRangeCards.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {bookingRangeCards.map((range) => {
                  const booking = range.booking;
                  const carName =
                    typeof booking.carId === "string"
                      ? booking.carId
                      : labelOf(booking.carId, ["registrationNumber", "carNumber", "name"]);
                  return (
                    <Card key={`${range.key}-${range.startDate}`} className="border-slate-200 shadow-sm">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {booking.serviceNameSnapshot ?? booking.serviceId?.name ?? "Wash booking"}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">{carName}</p>
                          </div>
                          <IconActionButton label="View booking range" onClick={() => openViewForm(booking)}>
                            <Eye className="h-4 w-4" />
                          </IconActionButton>
                        </div>
                        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                          <p className="text-xs text-slate-500">Booking date range</p>
                          <p className="mt-1 text-sm font-semibold text-slate-900">
                            {formatDate(range.startDate)} — {formatDate(range.endDate)}
                          </p>
                          <p className="mt-2 text-sm text-slate-700">
                            {booking.bookingTime || "—"} · {range.bookings.length} booking{range.bookings.length === 1 ? "" : "s"}
                          </p>
                        </div>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(booking.status || "Pending")}`}>
                            {booking.status || "Pending"}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                            {booking.paymentType === "Membership" ? "Membership" : "Single wash"}
                          </span>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : null}
            <div className="overflow-x-auto rounded-md border">
              <Table className="min-w-[1550px] w-full">
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Booking ID" sortKey="_id" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Date" sortKey="bookingDate" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Time" sortKey="bookingTime" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Car" sortKey="carId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Service" sortKey="serviceNameSnapshot" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Booking Kind" sortKey="bookingKind" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Payment Type" sortKey="paymentType" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Amount" sortKey="amountPayable" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Payment Status" sortKey="paymentStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Status" sortKey="status" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Work Status" sortKey="workStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {bookings.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={12}
                        className="h-24 text-center text-muted-foreground"
                      >
                        No bookings found.
                      </TableCell>
                    </TableRow>
                  ) : flow === "membership" && membershipBookingsLoading ? (
                    <TableRow>
                      <TableCell
                        colSpan={12}
                        className="h-24 text-center text-muted-foreground"
                      >
                        Loading customer booking groups...
                      </TableCell>
                    </TableRow>
                  ) : flow === "membership" && membershipBookingsError ? (
                    <TableRow>
                      <TableCell colSpan={12} className="h-24 text-center">
                        <p className="mb-2 text-sm text-red-600">
                          Failed to load customer booking groups:{" "}
                          {membershipBookingsError}
                        </p>
                        <Button variant="outline" onClick={() => void refetch()}>
                          Try Again
                        </Button>
                      </TableCell>
                    </TableRow>
                  ) : (
                    bookingTableRows.map((row, index) => {
                      if (row.kind === "customer") {
                        const expanded = Boolean(
                          expandedMembershipGroups[row.group.id],
                        );
                        const vehicles = [
                          ...new Set(
                            row.group.bookings
                              .map(bookingCarDetails)
                              .filter((vehicle) => vehicle !== "—"),
                          ),
                        ];

                        return (
                          <TableRow
                            key={`customer-${row.group.id}`}
                            className="bg-muted/40"
                          >
                            <TableCell colSpan={12} className="p-0">
                              <Button
                                type="button"
                                variant="ghost"
                                className="h-auto w-full justify-start gap-3 rounded-none py-3 text-left"
                                aria-expanded={expanded}
                                onClick={() =>
                                  setExpandedMembershipGroups((current) => ({
                                    ...current,
                                    [row.group.id]: !current[row.group.id],
                                  }))
                                }
                              >
                                <ChevronDown
                                  className={`h-4 w-4 transition-transform ${
                                    expanded ? "" : "-rotate-90"
                                  }`}
                                />
                                <span className="font-semibold">
                                  {row.group.name}
                                </span>
                                <span className="text-sm text-muted-foreground">
                                  {row.group.bookings.length} booking
                                  {row.group.bookings.length === 1 ? "" : "s"}
                                </span>
                                {vehicles.length ? (
                                  <span className="ml-auto text-sm text-muted-foreground">
                                    Vehicles: {vehicles.join(", ")}
                                  </span>
                                ) : null}
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      }

                      const booking = row.booking;
                      const bookingId = idOf(booking);

                      return (
                        <TableRow
                          key={bookingId || index}
                          className={
                            booking.bookingKind === "Complimentary"
                              ? "bg-fuchsia-50 hover:bg-fuchsia-100"
                              : undefined
                          }
                        >
                          <TableCell className="font-medium">
                            {booking.bookingNumber
                              ? `#${booking.bookingNumber}`
                              : bookingId}
                          </TableCell>

                          <TableCell>
                            {formatDate(booking.bookingDate)}
                          </TableCell>

                          <TableCell>{booking.bookingTime || "—"}</TableCell>

                          <TableCell>
                            <div className="flex items-center gap-2">
                              <ListImage
                                source={booking.carId?.imageUrl}
                                alt={`${bookingCarDetails(booking)} car`}
                                className="h-12 w-16"
                              />
                              <span>{bookingCarDetails(booking)}</span>
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="font-medium">
                              {booking.serviceNameSnapshot ??
                                booking.serviceId?.name ??
                                "—"}
                            </div>
                          </TableCell>

                          <TableCell>
                            {booking.bookingKind === "Complimentary"
                              ? "Complimentary"
                              : "Standard"}
                            {booking.bookingKind === "Complimentary" && (
                              <span className="mt-1 inline-flex rounded-full bg-fuchsia-200 px-2 py-0.5 text-xs font-semibold text-fuchsia-900">
                                FREE PLAN
                              </span>
                            )}
                            {booking.serviceRecoveryHistory?.length > 0 && (
                              <span className="mt-1 inline-flex rounded-full bg-cyan-100 px-2 py-0.5 text-xs font-semibold text-cyan-900">
                                MAKE-UP WASH
                              </span>
                            )}
                          </TableCell>

                          <TableCell>
                            {booking.paymentType === "Membership"
                              ? "Membership-covered wash"
                              : booking.paymentType === "Individual"
                                ? "One-time wash"
                                : "—"}
                          </TableCell>

                          <TableCell>
                            ₹{Number(booking.amountPayable ?? 0).toFixed(2)}
                          </TableCell>

                          <TableCell>
                            {booking.paymentStatus || "—"}
                          </TableCell>

                          <TableCell>
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(
                                booking.status || "Pending",
                              )}`}
                            >
                              {booking.status || "Pending"}
                            </span>
                          </TableCell>

                          <TableCell>
                            {String(booking.workStatus || "NotStarted")
                              .replace("NotStarted", "Not started")
                              .replace("Working", "In progress")}
                            <div className="mt-1 text-xs text-muted-foreground">
                              {booking.customerAttendanceStatus === "NoShowReported"
                                ? "No-show review pending"
                                : booking.paymentType === "Membership" &&
                                    booking.bookingKind !== "Complimentary" &&
                                    !idOf(booking.workerId) &&
                                    !["Completed", "Cancelled"].includes(booking.status)
                                  ? "Needs worker coverage"
                                  : ""}
                            </div>
                          </TableCell>

                          <TableCell>
                            <div className="flex min-w-[300px] flex-wrap justify-end gap-1">
                              {booking.customerAttendanceStatus ===
                                "NoShowReported" && (
                                <>
                                  <IconActionButton
                                    label="Confirm no-show"
                                    disabled={reviewNoShowState.isLoading}
                                    onClick={() =>
                                      void handleNoShowReview(
                                        bookingId,
                                        "confirm",
                                      )
                                    }
                                  >
                                  <CheckCircle2 className="h-4 w-4" />
                                  </IconActionButton>
                                  <IconActionButton
                                  label="Clear no-show report"
                                    disabled={reviewNoShowState.isLoading}
                                    onClick={() =>
                                      void handleNoShowReview(
                                        bookingId,
                                        "clear",
                                      )
                                    }
                                  >
                                  <XCircle className="h-4 w-4" />
                                  </IconActionButton>
                                </>
                              )}
                              {booking.paymentType === "Individual" &&
                                booking.paymentStatus !== "Paid" &&
                                !["Cancelled", "Completed"].includes(
                                  booking.status,
                                ) && (
                                  <SupportWriteAction>
                                    <IconActionButton
                                      label="Record Cash / UPI"
                                      disabled={offlinePaymentState.isLoading}
                                      onClick={() => {
                                        setSelectedBooking(booking);
                                        setOfflinePaymentMethod("Cash");
                                        setOfflinePaymentReference("");
                                        setOfflinePaymentOpen(true);
                                      }}
                                    >
                                      <WalletCards className="h-4 w-4" />
                                    </IconActionButton>
                                  </SupportWriteAction>
                                )}
                              <IconActionButton
                                label="View booking"
                                onClick={() => openViewForm(booking)}
                              >
                                <Eye className="h-4 w-4" />
                              </IconActionButton>

                              <SupportWriteAction>
                                {!["Completed", "Cancelled", "InProgress"].includes(
                                  booking.status,
                                ) && canReschedule && (
                                  <IconActionButton
                                    label="Reschedule booking"
                                    onClick={() => {
                                      setSelectedBooking(booking);
                                      setRescheduleDate(
                                        new Date(booking.bookingDate)
                                          .toISOString()
                                          .slice(0, 10),
                                      );
                                      setRescheduleTime(booking.bookingTime);
                                      setRescheduleOpen(true);
                                    }}
                                  >
                                    <CalendarCheck className="h-4 w-4" />
                                  </IconActionButton>
                                )}
                                {booking.paymentType === "Membership" &&
                                  booking.bookingKind !== "Complimentary" &&
                                  !["Completed", "Cancelled", "InProgress"].includes(
                                    booking.status,
                                  ) &&
                                  (!booking.workStatus ||
                                    booking.workStatus === "NotStarted") && (
                                    <IconActionButton
                                      label="Schedule make-up wash"
                                      disabled={makeUpState.isLoading}
                                      onClick={() => {
                                        const defaultDate = new Date();
                                        defaultDate.setHours(0, 0, 0, 0);
                                        defaultDate.setDate(defaultDate.getDate() + 1);
                                        const originalDate = new Date(
                                          `${String(booking.bookingDate).slice(0, 10)}T00:00:00`,
                                        );
                                        if (
                                          !Number.isNaN(originalDate.getTime()) &&
                                          originalDate >= defaultDate
                                        ) {
                                          originalDate.setDate(
                                            originalDate.getDate() + 1,
                                          );
                                          defaultDate.setTime(originalDate.getTime());
                                        }
                                        setSelectedBooking(booking);
                                        setMakeUpDate(localDateInputValue(defaultDate));
                                        setMakeUpTime(booking.bookingTime || "09:00");
                                        setMakeUpReason("Worker unavailable");
                                        setMakeUpOpen(true);
                                      }}
                                    >
                                      <Clock className="h-4 w-4" />
                                    </IconActionButton>
                                  )}

                                <Select
                                  value={booking.status || "Pending"}
                                  onValueChange={(value: BookingStatus) =>
                                    handleStatusChange(bookingId, value)
                                  }
                                  disabled={
                                    !bookingId ||
                                    changeStatusState.isLoading ||
                                    ["Completed", "Cancelled"].includes(
                                      booking.status,
                                    )
                                  }
                                >
                                  <SelectTrigger className="h-8 w-36">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {bookingStatuses.map((status) => (
                                      <SelectItem
                                        key={status}
                                        value={status}
                                      >
                                        {status}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>

                                <RequestSoftDeleteAction
                                  targetType="booking"
                                  targetId={bookingId}
                                  recordLabel={`Booking ${bookingId}`}
                                />
                              </SupportWriteAction>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
            </>
          )}

          <ListPagination
            page={flow === "membership" ? page : Number(meta.page ?? page)}
            totalPages={
              flow === "membership"
                ? Math.max(1, Math.ceil(membershipGroups.length / pageSize))
                : totalPages
            }
            totalItems={
              flow === "membership" ? membershipGroups.length : totalRecords
            }
            pageSize={pageSize}
            isLoading={isFetching}
            itemLabel={flow === "membership" ? "customers" : "bookings"}
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!open) closeForm();
          else setFormOpen(true);
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {dialogMode === "add" ? "Add Booking" : "Booking Details"}
            </DialogTitle>
            <DialogDescription>
              {dialogMode === "add"
                ? "Choose an inclusive date range and the preferred booking time."
                : "Review the selected booking information."}
            </DialogDescription>
          </DialogHeader>

          {dialogMode === "add" ? (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="form-fields-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Society *</Label>
                  <Select
                    value={form.societyId}
                    onValueChange={(value) =>
                      setForm((current) => ({
                        ...current,
                        societyId: value,
                        flatId: "",
                        carId: "",
                        membershipId: "",
                      }))
                    }
                    disabled={societiesLoading}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          societiesLoading
                            ? "Loading societies..."
                            : "Select society"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {societies.map((society, index) => {
                        const id = idOf(society);
                        if (!id) return null;

                        return (
                          <SelectItem key={id || index} value={id}>
                            {labelOf(society, [
                              "name",
                              "societyName",
                              "title",
                            ])}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Flat *</Label>
                  <Select
                    value={form.flatId}
                    onValueChange={(value) =>
                      setForm((current) => ({
                        ...current,
                        flatId: value,
                        carId: "",
                        membershipId: "",
                      }))
                    }
                    disabled={!form.societyId || flatsLoading}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          !form.societyId
                            ? "Select society first"
                            : flatsLoading
                              ? "Loading flats..."
                              : "Select flat"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredFlats.map((flat, index) => {
                        const id = idOf(flat);
                        if (!id) return null;

                        return (
                          <SelectItem key={id || index} value={id}>
                            {labelOf(flat, [
                              "flatNo",
                              "flatNumber",
                              "unitNumber",
                              "name",
                              "title",
                            ])}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Car *</Label>
                  <Select
                    value={form.carId}
                    onValueChange={(value) =>
                      setForm((current) => ({
                        ...current,
                        carId: value,
                        membershipId: "",
                      }))
                    }
                    disabled={!form.flatId || carsLoading}
                  >
                    <SelectTrigger>
                      <SelectValue
                        placeholder={
                          !form.flatId
                            ? "Select flat first"
                            : carsLoading
                              ? "Loading cars..."
                              : "Select car"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredCars.map((car, index) => {
                        const id = idOf(car);
                        if (!id) return null;

                        return (
                          <SelectItem key={id || index} value={id}>
                            {labelOf(car, [
                              "registrationNumber",
                              "vehicleNumber",
                              "carNumber",
                              "registrationNo",
                              "name",
                              "model",
                            ])}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {form.paymentType === "Membership" ? (
                  <div className="space-y-2">
                    <Label>Included Wash Service</Label>
                    <p className="rounded-md border bg-muted/30 p-3 text-sm text-muted-foreground">
                      {selectedMembershipWashService
                        ? `${labelOf(selectedMembershipWashService, ["name", "title"])} is included with the selected membership.`
                        : form.membershipId && !selectedMembershipWashServiceId
                          ? "The selected membership has no daily wash service configured. Contact support."
                          : "The wash service is selected automatically from the membership plan."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label>Wash Service *</Label>
                    <Select
                      value={form.serviceId}
                      onValueChange={(value) => {
                        updateForm("serviceId", value);
                        setCreateSummary(null);
                        setActionError("");
                      }}
                      disabled={servicesLoading}
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={
                            servicesLoading
                              ? "Loading services..."
                              : "Select wash service"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {services.map((service, index) => {
                          const id = idOf(service);
                          if (!id) return null;

                          return (
                            <SelectItem key={id || index} value={id}>
                              {labelOf(service, ["name", "title"])} — ₹
                              {Number(service.price ?? 0).toFixed(2)} (
                              {service.durationMinutes ?? "—"} min)
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {form.paymentType === "Individual" ? (
                  <div className="space-y-2">
                    <Label htmlFor="booking-single-date">Booking date *</Label>
                    <Input
                      id="booking-single-date"
                      type="date"
                      value={form.startDate}
                      min={localDateInputValue(new Date())}
                      onChange={(event) => {
                        updateForm("startDate", event.target.value);
                        updateForm("endDate", "");
                        setCreateSummary(null);
                        setActionError("");
                      }}
                      required
                    />
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <Label htmlFor="booking-start-date">Start date *</Label>
                      <Input
                        id="booking-start-date"
                        type="date"
                        value={form.startDate}
                        min={localDateInputValue(new Date())}
                        onChange={(event) => {
                          updateForm("startDate", event.target.value);
                          setCreateSummary(null);
                          setActionError("");
                        }}
                        required
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="booking-end-date">End date *</Label>
                      <Input
                        id="booking-end-date"
                        type="date"
                        value={form.endDate}
                        min={form.startDate || localDateInputValue(new Date())}
                        onChange={(event) => {
                          updateForm("endDate", event.target.value);
                          setCreateSummary(null);
                          setActionError("");
                        }}
                        required
                      />
                    </div>
                  </>
                )}

                <div className="space-y-3 sm:col-span-2">
                  <div>
                    <Label htmlFor="booking-time">Preferred time *</Label>
                    <p className="text-sm text-muted-foreground">
                      {form.paymentType === "Individual"
                        ? "The single wash will be booked for the selected date."
                        : "One membership booking record will cover the selected date range."}
                    </p>
                  </div>
                  <Input
                    id="booking-time"
                    type="time"
                    value={form.bookingTime}
                    onChange={(event) => {
                      updateForm("bookingTime", event.target.value);
                      setCreateSummary(null);
                      setActionError("");
                    }}
                    required
                  />
                  {form.paymentType === "Membership" &&
                    form.startDate &&
                    form.endDate &&
                    bookingDates.length === 0 && (
                      <p role="alert" className="text-sm text-red-600">
                        Choose a valid range with the start date on or before the end date.
                      </p>
                    )}
                  {bookingDates.length > 0 && (
                    <p className="rounded-md bg-muted p-3 text-sm">
                      {form.paymentType === "Individual"
                        ? "1 single-wash booking"
                        : "1 membership booking record"} will be created at{" "}
                      {form.bookingTime || "the selected time"}.
                    </p>
                  )}
                  {createSummary && (
                    <p
                      role="status"
                      className={`rounded-md p-3 text-sm ${
                        createSummary.failed
                          ? "bg-red-50 text-red-700"
                          : "bg-green-50 text-green-700"
                      }`}
                    >
                      Result: {createSummary.created} booking
                      {createSummary.created === 1 ? "" : "s"} created;{" "}
                      {createSummary.skipped} date
                      {createSummary.skipped === 1 ? "" : "s"} skipped;{" "}
                      {createSummary.failed} booking
                      {createSummary.failed === 1 ? "" : "s"} failed.
                    </p>
                  )}
                </div>

                {flow === "manage" && (
                  <div className="space-y-2">
                    <Label>How is this wash paid? *</Label>
                    <Select
                      value={form.paymentType}
                      onValueChange={(value: PaymentType) =>
                        setForm((current) => ({
                          ...current,
                          paymentType: value,
                          membershipId: "",
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Individual">
                          Individual paid booking
                        </SelectItem>
                        <SelectItem value="Membership">
                          Membership-included wash
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                {form.paymentType === "Membership" && (
                  <div className="space-y-2 sm:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label>Membership ID *</Label>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => refetchMemberships()}
                        disabled={membershipDropdownLoading}
                      >
                        <RefreshCw className="mr-2 h-3.5 w-3.5" />
                        Refresh
                      </Button>
                    </div>

                    <Select
                      value={form.membershipId}
                      onValueChange={(value) =>
                        updateForm("membershipId", value)
                      }
                      disabled={
                        !form.societyId ||
                        !form.flatId ||
                        !form.carId ||
                        membershipDropdownLoading ||
                        membershipsError
                      }
                    >
                      <SelectTrigger>
                        <SelectValue
                          placeholder={
                            !form.societyId
                              ? "Select society first"
                              : !form.flatId
                                ? "Select flat first"
                                : !form.carId
                                  ? "Select car first"
                                  : membershipDropdownLoading
                                    ? "Loading memberships..."
                                    : membershipsError
                                      ? "Unable to load memberships"
                                      : "Select membership"
                          }
                        />
                      </SelectTrigger>

                      <SelectContent>
                        {filteredMemberships.map((membership) => {
                          const id = idOf(membership);

                          if (!id) return null;

                          return (
                            <SelectItem key={id} value={id}>
                              {membershipLabel(membership)}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>

                    {membershipsError && (
                      <p className="text-sm text-red-600">
                        Failed to load memberships. Click Refresh to retry.
                      </p>
                    )}

                    {!membershipDropdownLoading &&
                      !membershipsError &&
                      form.societyId &&
                      form.flatId &&
                      form.carId &&
                      filteredMemberships.length === 0 && (
                        <p className="text-sm text-amber-600">
                          No eligible paid membership with available washes
                          was found for this car.
                        </p>
                      )}

                    <p className="text-xs text-muted-foreground">
                      Only active, paid memberships with available washes
                      are listed for the selected society, flat and car.
                    </p>
                  </div>
                )}

                <div className="space-y-2 sm:col-span-2">
                  <Label>Remarks</Label>
                  <Textarea
                    value={form.remarks}
                    onChange={(event) =>
                      updateForm("remarks", event.target.value)
                    }
                    placeholder="Optional booking remarks"
                    maxLength={1000}
                  />
                </div>
              </div>

              {actionError && (
                <p role="alert" className="text-sm text-red-600">
                  {actionError}
                </p>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeForm}
                >
                  Cancel
                </Button>

                <Button
                  type="submit"
                  disabled={
                    isCreatingDateRange ||
                    createBatchState.isLoading ||
                    loadingOptions ||
                    (form.paymentType === "Membership" &&
                      membershipDropdownLoading)
                  }
                >
                  {isCreatingDateRange || createBatchState.isLoading
                    ? "Creating..."
                    : "Create Selected Bookings"}
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {[
                  ["Booking ID", idOf(selectedBooking)],
                  [
                    "Booking Date",
                    formatDate(selectedBooking?.bookingDate),
                  ],
                  ["Booking Time", selectedBooking?.bookingTime],
                  [
                    "Service",
                    selectedBooking?.serviceNameSnapshot ??
                      selectedBooking?.serviceId?.name,
                  ],
                  ["Booking Type", selectedBooking?.paymentType],
                  [
                    "Amount",
                    `₹${Number(
                      selectedBooking?.amountPayable ?? 0,
                    ).toFixed(2)}`,
                  ],
                  ["Payment Status", selectedBooking?.paymentStatus],
                  ["Booking Status", selectedBooking?.status],
                  [
                    "Membership ID",
                    idOf(selectedBooking?.membershipId) || "—",
                  ],
                  ["Remarks", selectedBooking?.remarks || "—"],
                ].map(([label, value]) => (
                  <div key={label} className="space-y-1">
                    <Label className="text-muted-foreground">
                      {label}
                    </Label>
                    <p className="break-words text-sm font-medium">
                      {value || "—"}
                    </p>
                  </div>
                ))}
              </div>

              {(selectedBooking?.serviceRecoveryHistory?.length ?? 0) > 0 && (
                <section className="space-y-3 rounded-lg border border-cyan-200 bg-cyan-50 p-4">
                  <h3 className="font-semibold text-cyan-950">
                    Make-up wash history
                  </h3>
                  <ul className="space-y-2 text-sm">
                    {selectedBooking?.serviceRecoveryHistory?.map(
                      (recovery: AnyRecord, index: number) => (
                        <li key={`${recovery.grantedAt ?? index}-${index}`}>
                          <p className="font-medium">
                            {formatDate(recovery.originalBookingDate)}{" "}
                            {recovery.originalBookingTime} →{" "}
                            {formatDate(recovery.recoveryBookingDate)}{" "}
                            {recovery.recoveryBookingTime}
                          </p>
                          <p className="text-muted-foreground">
                            Reason: {recovery.reason}
                            {recovery.membershipExtendedUntil
                              ? ` · Membership extended through ${formatDate(recovery.membershipExtendedUntil)}`
                              : ""}
                          </p>
                        </li>
                      ),
                    )}
                  </ul>
                </section>
              )}

              <section className="space-y-4 rounded-lg border p-4">
                <div>
                  <h3 className="font-semibold">Worker cleaning progress</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {String(selectedBooking?.workStatus || "NotStarted")
                      .replace("NotStarted", "Not started")
                      .replace("Working", "In progress")}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[
                    ["Before cleaning", selectedBooking?.beforePhoto],
                    ["After cleaning", selectedBooking?.afterPhoto],
                  ].map(([label, photo]) => (
                    <figure key={label} className="space-y-2">
                      <figcaption className="text-sm font-medium">{label}</figcaption>
                      {typeof photo === "string" && photo ? (
                        <a href={resolveImageUrl(photo)} target="_blank" rel="noreferrer">
                          <ImagePreview
                            src={photo}
                            alt={`${label} vehicle`}
                            className="h-48 w-full rounded-md border object-cover"
                          />
                        </a>
                      ) : (
                        <p className="rounded-md bg-muted px-3 py-6 text-center text-sm text-muted-foreground">
                          Not uploaded
                        </p>
                      )}
                    </figure>
                  ))}
                </div>

                <div>
                  <h4 className="mb-2 text-sm font-semibold">Cleaning checklist</h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {[
                      ["Exterior wash", "exteriorWash"],
                      ["Interior cleaning", "interiorCleaning"],
                      ["Dashboard", "dashboard"],
                      ["Tyre dressing", "tyreDressing"],
                      ["Vacuum cleaning", "vacuumCleaning"],
                    ].map(([label, key]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2 text-sm"
                      >
                        <span>{label}</span>
                        <span className={selectedBooking?.cleaningChecklist?.[key] ? "font-medium text-emerald-700" : "text-muted-foreground"}>
                          {selectedBooking?.cleaningChecklist?.[key] ? "Done" : "Pending"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold">Worker notes</h4>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">
                    {selectedBooking?.workerNotes || "No notes"}
                  </p>
                </div>

                <div>
                  <h4 className="mb-2 text-sm font-semibold">Work timeline (India time)</h4>
                  <ol className="space-y-3 border-l pl-4 text-sm">
                    {(selectedBooking?.workSessions || []).map(
                      (session: AnyRecord, index: number) => (
                        <li key={`${session.startedAt}-${index}`}>
                          <p className="font-medium">
                            {index === 0 ? "Work started" : "Work resumed"}
                          </p>
                          <p className="text-muted-foreground">
                            {formatWorkTimestamp(session.startedAt)}
                          </p>
                          {session.endedAt ? (
                            <>
                              <p className="mt-1 font-medium">
                                {selectedBooking?.workStatus === "Completed" &&
                                index ===
                                  (selectedBooking?.workSessions?.length || 0) - 1
                                  ? "Work completed"
                                  : "Work stopped / paused"}
                              </p>
                              <p className="text-muted-foreground">
                                {formatWorkTimestamp(session.endedAt)}
                                {" · "}
                                Session duration:{" "}
                                {formatWorkDuration(session.durationSeconds)}
                              </p>
                            </>
                          ) : (
                            <p className="text-emerald-700">
                              Active since {formatWorkTimestamp(session.startedAt)}
                            </p>
                          )}
                        </li>
                      ),
                    )}
                    {!selectedBooking?.workSessions?.length &&
                    selectedBooking?.workCompletedAt ? (
                      <li>
                        <p className="font-medium">Work completed</p>
                        <p className="text-muted-foreground">
                          {formatWorkTimestamp(selectedBooking.workCompletedAt)}
                        </p>
                      </li>
                    ) : null}
                    {!selectedBooking?.workSessions?.length &&
                    !selectedBooking?.workCompletedAt ? (
                      <li className="text-muted-foreground">
                        No work sessions recorded yet.
                      </li>
                    ) : null}
                  </ol>
                  <p className="mt-3 text-sm font-medium">
                    Total working time:{" "}
                    {formatWorkDuration(selectedBooking?.totalWorkingSeconds)}
                  </p>
                </div>
              </section>

              <DialogFooter>
                <Button variant="outline" onClick={closeForm}>
                  Close
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={offlinePaymentOpen}
        onOpenChange={(open) => {
          setOfflinePaymentOpen(open);
          if (!open) setActionError("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record offline payment</DialogTitle>
            <DialogDescription>
              Confirm the received cash or UPI payment for this booking.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="offline-payment-method">Payment method</Label>
              <Select
                value={offlinePaymentMethod}
                onValueChange={(value: "Cash" | "UPI") =>
                  setOfflinePaymentMethod(value)
                }
              >
                <SelectTrigger id="offline-payment-method">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Cash">Cash</SelectItem>
                  <SelectItem value="UPI">UPI</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="offline-payment-reference">
                Reference (optional)
              </Label>
              <Input
                id="offline-payment-reference"
                value={offlinePaymentReference}
                onChange={(event) =>
                  setOfflinePaymentReference(event.target.value)
                }
                placeholder="UPI transaction ID or receipt number"
                maxLength={120}
              />
            </div>
            <p className="text-sm text-muted-foreground">
              Booking amount: ₹
              {Number(selectedBooking?.amountPayable ?? 0).toFixed(2)}
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOfflinePaymentOpen(false)}
              disabled={offlinePaymentState.isLoading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={submitOfflinePayment}
              disabled={offlinePaymentState.isLoading}
            >
              {offlinePaymentState.isLoading
                ? "Recording…"
                : "Confirm payment received"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={rescheduleOpen}
        onOpenChange={(open) => {
          setRescheduleOpen(open);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reschedule booking</DialogTitle>
            <DialogDescription>
              Admins can reschedule to a future time, including outside
              operating hours. System-wide closures still apply.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="reschedule-date">New date</Label>
              <Input
                id="reschedule-date"
                type="date"
                min={new Date().toLocaleDateString("en-CA")}
                value={rescheduleDate}
                onChange={(event) => setRescheduleDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="reschedule-time">New time</Label>
              <Input
                id="reschedule-time"
                type="time"
                value={rescheduleTime}
                onChange={(event) => setRescheduleTime(event.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRescheduleOpen(false)}
              disabled={updateBookingState.isLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={submitReschedule}
              disabled={!rescheduleDate || !rescheduleTime || updateBookingState.isLoading}
            >
              {updateBookingState.isLoading ? "Saving..." : "Save new schedule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={makeUpOpen}
        onOpenChange={(open) => {
          setMakeUpOpen(open);
          if (!open) setMakeUpReason("Worker unavailable");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Schedule a make-up wash</DialogTitle>
            <DialogDescription>
              The original paid membership wash will move to this date. If the
              date is beyond the current membership period, the membership will
              be extended through the make-up date. The wash quota is not
              charged again.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="make-up-date">New date</Label>
              <Input
                id="make-up-date"
                type="date"
                min={localDateInputValue(new Date())}
                value={makeUpDate}
                onChange={(event) => setMakeUpDate(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="make-up-time">New time</Label>
              <Input
                id="make-up-time"
                type="time"
                value={makeUpTime}
                onChange={(event) => setMakeUpTime(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="make-up-reason">Reason</Label>
              <Textarea
                id="make-up-reason"
                value={makeUpReason}
                onChange={(event) => setMakeUpReason(event.target.value)}
                maxLength={500}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setMakeUpOpen(false)}
              disabled={makeUpState.isLoading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={submitMakeUpWash}
              disabled={
                !makeUpDate ||
                !makeUpTime ||
                !makeUpReason.trim() ||
                makeUpState.isLoading
              }
            >
              {makeUpState.isLoading ? "Scheduling..." : "Confirm make-up wash"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={complimentaryOpen}
        onOpenChange={(open) => {
          setComplimentaryOpen(open);
          if (!open) setComplimentaryError("");
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Allocate complimentary service</DialogTitle>
            <DialogDescription>
              Select an active paid membership and schedule one free service on
              Saturday or Sunday. This does not consume a membership wash.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {complimentaryError && (
              <p role="alert" className="text-sm text-red-600">
                {complimentaryError}
              </p>
            )}
            <div className="space-y-2">
              <Label>Eligible membership *</Label>
              <Select
                value={complimentaryForm.membershipId}
                onValueChange={(membershipId) =>
                  setComplimentaryForm((current) => ({
                    ...current,
                    membershipId,
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      bonusMembershipsLoading
                        ? "Loading memberships..."
                        : "Choose an active paid membership"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {bonusMemberships.map((membership) => (
                    <SelectItem
                      key={idOf(membership)}
                      value={idOf(membership)}
                    >
                      {membershipLabel(membership)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!bonusMembershipsLoading && bonusMemberships.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No active, paid memberships are available.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Free wash service *</Label>
              <Select
                value={complimentaryForm.complimentaryServiceId}
                onValueChange={(complimentaryServiceId) =>
                  setComplimentaryForm((current) => ({
                    ...current,
                    complimentaryServiceId,
                  }))
                }
                disabled={
                  complimentaryServicesLoading || complimentaryServicesError
                }
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      complimentaryServicesLoading
                        ? "Loading free services..."
                        : complimentaryServicesError
                          ? "Unable to load free services"
                        : "Choose a free wash service"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {(complimentaryServiceResponse?.data ?? []).map((service) => (
                    <SelectItem key={idOf(service)} value={idOf(service)}>
                      {service.name} · {service.durationMinutes} min
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {complimentaryServicesError ? (
                <div className="flex items-center gap-2 text-xs text-red-600">
                  <span>Unable to load free wash services.</span>
                  <Button
                    type="button"
                    variant="link"
                    className="h-auto p-0 text-xs"
                    onClick={() => refetchComplimentaryServices()}
                  >
                    Retry
                  </Button>
                </div>
              ) : null}
              {!complimentaryServicesLoading &&
                !complimentaryServicesError &&
                (complimentaryServiceResponse?.data ?? []).length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Add an active service from the Free Wash Services page first.
                  </p>
                )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="complimentary-date">Weekend date *</Label>
                <Input
                  id="complimentary-date"
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={complimentaryForm.bookingDate}
                  onChange={(event) =>
                    setComplimentaryForm((current) => ({
                      ...current,
                      bookingDate: event.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="complimentary-time">Time *</Label>
                <Input
                  id="complimentary-time"
                  type="time"
                  value={complimentaryForm.bookingTime}
                  onChange={(event) =>
                    setComplimentaryForm((current) => ({
                      ...current,
                      bookingTime: event.target.value,
                    }))
                  }
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              An available experienced worker in the same society will be
              assigned automatically. If none is available, assign one in
              Worker Assignments.
            </p>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setComplimentaryOpen(false)}
              disabled={complimentaryState.isLoading}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleAllocateComplimentary()}
              disabled={
                complimentaryState.isLoading ||
                bonusMembershipsLoading ||
                complimentaryServicesLoading ||
                complimentaryServicesError
              }
            >
              {complimentaryState.isLoading
                ? "Allocating..."
                : "Allocate free service"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setActionError("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Booking</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this booking? This action
              cannot be undone.
            </DialogDescription>
          </DialogHeader>

          {actionError && (
            <p role="alert" className="text-sm text-red-600">
              {actionError}
            </p>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteOpen(false)}
              disabled={deleteState.isLoading}
            >
              Cancel
            </Button>

            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteState.isLoading}
            >
              {deleteState.isLoading ? "Deleting..." : "Delete Booking"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BookingPage;
