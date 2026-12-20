import { useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { useRecordActivityPageViewMutation } from "@/redux/features/settings/settingsApi";
import type { RootState } from "@/redux/store";
import { SUPPORT_SESSION_STORAGE_KEY } from "@/redux/api/baseApi";

const routeMetadata: Record<string, { title: string; description: string }> = {
  "/service": {
    title: "Individual Wash Options | Ultimate Car Wash",
    description: "Explore individual wash options and book a one-time service.",
  },
  "/": {
    title: "Sign In | Ultimate Car Wash",
    description: "Sign in to manage your Ultimate Car Wash bookings and account.",
  },
  "/login": {
    title: "Admin Sign In | Ultimate Car Wash",
    description: "Sign in to the Ultimate Car Wash management portal.",
  },
  "/customer/login": {
    title: "Customer Sign In | Ultimate Car Wash",
    description: "Sign in to book and manage your car wash services.",
  },
  "/customer/register": {
    title: "Create Customer Account | Ultimate Car Wash",
    description: "Create an account to book and manage car wash appointments.",
  },
  "/super-admin/login": {
    title: "Super Admin Sign In | Ultimate Car Wash",
    description: "Sign in to manage platform-wide companies, plans and security.",
  },
  "/super-admin/register": {
    title: "Register Super Admin | Ultimate Car Wash",
    description: "Set up the initial Super Admin account for the platform.",
  },
  "/forgot-password": {
    title: "Reset Password | Ultimate Car Wash",
    description: "Request a secure code to reset your Ultimate Car Wash password.",
  },
  "/dashboard": {
    title: "Operations Overview | Ultimate Car Wash",
    description: "Monitor bookings, revenue, wash services, customers and workers.",
  },
  "/dashboard/company": {
    title: "Company Details | Ultimate Car Wash",
    description: "View the registered company linked to this workspace.",
  },
  "/dashboard/activity-logs": {
    title: "Platform Activity Logs | Ultimate Car Wash",
    description: "Review platform-wide activity for accounts and applications.",
  },
  "/dashboard/booking": {
    title: "Bookings | Ultimate Car Wash",
    description: "View and manage car wash bookings.",
  },
  "/dashboard/bookingsNew": {
    title: "Booking Management | Ultimate Car Wash",
    description: "Manage customer appointments and booking details.",
  },
  "/dashboard/allUser": {
    title: "User & Admin Access | Ultimate Car Wash",
    description: "Review account roles and control sign-in access.",
  },
  "/dashboard/addService": {
    title: "Add Website Service Listing | Ultimate Car Wash",
    description: "Create a public-facing service listing.",
  },
  "/dashboard/allService": {
    title: "Website Service Listings | Ultimate Car Wash",
    description: "Manage public-facing information separately from bookable wash options.",
  },
  "/dashboard/society": {
    title: "Society Management | Ultimate Car Wash",
    description: "Manage customer societies and service locations.",
  },
  "/dashboard/flat": {
    title: "Flat Management | Ultimate Car Wash",
    description: "Manage registered flats and residential details.",
  },
  "/dashboard/car": {
    title: "Car Management | Ultimate Car Wash",
    description: "View and manage customer vehicles.",
  },
  "/dashboard/inventory": {
    title: "Inventory Management | Ultimate Car Wash",
    description: "Track society stock, suppliers, purchases and inventory movements.",
  },
  "/dashboard/plan": {
    title: "Membership Plans & Pricing | Ultimate Car Wash",
    description: "Configure membership plans customers can purchase.",
  },
  "/dashboard/offers": {
    title: "Offers | Ultimate Car Wash",
    description: "Manage customer offers and promotions.",
  },
  "/dashboard/memberships": {
    title: "Customer Memberships | Ultimate Car Wash",
    description: "Manage purchased customer memberships and wash entitlements.",
  },
  "/dashboard/wash-services": {
    title: "Wash Service Catalog | Ultimate Car Wash",
    description: "Manage individual wash options available for booking and membership plans.",
  },
  "/dashboard/workers/shifts": {
    title: "Worker Shift Scheduling | Ultimate Car Wash",
    description: "Create and manage worker shifts for service coverage.",
  },
  "/dashboard/workers": {
    title: "Worker Management | Ultimate Car Wash",
    description: "Manage car wash workers and assignments.",
  },
  "/dashboard/attendance": {
    title: "Attendance Reports | Ultimate Car Wash",
    description: "Review worker attendance reports.",
  },
  "/dashboard/reports": {
    title: "Reports & Analytics | Ultimate Car Wash",
    description: "Review booking, revenue, society and worker performance.",
  },
  "/dashboard/leave-payroll": {
    title: "Leave Requests | Ultimate Car Wash",
    description: "Review and manage worker leave requests.",
  },
  "/dashboard/pause-tasks": {
    title: "Pause Task Requests | Ultimate Car Wash",
    description: "Review worker pause requests and reassign or reschedule tasks.",
  },
  "/dashboard/leave-payroll/payroll": {
    title: "Worker Payroll | Ultimate Car Wash",
    description: "Generate payroll and manage worker payslips.",
  },
  "/dashboard/payments": {
    title: "Payment Transactions | Ultimate Car Wash",
    description: "Review car wash payment transactions.",
  },
  "/dashboard/cash-collections": {
    title: "Cash Collections | Ultimate Car Wash",
    description: "Track cash reported by workers and payments resolved by admins.",
  },
  "/dashboard/customers": {
    title: "Customer Management | Ultimate Car Wash",
    description: "Review and manage customer accounts.",
  },
  "/dashboard/booking-assignment": {
    title: "Booking Assignments | Ultimate Car Wash",
    description: "Assign car wash bookings to workers.",
  },
  "/dashboard/support": {
    title: "Complaint & Support | Ultimate Car Wash",
    description: "Review customer requests, respond and manage ticket status.",
  },
  "/dashboard/platform-support": {
    title: "Platform Support Requests | Ultimate Car Wash",
    description: "Manage support requests requiring Super Admin access.",
  },
  "/dashboard/settings": {
    title: "Settings & Permissions | Ultimate Car Wash",
    description: "Configure booking behavior and manage administrator access roles.",
  },
  "/dashboard/super-admin": {
    title: "Platform Overview | Ultimate Car Wash",
    description: "Review platform health, company onboarding and administration.",
  },
  "/dashboard/super-admin/companies": {
    title: "Companies | Ultimate Car Wash",
    description: "Register and manage isolated company workspaces.",
  },
  "/dashboard/super-admin/administrators": {
    title: "Company Administrators | Ultimate Car Wash",
    description: "Create company-scoped admins and manage their sign-in access.",
  },
  "/dashboard/super-admin/plans": {
    title: "Platform Plans | Ultimate Car Wash",
    description: "Manage subscription plans, pricing, quotas and included modules.",
  },
  "/dashboard/super-admin/subscriptions": {
    title: "Company Subscriptions | Ultimate Car Wash",
    description: "Review and manage company platform subscriptions.",
  },
  "/dashboard/super-admin/features": {
    title: "Company Features | Ultimate Car Wash",
    description: "Configure which platform modules are available to each company.",
  },
  "/dashboard/super-admin/branding": {
    title: "Company Branding | Ultimate Car Wash",
    description: "Manage company-specific names, logos and brand settings.",
  },
  "/dashboard/super-admin/reports": {
    title: "Company Reports | Ultimate Car Wash",
    description: "Compare company performance and export platform reports.",
  },
  "/dashboard/super-admin/imports": {
    title: "Company Data Imports | Ultimate Car Wash",
    description: "Import validated records into a selected company workspace.",
  },
  "/dashboard/super-admin/support": {
    title: "Company Support Requests | Ultimate Car Wash",
    description: "Review support tickets with explicitly granted company access.",
  },
  "/dashboard/super-admin/audit": {
    title: "Super Admin Audit History | Ultimate Car Wash",
    description: "Review platform administration and access events.",
  },
  "/dashboard/super-admin/security": {
    title: "Security & Active Sessions | Ultimate Car Wash",
    description: "Review Super Admin devices and end unrecognized sessions.",
  },
  "/worker": {
    title: "Worker Dashboard | Ultimate Car Wash",
    description: "View assigned car wash work and updates.",
  },
  "/worker/company": {
    title: "Company Details | Ultimate Car Wash",
    description: "View the company workspace linked to your worker account.",
  },
  "/bookings": {
    title: "My Schedule | Ultimate Car Wash",
    description: "View your assigned car wash jobs by date and time.",
  },
  "/profile": {
    title: "Worker Profile | Ultimate Car Wash",
    description: "View your worker account profile.",
  },
  "/worker/attendance": {
    title: "Worker Attendance | Ultimate Car Wash",
    description: "Record and review your work attendance.",
  },
  "/worker/attendance/report": {
    title: "Attendance Report | Ultimate Car Wash",
    description: "Review your worker attendance history.",
  },
  "/worker/leave-payroll": {
    title: "Leave Requests | Ultimate Car Wash",
    description: "Request leave and track your leave approvals.",
  },
  "/worker/pause-tasks": {
    title: "Pause Task Requests | Ultimate Car Wash",
    description: "Track your task pause requests and administrator decisions.",
  },
  "/worker/leave-payroll/payslips": {
    title: "My Payslips | Ultimate Car Wash",
    description: "Review and print your available payroll payslips.",
  },
  "/worker/cash-transactions": {
    title: "Cash Transactions | Ultimate Car Wash",
    description: "Review cash transactions recorded by you as a worker.",
  },
  "/customer": {
    title: "Customer Dashboard | Ultimate Car Wash",
    description: "Manage your car wash account and bookings.",
  },
  "/customer/company": {
    title: "Company Details | Ultimate Car Wash",
    description: "View the company workspace linked to your customer account.",
  },
  "/customer/profile": {
    title: "Customer Profile | Ultimate Car Wash",
    description: "View and manage your customer profile.",
  },
  "/customer/society": {
    title: "My Society | Ultimate Car Wash",
    description: "Manage the society linked to your customer account.",
  },
  "/customer/flat": {
    title: "My Flat | Ultimate Car Wash",
    description: "Manage your registered flat details.",
  },
  "/customer/car": {
    title: "My Cars | Ultimate Car Wash",
    description: "Manage vehicles registered to your account.",
  },
  "/customer/book-service": {
    title: "Book a Car Wash | Ultimate Car Wash",
    description: "Book an individual wash or use an active purchased membership.",
  },
  "/customer/bookings": {
    title: "My Bookings | Ultimate Car Wash",
    description: "Review one-time washes and appointments covered by memberships.",
  },
  "/customer/transactions": {
    title: "Payment History | Ultimate Car Wash",
    description: "Review your online and cash payments for bookings and memberships.",
  },
  "/customer/wallet": {
    title: "My Wallet | Ultimate Car Wash",
    description: "Recharge your wallet, use eligible balances and redeem loyalty points.",
  },
  "/customer/status": {
    title: "Work Status | Ultimate Car Wash",
    description: "Track the status of your car wash service.",
  },
  "/customer/memberships": {
    title: "Membership Plans | Ultimate Car Wash",
    description: "Purchase a multi-wash plan and review your purchased memberships.",
  },
  "/customer/support": {
    title: "Complaints & Support | Ultimate Car Wash",
    description: "Submit a support request and follow its status and replies.",
  },
};

const pageMetadata = (pathname: string) => {
  if (routeMetadata[pathname]) return routeMetadata[pathname];

  if (pathname.startsWith("/dashboard/editService/")) {
    return {
      title: "Edit Website Service Listing | Ultimate Car Wash",
      description: "Update public-facing service information.",
    };
  }
  if (pathname.startsWith("/service/")) {
    return {
      title: "Individual Wash Option | Ultimate Car Wash",
      description: "View details for an individual wash option.",
    };
  }

  return {
    title: "Page Not Found | Ultimate Car Wash",
    description: "The requested page could not be found.",
  };
};

const setMetaContent = (
  attribute: "name" | "property",
  key: string,
  content: string,
) => {
  let element = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`,
  );
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.append(element);
  }
  element.content = content;
};

const RouteMetadata = () => {
  const { pathname } = useLocation();
  const token = useSelector((state: RootState) => state.auth.token);
  const [recordPageView] = useRecordActivityPageViewMutation();
  const lastTrackedPage = useRef("");

  useEffect(() => {
    const normalizedPath = pathname.replace(/\/+$/, "") || "/";
    const { title, description } = pageMetadata(normalizedPath);
    document.title = title;
    setMetaContent("name", "description", description);
    setMetaContent("property", "og:title", title);
    setMetaContent("property", "og:description", description);
    setMetaContent(
      "property",
      "og:image",
      `${window.location.origin}/ultimate-car-wash-logo-8-300x116.png`,
    );
    setMetaContent(
      "property",
      "og:image:alt",
      "Ultimate Car Wash and Valet Centre logo",
    );
    setMetaContent("name", "twitter:title", title);
    setMetaContent("name", "twitter:description", description);
    setMetaContent(
      "name",
      "twitter:image",
      `${window.location.origin}/ultimate-car-wash-logo-8-300x116.png`,
    );
    if (!token) {
      lastTrackedPage.current = "";
      return;
    }
    if (window.sessionStorage.getItem(SUPPORT_SESSION_STORAGE_KEY)) return;
    if (lastTrackedPage.current !== normalizedPath) {
      lastTrackedPage.current = normalizedPath;
      recordPageView({ path: normalizedPath });
    }
  }, [pathname, recordPageView, token]);

  return <Outlet />;
};

export default RouteMetadata;
