import {
  Activity,
  ArrowUpRight,
  Banknote,
  Building2,
  ChartNoAxesCombined,
  CreditCard,
  Users,
  UserRoundCog,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  useGetPlatformOverviewQuery,
  type PlatformOverview,
} from "@/redux/features/settings/settingsApi";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";

const formatCurrency = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    maximumFractionDigits: 0,
  }).format(amount);

const metricCards = (overview: PlatformOverview) => [
  {
    label: "Companies",
    value: overview.metrics.totalCompanies,
    detail: `${overview.metrics.activeCompanies} active`,
    Icon: Building2,
  },
  {
    label: "Bookings",
    value: overview.metrics.bookings,
    detail: "Across all workspaces",
    Icon: Activity,
  },
  {
    label: "Customers",
    value: overview.metrics.customers,
    detail: "Platform-wide",
    Icon: Users,
  },
  {
    label: "Active workers",
    value: overview.metrics.activeWorkers,
    detail: "Across all companies",
    Icon: UserRoundCog,
  },
  {
    label: "Paid revenue",
    value: formatCurrency(
      overview.metrics.paidRevenue,
      overview.metrics.currency,
    ),
    detail: "Successful payments",
    Icon: Banknote,
  },
];

const managementLinks = [
  {
    title: "Companies",
    detail: "Register companies and manage their status.",
    href: "/dashboard/super-admin/companies",
    Icon: Building2,
  },
  {
    title: "Administrators",
    detail: "Create company admins and manage access.",
    href: "/dashboard/super-admin/administrators",
    Icon: UserRoundCog,
  },
  {
    title: "Plans & subscriptions",
    detail: "Manage plans, company limits and features.",
    href: "/dashboard/super-admin/subscriptions",
    Icon: CreditCard,
  },
  {
    title: "Reports & data",
    detail: "Review company reports and import data.",
    href: "/dashboard/super-admin/reports",
    Icon: ChartNoAxesCombined,
  },
];

const SuperAdmin = () => {
  const overviewQuery = useGetPlatformOverviewQuery();
  const overview = overviewQuery.data?.data;

  return (
    <main className="space-y-6 p-4 md:p-8">
      <SuperAdminPageHeader
        title="Platform overview"
        description="A clear view of platform health, company onboarding and administration."
      />

      {overviewQuery.isLoading ? (
        <p className="text-sm text-slate-500">Loading platform overview...</p>
      ) : overviewQuery.isError || !overview ? (
        <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
          Could not load platform overview.
        </p>
      ) : (
        <>
          <section aria-label="Platform metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {metricCards(overview).map(({ label, value, detail, Icon }) => (
              <Card key={label}>
                <CardContent className="flex items-start justify-between gap-3 p-5">
                  <div>
                    <p className="text-sm text-slate-500">{label}</p>
                    <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
                    <p className="mt-1 text-xs text-slate-500">{detail}</p>
                  </div>
                  <Icon className="h-5 w-5 shrink-0 text-violet-700" />
                </CardContent>
              </Card>
            ))}
          </section>

          <section aria-label="Platform management pages" className="grid gap-4 sm:grid-cols-2">
            {managementLinks.map(({ title, detail, href, Icon }) => (
              <Link key={href} to={href} className="group">
                <Card className="h-full transition-colors group-hover:border-violet-300">
                  <CardContent className="flex items-start justify-between gap-4 p-5">
                    <div className="flex gap-4">
                      <span className="rounded-lg bg-violet-50 p-3 text-violet-700">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="font-semibold text-slate-900">{title}</p>
                        <p className="mt-1 text-sm text-slate-600">{detail}</p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-5 w-5 text-slate-400 group-hover:text-violet-700" />
                  </CardContent>
                </Card>
              </Link>
            ))}
          </section>

          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <CardTitle>Company onboarding</CardTitle>
                <CardDescription>
                  Track setup progress for each workspace.
                </CardDescription>
              </div>
              <Link
                to="/dashboard/super-admin/companies"
                className="text-sm font-semibold text-violet-700 hover:underline"
              >
                View companies
              </Link>
            </CardHeader>
            <CardContent className="space-y-4">
              {overview.companies.length === 0 ? (
                <p className="text-sm text-slate-500">No company data available.</p>
              ) : (
                overview.companies.slice(0, 6).map((item) => (
                  <div key={item.company._id} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-medium text-slate-800">
                        {item.company.name}
                      </span>
                      <span className="text-slate-500">
                        {item.onboarding.completedSteps}/{item.onboarding.totalSteps} steps ·{" "}
                        {item.onboarding.percentage}%
                      </span>
                    </div>
                    <Progress value={item.onboarding.percentage} />
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}
    </main>
  );
};

export default SuperAdmin;
