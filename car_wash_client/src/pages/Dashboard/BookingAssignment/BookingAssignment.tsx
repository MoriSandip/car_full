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
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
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

const getDateKey = (value: string | Date) => {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : format(date, "yyyy-MM-dd");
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

const BookingAssignment: React.FC = () => {
  const [selectedMonth, setSelectedMonth] = useState(() =>
    startOfMonth(new Date())
  );
  const [selectedDay, setSelectedDay] = useState(() => new Date());
  const [searchTerm, setSearchTerm] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<
    "all" | "assigned" | "unassigned"
  >("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const {
    page,
    setPage,
    sortBy,
    sortOrder,
    sortByColumn,
    pageSize,
  } = useServerTable("bookingDate");
  const [fetchBookings] = useLazyGetBookingsForAssignmentQuery();
  const [selectedWorkers, setSelectedWorkers] = useState<
    Record<string, string>
  >({});
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const monthStart = startOfMonth(selectedMonth);
  const nextMonthStart = addMonths(monthStart, 1);
  const monthDays = useMemo(
    () =>
      Array.from(
        { length: endOfMonth(selectedMonth).getDate() },
        (_, index) =>
          new Date(
            selectedMonth.getFullYear(),
            selectedMonth.getMonth(),
            index + 1
          )
      ),
    [selectedMonth]
  );

  const {
    currentData: bookingResponse,
    isLoading,
    isFetching,
    isError,
    refetch: refetchBookings,
  } = useGetBookingsForAssignmentQuery({
    page,
    limit: pageSize,
    from: format(monthStart, "yyyy-MM-dd"),
    toExclusive: format(nextMonthStart, "yyyy-MM-dd"),
    selectedDate: format(selectedDay, "yyyy-MM-dd"),
    searchTerm: searchTerm.trim() || undefined,
    status: statusFilter === "all" ? undefined : statusFilter,
    assigned: assignmentFilter === "all" ? undefined : assignmentFilter,
    sortBy,
    sortOrder,
  });

  const {
    data: workers = [],
    isLoading: workersLoading,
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
  const dailyCounts = bookingResponse?.meta?.dailyCounts ?? {};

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

  const changeMonth = (amount: number) => {
    const nextMonth = addMonths(selectedMonth, amount);
    setSelectedMonth(nextMonth);
    setSelectedDay(startOfMonth(nextMonth));
    setPage(1);
  };

  const handleAssign = async (booking: TAssignmentBooking) => {
    const workerId = selectedWorkers[booking._id];

    if (!workerId) {
      setActionError("Choose an active worker assigned to this booking's society.");
      setActionSuccess("");
      return;
    }

    setActionError("");
    setActionSuccess("");

    try {
      await assignWorker({
        bookingId: booking._id,
        workerId,
      }).unwrap();

      setSelectedWorkers((previous) => {
        const next = { ...previous };
        delete next[booking._id];
        return next;
      });

      setActionSuccess("Worker assigned successfully.");
    } catch (error) {
      setActionError(getErrorMessage(error));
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
        sortBy,
        sortOrder,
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
              statusFilter !== "all" ||
              getDateKey(selectedDay) !== getDateKey(new Date())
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

          <div
            className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2"
            role="group"
            aria-label={`${format(selectedMonth, "MMMM yyyy")} booking dates`}
          >
            {monthDays.map((day) => {
              const dayCount = bookings.filter(
                (booking) => getDateKey(booking.bookingDate) === getDateKey(day)
              ).length;
              const allDayCount = Number(
                dailyCounts[format(day, "yyyy-MM-dd")] ?? dayCount,
              );
              const selected = getDateKey(day) === getDateKey(selectedDay);

              return (
                <button
                  key={getDateKey(day)}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${format(day, "MMMM d")}, ${allDayCount} bookings`}
                  onClick={() => {
                    setSelectedDay(day);
                    setPage(1);
                  }}
                  className={`flex min-h-16 w-16 shrink-0 flex-col items-center justify-center rounded-md border p-1 text-center transition-colors ${
                    selected
                      ? "border-primary bg-primary text-primary-foreground"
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
                    {allDayCount > 0
                      ? `${allDayCount} ${allDayCount === 1 ? "job" : "jobs"}`
                      : "—"}
                  </span>
                </button>
              );
            })}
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
            <div className="overflow-x-auto rounded-md border">
              <Table className="min-w-[1550px] w-full">
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Booking ID" sortKey="_id" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Society" sortKey="societyId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Flat" sortKey="flatId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Car" sortKey="carId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Service" sortKey="serviceNameSnapshot" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Plan" sortKey="bookingKind" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Date" sortKey="bookingDate" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Time" sortKey="bookingTime" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Amount" sortKey="amountPayable" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Status" sortKey="status" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Worker" sortKey="workerId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <TableHead className="min-w-[220px]">
                      Worker / Reassignment
                    </TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {selectedDayBookings.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={13}
                        className="h-24 text-center text-muted-foreground"
                      >
                        No bookings found for {format(selectedDay, "dd MMM yyyy")}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    selectedDayBookings.map((booking) => {
                      const assigned = Boolean(getId(booking.workerId));
                      const complimentary =
                        booking.bookingKind === "Complimentary";
                      const needsCoverage =
                        booking.paymentType === "Membership" &&
                        !complimentary &&
                        !assigned &&
                        !["Completed", "Cancelled"].includes(booking.status);
                      const bookingSocietyId = getId(booking.societyId);
                      const societyWorkers = activeWorkers.filter((worker) =>
                        (!complimentary || worker.isExperienced) &&
                        worker.societyIds?.some((societyId) =>
                          getId(societyId) === bookingSocietyId,
                        ),
                      );
                      const selectedWorkerId =
                        selectedWorkers[booking._id] || getId(booking.workerId);
                      const finalStatus = [
                        "InProgress",
                        "Completed",
                        "Cancelled",
                      ].includes(booking.status);

                      return (
                        <TableRow
                          key={booking._id}
                          className={
                            complimentary
                              ? "bg-fuchsia-50 hover:bg-fuchsia-100"
                              : needsCoverage
                                ? "bg-amber-50 hover:bg-amber-100"
                              : undefined
                          }
                        >
                          <TableCell className="font-medium">
                            #{booking._id.slice(-8).toUpperCase()}
                          </TableCell>

                          <TableCell>{getSocietyName(booking)}</TableCell>

                          <TableCell>{getFlatName(booking)}</TableCell>

                          <TableCell>{getCarName(booking)}</TableCell>

                          <TableCell>
                            {booking.serviceNameSnapshot || "—"}
                          </TableCell>

                          <TableCell>
                            {complimentary ? "Complimentary" : "Standard"}
                            {complimentary && (
                              <span className="mt-1 inline-flex rounded-full bg-fuchsia-200 px-2 py-0.5 text-xs font-semibold text-fuchsia-900">
                                FREE PLAN · EXPERIENCED WORKER
                              </span>
                            )}
                            {(booking.serviceRecoveryHistory?.length ?? 0) > 0 && (
                              <span className="mt-1 inline-flex rounded-full bg-cyan-100 px-2 py-0.5 text-xs font-semibold text-cyan-900">
                                MAKE-UP WASH
                              </span>
                            )}
                            {needsCoverage && (
                              <span className="mt-1 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
                                NEEDS COVERAGE
                              </span>
                            )}
                          </TableCell>

                          <TableCell>{formatDate(booking.bookingDate)}</TableCell>

                          <TableCell>{booking.bookingTime || "—"}</TableCell>

                          <TableCell className="font-semibold">
                            ₹{Number(booking.amountPayable || 0).toLocaleString("en-IN")}
                          </TableCell>

                          <TableCell>
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(
                                booking.status
                              )}`}
                            >
                              {booking.status}
                            </span>
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Users className="h-4 w-4 text-muted-foreground" />
                              {getWorkerName(booking.workerId)}
                            </div>
                          </TableCell>

                          <TableCell>
                            {societyWorkers.length ? (
                              <Select
                                value={selectedWorkerId}
                                onValueChange={(value) =>
                                  setSelectedWorkers((previous) => ({
                                    ...previous,
                                    [booking._id]: value,
                                  }))
                                }
                                disabled={finalStatus || workersLoading}
                              >
                                <SelectTrigger>
                                  <SelectValue
                                    placeholder={
                                      workersLoading
                                        ? "Loading workers..."
                                        : "Choose worker"
                                    }
                                  />
                                </SelectTrigger>
                                <SelectContent>
                                  {societyWorkers.map((worker) => (
                                    <SelectItem
                                      key={worker._id}
                                      value={worker._id}
                                    >
                                      {worker.name || worker.email || worker._id}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className="text-sm text-muted-foreground">
                                No active worker assigned to this society
                              </span>
                            )}
                          </TableCell>

                          <TableCell>
                            <SupportWriteAction>
                              <div className="flex justify-end gap-2">
                              {societyWorkers.length ? (
                                <IconActionButton
                                label={`${assigned ? "Reassign" : "Assign"} worker`}
                                disabled={
                                  !selectedWorkerId ||
                                  selectedWorkerId === getId(booking.workerId) ||
                                  isAssigning ||
                                  finalStatus
                                }
                                onClick={() => handleAssign(booking)}
                              >
                                {isAssigning ? (
                                  <RefreshCw className="h-4 w-4 animate-spin" />
                                ) : (
                                  <UserRoundCheck className="h-4 w-4" />
                                )}
                                </IconActionButton>
                              ) : null}
                              </div>
                            </SupportWriteAction>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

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
