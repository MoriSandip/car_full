import React from "react";
import {
  Home,
  Menu,
  PanelLeft,
  UserRound,
  Settings,
  CalendarCheck,
  CalendarDays,
  CalendarClock,
  BarChart3,
  ChevronDown,
  ChevronRight,
  Banknote,
  Wallet,
  Building2,
} from "lucide-react";
import { useState } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";

import { Button } from "@/components/ui/button";
import SidebarBrand from "./SidebarBrand";
import {
  Sheet,
  SheetContent,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import DashboardHeader from "@/pages/Dashboard/DashboardHeader/DashboardHeader";
import { useGetMyCompanyFeaturesQuery } from "@/redux/features/settings/settingsApi";
import {
  companyFeaturesForRoute,
  hasDisabledCompanyFeature,
} from "@/utils/companyFeatures";

 
const navGroups = [
  {
    title: "Dashboard",
    items: [{ title: "Dashboard", href: "/worker", icon: Home }],
  },
  {
    title: "My Work",
    items: [
      {
        title: "My Schedule",
        href: "/bookings",
        icon: CalendarDays,
      },
      {
        title: "Attendance",
        href: "/worker/attendance",
        icon: CalendarCheck,
      },
      {
        title: "Cash Transactions",
        href: "/worker/cash-transactions",
        icon: Banknote,
      },
      {
        title: "My Attendance Report",
        href: "/worker/attendance/report",
        icon: BarChart3,
      },
    ],
  },
  {
    title: "Leave & Payroll",
    items: [
      {
        title: "Leave Requests",
        href: "/worker/leave-payroll",
        icon: CalendarClock,
      },
      {
        title: "Pause Task Requests",
        href: "/worker/pause-tasks",
        icon: CalendarClock,
      },
      {
        title: "Payslips",
        href: "/worker/leave-payroll/payslips",
        icon: Wallet,
      },
    ],
  },
  {
    title: "Account",
    items: [
      { title: "My Profile", href: "/profile", icon: UserRound },
      { title: "Company", href: "/worker/company", icon: Building2 },
    ],
  },
];

const WorkerSidebar: React.FC = () => {
  const location = useLocation();
  const {
    data: featureResponse,
    isLoading: featuresLoading,
    isError: featuresError,
  } = useGetMyCompanyFeaturesQuery(undefined, { pollingInterval: 30_000 });
  const features = featureResponse?.data?.features;
  const visibleNavGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        const requiredFeatures = companyFeaturesForRoute(item.href);
        return (
          requiredFeatures.length === 0 ||
          Boolean(
            features &&
              !hasDisabledCompanyFeature(features, item.href),
          )
        );
      }),
    }))
    .filter((group) => group.items.length > 0);
  const currentRouteDisabled =
    Boolean(features) &&
    hasDisabledCompanyFeature(features, location.pathname);
  const disabledRouteFallback =
    features?.workers === false
      ? "/profile"
      : features?.bookings === false
        ? "/worker/attendance"
        : "/worker";
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    () => Object.fromEntries(navGroups.map(({ title }) => [title, false])),
  );
  const [desktopExpandedGroups, setDesktopExpandedGroups] = useState<
    Record<string, boolean>
  >(() => Object.fromEntries(navGroups.map(({ title }) => [title, true])));
  const [isCollapsed, setIsCollapsed] = useState(false);

  const toggleGroup = (title: string) => {
    setExpandedGroups((current) => ({ ...current, [title]: !current[title] }));
  };
  const toggleDesktopGroup = (title: string) => {
    setDesktopExpandedGroups((current) => ({
      ...current,
      [title]: !current[title],
    }));
  };

  const isActive = (path: string) => {
    const currentPath =
      location.pathname.replace(/\/+$/, "") || "/";
    const targetPath = path.replace(/\/+$/, "") || "/";

    if (targetPath === "/worker") {
      return currentPath === "/worker";
    }
    if (targetPath === "/worker/attendance") {
      return currentPath === targetPath;
    }
    if (targetPath === "/worker/leave-payroll") {
      return currentPath === targetPath;
    }
    if (targetPath === "/worker/pause-tasks") {
      return currentPath === targetPath;
    }

    return (
      currentPath === targetPath ||
      currentPath.startsWith(`${targetPath}/`)
    );
  };

  const desktopNavClass = (path: string) => {
    const active = isActive(path);

    return [
      "flex h-10 w-full items-center rounded-lg",
      isCollapsed ? "justify-center px-0" : "justify-start gap-3 px-3",
      "transition-colors duration-200",
      active
        ? "bg-primary/10 text-primary font-semibold ring-1 ring-inset ring-primary/20"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
    ].join(" ");
  };

  const mobileNavClass = (path: string) => {
    const active = isActive(path);

    return [
      "flex w-full items-center gap-3 rounded-lg px-3 py-3",
      "transition-colors duration-200",
      active
        ? "bg-primary/10 text-primary font-semibold ring-1 ring-inset ring-primary/20"
        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
    ].join(" ");
  };

  return (
    <TooltipProvider>
      <div className="min-h-screen bg-slate-50">
        {/* Mobile menu button */}
        <div className="fixed left-3 top-3 z-50 md:hidden">
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="Open worker navigation menu"
                className="h-10 w-10 border-slate-200 bg-white shadow-sm"
              >
                <PanelLeft className="h-5 w-5" />
              </Button>
            </SheetTrigger>

            <SheetContent
              side="left"
              className="flex w-72 flex-col p-0"
            >
              <div className="border-b border-slate-200 px-5 py-5">
                <SidebarBrand to="/worker" />
              </div>

              <nav className="flex-1 space-y-5 overflow-y-auto p-3">
                {visibleNavGroups.map((group) => (
                  <section key={group.title}>
                    <h2 className="mb-2">
                      <button
                        type="button"
                        aria-expanded={expandedGroups[group.title]}
                        aria-controls={`worker-mobile-${group.title.replace(/\W+/g, "-")}`}
                        onClick={() => toggleGroup(group.title)}
                        className="flex w-full items-center justify-between rounded px-3 py-1 text-left text-xs font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-700"
                      >
                        {group.title}
                        {expandedGroups[group.title] ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>
                    </h2>
                    <div
                      id={`worker-mobile-${group.title.replace(/\W+/g, "-")}`}
                      className={expandedGroups[group.title] ? "space-y-1" : "hidden"}
                    >
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        const active = isActive(item.href);
                        return (
                          <SheetClose asChild key={item.href}>
                            <Link
                              to={item.href}
                              className={mobileNavClass(item.href)}
                              aria-current={active ? "page" : undefined}
                            >
                              <Icon className="h-5 w-5 shrink-0" />
                              <span>{item.title}</span>
                              {active && (
                                <span className="ml-auto h-2 w-2 rounded-full bg-primary" />
                              )}
                            </Link>
                          </SheetClose>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </nav>

              <div className="border-t border-slate-200 p-3">
                <SheetClose asChild>
                  <Link
                    to="/"
                    className={mobileNavClass("/")}
                  >
                    <Settings className="h-5 w-5 shrink-0" />
                    <span>Back to Website</span>
                  </Link>
                </SheetClose>
              </div>
            </SheetContent>
          </Sheet>
        </div>

        {/* Desktop sidebar */}
        <aside
          className={[
            "fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-slate-200 bg-white transition-[width] duration-200 md:flex",
            isCollapsed ? "w-20" : "w-56",
          ].join(" ")}
        >
          <div
            className={[
              "flex h-16 shrink-0 items-center border-b border-slate-200",
              isCollapsed ? "justify-center gap-1 px-1" : "justify-between gap-2 px-3",
            ].join(" ")}
          >
            <SidebarBrand to="/worker" compact={isCollapsed} />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!isCollapsed}
              aria-controls="worker-desktop-navigation"
              onClick={() => setIsCollapsed((collapsed) => !collapsed)}
              className="h-8 w-8 shrink-0"
            >
              <Menu className="h-4 w-4" />
            </Button>
          </div>

          <nav
            id="worker-desktop-navigation"
            className={[
              "flex-1 overflow-y-auto p-2",
              isCollapsed ? "space-y-1" : "space-y-3",
            ].join(" ")}
          >
            {visibleNavGroups.map((group) => (
              <section key={group.title}>
                <h2 className={isCollapsed ? "hidden" : "mb-1"}>
                  <button
                    type="button"
                    aria-label={`${desktopExpandedGroups[group.title] ? "Collapse" : "Expand"} ${group.title}`}
                    aria-expanded={desktopExpandedGroups[group.title]}
                    aria-controls={`worker-desktop-${group.title.replace(/\W+/g, "-")}`}
                    onClick={() => toggleDesktopGroup(group.title)}
                    className="flex h-8 w-full items-center justify-between rounded px-3 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                  >
                    <span>{group.title}</span>
                    {desktopExpandedGroups[group.title] ? (
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0" />
                    )}
                  </button>
                </h2>
                <div
                  id={`worker-desktop-${group.title.replace(/\W+/g, "-")}`}
                  className={
                    isCollapsed || desktopExpandedGroups[group.title]
                      ? "space-y-1"
                      : "hidden"
                  }
                >
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);
                    return (
                      <Tooltip key={item.href}>
                        <TooltipTrigger asChild>
                          <Link
                            to={item.href}
                            className={desktopNavClass(item.href)}
                            aria-current={active ? "page" : undefined}
                          >
                            <Icon className="h-5 w-5 shrink-0" />
                            <span className={isCollapsed ? "sr-only" : "min-w-0 truncate"}>
                              {item.title}
                            </span>
                          </Link>
                        </TooltipTrigger>
                        {isCollapsed && (
                          <TooltipContent side="right">
                            {item.title}
                          </TooltipContent>
                        )}
                      </Tooltip>
                    );
                  })}
                </div>
              </section>
            ))}
          </nav>

          {/* Footer */}
          <div className="border-t border-slate-200 p-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Link
                  to="/"
                  className={desktopNavClass("/")}
                >
                  <Settings className="h-5 w-5 shrink-0" />

                  <span className={isCollapsed ? "sr-only" : "min-w-0 truncate"}>
                    Back to Website
                  </span>
                </Link>
              </TooltipTrigger>

              {isCollapsed && (
                <TooltipContent side="right">
                  Back to Website
                </TooltipContent>
              )}
            </Tooltip>
          </div>
        </aside>

        {/* Main content */}
         <div
           className={[
             "min-w-0 transition-[padding] duration-200",
             isCollapsed ? "md:pl-20" : "md:pl-56",
           ].join(" ")}
         >
          <DashboardHeader />

          <main className="min-w-0">
            {featuresLoading ? (
              <p role="status" className="p-6 text-sm text-slate-500">
                Loading company modules…
              </p>
            ) : featuresError || !features ? (
              <p role="status" className="p-6 text-sm text-slate-600">
                Could not load company modules. Refresh the page to try again.
              </p>
            ) : currentRouteDisabled ? (
              <Navigate to={disabledRouteFallback} replace />
            ) : (
              <Outlet />
            )}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
};

export default WorkerSidebar;
