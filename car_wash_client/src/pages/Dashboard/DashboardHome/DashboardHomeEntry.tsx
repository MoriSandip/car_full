import { Navigate } from "react-router-dom";
import { DashboardHome } from "./DashboardHome";
import { useGetMyAdminAccessQuery } from "@/redux/features/settings/settingsApi";

const DashboardHomeEntry = () => {
  const { data, isLoading, isError } = useGetMyAdminAccessQuery();
  if (isLoading) {
    return <p className="p-8 text-sm text-slate-500">Loading dashboard...</p>;
  }
  if (data?.data.isSuperAdmin) {
    return <Navigate to="/dashboard/super-admin" replace />;
  }
  if (isError || !data?.data) {
    return (
      <p role="alert" className="p-8 text-sm text-red-600">
        Administrator access could not be loaded.
      </p>
    );
  }
  return <DashboardHome />;
};

export default DashboardHomeEntry;
