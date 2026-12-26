import { useState, type FormEvent } from "react";
import {
  Building2,
  CircleCheck,
  CircleX,
  KeyRound,
  Pencil,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  UserRoundCheck,
  UserRoundX,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
import {
  useGetAdminAccountsPageQuery,
  useGetAdminRolesQuery,
  useGetCompaniesQuery,
  useRequestAdminPasswordResetMutation,
  useUpdateAdminAccountMutation,
  useUpdateAdminStatusMutation,
  type AdminAccount,
} from "@/redux/features/settings/settingsApi";
import { useCreateUserMutation } from "@/redux/features/auth/authApi";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";
import SuperAdminMetrics from "./SuperAdminMetrics";

type AdminForm = {
  name: string;
  email: string;
  phone: string;
  password: string;
  companyId: string;
  adminRoleId: string;
};

type PendingAdminAction =
  | { kind: "status"; admin: AdminAccount }
  | { kind: "password-reset"; admin: AdminAccount }
  | null;

type AdminEditForm = {
  name: string;
  phone: string;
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

const idOf = (value: string | { _id: string; name: string } | null) =>
  typeof value === "string" ? value : value?._id ?? "";

const isDisabled = (admin: AdminAccount) =>
  ["blocked", "block", "inactive"].includes(admin.userStatus.toLowerCase());

const AdministratorsPage = () => {
  const { page, setPage, pageSize, sortBy, sortOrder, sortByColumn } =
    useServerTable("name");
  const [form, setForm] = useState<AdminForm>(initialForm);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminAccount | null>(null);
  const [editForm, setEditForm] = useState<AdminEditForm>({
    name: "",
    phone: "",
    companyId: "",
    adminRoleId: "",
  });
  const [pendingAction, setPendingAction] = useState<PendingAdminAction>(null);
  const accountsQuery = useGetAdminAccountsPageQuery({
    page,
    limit: pageSize,
    search: search.trim() || undefined,
    sortBy,
    sortOrder,
  });
  const rolesQuery = useGetAdminRolesQuery();
  const companiesQuery = useGetCompaniesQuery();
  const [createUser, createUserState] = useCreateUserMutation();
  const [updateAdminAccount, editAdminState] = useUpdateAdminAccountMutation();
  const [updateAdminStatus, updateStatusState] = useUpdateAdminStatusMutation();
  const [requestPasswordReset, resetState] = useRequestAdminPasswordResetMutation();
  const accountPage = accountsQuery.data?.data;
  const accounts = accountPage?.items ?? [];
  const allRoles = rolesQuery.data?.data ?? [];
  const roles = allRoles.filter((role) => role.isActive);
  const allCompanies = companiesQuery.data?.data ?? [];
  const companies = allCompanies.filter(
    (company) => !company.isDefault && company.status === "ACTIVE",
  );
  const editCompanies = allCompanies.filter(
    (company) =>
      (!company.isDefault && company.status === "ACTIVE") ||
      company._id === idOf(editingAdmin?.companyId ?? null),
  );
  const currentCompany =
    editingAdmin && typeof editingAdmin.companyId === "object"
      ? editingAdmin.companyId
      : null;
  const currentRole =
    editingAdmin && typeof editingAdmin.adminRoleId === "object"
      ? editingAdmin.adminRoleId
      : null;
  const activeAccounts = accounts.filter((admin) => !isDisabled(admin));
  const assignedAccounts = accounts.filter((admin) => Boolean(idOf(admin.adminRoleId)));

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
      setCreateOpen(false);
      toast.success("Company administrator created with the selected access role.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const confirmAdminAction = async () => {
    if (!pendingAction) return;
    try {
      if (pendingAction.kind === "status") {
        const enable = isDisabled(pendingAction.admin);
        await updateAdminStatus({
          id: pendingAction.admin._id,
          status: enable ? "ACTIVE" : "INACTIVE",
        }).unwrap();
        toast.success(`Administrator ${enable ? "enabled" : "disabled"}.`);
      } else {
        await requestPasswordReset(pendingAction.admin._id).unwrap();
        toast.success("Password reset email requested.");
      }
      setPendingAction(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const openEdit = (admin: AdminAccount) => {
    setEditingAdmin(admin);
    setEditForm({
      name: admin.name,
      phone: admin.phone ?? "",
      companyId: idOf(admin.companyId),
      adminRoleId: idOf(admin.adminRoleId),
    });
  };

  const closeEdit = () => {
    setEditingAdmin(null);
    setEditForm({ name: "", phone: "", companyId: "", adminRoleId: "" });
  };

  const saveEditedAdmin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingAdmin) return;
    try {
      await updateAdminAccount({
        id: editingAdmin._id,
        body: {
          name: editForm.name.trim(),
          phone: editForm.phone.trim(),
          companyId: editForm.companyId,
          adminRoleId: editForm.adminRoleId,
        },
      }).unwrap();
      toast.success("Administrator details updated.");
      closeEdit();
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const loadError = rolesQuery.isError || companiesQuery.isError;

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <SuperAdminPageHeader
        title="Company administrators"
        description="Create company-scoped admin accounts and manage their sign-in access."
        actions={
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <UserPlus className="mr-2 h-4 w-4" />
            Create administrator
          </Button>
        }
      />

      <SuperAdminMetrics
        metrics={[
          { label: "Administrators", value: accountPage?.total ?? 0, detail: "Matching company accounts", Icon: Users },
          { label: "Active", value: activeAccounts.length, detail: "Current page", Icon: CircleCheck },
          { label: "Disabled", value: accounts.length - activeAccounts.length, detail: "Current page", Icon: CircleX },
          { label: "Companies", value: allCompanies.filter((company) => !company.isDefault).length, detail: "Customer workspaces", Icon: Building2 },
          { label: "Active roles", value: roles.length, detail: "Available access roles", Icon: ShieldCheck },
          { label: "Role assigned", value: assignedAccounts.length, detail: "Administrators configured", Icon: KeyRound },
        ]}
      />

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setForm(initialForm);
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create an administrator</DialogTitle>
            <DialogDescription>
              Choose the company and permission role before creating the account.
            </DialogDescription>
          </DialogHeader>
          {companiesQuery.isLoading || rolesQuery.isLoading ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Loading companies and access roles...
            </p>
          ) : loadError ? (
            <div className="space-y-3 py-6 text-center">
              <p role="alert" className="text-sm text-red-600">
                Could not load the company or role options.
              </p>
              <Button type="button" variant="outline" onClick={() => {
                void companiesQuery.refetch();
                void rolesQuery.refetch();
              }}>
                Retry
              </Button>
            </div>
          ) : companies.length === 0 || roles.length === 0 ? (
            <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
              {companies.length === 0
                ? "Register a company before creating an administrator."
                : "Create an active permission role in Settings & Permissions first."}
            </p>
          ) : (
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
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
                  minLength={8} maxLength={20} autoComplete="new-password" required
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
              <div className="flex items-end sm:col-span-2">
                <DialogFooter className="w-full">
                  <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" disabled={createUserState.isLoading}>
                    {createUserState.isLoading ? "Creating..." : "Create administrator"}
                  </Button>
                </DialogFooter>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Card>
        <CardHeader>
          <CollapsibleFilterPanel
            className="w-full"
            title={
              <div>
                <CardTitle>Administrator directory</CardTitle>
                <CardDescription>
                  {accountPage?.total ?? 0} matching company administrator{accountPage?.total === 1 ? "" : "s"}
                </CardDescription>
              </div>
            }
            hasActiveFilters={Boolean(search.trim())}
          >
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
                placeholder="Search administrators" className="pl-9" />
            </div>
          </CollapsibleFilterPanel>
        </CardHeader>
        <CardContent>
          {accountsQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading administrators...</p>
          ) : accountsQuery.isError ? (
            <div className="space-y-3 py-8 text-center">
              <p role="alert" className="text-sm text-red-600">
                Could not load administrators.
              </p>
              <Button type="button" variant="outline" onClick={() => void accountsQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : accounts.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {search ? "No administrators match your search." : "No company administrators found."}
            </p>
          ) : (
            <div className="space-y-4">
            <div className="w-full overflow-x-auto">
            <Table className="w-full min-w-[1050px]">
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Administrator" sortKey="name" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Email" sortKey="email" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Company" sortKey="companyId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Access role" sortKey="adminRoleId" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Status" sortKey="userStatus" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((admin) => (
                    <TableRow key={admin._id}>
                      <TableCell className="font-medium text-slate-900">{admin.name}</TableCell>
                      <TableCell>{admin.email}</TableCell>
                      <TableCell>{companyName(admin)}</TableCell>
                      <TableCell>{roleName(admin)}</TableCell>
                      <TableCell>
                        <Badge variant={isDisabled(admin) ? "destructive" : "default"}>
                          {admin.userStatus}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <IconActionButton label={`Edit ${admin.name}`}
                            disabled={editAdminState.isLoading}
                            onClick={() => openEdit(admin)}>
                            <Pencil className="h-4 w-4" />
                          </IconActionButton>
                          <IconActionButton label={`${isDisabled(admin) ? "Enable" : "Disable"} ${admin.name}`}
                            disabled={updateStatusState.isLoading}
                            onClick={() => setPendingAction({ kind: "status", admin })}>
                            {isDisabled(admin) ? <UserRoundCheck className="h-4 w-4" /> : <UserRoundX className="h-4 w-4" />}
                          </IconActionButton>
                          <IconActionButton label={`Send password reset email to ${admin.email}`}
                            disabled={resetState.isLoading || isDisabled(admin)}
                            onClick={() => setPendingAction({ kind: "password-reset", admin })}>
                            <KeyRound className="h-4 w-4" />
                          </IconActionButton>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
              <ListPagination page={page} totalPages={accountPage?.pages ?? 1}
                totalItems={accountPage?.total ?? 0} pageSize={pageSize}
                isLoading={accountsQuery.isFetching} itemLabel="administrators"
                onPageChange={setPage} />
            </div>
          )}
        </CardContent>
      </Card>
      <Dialog
        open={Boolean(editingAdmin)}
        onOpenChange={(open) => {
          if (!open) closeEdit();
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit administrator</DialogTitle>
            <DialogDescription>
              Update profile and company access. Login email is read-only; use password reset to update credentials.
            </DialogDescription>
          </DialogHeader>
          {editingAdmin ? (
            <form onSubmit={saveEditedAdmin} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="edit-admin-name">Administrator name</Label>
                <Input id="edit-admin-name" value={editForm.name} maxLength={120} required
                  onChange={(event) => setEditForm({ ...editForm, name: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-admin-phone">Phone</Label>
                <Input id="edit-admin-phone" value={editForm.phone} minLength={7}
                  maxLength={30} required
                  onChange={(event) => setEditForm({ ...editForm, phone: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-admin-email">Login email</Label>
                <Input id="edit-admin-email" value={editingAdmin.email} readOnly />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-admin-company">Company</Label>
                <select id="edit-admin-company" value={editForm.companyId} required
                  onChange={(event) => setEditForm({ ...editForm, companyId: event.target.value })}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="" disabled>Select company</option>
                  {currentCompany &&
                    !editCompanies.some((company) => company._id === currentCompany._id) ? (
                    <option value={currentCompany._id}>
                      {currentCompany.name} (current)
                    </option>
                  ) : null}
                  {editCompanies.map((company) => (
                    <option key={company._id} value={company._id}>
                      {company.name}{company.status === "INACTIVE" ? " (Inactive, current)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="edit-admin-role">Permission role</Label>
                <select id="edit-admin-role" value={editForm.adminRoleId} required
                  onChange={(event) => setEditForm({ ...editForm, adminRoleId: event.target.value })}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="" disabled>Select access role</option>
                  {currentRole &&
                    !allRoles.some((role) => role._id === currentRole._id) ? (
                    <option value={currentRole._id}>
                      {currentRole.name} (current)
                    </option>
                  ) : null}
                  {allRoles
                    .filter((role) => role.isActive || role._id === editForm.adminRoleId)
                    .map((role) => (
                      <option key={role._id} value={role._id}>
                        {role.name}{role.isActive ? "" : " (Inactive, current)"}
                      </option>
                    ))}
                </select>
              </div>
              <DialogFooter className="sm:col-span-2">
                <Button type="button" variant="outline" onClick={closeEdit}
                  disabled={editAdminState.isLoading}>
                  Cancel
                </Button>
                <Button type="submit" disabled={editAdminState.isLoading}>
                  {editAdminState.isLoading ? "Saving..." : "Save changes"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(pendingAction)}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {pendingAction?.kind === "password-reset"
                ? "Send password reset email?"
                : pendingAction?.kind === "status" &&
                    isDisabled(pendingAction.admin)
                  ? "Enable administrator?"
                  : "Disable administrator?"}
            </DialogTitle>
            <DialogDescription>
              {pendingAction?.kind === "password-reset"
                ? `A password reset email will be requested for ${pendingAction.admin.email}.`
                : `${pendingAction?.admin.email} will ${pendingAction && isDisabled(pendingAction.admin) ? "be able to sign in" : "no longer be able to sign in"}.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingAction(null)}
              disabled={updateStatusState.isLoading || resetState.isLoading}>
              Cancel
            </Button>
            <Button
              type="button"
              variant={pendingAction?.kind === "status" && !isDisabled(pendingAction.admin) ? "destructive" : "default"}
              onClick={() => void confirmAdminAction()}
              disabled={updateStatusState.isLoading || resetState.isLoading}
            >
              {updateStatusState.isLoading || resetState.isLoading
                ? "Processing..."
                : pendingAction?.kind === "password-reset"
                  ? "Send reset email"
                  : pendingAction && isDisabled(pendingAction.admin)
                    ? "Enable"
                    : "Disable"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
};

export default AdministratorsPage;
