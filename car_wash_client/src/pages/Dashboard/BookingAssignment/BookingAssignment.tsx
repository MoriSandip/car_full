import React, { useCallback, useEffect, useMemo, useState } from "react";


import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import { Input } from "@/components/ui/input";
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import useServerTable from "@/components/useServerTable";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  Users,
  UserRoundCheck,
  UserRoundX,
  RefreshCw,
} from "lucide-react";
import { addMonths, endOfMonth, format, startOfMonth } from "date-fns";
import {
  TAssignmentBooking,
  useAssignWorkerToBookingMutation,
  useAssignWorkerToBookingRangeMutation,
  useAssignWorkerToMembershipRangeMutation,
  useGetBookingWorkerRosterQuery,
  useAutoAssignUnassignedBookingsMutation,
  useCreateBookingScheduleOfferMutation,
  useGetBookingsForAssignmentQuery,
  useLazyGetBookingsForAssignmentQuery,
  useGetWorkersForAssignmentQuery,
} from "@/redux/features/bookingNew/bookingAssignmentApi";
import { useGetMyCompanyFeaturesQuery } from "@/redux/features/settings/settingsApi";

const getId = (value: any): string => {
  if (value == null) return "";

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (typeof value === "object") {
    const id = value._id ?? value.id ?? value.$oid;
    return id == null || id === value ? "" : getId(id);
  }

  return "";
};

const getList = (response: any): TAssignmentBooking[] => {
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.data?.data)) return response.data.data;
  return [];
};

const getWorkerName = (worker: any) => {
  if (!worker) return "Unassigned";

  if (typeof worker === "string") {
    return `Worker ID: ${worker.slice(-6)}`;
  }

  return worker.name || worker.email || "Assigned Worker";
};

const getRequestedAvailability = (booking: TAssignmentBooking) => {
  if (booking.schedulingPreference === "Window") {
    return `Window ${booking.preferredTimeStart}–${booking.preferredTimeEnd}`;
  }
  if (booking.schedulingPreference === "Fixed") {
    return `Fixed ${booking.preferredTimeStart || booking.bookingTime}`;
  }
  return "Any operating time";
};

const getCarName = (booking: TAssignmentBooking) => {
  const car = booking.carId;

  if (!car || typeof car !== "object") return "—";

  return [
    car.registrationNumber || car.carNumber || "",
    [car.make || car.brand, car.model].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(" — ") || "—";
};

const getSocietyName = (booking: TAssignmentBooking) => {
  const society = booking.societyId;

  return typeof society === "object" && society
    ? society.name || "—"
    : "—";
};

const getFlatName = (booking: TAssignmentBooking) => {
  const flat = booking.flatId;

  if (!flat || typeof flat !== "object") return "—";

  return (
    flat.flatNumber ||
    flat.flatNo ||
    flat.flatName ||
    flat.name ||
    "—"
  );
};

const getErrorMessage = (error: any) =>
  error?.data?.message ||
  error?.message ||
  "Something went wrong. Please try again.";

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

const statusClass = (status: string) => {
  switch (status) {
    case "Confirmed":
    case "Assigned":
      return "bg-blue-100 text-blue-700";

    case "InProgress":
    case "In Progress":
      return "bg-amber-100 text-amber-700";

    case "Completed":
      return "bg-green-100 text-green-700";

    case "Cancelled":
      return "bg-red-100 text-red-700";

    case "Pending":
      return "bg-gray-100 text-gray-700";

    default:
      return "bg-gray-100 text-gray-700";
  }
};

const availabilityLabel = (status?: TTaskAvailabilityStatus) => {
  switch (status) {
    case "checking":
      return "Checking availability";
    case "available":
      return "Worker available";
    case "other-society":
      return "Other-society worker available";
    case "unavailable":
      return "No worker available";
    case "error":
      return "Availability check failed";
    default:
      return "Availability not checked";
  }
};

const availabilityClass = (status?: TTaskAvailabilityStatus) => {
  switch (status) {
    case "available":
      return "bg-blue-100 text-blue-700";
    case "other-society":
      return "bg-indigo-100 text-indigo-700";
    case "unavailable":
    case "error":
      return "bg-red-100 text-red-700";
    case "checking":
    default:
      return "bg-amber-100 text-amber-800";
  }
};

type TPendingAssignment = {
  booking: TAssignmentBooking;
  reason: string;
  workerId: string;
};

type TTaskAvailabilityStatus =
  | "checking"
  | "available"
  | "other-society"
  | "unavailable"
  | "error";

type TAvailableTaskWorkerAssignmentProps = {
  bookingId: string;
  selectedWorkerId: string;
  isBusy: boolean;
  onWorkerChange: (workerId: string) => void;
  onAssign: () => void;
  onAvailabilityChange: (
    bookingId: string,
    status: TTaskAvailabilityStatus,
  ) => void;
};

const AvailableTaskWorkerAssignment: React.FC<
  TAvailableTaskWorkerAssignmentProps
> = ({
  bookingId,
  selectedWorkerId,
  isBusy,
  onWorkerChange,
  onAssign,
  onAvailabilityChange,
}) => {
  const {
    data: roster = [],
    isLoading,
    isError,
    refetch,
  } = useGetBookingWorkerRosterQuery({ bookingId });
  const {
    data: crossSocietyRoster = [],
    isLoading: isCrossSocietyLoading,
    isError: isCrossSocietyError,
  } = useGetBookingWorkerRosterQuery(
    { bookingId, crossSociety: true },
    { skip: false },
  );
  const availableWorkers = roster.filter((worker) => worker.isAvailable);
  const crossSocietyWorkers = crossSocietyRoster.filter(
    (worker) => worker.isAvailable,
  );
  const selectedWorkerIsAvailable = availableWorkers.some(
    (worker) => worker._id === selectedWorkerId,
  );
  const availabilityStatus: TTaskAvailabilityStatus = isError
    ? "error"
    : isLoading || (!availableWorkers.length && isCrossSocietyLoading)
      ? "checking"
      : availableWorkers.length
        ? "available"
        : isCrossSocietyError
          ? "error"
          : crossSocietyWorkers.length
            ? "other-society"
            : "unavailable";

  useEffect(() => {
    onAvailabilityChange(bookingId, availabilityStatus);
  }, [availabilityStatus, bookingId, onAvailabilityChange]);

  if (isLoading) {
    return (
      <p className="text-xs text-muted-foreground">
        Checking worker availability for this task...
      </p>
    );
  }

  if (isError) {
    return (
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-red-600">
          Could not check worker availability.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!availableWorkers.length) {
    return (
      <div className="space-y-2">
        <p className="text-xs text-amber-700">
          No worker is available in this society for this booking date and time.
        </p>
        {isCrossSocietyLoading ? (
          <p className="text-xs text-muted-foreground">
            Checking workers in other societies...
          </p>
        ) : crossSocietyWorkers.length ? (
          <div className="rounded-md border border-blue-200 bg-blue-50 p-2">
            <p className="mb-2 text-xs font-medium text-blue-900">
              Available workers in other societies
            </p>
            <div className="flex gap-2">
              <Select
                value={
                  crossSocietyWorkers.some(
                    (worker) => worker._id === selectedWorkerId,
                  )
                    ? selectedWorkerId
                    : ""
                }
                onValueChange={onWorkerChange}
              >
                <SelectTrigger className="min-w-0 flex-1">
                  <SelectValue placeholder="Choose another-society worker" />
                </SelectTrigger>
                <SelectContent>
                  {crossSocietyWorkers.map((worker) => (
                    <SelectItem key={worker._id} value={worker._id}>
                      {worker.name || worker.email || worker._id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <SupportWriteAction>
                <IconActionButton
                  label="Assign worker from another society"
                  disabled={
                    !crossSocietyWorkers.some(
                      (worker) => worker._id === selectedWorkerId,
                    ) || isBusy
                  }
                  onClick={onAssign}
                >
                  {isBusy ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserRoundCheck className="h-4 w-4" />
                  )}
                </IconActionButton>
              </SupportWriteAction>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No available worker was found in other societies.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex gap-2">
      <Select
        value={selectedWorkerIsAvailable ? selectedWorkerId : ""}
        onValueChange={onWorkerChange}
      >
        <SelectTrigger className="min-w-0 flex-1">
          <SelectValue placeholder="Choose an available worker" />
        </SelectTrigger>
        <SelectContent>
          {availableWorkers.map((worker) => (
            <SelectItem key={worker._id} value={worker._id}>
              {worker.name || worker.email || worker._id}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <SupportWriteAction>
        <IconActionButton
          label="Assign pending task"
          disabled={!selectedWorkerIsAvailable || isBusy}
          onClick={onAssign}
        >
          {isBusy ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <UserRoundCheck className="h-4 w-4" />
          )}
        </IconActionButton>
      </SupportWriteAction>
    </div>
  );
};

const BookingAssignment: React.FC = () => {
  const [selectedMonth, setSelectedMonth] = useState(() =>
    startOfMonth(new Date())
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<
    "all" | "assigned" | "unassigned"
  >("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const {
    page,
    setPage,
    pageSize,
  } = useServerTable("bookingDate");
  const [fetchBookings] = useLazyGetBookingsForAssignmentQuery();
  const [selectedWorkers, setSelectedWorkers] = useState<
    Record<string, string>
  >({});
  const [pendingTasks, setPendingTasks] = useState<TPendingAssignment[]>([]);
  const [availabilityByBooking, setAvailabilityByBooking] = useState<
    Record<string, TTaskAvailabilityStatus>
  >({});
  const [monthlyBookingsForSummary, setMonthlyBookingsForSummary] = useState<
    TAssignmentBooking[]
  >([]);
  const [isLoadingMonthlySummary, setIsLoadingMonthlySummary] = useState(true);
  const [monthlySummaryError, setMonthlySummaryError] = useState("");
  const [monthlySummaryRefreshKey, setMonthlySummaryRefreshKey] = useState(0);
  const [scheduleOfferInputs, setScheduleOfferInputs] = useState<
    Record<string, { bookingDate: string; bookingTime: string; reason: string }>
  >({});
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const monthStart = startOfMonth(selectedMonth);
  const nextMonthStart = addMonths(monthStart, 1);

  const {
    currentData: bookingResponse,
    isLoading,
    isFetching,
    isError,
    refetch: refetchBookings,
  } = useGetBookingsForAssignmentQuery({
    page,
    limit: 1000,
    from: format(monthStart, "yyyy-MM-dd"),
    toExclusive: format(nextMonthStart, "yyyy-MM-dd"),
    searchTerm: searchTerm.trim() || undefined,
    status: statusFilter === "all" ? undefined : statusFilter,
    assigned: assignmentFilter === "all" ? undefined : assignmentFilter,
  });

  const {
    data: workers = [],
    isError: workersError,
    refetch: refetchWorkers,
  } = useGetWorkersForAssignmentQuery();

  const [assignWorker, { isLoading: isAssigning }] =
    useAssignWorkerToBookingMutation();
  const [assignMembershipRange, { isLoading: isAssigningMembership }] =
    useAssignWorkerToMembershipRangeMutation();
  const [assignBookingRange, { isLoading: isAssigningRange }] =
    useAssignWorkerToBookingRangeMutation();
  const [createScheduleOffer, { isLoading: isOfferingSchedule }] =
    useCreateBookingScheduleOfferMutation();

  const [autoAssignBookings, { isLoading: isAutoAssigning }] =
    useAutoAssignUnassignedBookingsMutation();
  const updateAvailabilityStatus = useCallback(
    (bookingId: string, status: TTaskAvailabilityStatus) => {
      setAvailabilityByBooking((previous) =>
        previous[bookingId] === status
          ? previous
          : { ...previous, [bookingId]: status },
      );
    },
    [],
  );
  const { data: companyFeaturesResponse } = useGetMyCompanyFeaturesQuery();
  const features = companyFeaturesResponse?.data?.features;
  const canAutoAssign = features?.automaticTaskAssignment !== false;
  const canImportExport = features?.dataImportExport !== false;

  const bookings = useMemo(
    () => getList(bookingResponse),
    [bookingResponse]
  );
  useEffect(() => {
    let isCurrent = true;
    setIsLoadingMonthlySummary(true);
    setMonthlySummaryError("");

    const loadMonthlyBookings = async () => {
      try {
        const from = format(monthStart, "yyyy-MM-dd");
        const toExclusive = format(nextMonthStart, "yyyy-MM-dd");
        const firstPage = await fetchBookings({
          page: 1,
          limit: 100,
          from,
          toExclusive,
        }).unwrap();
        const allBookings = getList(firstPage);
        const totalPages = Math.max(
          1,
          Number(firstPage.meta?.totalPage ?? 1),
        );

        for (let summaryPage = 2; summaryPage <= totalPages; summaryPage += 1) {
          const response = await fetchBookings({
            page: summaryPage,
            limit: 100,
            from,
            toExclusive,
          }).unwrap();
          allBookings.push(...getList(response));
        }

        if (isCurrent) setMonthlyBookingsForSummary(allBookings);
      } catch (error) {
        if (isCurrent) {
          setMonthlySummaryError(getErrorMessage(error));
          setMonthlyBookingsForSummary([]);
        }
      } finally {
        if (isCurrent) setIsLoadingMonthlySummary(false);
      }
    };

    void loadMonthlyBookings();
    return () => {
      isCurrent = false;
    };
  }, [fetchBookings, monthlySummaryRefreshKey, selectedMonth]);

  const assignmentTaskBookings = useMemo(
    () =>
      monthlyBookingsForSummary.filter((booking) =>
        ["Pending", "Confirmed"].includes(booking.status),
      ),
    [monthlyBookingsForSummary],
  );
  const totalTaskCount = assignmentTaskBookings.length;

  const activeWorkers = useMemo(
    () =>
      workers.filter((worker) => {
        const status = String(worker.status || "").toLowerCase();

        return !status || status === "active";
      }),
    [workers]
  );

  const assignedCount = assignmentTaskBookings.filter((booking) =>
    Boolean(getId(booking.workerId)),
  ).length;
  const unassignedCount = Math.max(
    0,
    totalTaskCount - assignedCount,
  );

  const selectedDayBookings = useMemo(
    () => bookings,
    [bookings]
  );
  const coverageTasks = useMemo(() => {
    const tasksById = new Map<string, TPendingAssignment>();
    selectedDayBookings
      .filter(
        (booking) =>
          !getId(booking.workerId) &&
          ["Pending", "Confirmed"].includes(booking.status),
      )
      .forEach((booking) => {
        tasksById.set(booking._id, {
          booking,
          reason: "No worker is assigned to this booking yet.",
          workerId: "",
        });
      });
    pendingTasks.forEach((task) => {
        const currentBooking = selectedDayBookings.find(
          (booking) => booking._id === task.booking._id,
        );
        if (currentBooking && !getId(currentBooking.workerId)) {
          tasksById.set(task.booking._id, { ...task, booking: currentBooking });
        }
    });
    return [...tasksById.values()].sort(
      (left, right) =>
        left.booking.bookingDate.localeCompare(right.booking.bookingDate) ||
        left.booking.bookingTime.localeCompare(right.booking.bookingTime) ||
        left.booking._id.localeCompare(right.booking._id),
    );
  }, [pendingTasks, selectedDayBookings]);
  const assignmentRangeCards = useMemo(() => {
    const sorted = [...selectedDayBookings].sort((left, right) => {
      const leftKey = [
        getId(left.societyId),
        getId(left.flatId),
        getId(left.carId),
        getId(left.membershipId),
        left.serviceNameSnapshot || "",
        left.schedulingPreference || "Any",
        left.preferredTimeStart || "",
        left.preferredTimeEnd || "",
        left.bookingTime || "",
      ].join("|");
      const rightKey = [
        getId(right.societyId),
        getId(right.flatId),
        getId(right.carId),
        getId(right.membershipId),
        right.serviceNameSnapshot || "",
        right.schedulingPreference || "Any",
        right.preferredTimeStart || "",
        right.preferredTimeEnd || "",
        right.bookingTime || "",
      ].join("|");
      if (leftKey !== rightKey) return leftKey.localeCompare(rightKey);
      return left.bookingDate.localeCompare(right.bookingDate);
    });

    type AssignmentRange = {
      key: string;
      startDate: string;
      endDate: string;
      bookings: TAssignmentBooking[];
      booking: TAssignmentBooking;
    };
    const cards: AssignmentRange[] = [];

    sorted.forEach((booking) => {
      const membershipId = getId(booking.membershipId);
      const key = membershipId
        ? `membership:${membershipId}`
        : [
            getId(booking.societyId),
            getId(booking.flatId),
            getId(booking.carId),
            booking.serviceNameSnapshot || "",
            booking.schedulingPreference || "Any",
            booking.preferredTimeStart || "",
            booking.preferredTimeEnd || "",
            booking.bookingTime || "",
          ].join("|");
      const card = cards.find((item) => {
        if (item.key !== key) return false;
        if (membershipId) return true;
        const end = new Date(`${item.endDate}T00:00:00Z`);
        end.setUTCDate(end.getUTCDate() + 1);
        return end.toISOString().slice(0, 10) === booking.bookingDate.slice(0, 10);
      });
      if (!card) {
        cards.push({
          key,
          startDate: booking.bookingDate.slice(0, 10),
          endDate: booking.bookingDate.slice(0, 10),
          bookings: [booking],
          booking,
        });
      } else {
        const bookingDate = booking.bookingDate.slice(0, 10);
        if (bookingDate < card.startDate) card.startDate = bookingDate;
        if (bookingDate > card.endDate) card.endDate = bookingDate;
        card.bookings.push(booking);
      }
    });
    return cards;
  }, [selectedDayBookings]);

  const changeMonth = (amount: number) => {
    const nextMonth = addMonths(selectedMonth, amount);
    setSelectedMonth(nextMonth);
    setPage(1);
  };

  const handleAssignRange = async (
    bookingsToAssign: TAssignmentBooking[],
    workerId: string,
  ) => {
    if (!workerId) {
      setActionError("Choose a worker for this customer task range.");
      setActionSuccess("");
      return;
    }
    const eligible = bookingsToAssign.filter((booking) =>
      !["InProgress", "Completed", "Cancelled"].includes(booking.status),
    );
    if (!eligible.length) {
      setActionError("No assignable tasks remain in this date range.");
      return;
    }
    setActionError("");
    setActionSuccess("");

    const membershipIds = [
      ...new Set(eligible.map((booking) => getId(booking.membershipId)).filter(Boolean)),
    ];
    if (membershipIds.length === 1) {
      const membership = eligible.find(
        (booking) => getId(booking.membershipId) === membershipIds[0],
      )?.membershipId;
      const eligibleDates = eligible
        .map((booking) => booking.bookingDate.slice(0, 10))
        .sort();
      const membershipStartDate =
        typeof membership === "object" && membership?.startDate
          ? membership.startDate.slice(0, 10)
          : eligibleDates[0];
      const membershipEndDate =
        typeof membership === "object" && membership?.endDate
          ? membership.endDate.slice(0, 10)
          : eligibleDates[eligibleDates.length - 1];
      if (!membershipStartDate || !membershipEndDate) {
        setActionError("Membership dates are unavailable. Refresh and retry.");
        return;
      }
      try {
        const result = await assignMembershipRange({
          membershipId: membershipIds[0],
          workerId,
          startDate: membershipStartDate,
          endDate: membershipEndDate,
        }).unwrap();
        const bulkResult = result.data;
        const uncoveredCount = Math.max(
          0,
          bulkResult.unassignedCount,
        );
        setPendingTasks((previous) =>
          previous.filter(
            (task) =>
              !eligible.some((booking) => booking._id === task.booking._id),
          ),
        );
        setActionSuccess(
          `Worker assigned to ${bulkResult.assignedCount} task${bulkResult.assignedCount === 1 ? "" : "s"}. ${bulkResult.pauseRequestCount} task${bulkResult.pauseRequestCount === 1 ? "" : "s"} on approved leave dates sent to Pause Task Requests.`,
        );
        setActionError(
          uncoveredCount
            ? `${uncoveredCount} task${uncoveredCount === 1 ? "" : "s"} still need worker coverage because no matching shift or free time was available.`
            : "",
        );
      } catch (error) {
        setActionError(getErrorMessage(error));
      }
      setMonthlySummaryRefreshKey((current) => current + 1);
      await refetchBookings();
      return;
    }

    const rangeDates = eligible
      .map((booking) => booking.bookingDate.slice(0, 10))
      .sort();
    try {
      const result = await assignBookingRange({
        bookingIds: eligible.map((booking) => booking._id),
        workerId,
        startDate: rangeDates[0],
        endDate: rangeDates[rangeDates.length - 1],
      }).unwrap();
      const failures = result.data.failedBookings;
      const bookingsById = new Map(
        eligible.map((booking) => [booking._id, booking]),
      );
      setPendingTasks((previous) => [
        ...previous.filter(
          (task) =>
            !eligible.some((booking) => booking._id === task.booking._id),
        ),
        ...failures.flatMap((failure) => {
          const booking = bookingsById.get(failure.bookingId);
          return booking ? [{ booking, reason: failure.reason, workerId }] : [];
        }),
      ]);
      setActionSuccess(
        `Worker assigned to ${result.data.assignedCount} task${result.data.assignedCount === 1 ? "" : "s"}. ${result.data.pauseRequestCount} task${result.data.pauseRequestCount === 1 ? "" : "s"} sent to Pause Task Requests. ${result.data.failedCount} task${result.data.failedCount === 1 ? "" : "s"} need review.`,
      );
      setActionError(
        failures.length
          ? `${failures.length} task${failures.length === 1 ? "" : "s"} need review. ${failures[0].reason}`
          : "",
      );
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
    setMonthlySummaryRefreshKey((current) => current + 1);
    await refetchBookings();
  };

  const handleAssignPendingTask = async (
    pendingTask: TPendingAssignment,
    workerId: string,
  ) => {
    if (!workerId) return;
    setActionError("");
    setActionSuccess("");
    try {
      await assignWorker({
        bookingId: pendingTask.booking._id,
        workerId,
      }).unwrap();
      setPendingTasks((previous) =>
        previous.filter((task) => task.booking._id !== pendingTask.booking._id),
      );
      setActionSuccess("Pending task assigned successfully.");
      setMonthlySummaryRefreshKey((current) => current + 1);
      await refetchBookings();
    } catch (error) {
      const reason = getErrorMessage(error);
      setPendingTasks((previous) =>
        previous.map((task) =>
          task.booking._id === pendingTask.booking._id
            ? { ...task, reason, workerId }
            : task,
        ),
      );
      setActionError(reason);
    }
  };

  const handleOfferAlternativeTime = async (booking: TAssignmentBooking) => {
    const offer = scheduleOfferInputs[booking._id];
    if (!offer?.bookingDate || !offer.bookingTime || !offer.reason?.trim()) {
      setActionError("Enter an alternative date, time, and reason.");
      setActionSuccess("");
      return;
    }
    setActionError("");
    setActionSuccess("");
    try {
      await createScheduleOffer({
        bookingId: booking._id,
        body: {
          bookingDate: offer.bookingDate,
          bookingTime: offer.bookingTime,
          reason: offer.reason.trim(),
        },
      }).unwrap();
      setActionSuccess("Alternative time sent to the customer for approval.");
      await refetchBookings();
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const updateScheduleOfferInput = (
    bookingId: string,
    field: "bookingDate" | "bookingTime" | "reason",
    value: string,
  ) => {
    setScheduleOfferInputs((previous) => ({
      ...previous,
      [bookingId]: {
        bookingDate: previous[bookingId]?.bookingDate ?? "",
        bookingTime: previous[bookingId]?.bookingTime ?? "",
        reason: previous[bookingId]?.reason ?? "",
        [field]: value,
      },
    }));
  };

  const handleRefresh = () => {
    setMonthlySummaryRefreshKey((current) => current + 1);
    refetchBookings();
    refetchWorkers();
  };

  const handleAutoAssign = async () => {
    const from = format(monthStart, "yyyy-MM-dd");
    const to = format(endOfMonth(selectedMonth), "yyyy-MM-dd");
    if (
      !window.confirm(
        `Auto-assign eligible unassigned bookings from ${from} through ${to}?`,
      )
    ) {
      return;
    }

    setActionError("");
    setActionSuccess("");
    try {
      const { data: result } = await autoAssignBookings({ from, to }).unwrap();
      setActionSuccess(
        `Automatic assignment checked ${result.scanned} booking(s): ${result.assigned} assigned, ${result.unassigned} still unassigned because no worker had a matching shift and free time.`,
      );
      setMonthlySummaryRefreshKey((current) => current + 1);
      await refetchBookings();
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const exportCSV = async () => {
    let exportBookings: TAssignmentBooking[] = [];
    try {
      const filters = {
        from: format(monthStart, "yyyy-MM-dd"),
        toExclusive: format(nextMonthStart, "yyyy-MM-dd"),
        searchTerm: searchTerm.trim() || undefined,
        status: statusFilter === "all" ? undefined : statusFilter,
        assigned: assignmentFilter === "all" ? undefined : assignmentFilter,
        limit: 100,
      };
      const firstPage = await fetchBookings({
        ...filters,
        page: 1,
      }).unwrap();
      exportBookings = getList(firstPage);

      for (let exportPage = 2; exportPage <= Number(firstPage.meta?.totalPage ?? 1); exportPage += 1) {
        const pageResponse = await fetchBookings({
          ...filters,
          page: exportPage,
        }).unwrap();
        exportBookings.push(...getList(pageResponse));
      }
    } catch (error) {
      setActionError(getErrorMessage(error));
      return;
    }

    const headers = [
      "Booking ID",
      "Society",
      "Flat",
      "Car",
      "Service",
      "Booking Date",
      "Booking Time",
      "Requested Availability",
      "Amount",
      "Payment Status",
      "Booking Status",
      "Assigned Worker",
    ];

    const rows = exportBookings.map((booking) => [
      booking._id,
      getSocietyName(booking),
      getFlatName(booking),
      getCarName(booking),
      booking.serviceNameSnapshot,
      formatDate(booking.bookingDate),
      booking.bookingTime,
      getRequestedAvailability(booking),
      booking.amountPayable ?? 0,
      booking.paymentStatus,
      booking.status,
      getWorkerName(booking.workerId),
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
    link.download = "booking-assignments.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const pendingDateKeys = [
    ...new Set(
      assignmentTaskBookings
        .filter((booking) => !getId(booking.workerId))
        .map((booking) => String(booking.bookingDate ?? "").slice(0, 10)),
    ),
  ].filter(Boolean).sort();
  const assignmentStatus =
    isLoadingMonthlySummary
      ? "Loading"
      : monthlySummaryError
        ? "Unavailable"
        : totalTaskCount === 0 || assignedCount === 0
            ? "Not Started"
            : unassignedCount === 0
              ? "Completed"
              : "Pending";
  const assignmentCardClass =
    assignmentStatus === "Completed"
      ? "border-green-200 bg-green-50"
      : assignmentStatus === "Pending"
        ? "border-amber-200 bg-amber-50"
        : "border-slate-200 bg-slate-50";

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Worker Assignments
          </h1>
          <p className="text-sm text-muted-foreground">
            Bookings are assigned to an available active worker in the same
            society. Complimentary membership services require an experienced
            worker; assignments also respect shifts, leave, service duration,
            existing work, and inter-society travel time.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canAutoAssign ? <SupportWriteAction>
            <Button
              variant="outline"
              onClick={() => void handleAutoAssign()}
              disabled={isAutoAssigning || isFetching}
            >
              <Users className="mr-2 h-4 w-4" />
              {isAutoAssigning ? "Assigning…" : "Auto-assign month"}
            </Button>
          </SupportWriteAction> : null}
          {canImportExport ? <Button variant="outline" onClick={exportCSV}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button> : null}

          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={isFetching}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${
                isFetching ? "animate-spin" : ""
              }`}
            />
            Refresh
          </Button>
        </div>
      </div>

      {actionError ? (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700">
          {actionError}
        </p>
      ) : null}
      {actionSuccess ? (
        <p role="status" className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-700">
          {actionSuccess}
        </p>
      ) : null}

      <div className="counter-card-grid">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Total Tasks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold">
                {isLoadingMonthlySummary ? "…" : totalTaskCount}
              </p>
              <CalendarDays className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Assigned Tasks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold text-green-600">
                {isLoadingMonthlySummary ? "…" : assignedCount}
              </p>
              <UserRoundCheck className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card className={assignmentCardClass}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Pending Tasks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className={
                assignmentStatus === "Completed"
                  ? "text-2xl font-bold text-green-700"
                  : assignmentStatus === "Pending"
                    ? "text-2xl font-bold text-amber-700"
                    : "text-2xl font-bold text-slate-700"
              }>
                {isLoadingMonthlySummary ? "…" : unassignedCount}
              </p>
              <UserRoundX className="h-5 w-5 text-muted-foreground" />
            </div>
            <p className="mt-2 text-xs font-medium">
              Status: {isLoadingMonthlySummary ? "Loading…" : assignmentStatus}
            </p>
            {monthlySummaryError ? (
              <p role="alert" className="mt-2 text-xs text-red-700">
                Could not load pending task dates: {monthlySummaryError}
              </p>
            ) : isLoadingMonthlySummary ? (
              <p className="mt-2 text-xs text-slate-500">
                Loading pending task dates…
              </p>
            ) : pendingDateKeys.length ? (
              <div className="mt-2">
                <p className="text-xs text-slate-500">Pending dates</p>
                <p className="mt-1 text-xs font-medium text-amber-800">
                  {pendingDateKeys.map((date) => formatDate(date)).join(", ")}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                No pending assignment dates
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={<CardTitle>Monthly Schedule</CardTitle>}
            hasActiveFilters={
              Boolean(searchTerm.trim()) ||
              assignmentFilter !== "all" ||
              statusFilter !== "all"
            }
          >
            <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous month"
              onClick={() => changeMonth(-1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h2 className="text-base font-semibold" aria-live="polite">
              {format(monthStart, "MMM d")} –{" "}
              {format(endOfMonth(selectedMonth), "MMM d, yyyy")}
            </h2>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next month"
              onClick={() => changeMonth(1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search car, service, worker..."
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  setPage(1);
                }}
              />
            </div>

            <Select
              value={assignmentFilter}
              onValueChange={(value: "all" | "assigned" | "unassigned") => {
                setAssignmentFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Assignment Filter" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Assignments</SelectItem>
                <SelectItem value="assigned">Assigned</SelectItem>
                <SelectItem value="unassigned">Unassigned</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Booking Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Booking Statuses</SelectItem>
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

          {actionError && (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              {actionError}
            </p>
          )}

          {actionSuccess && (
            <p
              role="status"
              className="rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700"
            >
              {actionSuccess}
            </p>
          )}

          {workersError && (
            <p className="text-sm text-red-600">
              Failed to load workers. Check the worker API endpoint.
            </p>
          )}

          {isLoading || (isFetching && !bookingResponse) ? (
            <div className="py-10 text-center text-muted-foreground">
              Loading bookings...
            </div>
          ) : isError ? (
            <div className="space-y-3 py-10 text-center">
              <p className="text-sm text-red-600">
                Failed to load bookings. Please try again.
              </p>
              <Button variant="outline" onClick={() => refetchBookings()}>
                Retry
              </Button>
            </div>
          ) : (
            <>
            {assignmentRangeCards.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {assignmentRangeCards.map((range) => {
                  const societyId = getId(range.booking.societyId);
                  const societyWorkers = activeWorkers.filter((worker) =>
                    worker.societyIds?.some((society) =>
                      getId(society) === societyId,
                    ),
                  );
                  const assignedWorker = getWorkerName(range.booking.workerId);
                  const membership =
                    typeof range.booking.membershipId === "object"
                      ? range.booking.membershipId
                      : undefined;
                  const hasMembershipDates =
                    Boolean(membership?.startDate && membership?.endDate);
                  const assignableRangeBookings = range.bookings.filter(
                    (booking) =>
                      !["InProgress", "Completed", "Cancelled"].includes(
                        booking.status,
                      ),
                  );
                  const pendingAssignmentCount = assignableRangeBookings.filter(
                    (booking) => !getId(booking.workerId),
                  ).length;
                  const assignedRangeCount =
                    assignableRangeBookings.length - pendingAssignmentCount;
                  const rangeKey = `range-${range.key}-${range.startDate}`;
                  const selectedWorkerId =
                    selectedWorkers[rangeKey] ||
                    getId(range.booking.workerId);

                  return (
                    <Card key={rangeKey} className="border-slate-200 shadow-sm">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">
                              {range.booking.serviceNameSnapshot || "Wash task"}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {getSocietyName(range.booking)} · {getFlatName(range.booking)}
                            </p>
                          </div>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(range.booking.status)}`}>
                            {range.booking.status}
                          </span>
                        </div>
                        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                          <p className="text-xs text-slate-500">Task date range</p>
                          <p className="mt-1 text-sm font-semibold text-slate-900">
                            {formatDate(range.startDate)} — {formatDate(range.endDate)}
                          </p>
                          <p className="mt-2 text-sm text-slate-700">
                            {range.booking.bookingTime || "—"} · {range.bookings.length} task{range.bookings.length === 1 ? "" : "s"}
                          </p>
                          <p className="mt-2 text-xs font-medium text-slate-700">
                            {pendingAssignmentCount} pending to assign · {assignedRangeCount} assigned · {range.bookings.length} total in this range
                          </p>
                          <div className="mt-3 rounded-md border border-slate-200 bg-white">
                            <p className="border-b border-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
                              Assignment by date
                            </p>
                            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto px-3">
                              {range.bookings.map((dayTask) => {
                                const dayWorkerId = getId(dayTask.workerId);
                                const needsAssignment =
                                  !dayWorkerId &&
                                  ["Pending", "Confirmed"].includes(dayTask.status);
                                const availability =
                                  availabilityByBooking[dayTask._id];
                                const terminalStatus = [
                                  "Completed",
                                  "Cancelled",
                                ].includes(dayTask.status);
                                const badgeLabel = terminalStatus
                                  ? dayTask.status
                                  : dayWorkerId
                                    ? "Assigned"
                                    : needsAssignment
                                      ? availabilityLabel(availability)
                                      : dayTask.status;
                                const badgeClass = terminalStatus
                                  ? statusClass(dayTask.status)
                                  : dayWorkerId
                                    ? "bg-green-100 text-green-700"
                                    : needsAssignment
                                      ? availabilityClass(availability)
                                      : statusClass(dayTask.status);

                                return (
                                  <div
                                    key={dayTask._id}
                                    className="flex items-center justify-between gap-3 py-2"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-slate-800">
                                        {formatDate(dayTask.bookingDate)} ·{" "}
                                        {dayTask.bookingTime || "Time pending"}
                                      </p>
                                      <p className="mt-0.5 truncate text-xs text-slate-600">
                                        {dayWorkerId
                                          ? `Worker: ${getWorkerName(dayTask.workerId)}`
                                          : needsAssignment
                                            ? "Worker: Pending assignment"
                                            : `Worker: — · ${dayTask.status}`}
                                      </p>
                                    </div>
                                    <span
                                      className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${badgeClass}`}
                                    >
                                      {badgeLabel}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                          {hasMembershipDates ? (
                            <>
                              <p className="mt-2 text-xs text-slate-500">
                                Full membership: {formatDate(membership?.startDate)} — {formatDate(membership?.endDate)}
                              </p>
                              <p className="mt-1 text-xs text-slate-600">
                                Assigning applies to all upcoming tasks in this membership, including dates outside this month.
                              </p>
                            </>
                          ) : null}
                          {range.booking.schedulingPreference &&
                          range.booking.schedulingPreference !== "Any" ? (
                            <p className="mt-1 text-xs text-slate-600">
                              Customer availability: {getRequestedAvailability(range.booking)}
                            </p>
                          ) : null}
                        </div>
                        <div className="mt-4 space-y-2">
                          <p className="text-xs text-slate-500">
                            Worker on {formatDate(range.booking.bookingDate)}:{" "}
                            <span className="font-medium text-slate-800">{assignedWorker}</span>
                          </p>
                          {societyWorkers.length ? (
                            <div className="flex gap-2">
                              <Select
                                value={selectedWorkerId}
                                onValueChange={(workerId) =>
                                  setSelectedWorkers((previous) => ({
                                    ...previous,
                                    [rangeKey]: workerId,
                                  }))
                                }
                              >
                                <SelectTrigger className="min-w-0 flex-1">
                                  <SelectValue placeholder="Choose worker" />
                                </SelectTrigger>
                                <SelectContent>
                                  {societyWorkers.map((worker) => (
                                    <SelectItem key={worker._id} value={worker._id}>
                                      {worker.name || worker.email || worker._id}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <SupportWriteAction>
                                <IconActionButton
                                  label={
                                    hasMembershipDates
                                      ? "Assign worker to full membership schedule"
                                      : `Assign worker to ${range.bookings.length} tasks`
                                  }
                                  disabled={!selectedWorkerId || isAssigning || isAssigningMembership || isAssigningRange}
                                  onClick={() =>
                                    void handleAssignRange(range.bookings, selectedWorkerId)
                                  }
                                >
                                  {isAssigning || isAssigningMembership || isAssigningRange ? (
                                    <RefreshCw className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <UserRoundCheck className="h-4 w-4" />
                                  )}
                                </IconActionButton>
                              </SupportWriteAction>
                            </div>
                          ) : (
                            <p className="text-xs text-amber-700">No active worker is assigned to this society.</p>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            ) : null}
            </>
          )}

          {coverageTasks.length ? (
            <section aria-labelledby="pending-tasks-heading" className="space-y-3">
              <div>
                <h2 id="pending-tasks-heading" className="text-lg font-semibold">
                  Worker coverage required
                </h2>
                <p className="text-sm text-muted-foreground">
                  These active bookings need staffing. Assign a worker, or
                  ask the customer to approve a different time; the current
                  booking remains unchanged unless they accept.
                </p>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {coverageTasks.map((task) => {
                  const pendingWorkerId =
                    selectedWorkers[`pending-${task.booking._id}`] || "";

                  return (
                    <Card
                      key={task.booking._id}
                      className="border-amber-200 bg-amber-50/40"
                    >
                      <CardContent className="space-y-3 p-4">
                        <div>
                          <p className="text-sm font-semibold">
                            {task.booking.serviceNameSnapshot || "Wash task"} ·{" "}
                            {formatDate(task.booking.bookingDate)}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {getSocietyName(task.booking)} ·{" "}
                            {getFlatName(task.booking)} ·{" "}
                            {task.booking.bookingTime || "—"}
                          </p>
                          {task.booking.schedulingPreference &&
                          task.booking.schedulingPreference !== "Any" ? (
                            <p className="mt-1 text-xs text-slate-600">
                              Customer availability: {getRequestedAvailability(task.booking)}
                            </p>
                          ) : null}
                          <p className="mt-2 text-sm text-red-700">
                            {task.reason}
                          </p>
                        </div>
                        <AvailableTaskWorkerAssignment
                          bookingId={task.booking._id}
                          selectedWorkerId={pendingWorkerId}
                          onAvailabilityChange={updateAvailabilityStatus}
                          isBusy={
                            isAssigning ||
                            isAssigningMembership ||
                            isAssigningRange
                          }
                          onWorkerChange={(workerId) =>
                            setSelectedWorkers((previous) => ({
                              ...previous,
                              [`pending-${task.booking._id}`]: workerId,
                            }))
                          }
                          onAssign={() =>
                            void handleAssignPendingTask(
                              task,
                              pendingWorkerId,
                            )
                          }
                        />
                        {task.booking.scheduleOffer?.status === "Pending" &&
                        new Date(
                          task.booking.scheduleOffer.expiresAt,
                        ).getTime() > Date.now() ? (
                          <p className="rounded-md border border-blue-200 bg-blue-50 p-2 text-xs text-blue-800">
                            Alternative time offered for{" "}
                            {formatDate(
                              task.booking.scheduleOffer.proposedBookingDate,
                            )}{" "}
                            at {task.booking.scheduleOffer.proposedBookingTime};
                            awaiting customer approval.
                          </p>
                        ) : (
                          <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
                            {task.booking.scheduleOffer?.status ===
                              "Pending" && (
                              <p className="text-xs text-amber-700">
                                The previous alternative-time offer expired. You
                                can send a new one.
                              </p>
                            )}
                            <p className="text-xs font-medium text-slate-700">
                              If staffing is unavailable, request approval to
                              change the time.
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                              <Input
                                aria-label="Alternative booking date"
                                type="date"
                                value={
                                  scheduleOfferInputs[task.booking._id]
                                    ?.bookingDate ?? ""
                                }
                                onChange={(event) =>
                                  updateScheduleOfferInput(
                                    task.booking._id,
                                    "bookingDate",
                                    event.target.value,
                                  )
                                }
                              />
                              <Input
                                aria-label="Alternative booking time"
                                type="time"
                                value={
                                  scheduleOfferInputs[task.booking._id]
                                    ?.bookingTime ?? ""
                                }
                                onChange={(event) =>
                                  updateScheduleOfferInput(
                                    task.booking._id,
                                    "bookingTime",
                                    event.target.value,
                                  )
                                }
                              />
                            </div>
                            <Input
                              aria-label="Reason for alternative time"
                              placeholder="Reason to share with customer"
                              maxLength={500}
                              value={
                                scheduleOfferInputs[task.booking._id]?.reason ??
                                ""
                              }
                              onChange={(event) =>
                                updateScheduleOfferInput(
                                  task.booking._id,
                                  "reason",
                                  event.target.value,
                                )
                              }
                            />
                            <SupportWriteAction>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={
                                  isOfferingSchedule ||
                                  !getId(task.booking.customerId)
                                }
                                onClick={() =>
                                  void handleOfferAlternativeTime(task.booking)
                                }
                              >
                                {isOfferingSchedule
                                  ? "Sending offer…"
                                  : "Ask customer to approve"}
                              </Button>
                            </SupportWriteAction>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          ) : null}

          <ListPagination
            page={page}
            totalPages={Math.max(1, Number(bookingResponse?.meta?.totalPage ?? 1))}
            totalItems={Number(bookingResponse?.meta?.total ?? selectedDayBookings.length)}
            pageSize={pageSize}
            isLoading={isFetching}
            itemLabel="bookings"
            onPageChange={setPage}
          />

          {isFetching && !isLoading && (
            <p className="text-xs text-muted-foreground">
              Refreshing bookings...
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default BookingAssignment;
