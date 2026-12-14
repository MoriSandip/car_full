import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  CircleX,
  Download,
  FileUp,
  Layers3,
  Pencil,
  Plus,
  Power,
  PowerOff,
  Save,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import ImagePreview from "@/components/ImagePreview";
import IconActionButton from "@/components/IconActionButton";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useCreatePlatformPlanMutation,
  useLazyDownloadCompanyReportQuery,
  useGetCompanyReportsQuery,
  useGetPlatformPlansQuery,
  useImportCompanyDataMutation,
  useUpdateCompanyBrandingMutation,
  useUpdateCompanyFeaturesMutation,
  useUpdateCompanySubscriptionMutation,
  useUpdatePlatformPlanMutation,
  type Company,
  type CompanyBranding,
  type CompanyDataImportResult,
  type CompanyFeatures,
  type CompanyLimits,
  type PlatformPlan,
} from "@/redux/features/settings/settingsApi";
import { parseCsv } from "@/utils/parseCsv";
import imageUpload from "@/utils/ImageUp";
import {
  getSupportedImageMimeType,
  MAX_IMAGE_UPLOAD_SIZE_BYTES,
} from "@/utils/imageLimits";
import { isDecimalInput, parsePriceInput } from "@/utils/decimalInput";
import SuperAdminMetrics from "./SuperAdminMetrics";

const defaultFeatures: CompanyFeatures = {
  bookings: true,
  customers: true,
  userManagement: false,
  societies: true,
  workers: true,
  inventory: false,
  offers: false,
  reports: false,
  memberships: true,
  payments: true,
  support: false,
  attendance: true,
  locationBasedAttendance: true,
  complaints: false,
  payroll: false,
  leaveManagement: false,
  employeeManagement: true,
  adminReports: false,
  adminSettings: false,
  automaticTaskAssignment: false,
  taskRescheduling: false,
  dataImportExport: false,
  customerCarQr: false,
  workerCarScan: false,
};

type VisibleCompanyFeature = Exclude<keyof CompanyFeatures, "customerCarQr">;

const featureLabels: Record<VisibleCompanyFeature, string> = {
  bookings: "Bookings",
  customers: "Customer management",
  userManagement: "User management",
  societies: "Societies",
  workers: "Workers",
  inventory: "Inventory",
  offers: "Offers",
  reports: "Reports",
  memberships: "Memberships",
  payments: "Payments",
  support: "Complaints & support",
  attendance: "Worker attendance",
  locationBasedAttendance: "Location-based attendance (required)",
  complaints: "Customer complaints",
  payroll: "Admin payroll",
  leaveManagement: "Admin leave management",
  employeeManagement: "Admin employee management",
  adminReports: "Admin reports",
  adminSettings: "Admin settings",
  automaticTaskAssignment: "Automatic task assignment",
  taskRescheduling: "Admin task rescheduling",
  dataImportExport: "Data import/export",
  workerCarScan: "Car QR workflow (customer QR + worker scan)",
};

const featureLabelEntries = Object.entries(featureLabels) as Array<
  [VisibleCompanyFeature, string]
>;

const importColumns: Record<
  CompanyDataImportResult["type"],
  { headers: string[]; required: string[]; label: string }
> = {
  customers: {
    headers: ["name", "email", "phone", "address", "password"],
    required: ["name", "email", "phone"],
    label: "Customers",
  },
  vehicles: {
    headers: [
      "societyId",
      "flatId",
      "ownerName",
      "ownerPhone",
      "ownerEmail",
      "registrationNumber",
      "make",
      "model",
      "color",
      "carType",
    ],
    required: [
      "societyId",
      "flatId",
      "ownerName",
      "ownerPhone",
      "registrationNumber",
      "make",
      "model",
      "color",
      "carType",
    ],
    label: "Vehicles",
  },
  services: {
    headers: ["name", "description", "price", "durationMinutes"],
    required: ["name", "price", "durationMinutes"],
    label: "Wash services",
  },
  workers: {
    headers: ["name", "email", "phone", "address", "monthlySalary", "password"],
    required: ["name", "email", "phone", "monthlySalary", "password"],
    label: "Workers",
  },
};

const getErrorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (typeof data === "object" && data !== null && "message" in data) {
      if (typeof data.message === "string") return data.message;
    }
  }
  return error instanceof Error ? error.message : "The request failed.";
};

const companyPlanId = (company: Company) =>
  typeof company.planId === "string"
    ? company.planId
    : company.planId?._id ?? "";

const dateForInput = (value?: string | null) =>
  value ? new Date(value).toISOString().slice(0, 10) : "";

const nullableLimit = (value: string) =>
  value.trim() === "" ? null : Number(value);

export const PlanCatalog = () => {
  const table = useServerTable("price");
  const plansQuery = useGetPlatformPlansQuery();
  const tablePlansQuery = useGetPlatformPlansQuery({
    page: table.page,
    limit: table.pageSize,
    sortBy: table.sortBy,
    sortOrder: table.sortOrder,
  });
  const [createPlan, createState] = useCreatePlatformPlanMutation();
  const [updatePlan, updateState] = useUpdatePlatformPlanMutation();
  const [formOpen, setFormOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlatformPlan | null>(null);
  const [pendingPlan, setPendingPlan] = useState<PlatformPlan | null>(null);
  const [planForm, setPlanForm] = useState({
    name: "",
    description: "",
    price: "0",
    currency: "INR",
    billingInterval: "MONTHLY" as "MONTHLY" | "YEARLY",
    maxBookingsPerMonth: "",
    maxWorkers: "",
    maxSocieties: "",
    features: { ...defaultFeatures },
  });
  const plans = plansQuery.data?.data ?? [];
  const listedPlans = tablePlansQuery.data?.data ?? [];
  const total = tablePlansQuery.data?.meta?.total ?? listedPlans.length;
  const totalPages = Math.max(1, Math.ceil(total / table.pageSize));
  const activePlans = plans.filter(({ isActive }) => isActive);
  const unlimitedPlans = plans.filter(
    ({ limits }) =>
      limits.maxBookingsPerMonth === null ||
      limits.maxWorkers === null ||
      limits.maxSocieties === null,
  );

  const resetForm = () => {
    setEditingPlan(null);
    setPlanForm({
      name: "",
      description: "",
      price: "0",
      currency: "INR",
      billingInterval: "MONTHLY",
      maxBookingsPerMonth: "",
      maxWorkers: "",
      maxSocieties: "",
      features: { ...defaultFeatures },
    });
  };

  const editPlan = (plan: PlatformPlan) => {
    setEditingPlan(plan);
    setPlanForm({
      name: plan.name,
      description: plan.description ?? "",
      price: String(plan.price),
      currency: plan.currency,
      billingInterval: plan.billingInterval,
      maxBookingsPerMonth: plan.limits.maxBookingsPerMonth?.toString() ?? "",
      maxWorkers: plan.limits.maxWorkers?.toString() ?? "",
      maxSocieties: plan.limits.maxSocieties?.toString() ?? "",
      features: { ...defaultFeatures, ...plan.features },
    });
    setFormOpen(true);
  };

  const createNewPlan = () => {
    resetForm();
    setFormOpen(true);
  };

  const submitPlan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const price = parsePriceInput(planForm.price);
    if (price === null) {
      toast.error("Enter a valid plan price.");
      return;
    }
    const carQrEnabled =
      planForm.features.workerCarScan && planForm.features.customerCarQr;
    const limits: CompanyLimits = {
      maxBookingsPerMonth: nullableLimit(planForm.maxBookingsPerMonth),
      maxWorkers: nullableLimit(planForm.maxWorkers),
      maxSocieties: nullableLimit(planForm.maxSocieties),
    };
    const payload = {
      name: planForm.name.trim(),
      description: planForm.description.trim(),
      price,
      currency: planForm.currency.trim().toUpperCase(),
      billingInterval: planForm.billingInterval,
      limits,
      features: {
        ...planForm.features,
        locationBasedAttendance: true,
        customerCarQr: carQrEnabled,
        workerCarScan: carQrEnabled,
      },
      isActive: editingPlan?.isActive ?? true,
    };
    try {
      if (editingPlan) {
        await updatePlan({ id: editingPlan._id, body: payload }).unwrap();
        toast.success("Subscription plan updated.");
      } else {
        await createPlan(payload).unwrap();
        toast.success("Subscription plan created.");
      }
      resetForm();
      setFormOpen(false);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const togglePlanStatus = async () => {
    if (!pendingPlan) return;
    try {
      await updatePlan({
        id: pendingPlan._id,
        body: { isActive: !pendingPlan.isActive },
      }).unwrap();
      toast.success(`Plan ${pendingPlan.isActive ? "deactivated" : "activated"}.`);
      setPendingPlan(null);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <>
      <SuperAdminMetrics
        metrics={[
          { label: "Plans", value: plans.length, detail: "Catalog entries", Icon: Layers3 },
          { label: "Active", value: activePlans.length, detail: "Available to assign", Icon: CheckCircle2 },
          { label: "Inactive", value: plans.length - activePlans.length, detail: "Not available", Icon: CircleX },
          { label: "Monthly", value: plans.filter(({ billingInterval }) => billingInterval === "MONTHLY").length, detail: "Billing interval", Icon: CalendarClock },
          { label: "Yearly", value: plans.filter(({ billingInterval }) => billingInterval === "YEARLY").length, detail: "Billing interval", Icon: CalendarClock },
          { label: "Unlimited", value: unlimitedPlans.length, detail: "At least one quota is unlimited", Icon: Users },
        ]}
      />
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Manual subscription plans</CardTitle>
            <CardDescription>
              Set pricing and limits here. Billing and renewal status are managed by
              the Super Admin; no automatic SaaS charge is made.
            </CardDescription>
          </div>
          <Button type="button" onClick={createNewPlan}>
            <Plus className="mr-2 h-4 w-4" />
            Create plan
          </Button>
        </CardHeader>
        <CardContent>
          {tablePlansQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-slate-500">Loading plans...</p>
          ) : tablePlansQuery.isError ? (
            <div className="space-y-3 py-8 text-center">
              <p role="alert" className="text-sm text-red-600">
                Could not load subscription plans.
              </p>
              <Button type="button" variant="outline" onClick={() => void tablePlansQuery.refetch()}>
                Retry
              </Button>
            </div>
          ) : listedPlans.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No plans created yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table className="min-w-[1100px]">
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Plan" sortKey="name" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Description" sortKey="description" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Price" sortKey="price" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Interval" sortKey="billingInterval" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Bookings / month" sortKey="maxBookingsPerMonth" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Workers" sortKey="maxWorkers" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Societies" sortKey="maxSocieties" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Status" sortKey="isActive" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listedPlans.map((plan) => (
                    <TableRow key={plan._id}>
                      <TableCell className="font-medium text-slate-900">{plan.name}</TableCell>
                      <TableCell>{plan.description || "—"}</TableCell>
                      <TableCell>
                        {new Intl.NumberFormat("en-IN", {
                          style: "currency",
                          currency: plan.currency || "INR",
                          maximumFractionDigits: 2,
                        }).format(plan.price)}
                      </TableCell>
                      <TableCell>{plan.billingInterval.toLowerCase()}</TableCell>
                      <TableCell>{plan.limits.maxBookingsPerMonth ?? "Unlimited"}</TableCell>
                      <TableCell>{plan.limits.maxWorkers ?? "Unlimited"}</TableCell>
                      <TableCell>{plan.limits.maxSocieties ?? "Unlimited"}</TableCell>
                      <TableCell>
                        <Badge variant={plan.isActive ? "default" : "outline"}>
                          {plan.isActive ? "ACTIVE" : "INACTIVE"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <IconActionButton label={`Edit ${plan.name}`} onClick={() => editPlan(plan)}>
                            <Pencil className="h-4 w-4" />
                          </IconActionButton>
                          <IconActionButton
                            label={`${plan.isActive ? "Deactivate" : "Activate"} ${plan.name}`}
                            disabled={updateState.isLoading}
                            onClick={() => setPendingPlan(plan)}>
                            {plan.isActive ? <PowerOff className="h-4 w-4" /> : <Power className="h-4 w-4" />}
                          </IconActionButton>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <ListPagination
                page={table.page}
                totalPages={totalPages}
                totalItems={total}
                pageSize={table.pageSize}
                itemLabel="plans"
                onPageChange={table.setPage}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) resetForm();
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingPlan ? `Edit ${editingPlan.name}` : "Create plan"}</DialogTitle>
            <DialogDescription>Configure the plan pricing, limits, and included modules.</DialogDescription>
          </DialogHeader>
          <form onSubmit={submitPlan} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="plan-name">Plan name</Label>
                <Input id="plan-name" maxLength={80} value={planForm.name}
                  onChange={(event) => setPlanForm({ ...planForm, name: event.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="plan-price">Price</Label>
                <Input id="plan-price" type="text" inputMode="decimal" pattern="[0-9]*([.][0-9]{0,2})?" value={planForm.price}
                  onChange={(event) => {
                    if (isDecimalInput(event.target.value)) {
                      setPlanForm({ ...planForm, price: event.target.value });
                    }
                  }} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="plan-currency">Currency</Label>
                <Input id="plan-currency" maxLength={3} value={planForm.currency}
                  onChange={(event) => setPlanForm({ ...planForm, currency: event.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="plan-interval">Billing interval</Label>
                <select id="plan-interval" value={planForm.billingInterval}
                  onChange={(event) => setPlanForm({
                    ...planForm,
                    billingInterval: event.target.value as "MONTHLY" | "YEARLY",
                  })}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="MONTHLY">Monthly</option>
                  <option value="YEARLY">Yearly</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="plan-description">Description</Label>
                <Input id="plan-description" maxLength={500} value={planForm.description}
                  onChange={(event) => setPlanForm({ ...planForm, description: event.target.value })} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {([
                ["maxBookingsPerMonth", "Bookings / month"],
                ["maxWorkers", "Active workers"],
                ["maxSocieties", "Societies"],
              ] as const).map(([field, label]) => (
                <div key={field} className="space-y-1">
                  <Label htmlFor={`plan-${field}`}>{label}</Label>
                  <Input id={`plan-${field}`} type="number" min="0" placeholder="Unlimited"
                    value={planForm[field]}
                    onChange={(event) => setPlanForm({ ...planForm, [field]: event.target.value })} />
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Included modules</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {featureLabelEntries.map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={
                        key === "locationBasedAttendance"
                          ? true
                          : key === "workerCarScan"
                          ? planForm.features.workerCarScan &&
                            planForm.features.customerCarQr
                          : planForm.features[key]
                      }
                      disabled={key === "locationBasedAttendance"}
                      onChange={(event) => setPlanForm({
                        ...planForm,
                        features: {
                          ...planForm.features,
                          [key]: event.target.checked,
                          ...(key === "workerCarScan"
                            ? { customerCarQr: event.target.checked }
                            : {}),
                        },
                      })} />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}
                disabled={createState.isLoading || updateState.isLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={createState.isLoading || updateState.isLoading}>
                <Save className="mr-2 h-4 w-4" />
                {createState.isLoading || updateState.isLoading
                  ? "Saving..."
                  : editingPlan ? "Save plan" : "Create plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(pendingPlan)}
        onOpenChange={(open) => {
          if (!open) setPendingPlan(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{pendingPlan?.isActive ? "Deactivate plan?" : "Activate plan?"}</DialogTitle>
            <DialogDescription>
              {pendingPlan?.name} will be {pendingPlan?.isActive ? "unavailable for new subscriptions" : "available for assignment"}.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingPlan(null)}
              disabled={updateState.isLoading}>Cancel</Button>
            <Button type="button" variant={pendingPlan?.isActive ? "destructive" : "default"}
              onClick={() => void togglePlanStatus()} disabled={updateState.isLoading}>
              {updateState.isLoading ? "Saving..." : pendingPlan?.isActive ? "Deactivate" : "Activate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
export const CompanyEntitlements = ({
  company,
  section,
}: {
  company: Company;
  section: "subscription" | "features";
}) => {
  const plansQuery = useGetPlatformPlansQuery();
  const [updateSubscription, subscriptionState] = useUpdateCompanySubscriptionMutation();
  const [updateFeatures, featuresState] = useUpdateCompanyFeaturesMutation();
  const allPlans = plansQuery.data?.data ?? [];
  const activePlans = allPlans.filter((plan) => plan.isActive);
  type UiSubscriptionStatus =
    | "UNASSIGNED"
    | "TRIAL"
    | "ACTIVE"
    | "PAST_DUE"
    | "SUSPENDED"
    | "CANCELLED";
  const [planId, setPlanId] = useState(companyPlanId(company));
  const currentPlan = allPlans.find((plan) => plan._id === planId);
  const selectablePlans =
    currentPlan && !currentPlan.isActive
    ? [...activePlans, currentPlan]
    : activePlans;
  const [status, setStatus] = useState<UiSubscriptionStatus>(
    company.subscriptionStatus ?? "UNASSIGNED",
  );
  const [paymentStatus, setPaymentStatus] = useState<
    "UNPAID" | "PENDING" | "PAID" | "OVERDUE"
  >(company.paymentStatus ?? "UNPAID");
  const [renewalAt, setRenewalAt] = useState(dateForInput(company.subscriptionRenewalAt));
  const [subscriptionPrice, setSubscriptionPrice] = useState(
    String(company.subscriptionPrice ?? 0),
  );
  const [subscriptionNotes, setSubscriptionNotes] = useState(
    company.subscriptionNotes ?? "",
  );
  const [features, setFeatures] = useState<CompanyFeatures>({
    ...defaultFeatures,
    ...company.features,
  });
  const limits = company.limits ?? {
    maxBookingsPerMonth: null,
    maxWorkers: null,
    maxSocieties: null,
  };
  const usage = company.usage ?? {
    bookingsThisMonth: 0,
    activeWorkers: 0,
    societies: 0,
  };

  useEffect(() => {
    setPlanId(companyPlanId(company));
    setStatus(company.subscriptionStatus ?? "UNASSIGNED");
    setPaymentStatus(company.paymentStatus ?? "UNPAID");
    setRenewalAt(dateForInput(company.subscriptionRenewalAt));
    setSubscriptionPrice(String(company.subscriptionPrice ?? 0));
    setSubscriptionNotes(company.subscriptionNotes ?? "");
    setFeatures({
      ...defaultFeatures,
      ...company.features,
      locationBasedAttendance: true,
    });
  }, [company]);

  const saveSubscription = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const price = parsePriceInput(subscriptionPrice);
    if (price === null) {
      toast.error("Enter a valid subscription price.");
      return;
    }
    try {
      await updateSubscription({
        id: company._id,
        planId: planId || null,
        status: status === "UNASSIGNED" ? "ACTIVE" : status,
        paymentStatus,
        startedAt: company.subscriptionStartedAt ?? new Date().toISOString(),
        renewalAt: renewalAt
          ? new Date(`${renewalAt}T23:59:59.999Z`).toISOString()
          : null,
        price,
        notes: subscriptionNotes,
      }).unwrap();
      toast.success("Company subscription updated.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const saveFeatures = async () => {
    try {
      const carQrEnabled =
        features.workerCarScan && features.customerCarQr;
      await updateFeatures({
        id: company._id,
        features: {
          ...features,
          locationBasedAttendance: true,
          workerCarScan: carQrEnabled,
          customerCarQr: carQrEnabled,
        },
      }).unwrap();
      toast.success("Company modules updated.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">{company.name}</p>
          {section === "subscription" ? (
            <p className="text-xs text-slate-500">
              Usage resets for bookings at the start of each UTC month.
            </p>
          ) : null}
        </div>
      </div>
      {section === "subscription" ? (
        <>
          {currentPlan ? (
            <p className="rounded-md bg-slate-50 p-3 text-sm text-slate-600">
              Included modules for <strong>{currentPlan.name}</strong>:{" "}
              {featureLabelEntries
                .filter(([key]) =>
                  key === "locationBasedAttendance"
                    ? true
                    : key === "workerCarScan"
                    ? currentPlan.features.workerCarScan &&
                      currentPlan.features.customerCarQr
                    : currentPlan.features[key],
                )
                .map(([, label]) => label)
                .join(", ") || "No modules enabled"}
            </p>
          ) : null}
          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <p>Bookings this month: <strong>{usage.bookingsThisMonth}</strong> / {limits.maxBookingsPerMonth ?? "Unlimited"}</p>
            <p>Active workers: <strong>{usage.activeWorkers}</strong> / {limits.maxWorkers ?? "Unlimited"}</p>
            <p>Societies: <strong>{usage.societies}</strong> / {limits.maxSocieties ?? "Unlimited"}</p>
          </div>
          <form onSubmit={saveSubscription} className="grid gap-3 border-t pt-4 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor={`plan-${company._id}`}>Plan</Label>
          <select
            id={`plan-${company._id}`}
            value={planId}
            onChange={(event) => {
              const nextPlanId = event.target.value;
              setPlanId(nextPlanId);
              setStatus(nextPlanId ? "ACTIVE" : "UNASSIGNED");
            }}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Unassigned / unlimited legacy access</option>
            {selectablePlans.map((plan) => (
              <option key={plan._id} value={plan._id}>
                {plan.name}{plan.isActive ? "" : " (Inactive, current only)"}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`subscription-status-${company._id}`}>Subscription status</Label>
          <select
            id={`subscription-status-${company._id}`}
            value={status}
            onChange={(event) => setStatus(event.target.value as UiSubscriptionStatus)}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {(!planId ? ["UNASSIGNED"] : ["TRIAL", "ACTIVE", "PAST_DUE", "SUSPENDED", "CANCELLED"]).map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`payment-status-${company._id}`}>Payment status</Label>
          <select
            id={`payment-status-${company._id}`}
            value={paymentStatus}
            onChange={(event) =>
              setPaymentStatus(event.target.value as typeof paymentStatus)
            }
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {["UNPAID", "PENDING", "PAID", "OVERDUE"].map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`renewal-${company._id}`}>Renewal date</Label>
          <Input
            id={`renewal-${company._id}`}
            type="date"
            value={renewalAt}
            onChange={(event) => setRenewalAt(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`price-${company._id}`}>Manual plan price</Label>
          <Input
            id={`price-${company._id}`}
            type="text"
            inputMode="decimal"
            pattern="[0-9]*([.][0-9]{0,2})?"
            value={subscriptionPrice}
            onChange={(event) => {
              if (isDecimalInput(event.target.value)) {
                setSubscriptionPrice(event.target.value);
              }
            }}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`subscription-notes-${company._id}`}>
            Payment reference / admin note
          </Label>
          <Input
            id={`subscription-notes-${company._id}`}
            maxLength={1000}
            value={subscriptionNotes}
            onChange={(event) => setSubscriptionNotes(event.target.value)}
          />
        </div>
        <div className="flex items-end">
          <Button type="submit" disabled={subscriptionState.isLoading}>
            Save subscription
          </Button>
        </div>
          </form>
        </>
      ) : null}
      {section === "features" ? (
        <div className="border-t pt-4">
        <div className="mb-2 flex items-center justify-between">
          <div>
            <p className="font-medium">Company feature controls</p>
            {currentPlan ? (
              <p className="text-xs text-slate-500">
                {currentPlan.name} is the maximum available module set.
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                No plan is assigned. Assign a plan to establish the module limit.
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {currentPlan ? (
              <Button type="button" size="sm" variant="outline" asChild>
                <Link to="/dashboard/super-admin/plans">Edit plan</Link>
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={featuresState.isLoading}
              onClick={() => void saveFeatures()}
            >
              <Save className="mr-2 h-4 w-4" />
              Save modules
            </Button>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {featureLabelEntries.map(([key, label]) => (
            <label
              key={key}
              className="flex cursor-pointer items-center gap-2 text-sm"
              title={
                currentPlan &&
                (key === "workerCarScan"
                  ? !currentPlan.features.workerCarScan ||
                    !currentPlan.features.customerCarQr
                  : !currentPlan.features[key])
                  ? `Not included in ${currentPlan.name}; edit the plan to enable this module`
                  : undefined
              }
            >
              <input
                type="checkbox"
                checked={
                  key === "locationBasedAttendance"
                    ? true
                    : key === "workerCarScan"
                    ? features.workerCarScan && features.customerCarQr
                    : features[key]
                }
<<<<<<< HEAD
                disabled={featuresState.isLoading}
=======
                disabled={
                  key === "locationBasedAttendance" ||
                  featuresState.isLoading ||
                  Boolean(
                    currentPlan &&
                      (key === "workerCarScan"
                        ? !currentPlan.features.workerCarScan ||
                          !currentPlan.features.customerCarQr
                        : !currentPlan.features[key]),
                  )
                }
>>>>>>> 85c1ddb (new_Changes)
                onChange={(event) => {
                  const enabled = event.target.checked;
                  setFeatures({
                    ...features,
                    [key]: enabled,
                    ...(key === "workerCarScan"
                      ? { customerCarQr: enabled }
                      : {}),
                  });
                }}
              />
              {label}
            </label>
          ))}
        </div>
        </div>
      ) : null}
    </div>
  );
};

export const CompanyBrandingForm = ({ company }: { company: Company }) => {
  const [updateBranding, updateState] = useUpdateCompanyBrandingMutation();
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoPreviewFile, setLogoPreviewFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState("");
  const [branding, setBranding] = useState<CompanyBranding>({
    logoUrl: "",
    appName: "",
    supportEmail: "",
    supportPhone: "",
    customDomain: "",
    ...company.branding,
  });
  useEffect(() => {
    setBranding({
      logoUrl: "",
      appName: "",
      supportEmail: "",
      supportPhone: "",
      customDomain: "",
      ...company.branding,
    });
    setLogoPreviewFile(null);
  }, [company.branding]);

  useEffect(() => {
    if (!logoPreviewFile) {
      setLogoPreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(logoPreviewFile);
    setLogoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [logoPreviewFile]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await updateBranding({ id: company._id, branding }).unwrap();
      toast.success("Company branding saved.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const uploadLogo = async (file?: File) => {
    if (!file) return;
    setUploadingLogo(true);
    try {
      const result = await imageUpload(file);
      setBranding((current) => ({ ...current, logoUrl: result.data.url }));
      toast.success("Logo uploaded. Save branding to apply it.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setUploadingLogo(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
      <h3 className="font-semibold sm:col-span-2">{company.name}</h3>
      {([
        ["appName", "App name"],
        ["logoUrl", "Logo URL"],
        ["supportEmail", "Support email"],
        ["supportPhone", "Support phone"],
        ["customDomain", "Custom domain (DNS must point to this deployment)"],
      ] as const).map(([field, label]) => (
        <div key={field} className="space-y-1">
          <Label htmlFor={`branding-${field}-${company._id}`}>{label}</Label>
          <Input
            id={`branding-${field}-${company._id}`}
            type={field === "supportEmail" ? "email" : "text"}
            value={branding[field]}
            onChange={(event) =>
              setBranding({ ...branding, [field]: event.target.value })
            }
          />
        </div>
      ))}
      <div className="space-y-1">
        <Label htmlFor={`branding-logo-file-${company._id}`}>Upload logo</Label>
        <Input
          id={`branding-logo-file-${company._id}`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={uploadingLogo}
          onChange={(event) => {
            const file = event.target.files?.[0];
            setLogoPreviewFile(
              file &&
                getSupportedImageMimeType(file) &&
                file.size <= MAX_IMAGE_UPLOAD_SIZE_BYTES
                ? file
                : null,
            );
            void uploadLogo(file);
            event.currentTarget.value = "";
          }}
        />
        <p className="text-xs text-slate-500">JPEG, PNG, or WebP up to 15 MB.</p>
        {logoPreview || branding.logoUrl ? (
          <div className="flex items-center gap-3">
            <ImagePreview
              src={logoPreview || branding.logoUrl}
              alt={`${company.name} logo preview`}
              className="h-12 max-w-36 rounded border object-contain p-1"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLogoPreviewFile(null);
                setBranding((current) => ({ ...current, logoUrl: "" }));
              }}
            >
              Remove logo
            </Button>
          </div>
        ) : null}
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={updateState.isLoading || uploadingLogo}>
          Save branding
        </Button>
      </div>
    </form>
  );
};

export const ReportsPanel = ({ companies }: { companies: Company[] }) => {
  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const defaultFrom = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [companyId, setCompanyId] = useState("");
  const [submitted, setSubmitted] = useState<{
    from: string;
    to: string;
    companyId?: string;
  } | null>(null);
  const reportQuery = useGetCompanyReportsQuery(
    submitted ?? { from: "", to: "" },
    { skip: !submitted },
  );
  const [downloadReport, downloadState] = useLazyDownloadCompanyReportQuery();
  const rows = reportQuery.data?.data.rows ?? [];
  const reportValue = (value: number) => (submitted ? value : "—");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (from > to) {
      toast.error("Start date must be on or before end date.");
      return;
    }
    setSubmitted({ from, to, ...(companyId ? { companyId } : {}) });
  };

  const download = async () => {
    if (!submitted) return;
    try {
      const csv = await downloadReport(submitted).unwrap();
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `company-report-${submitted.from}-${submitted.to}.csv`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Company report exported.");
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <>
    <SuperAdminMetrics
      metrics={[
        { label: "Companies", value: reportValue(rows.length), detail: "Included in report", Icon: Building2 },
        { label: "Bookings", value: reportValue(rows.reduce((total, row) => total + row.bookings, 0)), detail: "In selected period", Icon: CalendarClock },
        { label: "Customers", value: reportValue(rows.reduce((total, row) => total + row.customersCreated, 0)), detail: "Created in period", Icon: Users },
        { label: "Active workers", value: reportValue(rows.reduce((total, row) => total + row.activeWorkers, 0)), detail: "Across included companies", Icon: CheckCircle2 },
        { label: "Successful payments", value: reportValue(rows.reduce((total, row) => total + row.successfulPayments, 0)), detail: "In selected period", Icon: CheckCircle2 },
        { label: "Failed payments", value: reportValue(rows.reduce((total, row) => total + row.failedPayments, 0)), detail: "In selected period", Icon: CircleX },
      ]}
    />
    <Card>
      <CardContent className="space-y-4">
        <CollapsibleFilterPanel
          title={
            <div>
              <CardTitle>Company reports and export</CardTitle>
              <CardDescription>
                Filter bookings, customer creation, workforce, societies, paid revenue,
                refunds, and successful payments by company and date. The usage column
                shows current quota consumption.
              </CardDescription>
            </div>
          }
          hasActiveFilters={
            from !== defaultFrom || to !== defaultTo || Boolean(companyId)
          }
        >
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="report-from">From</Label>
            <Input id="report-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-to">To</Label>
            <Input id="report-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} required />
          </div>
          <div className="space-y-1">
            <Label htmlFor="report-company">Company</Label>
            <select
              id="report-company"
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">All companies</option>
              {companies.map((company) => (
                <option key={company._id} value={company._id}>{company.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" disabled={reportQuery.isFetching}>Run report</Button>
            <Button
              type="button"
              variant="outline"
              disabled={!submitted || downloadState.isLoading}
              onClick={() => void download()}
            >
              <Download className="mr-2 h-4 w-4" />
              CSV
            </Button>
          </div>
        </form>
        </CollapsibleFilterPanel>
        {reportQuery.isError ? (
          <p className="text-sm text-red-600">Could not load the company report.</p>
        ) : null}
        {reportQuery.isLoading || reportQuery.isFetching ? (
          <p className="text-sm text-slate-500">Loading report...</p>
        ) : submitted && rows.length === 0 ? (
          <p className="text-sm text-slate-500">No report data for this filter.</p>
        ) : rows.length > 0 ? (
          <Table className="min-w-[760px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Bookings</TableHead>
                  <TableHead>Customers added</TableHead>
                  <TableHead>Usage / limits</TableHead>
                  <TableHead>Payments</TableHead>
                  <TableHead>Paid revenue</TableHead>
                  <TableHead>Refunds</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.companyId}>
                    <TableCell className="font-medium">{row.companyName}</TableCell>
                    <TableCell>{row.bookings}</TableCell>
                    <TableCell>{row.customersCreated}</TableCell>
                    <TableCell>
                      <p>
                        {row.bookingsThisMonth}/
                        {row.limits.maxBookingsPerMonth ?? "Unlimited"} bookings
                      </p>
                      <p className="text-xs text-slate-500">
                        {row.activeWorkers}/{row.limits.maxWorkers ?? "Unlimited"} workers /{" "}
                        {row.societies}/{row.limits.maxSocieties ?? "Unlimited"} societies
                      </p>
                    </TableCell>
                    <TableCell>
                      <p>{row.successfulPayments}/{row.paymentAttempts} paid / attempts</p>
                      <p className="text-xs text-slate-500">
                        {row.failedPayments} failed / {row.refundedPayments} refunded
                      </p>
                    </TableCell>
                    <TableCell>{formatCurrency(row.paidRevenue, row.currency)}</TableCell>
                    <TableCell>{formatCurrency(row.refundedAmount, row.currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
        ) : (
          <p className="text-sm text-slate-500">Choose dates and run a report.</p>
        )}
      </CardContent>
    </Card>
    </>
  );
};

const formatCurrency = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: currency || "INR",
    maximumFractionDigits: 0,
  }).format(amount);

export const ImportPanel = ({ companies }: { companies: Company[] }) => {
  const [companyId, setCompanyId] = useState("");
  const [type, setType] = useState<CompanyDataImportResult["type"]>("customers");
  const [rows, setRows] = useState<Array<Record<string, string>>>([]);
  const [fileName, setFileName] = useState("");
  const [parseError, setParseError] = useState("");
  const [result, setResult] = useState<CompanyDataImportResult | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [importData, importState] = useImportCompanyDataMutation();
  const columns = importColumns[type];
  const availableCompanies = companies.filter((company) => !company.isDefault);
  const selectedCompanyName =
    availableCompanies.find((company) => company._id === companyId)?.name ??
    "Not selected";

  const chooseFile = async (file?: File) => {
    setRows([]);
    setFileName("");
    setParseError("");
    setResult(null);
    if (!file) return;
    try {
      const parsed = parseCsv(await file.text());
      const unknownHeaders = parsed.headers.filter(
        (header) => !columns.headers.includes(header),
      );
      const missingHeaders = columns.required.filter(
        (header) => !parsed.headers.includes(header),
      );
      if (unknownHeaders.length) {
        throw new Error(`Unknown CSV columns: ${unknownHeaders.join(", ")}.`);
      }
      if (missingHeaders.length) {
        throw new Error(`Missing required columns: ${missingHeaders.join(", ")}.`);
      }
      setRows(parsed.rows);
      setFileName(file.name);
    } catch (error) {
      setParseError(error instanceof Error ? error.message : "CSV could not be read.");
    }
  };

  const downloadTemplate = () => {
    const csv = `${columns.headers.join(",")}\r\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${type}-import-template.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const submit = () => {
    if (!companyId || rows.length === 0) return;
    setConfirmOpen(true);
  };

  const confirmImport = async () => {
    if (!companyId || rows.length === 0) return;
    try {
      const response = await importData({ id: companyId, type, rows }).unwrap();
      setResult(response.data);
      setConfirmOpen(false);
      toast.success(`${response.data.created} records imported.`);
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  return (
    <>
    <SuperAdminMetrics
      metrics={[
        { label: "Companies", value: availableCompanies.length, detail: "Available for import", Icon: Building2 },
        { label: "Selected company", value: selectedCompanyName, detail: "Import destination", Icon: Building2 },
        { label: "Data type", value: columns.label, detail: "Selected dataset", Icon: Layers3 },
        { label: "Rows ready", value: rows.length, detail: "Validated CSV rows", Icon: FileUp },
        { label: "Created", value: result?.created ?? "—", detail: "Last import", Icon: CheckCircle2 },
        { label: "Failed", value: result?.failed ?? "—", detail: "Last import", Icon: CircleX },
      ]}
    />
    <Card>
      <CardHeader>
        <CardTitle>Company CSV data import</CardTitle>
        <CardDescription>
          Import customers, vehicles, wash services, or workers into one company.
          Each row is validated independently; successful rows are not rolled back
          if other rows fail. Worker CSVs must include an initial password.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="import-company">Company</Label>
            <select
              id="import-company"
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="">Select a company</option>
              {availableCompanies.map((company) => (
                <option key={company._id} value={company._id}>{company.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="import-type">Data type</Label>
            <select
              id="import-type"
              value={type}
              onChange={(event) => {
                setType(event.target.value as CompanyDataImportResult["type"]);
                setRows([]);
                setFileName("");
                setResult(null);
                setParseError("");
              }}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {Object.entries(importColumns).map(([key, item]) => (
                <option key={key} value={key}>{item.label}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="button" variant="outline" onClick={downloadTemplate}>
              <Download className="mr-2 h-4 w-4" />
              CSV template
            </Button>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="import-file">CSV file (up to 500 records)</Label>
          <Input
            id="import-file"
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => void chooseFile(event.target.files?.[0])}
          />
        </div>
        {fileName ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-slate-50 p-3 text-sm">
            <span>{fileName}: {rows.length} records ready</span>
            <Button
              type="button"
              disabled={!companyId || importState.isLoading}
              onClick={submit}
            >
              <FileUp className="mr-2 h-4 w-4" />
              Import data
            </Button>
          </div>
        ) : null}
        {parseError ? <p className="text-sm text-red-600">{parseError}</p> : null}
        {result ? (
          <div className="space-y-2 rounded-md border p-3">
            <p className="font-medium">
              Imported {result.created} of {result.total}; {result.failed} failed.
            </p>
            {result.errors.length ? (
              <ul className="max-h-48 space-y-1 overflow-y-auto text-sm text-red-700">
                {result.errors.map((error) => (
                  <li key={`${error.row}-${error.message}`}>Row {error.row}: {error.message}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
    <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import {rows.length} {columns.label.toLowerCase()}?</DialogTitle>
          <DialogDescription>
            Add these records to {companies.find((company) => company._id === companyId)?.name ?? "the selected company"}.
            Each row is handled independently; successful rows will remain imported if other rows fail.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}
            disabled={importState.isLoading}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void confirmImport()} disabled={importState.isLoading}>
            {importState.isLoading ? "Importing..." : "Confirm import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
};
