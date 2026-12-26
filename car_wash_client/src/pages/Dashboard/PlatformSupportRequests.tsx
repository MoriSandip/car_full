import { FormEvent, useState } from "react";
import { Ban, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import {
  useCloseMyCompanySupportRequestMutation,
  useCreateCompanySupportRequestMutation,
  useGetMyCompanySupportRequestsQuery,
  useReopenMyCompanySupportRequestMutation,
  type CompanySupportRequestInput,
} from "@/redux/features/settings/settingsApi";

const supportPages: Array<{
  value: CompanySupportRequestInput["requestedPage"];
  label: string;
}> = [
  { value: "societies", label: "Society" },
  { value: "flats", label: "Flat" },
  { value: "cars", label: "Cars" },
  { value: "customers", label: "Customers" },
  { value: "bookings", label: "Bookings" },
  { value: "workers", label: "Workers" },
  { value: "attendancePayroll", label: "Attendance & Payroll" },
  { value: "services", label: "Services & Pricing" },
  { value: "memberships", label: "Memberships" },
  { value: "payments", label: "Payments" },
  { value: "offers", label: "Offers" },
  { value: "reports", label: "Reports" },
  { value: "inventory", label: "Inventory" },
  { value: "support", label: "Complaints & Support" },
  { value: "users", label: "Users" },
  { value: "settings", label: "Settings" },
];

const statusClass: Record<string, string> = {
  OPEN: "bg-sky-100 text-sky-800",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  RESOLVED: "bg-emerald-100 text-emerald-800",
  CLOSED: "bg-slate-100 text-slate-700",
};

const errorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (typeof data === "object" && data !== null && "message" in data) {
      if (typeof data.message === "string") return data.message;
    }
  }
  return error instanceof Error ? error.message : "Support request failed.";
};

const PlatformSupportRequests = () => {
  const { page, setPage, pageSize, sortBy, sortOrder, sortByColumn } =
    useServerTable("createdAt");
  const [requestedPage, setRequestedPage] =
    useState<CompanySupportRequestInput["requestedPage"]>("bookings");
  const [accessLevel, setAccessLevel] =
    useState<CompanySupportRequestInput["accessLevel"]>("VIEW");
  const [description, setDescription] = useState("");
  const requestsQuery = useGetMyCompanySupportRequestsQuery({
    page,
    limit: pageSize,
    sortBy,
    sortOrder,
  });
  const [createRequest, createState] = useCreateCompanySupportRequestMutation();
  const [closeRequest, closeState] = useCloseMyCompanySupportRequestMutation();
  const [reopenRequest, reopenState] =
    useReopenMyCompanySupportRequestMutation();
  const result = requestsQuery.data?.data;
  const pagedResult = result && !Array.isArray(result) ? result : undefined;
  const requests = Array.isArray(result) ? result : result?.items ?? [];

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await createRequest({
        requestedPage,
        accessLevel,
        description: description.trim(),
      }).unwrap();
      setDescription("");
      setPage(1);
      toast.success("Support ticket sent to the Super Admin.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const revoke = async (id: string) => {
    try {
      await closeRequest(id).unwrap();
      setPage(1);
      toast.success("Support access was revoked.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const reopen = async (id: string) => {
    try {
      await reopenRequest(id).unwrap();
      setPage(1);
      toast.success("Support ticket reopened. Super Admin access can start again.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
          Company support
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          Request Super Admin support
        </h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Super Admins cannot access your company pages until you create a
          support ticket. This grants view-only access across the Admin
          dashboard; temporary CRUD, if granted, is limited to the selected
          page and changes only an isolated copy.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>New support ticket</CardTitle>
          <CardDescription>
            You can revoke access at any time by closing an active ticket.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submitRequest} className="grid gap-4 sm:max-w-2xl">
            <div className="grid gap-2">
              <Label htmlFor="support-request-page">Page with the issue</Label>
              <select
                id="support-request-page"
                value={requestedPage}
                onChange={(event) =>
                  setRequestedPage(
                    event.target.value as CompanySupportRequestInput["requestedPage"],
                  )
                }
                className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              >
                {supportPages.map((page) => (
                  <option key={page.value} value={page.value}>
                    {page.label}
                  </option>
                ))}
              </select>
            </div>
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">Access to grant</legend>
              <label className="flex items-start gap-3 rounded-md border p-3">
                <input
                  type="radio"
                  name="support-access"
                  value="VIEW"
                  checked={accessLevel === "VIEW"}
                  onChange={() => setAccessLevel("VIEW")}
                  className="mt-1"
                />
                <span>
                  <span className="block text-sm font-medium">View only</span>
                  <span className="block text-xs text-slate-500">
                    Super Admin can view all Admin pages but cannot create,
                    edit, or delete records.
                  </span>
                </span>
              </label>
              <label className="flex items-start gap-3 rounded-md border p-3">
                <input
                  type="radio"
                  name="support-access"
                  value="EDIT"
                  checked={accessLevel === "EDIT"}
                  onChange={() => setAccessLevel("EDIT")}
                  className="mt-1"
                />
                <span>
                  <span className="block text-sm font-medium">
                    Allow temporary CRUD
                  </span>
                  <span className="block text-xs text-slate-500">
                    CRUD is enabled only on the selected page. Other Admin
                    pages remain view-only; changes use an isolated copy.
                  </span>
                </span>
              </label>
            </fieldset>
            <div className="grid gap-2">
              <Label htmlFor="support-request-description">
                Describe the issue
              </Label>
              <textarea
                id="support-request-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                minLength={10}
                maxLength={2000}
                required
                rows={4}
                className="resize-y rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
            <SupportWriteAction>
              <Button type="submit" disabled={createState.isLoading}>
                {createState.isLoading ? "Sending..." : "Create support ticket"}
              </Button>
            </SupportWriteAction>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Your support tickets</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {requestsQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading tickets...</p>
          ) : requestsQuery.isError ? (
            <p role="alert" className="text-sm text-red-600">
              Could not load your support tickets.
            </p>
          ) : requests.length === 0 ? (
            <p className="text-sm text-slate-500">No support tickets yet.</p>
          ) : (
            <>
            <div className="w-full overflow-x-auto">
            <Table className="w-full min-w-[1100px]">
              <TableHeader>
                <TableRow>
                  <SortableTableHead label="Page" sortKey="requestedPage" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Access" sortKey="accessLevel" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Description" sortKey="description" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Status" sortKey="status" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <SortableTableHead label="Created" sortKey="createdAt" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
            {requests.map((request) => {
              const isActive =
                request.status === "OPEN" || request.status === "IN_PROGRESS";
              const pageLabel =
                supportPages.find(
                  ({ value }) => value === request.requestedPage,
                )?.label ?? request.requestedPage;
              return (
                <TableRow key={request._id} className="align-top">
                  <TableCell className="font-medium">{pageLabel}</TableCell>
                  <TableCell>{request.accessLevel === "EDIT" ? "Temporary CRUD" : "View only"}</TableCell>
                  <TableCell className="max-w-[460px] whitespace-pre-wrap">{request.description}</TableCell>
                  <TableCell>
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass[request.status]}`}>
                      {request.status.replace("_", " ")}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{new Date(request.createdAt).toLocaleString()}</TableCell>
                  <TableCell className="text-right">
                    {isActive ? (
                      <SupportWriteAction>
                        <IconActionButton
                          label={`Revoke access for ${pageLabel} request`}
                          disabled={closeState.isLoading}
                          onClick={() => void revoke(request._id)}
                        >
                          <Ban className="h-4 w-4" />
                        </IconActionButton>
                      </SupportWriteAction>
                    ) : request.status === "RESOLVED" ||
                      request.status === "CLOSED" ? (
                      <IconActionButton
                        label={`Reopen ${pageLabel} support request`}
                        disabled={reopenState.isLoading}
                        onClick={() => void reopen(request._id)}
                      >
                        <RotateCcw className="h-4 w-4" />
                      </IconActionButton>
                    ) : "—"}
                  </TableCell>
                </TableRow>
              );
            })}
              </TableBody>
            </Table>
            </div>
            <ListPagination page={page} totalPages={pagedResult?.pages ?? 1}
              totalItems={pagedResult?.total ?? requests.length} pageSize={pageSize}
              isLoading={requestsQuery.isFetching} itemLabel="support tickets"
              onPageChange={setPage} />
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
};

export default PlatformSupportRequests;
