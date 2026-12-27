import { useMemo, useState } from "react";
import { addMonths, endOfMonth, format, startOfMonth } from "date-fns";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import {
  useGetDailyAttendanceReportQuery,
  useGetWorkersQuery,
  useGetWorkerShiftsQuery,
} from "@/redux/features/worker/workerApi";
import ListImage from "@/components/ListImage";
import { resolveImageUrl } from "@/utils/imageUrl";
import SortableTableHead from "@/components/SortableTableHead";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import useServerTable from "@/components/useServerTable";

const today = () => {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 10);
};

const parseDate = (value: string) => new Date(`${value}T00:00:00`);

const time = (value?: string | null) =>
  value
    ? new Date(value).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const coordinate = (value?: number | null) =>
  typeof value === "number" ? value.toFixed(6) : "—";

const AttendanceReport = () => {
  const table = useServerTable("workerName");
  const [date, setDate] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(() =>
    startOfMonth(parseDate(today())),
  );
  const [workerId, setWorkerId] = useState("");
  const workersQuery = useGetWorkersQuery({ limit: 1000, status: "ACTIVE" });
  const monthKey = format(selectedMonth, "yyyy-MM");
  const shiftsQuery = useGetWorkerShiftsQuery({
    month: monthKey,
    limit: 1000,
  });
  const { data, isLoading, isError, refetch, isFetching } =
    useGetDailyAttendanceReportQuery({
      date,
      workerId: workerId || undefined,
      page: table.page,
      limit: table.pageSize,
      sortBy: table.sortBy,
      sortOrder: table.sortOrder,
    });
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
  const monthlyShiftRanges = useMemo(() => {
    const response = shiftsQuery.data;
    const rows =
      Array.isArray(response)
        ? response
        : response?.data ?? [];
    const sorted = [...rows].sort((left, right) => {
      const worker =
        typeof left.workerId === "object"
          ? left.workerId.name
          : "";
      const other =
        typeof right.workerId === "object"
          ? right.workerId.name
          : "";
      return worker.localeCompare(other) ||
        left.shiftDate.localeCompare(right.shiftDate) ||
        left.startTime.localeCompare(right.startTime);
    });
    type Range = {
      workerId: string;
      workerName: string;
      societyName: string;
      startDate: string;
      endDate: string;
      startTime: string;
      endTime: string;
      count: number;
    };
    const ranges: Range[] = [];
    sorted.forEach((shift) => {
      const workerId =
        shift.workerId && typeof shift.workerId === "object"
          ? shift.workerId._id
          : shift.workerId;
      const societyName =
        shift.societyId && typeof shift.societyId === "object"
          ? shift.societyId.name
          : "Society";
      const workerName =
        shift.workerId && typeof shift.workerId === "object"
          ? shift.workerId.name
          : "Worker";
      const last = ranges[ranges.length - 1];
      const nextDay = last
        ? (() => {
            const value = new Date(`${last.endDate}T00:00:00Z`);
            value.setUTCDate(value.getUTCDate() + 1);
            return value.toISOString().slice(0, 10);
          })()
        : "";
      if (
        last &&
        last.workerId === workerId &&
        last.societyName === societyName &&
        last.startTime === shift.startTime &&
        last.endTime === shift.endTime &&
        nextDay === shift.shiftDate
      ) {
        last.endDate = shift.shiftDate;
        last.count += 1;
      } else {
        ranges.push({
          workerId,
          workerName,
          societyName,
          startDate: shift.shiftDate,
          endDate: shift.shiftDate,
          startTime: shift.startTime,
          endTime: shift.endTime,
          count: 1,
        });
      }
    });
    return ranges;
  }, [shiftsQuery.data]);

  const changeMonth = (amount: number) => {
    const nextMonth = startOfMonth(addMonths(selectedMonth, amount));
    setSelectedMonth(nextMonth);
    setDate(format(nextMonth, "yyyy-MM-dd"));
    table.setPage(1);
  };

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    table.setPage(1);
    if (nextDate) setSelectedMonth(startOfMonth(parseDate(nextDate)));
  };

  const handleDaySelect = (nextDate: string) => {
    setDate(nextDate);
    table.setPage(1);
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <CollapsibleFilterPanel
        title={
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Worker Attendance</h1>
            <p className="mt-1 text-sm text-slate-500">
              Monthly schedule and daily worker-wise punch-in and punch-out report with selfie verification.
            </p>
          </div>
        }
        hasActiveFilters={date !== today() || Boolean(workerId)}
      >
      <div className="space-y-4">
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <IconActionButton
            label="Previous month"
            onClick={() => changeMonth(-1)}
            className="rounded-md border border-slate-300 p-2 text-slate-700 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </IconActionButton>
          <div className="text-center">
            <h2 className="text-base font-semibold text-slate-900">
              Monthly Schedule
            </h2>
            <p className="text-sm text-slate-500" aria-live="polite">
              {format(selectedMonth, "MMM d")} –{" "}
              {format(endOfMonth(selectedMonth), "MMM d, yyyy")}
            </p>
          </div>
          <IconActionButton
            label="Next month"
            onClick={() => changeMonth(1)}
            className="rounded-md border border-slate-300 p-2 text-slate-700 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </IconActionButton>
        </div>
        {monthlyShiftRanges.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {monthlyShiftRanges.map((range) => (
              <div
                key={`${range.workerId}-${range.startDate}-${range.startTime}`}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {range.workerName}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {range.societyName}
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    {range.count} day{range.count === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <p className="text-xs text-slate-500">Schedule range</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {range.startDate} — {range.endDate}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">
                    {range.startTime} — {range.endTime}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : null}
        <div
          className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2"
          role="group"
          aria-label={`${format(selectedMonth, "MMMM yyyy")} attendance dates`}
        >
          {monthDays.map((day) => {
            const dayKey = format(day, "yyyy-MM-dd");
            const selected = dayKey === date;

            return (
              <button
                key={dayKey}
                type="button"
                aria-pressed={selected}
                aria-label={format(day, "MMMM d, yyyy")}
                onClick={() => handleDaySelect(dayKey)}
                className={`flex min-h-16 w-16 shrink-0 flex-col items-center justify-center rounded-md border p-1 text-center transition-colors ${
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`text-[10px] font-medium uppercase ${
                    selected ? "text-primary-foreground/80" : "text-slate-500"
                  }`}
                >
                  {format(day, "EEE")}
                </span>
                <span className="text-sm">{format(day, "d")}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Attendance date
          <input
            type="date"
            value={date}
            onChange={(event) => handleDateChange(event.target.value)}
            className="h-10 rounded-md border border-slate-300 px-3"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Worker
          <select
            value={workerId}
            onChange={(event) => {
              setWorkerId(event.target.value);
              table.setPage(1);
            }}
            className="h-10 min-w-48 rounded-md border border-slate-300 px-3"
          >
            <option value="">All active workers</option>
            {(workersQuery.data?.data ?? []).map((worker) => (
              <option key={worker._id} value={worker._id}>
                {worker.name}
              </option>
            ))}
          </select>
        </label>
        <IconActionButton
          label={isFetching ? "Refreshing attendance report" : "Refresh attendance report"}
          onClick={() => refetch()}
          disabled={isFetching}
          className="h-10 w-10 rounded-md bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
        </IconActionButton>
      </section>
      </div>
      </CollapsibleFilterPanel>

      {workersQuery.isError ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          Could not load worker filters.
        </p>
      ) : null}
      {isError ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          Could not load the attendance report.
        </p>
      ) : null}

      {data ? (
        <>
          <section className="counter-card-grid">
            {[
              ["Workers", data.summary.totalWorkers],
              ["Scheduled", data.summary.scheduled],
              ["Present", data.summary.present],
              ["Absent", data.summary.absent],
              ["Not scheduled", data.summary.notScheduled],
            ].map(([label, count]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-sm text-slate-500">{label}</p>
                <p className="mt-1 text-2xl font-bold text-slate-900">{count}</p>
              </div>
            ))}
          </section>

          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-100 px-5 py-4">
              <h2 className="font-semibold text-slate-900">
                Daily report · {new Date(`${data.date}T00:00:00`).toLocaleDateString("en-IN")}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="list-table w-full min-w-max">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    {[
                      ["Worker", "workerName"],
                      ["Phone", "workerPhone"],
                      ["Email", "workerEmail"],
                      ["Shift start", "shiftStartTime"],
                      ["Shift end", "shiftEndTime"],
                      ["Society", "societyName"],
                      ["Status", "status"],
                      ["Punch in", "punchInAt"],
                      ["In distance (m)", "punchInDistanceMeters"],
                      ["In latitude", "punchInLatitude"],
                      ["In longitude", "punchInLongitude"],
                      ["In selfie", "punchInSelfie"],
                      ["Punch out", "punchOutAt"],
                      ["Out distance (m)", "punchOutDistanceMeters"],
                      ["Out latitude", "punchOutLatitude"],
                      ["Out longitude", "punchOutLongitude"],
                      ["Out selfie", "punchOutSelfie"],
                    ].map(([label, key]) => (
                      <SortableTableHead
                        key={key}
                        label={label}
                        sortKey={key}
                        activeSortKey={table.sortBy}
                        sortDirection={table.sortOrder}
                        onSort={table.sortByColumn}
                        className="whitespace-nowrap px-4 py-3"
                      />
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isLoading ? (
                    <tr>
                      <td className="px-4 py-8 text-slate-500" colSpan={17}>
                        Loading report…
                      </td>
                    </tr>
                  ) : data.records.length ? (
                    data.records.map(({ worker, shift, attendance, status }) => (
                      <tr key={worker._id}>
                        <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                          {worker.name}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">{worker.phone || "—"}</td>
                        <td className="whitespace-nowrap px-4 py-3">{worker.email || "—"}</td>
                        <td className="whitespace-nowrap px-4 py-3">{shift?.startTime ?? "—"}</td>
                        <td className="whitespace-nowrap px-4 py-3">{shift?.endTime ?? "—"}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {shift
                            ? shift.societyId &&
                              typeof shift.societyId === "object"
                              ? shift.societyId.name
                              : "Society"
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            status === "PRESENT"
                              ? "bg-emerald-100 text-emerald-700"
                              : status === "ABSENT"
                                ? "bg-red-100 text-red-700"
                                : "bg-slate-100 text-slate-600"
                          }`}>{status.replace("_", " ")}</span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">{time(attendance?.punchInAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {attendance?.punchInDistanceMeters != null
                            ? Math.round(attendance.punchInDistanceMeters)
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {coordinate(attendance?.punchInLatitude)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {coordinate(attendance?.punchInLongitude)}
                        </td>
                        <td className="px-4 py-3">
                          {attendance?.punchInSelfie ? (
                            <a href={resolveImageUrl(attendance.punchInSelfie)} target="_blank" rel="noreferrer">
                              <ListImage
                                source={attendance.punchInSelfie}
                                alt={`${worker.name} punch-in selfie`}
                                className="h-12 w-12"
                              />
                            </a>
                          ) : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">{time(attendance?.punchOutAt)}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {attendance?.punchOutDistanceMeters != null
                            ? Math.round(attendance.punchOutDistanceMeters)
                            : "—"}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {coordinate(attendance?.punchOutLatitude)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {coordinate(attendance?.punchOutLongitude)}
                        </td>
                        <td className="px-4 py-3">
                          {attendance?.punchOutSelfie ? (
                            <a href={resolveImageUrl(attendance.punchOutSelfie)} target="_blank" rel="noreferrer">
                              <ListImage
                                source={attendance.punchOutSelfie}
                                alt={`${worker.name} punch-out selfie`}
                                className="h-12 w-12"
                              />
                            </a>
                          ) : "—"}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td className="px-4 py-8 text-slate-500" colSpan={17}>
                        No active workers found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-100 p-4">
              <ListPagination
                page={table.page}
                totalPages={Math.max(1, data.meta?.totalPages ?? 1)}
                totalItems={data.meta?.total ?? data.summary.totalWorkers}
                pageSize={table.pageSize}
                isLoading={isFetching}
                itemLabel="attendance records"
                onPageChange={table.setPage}
              />
            </div>
          </section>
        </>
      ) : null}
    </main>
  );
};

export default AttendanceReport;
