import { useState } from "react";
import { Building2, ClipboardList, FileText, ListChecks, RefreshCw, ScrollText } from "lucide-react";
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
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";
import SuperAdminMetrics from "./SuperAdminMetrics";

const companyName = (company?: string | { _id: string; name: string }) =>
  typeof company === "object" && company ? company.name : "Platform";

const AuditHistoryPage = () => {
  const { page, setPage, pageSize, sortBy, sortOrder, sortByColumn } =
    useServerTable("createdAt");
  const [companyId, setCompanyId] = useState("");
  const companiesQuery = useGetCompaniesQuery();
  const logsQuery = useGetAdminAuditLogsQuery({
    page,
    limit: pageSize,
    sortBy,
    sortOrder,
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
          { label: "Companies", value: companiesQuery.data?.data?.length ?? 0, detail: "Available to filter", Icon: Building2 },
          { label: "Page size", value: 25, detail: "Events per request", Icon: ClipboardList },
        ]}
      />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ScrollText className="h-5 w-5 text-primary" />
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
            <div className="w-full overflow-x-auto">
            <Table className="w-full min-w-[1050px]">
              <TableHeader>
                <TableRow>
                  <SortableTableHead label="Time" sortKey="createdAt" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Actor email" sortKey="actorEmail" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Actor role" sortKey="actorRole" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Action" sortKey="action" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Target type" sortKey="targetType" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Target ID" sortKey="targetId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Company" sortKey="companyId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logsQuery.isLoading ? (
                  <TableRow><TableCell colSpan={8} className="py-10 text-center text-slate-500">Loading audit history...</TableCell></TableRow>
                ) : logs.length ? (
                  logs.map((log) => (
                    <TableRow key={log._id} className="align-top">
                      <TableCell className="whitespace-nowrap text-slate-600">
                        {new Date(log.createdAt).toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell className="font-medium text-slate-900">{log.actorEmail || "System"}</TableCell>
                      <TableCell>{log.actorRole.replace("_", " ")}</TableCell>
                      <TableCell className="font-semibold text-slate-800">{log.action}</TableCell>
                      <TableCell>{log.targetType}</TableCell>
                      <TableCell className="font-mono text-xs text-slate-500">{log.targetId || "—"}</TableCell>
                      <TableCell>{companyName(log.companyId)}</TableCell>
                      <TableCell className="max-w-sm">
                        <pre className="max-h-24 overflow-auto whitespace-pre-wrap break-words text-xs text-slate-600">
                          {log.details ? JSON.stringify(log.details) : "—"}
                        </pre>
                      </TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow><TableCell colSpan={8} className="py-10 text-center text-slate-500">No audit events found.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
            </div>
          </CardContent>
        )}

        <CardContent className="border-t py-3">
          <ListPagination page={page} totalPages={pageCount} totalItems={audit?.total ?? 0}
            pageSize={pageSize} isLoading={logsQuery.isFetching} itemLabel="audit events"
            onPageChange={setPage} />
        </CardContent>
      </Card>
    </main>
  );
};

export default AuditHistoryPage;
