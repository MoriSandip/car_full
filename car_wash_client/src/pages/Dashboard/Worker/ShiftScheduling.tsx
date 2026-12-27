import { useEffect, useMemo, useState } from "react";
import {
  Building2,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers3,
  MapPin,
  Pencil,
  RefreshCw,
  Users,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import RequestSoftDeleteAction from "@/components/layout/RequestSoftDeleteAction";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCreateWorkerShiftsInRangeMutation,
  useGetWorkerShiftsQuery,
  useGetWorkersQuery,
  useUpdateWorkerShiftMutation,
  type WorkerShift,
  type WorkerShiftList,
  type WorkerShiftPayload,
} from "@/redux/features/worker/workerApi";
import { useGetMyAdminAccessQuery } from "@/redux/features/settings/settingsApi";
import useServerTable from "@/components/useServerTable";

const todayInIndia = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );

const formatShiftDate = (date: string) => {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(parsed);
};

const formatMonth = (month: string) => {
  const parsed = new Date(`${month}-01T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return month;
  return new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(parsed);
};

const shiftInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "W";

const getInclusiveDateRange = (startDate: string, endDate: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || endDate < startDate) {
    return [];
  }
  const current = new Date(`${startDate}T00:00:00.000Z`);
  const end = new Date(`${endDate}T00:00:00.000Z`);
  if (
    Number.isNaN(current.getTime()) ||
    Number.isNaN(end.getTime()) ||
    current.toISOString().slice(0, 10) !== startDate ||
    end.toISOString().slice(0, 10) !== endDate
  ) {
    return [];
  }

  const dates: string[] = [];
  while (current <= end) {
    dates.push(current.toISOString().slice(0, 10));
    current.setUTCDate(current.getUTCDate() + 1);
  }
  return dates;
};

const idOf = (value: unknown) => {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "_id" in value) {
    const id = (value as { _id?: unknown })._id;
    return typeof id === "string" ? id : "";
  }
  return "";
};

const errorMessage = (error: unknown) => {
  if (error && typeof error === "object" && "data" in error) {
    const data = (error as { data?: { message?: string } }).data;
    if (data?.message) return data.message;
  }
  return error instanceof Error ? error.message : "The request could not be completed.";
};

const ShiftScheduling = () => {
  const table = useServerTable("shiftDate");
  const [searchParams, setSearchParams] = useSearchParams();
  const activeView =
    searchParams.get("view") === "shifts" ? "shifts" : "schedule";
  const [selectedDate, setSelectedDate] = useState(todayInIndia);
  const [selectedMonth, setSelectedMonth] = useState(() =>
    todayInIndia().slice(0, 7),
  );
  const [fromDate, setFromDate] = useState(todayInIndia);
  const [toDate, setToDate] = useState(todayInIndia);
  const [editing, setEditing] = useState<WorkerShift | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [shiftWorkerFilter, setShiftWorkerFilter] = useState("");
  const [shiftSocietyFilter, setShiftSocietyFilter] = useState("");
  const [form, setForm] = useState<WorkerShiftPayload>({
    workerId: "",
    societyId: "",
    shiftDate: todayInIndia(),
    startTime: "09:00",
    endTime: "17:00",
  });
  const workersQuery = useGetWorkersQuery({ page: 1, limit: 1000, status: "ACTIVE" });
  const accessQuery = useGetMyAdminAccessQuery();
  const shiftsQuery = useGetWorkerShiftsQuery(
    {
      month: selectedMonth,
      page: table.page,
      limit: table.pageSize,
      sortBy: table.sortBy,
      sortOrder: table.sortOrder,
    },
    { skip: !selectedMonth },
  );
  const shiftList = shiftsQuery.data;
  const shiftRows = Array.isArray(shiftList)
    ? shiftList
    : (shiftList as WorkerShiftList | undefined)?.data ?? [];
  const shiftMeta = Array.isArray(shiftList)
    ? undefined
    : (shiftList as WorkerShiftList | undefined)?.meta;
  const [createShiftsInRange, createRangeState] =
    useCreateWorkerShiftsInRangeMutation();
  const [updateShift, updateState] = useUpdateWorkerShiftMutation();
  const workers = workersQuery.data?.data ?? [];
  const societies = accessQuery.data?.data?.societies ?? [];
  const selectedWorker = workers.find((worker) => worker._id === form.workerId);
  const workerSocietyIds = useMemo(() => {
    const values: unknown[] = selectedWorker?.societyIds ?? [];
    return values.map(idOf).filter(Boolean);
  }, [selectedWorker]);
  const availableSocieties = societies.filter(
    (society) => workerSocietyIds.includes(society._id),
  );
  const filteredShiftRows = shiftRows.filter((shift) => {
    const workerId = idOf(shift.workerId);
    const societyId = idOf(shift.societyId);
    return (
      (!shiftWorkerFilter || workerId === shiftWorkerFilter) &&
      (!shiftSocietyFilter || societyId === shiftSocietyFilter)
    );
  });
  const rangeCards = useMemo(() => {
    const sorted = [...filteredShiftRows].sort((left, right) => {
      const worker =
        idOf(left.workerId).localeCompare(idOf(right.workerId));
      if (worker) return worker;
      const society =
        idOf(left.societyId).localeCompare(idOf(right.societyId));
      if (society) return society;
      const date = left.shiftDate.localeCompare(right.shiftDate);
      if (date) return date;
      return left.startTime.localeCompare(right.startTime);
    });

    type RangeCard = {
      workerId: string;
      societyId: string;
      workerName: string;
      societyName: string;
      startTime: string;
      endTime: string;
      startDate: string;
      endDate: string;
      shifts: WorkerShift[];
    };

    const cards: RangeCard[] = [];
    const addDateDay = (date: string) => {
      const value = new Date(`${date}T00:00:00Z`);
      value.setUTCDate(value.getUTCDate() + 1);
      return value.toISOString().slice(0, 10);
    };

    sorted.forEach((shift) => {
      const workerId = idOf(shift.workerId);
      const societyId = idOf(shift.societyId);
      const workerName =
        shift.workerId && typeof shift.workerId === "object"
          ? shift.workerId.name
          : "Worker";
      const societyName =
        shift.societyId && typeof shift.societyId === "object"
          ? shift.societyId.name
          : "Society";
      let card = cards.find(
        (item) =>
          item.workerId === workerId &&
          item.societyId === societyId &&
          item.startTime === shift.startTime &&
          item.endTime === shift.endTime &&
          item.endDate === shift.shiftDate ||
          item.workerId === workerId &&
          item.societyId === societyId &&
          item.startTime === shift.startTime &&
          item.endTime === shift.endTime &&
          addDateDay(item.endDate) === shift.shiftDate,
      );

      if (!card) {
        card = {
          workerId,
          societyId,
          workerName,
          societyName,
          startTime: shift.startTime,
          endTime: shift.endTime,
          startDate: shift.shiftDate,
          endDate: shift.shiftDate,
          shifts: [shift],
        };
        cards.push(card);
      } else {
        card.endDate = shift.shiftDate;
        card.shifts.push(shift);
      }
    });

    return cards.sort((left, right) =>
      left.startDate.localeCompare(right.startDate),
    );
  }, [filteredShiftRows]);
  const shiftWorkerCount = new Set(
    shiftRows.map((shift) => idOf(shift.workerId)).filter(Boolean),
  ).size;
  const shiftSocietyCount = new Set(
    shiftRows.map((shift) => idOf(shift.societyId)).filter(Boolean),
  ).size;

  useEffect(() => {
    if (!selectedWorker) {
      setForm((current) =>
        current.societyId ? { ...current, societyId: "" } : current,
      );
      return;
    }
    if (!availableSocieties.some((society) => society._id === form.societyId)) {
      setForm((current) => ({
        ...current,
        societyId: availableSocieties[0]?._id ?? "",
      }));
    }
  }, [availableSocieties, form.societyId, selectedWorker]);

  const resetForm = (date = selectedDate) => {
    setEditing(null);
    setFromDate(date);
    setToDate(date);
    setForm({
      workerId: "",
      societyId: "",
      shiftDate: date,
      startTime: "09:00",
      endTime: "17:00",
    });
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setIsSaving(true);
    try {
      if (editing) {
        await updateShift({ id: editing._id, data: form }).unwrap();
        setSuccess("Worker shift updated.");
        setSelectedDate(form.shiftDate);
        setSelectedMonth(form.shiftDate.slice(0, 7));
        table.setPage(1);
        resetForm(form.shiftDate);
        setSearchParams({ view: "shifts" });
      } else {
        const dates = getInclusiveDateRange(fromDate, toDate);
        if (!dates.length) {
          setError("Enter a valid date range with the end date on or after the start date.");
          return;
        }

        const result = await createShiftsInRange({
          workerId: form.workerId,
          societyId: form.societyId,
          startTime: form.startTime,
          endTime: form.endTime,
          startDate: fromDate,
          endDate: toDate,
        }).unwrap();
        const createdCount = result.created.length;
        const firstCreatedDate = result.created[0]?.shiftDate ?? null;

        if (createdCount) {
          setSuccess(
            `Scheduled ${createdCount} shift${createdCount === 1 ? "" : "s"} from ${fromDate} to ${toDate}.`,
          );
          if (firstCreatedDate) {
            setSelectedDate(firstCreatedDate);
            setSelectedMonth(firstCreatedDate.slice(0, 7));
            table.setPage(1);
            resetForm(firstCreatedDate);
            setSearchParams({ view: "shifts" });
          }
        }
        if (result.failures.length) {
          setError(
            `${result.failures.length} date${result.failures.length === 1 ? "" : "s"} could not be scheduled: ${result.failures.map(({ date, message }) => `${date}: ${message}`).join(" · ")}`,
          );
        }
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setIsSaving(false);
    }
  };

  const edit = (shift: WorkerShift) => {
    setEditing(shift);
    setForm({
      workerId: idOf(shift.workerId),
      societyId: idOf(shift.societyId),
      shiftDate: shift.shiftDate,
      startTime: shift.startTime,
      endTime: shift.endTime,
    });
    setFromDate(shift.shiftDate);
    setToDate(shift.shiftDate);
    setSelectedDate(shift.shiftDate);
    setSelectedMonth(shift.shiftDate.slice(0, 7));
    table.setPage(1);
    setError("");
    setSuccess("");
    setSearchParams({ view: "schedule" });
  };

  const loading =
    isSaving ||
    createRangeState.isLoading ||
    updateState.isLoading;
  const changeView = (view: string) => {
    if (view !== "schedule" && view !== "shifts") return;
    setError("");
    setSuccess("");
    setSearchParams({ view });
  };
  const changeSelectedMonth = (amount: number) => {
    const [year, month] = selectedMonth.split("-").map(Number);
    const next = new Date(year, month - 1 + amount, 1);
    setSelectedMonth(
      `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`,
    );
    table.setPage(1);
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <CalendarClock className="h-6 w-6" aria-hidden="true" />
          Worker Shift Scheduling
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {activeView === "schedule"
            ? "Assign one shift per worker/date for automatic worker assignment. Customers can still book when no worker is available; an admin can assign one later."
            : "Review, edit, or remove all shifts scheduled in the selected month."}
        </p>
      </header>

      {error ? (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm text-primary">
          {success}
        </p>
      ) : null}

      {activeView === "schedule" &&
      (workersQuery.isLoading || accessQuery.isLoading) ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading active workers and societies…
        </p>
      ) : null}
      {activeView === "schedule" &&
      (workersQuery.isError || accessQuery.isError) ? (
        <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          Active workers or society details could not be loaded.
        </p>
      ) : null}

      <Tabs
        value={activeView}
        onValueChange={changeView}
        className="space-y-4"
      >
        <TabsList className="grid h-auto w-full max-w-sm grid-cols-2">
          <TabsTrigger value="schedule">Schedule Shift</TabsTrigger>
          <TabsTrigger value="shifts">Scheduled Shifts</TabsTrigger>
        </TabsList>

        <TabsContent value="schedule" className="space-y-4">
        <SupportWriteAction>
        <form onSubmit={(event) => void save(event)} className="grid gap-5 rounded-2xl border bg-card p-5 shadow-sm lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,.85fr)]">
          <div className="space-y-4">
          <div className="border-b pb-4">
            <h2 className="font-semibold text-slate-900">
              {editing ? "Edit shift assignment" : "Create shift assignment"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Choose a worker, then assign the society and working hours.
            </p>
          </div>
          {workersQuery.data?.data?.length === 0 && !workersQuery.isLoading ? (
            <p className="rounded-md bg-muted/50 p-3 text-sm text-muted-foreground">
              No active workers are available to schedule.
            </p>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="shift-worker">Active worker</Label>
            <select
              id="shift-worker"
              required
              value={form.workerId}
              onChange={(event) =>
                setForm((current) => ({ ...current, workerId: event.target.value }))
              }
              className="h-10 w-full rounded-md border border-input bg-background px-3"
            >
              <option value="">Select worker</option>
              {workers.filter((worker) => worker.status === "ACTIVE").map((worker) => (
                <option key={worker._id} value={worker._id}>{worker.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="shift-society">Scheduled society</Label>
            <select
              id="shift-society"
              required
              value={form.societyId}
              onChange={(event) =>
                setForm((current) => ({ ...current, societyId: event.target.value }))
              }
              disabled={!availableSocieties.length}
              className="h-10 w-full rounded-md border border-input bg-background px-3 disabled:bg-muted"
            >
              <option value="">Select society</option>
              {availableSocieties.map((society) => (
                <option key={society._id} value={society._id}>{society.name}</option>
              ))}
            </select>
            {!availableSocieties.length && form.workerId ? (
              <p className="text-xs text-amber-700">
                Assign this worker to at least one society first.
              </p>
            ) : null}
          </div>
          <div className={editing ? "space-y-2" : "grid grid-cols-2 gap-3"}>
            <div className="space-y-2">
              <Label htmlFor="shift-from-date">
                {editing ? "Shift date (Asia/Kolkata)" : "From date (Asia/Kolkata)"}
              </Label>
              <Input
                id="shift-from-date"
                type="date"
                required
                value={fromDate}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  setForm((current) => ({
                    ...current,
                    shiftDate: event.target.value,
                  }));
                }}
              />
            </div>
            {!editing ? (
              <div className="space-y-2">
                <Label htmlFor="shift-to-date">To date (inclusive)</Label>
                <Input
                  id="shift-to-date"
                  type="date"
                  required
                  min={fromDate}
                  value={toDate}
                  onChange={(event) => setToDate(event.target.value)}
                />
              </div>
            ) : null}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="shift-start">Starts</Label>
              <Input
                id="shift-start"
                type="time"
                required
                value={form.startTime}
                onChange={(event) =>
                  setForm((current) => ({ ...current, startTime: event.target.value }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="shift-end">Ends</Label>
              <Input
                id="shift-end"
                type="time"
                required
                value={form.endTime}
                onChange={(event) =>
                  setForm((current) => ({ ...current, endTime: event.target.value }))
                }
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            If the end time is earlier than the start time, the shift ends the
            next day.
          </p>
          <div className="flex gap-2">
            <Button type="submit" disabled={loading || !form.workerId || !form.societyId}>
              {loading ? "Saving…" : editing ? "Save changes" : "Schedule shift"}
            </Button>
            {editing ? (
              <Button type="button" variant="outline" onClick={() => resetForm()}>Cancel edit</Button>
            ) : null}
          </div>
          </div>
          <Card className="self-start overflow-hidden border-primary/15 bg-gradient-to-br from-primary/5 via-card to-emerald-50/40">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <Badge variant="outline" className="border-primary/20 bg-white/80 text-primary">
                  Shift preview
                </Badge>
                <CalendarClock className="h-5 w-5 text-primary/70" />
              </div>
              <div className="mt-5 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                  {shiftInitials(selectedWorker?.name ?? "")}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-slate-900">
                    {selectedWorker?.name ?? "Select a worker"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {selectedWorker?.email ?? "Worker details will appear here"}
                  </p>
                </div>
              </div>
              <div className="mt-5 space-y-3 rounded-xl border border-white/80 bg-white/70 p-4">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Society</p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {availableSocieties.find((society) => society._id === form.societyId)?.name ?? "Not selected"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Working hours</p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {form.startTime || "--"} to {form.endTime || "--"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Date range</p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">
                      {editing ? formatShiftDate(fromDate) : `${formatShiftDate(fromDate)} — ${formatShiftDate(toDate)}`}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </form>
        </SupportWriteAction>

        </TabsContent>

        <TabsContent value="shifts" className="space-y-4">
        <section className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
          <CollapsibleFilterPanel
            title={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">Scheduled shifts</h2>
                  <p className="text-sm text-slate-500">{formatMonth(selectedMonth)}</p>
                </div>
                <IconActionButton
                  label="Refresh worker shifts"
                  onClick={() => shiftsQuery.refetch()}
                  disabled={shiftsQuery.isFetching}
                >
                  <RefreshCw className={`h-4 w-4 ${shiftsQuery.isFetching ? "animate-spin" : ""}`} />
                </IconActionButton>
              </div>
            }
            hasActiveFilters={selectedMonth !== todayInIndia().slice(0, 7)}
          >
              <div className="grid gap-3 md:grid-cols-3">
                <label className="grid gap-1 text-xs font-medium text-slate-600">
                  View month
                  <Input
                    type="month"
                    required
                    value={selectedMonth}
                    onChange={(event) => {
                      setSelectedMonth(event.target.value);
                      table.setPage(1);
                    }}
                  />
                </label>
                <label className="grid gap-1 text-xs font-medium text-slate-600">
                  Worker
                  <select
                    value={shiftWorkerFilter}
                    onChange={(event) => setShiftWorkerFilter(event.target.value)}
                    className="h-10 rounded-md border border-input bg-background px-3"
                  >
                    <option value="">All workers</option>
                    {workers.map((worker) => (
                      <option key={worker._id} value={worker._id}>{worker.name}</option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium text-slate-600">
                  Society
                  <select
                    value={shiftSocietyFilter}
                    onChange={(event) => setShiftSocietyFilter(event.target.value)}
                    className="h-10 rounded-md border border-input bg-background px-3"
                  >
                    <option value="">All societies</option>
                    {societies.map((society) => (
                      <option key={society._id} value={society._id}>{society.name}</option>
                    ))}
                  </select>
                </label>
              </div>
          </CollapsibleFilterPanel>
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
            <IconActionButton
              label="Previous month"
              onClick={() => changeSelectedMonth(-1)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700"
            >
              <ChevronLeft className="h-4 w-4" />
            </IconActionButton>
            <div className="text-center">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Schedule month</p>
              <p className="text-sm font-semibold text-slate-900">{formatMonth(selectedMonth)}</p>
            </div>
            <IconActionButton
              label="Next month"
              onClick={() => changeSelectedMonth(1)}
              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-700"
            >
              <ChevronRight className="h-4 w-4" />
            </IconActionButton>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Card className="border-slate-200 shadow-none">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary"><Layers3 className="h-5 w-5" /></div>
                <div><p className="text-xs text-slate-500">Scheduled shifts</p><p className="text-xl font-bold text-slate-900">{shiftMeta?.total ?? shiftRows.length}</p></div>
              </CardContent>
            </Card>
            <Card className="border-slate-200 shadow-none">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600"><Users className="h-5 w-5" /></div>
                <div><p className="text-xs text-slate-500">Workers assigned</p><p className="text-xl font-bold text-slate-900">{shiftWorkerCount}</p></div>
              </CardContent>
            </Card>
            <Card className="border-slate-200 shadow-none">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600"><Building2 className="h-5 w-5" /></div>
                <div><p className="text-xs text-slate-500">Societies covered</p><p className="text-xl font-bold text-slate-900">{shiftSocietyCount}</p></div>
              </CardContent>
            </Card>
          </div>
          {workersQuery.isError || accessQuery.isError || shiftsQuery.isError ? (
            <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
              Shift data could not be loaded. Refresh and retry.
            </p>
          ) : null}
          {!selectedMonth ? (
            <p role="status" className="py-6 text-sm text-muted-foreground">
              Choose a month to view scheduled shifts.
            </p>
          ) : shiftsQuery.isLoading ? (
            <p role="status" className="py-6 text-sm text-muted-foreground">Loading shifts…</p>
          ) : shiftsQuery.isError ? null : rangeCards.length ? (
            <>
              <div className="grid gap-3 lg:grid-cols-2">
                {rangeCards.map((range) => {
                  const firstShift = range.shifts[0];
                  return (
                    <Card key={`${range.workerId}-${range.societyId}-${range.startDate}-${range.startTime}`} className="border-slate-200 shadow-none transition-shadow hover:shadow-md">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                              {shiftInitials(range.workerName)}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900">{range.workerName}</p>
                              <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                                <Building2 className="h-3 w-3" />
                                <span className="truncate">{range.societyName}</span>
                              </div>
                            </div>
                          </div>
                          <SupportWriteAction>
                            <div className="flex shrink-0 gap-1">
                              <IconActionButton label={`Edit shift for ${range.workerName}`} onClick={() => edit(firstShift)}>
                                <Pencil className="h-4 w-4" />
                              </IconActionButton>
                              <RequestSoftDeleteAction
                                targetType="worker-shift"
                                targetId={firstShift._id}
                                recordLabel={`Shift range ${formatShiftDate(range.startDate)} to ${formatShiftDate(range.endDate)} ${range.startTime}-${range.endTime}`}
                              />
                            </div>
                          </SupportWriteAction>
                        </div>
                        <div className="mt-4 space-y-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                              <CalendarClock className="h-4 w-4 text-primary" />
                              {formatShiftDate(range.startDate)}
                              {range.startDate !== range.endDate ? ` — ${formatShiftDate(range.endDate)}` : ""}
                            </div>
                            <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
                              {range.startDate === range.endDate ? "1 day" : `${range.shifts.length} days`}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2 border-t border-slate-200 pt-2 text-sm font-semibold text-slate-800">
                            <Clock3 className="h-4 w-4 text-primary" />
                            {range.startTime} — {range.endTime}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
              <ListPagination
                page={table.page}
                totalPages={Math.max(1, shiftMeta?.totalPages ?? 1)}
                totalItems={shiftMeta?.total ?? shiftRows.length}
                pageSize={table.pageSize}
                isLoading={shiftsQuery.isFetching}
                itemLabel="scheduled shifts"
                onPageChange={table.setPage}
              />
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center">
              <CalendarClock className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                {shiftRows.length ? "No shifts match the selected filters." : "No shifts scheduled for this month."}
              </p>
              {shiftRows.length ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3"
                  onClick={() => {
                    setShiftWorkerFilter("");
                    setShiftSocietyFilter("");
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </div>
          )}
        </section>
        </TabsContent>
      </Tabs>
    </main>
  );
};

export default ShiftScheduling;
