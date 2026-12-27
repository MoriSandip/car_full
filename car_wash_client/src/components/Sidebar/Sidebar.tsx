import React from "react";
import {
  Home,
  Menu,
  Package2,
  PanelLeft,
  Users2,
  UserRound,
  Building2,
  Building,
  CarFront,
  CreditCard,
  CalendarDays,
  CalendarCheck,
  CalendarClock,
  Droplets,
  ClipboardList,
  BadgePercent,
  ClipboardCheck,
  ReceiptText,
  Banknote,
  Wallet,
  BarChart3,
  LifeBuoy,
  Settings,
  Bell,
  ShieldCheck,
  Activity,
  ScrollText,
  ChevronDown,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { useDispatch } from "react-redux";
import {
  Link,
  Navigate,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { toast } from "sonner";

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
import { SupportModeProvider } from "@/components/layout/SupportModeContext";
import {
  settingsApi,
  useGetMyAdminAccessQuery,
  useEndCompanySupportSessionMutation,
  type PermissionModule,
} from "@/redux/features/settings/settingsApi";
import { baseApi, SUPPORT_SESSION_STORAGE_KEY } from "@/redux/api/baseApi";
import type { AppDispatch } from "@/redux/store";
import {
  companyFeaturesForRoute,
  hasDisabledCompanyFeature,
} from "@/utils/companyFeatures";

type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  superAdminOnly?: boolean;
};

const navGroups: Array<{ title: string; items: NavItem[] }> = [
  {
    title: "Dashboard",
    items: [{ title: "Dashboard", href: "/dashboard", icon: Home }],
  },
  {
    title: "Company",
    items: [{ title: "Company", href: "/dashboard/company", icon: Building2 }],
  },
  {
    title: "Society Management",
    items: [
      { title: "Society", href: "/dashboard/society", icon: Building2 },
      { title: "Flat", href: "/dashboard/flat", icon: Building },
      { title: "Car", href: "/dashboard/car", icon: CarFront },
    ],
  },
  {
    title: "User Management",
    items: [
      { title: "Worker Management", href: "/dashboard/workers", icon: Users2 },
      {
        title: "Customer Management",
        href: "/dashboard/customers",
        icon: UserRound,
      },
      { title: "All Users", href: "/dashboard/allUser", icon: Users2 },
    ],
  },
  {
    title: "Communications",
    items: [
      {
        title: "Notification Management",
        href: "/dashboard/announcements",
        icon: Bell,
      },
    ],
  },
  {
    title: "Services & Pricing",
    items: [
      {
        title: "Wash Services",
        href: "/dashboard/wash-services",
        icon: Droplets,
      },
      { title: "Membership Plans", href: "/dashboard/plan", icon: CreditCard },
      { title: "Offers", href: "/dashboard/offers", icon: BadgePercent },
      {
        title: "Free Wash Services",
        href: "/dashboard/free-wash-services",
        icon: CalendarCheck,
      },
      {
        title: "Customer Memberships",
        href: "/dashboard/memberships",
        icon: CalendarDays,
      },
    ],
  },
  {
    title: "Worker Shift Scheduling",
    items: [
      {
        title: "Schedule Shift",
        href: "/dashboard/workers/shifts?view=schedule",
        icon: CalendarClock,
      },
      {
        title: "Scheduled Shifts",
        href: "/dashboard/workers/shifts?view=shifts",
        icon: CalendarDays,
      },
    ],
  },
  {
    title: "Booking Management",
    items: [
      {
        title: "Single Wash Bookings",
        href: "/dashboard/bookings/single-wash",
        icon: Droplets,
      },
      {
        title: "Membership Wash Bookings",
        href: "/dashboard/bookings/membership-wash",
        icon: CreditCard,
      },
      {
        title: "Complimentary Services",
        href: "/dashboard/bookings/complimentary",
        icon: CalendarCheck,
      },
      {
        title: "Free Trial Bookings",
        href: "/dashboard/trial-bookings",
        icon: CalendarCheck,
      },
      {
        title: "All Bookings",
        href: "/dashboard/bookingsNew",
        icon: CalendarDays,
      },
    ],
  },
  {
    title: "Booking Assignment & Attendance",
    items: [
      {
        title: "Booking Assignment",
        href: "/dashboard/booking-assignment",
        icon: ClipboardList,
      },
      {
        title: "Attendance",
        href: "/dashboard/attendance",
        icon: CalendarCheck,
      },
    ],
  },
  {
    title: "Payments",
    items: [
      {
        title: "Payment Reconciliation",
        href: "/dashboard/payments",
        icon: ReceiptText,
      },
      { title: "Cash Collections", href: "/dashboard/cash-collections", icon: Banknote },
    ],
  },
  {
    title: "Leave & Payroll",
    items: [
      {
        title: "Leave Requests",
        href: "/dashboard/leave-payroll",
        icon: ClipboardCheck,
      },
      {
        title: "Pause Task Requests",
        href: "/dashboard/pause-tasks",
        icon: CalendarClock,
      },
      {
        title: "Payroll",
        href: "/dashboard/leave-payroll/payroll",
        icon: Wallet,
      },
    ],
  },
  {
    title: "Customer Support",
    items: [
      {
        title: "Complaints & Support",
        href: "/dashboard/support",
        icon: LifeBuoy,
      },
      {
        title: "Request Super Admin Support",
        href: "/dashboard/platform-support",
        icon: ShieldCheck,
      },
    ],
  },
  {
    title: "Inventory Management",
    items: [
      {
        title: "Inventory",
        href: "/dashboard/inventory",
        icon: Package2,
      },
    ],
  },
  {
    title: "Reports & Analytics",
    items: [
      {
        title: "Reports & Analytics",
        href: "/dashboard/reports",
        icon: BarChart3,
      },
    ],
  },
  {
    title: "Settings & Permissions",
    items: [
      {
        title: "Settings & Permissions",
        href: "/dashboard/settings",
        icon: Settings,
      },
    ],
  },
  {
    title: "Platform",
    items: [
      {
        title: "Super Admin",
        href: "/dashboard/super-admin",
        icon: ShieldCheck,
        superAdminOnly: true,
      },
      {
        title: "Companies",
        href: "/dashboard/super-admin/companies",
        icon: Building2,
        superAdminOnly: true,
      },
      {
        title: "Company Administrators",
        href: "/dashboard/super-admin/administrators",
        icon: Users2,
        superAdminOnly: true,
      },
      {
        title: "Plan Catalog",
        href: "/dashboard/super-admin/plans",
        icon: CreditCard,
        superAdminOnly: true,
      },
      {
        title: "Company Subscriptions",
        href: "/dashboard/super-admin/subscriptions",
        icon: CreditCard,
        superAdminOnly: true,
      },
      {
        title: "Feature Access",
        href: "/dashboard/super-admin/features",
        icon: Settings,
        superAdminOnly: true,
      },
      {
        title: "Company Branding",
        href: "/dashboard/super-admin/branding",
        icon: Building,
        superAdminOnly: true,
      },
      {
        title: "Company Support",
        href: "/dashboard/super-admin/support",
        icon: LifeBuoy,
        superAdminOnly: true,
      },
      {
        title: "Data deletion approvals",
        href: "/dashboard/super-admin/deletion-requests",
        icon: ShieldCheck,
        superAdminOnly: true,
      },
      {
        title: "Platform Reports",
        href: "/dashboard/super-admin/reports",
        icon: BarChart3,
        superAdminOnly: true,
      },
      {
        title: "Data Imports",
        href: "/dashboard/super-admin/imports",
        icon: ClipboardList,
        superAdminOnly: true,
      },
      {
        title: "Audit History",
        href: "/dashboard/super-admin/audit",
        icon: ScrollText,
        superAdminOnly: true,
      },
      {
        title: "Security & Sessions",
        href: "/dashboard/super-admin/security",
        icon: ShieldCheck,
        superAdminOnly: true,
      },
      {
        title: "Activity Logs",
        href: "/dashboard/activity-logs",
        icon: Activity,
        superAdminOnly: true,
      },
    ],
  },
];

const permissionForPath = (path: string): PermissionModule => {
  if (path === "/dashboard") return "dashboard";
  if (path.includes("/society")) return "societies";
  if (path.includes("/flat")) return "flats";
  if (path.includes("/car")) return "cars";
  if (path.includes("/customers")) return "customers";
  if (path.includes("/workers")) return "workers";
  if (path.includes("/attendance") || path.includes("/leave-payroll")) {
    return "attendancePayroll";
  }
  if (path.includes("/free-wash-services")) return "services";
  if (path.includes("/booking")) return "bookings";
  if (path.includes("/wash-services")) {
    return "services";
  }
  if (path.includes("/membership") || path.includes("/plan")) {
    return "memberships";
  }
  if (path.includes("/offers")) return "offers";
  if (path.includes("/announcements")) return "announcements";
  if (path.includes("/payment") || path.includes("/cash-collections")) {
    return "payments";
  }
  if (path.includes("/reports")) return "reports";
  if (path.includes("/inventory")) return "inventory";
  if (path === "/dashboard/support" || path.startsWith("/dashboard/support/")) {
    return "support";
  }
  if (path.includes("/settings")) return "settings";
  if (path.includes("/deletion-requests")) return "settings";
  return "users";
};

const Sidebar: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const {
    data: accessResponse,
    isLoading: accessLoading,
    isError: accessError,
  } = useGetMyAdminAccessQuery(undefined, { pollingInterval: 30_000 });
  const access = accessResponse?.data;
  const supportModeActive = Boolean(
    access?.supportMode ||
      (typeof window !== "undefined" &&
        window.sessionStorage.getItem(SUPPORT_SESSION_STORAGE_KEY)),
  );
  const supportReadOnly =
    supportModeActive &&
    !(
      access?.supportEditAllowed === true &&
      access.supportPage === permissionForPath(location.pathname)
    );
  const [endSupportSession, endSupportState] =
    useEndCompanySupportSessionMutation();
  const leaveSupportMode = async () => {
    const supportSession = window.sessionStorage.getItem(SUPPORT_SESSION_STORAGE_KEY);
    try {
      await endSupportSession().unwrap();
    } catch {
      if (supportSession) {
        window.sessionStorage.removeItem(SUPPORT_SESSION_STORAGE_KEY);
        dispatch(baseApi.util.resetApiState());
      }
      toast.success("Support session ended.");
      navigate("/dashboard/super-admin");
      return;
    }
    window.sessionStorage.removeItem(SUPPORT_SESSION_STORAGE_KEY);
    dispatch(baseApi.util.resetApiState());
    try {
      await dispatch(
        settingsApi.endpoints.getMyAdminAccess.initiate(undefined, {
          forceRefetch: true,
          subscribe: false,
        }),
      ).unwrap();
    } catch {
      toast.error(
        "Support session ended, but Super Admin access could not be refreshed. Reload the page.",
      );
    }
    toast.success("Support session ended.");
    navigate("/dashboard/super-admin");
  };
  const visibleNavGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (access?.isSuperAdmin && !access.supportMode) {
          return (
            item.superAdminOnly === true ||
            item.href === "/dashboard/settings"
          );
        }
        if (item.superAdminOnly) return false;
        if (item.href === "/dashboard/announcements") {
          const permission = access?.permissions.announcements;
          return (
            access?.isSuperAdmin === false &&
            access.supportMode !== true &&
            !hasDisabledCompanyFeature(access?.features, item.href) &&
            (permission?.view || permission?.manage)
          );
        }
        if (item.href === "/dashboard/company") {
          return access?.isSuperAdmin === false && !access.supportMode;
        }
        if (hasDisabledCompanyFeature(access?.features, item.href)) {
          return false;
        }
        if (item.href === "/dashboard/platform-support") {
          return (
            access?.isSuperAdmin === false && access.supportMode !== true
          );
        }
        const permission = access?.permissions[permissionForPath(item.href)];
        return permission?.view || permission?.manage;
      }),
    }))
    .filter((group) => group.items.length > 0);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    () => Object.fromEntries(navGroups.map(({ title }) => [title, false])),
  );
  const [desktopExpandedGroups, setDesktopExpandedGroups] = useState<
    Record<string, boolean>
  >(() => Object.fromEntries(navGroups.map(({ title }) => [title, true])));
  const [isCollapsed, setIsCollapsed] = useState(false);
  const currentRouteFeatures = companyFeaturesForRoute(location.pathname);
  const currentRouteDisabled =
    access?.isSuperAdmin !== true &&
    currentRouteFeatures.some(
      (feature) => access?.features?.[feature] === false,
    );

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
    const currentPath = location.pathname.replace(/\/+$/, "") || "/";
    const [targetPathValue, targetSearch = ""] = path.split("?");
    const targetPath = targetPathValue.replace(/\/+$/, "") || "/";

    if (targetPath === "/dashboard") {
      return currentPath === "/dashboard";
    }
    if (targetPath === "/dashboard/super-admin") {
      return currentPath === targetPath;
    }
    if (targetPath === "/dashboard/leave-payroll") {
      return currentPath === targetPath;
    }
    if (targetPath === "/dashboard/workers/shifts") {
      const currentView =
        new URLSearchParams(location.search).get("view") || "schedule";
      const targetView = new URLSearchParams(targetSearch).get("view") || "schedule";
      return currentPath === targetPath && currentView === targetView;
    }

    return (
      currentPath === targetPath || currentPath.startsWith(`${targetPath}/`)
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
                aria-label="Open navigation menu"
                className="h-10 w-10 border-slate-200 bg-white shadow-sm"
              >
                <PanelLeft className="h-5 w-5" />
              </Button>
            </SheetTrigger>

            <SheetContent side="left" className="flex w-72 flex-col p-0">
              <div className="border-b border-slate-200 px-5 py-5">
                <SidebarBrand to="/dashboard" />
              </div>

              <nav className="flex-1 space-y-5 overflow-y-auto p-3">
                {visibleNavGroups.map((group) => (
                  <section key={group.title}>
                    <h2 className="mb-2">
                      <button
                        type="button"
                        aria-expanded={expandedGroups[group.title]}
                        aria-controls={`admin-mobile-${group.title.replace(/\W+/g, "-")}`}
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
                      id={`admin-mobile-${group.title.replace(/\W+/g, "-")}`}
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
                  <Link to="/" className={mobileNavClass("/")}>
                    <Home className="h-5 w-5" />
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
            <SidebarBrand to="/dashboard" compact={isCollapsed} />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-expanded={!isCollapsed}
              aria-controls="admin-desktop-navigation"
              onClick={() => setIsCollapsed((collapsed) => !collapsed)}
              className="h-8 w-8 shrink-0"
            >
              <Menu className="h-4 w-4" />
            </Button>
          </div>

          <nav
            id="admin-desktop-navigation"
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
                    aria-controls={`admin-desktop-${group.title.replace(/\W+/g, "-")}`}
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
                  id={`admin-desktop-${group.title.replace(/\W+/g, "-")}`}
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

          <div className="border-t border-slate-200 p-2">
            <Tooltip>
              <TooltipTrigger asChild>
                <Link to="/" className={desktopNavClass("/")}>
                  <Home className="h-5 w-5 shrink-0" />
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

        {/* Main content: preserve child layout */}
        <div
          className={[
            "min-w-0 transition-[padding] duration-200",
            isCollapsed ? "md:pl-20" : "md:pl-56",
          ].join(" ")}
        >
          {supportModeActive ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 md:px-8">
              <p>
                <strong>Company support · {access?.supportPage}</strong> ·{" "}
                {access?.supportEditAllowed
                  ? `CRUD on ${access.supportPage}; other pages are view only.`
                  : "All pages are view only."}{" "}
                Changes never affect live company data.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={endSupportState.isLoading}
                onClick={() => void leaveSupportMode()}
              >
                {endSupportState.isLoading ? "Ending..." : "Exit support mode"}
              </Button>
            </div>
          ) : null}
          <DashboardHeader />
          <main className="min-w-0">
            {accessLoading ? (
              <p role="status" className="p-6 text-sm text-slate-500">
                Loading company modules…
              </p>
            ) : accessError || !access ? (
              <p role="status" className="p-6 text-sm text-slate-600">
                Could not load company modules. Refresh the page to try again.
              </p>
            ) : currentRouteDisabled ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <SupportModeProvider readOnly={supportReadOnly}>
                <Outlet />
              </SupportModeProvider>
            )}
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
};

export default Sidebar;
