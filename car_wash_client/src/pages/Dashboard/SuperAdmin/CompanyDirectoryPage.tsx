import { useState, type ReactNode } from "react";
import { Building2, CircleCheck, CircleX, CreditCard, Pencil, Search, TriangleAlert, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import IconActionButton from "@/components/IconActionButton";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import ListPagination from "@/components/ListPagination";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useGetCompaniesQuery,
  type Company,
} from "@/redux/features/settings/settingsApi";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";
import SuperAdminMetrics from "./SuperAdminMetrics";

export const CompanyDirectoryPage = ({
  title,
  description,
  sectionTitle,
  emptyMessage,
  children,
}: {
  title: string;
  description: string;
  sectionTitle: string;
  emptyMessage: string;
  children: (company: Company) => ReactNode;
}) => {
  const [search, setSearch] = useState("");
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const table = useServerTable("name");
  const metricsQuery = useGetCompaniesQuery();
  const query = useGetCompaniesQuery({
    page: table.page,
    limit: table.pageSize,
    sortBy: table.sortBy,
    sortOrder: table.sortOrder,
    search: search.trim() || undefined,
    excludeDefault: true,
  });
  const companies = (metricsQuery.data?.data ?? []).filter(
    (company) => !company.isDefault,
  );
  const listedCompanies = (query.data?.data ?? []).filter(
    (company) => !company.isDefault,
  );
  const total = query.data?.meta?.total ?? listedCompanies.length;
  const totalPages = Math.max(1, Math.ceil(total / table.pageSize));
  const activeCompanies = companies.filter(({ status }) => status === "ACTIVE");
  const activeSubscriptions = companies.filter(
    ({ subscriptionStatus }) => subscriptionStatus === "ACTIVE",
  );
  const unassignedSubscriptions = companies.filter(
    ({ subscriptionStatus }) =>
      !subscriptionStatus || subscriptionStatus === "UNASSIGNED",
  );
  const attentionRequired = companies.filter(({ subscriptionStatus }) =>
    ["PAST_DUE", "SUSPENDED", "CANCELLED"].includes(
      String(subscriptionStatus ?? ""),
    ),
  );

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <SuperAdminPageHeader title={title} description={description} />
      <SuperAdminMetrics
        metrics={[
          { label: "Companies", value: companies.length, detail: "Workspaces listed", Icon: Building2 },
          { label: "Active", value: activeCompanies.length, detail: "Operational", Icon: CircleCheck },
          { label: "Inactive", value: companies.length - activeCompanies.length, detail: "Not available", Icon: CircleX },
          { label: "Subscribed", value: activeSubscriptions.length, detail: "Active plans", Icon: CreditCard },
          { label: "Needs attention", value: attentionRequired.length, detail: "Subscription status", Icon: TriangleAlert },
          { label: "No plan", value: unassignedSubscriptions.length, detail: "Not assigned a subscription", Icon: Users },
        ]}
      />
      <Card>
        <CardHeader>
          <CollapsibleFilterPanel
            className="w-full"
            title={
              <div>
                <CardTitle>{sectionTitle}</CardTitle>
                <CardDescription>
                  {query.data?.meta?.total ?? companies.length} {((query.data?.meta?.total ?? companies.length) === 1) ? "company" : "companies"}
                </CardDescription>
              </div>
            }
            hasActiveFilters={Boolean(search.trim())}
          >
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  table.setPage(1);
                }}
                placeholder="Search companies"
                className="pl-9"
              />
            </div>
          </CollapsibleFilterPanel>
        </CardHeader>
        <CardContent>
          {query.isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading companies...</p>
          ) : query.isError ? (
            <div className="space-y-3 py-8 text-center">
              <p role="alert" className="text-sm text-red-600">
                Could not load companies.
              </p>
              <Button type="button" variant="outline" onClick={() => void query.refetch()}>
                Retry
              </Button>
            </div>
          ) : listedCompanies.length ? (
            <div className="overflow-x-auto rounded-md border">
              <Table className="min-w-[760px]">
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Company" sortKey="name" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Email" sortKey="email" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="City" sortKey="city" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="State" sortKey="state" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Status" sortKey="status" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listedCompanies.map((company) => (
                    <TableRow key={company._id}>
                      <TableCell className="font-medium text-slate-900">{company.name}</TableCell>
                      <TableCell>{company.email}</TableCell>
                      <TableCell>{company.city || "—"}</TableCell>
                      <TableCell>{company.state || "—"}</TableCell>
                      <TableCell>{company.status}</TableCell>
                      <TableCell className="text-right">
                        <IconActionButton
                          label={`Manage ${company.name}`}
                          onClick={() => setSelectedCompany(company)}
                        >
                          <Pencil className="h-4 w-4" />
                        </IconActionButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <ListPagination
                page={table.page}
                totalPages={totalPages}
                totalItems={total}
                pageSize={table.pageSize}
                itemLabel="companies"
                onPageChange={table.setPage}
              />
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-slate-500">
              {search ? "No companies match your search." : emptyMessage}
            </p>
          )}
        </CardContent>
      </Card>
      <Dialog
        open={Boolean(selectedCompany)}
        onOpenChange={(open) => {
          if (!open) setSelectedCompany(null);
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{selectedCompany?.name}</DialogTitle>
            <DialogDescription>
              {sectionTitle} for this company workspace.
            </DialogDescription>
          </DialogHeader>
          {selectedCompany ? children(selectedCompany) : null}
        </DialogContent>
      </Dialog>
    </main>
  );
};
