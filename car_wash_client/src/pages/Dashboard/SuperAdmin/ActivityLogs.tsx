import { useState, type FormEvent } from "react";
import { Activity, Building2, CheckCircle2, FileText, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useGetMyAdminAccessQuery,
  useGetCompaniesQuery,
  useGetUserActivityLogsQuery,
  type UserActivityLog,
} from "@/redux/features/settings/settingsApi";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";
import SuperAdminMetrics from "./SuperAdminMetrics";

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

const ActivityLogs = () => {
  const accessQuery = useGetMyAdminAccessQuery();
  const access = accessQuery.data?.data;
  const companiesQuery = useGetCompaniesQuery(undefined, {
    skip: !access?.isSuperAdmin,
  });
  const { page, setPage, pageSize, sortBy, sortOrder, sortByColumn } =
    useServerTable("createdAt");
  const [draft, setDraft] = useState<ActivityFilters>(initialFilters);
  const [filters, setFilters] = useState<ActivityFilters>(initialFilters);
  const logsQuery = useGetUserActivityLogsQuery(
    {
      page,
      limit: pageSize,
      sortBy,
      sortOrder,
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
  const logs = logsQuery.data?.data?.items ?? [];
  const pageCount = logsQuery.data?.data?.pages ?? 1;
  const total = logsQuery.data?.data?.total ?? 0;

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
      <SuperAdminPageHeader
        title="Platform activity logs"
        description="Review authenticated Admin, Customer, and Worker API activity from the web app and mobile app. Request bodies and passwords are never stored."
        actions={
          <Button
            variant="outline"
            onClick={() => void logsQuery.refetch()}
            disabled={logsQuery.isFetching}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${logsQuery.isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      <SuperAdminMetrics
        metrics={[
          { label: "Matching events", value: total, detail: "Current filters", Icon: Activity },
          { label: "Rows displayed", value: logs.length, detail: "Current page", Icon: FileText },
          { label: "Successful", value: logs.filter(({ statusCode }) => statusCode < 400).length, detail: "Current page", Icon: CheckCircle2 },
          { label: "Errors", value: logs.filter(({ statusCode }) => statusCode >= 400).length, detail: "Current page", Icon: XCircle },
          { label: "Companies", value: companiesQuery.data?.data?.length ?? 0, detail: "Available to filter", Icon: Building2 },
          { label: "Page", value: `${page} / ${pageCount}`, detail: "Activity history", Icon: FileText },
        ]}
      />

      <CollapsibleFilterPanel
        title={<CardTitle>Activity filters</CardTitle>}
        hasActiveFilters={Object.values(filters).some(Boolean)}
      >
      <form
        onSubmit={applyFilters}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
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
      </CollapsibleFilterPanel>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>Activity history</CardTitle>
            <CardDescription>{total.toLocaleString()} matching events</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <ListPagination page={page} totalPages={pageCount} totalItems={total}
              pageSize={pageSize} isLoading={logsQuery.isFetching}
              itemLabel="activity events" onPageChange={setPage} />
          </div>
        </CardHeader>
        {logsQuery.isError ? (
          <CardContent role="alert" className="text-sm text-red-700">
            Could not load activity history. Refresh or try again.
          </CardContent>
        ) : (
          <CardContent>
              <div className="w-full overflow-x-auto">
              <Table className="w-full min-w-[1500px]">
              <TableHeader>
                <TableRow>
                <SortableTableHead label="Time" sortKey="createdAt" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="Account name" sortKey="actorName" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="Email" sortKey="actorEmail" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="Account ID" sortKey="actorId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="Role" sortKey="actorRole" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="Method" sortKey="method" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="Path" sortKey="path" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="Status" sortKey="statusCode" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="App" sortKey="source" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="Company" sortKey="companyId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="IP" sortKey="ip" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="Duration (ms)" sortKey="durationMs" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                <SortableTableHead label="User agent" sortKey="userAgent" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                </TableRow>
              </TableHeader>
              <TableBody>
                {logsQuery.isLoading ? (
                <TableRow><TableCell colSpan={13} className="py-10 text-center text-slate-500">Loading activity…</TableCell></TableRow>
                ) : logs.length ? (
                  logs.map((activity) => (
                    <TableRow key={activity._id} className="align-top">
                      <TableCell className="whitespace-nowrap text-slate-600">
                        {new Date(activity.createdAt).toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">{activity.actorName || "—"}</TableCell>
                      <TableCell>{activity.actorEmail || "—"}</TableCell>
                      <TableCell className="font-mono text-xs">{activity.actorId || "—"}</TableCell>
                      <TableCell className="whitespace-nowrap">{activity.actorRole.replace("_", " ")}</TableCell>
                      <TableCell>{activity.method}</TableCell>
                      <TableCell className="max-w-[320px] break-all">{activity.path}</TableCell>
                      <TableCell>
                        <span className={`rounded-full px-2 py-1 text-xs font-semibold ${
                          activity.statusCode < 400
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-red-100 text-red-700"
                        }`}>
                          {activity.statusCode}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap capitalize">{activity.source}</TableCell>
                      <TableCell>{companyName(activity.companyId)}</TableCell>
                      <TableCell className="whitespace-nowrap text-slate-600">{activity.ip || "—"}</TableCell>
                    <TableCell>{activity.durationMs}</TableCell>
                    <TableCell className="max-w-[320px] break-all text-xs text-slate-500">{activity.userAgent || "—"}</TableCell>
                    </TableRow>
                  ))
                ) : (
                <TableRow><TableCell colSpan={13} className="py-10 text-center text-slate-500">No activity matches these filters.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        )}
      </Card>
    </main>
  );
};

export default ActivityLogs;
