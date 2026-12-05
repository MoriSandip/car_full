import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useCreateWorkerShiftMutation,
  useDeleteWorkerShiftMutation,
  useGetWorkerShiftsQuery,
  useGetWorkersQuery,
  useUpdateWorkerShiftMutation,
  type WorkerShift,
  type WorkerShiftPayload,
} from "@/redux/features/worker/workerApi";
import { useGetMyAdminAccessQuery } from "@/redux/features/settings/settingsApi";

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
  const [selectedDate, setSelectedDate] = useState(todayInIndia);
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
  const shiftsQuery = useGetWorkerShiftsQuery({ date: selectedDate });
  const [createShift, createState] = useCreateWorkerShiftMutation();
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
        resetForm(form.shiftDate);
      } else {
        const dates = getInclusiveDateRange(fromDate, toDate);
        if (!dates.length) {
          setError("Enter a valid date range with the end date on or after the start date.");
          return;
        }

        let createdCount = 0;
        let firstCreatedDate: string | null = null;
        const failures: string[] = [];
        for (const shiftDate of dates) {
          try {
            await createShift({ ...form, shiftDate }).unwrap();
            createdCount += 1;
            firstCreatedDate ??= shiftDate;
          } catch (cause) {
            failures.push(`${shiftDate}: ${errorMessage(cause)}`);
          }
        }

        if (createdCount) {
          setSuccess(
            `Scheduled ${createdCount} shift${createdCount === 1 ? "" : "s"} from ${fromDate} to ${toDate}.`,
          );
          if (firstCreatedDate) {
            setSelectedDate(firstCreatedDate);
            resetForm(firstCreatedDate);
          }
        }
        if (failures.length) {
          setError(
            `${failures.length} date${failures.length === 1 ? "" : "s"} could not be scheduled: ${failures.join(" · ")}`,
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
    setError("");
    setSuccess("");
  };

  const remove = async (shift: WorkerShift) => {
    if (!window.confirm("Delete this worker shift?")) return;
    setError("");
    setSuccess("");
    try {
      await deleteShift(shift._id).unwrap();
      if (editing?._id === shift._id) resetForm();
      setSuccess("Worker shift deleted.");
    } catch (cause) {
      setError(errorMessage(cause));
    }
  };

  const loading = isSaving || createState.isLoading || updateState.isLoading;

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <CalendarClock className="h-6 w-6" aria-hidden="true" />
          Worker Shift Scheduling
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Schedule a daily shift for an inclusive date range. All calendar days
          are included; shifts use Asia/Kolkata time and require a society
          worksite with GPS coordinates.
        </p>
      </header>

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      <section className="grid gap-6 xl:grid-cols-[minmax(300px,420px)_1fr]">
        <SupportWriteAction>
        <form onSubmit={(event) => void save(event)} className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">
            {editing ? "Edit shift" : "Schedule a shift"}
          </h2>
          <div className="space-y-2">
            <Label htmlFor="shift-worker">Active worker</Label>
            <select
              id="shift-worker"
              required
              value={form.workerId}
              onChange={(event) =>
                setForm((current) => ({ ...current, workerId: event.target.value }))
              }
              className="h-10 w-full rounded-md border border-slate-300 px-3"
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
              className="h-10 w-full rounded-md border border-slate-300 px-3 disabled:bg-slate-100"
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

        <section className="space-y-4 rounded-xl border bg-white p-5 shadow-sm">
          <CollapsibleFilterPanel
            title={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">Scheduled shifts</h2>
                  <p className="text-sm text-slate-500">{selectedDate}</p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => shiftsQuery.refetch()}
                  disabled={shiftsQuery.isFetching}
                  aria-label="Refresh worker shifts"
                >
                  <RefreshCw className={`h-4 w-4 ${shiftsQuery.isFetching ? "animate-spin" : ""}`} />
                </Button>
              </div>
            }
            hasActiveFilters={selectedDate !== todayInIndia()}
          >
              <label className="grid gap-1 text-xs font-medium text-slate-600">
                View date
                <Input
                  type="date"
                  value={selectedDate}
                  onChange={(event) => setSelectedDate(event.target.value)}
                />
              </label>
          </CollapsibleFilterPanel>
          {workersQuery.isError || accessQuery.isError || shiftsQuery.isError ? (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              Shift data could not be loaded. Refresh and retry.
            </p>
          ) : null}
          {shiftsQuery.isLoading ? (
            <p className="py-6 text-sm text-slate-500">Loading shifts…</p>
          ) : shiftsQuery.data?.length ? (
            <div className="overflow-x-auto">
              <table className="list-table">
                <thead>
                  <tr>
                    <th className="px-3 py-2 text-left">Worker</th>
                    <th className="px-3 py-2 text-left">Society</th>
                    <th className="px-3 py-2 text-left">Shift</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {shiftsQuery.data.map((shift) => (
                    <tr key={shift._id}>
                      <td className="px-3 py-3">
                        {typeof shift.workerId === "object" ? shift.workerId.name : "Worker"}
                      </td>
                      <td className="px-3 py-3">
                        {typeof shift.societyId === "object" ? shift.societyId.name : "Society"}
                      </td>
                      <td className="px-3 py-3">{shift.startTime}–{shift.endTime}</td>
                      <td className="px-3 py-3 text-right">
                        <SupportWriteAction>
                        <div className="inline-flex gap-2">
                          <Button type="button" size="sm" variant="outline" onClick={() => edit(shift)}>
                            <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => void remove(shift)}
                            disabled={deleteState.isLoading}
                          >
                            <Trash2 className="mr-1 h-3.5 w-3.5" /> Delete
                          </Button>
                        </div>
                        </SupportWriteAction>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-sm text-slate-500">No shifts scheduled for this date.</p>
          )}
        </section>
      </section>
    </main>
  );
};

export default ShiftScheduling;
