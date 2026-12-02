import { useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGetAdminAuditLogsQuery, useGetCompaniesQuery } from "@/redux/features/settings/settingsApi";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";

const companyName = (company?: string | { _id: string; name: string }) =>
  typeof company === "object" && company ? company.name : "Platform";

const AuditHistoryPage = () => {
  const [page, setPage] = useState(1);
  const [companyId, setCompanyId] = useState("");
  const companiesQuery = useGetCompaniesQuery();
  const logsQuery = useGetAdminAuditLogsQuery({
    page,
    limit: 25,
    ...(companyId ? { companyId } : {}),
  });
  const audit = logsQuery.data?.data;
  const logs = audit?.items ?? [];
  const pageCount = audit?.pages ?? 1;

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <SuperAdminPageHeader
        title="Super Admin audit history"
        description="Review administrative changes, company management actions and platform access events."
        actions={
          <Button variant="outline" onClick={() => void logsQuery.refetch()}
            disabled={logsQuery.isFetching}>
            <RefreshCw className={`mr-2 h-4 w-4 ${logsQuery.isFetching ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        }
      />

      <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b px-4 py-4">
          <div className="flex items-center gap-3">
            <ScrollText className="h-5 w-5 text-sky-700" />
            <div>
              <h2 className="font-semibold text-slate-900">Audit events</h2>
              <p className="text-sm text-slate-500">
                {(audit?.total ?? 0).toLocaleString()} recorded events
              </p>
            </div>
          </div>
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Company
            <select value={companyId} disabled={companiesQuery.isLoading || companiesQuery.isError}
              onChange={(event) => {
                setCompanyId(event.target.value);
                setPage(1);
              }}
              className="h-10 min-w-56 rounded-md border border-input bg-background px-3 font-normal">
              <option value="">All platform events</option>
              {(companiesQuery.data?.data ?? []).map((company) => (
                <option key={company._id} value={company._id}>{company.name}</option>
              ))}
            </select>
          </label>
        </div>

        {logsQuery.isError ? (
          <p role="alert" className="p-6 text-sm text-red-700">
            Could not load audit history. Refresh or try again.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Target</th>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logsQuery.isLoading ? (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Loading audit history...</td></tr>
                ) : logs.length ? (
                  logs.map((log) => (
                    <tr key={log._id} className="align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                        {new Date(log.createdAt).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{log.actorEmail || "System"}</p>
                        <p className="text-xs text-slate-500">{log.actorRole.replace("_", " ")}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-800">{log.action}</td>
                      <td className="px-4 py-3">
                        <p>{log.targetType}</p>
                        {log.targetId ? <p className="font-mono text-xs text-slate-500">{log.targetId}</p> : null}
                      </td>
                      <td className="px-4 py-3">{companyName(log.companyId)}</td>
                      <td className="max-w-sm px-4 py-3">
                        <pre className="max-h-24 overflow-auto whitespace-pre-wrap break-words text-xs text-slate-600">
                          {log.details ? JSON.stringify(log.details) : "—"}
                        </pre>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No audit events found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 border-t px-4 py-3">
          <Button variant="outline" size="icon" aria-label="Previous page"
            disabled={page <= 1 || logsQuery.isFetching}
            onClick={() => setPage((current) => Math.max(1, current - 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-24 text-center text-sm text-slate-600">
            Page {page} of {pageCount}
          </span>
          <Button variant="outline" size="icon" aria-label="Next page"
            disabled={page >= pageCount || logsQuery.isFetching}
            onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </section>
    </main>
  );
};

export default AuditHistoryPage;
