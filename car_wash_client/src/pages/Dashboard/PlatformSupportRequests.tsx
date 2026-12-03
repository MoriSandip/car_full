import { FormEvent, useState } from "react";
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
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import {
  useCloseMyCompanySupportRequestMutation,
  useCreateCompanySupportRequestMutation,
  useGetMyCompanySupportRequestsQuery,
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
  const [requestedPage, setRequestedPage] =
    useState<CompanySupportRequestInput["requestedPage"]>("bookings");
  const [accessLevel, setAccessLevel] =
    useState<CompanySupportRequestInput["accessLevel"]>("VIEW");
  const [description, setDescription] = useState("");
  const requestsQuery = useGetMyCompanySupportRequestsQuery();
  const [createRequest, createState] = useCreateCompanySupportRequestMutation();
  const [closeRequest, closeState] = useCloseMyCompanySupportRequestMutation();
  const requests = requestsQuery.data?.data ?? [];

  const submitRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await createRequest({
        requestedPage,
        accessLevel,
        description: description.trim(),
      }).unwrap();
      setDescription("");
      toast.success("Support ticket sent to the Super Admin.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const revoke = async (id: string) => {
    try {
      await closeRequest(id).unwrap();
      toast.success("Support access was revoked.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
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
            requests.map((request) => {
              const isActive =
                request.status === "OPEN" || request.status === "IN_PROGRESS";
              const pageLabel =
                supportPages.find(
                  ({ value }) => value === request.requestedPage,
                )?.label ?? request.requestedPage;
              return (
                <article
                  key={request._id}
                  className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4"
                >
                  <div className="space-y-2">
                    <p className="font-semibold text-slate-900">{pageLabel}</p>
                    <p className="text-sm text-slate-600">
                      {request.accessLevel === "EDIT"
                        ? `View all pages; temporary CRUD on ${pageLabel}`
                        : "View-only access across Admin pages"}
                    </p>
                    <p className="whitespace-pre-wrap text-sm text-slate-700">
                      {request.description}
                    </p>
                    <span
                      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass[request.status]}`}
                    >
                      {request.status.replace("_", " ")}
                    </span>
                  </div>
                  {isActive ? (
                    <SupportWriteAction>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={closeState.isLoading}
                        onClick={() => void revoke(request._id)}
                      >
                        Revoke access
                      </Button>
                    </SupportWriteAction>
                  ) : null}
                </article>
              );
            })
          )}
        </CardContent>
      </Card>
    </main>
  );
};

export default PlatformSupportRequests;
