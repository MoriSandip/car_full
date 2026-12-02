import { FormEvent, useMemo, useState } from "react";
import { Building2, Plus, Search } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  const { data, isLoading, isError } = useGetCompaniesQuery();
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
      toast.success("Company registered.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const changeStatus = async (company: Company) => {
    const nextStatus = company.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    if (!window.confirm(`${nextStatus === "ACTIVE" ? "Activate" : "Deactivate"} ${company.name}?`)) {
      return;
    }
    try {
      await updateCompanyStatus({ id: company._id, status: nextStatus }).unwrap();
      toast.success(`Company ${nextStatus === "ACTIVE" ? "activated" : "deactivated"}.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <main className="space-y-6 p-4 md:p-8">
      <SuperAdminPageHeader
        title="Companies"
        description="Register and manage isolated company workspaces across the platform."
        actions={
          <Button asChild variant="outline">
            <Link to="/dashboard/super-admin/administrators">
              <Plus className="mr-2 h-4 w-4" />
              Administrators
            </Link>
          </Button>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-violet-700" />
            Register company
          </CardTitle>
          <CardDescription>
            New companies receive a separate operational workspace.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
            <div className="flex items-end">
              <Button type="submit" disabled={createState.isLoading}>
                {createState.isLoading ? "Registering..." : "Register company"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Company directory</CardTitle>
            <CardDescription>
              {companies.length} {companies.length === 1 ? "company" : "companies"} registered
            </CardDescription>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder="Search companies" className="pl-9" />
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading companies...</p>
          ) : isError ? (
            <p role="alert" className="py-8 text-center text-sm text-red-600">
              Could not load companies.
            </p>
          ) : filteredCompanies.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {search ? "No companies match your search." : "No companies registered yet."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Company</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Workspace status</TableHead>
                    <TableHead>Subscription</TableHead>
                    <TableHead className="text-right">Action</TableHead>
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
                          <Button variant="outline" size="sm" disabled={updateState.isLoading}
                            onClick={() => void changeStatus(company)}>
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
    </main>
  );
};

export default CompaniesPage;
