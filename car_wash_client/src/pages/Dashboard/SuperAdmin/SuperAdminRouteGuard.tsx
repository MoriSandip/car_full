import type { ReactNode } from "react";
import { Outlet } from "react-router-dom";
import { useGetMyAdminAccessQuery } from "@/redux/features/settings/settingsApi";

export const SuperAdminRouteGuard = () => {
  const { data, isLoading, isError } = useGetMyAdminAccessQuery();

  if (isLoading) {
    return (
      <main className="space-y-6 px-4 py-4 text-sm text-slate-500 sm:px-6 lg:px-14">
        Checking platform access...
      </main>
    );
  }
  if (isError || !data?.data.isSuperAdmin) {
    return (
      <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
        <p className="text-sm text-red-600">
          This section is available to Super Admins only.
        </p>
      </main>
    );
  }
  return <Outlet />;
};

export const SuperAdminPageHeader = ({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) => (
  <header className="flex flex-wrap items-start justify-between gap-4">
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-700">
        Platform management
      </p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
        {title}
      </h1>
      <p className="mt-2 max-w-3xl text-sm text-slate-600">{description}</p>
    </div>
    {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
  </header>
);
