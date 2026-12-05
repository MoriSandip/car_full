import { FormEvent, useMemo, useState } from "react";
import { Building2, CircleCheck, CircleX, CreditCard, Plus, Search, TriangleAlert, Users } from "lucide-react";
import { Link } from "react-router-dom";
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
import {
  useCreateCompanyMutation,
  useGetCompaniesQuery,
  useUpdateCompanyStatusMutation,
  type Company,
  type CompanyInput,
} from "@/redux/features/settings/settingsApi";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";
import SuperAdminMetrics from "./SuperAdminMetrics";

const EMPTY_COMPANIES: Company[] = [];

const initialForm: CompanyInput = {
  name: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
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

const companyStatus = (company: Company) =>
  company.subscriptionStatus ?? "UNASSIGNED";

const CompaniesPage = () => {
  const [form, setForm] = useState<CompanyInput>(initialForm);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingStatusCompany, setPendingStatusCompany] =
    useState<Company | null>(null);
  const { data, isLoading, isError, refetch } = useGetCompaniesQuery();
  const [createCompany, createState] = useCreateCompanyMutation();
  const [updateCompanyStatus, updateState] = useUpdateCompanyStatusMutation();
  const companies = data?.data ?? EMPTY_COMPANIES;
  const filteredCompanies = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return companies;
    return companies.filter((company) =>
      [company.name, company.email, company.city, company.status]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [companies, search]);
  const activeCompanies = companies.filter(({ status }) => status === "ACTIVE");
  const unassignedSubscriptions = companies.filter(
    ({ subscriptionStatus }) =>
      !subscriptionStatus || subscriptionStatus === "UNASSIGNED",
  );
  const pastDueSubscriptions = companies.filter(
    ({ subscriptionStatus }) => subscriptionStatus === "PAST_DUE",
  );
  const activeSubscriptions = companies.filter(
    ({ subscriptionStatus }) => subscriptionStatus === "ACTIVE",
  );

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await createCompany({
        ...form,
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: form.state?.trim(),
        pincode: form.pincode?.trim(),
      }).unwrap();
      setForm(initialForm);
      setCreateOpen(false);
      toast.success("Company registered.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const changeStatus = async () => {
    if (!pendingStatusCompany) return;
    const company = pendingStatusCompany;
    const nextStatus = company.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      await updateCompanyStatus({ id: company._id, status: nextStatus }).unwrap();
      setPendingStatusCompany(null);
      toast.success(`Company ${nextStatus === "ACTIVE" ? "activated" : "deactivated"}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <SuperAdminPageHeader
        title="Companies"
        description="Register and manage isolated company workspaces across the platform."
        actions={
          <>
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Register company
            </Button>
            <Button asChild variant="outline">
              <Link to="/dashboard/super-admin/administrators">
                Administrators
              </Link>
            </Button>
          </>
        }
      />

      <SuperAdminMetrics
        metrics={[
          { label: "Companies", value: companies.length, detail: "All workspaces", Icon: Building2 },
          { label: "Active", value: activeCompanies.length, detail: "Operational", Icon: CircleCheck },
          { label: "Inactive", value: companies.length - activeCompanies.length, detail: "Not available", Icon: CircleX },
          { label: "Active plans", value: activeSubscriptions.length, detail: "Current subscriptions", Icon: CreditCard },
          { label: "Past due", value: pastDueSubscriptions.length, detail: "Require attention", Icon: TriangleAlert },
          { label: "Unassigned", value: unassignedSubscriptions.length, detail: "No plan assigned", Icon: Users },
        ]}
      />

      <Card>
        <CardHeader>
          <CollapsibleFilterPanel
            className="w-full"
            title={
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  Company directory
                </CardTitle>
                <CardDescription>
                  {companies.length} {companies.length === 1 ? "company" : "companies"} registered
                </CardDescription>
              </div>
            }
            hasActiveFilters={Boolean(search.trim())}
          >
            <div className="relative w-full sm:max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder="Search companies" className="pl-9" />
            </div>
          </CollapsibleFilterPanel>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading companies...</p>
          ) : isError ? (
            <div className="space-y-3 py-8 text-center">
              <p role="alert" className="text-sm text-red-600">
                Could not load companies.
              </p>
              <Button type="button" variant="outline" onClick={() => void refetch()}>
                Retry
              </Button>
            </div>
          ) : filteredCompanies.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {search ? "No companies match your search." : "No companies registered yet."}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Company</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Workspace status</TableHead>
                    <TableHead>Subscription</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCompanies.map((company) => (
                    <TableRow key={company._id}>
                      <TableCell>
                        <p className="font-medium text-slate-900">{company.name}</p>
                        <p className="text-xs text-slate-500">{company.email}</p>
                        {company.isDefault ? (
                          <Badge variant="outline" className="mt-1">Default workspace</Badge>
                        ) : null}
                      </TableCell>
                      <TableCell>{company.city}{company.state ? `, ${company.state}` : ""}</TableCell>
                      <TableCell>
                        <Badge variant={company.status === "ACTIVE" ? "default" : "destructive"}>
                          {company.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{companyStatus(company)}</TableCell>
                      <TableCell className="text-right">
                        {!company.isDefault ? (
                          <Button type="button" variant="outline" size="sm" disabled={updateState.isLoading}
                            onClick={() => setPendingStatusCompany(company)}>
                            {company.status === "ACTIVE" ? "Deactivate" : "Activate"}
                          </Button>
                        ) : <span className="text-xs text-slate-400">Protected</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setForm(initialForm);
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Register company</DialogTitle>
            <DialogDescription>
              New companies receive a separate operational workspace.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2 lg:col-span-1">
              <Label htmlFor="company-name">Company name</Label>
              <Input id="company-name" value={form.name} maxLength={120} required
                onChange={(event) => setForm({ ...form, name: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company-email">Business email</Label>
              <Input id="company-email" type="email" value={form.email} maxLength={254} required
                onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company-phone">Phone</Label>
              <Input id="company-phone" value={form.phone} maxLength={30} required
                onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            </div>
            <div className="space-y-2 sm:col-span-2 lg:col-span-1">
              <Label htmlFor="company-address">Address</Label>
              <Input id="company-address" value={form.address} maxLength={250} required
                onChange={(event) => setForm({ ...form, address: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="company-city">City</Label>
              <Input id="company-city" value={form.city} maxLength={100} required
                onChange={(event) => setForm({ ...form, city: event.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="company-state">State</Label>
                <Input id="company-state" value={form.state ?? ""} maxLength={100}
                  onChange={(event) => setForm({ ...form, state: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company-pincode">Postal code</Label>
                <Input id="company-pincode" value={form.pincode ?? ""} maxLength={20}
                  onChange={(event) => setForm({ ...form, pincode: event.target.value })} />
              </div>
            </div>
            <div className="flex items-end sm:col-span-2">
              <DialogFooter className="w-full">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={createState.isLoading}>
                  {createState.isLoading ? "Registering..." : "Register company"}
                </Button>
              </DialogFooter>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(pendingStatusCompany)}
        onOpenChange={(open) => {
          if (!open) setPendingStatusCompany(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {pendingStatusCompany?.status === "ACTIVE" ? "Deactivate company?" : "Activate company?"}
            </DialogTitle>
            <DialogDescription>
              {pendingStatusCompany?.name} will be
              {pendingStatusCompany?.status === "ACTIVE" ? " unavailable" : " available"} to its administrators.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingStatusCompany(null)}
              disabled={updateState.isLoading}>
              Cancel
            </Button>
            <Button type="button" variant={pendingStatusCompany?.status === "ACTIVE" ? "destructive" : "default"}
              onClick={() => void changeStatus()} disabled={updateState.isLoading}>
              {updateState.isLoading ? "Saving..." : pendingStatusCompany?.status === "ACTIVE" ? "Deactivate" : "Activate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
};

export default CompaniesPage;
