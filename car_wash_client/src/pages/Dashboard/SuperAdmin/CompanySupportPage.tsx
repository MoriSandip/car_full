import { CheckCircle2, Clock3, Pencil, ShieldCheck, TicketCheck } from "lucide-react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  typeof request.companyId === "string" ? "" : request.companyId.email ?? "";

const requesterName = (request: CompanySupportRequest) =>
  typeof request.openedBy === "string"
    ? "Company Admin"
    : request.openedBy.name ?? "Company Admin";

const supportPagePath: Record<
  CompanySupportRequest["requestedPage"],
  string
> = {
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
  const requestsQuery = useGetCompanySupportRequestsQuery();
  const [startSession, startState] = useStartCompanySupportSessionMutation();
  const [resolveRequest, resolveState] =
    useResolveCompanySupportRequestMutation();
  const requests = requestsQuery.data?.data ?? [];
  const activeRequests = requests.filter(
    ({ status }) => status === "OPEN" || status === "IN_PROGRESS",
  );
  const openRequests = requests.filter(({ status }) => status === "OPEN");
  const inProgressRequests = requests.filter(
    ({ status }) => status === "IN_PROGRESS",
  );
  const resolvedRequests = requests.filter(({ status }) => status === "RESOLVED");
  const closedRequests = requests.filter(({ status }) => status === "CLOSED");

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
          { label: "Active requests", value: activeRequests.length, detail: "Open or in progress", Icon: TicketCheck },
          { label: "Open", value: openRequests.length, detail: "Awaiting support", Icon: Clock3 },
          { label: "In progress", value: inProgressRequests.length, detail: "Support started", Icon: ShieldCheck },
          { label: "Resolved", value: resolvedRequests.length, detail: "Access revoked", Icon: CheckCircle2 },
          { label: "Closed", value: closedRequests.length, detail: "Completed requests", Icon: CheckCircle2 },
          { label: "Edit access", value: requests.filter(({ accessLevel }) => accessLevel === "EDIT").length, detail: "View and edit grants", Icon: Pencil },
        ]}
      />
      <Card>
        <CardHeader>
          <CardTitle>Active requests ({activeRequests.length})</CardTitle>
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
            requests.map((request) => {
              const isActive =
                request.status === "OPEN" || request.status === "IN_PROGRESS";
              return (
                <article
                  key={request._id}
                  className="rounded-lg border p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div>
                        <h2 className="font-semibold text-slate-900">
                          {companyName(request)}
                        </h2>
                        {companyEmail(request) ? (
                          <p className="text-xs text-slate-500">
                            {companyEmail(request)}
                          </p>
                        ) : null}
                      </div>
                      <p className="text-sm text-slate-700">
                        <strong>Page:</strong> {request.requestedPage} ·{" "}
                        <strong>Access:</strong>{" "}
                        {request.accessLevel === "EDIT"
                          ? `View all pages; CRUD on ${request.requestedPage}`
                          : "View-only across Admin pages"}
                      </p>
                      <p className="text-sm text-slate-700">
                        <strong>Requested by:</strong> {requesterName(request)}
                      </p>
                      <p className="max-w-3xl whitespace-pre-wrap text-sm text-slate-600">
                        {request.description}
                      </p>
                      <p className="text-xs text-slate-500">
                        {request.status.replace("_", " ")} ·{" "}
                        {new Date(request.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {isActive ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          disabled={startState.isLoading}
                          onClick={() => void openSupportSession(request)}
                        >
                          Start permitted support
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={resolveState.isLoading}
                          onClick={() => void resolve(request)}
                        >
                          Resolve & revoke
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })
          )}
        </CardContent>
      </Card>
    </main>
  );
};

export default CompanySupportPage;
