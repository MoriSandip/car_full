import {
  Activity,
  ArrowUpRight,
  Banknote,
  Building2,
  ChartNoAxesCombined,
  CreditCard,
  ShieldCheck,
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
    title: "Plan catalog",
    detail: "Set platform plan pricing, quotas and included modules.",
    href: "/dashboard/super-admin/plans",
    Icon: CreditCard,
  },
  {
    title: "Company subscriptions",
    detail: "Assign plans and review each company's subscription status.",
    href: "/dashboard/super-admin/subscriptions",
    Icon: CreditCard,
  },
  {
    title: "Feature access",
    detail: "Control which modules are enabled for each company.",
    href: "/dashboard/super-admin/features",
    Icon: Building2,
  },
  {
    title: "Company branding",
    detail: "Configure company names, logos and support details.",
    href: "/dashboard/super-admin/branding",
    Icon: Building2,
  },
  {
    title: "Company support",
    detail: "Review Admin-created support tickets and their explicit page access grants.",
    href: "/dashboard/super-admin/support",
    Icon: UserRoundCog,
  },
  {
    title: "Platform reports",
    detail: "Review company performance and export reports.",
    href: "/dashboard/super-admin/reports",
    Icon: ChartNoAxesCombined,
  },
  {
    title: "Data imports",
    detail: "Import validated records into a selected company.",
    href: "/dashboard/super-admin/imports",
    Icon: Activity,
  },
  {
    title: "Security & sessions",
    detail: "Review signed-in devices and revoke sessions.",
    href: "/dashboard/super-admin/security",
    Icon: ShieldCheck,
  },
];

const SuperAdmin = () => {
  const overviewQuery = useGetPlatformOverviewQuery();
  const overview = overviewQuery.data?.data;

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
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
                  <Icon className="h-5 w-5 shrink-0 text-sky-700" />
                </CardContent>
              </Card>
            ))}
          </section>

          <section aria-label="Platform management pages" className="grid gap-4 sm:grid-cols-2">
            {managementLinks.map(({ title, detail, href, Icon }) => (
              <Link key={href} to={href} className="group">
                <Card className="h-full transition-colors group-hover:border-sky-300">
                  <CardContent className="flex items-start justify-between gap-4 p-5">
                    <div className="flex gap-4">
                      <span className="rounded-lg bg-sky-50 p-3 text-sky-700">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div>
                        <p className="font-semibold text-slate-900">{title}</p>
                        <p className="mt-1 text-sm text-slate-600">{detail}</p>
                      </div>
                    </div>
                    <ArrowUpRight className="h-5 w-5 text-slate-400 group-hover:text-sky-700" />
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
                className="text-sm font-semibold text-sky-700 hover:underline"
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
