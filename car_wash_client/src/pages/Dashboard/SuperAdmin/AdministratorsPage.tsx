import { useMemo, useState, type FormEvent } from "react";
import { KeyRound, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useGetAdminAccountsQuery,
  useGetAdminRolesQuery,
  useGetCompaniesQuery,
  useRequestAdminPasswordResetMutation,
  useUpdateAdminStatusMutation,
  type AdminAccount,
} from "@/redux/features/settings/settingsApi";
import { useCreateUserMutation } from "@/redux/features/auth/authApi";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";

const EMPTY_ACCOUNTS: AdminAccount[] = [];

type AdminForm = {
  name: string;
  email: string;
  phone: string;
  password: string;
  companyId: string;
  adminRoleId: string;
};

const initialForm: AdminForm = {
  name: "",
  email: "",
  phone: "",
  password: "",
  companyId: "",
  adminRoleId: "",
};

const getErrorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (typeof data === "object" && data !== null && "message" in data) {
      if (typeof data.message === "string") return data.message;
    }
  }
  return error instanceof Error ? error.message : "The request failed.";
};

const populatedName = (value: string | { _id: string; name: string } | null) =>
  typeof value === "object" && value ? value.name : "—";

const roleName = (admin: AdminAccount) =>
  typeof admin.adminRoleId === "object" && admin.adminRoleId
    ? admin.adminRoleId.name
    : "Unassigned";

const companyName = (admin: AdminAccount) => populatedName(admin.companyId);

const isDisabled = (admin: AdminAccount) =>
  ["blocked", "block", "inactive"].includes(admin.userStatus.toLowerCase());

const AdministratorsPage = () => {
  const [form, setForm] = useState<AdminForm>(initialForm);
  const [search, setSearch] = useState("");
  const accountsQuery = useGetAdminAccountsQuery();
  const rolesQuery = useGetAdminRolesQuery();
  const companiesQuery = useGetCompaniesQuery();
  const [createUser, createUserState] = useCreateUserMutation();
  const [updateAdminStatus, updateStatusState] = useUpdateAdminStatusMutation();
  const [requestPasswordReset, resetState] = useRequestAdminPasswordResetMutation();
  const accounts = accountsQuery.data?.data ?? EMPTY_ACCOUNTS;
  const roles = (rolesQuery.data?.data ?? []).filter((role) => role.isActive);
  const companies = (companiesQuery.data?.data ?? []).filter((company) => !company.isDefault);
  const filteredAccounts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return accounts;
    return accounts.filter((admin) =>
      [admin.name, admin.email, admin.userStatus, companyName(admin), roleName(admin)]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [accounts, search]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.companyId || !form.adminRoleId) {
      toast.error("Select a company and an access role.");
      return;
    }
    try {
      await createUser({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        password: form.password,
        imageUrl: "",
        role: "admin",
        companyId: form.companyId,
        adminRoleId: form.adminRoleId,
      }).unwrap();
      setForm(initialForm);
      toast.success("Company administrator created with the selected access role.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const changeAdminStatus = async (admin: AdminAccount) => {
    const enable = isDisabled(admin);
    if (!window.confirm(`${enable ? "Enable" : "Disable"} ${admin.email}?`)) return;
    try {
      await updateAdminStatus({
        id: admin._id,
        status: enable ? "ACTIVE" : "INACTIVE",
      }).unwrap();
      toast.success(`Administrator ${enable ? "enabled" : "disabled"}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const sendPasswordReset = async (admin: AdminAccount) => {
    if (!window.confirm(`Send a password reset email to ${admin.email}?`)) return;
    try {
      await requestPasswordReset(admin._id).unwrap();
      toast.success("Password reset email requested.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const loadError =
    accountsQuery.isError || rolesQuery.isError || companiesQuery.isError;

  return (
    <main className="space-y-6 p-4 md:p-8">
      <SuperAdminPageHeader
        title="Company administrators"
        description="Create company-scoped admin accounts and manage their sign-in access."
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-violet-700" />
            Create an administrator
          </CardTitle>
          <CardDescription>
            Choose the company and permission role before creating the account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {companiesQuery.isLoading || rolesQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading companies and access roles...</p>
          ) : loadError ? (
            <p role="alert" className="text-sm text-red-600">
              Could not load the company or role options.
            </p>
          ) : companies.length === 0 || roles.length === 0 ? (
            <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
              {companies.length === 0
                ? "Register a company before creating an administrator."
                : "Create an active permission role in Settings & Permissions first."}
            </p>
          ) : (
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="admin-name">Administrator name</Label>
                <Input id="admin-name" value={form.name} maxLength={120} required
                  onChange={(event) => setForm({ ...form, name: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-email">Email</Label>
                <Input id="admin-email" type="email" value={form.email} maxLength={254} required
                  onChange={(event) => setForm({ ...form, email: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-phone">Phone</Label>
                <Input id="admin-phone" value={form.phone} maxLength={30} required
                  onChange={(event) => setForm({ ...form, phone: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-password">Temporary password</Label>
                <Input id="admin-password" type="password" value={form.password}
                  minLength={8} maxLength={128} autoComplete="new-password" required
                  onChange={(event) => setForm({ ...form, password: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-company">Company</Label>
                <select id="admin-company" value={form.companyId} required
                  onChange={(event) => setForm({ ...form, companyId: event.target.value })}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="" disabled>Select company</option>
                  {companies.map((company) => (
                    <option key={company._id} value={company._id}>{company.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-role">Permission role</Label>
                <select id="admin-role" value={form.adminRoleId} required
                  onChange={(event) => setForm({ ...form, adminRoleId: event.target.value })}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="" disabled>Select access role</option>
                  {roles.map((role) => (
                    <option key={role._id} value={role._id}>{role.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <Button type="submit" disabled={createUserState.isLoading}>
                  {createUserState.isLoading ? "Creating..." : "Create administrator"}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Administrator directory</CardTitle>
            <CardDescription>
              {accounts.length} company administrator{accounts.length === 1 ? "" : "s"}
            </CardDescription>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder="Search administrators" className="pl-9" />
          </div>
        </CardHeader>
        <CardContent>
          {accountsQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading administrators...</p>
          ) : accountsQuery.isError ? (
            <p role="alert" className="py-8 text-center text-sm text-red-600">
              Could not load administrators.
            </p>
          ) : filteredAccounts.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {search ? "No administrators match your search." : "No company administrators found."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-3">Administrator</th>
                    <th className="px-3 py-3">Company</th>
                    <th className="px-3 py-3">Access role</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredAccounts.map((admin) => (
                    <tr key={admin._id}>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-900">{admin.name}</p>
                        <p className="text-xs text-slate-500">{admin.email}</p>
                      </td>
                      <td className="px-3 py-3">{companyName(admin)}</td>
                      <td className="px-3 py-3">{roleName(admin)}</td>
                      <td className="px-3 py-3">
                        <Badge variant={isDisabled(admin) ? "destructive" : "default"}>
                          {admin.userStatus}
                        </Badge>
                      </td>
                      <td className="space-x-2 px-3 py-3 text-right">
                        <Button variant="outline" size="sm" disabled={updateStatusState.isLoading}
                          onClick={() => void changeAdminStatus(admin)}>
                          {isDisabled(admin) ? "Enable" : "Disable"}
                        </Button>
                        <Button variant="outline" size="sm"
                          disabled={resetState.isLoading || isDisabled(admin)}
                          onClick={() => void sendPasswordReset(admin)}>
                          <KeyRound className="mr-1 h-4 w-4" />
                          Reset email
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </main>
  );
};

export default AdministratorsPage;
