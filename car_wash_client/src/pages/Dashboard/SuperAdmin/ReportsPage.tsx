import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetCompaniesQuery } from "@/redux/features/settings/settingsApi";
import { ReportsPanel } from "./SaasAdminPanels";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";

const ReportsPage = () => {
  const companiesQuery = useGetCompaniesQuery();
  const companies = (companiesQuery.data?.data ?? []).filter((company) => !company.isDefault);

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <SuperAdminPageHeader
        title="Company reports"
        description="Compare company performance and export filtered platform reports."
      />
      {companiesQuery.isLoading ? (
        <p className="text-sm text-slate-500">Loading company data...</p>
      ) : companiesQuery.isError ? (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
          Could not load companies for reporting.
        </p>
      ) : companies.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No company data available</CardTitle>
            <CardDescription>
              Register a company to access platform reports.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <ReportsPanel companies={companies} />
      )}
    </main>
  );
};

export default ReportsPage;
