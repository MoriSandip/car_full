import React, { useMemo, useState } from "react";

import {
  useCreateMembershipMutation,
  useDeleteMembershipMutation,
  useGetMembershipsQuery,
  useGetMembershipStatsQuery,
  useLazyGetMembershipsQuery,
  useUpdateMembershipMutation,
  type TMembership,
  type TMembershipPayload,
} from "@/redux/features/membership/membershipApi";
import {
  useGetSocietiesQuery,
  type TSociety,
} from "@/redux/features/society/societyApi";
import { getApiList } from "@/utils/getApiList";

import MembershipForm from "./MembershipForm";
import { useRecordOfflineMembershipPaymentMutation } from "@/redux/features/payment/transactionsApi";
import { toast } from "sonner";
import useServerTable from "@/components/useServerTable";
import ListPagination from "@/components/ListPagination";
import IconActionButton from "@/components/IconActionButton";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CompanyFeatureGate } from "@/components/layout/CompanyFeatureGate";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import RequestSoftDeleteAction from "@/components/layout/RequestSoftDeleteAction";
import { Input } from "@/components/ui/input";


import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  CalendarDays,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Users,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

type TMode = "add" | "edit" | "view";

const getId = (value: unknown): string => {
  if (value == null) return "";

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const id = record._id ?? record.id ?? record.$oid;
    return id == null || id === value ? "" : getId(id);
  }

  return "";
};

const getMemberships = (response: unknown): TMembership[] => {
  if (!response || typeof response !== "object") return [];
  const record = response as Record<string, unknown>;
  const data = record.data as Record<string, unknown> | TMembership[] | undefined;
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    if (Array.isArray(data.data)) return data.data as TMembership[];
    if (Array.isArray(data.result)) return data.result as TMembership[];
  }
  if (Array.isArray(record.result)) return record.result as TMembership[];
  return [];
};

const getSocietyName = (membership: TMembership) => {
  const society = membership.societyId;

  return typeof society === "object" && society
    ? society.name || "—"
    : society || "—";
};

const getFlatName = (membership: TMembership) => {
  const flat = membership.flatId;

  if (!flat) return "—";
  if (typeof flat === "string") return flat;

  const number =
    flat.flatNumber ||
    flat.flatNo ||
    flat.flatName ||
    flat.name ||
    "";

  return `${number}${flat.block ? ` (${flat.block})` : ""}` || "—";
};

const getCarName = (membership: TMembership) => {
  const car = membership.carId;

  if (!car) return "—";
  if (typeof car === "string") return car;

  return [
    car.registrationNumber || "",
    [car.make, car.model].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(" — ") || "—";
};

const getPlanName = (membership: TMembership) => {
  const plan = membership.planId;

  if (membership.planNameSnapshot) return membership.planNameSnapshot;
  if (!plan) return "—";
  if (typeof plan === "string") return plan;

  return plan.name || plan.planName || plan.title || "—";
};

const getOfferName = (membership: TMembership) => {
  const offer = membership.offerId;
  if (typeof offer === "string") return offer;
  return offer?.title || "—";
};

const getCustomerName = (membership: TMembership) => {
  const car = membership.carId;
  if (car && typeof car === "object") {
    return car.ownerName?.trim() || "Unknown Customer";
  }
  return "Unknown Customer";
};

const getErrorMessage = (error: unknown): string => {
  const record = error && typeof error === "object"
    ? error as { data?: { message?: string }; message?: string }
    : undefined;
  return record?.data?.message ||
  record?.message ||
  "Something went wrong.";
};

const formatDate = (value?: string) => {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const statusClass = (status: string) => {
  switch (status) {
    case "Active":
      return "bg-green-100 text-green-700";
    case "Pending":
      return "bg-amber-100 text-amber-700";
    case "Expired":
      return "bg-gray-100 text-gray-700";
    case "Cancelled":
      return "bg-red-100 text-red-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

const paymentClass = (status: string) => {
  switch (status) {
    case "Paid":
      return "bg-green-100 text-green-700";
    case "Pending":
      return "bg-amber-100 text-amber-700";
    case "Failed":
      return "bg-red-100 text-red-700";
    case "Refunded":
      return "bg-purple-100 text-purple-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

const Membership: React.FC = () => {
  const { page, setPage, sortBy, sortOrder, pageSize } =
    useServerTable("startDate");
  const [searchTerm, setSearchTerm] = useState("");
  const [societyFilter, setSocietyFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");

  const [formOpen, setFormOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [mode, setMode] = useState<TMode>("add");
  const [selectedMembership, setSelectedMembership] =
    useState<TMembership | null>(null);
  const [actionError, setActionError] = useState("");
  const [offlinePaymentOpen, setOfflinePaymentOpen] = useState(false);
  const [offlinePaymentMethod, setOfflinePaymentMethod] =
    useState<"Cash" | "UPI">("Cash");
  const [offlinePaymentReference, setOfflinePaymentReference] = useState("");
  const [expandedCustomers, setExpandedCustomers] = useState<Set<string>>(new Set());

  const {
    data: membershipResponse,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetMembershipsQuery({
    search: searchTerm.trim() || undefined,
    societyId: societyFilter === "all" ? undefined : societyFilter,
    status: statusFilter === "all" ? undefined : statusFilter as TMembership["status"],
    paymentStatus: paymentFilter === "all" ? undefined : paymentFilter as TMembership["paymentStatus"],
    page,
    limit: pageSize,
    sortBy,
    sortOrder,
  });
  const { data: membershipStats } = useGetMembershipStatsQuery();
  const [getMembershipsPage] = useLazyGetMembershipsQuery();
  const {
    data: societyResponse,
    isError: societiesError,
  } = useGetSocietiesQuery();

  const [createMembership, { isLoading: isCreating }] =
    useCreateMembershipMutation();

  const [updateMembership, { isLoading: isUpdating }] =
    useUpdateMembershipMutation();

  const [deleteMembership, { isLoading: isDeleting }] =
    useDeleteMembershipMutation();
  const [recordOfflinePayment, offlinePaymentState] =
    useRecordOfflineMembershipPaymentMutation();

  const submitOfflineMembershipPayment = async () => {
    if (!selectedMembership) return;
    try {
      await recordOfflinePayment({
        membershipId: selectedMembership._id,
        body: {
          method: offlinePaymentMethod,
          ...(offlinePaymentReference.trim()
            ? { reference: offlinePaymentReference.trim() }
            : {}),
        },
      }).unwrap();
      toast.success("Offline membership payment recorded.");
      setOfflinePaymentOpen(false);
      setOfflinePaymentReference("");
      refetch();
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Unable to record membership payment.");
    }
  };

  const memberships = useMemo(
    () => getMemberships(membershipResponse),
    [membershipResponse]
  );

  const societyOptions = useMemo(
    () => getApiList<TSociety>(societyResponse),
    [societyResponse],
  );

  const filteredMemberships = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return memberships.filter((membership) => {
      const searchableValues = [
        getSocietyName(membership),
        getFlatName(membership),
        getCarName(membership),
        getPlanName(membership),
        membership.status,
        membership.paymentStatus,
        String(membership.totalAmount ?? ""),
      ];

      const matchesSearch =
        !search ||
        searchableValues.some((value) =>
          String(value || "").toLowerCase().includes(search)
        );

      const matchesSociety =
        societyFilter === "all" ||
        getId(membership.societyId) === societyFilter;

      const matchesStatus =
        statusFilter === "all" ||
        membership.status === statusFilter;

      const matchesPayment =
        paymentFilter === "all" ||
        membership.paymentStatus === paymentFilter;

      return (
        matchesSearch &&
        matchesSociety &&
        matchesStatus &&
        matchesPayment
      );
    });
  }, [
    memberships,
    searchTerm,
    societyFilter,
    statusFilter,
    paymentFilter,
  ]);

  const customerGroups = useMemo(() => {
    const groups = new Map<string, TMembership[]>();

    filteredMemberships.forEach((membership) => {
      const customerName = getCustomerName(membership);
      const car = membership.carId;
      const carId =
        car && typeof car === "object" ? getId(car) : getId(membership.carId);
      const ownerPhone =
        car && typeof car === "object" ? car.ownerPhone?.trim() : undefined;
      const customerKey = ownerPhone
        ? `phone:${ownerPhone}`
        : customerName !== "Unknown Customer"
          ? `name:${customerName.toLowerCase()}`
          : `car:${carId}`;
      const key = `customer:${customerKey}`;
      const existing = groups.get(key) ?? [];
      existing.push(membership);
      groups.set(key, existing);
    });

    return [...groups.entries()]
      .map(([key, items]) => ({
        key,
        customerName: getCustomerName(items[0]),
        memberships: items,
      }))
      .sort((left, right) =>
        left.customerName.localeCompare(right.customerName),
      );
  }, [filteredMemberships]);

  const openAddForm = () => {
    setSelectedMembership(null);
    setMode("add");
    setActionError("");
    setFormOpen(true);
  };

  const openViewForm = (membership: TMembership) => {
    setSelectedMembership(membership);
    setMode("view");
    setActionError("");
    setFormOpen(true);
  };

  const openEditForm = (membership: TMembership) => {
    setSelectedMembership(membership);
    setMode("edit");
    setActionError("");
    setFormOpen(true);
  };

  const handleFormSubmit = async (payload: TMembershipPayload) => {
    setActionError("");
    
    try {
      if (mode === "edit" && selectedMembership) {
        await updateMembership({
          id: selectedMembership._id,
          data: payload,
        }).unwrap();
      } else {
        await createMembership(payload).unwrap();
      }

      setFormOpen(false);
      setSelectedMembership(null);
    } catch (error: unknown) {
      const message = getErrorMessage(error);
      setActionError(message);
      throw error;
    }
  };

  const handleDelete = async () => {
    if (!selectedMembership) return;

    setActionError("");

    try {
      await deleteMembership(selectedMembership._id).unwrap();

      setDeleteOpen(false);
      setSelectedMembership(null);
    } catch (error: unknown) {
      setActionError(getErrorMessage(error));
    }
  };

  const exportCSV = async () => {
    const allMemberships: TMembership[] = [];
    let exportPage = 1;
    let totalPages = 1;
    try {
      do {
        const response = await getMembershipsPage({
          search: searchTerm.trim() || undefined,
          societyId: societyFilter === "all" ? undefined : societyFilter,
          status: statusFilter === "all" ? undefined : statusFilter as TMembership["status"],
          paymentStatus: paymentFilter === "all" ? undefined : paymentFilter as TMembership["paymentStatus"],
          page: exportPage,
          limit: pageSize,
          sortBy,
          sortOrder,
        }).unwrap();
        allMemberships.push(...response.data);
        totalPages = response.meta?.totalPages ?? 1;
        exportPage += 1;
      } while (exportPage <= totalPages);
    } catch {
      toast.error("Memberships could not be exported.");
      return;
    }

    const headers = [
      "Society",
      "Flat",
      "Car",
      "Plan",
      "Offer",
      "Start Date",
      "End Date",
      "Amount",
      "Payment Status",
      "Membership Status",
      "Remarks",
    ];

    const rows = allMemberships.map((membership) => [
      getSocietyName(membership),
      getFlatName(membership),
      getCarName(membership),
      getPlanName(membership),
      getOfferName(membership),
      formatDate(membership.startDate),
      formatDate(membership.endDate),
      membership.totalAmount ?? "",
      membership.paymentStatus,
      membership.status,
      membership.remarks || "",
    ]);

    const escapeCSV = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCSV).join(","))
      .join("\r\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "memberships.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const activeCount = memberships.filter(
    (item) => item.status === "Active"
  ).length;

  const pendingCount = memberships.filter(
    (item) => item.status === "Pending"
  ).length;

  const expiredCount = memberships.filter(
    (item) => item.status === "Expired"
  ).length;

  const paidCount = memberships.filter(
    (item) => item.paymentStatus === "Paid"
  ).length;

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Customer Memberships
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage customer plan purchases, payments and wash balances. Configure
            the plans customers can buy under Membership Plans &amp; Pricing.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <CompanyFeatureGate feature="dataImportExport">
            <Button variant="outline" onClick={exportCSV}>
              <Download className="mr-2 h-4 w-4" />
              Export CSV
            </Button>
          </CompanyFeatureGate>

          <SupportWriteAction>
            <Button onClick={openAddForm}>
              <Plus className="mr-2 h-4 w-4" />
              Create Customer Membership
            </Button>
          </SupportWriteAction>
        </div>
      </div>

      <div className="counter-card-grid">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Customer Memberships
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold">{membershipStats?.total ?? 0}</p>
              <Users className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Active</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-green-600">
              {membershipStats?.active ?? activeCount}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Pending</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-amber-600">
              {membershipStats?.pending ?? pendingCount}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Expired</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold">              {membershipStats?.expired ?? expiredCount}</p>
              <CalendarDays className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Payments Paid
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold text-green-600">
                {membershipStats?.paid ?? paidCount}
              </p>
              <CheckCircle2 className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={<CardTitle>All Customer Memberships</CardTitle>}
            hasActiveFilters={
              Boolean(searchTerm.trim()) ||
              societyFilter !== "all" ||
              statusFilter !== "all" ||
              paymentFilter !== "all"
            }
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search car, flat, plan..."
                value={searchTerm}
                onChange={(event) => {
                  setPage(1);
                  setSearchTerm(event.target.value);
                }}
              />
              </div>

            <Select
              value={societyFilter}
              onValueChange={(value) => {
                setPage(1);
                setSocietyFilter(value);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Filter by Society" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Societies</SelectItem>
                {societyOptions.map((society) => {
                  const id = getId(society);
                  if (!id) return null;

                  return (
                    <SelectItem key={id} value={id}>
                      {society.name || id}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            {societiesError ? (
              <p role="alert" className="text-sm text-red-600 md:col-span-2 xl:col-span-4">
                Could not load society filter options.
              </p>
            ) : null}

            <Select value={statusFilter} onValueChange={(value) => {
              setPage(1);
              setStatusFilter(value);
            }}>
              <SelectTrigger>
                <SelectValue placeholder="Membership Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Membership Statuses</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="Expired">Expired</SelectItem>
                <SelectItem value="Cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>

            <Select value={paymentFilter} onValueChange={(value) => {
              setPage(1);
              setPaymentFilter(value);
            }}>
              <SelectTrigger>
                <SelectValue placeholder="Payment Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Payment Statuses</SelectItem>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Paid">Paid</SelectItem>
                <SelectItem value="Failed">Failed</SelectItem>
                <SelectItem value="Refunded">Refunded</SelectItem>
              </SelectContent>
            </Select>
          </div>
          </CollapsibleFilterPanel>

          {isLoading ? (
            <div className="py-10 text-center text-muted-foreground">
              Loading Memberships...
            </div>
          ) : isError ? (
            <div className="space-y-3 py-10 text-center">
              <p className="text-sm text-red-600">
                Failed to load Memberships. Please try again.
              </p>
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            customerGroups.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-sm text-muted-foreground">
                No customer memberships found.
              </div>
            ) : (
              <div className="grid gap-4">
                {customerGroups.map((group) => {
                  const expanded = expandedCustomers.has(group.key);
                  const customerCars = [
                    ...new Map<string, string>(
                      group.memberships.map((membership): [string, string] => {
                        const carId = getId(membership.carId);
                        return [
                          carId || getCarName(membership),
                          getCarName(membership),
                        ];
                      }),
                    ).values(),
                  ];
                  const totalMembership = group.memberships.reduce(
                    (sum, item) => sum + Number(item.includedWashes ?? 0),
                    0,
                  );
                  const completed = group.memberships.reduce(
                    (sum, item) =>
                      sum + Number(item.completedWashes ?? item.usedWashes ?? 0),
                    0,
                  );
                  const scheduled = group.memberships.reduce(
                    (sum, item) =>
                      sum +
                      Number(item.scheduledWashes ?? item.reservedWashes ?? 0),
                    0,
                  );
                  const available = group.memberships.reduce(
                    (sum, item) =>
                      sum +
                      Number(
                        item.availableWashes ??
                          Math.max(
                            0,
                            Number(item.includedWashes ?? 0) -
                              Number(
                                item.completedWashes ?? item.usedWashes ?? 0,
                              ),
                          ),
                      ),
                    0,
                  );

                  return (
                    <Card key={group.key} className="border-slate-200 shadow-sm">
                      <CardContent className="p-4">
                        <button
                          type="button"
                          className="flex w-full items-start justify-between gap-3 text-left"
                          onClick={() =>
                            setExpandedCustomers((current) => {
                              const next = new Set(current);
                              if (next.has(group.key)) next.delete(group.key);
                              else next.add(group.key);
                              return next;
                            })
                          }
                        >
                          <div className="min-w-0">
                            <p className="text-base font-semibold text-slate-900">{group.customerName}</p>
                            <p className="mt-1 text-sm text-slate-600">
                              Vehicles: {customerCars.join(", ")}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {group.memberships.length} membership booking{group.memberships.length === 1 ? "" : "s"}
                            </p>
                          </div>
                          {expanded
                            ? <ChevronDown className="h-5 w-5 text-slate-500" />
                            : <ChevronRight className="h-5 w-5 text-slate-500" />}
                        </button>

                        <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 md:grid-cols-4">
                          <div><p className="text-xs text-slate-500">Total Membership</p><p className="mt-1 font-semibold">{totalMembership}</p></div>
                          <div><p className="text-xs text-slate-500">Completed</p><p className="mt-1 font-semibold text-green-700">{completed}</p></div>
                          <div><p className="text-xs text-slate-500">Scheduled</p><p className="mt-1 font-semibold text-amber-700">{scheduled}</p></div>
                          <div><p className="text-xs text-slate-500">Available</p><p className="mt-1 font-semibold text-blue-700">{available}/{totalMembership}</p></div>
                        </div>

                        {expanded ? (
                          <div className="mt-3 space-y-2">
                            {group.memberships.map((membership) => (
                              <div key={membership._id} className="flex flex-col gap-2 rounded-lg border border-slate-200 p-3 md:flex-row md:items-center md:justify-between">
                                <div>
                                  <p className="text-sm font-medium text-slate-900">{getPlanName(membership)}</p>
                                  <p className="mt-1 text-xs text-slate-600">
                                    Vehicle: {getCarName(membership)}
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    {formatDate(membership.startDate)} — {formatDate(membership.endDate)}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(membership.status)}`}>{membership.status}</span>
                                  <div>
                                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${paymentClass(membership.paymentStatus)}`}>{membership.paymentStatus}</span>
                                    {membership.status === "Pending" &&
                                    membership.paymentStatus !== "Paid" &&
                                    membership.paymentMethod === "Cash" ? (
                                      <p className="mt-1 text-xs text-amber-700">Customer requested offline cash</p>
                                    ) : null}
                                  </div>
                                  <SupportWriteAction>
                                    {membership.paymentStatus !== "Paid" && membership.status === "Pending" ? (
                                      <IconActionButton
                                        label="Record Cash / UPI"
                                        disabled={offlinePaymentState.isLoading}
                                        onClick={() => {
                                          setSelectedMembership(membership);
                                          setOfflinePaymentMethod("Cash");
                                          setOfflinePaymentReference("");
                                          setOfflinePaymentOpen(true);
                                        }}
                                      >
                                        <CreditCard className="h-4 w-4" />
                                      </IconActionButton>
                                    ) : null}
                                    <IconActionButton label="View Customer Membership" onClick={() => openViewForm(membership)}>
                                      <Eye className="h-4 w-4" />
                                    </IconActionButton>
                                    <IconActionButton label="Edit Customer Membership" onClick={() => openEditForm(membership)}>
                                      <Pencil className="h-4 w-4" />
                                    </IconActionButton>
                                    <RequestSoftDeleteAction
                                      targetType="membership"
                                      targetId={membership._id}
                                      recordLabel={`Membership ${membership._id}`}
                                    />
                                  </SupportWriteAction>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )
          )}

          {isFetching && !isLoading && (
            <p className="text-xs text-muted-foreground">
              Refreshing data...
            </p>
          )}
          {!isLoading && !isError && (
            <ListPagination
              page={page}
              totalPages={membershipResponse?.meta?.totalPages ?? 1}
              totalItems={membershipResponse?.meta?.total ?? memberships.length}
              pageSize={pageSize}
              isLoading={isFetching}
              itemLabel="memberships"
              onPageChange={setPage}
            />
          )}
        </CardContent>
      </Card>

      {/* Add / Edit / View dialog */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);

          if (!open) {
            setSelectedMembership(null);
            setActionError("");
          }
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              {mode === "add"
                ? "Create Customer Membership"
                : mode === "edit"
                  ? "Edit Customer Membership"
                  : "View Customer Membership"}
            </DialogTitle>
            <DialogDescription>
              {mode === "view"
                ? "Customer purchase, car, plan and payment information."
                : "Create a customer membership record from an available plan."}
            </DialogDescription>
          </DialogHeader>

          <MembershipForm
            key={`${mode}-${selectedMembership?._id || "new"}`}
            initialData={selectedMembership}
            mode={mode}
            loading={isCreating || isUpdating}
            onSubmit={handleFormSubmit}
            onClose={() => {
              setFormOpen(false);
              setSelectedMembership(null);
              setActionError("");
            }}
          />

          {mode === "view" && selectedMembership && (
            <section className="space-y-4 rounded-lg border p-4">
              <div>
                <h3 className="font-semibold">Purchased plan progress</h3>
                <p className="text-sm text-muted-foreground">
                  {selectedMembership.planNameSnapshot ||
                    getPlanName(selectedMembership)}{" "}
                  · Services:{" "}
                  {selectedMembership.planServicesSnapshot?.join(", ") ||
                    "Plan services"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {selectedMembership.status === "Active"
                    ? `${selectedMembership.daysRemaining ?? 0} validity days remaining`
                    : selectedMembership.status === "Expired"
                      ? "Membership expired"
                      : selectedMembership.status === "Cancelled"
                        ? "Membership cancelled"
                        : `Plan validity: ${selectedMembership.planValidityDays ?? 0} days`}{" "}
                  · Renew by{" "}
                  {formatDate(
                    selectedMembership.renewalDueDate ||
                      selectedMembership.endDate,
                  )}
                  {selectedMembership.renewalDueSoon
                    ? " · Renewal due soon"
                    : ""}
                </p>
              </div>
              <div className="grid gap-3 text-sm sm:grid-cols-4">
                <div>
                  <p className="text-muted-foreground">Wash allowance</p>
                  <p className="font-medium">
                    {selectedMembership.includedWashes ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Completed</p>
                  <p className="font-medium">
                    {selectedMembership.completedWashes ??
                      selectedMembership.usedWashes ??
                      0}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Scheduled</p>
                  <p className="font-medium">
                    {selectedMembership.reservedWashes ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Available</p>
                  <p className="font-medium">
                    {selectedMembership.availableWashes ??
                      Math.max(
                        0,
                        (selectedMembership.includedWashes ?? 0) -
                          (selectedMembership.completedWashes ??
                            selectedMembership.usedWashes ??
                            0),
                      )}
                  </p>
                </div>
              </div>
              <div className="space-y-2 border-t pt-3">
                <h4 className="text-sm font-semibold">Daily wash history</h4>
                {selectedMembership.washHistory?.length ? (
                  selectedMembership.washHistory.map((wash) => (
                    <div
                      key={wash._id}
                      className="flex flex-col justify-between gap-1 rounded-md bg-muted/40 p-2 text-sm sm:flex-row"
                    >
                      <span>
                        {formatDate(wash.bookingDate)} at {wash.bookingTime} ·{" "}
                        {wash.serviceNameSnapshot}
                      </span>
                      <span className="text-muted-foreground">
                        {wash.status} / {wash.workStatus || "Not started"}
                        {wash.workCompletedAt
                          ? ` · Completed ${new Date(
                              wash.workCompletedAt,
                            ).toLocaleString("en-IN")}`
                          : ""}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No daily washes scheduled yet.
                  </p>
                )}
              </div>
            </section>
          )}

          {actionError && (
            <p role="alert" className="text-sm text-red-600">
              {actionError}
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setActionError("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Customer Membership</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete this membership for{" "}
              <strong>
                {selectedMembership
                  ? getCarName(selectedMembership)
                  : ""}
              </strong>
              ? This action will soft-delete the record if your backend
              implements soft deletion.
            </DialogDescription>
          </DialogHeader>

          {actionError && (
            <p role="alert" className="text-sm text-red-600">
              {actionError}
            </p>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteOpen(false)}
              disabled={isDeleting}
            >
              Cancel
            </Button>

            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={offlinePaymentOpen}
        onOpenChange={setOfflinePaymentOpen}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record offline membership payment</DialogTitle>
            <DialogDescription>
              Confirm Cash or UPI received. This activates the membership.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Select
              value={offlinePaymentMethod}
              onValueChange={(value: "Cash" | "UPI") =>
                setOfflinePaymentMethod(value)
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Cash">Cash</SelectItem>
                <SelectItem value="UPI">UPI</SelectItem>
              </SelectContent>
            </Select>
            <Input
              value={offlinePaymentReference}
              onChange={(event) =>
                setOfflinePaymentReference(event.target.value)
              }
              placeholder="Reference (optional)"
              maxLength={120}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOfflinePaymentOpen(false)}
              disabled={offlinePaymentState.isLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={submitOfflineMembershipPayment}
              disabled={offlinePaymentState.isLoading}
            >
              Confirm payment received
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Membership;