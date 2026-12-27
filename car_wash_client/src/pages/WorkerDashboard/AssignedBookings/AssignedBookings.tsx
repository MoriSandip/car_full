
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CarFront,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  ClipboardList,
  MapPin,
  Play,
  Pause,
  CheckCircle2,
  RotateCcw,
  Timer,
  AlertCircle,
  QrCode,
  Eye,
} from "lucide-react";
import { addMonths, endOfMonth, format, startOfMonth } from "date-fns";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import ImagePreview from "@/components/ImagePreview";
import { resolveImageUrl } from "@/utils/imageUrl";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import ListImage from "@/components/ListImage";
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  useGetWorkerAssignedBookingsQuery,
  useUpdateWorkerBookingProgressMutation,
  useUpdateWorkerBookingWorkActionMutation,
  useVerifyWorkerBookingVehicleMutation,
  useReportWorkerBookingCustomerNoShowMutation,
  useUpdateWorkerBookingEtaMutation,
  useRequestLeaveMutation,
} from "@/redux/features/worker/workerApi";
import { useGetMyCompanyFeaturesQuery } from "@/redux/features/settings/settingsApi";
import { MAX_IMAGE_UPLOAD_SIZE_BYTES } from "@/utils/imageLimits";

type TWorkStatus = "NotStarted" | "Working" | "Paused" | "Completed";
type TCleaningChecklist = {
  exteriorWash: boolean;
  interiorCleaning: boolean;
  dashboard: boolean;
  tyreDressing: boolean;
  vacuumCleaning: boolean;
};
type TVehicleInspectionAnswer = "Yes" | "No";
type TVehicleInspection = {
  vehicleCategoryMatches: TVehicleInspectionAnswer;
  heavyDirt: TVehicleInspectionAnswer;
  petHairOrStains: TVehicleInspectionAnswer;
  preExistingDamage: TVehicleInspectionAnswer;
  serviceApplicable: TVehicleInspectionAnswer;
  waterAvailable: TVehicleInspectionAnswer;
  electricityAvailable: TVehicleInspectionAnswer;
  additionalServiceRequested: TVehicleInspectionAnswer;
  notes?: string;
};
type TVehicleInspectionDraft = {
  [K in keyof Omit<TVehicleInspection, "notes">]: TVehicleInspectionAnswer | "";
} & { notes: string };
type TCompleteVehicleInspectionDraft = Omit<
  TVehicleInspectionDraft,
  keyof Omit<TVehicleInspection, "notes">
> &
  Omit<TVehicleInspection, "notes">;
type TWorkSession = {
  startedAt: string;
  endedAt?: string | null;
  durationSeconds?: number;
};

const inspectionQuestions: Array<
  [keyof Omit<TVehicleInspection, "notes">, string]
> = [
  ["vehicleCategoryMatches", "Vehicle category matches the registered vehicle"],
  ["heavyDirt", "Heavy dirt requiring special cleaning"],
  ["petHairOrStains", "Pet hair or stains present"],
  ["preExistingDamage", "Pre-existing damage observed"],
  ["serviceApplicable", "Selected service is suitable for this vehicle"],
  ["waterAvailable", "Water is available at the location"],
  ["electricityAvailable", "Electricity is available at the location"],
  ["additionalServiceRequested", "Customer requested additional service"],
];

const inspectionNeedsNotes = (inspection: TVehicleInspectionDraft) =>
  inspection.vehicleCategoryMatches === "No" ||
  inspection.heavyDirt === "Yes" ||
  inspection.petHairOrStains === "Yes" ||
  inspection.preExistingDamage === "Yes" ||
  inspection.serviceApplicable === "No" ||
  inspection.waterAvailable === "No" ||
  inspection.electricityAvailable === "No" ||
  inspection.additionalServiceRequested === "Yes";

const isCompleteInspection = (
  inspection: TVehicleInspectionDraft,
): inspection is TCompleteVehicleInspectionDraft =>
  inspectionQuestions.every(
    ([key]) => inspection[key] === "Yes" || inspection[key] === "No",
  );

const getInspectionDraft = (
  inspection?: TVehicleInspection,
): TVehicleInspectionDraft => ({
  vehicleCategoryMatches: inspection?.vehicleCategoryMatches || "",
  heavyDirt: inspection?.heavyDirt || "",
  petHairOrStains: inspection?.petHairOrStains || "",
  preExistingDamage: inspection?.preExistingDamage || "",
  serviceApplicable: inspection?.serviceApplicable || "",
  waterAvailable: inspection?.waterAvailable || "",
  electricityAvailable: inspection?.electricityAvailable || "",
  additionalServiceRequested: inspection?.additionalServiceRequested || "",
  notes: inspection?.notes || "",
});

const VehicleInspectionForm = ({
  booking,
  disabled,
  onSave,
}: {
  booking: TBooking;
  disabled: boolean;
  onSave: (inspection: TVehicleInspection) => void;
}) => {
  const [inspection, setInspection] = useState<TVehicleInspectionDraft>(() =>
    getInspectionDraft(booking.vehicleInspection),
  );

  useEffect(() => {
    setInspection(getInspectionDraft(booking.vehicleInspection));
  }, [booking.vehicleInspectionCompletedForWorker, booking.vehicleInspection]);

  const complete = isCompleteInspection(inspection);
  const notesRequired = inspectionNeedsNotes(inspection);

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div>
        <p className="text-sm font-semibold">Before-service vehicle inspection</p>
        <p className="text-xs text-muted-foreground">
          Record the condition before work. This does not change the quoted price;
          do not perform extra services without customer approval.
        </p>
      </div>
      {inspectionQuestions.map(([key, title]) => (
        <label key={key} className="block space-y-1 text-xs">
          <span>{title}</span>
          <select
            className="w-full rounded-md border bg-background px-2 py-1.5"
            value={inspection[key]}
            disabled={disabled}
            onChange={(event) =>
              setInspection((current) => ({
                ...current,
                [key]: event.target.value as TVehicleInspectionAnswer | "",
              }))
            }
          >
            <option value="">Select an answer</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </label>
      ))}
      <label className="block space-y-1 text-xs">
        <span>
          Inspection notes{notesRequired ? " (required for noted conditions)" : ""}
        </span>
        <textarea
          className="w-full rounded-md border bg-background p-2"
          value={inspection.notes}
          maxLength={1000}
          disabled={disabled}
          onChange={(event) =>
            setInspection((current) => ({
              ...current,
              notes: event.target.value,
            }))
          }
          placeholder="Describe damage, service mismatch, missing utilities, or requested extras"
        />
      </label>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={
          disabled ||
          !complete ||
          (notesRequired && !inspection.notes.trim())
        }
        onClick={() => {
          if (isCompleteInspection(inspection)) onSave(inspection);
        }}
      >
        {booking.vehicleInspectionCompletedForWorker
          ? "Update inspection"
          : "Save vehicle inspection"}
      </Button>
      {booking.vehicleInspectionCompletedForWorker ? (
        <p className="text-xs text-green-700">Inspection saved.</p>
      ) : null}
    </div>
  );
};

type TBooking = {
  _id: string;
  bookingId?: string;
  status?: string;
  assignmentResponseStatus?: "Pending" | "Accepted" | "Declined";
  assignmentResponseDeadline?: string | null;
  bookingDate?: string;
  bookingTime?: string;
  amountPayable?: number;
  servicePriceSnapshot?: number;
  paymentType?: "Membership" | "Individual";
  bookingKind?: "Standard" | "Complimentary" | "Trial";
  paymentStatus?: string;
  serviceRecoveryHistory?: { reason: string }[];
  paymentMethod?: "Stripe" | "Cash" | "UPI" | "Wallet";
  cashCollectionStatus?: "NotRecorded" | "Received" | "NotReceived";
  membershipId?: { _id?: string } | string;

  workStatus?: TWorkStatus;
  currentWorkStartedAt?: string | null;
  totalWorkingSeconds?: number;
  workCompletedAt?: string | null;
  vehicleQrVerifiedForWorker?: boolean;
  workSessions?: TWorkSession[];
  beforePhoto?: string;
  afterPhoto?: string;
  cleaningChecklist?: TCleaningChecklist;
  vehicleInspection?: TVehicleInspection;
  vehicleInspectionCompletedAt?: string | null;
  vehicleInspectionCompletedForWorker?: boolean;
  workerNotes?: string;
  customerAttendanceStatus?:
    | "Pending"
    | "Present"
    | "NoShowReported"
    | "NoShowConfirmed";
  customerNoShowReviewNote?: string;
  remarks?: string;
  workerEtaAt?: string | null;

  societyId?: {
    name?: string;
    societyName?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    latitude?: number | null;
    longitude?: number | null;
  } | string;

  flatId?: {
    flatNumber?: string;
    name?: string;
  } | string;

  carId?: {
    brand?: string;
    model?: string;
    carNumber?: string;
    registrationNumber?: string;
    make?: string;
    imageUrl?: string;
    color?: string;
    carType?: string;
    parkingSlot?: string;
    ownerName?: string;
    ownerPhone?: string;
    ownerEmail?: string;
  } | string;
  customerId?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    imageUrl?: string;
  } | string;

  serviceId?: {
    name?: string;
    serviceName?: string;
  } | string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isBooking = (value: unknown): value is TBooking =>
  isRecord(value) && typeof value._id === "string";

const getErrorMessage = (error: unknown, fallback?: string) => {
  const value = error as {
    data?: { message?: string; error?: string };
    error?: string;
  };
  return (
    value.data?.message ||
    value.data?.error ||
    value.error ||
    fallback ||
    "Unable to process the request. Please try again."
  );
};

const noShowGraceElapsed = (booking: TBooking, now: number) => {
  if (!booking.bookingDate || !booking.bookingTime) return false;
  const bookingDate = booking.bookingDate.slice(0, 10);
  const todayInIndia = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(now));
  if (bookingDate !== todayInIndia) return false;
  const scheduledAt = Date.parse(
    `${bookingDate}T${booking.bookingTime}:00+05:30`,
  );
  return Number.isFinite(scheduledAt) && now >= scheduledAt + 15 * 60_000;
};

const getObjectName = (
  value: TBooking["societyId"] | TBooking["serviceId"],
) => {
  if (!value) return "—";
  if (typeof value === "string") return value;

  return (
    value.name ||
    ("societyName" in value ? value.societyName : undefined) ||
    ("serviceName" in value ? value.serviceName : undefined) ||
    "—"
  );
};

const getNavigationUrl = (booking: TBooking) => {
  const society =
    typeof booking.societyId === "string" ? null : booking.societyId;
  const flat = typeof booking.flatId === "string" ? null : booking.flatId;
  const hasCoordinates =
    typeof society?.latitude === "number" &&
    typeof society.longitude === "number";
  const destination = hasCoordinates
    ? `${society.latitude},${society.longitude}`
    : [
        society?.name || society?.societyName,
        society?.address,
        society?.city,
        society?.state,
        society?.pincode,
        `Flat ${flat?.flatNumber || flat?.name || ""}`,
      ]
        .filter(Boolean)
        .join(", ");
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    destination,
  )}`;
};

const getFlatName = (value: TBooking["flatId"]) => {
  if (!value) return "—";
  if (typeof value === "string") return value;

  return value.flatNumber || value.name || "—";
};

const getCarName = (value: TBooking["carId"]) => {
  if (!value) return "—";
  if (typeof value === "string") return value;

  const name = [value.brand, value.model].filter(Boolean).join(" ");

  return (
    [name, value.carNumber || value.registrationNumber]
      .filter(Boolean)
      .join(" · ") || "—"
  );
};

const formatDate = (value?: string) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatDateKey = (value?: string | Date) => {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : format(date, "yyyy-MM-dd");
};

const getIndiaDateKey = (date: Date) => {
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value;

  return `${part("year")}-${part("month")}-${part("day")}`;
};

const getScheduledStartTime = (booking: TBooking) => {
  if (!booking.bookingDate || !booking.bookingTime) return null;

  const date = new Date(booking.bookingDate);
  const time = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(booking.bookingTime);

  if (Number.isNaN(date.getTime()) || !time) return null;

  const scheduledAtUtc = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    Number(time[1]),
    Number(time[2]),
  );

  return scheduledAtUtc - (5 * 60 + 30) * 60_000;
};

const formatWorkingTime = (seconds = 0) => {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(
    2,
    "0",
  )}:${String(remainingSeconds).padStart(2, "0")}`;
};

const formatTimelineTime = (value?: string | null) => {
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

const getWorkStatus = (booking: TBooking): TWorkStatus => {
  if (booking.workStatus) return booking.workStatus;

  if (booking.status === "Completed") return "Completed";

  return "NotStarted";
};

const statusClass = (status?: string) => {
  switch ((status || "").toLowerCase()) {
    case "completed":
      return "bg-green-100 text-green-700";
    case "inprogress":
      return "bg-blue-100 text-blue-700";
    case "confirmed":
      return "bg-blue-100 text-blue-700";
    case "pending":
      return "bg-amber-100 text-amber-700";
    case "cancelled":
      return "bg-red-100 text-red-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

const workStatusClass = (status: TWorkStatus) => {
  switch (status) {
    case "Working":
      return "bg-emerald-100 text-emerald-700";
    case "Paused":
      return "bg-amber-100 text-amber-700";
    case "Completed":
      return "bg-green-100 text-green-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
};

const AssignedBookings: React.FC = () => {
  const [selectedMonth, setSelectedMonth] = useState(() =>
    startOfMonth(new Date()),
  );
  const [selectedDay, setSelectedDay] = useState(() => new Date());
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const {
    page,
    setPage,
    sortBy,
    sortOrder,
    sortByColumn,
    pageSize,
  } = useServerTable("bookingDate");
  const [now, setNow] = useState(Date.now());
  const [actionError, setActionError] = useState("");
  const [processingBookingId, setProcessingBookingId] = useState("");
  const [detailBooking, setDetailBooking] = useState<TBooking | null>(null);
  const [cashCloseoutBooking, setCashCloseoutBooking] =
    useState<TBooking | null>(null);
  const [completionOtp, setCompletionOtp] = useState("");
  const [pauseBooking, setPauseBooking] = useState<TBooking | null>(null);
  const [pauseReason, setPauseReason] = useState("");
  const [pauseError, setPauseError] = useState("");
  const [scanBooking, setScanBooking] = useState<TBooking | null>(null);
  const scannerVideoRef = useRef<HTMLVideoElement>(null);
  const monthStart = startOfMonth(selectedMonth);
  const monthDays = useMemo(
    () =>
      Array.from(
        { length: endOfMonth(selectedMonth).getDate() },
        (_, index) =>
          new Date(
            selectedMonth.getFullYear(),
            selectedMonth.getMonth(),
            index + 1,
          ),
      ),
    [selectedMonth],
  );
  const {
    data: response,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useGetWorkerAssignedBookingsQuery({
    page,
    limit: pageSize,
    from: format(monthStart, "yyyy-MM-dd"),
    toExclusive: format(addMonths(monthStart, 1), "yyyy-MM-dd"),
    selectedDate: format(selectedDay, "yyyy-MM-dd"),
    search: searchTerm.trim() || undefined,
    status: statusFilter === "all" ? undefined : statusFilter,
    sortBy,
    sortOrder,
  }, { pollingInterval: 30_000 });

  const [updateWorkAction, { isLoading: isUpdating }] =
    useUpdateWorkerBookingWorkActionMutation();
  const [updateProgress, { isLoading: isSavingProgress }] =
    useUpdateWorkerBookingProgressMutation();
  const [verifyWorkerBookingVehicle, { isLoading: isVerifyingVehicle }] =
    useVerifyWorkerBookingVehicleMutation();
  const [reportCustomerNoShow, { isLoading: isReportingNoShow }] =
    useReportWorkerBookingCustomerNoShowMutation();
  const [updateBookingEta, { isLoading: isUpdatingEta }] =
    useUpdateWorkerBookingEtaMutation();
  const [requestLeave, { isLoading: isSubmittingPause }] =
    useRequestLeaveMutation();
  const { data: companyFeaturesResponse } = useGetMyCompanyFeaturesQuery();
  const requireCarScan =
    companyFeaturesResponse?.data?.features?.workerCarScan !== false &&
    companyFeaturesResponse?.data?.features?.customerCarQr !== false;
  const [etaDrafts, setEtaDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!scanBooking) return;

    let active = true;
    let handled = false;
    let stopScanner: (() => void) | undefined;
    void import("@zxing/browser")
      .then(({ BrowserQRCodeReader }) => {
        if (!active || !scannerVideoRef.current) return;
        const reader = new BrowserQRCodeReader();
        return reader
          .decodeFromVideoDevice(
            undefined,
            scannerVideoRef.current,
            (result) => {
              if (!active || handled || !result) return;
              handled = true;
              stopScanner?.();
              const bookingId = scanBooking._id;
              const qrToken = result.getText();
              setScanBooking(null);
              void verifyWorkerBookingVehicle({ id: bookingId, qrToken })
                .unwrap()
                .catch((error: unknown) =>
                  setActionError(getErrorMessage(error)),
                );
            },
          )
          .then((controls) => {
            stopScanner = () => controls.stop();
            if (!active) stopScanner();
          });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setScanBooking(null);
        setActionError(getErrorMessage(error));
      });

    return () => {
      active = false;
      stopScanner?.();
    };
  }, [scanBooking, verifyWorkerBookingVehicle]);

  const bookings: TBooking[] = useMemo(() => {
    if (Array.isArray(response)) return response.filter(isBooking);
    if (!isRecord(response)) return [];
    if (Array.isArray(response.data)) return response.data.filter(isBooking);
    if (
      isRecord(response.data) &&
      Array.isArray(response.data.data)
    ) {
      return response.data.data.filter(isBooking);
    }

    return [];
  }, [response]);

  const responseRecord = isRecord(response) ? response : {};
  const meta = isRecord(responseRecord.meta)
    ? responseRecord.meta
    : isRecord(responseRecord.data) && isRecord(responseRecord.data.meta)
      ? responseRecord.data.meta
      : {};
  const dailyCounts = isRecord(meta.dailyCounts) ? meta.dailyCounts : {};
  const totalRecords = Number(meta.total ?? bookings.length);
  const totalPages = Math.max(1, Number(meta.totalPage ?? meta.totalPages ?? 1));
  const bookingsByDay = new Map(
    Object.entries(dailyCounts).map(([key, count]) => [key, Number(count)]),
  );

  const selectedDayBookings = bookings;

  const changeMonth = (amount: number) => {
    const nextMonth = startOfMonth(addMonths(selectedMonth, amount));
    setSelectedMonth(nextMonth);
    setSelectedDay(nextMonth);
    setPage(1);
  };
  const goToToday = () => {
    const today = new Date();
    setSelectedMonth(startOfMonth(today));
    setSelectedDay(today);
    setPage(1);
  };

  const summary = isRecord(meta.summary) ? meta.summary : {};
  const pendingCount = Number(summary.pending ?? 0);
  const completedCount = Number(summary.completed ?? 0);
  const cancelledCount = Number(summary.cancelled ?? 0);
  const monthBookingsCount = Object.values(dailyCounts).reduce<number>(
    (total, count) => total + Number(count),
    0,
  );

  const getElapsedSeconds = (booking: TBooking) => {
    const accumulated = booking.totalWorkingSeconds || 0;

    if (
      getWorkStatus(booking) !== "Working" ||
      !booking.currentWorkStartedAt
    ) {
      return accumulated;
    }

    const startedAt = new Date(booking.currentWorkStartedAt).getTime();

    if (Number.isNaN(startedAt)) return accumulated;

    return accumulated + Math.max(0, Math.floor((now - startedAt) / 1000));
  };

  const handleWorkAction = async (
    booking: TBooking,
    action: "start" | "stop" | "resume" | "done",
    cashReceived?: boolean,
    code = completionOtp,
  ) => {
    if (action === "done" && !/^\d{6}$/.test(code)) {
      setActionError("Enter the customer's 6-digit service completion code.");
      return;
    }
    setActionError("");
    setProcessingBookingId(booking._id);

    try {
      await updateWorkAction({
        id: booking._id,
        action,
        ...(cashReceived === undefined ? {} : { cashReceived }),
        ...(action === "done" ? { completionOtp: code } : {}),
      }).unwrap();

      if (action === "done") {
        setCashCloseoutBooking(null);
        setCompletionOtp("");
      }
      await refetch();
    } catch (err: unknown) {
      setActionError(
        getErrorMessage(err, `Unable to ${action} work. Please try again.`),
      );
    } finally {
      setProcessingBookingId("");
    }
  };
  const submitPauseRequest = async () => {
    if (!pauseBooking) return;
    if (!pauseReason.trim()) {
      setPauseError("Enter a reason for pausing this task.");
      return;
    }
    setPauseError("");
    try {
      if (getWorkStatus(pauseBooking) === "Working") {
        await updateWorkAction({
          id: pauseBooking._id,
          action: "stop",
        }).unwrap();
      }
      await requestLeave({
        startDate: formatDateKey(pauseBooking.bookingDate),
        endDate: formatDateKey(pauseBooking.bookingDate),
        leaveType: "Unpaid",
        halfDay: false,
        reason: pauseReason.trim(),
        requestType: "TaskPause",
        bookingId: pauseBooking._id,
      }).unwrap();
      toast.success("Task pause request sent to the administrator.");
      setPauseBooking(null);
      setPauseReason("");
      await refetch();
    } catch (err: unknown) {
      setPauseError(
        getErrorMessage(err, "Task pause request could not be submitted."),
      );
    }
  };

  const handleCustomerNoShow = async (booking: TBooking) => {
    if (
      !window.confirm(
        "Report that the customer was unavailable? This requires administrator review; no fee is applied automatically.",
      )
    ) {
      return;
    }
    setActionError("");
    setProcessingBookingId(booking._id);
    try {
      await reportCustomerNoShow({ id: booking._id }).unwrap();
      await refetch();
    } catch (error: unknown) {
      setActionError(getErrorMessage(error));
    } finally {
      setProcessingBookingId("");
    }
  };

  const handleProgressUpdate = async (
    booking: TBooking,
    body: {
      beforePhoto?: string;
      afterPhoto?: string;
      cleaningChecklist?: TCleaningChecklist;
      vehicleInspection?: TVehicleInspection;
      workerNotes?: string;
    },
  ) => {
    setActionError("");
    setProcessingBookingId(booking._id);
    try {
      await updateProgress({id: booking._id, body}).unwrap();
      await refetch();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err));
    } finally {
      setProcessingBookingId("");
    }
  };

  const handlePhotoChange = async (
    booking: TBooking,
    kind: "beforePhoto" | "afterPhoto",
    file?: File,
  ) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setActionError("Choose a JPEG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_IMAGE_UPLOAD_SIZE_BYTES) {
      setActionError("Photo must be 5 MB or smaller.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setActionError("Could not read the selected photo.");
        return;
      }
      void handleProgressUpdate(booking, {[kind]: reader.result});
    };
    reader.onerror = () => setActionError("Could not read the selected photo.");
    reader.readAsDataURL(file);
  };

  const renderWorkActions = (booking: TBooking) => {
    const workStatus = getWorkStatus(booking);
    const busy = isUpdating && processingBookingId === booking._id;

    if (booking.status === "Cancelled" || booking.status === "Completed") {
      return (
        <span className="text-xs text-muted-foreground">
          No actions available
        </span>
      );
    }

    if (workStatus === "Completed") {
      return (
        <span className="inline-flex items-center gap-1 text-sm font-medium text-green-700">
          <CheckCircle2 className="h-4 w-4" />
          Work Done
        </span>
      );
    }

    const scheduledStartTime = getScheduledStartTime(booking);
    const isBookingDateToday =
      scheduledStartTime !== null &&
      getIndiaDateKey(new Date(scheduledStartTime)) ===
        getIndiaDateKey(new Date(now));

    if (!isBookingDateToday) {
      return (
        <span className="text-xs text-muted-foreground">
          Work actions are only available on the booking date
        </span>
      );
    }

    const checklist: TCleaningChecklist = booking.cleaningChecklist || {
      exteriorWash: false,
      interiorCleaning: false,
      dashboard: false,
      tyreDressing: false,
      vacuumCleaning: false,
    };
    const checklistItems: Array<[keyof TCleaningChecklist, string]> = [
      ["exteriorWash", "Exterior wash"],
      ["interiorCleaning", "Interior cleaning"],
      ["dashboard", "Dashboard"],
      ["tyreDressing", "Tyre dressing"],
      ["vacuumCleaning", "Vacuum cleaning"],
    ];
    const canComplete =
      Boolean(booking.afterPhoto) && Object.values(checklist).every(Boolean);
    const photoInput = (kind: "beforePhoto" | "afterPhoto", title: string) => (
      <label className="block cursor-pointer text-xs text-primary underline">
        {title}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          disabled={busy || isSavingProgress}
          onChange={(event) => {
            void handlePhotoChange(booking, kind, event.target.files?.[0]);
            event.currentTarget.value = "";
          }}
        />
      </label>
    );
    const cleaningDetails =
      workStatus === "NotStarted" ? (
        <div className="space-y-2">
          {booking.beforePhoto ? (
            <div className="space-y-1">
              <ImagePreview
                src={booking.beforePhoto}
                alt="Before cleaning"
                className="h-20 w-28 rounded object-cover"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy || isSavingProgress}
                onClick={() =>
                  void handleProgressUpdate(booking, { beforePhoto: "" })
                }
              >
                Remove photo
              </Button>
            </div>
          ) : null}
          {photoInput("beforePhoto", "Add before-cleaning photo")}
        </div>
      ) : (
        <div className="space-y-2">
          {booking.vehicleInspection ? (
            <div className="space-y-1 rounded border p-2 text-xs">
              <p className="font-medium">Before-service inspection</p>
              {inspectionQuestions.map(([key, title]) => (
                <p key={key}>
                  {title}: {booking.vehicleInspection?.[key]}
                </p>
              ))}
              {booking.vehicleInspection.notes ? (
                <p>Notes: {booking.vehicleInspection.notes}</p>
              ) : null}
            </div>
          ) : null}
          <div className="space-y-1">
            {checklistItems.map(([key, title]) => (
              <label key={key} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={checklist[key]}
                  disabled={busy || isSavingProgress}
                  onChange={(event) =>
                    void handleProgressUpdate(booking, {
                      cleaningChecklist: {
                        ...checklist,
                        [key]: event.target.checked,
                      },
                    })
                  }
                />
                {title}
              </label>
            ))}
          </div>
          {booking.afterPhoto ? (
            <div className="space-y-1">
              <ImagePreview
                src={booking.afterPhoto}
                alt="After cleaning"
                className="h-20 w-28 rounded object-cover"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={busy || isSavingProgress}
                onClick={() =>
                  void handleProgressUpdate(booking, { afterPhoto: "" })
                }
              >
                Remove photo
              </Button>
            </div>
          ) : null}
          {photoInput("afterPhoto", "Add after-cleaning photo")}
          <textarea
            className="w-full rounded border p-2 text-xs"
            placeholder="Cleaning notes (optional)"
            defaultValue={booking.workerNotes || ""}
            maxLength={1000}
            onBlur={(event) => {
              if (event.target.value !== (booking.workerNotes || "")) {
                void handleProgressUpdate(booking, {
                  workerNotes: event.target.value,
                });
              }
            }}
          />
          {!canComplete && (
            <span className="block text-xs text-muted-foreground">
              Complete all checklist items and add an after photo to finish.
            </span>
          )}
        </div>
      );

    if (workStatus === "NotStarted") {
      return (
        <div className="space-y-2">
          {booking.workerEtaAt ? (
            <p className="text-xs text-muted-foreground">
              ETA shared:{" "}
              {new Date(booking.workerEtaAt).toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={1}
              max={360}
              className="w-28"
              placeholder="Minutes"
              aria-label="Estimated arrival in minutes"
              value={etaDrafts[booking._id] || ""}
              onChange={(event) =>
                setEtaDrafts((drafts) => ({
                  ...drafts,
                  [booking._id]: event.target.value,
                }))
              }
            />
            <Button
              size="sm"
              variant="outline"
              disabled={
                isUpdatingEta ||
                !/^\d+$/.test(etaDrafts[booking._id] || "") ||
                Number(etaDrafts[booking._id]) < 1 ||
                Number(etaDrafts[booking._id]) > 360
              }
              onClick={async () => {
                try {
                  await updateBookingEta({
                    id: booking._id,
                    etaMinutes: Number(etaDrafts[booking._id]),
                  }).unwrap();
                  setEtaDrafts((drafts) => ({
                    ...drafts,
                    [booking._id]: "",
                  }));
                  toast.success("Arrival estimate shared with customer.");
                } catch (error) {
                  toast.error(getErrorMessage(error));
                }
              }}
            >
              Share ETA
            </Button>
          </div>
        {booking.customerAttendanceStatus === "NoShowReported" ? (
          <span className="text-xs font-medium text-amber-700">
            Customer availability report is awaiting admin review.
          </span>
        ) : booking.customerAttendanceStatus === "NoShowConfirmed" ? (
          <span className="text-xs font-medium text-red-700">
            Customer no-show confirmed by admin.
          </span>
        ) : null}
        {booking.customerAttendanceStatus !== "NoShowReported" &&
        booking.customerAttendanceStatus !== "NoShowConfirmed" &&
        !booking.vehicleQrVerifiedForWorker &&
        noShowGraceElapsed(booking, now) ? (
          <Button
            size="sm"
            variant="outline"
            disabled={busy || isReportingNoShow}
            onClick={() => void handleCustomerNoShow(booking)}
          >
            Report customer unavailable
          </Button>
        ) : null}
        {!requireCarScan ? null : booking.vehicleQrVerifiedForWorker ? (
          <span className="text-xs font-medium text-green-700">
            Car QR verified for this wash.
          </span>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={busy || isVerifyingVehicle || isSavingProgress}
            onClick={() => setScanBooking(booking)}
          >
            <QrCode className="mr-1 h-4 w-4" />
            Scan car QR code
          </Button>
        )}
          {cleaningDetails}
        <VehicleInspectionForm
          booking={booking}
          disabled={busy || isSavingProgress}
          onSave={(vehicleInspection) =>
            void handleProgressUpdate(booking, { vehicleInspection })
          }
        />
          <Button
            size="sm"
            disabled={
              busy ||
              isUpdating ||
              isSavingProgress ||
              !booking.status ||
              !["Pending", "Confirmed"].includes(booking.status) ||
              !booking.beforePhoto ||
              (requireCarScan && !booking.vehicleQrVerifiedForWorker) ||
              !booking.vehicleInspectionCompletedForWorker ||
              booking.vehicleInspection?.vehicleCategoryMatches !== "Yes" ||
              booking.vehicleInspection?.serviceApplicable !== "Yes"
            }
            onClick={() => handleWorkAction(booking, "start")}
          >
            <Play className="mr-1 h-4 w-4" />
            Start Work
          </Button>
          {booking.vehicleInspectionCompletedForWorker &&
          (booking.vehicleInspection?.vehicleCategoryMatches !== "Yes" ||
            booking.vehicleInspection?.serviceApplicable !== "Yes") ? (
            <p className="text-xs font-medium text-red-700">
              Resolve the vehicle category or service mismatch with an administrator before starting.
            </p>
          ) : !booking.vehicleInspectionCompletedForWorker ? (
            <p className="text-xs text-muted-foreground">
              Save the full inspection before starting this service.
            </p>
          ) : null}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setPauseBooking(booking);
              setPauseReason("");
              setPauseError("");
            }}
          >
            <Pause className="mr-1 h-4 w-4" />
            Request task pause
          </Button>
        </div>
      );
    }

    if (workStatus === "Working") {
      return (
        <div className="flex flex-wrap gap-2">
          <div className="w-full">{cleaningDetails}</div>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || isUpdating || isSavingProgress}
            onClick={() => handleWorkAction(booking, "stop")}
          >
            <Pause className="mr-1 h-4 w-4" />
            Stop Work
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setPauseBooking(booking);
              setPauseReason("");
              setPauseError("");
            }}
          >
            <Pause className="mr-1 h-4 w-4" />
            Request task pause
          </Button>

          <Button
            size="sm"
            disabled={busy || isUpdating || isSavingProgress || !canComplete}
            onClick={() =>
              booking.paymentType === "Individual" &&
              booking.paymentMethod === "Cash" &&
              booking.paymentStatus !== "Paid"
                ? setCashCloseoutBooking(booking)
                : setCashCloseoutBooking(booking)
            }
          >
            <CheckCircle2 className="mr-1 h-4 w-4" />
            Done Work
          </Button>
        </div>
      );
    }

    if (workStatus === "Paused") {
      return (
        <div className="flex flex-wrap gap-2">
          <div className="w-full">{cleaningDetails}</div>
          <Button
            size="sm"
            disabled={busy || isUpdating || isSavingProgress}
            onClick={() => handleWorkAction(booking, "resume")}
          >
            <RotateCcw className="mr-1 h-4 w-4" />
            Resume
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setPauseBooking(booking);
              setPauseReason("");
              setPauseError("");
            }}
          >
            <Pause className="mr-1 h-4 w-4" />
            Request task pause
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={busy || isUpdating || isSavingProgress || !canComplete}
            onClick={() =>
              booking.paymentType === "Individual" &&
              booking.paymentMethod === "Cash" &&
              booking.paymentStatus !== "Paid"
                ? setCashCloseoutBooking(booking)
                : setCashCloseoutBooking(booking)
            }
          >
            <CheckCircle2 className="mr-1 h-4 w-4" />
            Done Work
          </Button>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            My Schedule
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Browse assigned jobs by month and see the time-sorted agenda for each day.
          </p>
        </div>

        <Button
          variant="outline"
          onClick={() => refetch()}
          disabled={isFetching}
        >
          <RefreshCw
            className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      <div className="counter-card-grid">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Total Assigned
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <span className="text-2xl font-bold">{bookings.length}</span>
            <ClipboardList className="h-5 w-5 text-muted-foreground" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Pending / Confirmed
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-amber-600">
              {pendingCount}
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Completed</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-green-600">
              {completedCount}
            </span>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Cancelled</CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-red-600">
              {cancelledCount}
            </span>
          </CardContent>
        </Card>
        <Dialog open={Boolean(pauseBooking)} onOpenChange={(open) => {
          if (!open) {
            setPauseBooking(null);
            setPauseReason("");
            setPauseError("");
          }
        }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Request task pause</DialogTitle>
              <DialogDescription>
                Send this task pause request to the administrator. They can reassign or reschedule the customer booking.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 py-2">
              <Label htmlFor="pause-reason">Reason</Label>
              <textarea
                id="pause-reason"
                className="min-h-24 w-full rounded-md border bg-background p-3 text-sm"
                maxLength={1000}
                value={pauseReason}
                onChange={(event) => {
                  setPauseReason(event.target.value);
                  setPauseError("");
                }}
                placeholder="Example: unavailable, leave, vehicle issue..."
              />
              {pauseError ? (
                <p role="alert" className="text-sm text-red-600">{pauseError}</p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setPauseBooking(null);
                  setPauseReason("");
                  setPauseError("");
                }}
              >
                Cancel
              </Button>
              <Button
                disabled={isSubmittingPause}
                onClick={() => void submitPauseRequest()}
              >
                {isSubmittingPause ? "Sending..." : "Send pause request"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Dialog
        open={Boolean(actionError)}
        onOpenChange={(open) => {
          if (!open) setActionError("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-700">
              <AlertCircle className="h-5 w-5" />
              Unable to update work
            </DialogTitle>
            <DialogDescription>{actionError}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setActionError("")}>Got it</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(scanBooking)}
        onOpenChange={(open) => {
          if (!open) setScanBooking(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Scan the customer&apos;s car QR code</DialogTitle>
            <DialogDescription>
              Scan the QR code for the car assigned to this booking. Starting
              work will be enabled after the server verifies it.
            </DialogDescription>
          </DialogHeader>
          <video
            ref={scannerVideoRef}
            className="aspect-video w-full rounded-md bg-black object-cover"
            autoPlay
            muted
            playsInline
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setScanBooking(null)}
              disabled={isVerifyingVehicle}
            >
              Close scanner
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(cashCloseoutBooking)}
        onOpenChange={(open) => {
          if (!open) setCashCloseoutBooking(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm service completion</DialogTitle>
            <DialogDescription>
              Ask the customer to show the one-time completion code in their
              booking details, then enter it to finish this job.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="completion-otp">Customer completion code</Label>
            <Input
              id="completion-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={completionOtp}
              onChange={(event) =>
                setCompletionOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              placeholder="6-digit code"
            />
            {cashCloseoutBooking?.paymentType === "Individual" &&
            cashCloseoutBooking.paymentMethod === "Cash" &&
            cashCloseoutBooking.paymentStatus !== "Paid" ? (
              <p className="text-sm text-muted-foreground">
                Was ₹{Number(cashCloseoutBooking.amountPayable || 0).toFixed(2)}{" "}
                collected? Choose a cash status to complete the service.
              </p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setCashCloseoutBooking(null);
                setCompletionOtp("");
              }}
            >
              Cancel
            </Button>
            {cashCloseoutBooking?.paymentType === "Individual" &&
            cashCloseoutBooking.paymentMethod === "Cash" &&
            cashCloseoutBooking.paymentStatus !== "Paid" ? (
              <>
                <Button
                  variant="outline"
                  disabled={isUpdating || completionOtp.length !== 6}
                  onClick={() =>
                    cashCloseoutBooking &&
                    void handleWorkAction(
                      cashCloseoutBooking,
                      "done",
                      false,
                      completionOtp,
                    )
                  }
                >
                  Not received
                </Button>
                <Button
                  disabled={isUpdating || completionOtp.length !== 6}
                  onClick={() =>
                    cashCloseoutBooking &&
                    void handleWorkAction(
                      cashCloseoutBooking,
                      "done",
                      true,
                      completionOtp,
                    )
                  }
                >
                  Received
                </Button>
              </>
            ) : (
              <Button
                disabled={isUpdating || completionOtp.length !== 6}
                onClick={() =>
                  cashCloseoutBooking &&
                  void handleWorkAction(
                    cashCloseoutBooking,
                    "done",
                    undefined,
                    completionOtp,
                  )
                }
              >
                Complete service
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={
              <CardTitle className="flex items-center justify-between gap-3">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Previous month"
                  onClick={() => changeMonth(-1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
                  <span aria-live="polite" className="text-center">
                    {format(selectedMonth, "MMMM yyyy")}
                  </span>
                  <Button variant="ghost" size="sm" onClick={goToToday}>
                    Today
                  </Button>
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Next month"
                  onClick={() => changeMonth(1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </CardTitle>
            }
            hasActiveFilters={
              Boolean(searchTerm.trim()) ||
              statusFilter !== "all" ||
              formatDateKey(selectedDay) !== getIndiaDateKey(new Date())
            }
          >
            <div className="space-y-4">
          <div
            className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2"
            role="group"
            aria-label={`${format(selectedMonth, "MMMM yyyy")} booking dates`}
          >
            {monthDays.map((day) => {
              const dayKey = formatDateKey(day);
              const dayCount = bookingsByDay.get(dayKey) || 0;
              const selected = dayKey === formatDateKey(selectedDay);
              const today = dayKey === getIndiaDateKey(new Date());

              return (
                <button
                  key={dayKey}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${today ? "Today, " : ""}${format(
                    day,
                    "MMMM d",
                  )}, ${dayCount} ${dayCount === 1 ? "job" : "jobs"}`}
                  onClick={() => {
                    setSelectedDay(day);
                    setPage(1);
                  }}
                  className={`flex min-h-16 w-16 shrink-0 flex-col items-center justify-center rounded-md border p-1 text-center transition-colors ${
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
                      : today
                        ? "border-primary/40 bg-primary/5 text-primary hover:bg-accent"
                        : "border-border hover:bg-accent"
                  }`}
                >
                  <span className="text-[10px] font-medium uppercase text-muted-foreground">
                    {format(day, "EEE")}
                  </span>
                  <span className="text-sm">{format(day, "d")}</span>
                  <span
                    className={`text-[10px] ${
                      selected
                        ? "text-primary-foreground"
                        : "text-muted-foreground"
                    }`}
                  >
                    {dayCount
                      ? `${dayCount} ${dayCount === 1 ? "job" : "jobs"}`
                      : "—"}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_220px]">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search booking, car, society, service..."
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
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Confirmed">Confirmed</SelectItem>
                <SelectItem value="InProgress">In Progress</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
                <SelectItem value="Cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>
          </div>
            </div>
          </CollapsibleFilterPanel>

          {isLoading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading assigned bookings...
            </div>
          ) : isError ? (
            <div className="space-y-3 py-10 text-center">
              <p className="text-sm text-red-600">
                {getErrorMessage(error)}
              </p>
              <Button variant="outline" onClick={() => refetch()}>
                Try Again
              </Button>
            </div>
          ) : (
            <div className="w-full overflow-x-auto rounded-md border">
              <Table className="min-w-[1700px] w-full">
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Booking ID" sortKey="_id" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Service" sortKey="serviceNameSnapshot" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Plan" sortKey="bookingKind" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Vehicle" sortKey="carId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Society" sortKey="societyId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Flat" sortKey="flatId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Date" sortKey="bookingDate" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Time" sortKey="bookingTime" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Booking Status" sortKey="status" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Work Status" sortKey="workStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <TableHead className="text-right">Details</TableHead>
                    <SortableTableHead label="Working Hours" sortKey="totalWorkingSeconds" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <TableHead>Work Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {selectedDayBookings.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={13}
                        className="h-28 text-center text-muted-foreground"
                      >
                        {monthBookingsCount === 0
                          ? searchTerm.trim() || statusFilter !== "all"
                            ? "No bookings match your search or status filter."
                            : `No bookings are assigned to you for ${format(selectedMonth, "MMMM yyyy")}.`
                          : `No matching assigned bookings for ${format(selectedDay, "MMMM d, yyyy")}.`}
                      </TableCell>
                    </TableRow>
                  ) : (
                    selectedDayBookings.map((booking) => {
                      const workStatus = getWorkStatus(booking);

                      return (
                        <TableRow
                          key={booking._id}
                          className={
                            booking.bookingKind === "Complimentary"
                              ? "bg-fuchsia-50 hover:bg-fuchsia-100"
                              : booking.bookingKind === "Trial"
                                ? "bg-amber-50 hover:bg-amber-100"
                              : undefined
                          }
                        >
                          <TableCell>
                            <div className="font-medium">
                              {booking.bookingId || booking._id.slice(-8)}
                            </div>
                          </TableCell>

                          <TableCell>
                            <div>{getObjectName(booking.serviceId)}</div>
                          </TableCell>

                          <TableCell>
                            {booking.bookingKind === "Complimentary"
                              ? "Complimentary"
                              : booking.bookingKind === "Trial"
                                ? "Introductory trial"
                                : "Standard"}
                            {booking.bookingKind === "Complimentary" && (
                              <span className="mt-1 inline-flex rounded-full bg-fuchsia-200 px-2 py-0.5 text-xs font-semibold text-fuchsia-900">
                                FREE PLAN
                              </span>
                            )}
                            {booking.bookingKind === "Trial" && (
                              <span className="mt-1 inline-flex rounded-full bg-amber-200 px-2 py-0.5 text-xs font-semibold text-amber-900">
                                TRIAL · TRAVEL FEE CASH
                              </span>
                            )}
                            {(booking.serviceRecoveryHistory?.length ?? 0) > 0 && (
                              <span className="mt-1 inline-flex rounded-full bg-cyan-100 px-2 py-0.5 text-xs font-semibold text-cyan-900">
                                MAKE-UP WASH
                              </span>
                            )}
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-2">
                              {typeof booking.carId !== "string" &&
                              booking.carId ? (
                                <ListImage
                                  source={booking.carId.imageUrl}
                                  alt={`${getCarName(booking.carId)} car`}
                                  className="h-12 w-16"
                                />
                              ) : (
                                <CarFront className="h-4 w-4 text-muted-foreground" />
                              )}
                              <span>{getCarName(booking.carId)}</span>
                            </div>
                          </TableCell>

                          <TableCell>
                            {getObjectName(booking.societyId)}
                          </TableCell>

                          <TableCell>
                            {getFlatName(booking.flatId)}
                          </TableCell>

                          <TableCell>{formatDate(booking.bookingDate)}</TableCell>

                          <TableCell>{booking.bookingTime || "—"}</TableCell>

                          <TableCell>
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(
                                booking.status,
                              )}`}
                            >
                              {booking.status || "Unknown"}
                            </span>
                          </TableCell>

                          <TableCell>
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${workStatusClass(
                                workStatus,
                              )}`}
                            >
                              {workStatus}
                            </span>
                            <div>
                              <Dialog
                                open={detailBooking?._id === booking._id}
                                onOpenChange={(open) => {
                                  if (!open) setDetailBooking(null);
                                }}
                              >
                                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
                                  <DialogHeader>
                                    <DialogTitle>Task details & work timeline</DialogTitle>
                                    <DialogDescription>
                                      Work session times are shown in India time.
                                    </DialogDescription>
                                  </DialogHeader>
                              <div className="mt-3 space-y-4 rounded-md border bg-background p-3">
                                {typeof booking.carId !== "string" &&
                                booking.carId?.imageUrl ? (
                                  <ImagePreview
                                    src={booking.carId.imageUrl}
                                    alt={`${getCarName(booking.carId)} car`}
                                    className="h-52 w-full rounded-md object-cover"
                                  />
                                ) : null}
                                <div>
                                  <p className="font-semibold">
                                    {getObjectName(booking.serviceId)}
                                  </p>
                                  <p className="text-muted-foreground">
                                    Booking #{booking.bookingId || booking._id}
                                  </p>
                                  <p className="text-muted-foreground">
                                    {formatDate(booking.bookingDate)} ·{" "}
                                    {booking.bookingTime || "—"}
                                  </p>
                                  <p className="text-muted-foreground">
                                    {getCarName(booking.carId)} ·{" "}
                                    {getObjectName(booking.societyId)} · Flat{" "}
                                    {getFlatName(booking.flatId)}
                                  </p>
                                  <Button asChild size="sm" variant="outline">
                                    <a
                                      href={getNavigationUrl(booking)}
                                      target="_blank"
                                      rel="noreferrer"
                                    >
                                      <MapPin className="mr-1 h-4 w-4" />
                                      Navigate
                                    </a>
                                  </Button>
                                  {typeof booking.carId !== "string" &&
                                  booking.carId ? (
                                    <p className="text-sm text-muted-foreground">
                                      {[booking.carId.color, booking.carId.carType, booking.carId.parkingSlot]
                                        .filter(Boolean)
                                        .join(" · ") || "No additional vehicle details"}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                  <div>
                                    <p className="font-medium">Booking status</p>
                                    <p className="text-muted-foreground">
                                      {booking.status || "Unknown"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="font-medium">Work status</p>
                                    <p className="text-muted-foreground">{workStatus}</p>
                                  </div>
                                  <div>
                                    <p className="font-medium">Payment type</p>
                                    <p className="text-muted-foreground">
                                      {booking.paymentType || "—"}
                                    </p>
                                  </div>
                                  <div>
                                    <p className="font-medium">Payment status</p>
                                    <p className="text-muted-foreground">
                                      {booking.paymentStatus || "—"}
                                    </p>
                                  </div>
                                  {booking.paymentMethod === "Cash" && (
                                    <div>
                                      <p className="font-medium">Cash collection</p>
                                      <p className="text-muted-foreground">
                                        {booking.cashCollectionStatus ||
                                          (booking.paymentStatus === "Paid"
                                            ? "Received"
                                            : "NotRecorded")}
                                      </p>
                                    </div>
                                  )}
                                  <div>
                                    <p className="font-medium">Amount</p>
                                    <p className="text-muted-foreground">
                                      {typeof booking.amountPayable === "number"
                                        ? `₹${booking.amountPayable.toFixed(2)}`
                                        : "—"}
                                    </p>
                                  </div>
                                  {booking.membershipId ? (
                                    <div>
                                      <p className="font-medium">Membership</p>
                                      <p className="break-all text-muted-foreground">
                                        {typeof booking.membershipId === "string"
                                          ? booking.membershipId
                                          : booking.membershipId._id || "—"}
                                      </p>
                                    </div>
                                  ) : null}
                                </div>

                                <section className="space-y-2 rounded-md border p-3">
                                  <h3 className="font-semibold">Customer details</h3>
                                  {typeof booking.customerId !== "string" &&
                                  booking.customerId ? (
                                    <>
                                      <div className="flex items-center gap-3">
                                        {booking.customerId.imageUrl ? (
                                          <ImagePreview
                                            src={booking.customerId.imageUrl}
                                            alt={`${booking.customerId.name || "Customer"} profile`}
                                            className="h-12 w-12 rounded-full object-cover"
                                          />
                                        ) : null}
                                        <p className="font-medium">
                                          {booking.customerId.name || "Customer"}
                                        </p>
                                      </div>
                                      <div className="grid gap-2 text-sm sm:grid-cols-2">
                                        <p>
                                          <span className="text-muted-foreground">Phone: </span>
                                          {booking.customerId.phone ? (
                                            <a
                                              className="text-primary underline"
                                              href={`tel:${booking.customerId.phone}`}
                                            >
                                              {booking.customerId.phone}
                                            </a>
                                          ) : "—"}
                                        </p>
                                        <p className="break-all">
                                          <span className="text-muted-foreground">Email: </span>
                                          {booking.customerId.email || "—"}
                                        </p>
                                        <p className="sm:col-span-2">
                                          <span className="text-muted-foreground">Address: </span>
                                          {booking.customerId.address || "—"}
                                        </p>
                                      </div>
                                    </>
                                  ) : typeof booking.carId !== "string" &&
                                     booking.carId &&
                                     (booking.carId.ownerName ||
                                       booking.carId.ownerPhone ||
                                       booking.carId.ownerEmail) ? (
                                     <>
                                       <p className="font-medium">
                                         {booking.carId.ownerName || "Customer"}
                                       </p>
                                       <div className="grid gap-2 text-sm sm:grid-cols-2">
                                         <p>
                                           <span className="text-muted-foreground">Phone: </span>
                                           {booking.carId.ownerPhone ? (
                                             <a
                                               className="text-primary underline"
                                               href={`tel:${booking.carId.ownerPhone}`}
                                             >
                                               {booking.carId.ownerPhone}
                                             </a>
                                           ) : "—"}
                                         </p>
                                         <p className="break-all">
                                           <span className="text-muted-foreground">Email: </span>
                                           {booking.carId.ownerEmail || "—"}
                                         </p>
                                       </div>
                                     </>
                                  ) : (
                                    <p className="text-sm text-muted-foreground">
                                      Customer details are unavailable.
                                    </p>
                                  )}
                                </section>

                                <div>
                                  <p className="mb-2 font-medium">Cleaning photos</p>
                                  <div className="grid grid-cols-2 gap-2">
                                    {[
                                      ["Before cleaning", booking.beforePhoto],
                                      ["After cleaning", booking.afterPhoto],
                                    ].map(([label, photo]) => (
                                      <figure key={label} className="min-w-0">
                                        <figcaption className="mb-1 text-muted-foreground">
                                          {label}
                                        </figcaption>
                                        {photo ? (
                                          <a href={resolveImageUrl(photo)} target="_blank" rel="noreferrer">
                                            <ImagePreview
                                              src={photo}
                                              alt={label}
                                              className="h-24 w-full rounded object-cover"
                                            />
                                          </a>
                                        ) : (
                                          <p className="flex h-24 items-center justify-center rounded bg-muted text-muted-foreground">
                                            Not uploaded
                                          </p>
                                        )}
                                      </figure>
                                    ))}
                                  </div>
                                </div>

                                <div>
                                  <p className="mb-2 font-medium">Cleaning checklist</p>
                                  <ul className="space-y-1">
                                    {[
                                      ["Exterior wash", "exteriorWash"],
                                      ["Interior cleaning", "interiorCleaning"],
                                      ["Dashboard", "dashboard"],
                                      ["Tyre dressing", "tyreDressing"],
                                      ["Vacuum cleaning", "vacuumCleaning"],
                                    ].map(([label, key]) => (
                                      <li key={key} className="flex justify-between gap-2">
                                        <span>{label}</span>
                                        <span className={
                                          booking.cleaningChecklist?.[
                                            key as keyof TCleaningChecklist
                                          ]
                                            ? "font-medium text-emerald-700"
                                            : "text-muted-foreground"
                                        }>
                                          {booking.cleaningChecklist?.[
                                            key as keyof TCleaningChecklist
                                          ]
                                            ? "Done"
                                            : "Pending"}
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>

                                <div>
                                  <p className="font-medium">Worker notes</p>
                                  <p className="whitespace-pre-wrap text-muted-foreground">
                                    {booking.workerNotes || "No notes"}
                                  </p>
                                </div>
                                <div>
                                  <p className="font-medium">
                                    Entry / parking instructions
                                  </p>
                                  <p className="whitespace-pre-wrap text-muted-foreground">
                                    {booking.remarks || "No booking note"}
                                  </p>
                                </div>

                                <div>
                                  <p className="mb-2 font-medium">Work timeline</p>
                                  <ol className="space-y-2 border-l pl-3">
                                    {(booking.workSessions || []).map(
                                      (session, index) => (
                                        <li key={`${session.startedAt}-${index}`}>
                                          <p className="font-medium">
                                            {index === 0 ? "Started" : "Resumed"}
                                          </p>
                                          <p className="text-muted-foreground">
                                            {formatTimelineTime(session.startedAt)}
                                          </p>
                                          {session.endedAt ? (
                                            <>
                                              <p className="mt-1 font-medium">
                                                {workStatus === "Completed" &&
                                                index ===
                                                  (booking.workSessions?.length || 0) - 1
                                                  ? "Work completed"
                                                  : "Paused"}
                                              </p>
                                              <p className="text-muted-foreground">
                                                {formatTimelineTime(session.endedAt)}
                                                {typeof session.durationSeconds ===
                                                "number"
                                                  ? ` · ${formatWorkingTime(session.durationSeconds)}`
                                                  : ""}
                                              </p>
                                            </>
                                          ) : (
                                            <p className="text-emerald-700">
                                              Session active
                                            </p>
                                          )}
                                        </li>
                                      ),
                                    )}
                                    {booking.workCompletedAt &&
                                    !booking.workSessions?.length ? (
                                      <li>
                                        <p className="font-medium">Job finished</p>
                                        <p className="text-muted-foreground">
                                          {formatTimelineTime(booking.workCompletedAt)}
                                        </p>
                                      </li>
                                    ) : null}
                                    {!booking.workSessions?.length ? (
                                      <li className="text-muted-foreground">
                                        No work sessions recorded yet.
                                      </li>
                                    ) : null}
                                  </ol>
                                  <p className="mt-2 font-medium">
                                    Total working time:{" "}
                                    {formatWorkingTime(getElapsedSeconds(booking))}
                                  </p>
                                </div>
                              </div>
                                  <DialogFooter>
                                    <Button
                                      variant="outline"
                                      onClick={() => setDetailBooking(null)}
                                    >
                                      Close
                                    </Button>
                                  </DialogFooter>
                                </DialogContent>
                              </Dialog>
                            </div>
                          </TableCell>

                          <TableCell className="text-right">
                            <IconActionButton
                              label="View task details"
                              onClick={() => setDetailBooking(booking)}
                            >
                              <Eye className="h-4 w-4" />
                            </IconActionButton>
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-2 font-mono text-sm font-semibold">
                              <Timer className="h-4 w-4 text-muted-foreground" />
                              {formatWorkingTime(getElapsedSeconds(booking))}
                            </div>
                            {workStatus === "Working" && (
                              <span className="mt-1 block text-xs text-emerald-600">
                                Timer running
                              </span>
                            )}
                          </TableCell>

                          <TableCell className="min-w-[220px]">
                            {renderWorkActions(booking)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {isFetching && !isLoading && (
            <p className="text-xs text-muted-foreground">
              Refreshing bookings...
            </p>
          )}
          {!isLoading && !isError && totalRecords > 0 && (
            <ListPagination
              page={Number(meta.page ?? page)}
              totalPages={totalPages}
              totalItems={totalRecords}
              pageSize={pageSize}
              isLoading={isFetching}
              itemLabel="assigned bookings"
              onPageChange={setPage}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default AssignedBookings;
