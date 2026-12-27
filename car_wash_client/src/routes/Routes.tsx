import { createBrowserRouter, Navigate } from "react-router-dom";
import ErrorPage from "@/pages/ErrorPage/ErrorPage";
import { RouteErrorFallback } from "@/components/layout/AppErrorBoundary";
import Login from "@/pages/Login/Login";
import { Dashboard } from "@/components/layout/DashboardLayout";
import DashboardHomeEntry from "@/pages/Dashboard/DashboardHome/DashboardHomeEntry";
import AllUser from "@/pages/Dashboard/AllUser/AllUser";
import ProtectedRoute from "@/components/layout/ProtectedRoute";
import AddService from "@/pages/Dashboard/AddService/AddService";
import AllService from "@/pages/Dashboard/AllService/AllService";
import Society from "@/pages/Dashboard/Society/Society";
import Flat from "@/pages/Dashboard/Flat/Flat";
import Car from "@/pages/Dashboard/Car/Car";
import Plan from "@/pages/Dashboard/Plan/Plan";
import Membership from "@/pages/Dashboard/Membership/Membership";
import WashServicePage from "@/pages/Dashboard/wash-services/WashServicePage";
import ComplimentaryWashServicePage from "@/pages/Dashboard/wash-services/ComplimentaryWashServicePage";
import BookingPage from "@/pages/Dashboard/bookingNew/BookingPage";
import Worker from "@/pages/Dashboard/Worker/Worker";
import ShiftScheduling from "@/pages/Dashboard/Worker/ShiftScheduling";
import BookingAssignment from "@/pages/Dashboard/BookingAssignment/BookingAssignment";
import { WorkerDashboardLayout } from "@/components/layout/WorkerDashboardLayout";
import WorkerDashboard from "@/pages/WorkerDashboard/WorkerDashboard";
import AssignedBookings from "@/pages/WorkerDashboard/AssignedBookings/AssignedBookings";
import Profile from "@/pages/WorkerDashboard/Profile/Profile";
import CustomerDashboardLayout from "@/components/layout/CustomerDashboardLayout";
import CustomerDashboard from "@/pages/CustomerDashboard/CustomerDashboard";
import CustomerProfile from "@/pages/CustomerDashboard/CustomerProfile";
import CustomerRegister from "@/pages/Login/CustomerRegister";
import CustomerSociety from "@/pages/CustomerDashboard/CustomerSociety/CustomerSociety";
import CFlat from "@/pages/CustomerDashboard/CustomerFlat/CFlat";
import CCar from "@/pages/CustomerDashboard/CustomerCars/CCar";
import CustomerBookings from "@/pages/CustomerDashboard/CustomerBookings";
import FreeTrialBooking from "@/pages/CustomerDashboard/FreeTrialBooking";
import FreeTrialBookings from "@/pages/Dashboard/BookingAssignment/FreeTrialBookings";
import CustomerPaymentHistory from "@/pages/CustomerDashboard/CustomerPaymentHistory";
import CustomerWallet from "@/pages/CustomerDashboard/CustomerWallet";
import CustomerWorkStatus from "@/pages/CustomerDashboard/CustomerWorkStatus";
import CustomerMemberships from "@/pages/CustomerDashboard/CustomerMemberships";
import ForgotPassword from "@/pages/Login/ForgotPassword";
import CustomerManagement from "@/pages/Dashboard/Customer/Customer";
import Offers from "@/pages/Dashboard/Offers/Offers";
import AttendanceReport from "@/pages/Dashboard/Attendance/AttendanceReport";
import PaymentTransactions from "@/pages/Dashboard/Payments/PaymentTransactions";
import CashCollections from "@/pages/Dashboard/Payments/CashCollections";
import WorkerAttendance from "@/pages/WorkerDashboard/Attendance/WorkerAttendance";
import WorkerAttendanceReport from "@/pages/WorkerDashboard/Attendance/WorkerAttendanceReport";
import WorkerCashTransactions from "@/pages/WorkerDashboard/CashTransactions/WorkerCashTransactions";
import EditServicePage from "@/pages/Dashboard/AllService/EditServicePage";
import RouteMetadata from "@/components/RouteMetadata";
import LeavePayroll from "@/pages/Dashboard/LeavePayroll/LeavePayroll";
import WorkerLeavePayroll from "@/pages/WorkerDashboard/LeavePayroll/WorkerLeavePayroll";
import ReportsAnalytics from "@/pages/Dashboard/Reports/ReportsAnalytics";
import AnnouncementManagement from "@/pages/Dashboard/NotificationAnnouncements/AnnouncementManagement";
import InventoryManagement from "@/pages/Dashboard/Inventory/InventoryManagement";
import ComplaintManagement from "@/pages/Dashboard/Complaints/ComplaintManagement";
import PlatformSupportRequests from "@/pages/Dashboard/PlatformSupportRequests";
import CustomerSupport from "@/pages/CustomerDashboard/CustomerSupport";
import SettingsPermissions from "@/pages/Dashboard/Settings/SettingsPermissions";
import SuperAdmin from "@/pages/Dashboard/SuperAdmin/SuperAdmin";
import ActivityLogs from "@/pages/Dashboard/SuperAdmin/ActivityLogs";
import AdministratorsPage from "@/pages/Dashboard/SuperAdmin/AdministratorsPage";
import AuditHistoryPage from "@/pages/Dashboard/SuperAdmin/AuditHistoryPage";
import CompaniesPage from "@/pages/Dashboard/SuperAdmin/CompaniesPage";
import CompanyBrandingPage from "@/pages/Dashboard/SuperAdmin/CompanyBrandingPage";
import CompanyFeaturesPage from "@/pages/Dashboard/SuperAdmin/CompanyFeaturesPage";
import CompanySubscriptionsPage from "@/pages/Dashboard/SuperAdmin/CompanySubscriptionsPage";
import CompanySupportPage from "@/pages/Dashboard/SuperAdmin/CompanySupportPage";
import DataImportsPage from "@/pages/Dashboard/SuperAdmin/DataImportsPage";
import PlansPage from "@/pages/Dashboard/SuperAdmin/PlansPage";
import ReportsPage from "@/pages/Dashboard/SuperAdmin/ReportsPage";
import SecuritySessionsPage from "@/pages/Dashboard/SuperAdmin/SecuritySessionsPage";
import SuperAdminDataDeletionPage from "@/pages/Dashboard/SuperAdmin/SuperAdminDataDeletionPage";
import { SuperAdminRouteGuard } from "@/pages/Dashboard/SuperAdmin/SuperAdminRouteGuard";
import SuperAdminLogin from "@/pages/Login/SuperAdminLogin";
import SuperAdminRegister from "@/pages/Login/SuperAdminRegister";
import { useGetMyAdminAccessQuery } from "@/redux/features/settings/settingsApi";
import CompanyDetails from "@/pages/Company/CompanyDetails";
import MyCompanyDetailsRoute from "@/pages/Company/MyCompanyDetailsRoute";

const ComplaintAccessRoute = () => {
  const { data, isLoading } = useGetMyAdminAccessQuery();
  const access = data?.data;
  const canViewComplaints = Boolean(
    access?.isSuperAdmin ||
      (access?.features?.support === true &&
        (access.permissions.support.view || access.permissions.support.manage)),
  );

  if (isLoading) {
    return <p role="status" className="p-6 text-sm text-slate-500">Loading…</p>;
  }
  if (!canViewComplaints) return <Navigate to="/dashboard" replace />;
  return <ComplaintManagement />;
};

const routes = createBrowserRouter([
  {
    element: <RouteMetadata />,
    errorElement: <RouteErrorFallback />,
    children: [
  {
    path: "/",
    
    children: [
      {
        index: true,
        element: <Login />,
      },
    
    ],
  },
  {
    path: "/login",
    element: <Login />,
    errorElement: <RouteErrorFallback />,
  },
  {
    path: "/super-admin/login",
    element: <SuperAdminLogin />,
    errorElement: <RouteErrorFallback />,
  },
  {
    path: "/super-admin/register",
    element: <SuperAdminRegister />,
    errorElement: <RouteErrorFallback />,
  },
  {
    path: "/customer/login",
    element: <Login />,
    errorElement: <RouteErrorFallback />,
  },
  {
    path: "/forgot-password",
    element: <ForgotPassword />,
    errorElement: <RouteErrorFallback />,
  },
  {
    path: "/customer/register",
    element: <CustomerRegister />,
    errorElement: <RouteErrorFallback />,
  },
  {
    path: "/",
    element: (
      <ProtectedRoute role={["admin", "superadmin"]}>
        <Dashboard />
      </ProtectedRoute>
    ),
    children: [
      {
        path: "dashboard",
        element: <DashboardHomeEntry />,
      },
      {
        path: "dashboard/company",
        element: <MyCompanyDetailsRoute />,
      },
      {
        path: "dashboard/booking",
        element: <Navigate to="/dashboard/bookingsNew" replace />,
      },
      {
        path: "dashboard/allUser",
        element: <AllUser />,
      },
      {
        path: "dashboard/addService",
        element: <AddService />,
      },
      {
        path: "dashboard/allService",
        element: <AllService />,
      },
      {
        path: "dashboard/editService/:id",
        element: <EditServicePage />,
      },
      {
        path: "dashboard/society",
        element: <Society />,
      },
      {
        path: "dashboard/flat",
        element: <Flat />,
      },
      {
        path: "dashboard/car",
        element: <Car />,
      },
      {
        path: "dashboard/plan",
        element: <Plan />,
      },
      {
        path: "dashboard/offers",
        element: <Offers />,
      },
      {
        path: "dashboard/announcements",
        element: <AnnouncementManagement />,
      },
      {
        path: "dashboard/memberships",
        element: <Membership />,
      },
      {
        path: "dashboard/wash-services",
        element: <WashServicePage />,
      },
      {
        path: "dashboard/free-wash-services",
        element: <ComplimentaryWashServicePage />,
      },
      {
        path: "dashboard/bookingsNew",
        element: <BookingPage />,
      },
      {
        path: "dashboard/bookings/single-wash",
        element: <BookingPage flow="individual" />,
      },
      {
        path: "dashboard/bookings/membership-wash",
        element: <BookingPage flow="membership" />,
      },
      {
        path: "dashboard/bookings/complimentary",
        element: <BookingPage flow="complimentary" />,
      },
      {
        path: "dashboard/workers/shifts",
        element: <ShiftScheduling />,
      },
      {
        path: "dashboard/workers",
        element: <Worker />,
      },
      {
        path: "dashboard/attendance",
        element: <AttendanceReport />,
      },
      {
        path: "dashboard/reports",
        element: <ReportsAnalytics />,
      },
      {
        path: "dashboard/inventory",
        element: <InventoryManagement />,
      },
      {
        path: "dashboard/support",
        element: <ComplaintAccessRoute />,
      },
      {
        path: "dashboard/platform-support",
        element: <PlatformSupportRequests />,
      },
      {
        path: "dashboard/settings",
        element: <SettingsPermissions />,
      },
      {
        path: "dashboard/super-admin",
        element: <SuperAdminRouteGuard />,
        children: [
          {
            index: true,
            element: <SuperAdmin />,
          },
          {
            path: "companies",
            element: <CompaniesPage />,
          },
          {
            path: "administrators",
            element: <AdministratorsPage />,
          },
          {
            path: "plans",
            element: <PlansPage />,
          },
          {
            path: "subscriptions",
            element: <CompanySubscriptionsPage />,
          },
          {
            path: "features",
            element: <CompanyFeaturesPage />,
          },
          {
            path: "branding",
            element: <CompanyBrandingPage />,
          },
          {
            path: "reports",
            element: <ReportsPage />,
          },
          {
            path: "imports",
            element: <DataImportsPage />,
          },
          {
            path: "support",
            element: <CompanySupportPage />,
          },
          {
            path: "deletion-requests",
            element: <SuperAdminDataDeletionPage />,
          },
          {
            path: "audit",
            element: <AuditHistoryPage />,
          },
          {
            path: "security",
            element: <SecuritySessionsPage />,
          },
        ],
      },
      {
        path: "dashboard/activity-logs",
        element: <ActivityLogs />,
      },
      {
        path: "dashboard/leave-payroll",
        element: <LeavePayroll />,
      },
      {
        path: "dashboard/pause-tasks",
        element: <LeavePayroll />,
      },
      {
        path: "dashboard/leave-payroll/payroll",
        element: <LeavePayroll />,
      },
      {
        path: "dashboard/payments",
        element: <PaymentTransactions />,
      },
      {
        path: "dashboard/cash-collections",
        element: <CashCollections />,
      },
      {
        path: "dashboard/customers",
        element: <CustomerManagement />,
      },
      {
        path: "dashboard/booking-assignment",
        element: <BookingAssignment />,
      },
      {
        path: "dashboard/trial-bookings",
        element: <FreeTrialBookings />,
      },
      //BookingAssignment
    ],
  },
  {
    path: "/",
    element: (
      <ProtectedRoute role="WORKER">
        <WorkerDashboardLayout />
      </ProtectedRoute>
    ),
    children: [
      {
        path: "/worker",
        element: <WorkerDashboard />,
      },
      {
        path: "/bookings",
        element: <AssignedBookings />,
      },
      {
        path: "/profile",
        element: <Profile />,
      },
      {
        path: "/worker/company",
        element: <CompanyDetails />,
      },
      {
        path: "/worker/attendance",
        element: <WorkerAttendance />,
      },
      {
        path: "/worker/attendance/report",
        element: <WorkerAttendanceReport />,
      },
      {
        path: "/worker/cash-transactions",
        element: <WorkerCashTransactions />,
      },
      {
        path: "/worker/leave-payroll",
        element: <WorkerLeavePayroll />,
      },
      {
        path: "/worker/pause-tasks",
        element: <WorkerLeavePayroll />,
      },
      {
        path: "/worker/leave-payroll/payslips",
        element: <WorkerLeavePayroll />,
      },
    ],
  },
  {
    path: "/customer",
    element: (
      <ProtectedRoute role="CUSTOMER">
        <CustomerDashboardLayout />
      </ProtectedRoute>
    ),
    children: [
      {
        index: true,
        element: <CustomerDashboard />,
      },
      {
        path: "profile",
        element: <CustomerProfile />,
      },
      {
        path: "company",
        element: <CompanyDetails />,
      },
      {
        path: "society",
        element: <CustomerSociety />,
      },
      {
        path: "flat",
        element: <CFlat />,
      },
      {
        path: "car",
        element: <CCar />,
      },
      {
        path: "book-service",
        element: <Navigate to="/customer/bookings/single-wash" replace />,
      },
      {
        path: "bookings/single-wash",
        element: (
          <CustomerBookings
            openBookingOnLoad
            bookingMode="Individual"
          />
        ),
      },
      {
        path: "bookings/membership-wash",
        element: (
          <CustomerBookings
            openBookingOnLoad
            bookingMode="Membership"
          />
        ),
      },
      {
        path: "bookings/free-trial",
        element: <FreeTrialBooking />,
      },
      {
        path: "bookings",
        element: <CustomerBookings />,
      },
      {
        path: "schedule-requests",
        element: <CustomerBookings initialHistoryType="Requests" />,
      },
      {
        path: "transactions",
        element: <CustomerPaymentHistory />,
      },
      {
        path: "wallet",
        element: <CustomerWallet />,
      },
      {
        path: "status",
        element: <CustomerWorkStatus />,
      },
      {
        path: "memberships",
        element: <CustomerMemberships />,
      },
      {
        path: "support",
        element: <CustomerSupport />,
      },
    ],
  },
  {
    path: "*",
    element: <ErrorPage />,
  },
    ],
  },
]);

export default routes;
