import { useState, type FormEvent } from "react";
import { Activity, ChevronLeft, ChevronRight, RefreshCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useGetMyAdminAccessQuery,
  useGetCompaniesQuery,
  useGetUserActivityLogsQuery,
  type UserActivityLog,
} from "@/redux/features/settings/settingsApi";

type ActivityFilters = {
  role: UserActivityLog["actorRole"] | "";
  source: UserActivityLog["source"] | "";
  method: UserActivityLog["method"] | "";
  statusCode: string;
  from: string;
  to: string;
  search: string;
  companyId: string;
};

const initialFilters: ActivityFilters = {
  role: "",
  source: "",
  method: "",
  statusCode: "",
  from: "",
  to: "",
  search: "",
  companyId: "",
};

const companyName = (company?: UserActivityLog["companyId"]) =>
  typeof company === "object" && company ? company.name : "—";

const actorLabel = (activity: UserActivityLog) =>
  activity.actorName ||
  activity.actorEmail ||
  (activity.actorId ? `ID ${activity.actorId}` : "Unknown account");

const ActivityLogs = () => {
  const accessQuery = useGetMyAdminAccessQuery();
  const access = accessQuery.data?.data;
  const companiesQuery = useGetCompaniesQuery(undefined, {
    skip: !access?.isSuperAdmin,
  });
  const [page, setPage] = useState(1);
  const [draft, setDraft] = useState<ActivityFilters>(initialFilters);
  const [filters, setFilters] = useState<ActivityFilters>(initialFilters);
  const logsQuery = useGetUserActivityLogsQuery(
    {
      page,
      limit: 50,
      ...(filters.role ? { role: filters.role } : {}),
      ...(filters.source ? { source: filters.source } : {}),
      ...(filters.method ? { method: filters.method } : {}),
      ...(filters.statusCode ? { statusCode: Number(filters.statusCode) } : {}),
      ...(filters.from ? { from: filters.from } : {}),
      ...(filters.to ? { to: filters.to } : {}),
      ...(filters.search.trim() ? { search: filters.search.trim() } : {}),
      ...(filters.companyId ? { companyId: filters.companyId } : {}),
    },
    { skip: !access?.isSuperAdmin },
  );
  const logs = logsQuery.data?.data.items ?? [];
  const pageCount = logsQuery.data?.data.pages ?? 1;
  const total = logsQuery.data?.data.total ?? 0;

  if (accessQuery.isLoading) {
    return (
      <main className="space-y-6 px-4 py-4 text-sm text-slate-500 sm:px-6 lg:px-14">
        Checking Super Admin access…
      </main>
    );
  }
  if (accessQuery.isError || !access?.isSuperAdmin) {
    return (
      <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
        <p className="text-sm text-red-600">
          Activity logs are available to Super Admins only.
        </p>
      </main>
    );
  }

  const updateDraft = <K extends keyof ActivityFilters>(
    key: K,
    value: ActivityFilters[K],
  ) => setDraft((current) => ({ ...current, [key]: value }));

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setFilters(draft);
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Activity className="h-6 w-6 text-sky-700" />
            Platform Activity Logs
            <ShieldCheck className="h-5 w-5 text-sky-700" aria-label="Super Admin only" />
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Review authenticated Admin, Customer, and Worker API activity from
            the web app and mobile app. Request bodies and passwords are never
            stored.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => void logsQuery.refetch()}
          disabled={logsQuery.isFetching}
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${logsQuery.isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </header>

      <form
        onSubmit={applyFilters}
        className="grid gap-3 rounded-xl border bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Search account or page
          <input
            value={draft.search}
            maxLength={100}
            onChange={(event) => updateDraft("search", event.target.value)}
            placeholder="Name, email, endpoint"
            className="h-10 rounded-md border border-slate-300 px-3 font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Account type
          <select
            value={draft.role}
            onChange={(event) =>
              updateDraft("role", event.target.value as ActivityFilters["role"])
            }
            className="h-10 rounded-md border border-slate-300 px-3 font-normal"
          >
            <option value="">All account types</option>
            <option value="ADMIN">Admin</option>
            <option value="SUPER_ADMIN">Super Admin</option>
            <option value="CUSTOMER">Customer</option>
            <option value="WORKER">Worker</option>
            <option value="USER">User</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          App
          <select
            value={draft.source}
            onChange={(event) =>
              updateDraft("source", event.target.value as ActivityFilters["source"])
            }
            className="h-10 rounded-md border border-slate-300 px-3 font-normal"
          >
            <option value="">Web and mobile</option>
            <option value="web">Web</option>
            <option value="mobile">Mobile</option>
            <option value="unknown">Unknown client</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Action
          <select
            value={draft.method}
            onChange={(event) =>
              updateDraft("method", event.target.value as ActivityFilters["method"])
            }
            className="h-10 rounded-md border border-slate-300 px-3 font-normal"
          >
            <option value="">All actions</option>
            <option value="GET">API read (GET)</option>
            <option value="PAGE_VIEW">Page visit</option>
            <option value="POST">Create / action (POST)</option>
            <option value="PUT">Update (PUT)</option>
            <option value="PATCH">Update (PATCH)</option>
            <option value="DELETE">Delete</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          From
          <input
            type="date"
            value={draft.from}
            onChange={(event) => updateDraft("from", event.target.value)}
            className="h-10 rounded-md border border-slate-300 px-3 font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          To
          <input
            type="date"
            value={draft.to}
            onChange={(event) => updateDraft("to", event.target.value)}
            className="h-10 rounded-md border border-slate-300 px-3 font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          HTTP status
          <input
            type="number"
            min={100}
            max={599}
            value={draft.statusCode}
            onChange={(event) => updateDraft("statusCode", event.target.value)}
            placeholder="Any"
            className="h-10 rounded-md border border-slate-300 px-3 font-normal"
          />
        </label>
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Company
          <select
            value={draft.companyId}
            onChange={(event) => updateDraft("companyId", event.target.value)}
            className="h-10 rounded-md border border-slate-300 px-3 font-normal"
          >
            <option value="">All companies</option>
            {(companiesQuery.data?.data ?? []).map((company) => (
              <option key={company._id} value={company._id}>{company.name}</option>
            ))}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <Button type="submit">Apply filters</Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDraft(initialFilters);
              setFilters(initialFilters);
              setPage(1);
            }}
          >
            Clear
          </Button>
        </div>
      </form>

      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
          <div>
            <h2 className="font-semibold text-slate-900">Activity history</h2>
            <p className="text-sm text-slate-500">{total.toLocaleString()} matching events</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous page"
              disabled={page <= 1 || logsQuery.isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-24 text-center text-sm text-slate-600">
              Page {page} of {pageCount}
            </span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next page"
              disabled={page >= pageCount || logsQuery.isFetching}
              onClick={() => setPage((current) => Math.min(pageCount, current + 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {logsQuery.isError ? (
          <p role="alert" className="p-6 text-sm text-red-700">
            Could not load activity history. Refresh or try again.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Account</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Activity / page</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">App</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logsQuery.isLoading ? (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">Loading activity…</td></tr>
                ) : logs.length ? (
                  logs.map((activity) => (
                    <tr key={activity._id} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {new Date(activity.createdAt).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{actorLabel(activity)}</p>
                        {activity.actorEmail && activity.actorName ? (
                          <p className="text-xs text-slate-500">{activity.actorEmail}</p>
                        ) : null}
                        {activity.actorId ? (
                          <p className="text-xs text-slate-400">ID {activity.actorId}</p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">{activity.actorRole.replace("_", " ")}</td>
                      <td className="max-w-[360px] px-4 py-3">
                        <p className="font-semibold text-slate-800">{activity.method} {activity.path}</p>
                        <p className="mt-1 truncate text-xs text-slate-500" title={activity.userAgent}>
                          {activity.userAgent || "Client details unavailable"} · {activity.durationMs}ms
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-1 text-xs font-semibold ${
                          activity.statusCode < 400
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}>
                          {activity.statusCode}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 capitalize">{activity.source}</td>
                      <td className="px-4 py-3">{companyName(activity.companyId)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">{activity.ip || "—"}</td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">No activity matches these filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
};

export default ActivityLogs;
