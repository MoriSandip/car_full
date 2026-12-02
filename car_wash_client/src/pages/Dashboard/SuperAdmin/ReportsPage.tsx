import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetCompaniesQuery } from "@/redux/features/settings/settingsApi";
import { ImportPanel, ReportsPanel } from "./SaasAdminPanels";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";

const ReportsPage = () => {
  const companiesQuery = useGetCompaniesQuery();
  const companies = (companiesQuery.data?.data ?? []).filter((company) => !company.isDefault);

  return (
    <main className="space-y-6 p-4 md:p-8">
      <SuperAdminPageHeader
        title="Company reports & data"
        description="Compare company performance, export reports and import supported company records."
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
              Register a company to access reports and import tools.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <>
          <ReportsPanel companies={companies} />
          <ImportPanel companies={companies} />
          <Card>
            <CardContent className="pt-6 text-xs text-slate-500">
              Imports are validated by the server. Review any row-level errors before re-uploading.
            </CardContent>
          </Card>
        </>
      )}
    </main>
  );
};

export default ReportsPage;
