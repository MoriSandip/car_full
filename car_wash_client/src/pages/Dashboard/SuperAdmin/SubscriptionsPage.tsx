import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useGetCompaniesQuery } from "@/redux/features/settings/settingsApi";
import {
  CompanyBrandingForm,
  CompanyEntitlements,
  PlanCatalog,
} from "./SaasAdminPanels";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";

const SubscriptionsPage = () => {
  const [search, setSearch] = useState("");
  const companiesQuery = useGetCompaniesQuery();
  const companies = (companiesQuery.data?.data ?? []).filter((company) => !company.isDefault);
  const filteredCompanies = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query
      ? companies.filter((company) => `${company.name} ${company.email}`.toLowerCase().includes(query))
      : companies;
  }, [companies, search]);

  return (
    <main className="space-y-6 p-4 md:p-8">
      <SuperAdminPageHeader
        title="Plans & subscriptions"
        description="Manage plan catalog, company entitlements, usage limits and workspace branding."
      />

      <PlanCatalog />

      <Card>
        <CardHeader>
          <CardTitle>Company subscriptions and feature controls</CardTitle>
          <CardDescription>
            Usage quotas are enforced by the API. Legacy companies without a plan remain unlimited.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder="Search companies" className="pl-9" />
          </div>
          {companiesQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading companies...</p>
          ) : companiesQuery.isError ? (
            <p role="alert" className="text-sm text-red-600">Could not load companies.</p>
          ) : filteredCompanies.length ? (
            filteredCompanies.map((company) => (
              <CompanyEntitlements key={company._id} company={company} />
            ))
          ) : (
            <p className="text-sm text-slate-500">
              {companies.length ? "No companies match your search." : "Register a company before assigning a plan."}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Company-specific branding</CardTitle>
          <CardDescription>
            Custom domains need operator-configured DNS and host routing.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {companiesQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading companies...</p>
          ) : companiesQuery.isError ? (
            <p role="alert" className="text-sm text-red-600">Could not load company branding settings.</p>
          ) : filteredCompanies.length ? (
            filteredCompanies.map((company) => (
              <CompanyBrandingForm key={company._id} company={company} />
            ))
          ) : (
            <p className="text-sm text-slate-500">No company branding settings to show.</p>
          )}
        </CardContent>
      </Card>
    </main>
  );
};

export default SubscriptionsPage;
