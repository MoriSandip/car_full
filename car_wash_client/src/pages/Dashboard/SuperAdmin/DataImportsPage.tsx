import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useGetCompaniesQuery } from "@/redux/features/settings/settingsApi";
import { ImportPanel } from "./SaasAdminPanels";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";

const DataImportsPage = () => {
  const companiesQuery = useGetCompaniesQuery();
  const companies = (companiesQuery.data?.data ?? []).filter(
    (company) => !company.isDefault,
  );

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <SuperAdminPageHeader
        title="Company data imports"
        description="Import validated customer, vehicle, service and worker records into a selected company."
      />
      {companiesQuery.isLoading ? (
        <p className="text-sm text-slate-500">Loading company data...</p>
      ) : companiesQuery.isError ? (
        <p role="alert" className="text-sm text-red-600">
          Could not load companies for data import.
        </p>
      ) : companies.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No company data available</CardTitle>
            <CardDescription>
              Register a company before importing records.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <ImportPanel companies={companies} />
      )}
    </main>
  );
};

export default DataImportsPage;
