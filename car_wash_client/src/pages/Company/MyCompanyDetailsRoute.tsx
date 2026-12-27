import { Navigate } from "react-router-dom";
import { useGetMyAdminAccessQuery } from "@/redux/features/settings/settingsApi";
import CompanyDetails from "./CompanyDetails";

const MyCompanyDetailsRoute = () => {
  const { data, isLoading, isError } = useGetMyAdminAccessQuery();

  if (isLoading) {
    return <p role="status" className="p-6 text-sm text-slate-500">Loading…</p>;
  }
  if (isError) {
    return (
      <p role="alert" className="p-6 text-sm text-red-700">
        Company access could not be verified. Reload the page to try again.
      </p>
    );
  }
  if (data?.data?.isSuperAdmin) {
    return <Navigate to="/dashboard/super-admin/companies" replace />;
  }
  return <CompanyDetails />;
};

export default MyCompanyDetailsRoute;
