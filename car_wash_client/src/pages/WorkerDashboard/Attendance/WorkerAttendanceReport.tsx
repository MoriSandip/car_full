import { RefreshCw } from "lucide-react";
import { useGetMyAttendanceHistoryQuery } from "@/redux/features/worker/workerApi";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";

const formatDate = (value: string) =>
  new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const formatTime = (value?: string | null) =>
  value
    ? new Date(value).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const WorkerAttendanceReport = () => {
  const table = useServerTable("dateKey");
  const {
    data: history,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useGetMyAttendanceHistoryQuery({
    page: table.page,
    limit: table.pageSize,
    sortBy: table.sortBy,
    sortOrder: table.sortOrder,
  });

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            My Attendance Report
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review your daily punch-in and punch-out history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          aria-label="Refresh attendance report"
          className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
          />
        </button>
      </header>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {isLoading ? (
          <p className="p-5 text-sm text-slate-500">
            Loading attendance report…
          </p>
        ) : isError ? (
          <p role="alert" className="p-5 text-sm text-red-700">
            Could not load your attendance report.
          </p>
        ) : history?.records.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="list-table">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <SortableTableHead label="Date" sortKey="dateKey" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Punch in" sortKey="punchInAt" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Punch out" sortKey="punchOutAt" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Status" sortKey="status" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {history.records.map((record) => (
                    <tr key={record._id}>
                      <td className="px-5 py-3 font-medium text-slate-900">
                        {formatDate(record.dateKey)}
                      </td>
                      <td className="px-5 py-3 text-slate-700">
                        {formatTime(record.punchInAt)}
                      </td>
                      <td className="px-5 py-3 text-slate-700">
                        {formatTime(record.punchOutAt)}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            record.punchOutAt
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {record.punchOutAt ? "Complete" : "In progress"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-slate-100 p-4">
              <ListPagination
                page={table.page}
                totalPages={Math.max(1, history.meta.totalPages)}
                totalItems={history.meta.total}
                pageSize={table.pageSize}
                isLoading={isFetching}
                itemLabel="attendance records"
                onPageChange={table.setPage}
              />
            </div>
          </>
        ) : (
          <p className="p-5 text-sm text-slate-500">
            No attendance records yet.
          </p>
        )}
      </section>
    </main>
  );
};

export default WorkerAttendanceReport;
