import { useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useSelector } from "react-redux";
import { useRecordActivityPageViewMutation } from "@/redux/features/settings/settingsApi";
import type { RootState } from "@/redux/store";
import { SUPPORT_SESSION_STORAGE_KEY } from "@/redux/api/baseApi";

const routeMetadata: Record<string, { title: string; description: string }> = {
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
  "/forgot-password": {
    title: "Reset Password | Ultimate Car Wash",
    description: "Request a secure code to reset your Ultimate Car Wash password.",
  },
  "/dashboard": {
    title: "Admin Dashboard | Ultimate Car Wash",
    description: "Review car wash operations and booking activity.",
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
    title: "User Management | Ultimate Car Wash",
    description: "Manage user access and account status.",
  },
  "/dashboard/addService": {
    title: "Add a Service | Ultimate Car Wash",
    description: "Create a car wash service offering.",
  },
  "/dashboard/allService": {
    title: "Service Management | Ultimate Car Wash",
    description: "Review and manage available car wash services.",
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
  "/dashboard/plan": {
    title: "Plan Management | Ultimate Car Wash",
    description: "Manage car wash plans and pricing.",
  },
  "/dashboard/offers": {
    title: "Offers | Ultimate Car Wash",
    description: "Manage customer offers and promotions.",
  },
  "/dashboard/memberships": {
    title: "Membership Management | Ultimate Car Wash",
    description: "Review and manage customer memberships.",
  },
  "/dashboard/wash-services": {
    title: "Wash Services | Ultimate Car Wash",
    description: "Manage wash service options and details.",
  },
  "/dashboard/workers": {
    title: "Worker Management | Ultimate Car Wash",
    description: "Manage car wash workers and assignments.",
  },
  "/dashboard/attendance": {
    title: "Attendance Reports | Ultimate Car Wash",
    description: "Review worker attendance reports.",
  },
  "/dashboard/leave-payroll": {
    title: "Leave Requests | Ultimate Car Wash",
    description: "Review and manage worker leave requests.",
  },
  "/dashboard/leave-payroll/payroll": {
    title: "Worker Payroll | Ultimate Car Wash",
    description: "Generate payroll and manage worker payslips.",
  },
  "/dashboard/payments": {
    title: "Payment Transactions | Ultimate Car Wash",
    description: "Review car wash payment transactions.",
  },
  "/dashboard/customers": {
    title: "Customer Management | Ultimate Car Wash",
    description: "Review and manage customer accounts.",
  },
  "/dashboard/booking-assignment": {
    title: "Booking Assignments | Ultimate Car Wash",
    description: "Assign car wash bookings to workers.",
  },
  "/worker": {
    title: "Worker Dashboard | Ultimate Car Wash",
    description: "View assigned car wash work and updates.",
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
    description: "Choose a service and schedule a car wash appointment.",
  },
  "/customer/bookings": {
    title: "My Bookings | Ultimate Car Wash",
    description: "Review your upcoming and previous car wash bookings.",
  },
  "/customer/status": {
    title: "Work Status | Ultimate Car Wash",
    description: "Track the status of your car wash service.",
  },
  "/customer/memberships": {
    title: "My Memberships | Ultimate Car Wash",
    description: "Review your car wash membership details.",
  },
};

const pageMetadata = (pathname: string) => {
  if (routeMetadata[pathname]) return routeMetadata[pathname];

  if (pathname.startsWith("/dashboard/editService/")) {
    return {
      title: "Edit Service | Ultimate Car Wash",
      description: "Update the details of a car wash service.",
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
