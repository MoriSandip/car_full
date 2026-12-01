import { FormEvent, useState } from "react";
import {
  Activity,
  Banknote,
  Building2,
  CalendarDays,
  CheckCircle2,
  Circle,
  KeyRound,
  Power,
  ScrollText,
  ShieldCheck,
  UserPlus,
  Users,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useCreateUserMutation } from "@/redux/features/auth/authApi";
import {
  useCreateCompanyMutation,
  useGetAdminAuditLogsQuery,
  useGetAdminAccountsQuery,
  useGetAdminRolesQuery,
  useGetCompaniesQuery,
  useGetMyAdminAccessQuery,
  useGetPlatformOverviewQuery,
  useRequestAdminPasswordResetMutation,
  useUpdateAdminStatusMutation,
  useUpdateCompanyStatusMutation,
  type AdminAccount,
  type CompanyInput,
} from "@/redux/features/settings/settingsApi";
import SaasAdminPanels from "./SaasAdminPanels";

const getErrorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (typeof data === "object" && data !== null && "message" in data) {
      if (typeof data.message === "string") return data.message;
    }
  }
  return error instanceof Error ? error.message : "The request failed.";
};

const MetricCard = ({
  label,
  value,
  detail,
  Icon,
}: {
  label: string;
  value: string | number;
  detail: string;
  Icon: LucideIcon;
}) => (
  <Card>
    <CardContent className="flex items-start justify-between gap-4 p-5">
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
        <p className="mt-1 text-xs text-slate-500">{detail}</p>
      </div>
      <Icon className="h-5 w-5 shrink-0 text-violet-700" />
    </CardContent>
  </Card>
);

const SuperAdmin = () => {
  const accessQuery = useGetMyAdminAccessQuery();
  const access = accessQuery.data?.data;
  const [auditPage, setAuditPage] = useState(1);
  const companiesQuery = useGetCompaniesQuery(undefined, {
    skip: !access?.isSuperAdmin,
  });
  const rolesQuery = useGetAdminRolesQuery(undefined, {
    skip: !access?.isSuperAdmin,
  });
  const adminsQuery = useGetAdminAccountsQuery(undefined, {
    skip: !access?.isSuperAdmin,
  });
  const overviewQuery = useGetPlatformOverviewQuery(undefined, {
    skip: !access?.isSuperAdmin,
  });
  const auditLogsQuery = useGetAdminAuditLogsQuery(
    { page: auditPage, limit: 20 },
    { skip: !access?.isSuperAdmin },
  );
  const [createCompany, createCompanyState] = useCreateCompanyMutation();
  const [createUser, createUserState] = useCreateUserMutation();
  const [updateCompanyStatus] = useUpdateCompanyStatusMutation();
  const [updateAdminStatus, updateAdminStatusState] =
    useUpdateAdminStatusMutation();
  const [requestAdminPasswordReset, requestAdminPasswordResetState] =
    useRequestAdminPasswordResetMutation();

  const [companyForm, setCompanyForm] = useState<CompanyInput>({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
  });
  const [adminForm, setAdminForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    companyId: "",
    adminRoleId: "",
  });

  const companies = companiesQuery.data?.data ?? [];
  const roles = (rolesQuery.data?.data ?? []).filter((role) => role.isActive);
  const admins = adminsQuery.data?.data ?? [];
  const overview = overviewQuery.data?.data;
  const auditLogs = auditLogsQuery.data?.data?.items ?? [];
  const auditPageCount = auditLogsQuery.data?.data?.pages ?? 1;

  const submitCompany = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await createCompany({
        ...companyForm,
        name: companyForm.name.trim(),
        email: companyForm.email.trim().toLowerCase(),
        phone: companyForm.phone.trim(),
        address: companyForm.address.trim(),
        city: companyForm.city.trim(),
        state: companyForm.state?.trim(),
        pincode: companyForm.pincode?.trim(),
      }).unwrap();
      setCompanyForm({
        name: "",
        email: "",
        phone: "",
        address: "",
        city: "",
        state: "",
        pincode: "",
      });
      toast.success("Company registered.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const submitAdmin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await createUser({
        name: adminForm.name.trim(),
        email: adminForm.email.trim().toLowerCase(),
        phone: adminForm.phone.trim(),
        password: adminForm.password,
        imageUrl: "",
        role: "admin",
        companyId: adminForm.companyId,
        adminRoleId: adminForm.adminRoleId,
      }).unwrap();
      setAdminForm({
        name: "",
        email: "",
        phone: "",
        password: "",
        companyId: "",
        adminRoleId: "",
      });
      toast.success("Company administrator created with the selected access role.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const changeCompanyStatus = async (
    companyId: string,
    status: "ACTIVE" | "INACTIVE",
  ) => {
    try {
      await updateCompanyStatus({ id: companyId, status }).unwrap();
      toast.success(`Company ${status === "ACTIVE" ? "activated" : "deactivated"}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const changeAdminStatus = async (admin: AdminAccount) => {
    const disabled = ["blocked", "block"].includes(admin.userStatus);
    const status = disabled ? "ACTIVE" : "INACTIVE";
    const action = disabled ? "enable" : "disable";
    if (!window.confirm(`${action[0].toUpperCase()}${action.slice(1)} ${admin.email}?`)) {
      return;
    }
    try {
      await updateAdminStatus({ id: admin._id, status }).unwrap();
      toast.success(`Administrator ${disabled ? "enabled" : "disabled"}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const sendAdminPasswordReset = async (admin: AdminAccount) => {
    if (!window.confirm(`Send a password reset email to ${admin.email}?`)) {
      return;
    }
    try {
      await requestAdminPasswordReset(admin._id).unwrap();
      toast.success("Password reset email requested.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  if (accessQuery.isLoading) {
    return <div className="p-8 text-sm text-slate-500">Loading Super Admin access...</div>;
  }
  if (accessQuery.isError || !access?.isSuperAdmin) {
    return (
      <div className="p-8 text-sm text-red-600">
        This page is available to Super Admins only.
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-8">
      <div>
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-violet-700" />
          <h1 className="text-2xl font-bold text-slate-900">Super Admin</h1>
          <Badge className="bg-violet-700">Platform access</Badge>
        </div>
        <p className="mt-2 text-sm text-slate-600">
          Register companies, create company administrators, and control their
          access to this workspace.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/dashboard/settings">Manage roles and permissions</Link>
        </Button>
      </div>

      <section aria-label="Platform overview">
        <div className="mb-3 flex items-center gap-2">
          <Activity className="h-5 w-5 text-violet-700" />
          <h2 className="text-lg font-semibold text-slate-900">Platform overview</h2>
        </div>
        {overviewQuery.isLoading ? (
          <p className="text-sm text-slate-500">Loading platform metrics...</p>
        ) : overviewQuery.isError || !overview ? (
          <p className="text-sm text-red-600">Could not load platform metrics.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <MetricCard
              label="Companies"
              value={overview.metrics.totalCompanies}
              detail={`${overview.metrics.activeCompanies} active`}
              Icon={Building2}
            />
            <MetricCard
              label="Bookings"
              value={overview.metrics.bookings}
              detail="All recorded bookings"
              Icon={CalendarDays}
            />
            <MetricCard
              label="Customers"
              value={overview.metrics.customers}
              detail="Across all companies"
              Icon={Users}
            />
            <MetricCard
              label="Active workers"
              value={overview.metrics.activeWorkers}
              detail="Currently active"
              Icon={UserRound}
            />
            <MetricCard
              label="Paid revenue"
              value={new Intl.NumberFormat("en-IN", {
                style: "currency",
                currency: overview.metrics.currency || "INR",
                maximumFractionDigits: 0,
              }).format(overview.metrics.paidRevenue)}
              detail="Successful payments"
              Icon={Banknote}
            />
          </div>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5" />
              Register a company
            </CardTitle>
            <CardDescription>
              Every new company gets an isolated operational workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitCompany} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="company-name">Company name</Label>
                <Input
                  id="company-name"
                  value={companyForm.name}
                  maxLength={120}
                  onChange={(event) =>
                    setCompanyForm({ ...companyForm, name: event.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-email">Business email</Label>
                <Input
                  id="company-email"
                  type="email"
                  value={companyForm.email}
                  maxLength={254}
                  onChange={(event) =>
                    setCompanyForm({ ...companyForm, email: event.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-phone">Phone</Label>
                <Input
                  id="company-phone"
                  value={companyForm.phone}
                  maxLength={30}
                  onChange={(event) =>
                    setCompanyForm({ ...companyForm, phone: event.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="company-address">Address</Label>
                <Input
                  id="company-address"
                  value={companyForm.address}
                  maxLength={250}
                  onChange={(event) =>
                    setCompanyForm({ ...companyForm, address: event.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-city">City</Label>
                <Input
                  id="company-city"
                  value={companyForm.city}
                  maxLength={100}
                  onChange={(event) =>
                    setCompanyForm({ ...companyForm, city: event.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-state">State</Label>
                <Input
                  id="company-state"
                  value={companyForm.state}
                  maxLength={100}
                  onChange={(event) =>
                    setCompanyForm({ ...companyForm, state: event.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-pincode">Postal code</Label>
                <Input
                  id="company-pincode"
                  value={companyForm.pincode}
                  maxLength={20}
                  onChange={(event) =>
                    setCompanyForm({ ...companyForm, pincode: event.target.value })
                  }
                />
              </div>
              <div className="flex items-end sm:col-span-2">
                <Button type="submit" disabled={createCompanyState.isLoading}>
                  {createCompanyState.isLoading ? "Registering..." : "Register company"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5" />
              Create a company administrator
            </CardTitle>
            <CardDescription>
              Assign an active permission role. Create one in Settings first if
              no role is available.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitAdmin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="admin-name">Administrator name</Label>
                <Input
                  id="admin-name"
                  value={adminForm.name}
                  onChange={(event) =>
                    setAdminForm({ ...adminForm, name: event.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-email">Email</Label>
                <Input
                  id="admin-email"
                  type="email"
                  value={adminForm.email}
                  onChange={(event) =>
                    setAdminForm({ ...adminForm, email: event.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-phone">Phone</Label>
                <Input
                  id="admin-phone"
                  value={adminForm.phone}
                  onChange={(event) =>
                    setAdminForm({ ...adminForm, phone: event.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-password">Temporary password</Label>
                <Input
                  id="admin-password"
                  type="password"
                  minLength={8}
                  maxLength={20}
                  autoComplete="new-password"
                  value={adminForm.password}
                  onChange={(event) =>
                    setAdminForm({ ...adminForm, password: event.target.value })
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Company</Label>
                <Select
                  value={adminForm.companyId}
                  onValueChange={(companyId) =>
                    setAdminForm({ ...adminForm, companyId })
                  }
                >
                  <SelectTrigger aria-label="Company for administrator">
                    <SelectValue placeholder="Select a company" />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map((company) => (
                      <SelectItem
                        key={company._id}
                        value={company._id}
                        disabled={company.status !== "ACTIVE"}
                      >
                        {company.name}{company.isDefault ? " (legacy data)" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Administrator rights</Label>
                <Select
                  value={adminForm.adminRoleId}
                  onValueChange={(adminRoleId) =>
                    setAdminForm({ ...adminForm, adminRoleId })
                  }
                >
                  <SelectTrigger aria-label="Administrator permission role">
                    <SelectValue placeholder="Select an access role" />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.map((role) => (
                      <SelectItem key={role._id} value={role._id}>
                        {role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="submit"
                disabled={
                  createUserState.isLoading ||
                  !adminForm.companyId ||
                  !adminForm.adminRoleId
                }
              >
                {createUserState.isLoading ? "Creating administrator..." : "Create administrator"}
              </Button>
              {roles.length === 0 && !rolesQuery.isLoading ? (
                <p className="text-sm text-amber-700">
                  No active access roles. Create a role before creating company
                  administrators.
                </p>
              ) : null}
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Registered companies</CardTitle>
          <CardDescription>
            The default company holds existing system records.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {companiesQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading companies...</p>
          ) : companiesQuery.isError ? (
            <p className="text-sm text-red-600">Could not load companies.</p>
          ) : companies.map((company) => (
            <div
              key={company._id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4"
            >
              <div>
                <p className="font-semibold text-slate-900">
                  {company.name}
                  {company.isDefault ? (
                    <Badge variant="outline" className="ml-2">Default data</Badge>
                  ) : null}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {company.email} · {company.city}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Badge variant={company.status === "ACTIVE" ? "default" : "destructive"}>
                  {company.status}
                </Badge>
                {!company.isDefault ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      changeCompanyStatus(
                        company._id,
                        company.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                      )
                    }
                  >
                    {company.status === "ACTIVE" ? "Deactivate" : "Activate"}
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
          {!companiesQuery.isLoading && !companiesQuery.isError && !companies.length ? (
            <p className="text-sm text-slate-500">No companies registered yet.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Company comparison and onboarding</CardTitle>
          <CardDescription>
            Compare company activity and see what each workspace still needs
            before it is ready for bookings.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {overviewQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading company setup progress...</p>
          ) : overviewQuery.isError || !overview ? (
            <p className="text-sm text-red-600">Could not load company setup progress.</p>
          ) : overview.companies.length === 0 ? (
            <p className="text-sm text-slate-500">No company data available.</p>
          ) : overview.companies.map((stats) => (
            <div key={stats.company._id} className="rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-slate-900">{stats.company.name}</p>
                  {stats.company.isDefault ? (
                    <Badge variant="outline">Default data</Badge>
                  ) : null}
                </div>
                <Badge variant={stats.company.status === "ACTIVE" ? "default" : "destructive"}>
                  {stats.company.status}
                </Badge>
              </div>
              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-4">
                <p><span className="font-semibold">{stats.bookings}</span> bookings</p>
                <p><span className="font-semibold">{stats.customers}</span> customers</p>
                <p><span className="font-semibold">{stats.workers}</span> active workers</p>
                <p>
                  <span className="font-semibold">
                    {new Intl.NumberFormat("en-IN", {
                      style: "currency",
                      currency: overview.metrics.currency || "INR",
                      maximumFractionDigits: 0,
                    }).format(stats.revenue)}
                  </span>{" "}
                  paid revenue
                </p>
              </div>
              <div className="mt-4">
                <div className="mb-2 flex justify-between text-sm">
                  <span className="font-medium">Onboarding progress</span>
                  <span className="text-slate-500">
                    {stats.onboarding.completedSteps}/{stats.onboarding.totalSteps} steps ·{" "}
                    {stats.onboarding.percentage}%
                  </span>
                </div>
                <Progress value={stats.onboarding.percentage} />
              </div>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-violet-700">
                  View setup checklist
                </summary>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {stats.onboarding.checklist.map((item) => (
                    <li key={item.key} className="flex items-center gap-2 text-sm">
                      {item.done ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span className={item.done ? "text-slate-700" : "text-slate-500"}>
                        {item.label}
                        {typeof item.count === "number" ? ` (${item.count})` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          ))}
        </CardContent>
      </Card>

      <SaasAdminPanels companies={companies} />

      <Card>
        <CardHeader>
          <CardTitle>Company administrators</CardTitle>
          <CardDescription>
            Role permissions control which dashboard modules each administrator
            can view and manage.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {adminsQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading administrators...</p>
          ) : adminsQuery.isError ? (
            <p className="text-sm text-red-600">Could not load administrators.</p>
          ) : admins.filter((admin) => admin.companyId).map((admin) => {
            const company =
              typeof admin.companyId === "string"
                ? companies.find((item) => item._id === admin.companyId)?.name
                : admin.companyId?.name;
            const role =
              typeof admin.adminRoleId === "string"
                ? roles.find((item) => item._id === admin.adminRoleId)?.name
                : admin.adminRoleId?.name;
            return (
              <div key={admin._id} className="flex flex-wrap justify-between gap-3 rounded-lg border p-4">
                <div>
                  <p className="font-medium text-slate-900">{admin.name || admin.email}</p>
                  <p className="text-sm text-slate-500">{admin.email}</p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-3">
                  <div className="text-right text-sm text-slate-600">
                    <p>{company || "Company"}</p>
                    <p>{role || "No assigned role"}</p>
                  </div>
                  <Badge
                    variant={
                      ["blocked", "block"].includes(admin.userStatus)
                        ? "destructive"
                        : "default"
                    }
                  >
                    {["blocked", "block"].includes(admin.userStatus)
                      ? "DISABLED"
                      : "ACTIVE"}
                  </Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={updateAdminStatusState.isLoading}
                    onClick={() => void changeAdminStatus(admin)}
                  >
                    <Power className="mr-1 h-4 w-4" />
                    {["blocked", "block"].includes(admin.userStatus) ? "Enable" : "Disable"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={
                      requestAdminPasswordResetState.isLoading ||
                      ["blocked", "block"].includes(admin.userStatus)
                    }
                    onClick={() => void sendAdminPasswordReset(admin)}
                  >
                    <KeyRound className="mr-1 h-4 w-4" />
                    Send reset email
                  </Button>
                </div>
              </div>
            );
          })}
          {!adminsQuery.isLoading && !adminsQuery.isError &&
          !admins.some((admin) => admin.companyId) ? (
            <p className="text-sm text-slate-500">No company administrators found.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="h-5 w-5" />
            Super Admin audit history
          </CardTitle>
          <CardDescription>
            Company, administrator, role, and admin sign-in activity. Passwords
            and reset codes are never stored in the audit log.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {auditLogsQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading audit history...</p>
          ) : auditLogsQuery.isError ? (
            <p className="text-sm text-red-600">Could not load audit history.</p>
          ) : auditLogs.length === 0 ? (
            <p className="text-sm text-slate-500">No audit activity recorded yet.</p>
          ) : auditLogs.map((entry) => {
            const companyName =
              typeof entry.companyId === "object"
                ? entry.companyId?.name
                : companies.find((item) => item._id === entry.companyId)?.name;
            const detailText = Object.entries(entry.details ?? {})
              .filter(([, value]) =>
                ["string", "number", "boolean"].includes(typeof value),
              )
              .map(([key, value]) => `${key}: ${String(value)}`)
              .join(" · ");
            return (
              <div
                key={entry._id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-lg border p-3"
              >
                <div>
                  <p className="font-medium text-slate-800">
                    {entry.action.toLowerCase().replace(/_/g, " ")}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    {entry.actorEmail || "Unknown admin"} · {entry.targetType}
                    {companyName ? ` · ${companyName}` : ""}
                  </p>
                  {detailText ? (
                    <p className="mt-1 text-xs text-slate-500">{detailText}</p>
                  ) : null}
                </div>
                <time className="text-xs text-slate-500">
                  {new Date(entry.createdAt).toLocaleString()}
                </time>
              </div>
            );
          })}
          {auditLogsQuery.data?.data && auditLogsQuery.data.data.total > 0 ? (
            <div className="flex items-center justify-between border-t pt-3">
              <p className="text-sm text-slate-500">
                Page {auditPage} of {auditPageCount} · {auditLogsQuery.data.data.total} events
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={auditPage <= 1}
                  onClick={() => setAuditPage((page) => page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={auditPage >= auditPageCount}
                  onClick={() => setAuditPage((page) => page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
};

export default SuperAdmin;
