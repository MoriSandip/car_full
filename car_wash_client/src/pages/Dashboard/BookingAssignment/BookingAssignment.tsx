import React, { useMemo, useState } from "react";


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
  useAutoAssignUnassignedBookingsMutation,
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

type TPendingAssignment = {
  booking: TAssignmentBooking;
  reason: string;
  workerId: string;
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

  const [autoAssignBookings, { isLoading: isAutoAssigning }] =
    useAutoAssignUnassignedBookingsMutation();
  const { data: companyFeaturesResponse } = useGetMyCompanyFeaturesQuery();
  const features = companyFeaturesResponse?.data.features;
  const canAutoAssign = features?.automaticTaskAssignment !== false;
  const canImportExport = features?.dataImportExport !== false;

  const bookings = useMemo(
    () => getList(bookingResponse),
    [bookingResponse]
  );
  const summary = bookingResponse?.meta?.summary;

  const activeWorkers = useMemo(
    () =>
      workers.filter((worker) => {
        const status = String(worker.status || "").toLowerCase();

        return !status || status === "active";
      }),
    [workers]
  );

  const assignedCount = Number(summary?.assigned ?? 0);
  const unassignedCount = Math.max(
    0,
    Number(summary?.total ?? 0) - assignedCount,
  );

  const selectedDayBookings = useMemo(
    () => bookings,
    [bookings]
  );
  const assignmentRangeCards = useMemo(() => {
    const sorted = [...selectedDayBookings].sort((left, right) => {
      const leftKey = [
        getId(left.societyId),
        getId(left.flatId),
        getId(left.carId),
        left.serviceNameSnapshot || "",
        left.bookingTime || "",
      ].join("|");
      const rightKey = [
        getId(right.societyId),
        getId(right.flatId),
        getId(right.carId),
        right.serviceNameSnapshot || "",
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
      const key = [
        getId(booking.societyId),
        getId(booking.flatId),
        getId(booking.carId),
        booking.serviceNameSnapshot || "",
        booking.bookingTime || "",
      ].join("|");
      const card = cards.find((item) => {
        if (item.key !== key) return false;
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
        card.endDate = booking.bookingDate.slice(0, 10);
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
    let assignedCount = 0;
    const failures: TPendingAssignment[] = [];
    for (const booking of eligible) {
      try {
        await assignWorker({ bookingId: booking._id, workerId }).unwrap();
        assignedCount += 1;
      } catch (error) {
        failures.push({
          booking,
          reason: getErrorMessage(error),
          workerId,
        });
      }
    }
    const assignedIds = new Set(
      eligible
        .filter((booking) => !failures.some((failure) => failure.booking._id === booking._id))
        .map((booking) => booking._id),
    );
    setPendingTasks((previous) => {
      const tasksById = new Map(
        previous
          .filter((task) => !assignedIds.has(task.booking._id))
          .map((task) => [task.booking._id, task]),
      );
      failures.forEach((failure) =>
        tasksById.set(failure.booking._id, failure),
      );
      return [...tasksById.values()];
    });
    setActionSuccess(
      assignedCount
        ? `Worker assigned to ${assignedCount} task${assignedCount === 1 ? "" : "s"}.`
        : "",
    );
    setActionError(
      failures.length
        ? `${failures.length} task${failures.length === 1 ? "" : "s"} could not be assigned. Review Pending Tasks below.`
        : "",
    );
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

  const handleRefresh = () => {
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
            worker, and each worker can cover only one society per day.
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
              Total Bookings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold">
                {Number(summary?.total ?? 0)}
              </p>
              <CalendarDays className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Assigned Bookings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold text-green-600">
                {assignedCount}
              </p>
              <UserRoundCheck className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Unassigned Bookings
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold text-amber-600">
                {unassignedCount}
              </p>
              <UserRoundX className="h-5 w-5 text-muted-foreground" />
            </div>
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
                        </div>
                        <div className="mt-4 space-y-2">
                          <p className="text-xs text-slate-500">
                            Current worker: <span className="font-medium text-slate-800">{assignedWorker}</span>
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
                                  label={`Assign worker to ${range.bookings.length} tasks`}
                                  disabled={!selectedWorkerId || isAssigning}
                                  onClick={() =>
                                    void handleAssignRange(range.bookings, selectedWorkerId)
                                  }
                                >
                                  {isAssigning ? (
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

          {pendingTasks.length ? (
            <section aria-labelledby="pending-tasks-heading" className="space-y-3">
              <div>
                <h2 id="pending-tasks-heading" className="text-lg font-semibold">
                  Pending Tasks
                </h2>
                <p className="text-sm text-muted-foreground">
                  These tasks still need a worker. Assign them individually without affecting successful assignments.
                </p>
              </div>
              <div className="grid gap-3 lg:grid-cols-2">
                {pendingTasks.map((task) => {
                  const societyId = getId(task.booking.societyId);
                  const societyWorkers = activeWorkers.filter((worker) =>
                    worker.societyIds?.some(
                      (society) => getId(society) === societyId,
                    ),
                  );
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
                          <p className="mt-2 text-sm text-red-700">
                            {task.reason}
                          </p>
                        </div>
                        {societyWorkers.length ? (
                          <div className="flex gap-2">
                            <Select
                              value={pendingWorkerId}
                              onValueChange={(workerId) =>
                                setSelectedWorkers((previous) => ({
                                  ...previous,
                                  [`pending-${task.booking._id}`]: workerId,
                                }))
                              }
                            >
                              <SelectTrigger className="min-w-0 flex-1">
                                <SelectValue placeholder="Choose another worker" />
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
                                label="Assign pending task"
                                disabled={!pendingWorkerId || isAssigning}
                                onClick={() =>
                                  void handleAssignPendingTask(
                                    task,
                                    pendingWorkerId,
                                  )
                                }
                              >
                                {isAssigning ? (
                                  <RefreshCw className="h-4 w-4 animate-spin" />
                                ) : (
                                  <UserRoundCheck className="h-4 w-4" />
                                )}
                              </IconActionButton>
                            </SupportWriteAction>
                          </div>
                        ) : (
                          <p className="text-xs text-amber-700">
                            No active worker is assigned to this society.
                          </p>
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
