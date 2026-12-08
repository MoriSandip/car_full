import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  useCreateWorkerShiftsInRangeMutation,
  useDeleteWorkerShiftMutation,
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
  const [deleteShift, deleteState] = useDeleteWorkerShiftMutation();
  const workers = workersQuery.data?.data ?? [];
  const societies = accessQuery.data?.data.societies ?? [];
  const selectedWorker = workers.find((worker) => worker._id === form.workerId);
  const workerSocietyIds = useMemo(() => {
    const values: unknown[] = selectedWorker?.societyIds ?? [];
    return values.map(idOf).filter(Boolean);
  }, [selectedWorker]);
  const availableSocieties = societies.filter(
    (society) =>
      workerSocietyIds.includes(society._id) &&
      Number.isFinite(society.latitude) &&
      Number.isFinite(society.longitude),
  );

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

  const remove = async (shift: WorkerShift) => {
    if (!window.confirm("Delete this worker shift?")) return;
    setError("");
    setSuccess("");
    try {
      await deleteShift(shift._id).unwrap();
      table.setPage(1);
      if (editing?._id === shift._id) resetForm();
      setSuccess("Worker shift deleted.");
    } catch (cause) {
      setError(errorMessage(cause));
    }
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
        <form onSubmit={(event) => void save(event)} className="max-w-3xl space-y-4 rounded-xl border bg-card p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">
            {editing ? "Edit shift" : "Schedule a shift"}
          </h2>
          {workersQuery.data?.data.length === 0 && !workersQuery.isLoading ? (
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
              <option value="">Select geofenced society</option>
              {availableSocieties.map((society) => (
                <option key={society._id} value={society._id}>{society.name}</option>
              ))}
            </select>
            {!availableSocieties.length && form.workerId ? (
              <p className="text-xs text-amber-700">
                Assign this worker to a society and configure its latitude/longitude first.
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
        </form>
        </SupportWriteAction>

        </TabsContent>

        <TabsContent value="shifts" className="space-y-4">
        <section className="space-y-4 rounded-xl border bg-card p-5 shadow-sm">
          <CollapsibleFilterPanel
            title={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">Scheduled shifts</h2>
                  <p className="text-sm text-slate-500">{selectedMonth}</p>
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
          </CollapsibleFilterPanel>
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
          ) : shiftsQuery.isError ? null : shiftRows.length ? (
            <>
              <div className="overflow-x-auto">
                <Table className="w-full min-w-max">
                  <TableHeader>
                    <TableRow>
                      <SortableTableHead label="Date" sortKey="shiftDate" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Worker" sortKey="workerName" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Society" sortKey="societyName" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Starts" sortKey="startTime" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <SortableTableHead label="Ends" sortKey="endTime" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {shiftRows.map((shift) => (
                      <TableRow key={shift._id}>
                        <TableCell>{shift.shiftDate}</TableCell>
                        <TableCell>
                          {typeof shift.workerId === "object" ? shift.workerId.name : "Worker"}
                        </TableCell>
                        <TableCell>
                          {typeof shift.societyId === "object" ? shift.societyId.name : "Society"}
                        </TableCell>
                        <TableCell>{shift.startTime}</TableCell>
                        <TableCell>{shift.endTime}</TableCell>
                        <TableCell className="text-right">
                          <SupportWriteAction>
                            <div className="inline-flex gap-1">
                              <IconActionButton label={`Edit shift for ${shift.shiftDate}`} onClick={() => edit(shift)}>
                                <Pencil className="h-4 w-4" />
                              </IconActionButton>
                              <IconActionButton
                                label={`Delete shift for ${shift.shiftDate}`}
                                onClick={() => void remove(shift)}
                                disabled={deleteState.isLoading}
                              >
                                <Trash2 className="h-4 w-4" />
                              </IconActionButton>
                            </div>
                          </SupportWriteAction>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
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
            <p className="py-6 text-sm text-muted-foreground">No shifts scheduled for this month.</p>
          )}
        </section>
        </TabsContent>
      </Tabs>
    </main>
  );
};

export default ShiftScheduling;
