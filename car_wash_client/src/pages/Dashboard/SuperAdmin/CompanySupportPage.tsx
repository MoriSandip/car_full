import { CheckCircle2, Clock3, Pencil, Play, ShieldCheck, TicketCheck } from "lucide-react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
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
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import {
  settingsApi,
  useGetCompanySupportRequestsQuery,
  useResolveCompanySupportRequestMutation,
  useStartCompanySupportSessionMutation,
  type CompanySupportRequest,
} from "@/redux/features/settings/settingsApi";
import { baseApi, SUPPORT_SESSION_STORAGE_KEY } from "@/redux/api/baseApi";
import type { AppDispatch } from "@/redux/store";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";
import SuperAdminMetrics from "./SuperAdminMetrics";

const companyName = (request: CompanySupportRequest) =>
  typeof request.companyId === "string"
    ? "Company"
    : request.companyId.name ?? "Company";

const companyEmail = (request: CompanySupportRequest) =>
  typeof request.companyId === "string" ? "—" : request.companyId.email ?? "—";

const requesterName = (request: CompanySupportRequest) =>
  typeof request.openedBy === "string"
    ? "Company Admin"
    : request.openedBy.name ?? "Company Admin";

const requesterEmail = (request: CompanySupportRequest) =>
  typeof request.openedBy === "string" ? "—" : request.openedBy.email ?? "—";

const supportPagePath: Record<CompanySupportRequest["requestedPage"], string> = {
  societies: "/dashboard/society",
  flats: "/dashboard/flat",
  cars: "/dashboard/car",
  customers: "/dashboard/customers",
  bookings: "/dashboard/bookingsNew",
  workers: "/dashboard/workers",
  attendancePayroll: "/dashboard/leave-payroll",
  services: "/dashboard/wash-services",
  memberships: "/dashboard/memberships",
  payments: "/dashboard/payments",
  offers: "/dashboard/offers",
  announcements: "/dashboard/announcements",
  reports: "/dashboard/reports",
  inventory: "/dashboard/inventory",
  support: "/dashboard/support",
  users: "/dashboard/allUser",
  settings: "/dashboard/settings",
};

const errorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (typeof data === "object" && data !== null && "message" in data) {
      if (typeof data.message === "string") return data.message;
    }
  }
  return error instanceof Error ? error.message : "Support operation failed.";
};

const CompanySupportPage = () => {
  const dispatch = useDispatch<AppDispatch>();
  const navigate = useNavigate();
  const { page, setPage, pageSize, sortBy, sortOrder, sortByColumn } =
    useServerTable("createdAt");
  const requestsQuery = useGetCompanySupportRequestsQuery({
    page,
    limit: pageSize,
    sortBy,
    sortOrder,
  });
  const [startSession, startState] = useStartCompanySupportSessionMutation();
  const [resolveRequest, resolveState] =
    useResolveCompanySupportRequestMutation();
  const result = requestsQuery.data?.data;
  const pagedResult = result && !Array.isArray(result) ? result : undefined;
  const requests = Array.isArray(result) ? result : result?.items ?? [];
  const openCount = pagedResult?.counts.OPEN ??
    requests.filter(({ status }) => status === "OPEN").length;
  const inProgressCount = pagedResult?.counts.IN_PROGRESS ??
    requests.filter(({ status }) => status === "IN_PROGRESS").length;

  const openSupportSession = async (request: CompanySupportRequest) => {
    try {
      const response = await startSession(request._id).unwrap();
      window.sessionStorage.setItem(
        SUPPORT_SESSION_STORAGE_KEY,
        response.data.token,
      );
      dispatch(baseApi.util.resetApiState());
      const accessResponse = await dispatch(
        settingsApi.endpoints.getMyAdminAccess.initiate(undefined, {
          forceRefetch: true,
          subscribe: false,
        }),
      ).unwrap();
      toast.success(
        `Opening ${request.requestedPage} in ${
          accessResponse.data.supportEditAllowed ? "CRUD" : "view-only"
        } mode.`,
      );
      navigate(supportPagePath[request.requestedPage]);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const resolve = async (request: CompanySupportRequest) => {
    try {
      await resolveRequest(request._id).unwrap();
      setPage(1);
      toast.success("Support ticket resolved and access revoked.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <SuperAdminPageHeader
        title="Company support requests"
        description="A company Admin must open a ticket and grant page access before its data is available here."
      />
      <SuperAdminMetrics
        metrics={[
          { label: "Active requests", value: openCount + inProgressCount, detail: "Open or in progress", Icon: TicketCheck },
          { label: "Open", value: openCount, detail: "Awaiting support", Icon: Clock3 },
          { label: "In progress", value: inProgressCount, detail: "Support started", Icon: ShieldCheck },
          { label: "Resolved", value: pagedResult?.counts.RESOLVED ?? 0, detail: "Access revoked", Icon: CheckCircle2 },
          { label: "Closed", value: pagedResult?.counts.CLOSED ?? 0, detail: "Completed requests", Icon: CheckCircle2 },
          { label: "Edit access", value: requests.filter(({ accessLevel }) => accessLevel === "EDIT").length, detail: "Current page", Icon: Pencil },
        ]}
      />
      <Card>
        <CardHeader>
          <CardTitle>Company requests ({pagedResult?.total ?? requests.length})</CardTitle>
          <CardDescription>
            Access is restricted to the requested page. View-only tickets block
            all writes; edit access uses a temporary isolated data copy.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {requestsQuery.isLoading ? (
            <p className="py-6 text-sm text-slate-500">
              Loading support requests...
            </p>
          ) : requestsQuery.isError ? (
            <p role="alert" className="py-6 text-sm text-red-600">
              Could not load support requests.
            </p>
          ) : requests.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">
              No company Admin has requested support.
            </p>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <Table className="w-full min-w-[1600px]">
                  <TableHeader>
                    <TableRow>
                      <SortableTableHead label="Company" sortKey="companyId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Company email" sortKey="companyId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Page" sortKey="requestedPage" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Access" sortKey="accessLevel" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Requested by" sortKey="openedBy" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <SortableTableHead label="Requester email" sortKey="openedBy" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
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
                      return (
                        <TableRow key={request._id} className="align-top">
                          <TableCell className="font-medium">{companyName(request)}</TableCell>
                          <TableCell>{companyEmail(request)}</TableCell>
                          <TableCell>{request.requestedPage}</TableCell>
                          <TableCell>{request.accessLevel === "EDIT" ? "Temporary CRUD" : "View only"}</TableCell>
                          <TableCell>{requesterName(request)}</TableCell>
                          <TableCell>{requesterEmail(request)}</TableCell>
                          <TableCell className="max-w-[360px] whitespace-pre-wrap">{request.description}</TableCell>
                          <TableCell>{request.status.replace("_", " ")}</TableCell>
                          <TableCell className="whitespace-nowrap">{new Date(request.createdAt).toLocaleString()}</TableCell>
                          <TableCell>
                            {isActive ? (
                              <div className="flex justify-end gap-1">
                                <IconActionButton
                                  label={`Start or re-enter permitted support for ${companyName(request)}`}
                                  disabled={startState.isLoading}
                                  onClick={() => void openSupportSession(request)}
                                >
                                  <Play className="h-4 w-4" />
                                </IconActionButton>
                                <IconActionButton
                                  label={`Resolve and revoke ${companyName(request)} request`}
                                  disabled={resolveState.isLoading}
                                  onClick={() => void resolve(request)}
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                </IconActionButton>
                              </div>
                            ) : "—"}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              <ListPagination
                page={page}
                totalPages={pagedResult?.pages ?? 1}
                totalItems={pagedResult?.total ?? requests.length}
                pageSize={pageSize}
                isLoading={requestsQuery.isFetching}
                itemLabel="support requests"
                onPageChange={setPage}
              />
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
};

export default CompanySupportPage;
