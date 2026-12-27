import { Navigate } from "react-router-dom";
import { DashboardHome } from "./DashboardHome";
import { useGetMyAdminAccessQuery } from "@/redux/features/settings/settingsApi";

const DashboardHomeEntry = () => {
  const { data, isLoading, isError } = useGetMyAdminAccessQuery();
  if (isLoading) {
    return (
      <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
        <p className="text-sm text-slate-500">Loading dashboard...</p>
      </main>
    );
  }
  if (data?.data?.isSuperAdmin) {
    return <Navigate to="/dashboard/super-admin" replace />;
  }
  if (isError || !data?.data) {
    return (
      <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
        <p role="alert" className="text-sm text-red-600">
          Administrator access could not be loaded.
        </p>
      </main>
    );
  }
  return <DashboardHome />;
};

export default DashboardHomeEntry;
