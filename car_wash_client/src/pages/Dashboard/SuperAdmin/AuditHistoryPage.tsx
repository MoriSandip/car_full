import { useState } from "react";
import { Building2, ChevronLeft, ChevronRight, ClipboardList, FileText, ListChecks, RefreshCw, ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useGetAdminAuditLogsQuery, useGetCompaniesQuery } from "@/redux/features/settings/settingsApi";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";
import SuperAdminMetrics from "./SuperAdminMetrics";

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
  const selectedCompanyName =
    (companiesQuery.data?.data ?? []).find(({ _id }) => _id === companyId)?.name ??
    "All companies";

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

      <SuperAdminMetrics
        metrics={[
          { label: "Audit events", value: audit?.total ?? 0, detail: "Matching filter", Icon: ScrollText },
          { label: "Rows displayed", value: logs.length, detail: "Current page", Icon: ListChecks },
          { label: "Page", value: `${page} / ${pageCount}`, detail: "Audit history", Icon: FileText },
          { label: "Company scope", value: selectedCompanyName, detail: "Selected filter", Icon: Building2 },
          { label: "Companies", value: companiesQuery.data?.data.length ?? 0, detail: "Available to filter", Icon: Building2 },
          { label: "Page size", value: 25, detail: "Events per request", Icon: ClipboardList },
        ]}
      />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ScrollText className="h-5 w-5 text-sky-700" />
            <div>
              <CardTitle>Audit events</CardTitle>
              <CardDescription>
                {(audit?.total ?? 0).toLocaleString()} recorded events
              </CardDescription>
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
        </CardHeader>

        {logsQuery.isError ? (
          <CardContent role="alert" className="text-sm text-red-700">
            Could not load audit history. Refresh or try again.
          </CardContent>
        ) : (
          <CardContent>
            <Table className="min-w-[950px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logsQuery.isLoading ? (
                  <TableRow><TableCell colSpan={6} className="py-10 text-center text-slate-500">Loading audit history...</TableCell></TableRow>
                ) : logs.length ? (
                  logs.map((log) => (
                    <TableRow key={log._id} className="align-top">
                      <TableCell className="whitespace-nowrap text-slate-600">
                        {new Date(log.createdAt).toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-slate-900">{log.actorEmail || "System"}</p>
                        <p className="text-xs text-slate-500">{log.actorRole.replace("_", " ")}</p>
                      </TableCell>
                      <TableCell className="font-semibold text-slate-800">{log.action}</TableCell>
                      <TableCell>
                        <p>{log.targetType}</p>
                        {log.targetId ? <p className="font-mono text-xs text-slate-500">{log.targetId}</p> : null}
                      </TableCell>
                      <TableCell>{companyName(log.companyId)}</TableCell>
                      <TableCell className="max-w-sm">
                        <pre className="max-h-24 overflow-auto whitespace-pre-wrap break-words text-xs text-slate-600">
                          {log.details ? JSON.stringify(log.details) : "—"}
                        </pre>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow><TableCell colSpan={6} className="py-10 text-center text-slate-500">No audit events found.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        )}

        <CardContent className="flex items-center justify-end gap-3 border-t py-3">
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
        </CardContent>
      </Card>
    </main>
  );
};

export default AuditHistoryPage;
