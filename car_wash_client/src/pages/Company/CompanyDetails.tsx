import { Building2, CalendarDays, Mail, MapPin, Phone } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useGetMyCompanyQuery } from "@/redux/features/settings/settingsApi";

const Detail = ({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value?: string | null;
  icon: typeof Building2;
}) => (
  <div className="flex items-start gap-3 rounded-lg border p-4">
    <Icon className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" aria-hidden="true" />
    <div className="min-w-0">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 break-words font-medium text-slate-900">
        {value?.trim() || "Not provided"}
      </p>
    </div>
  </div>
);

const CompanyDetails = () => {
  const { data, isLoading, isError, refetch } = useGetMyCompanyQuery();
  const company = data?.data;

  if (isLoading) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 p-6">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
      </main>
    );
  }

  if (isError || !company) {
    return (
      <main className="mx-auto max-w-4xl p-6">
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <p>Company details could not be loaded.</p>
          <button
            type="button"
            className="mt-3 rounded-md bg-red-700 px-3 py-2 font-medium text-white"
            onClick={() => refetch()}
          >
            Try again
          </button>
        </div>
      </main>
    );
  }

  const location = [company.address, company.city, company.state, company.pincode]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-sky-700">
          Company
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          {company.name}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          This is the registered company linked to your account. Your available
          modules and workspace data are scoped to this company.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Building2 className="h-5 w-5 text-sky-700" />
            Registered company details
          </CardTitle>
          <CardDescription>
            Company information on file with the platform.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <Detail label="Company name" value={company.name} icon={Building2} />
          <Detail label="Company ID" value={company._id} icon={Building2} />
          <Detail label="Email" value={company.email} icon={Mail} />
          <Detail label="Phone" value={company.phone} icon={Phone} />
          <Detail label="Address" value={location} icon={MapPin} />
          <Detail
            label="Registered on"
            value={
              company.createdAt
                ? new Date(company.createdAt).toLocaleDateString()
                : undefined
            }
            icon={CalendarDays}
          />
          <div className="flex items-start gap-3 rounded-lg border p-4">
            <Building2
              className="mt-0.5 h-5 w-5 shrink-0 text-sky-700"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm text-slate-500">Account status</p>
              <p className="mt-1 font-medium text-slate-900">
                {company.status === "ACTIVE" ? "Active" : "Inactive"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </main>
  );
};

export default CompanyDetails;
