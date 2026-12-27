import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Download,
  Droplets,
  Eye,
  History,
  Pencil,
  Plus,
  Search,
} from "lucide-react";

import {
  useCreateWashServiceMutation,
  useDeleteWashServiceMutation,
  useGetWashServicesQuery,
  useLazyGetWashServicesQuery,
  useGetWashServiceStatsQuery,
  useGetWashServicePriceHistoryQuery,
  useUpdateWashServiceMutation,
} from "@/redux/features/washService/washServiceApi";

import { Button } from "@/components/ui/button";
import { CompanyFeatureGate } from "@/components/layout/CompanyFeatureGate";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import RequestSoftDeleteAction from "@/components/layout/RequestSoftDeleteAction";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import ListPagination from "@/components/ListPagination";
import IconActionButton from "@/components/IconActionButton";
import { isDecimalInput, parsePriceInput } from "@/utils/decimalInput";

type TStatus = "Active" | "Inactive";
type TMode = "add" | "edit" | "view";

type TWashService = {
  _id: string;
  name: string;
  description?: string;
  price: number;
  durationMinutes: number;
  requiresWater?: boolean;
  status: TStatus;
};

type TForm = {
  name: string;
  description: string;
  price: string;
  durationMinutes: string;
  requiresWater: boolean;
  status: TStatus;
};

type TApiResponse = {
  data?: unknown;
  result?: unknown;
  results?: unknown;
  docs?: unknown;
  items?: unknown;
};

const initialForm: TForm = {
  name: "",
  description: "",
  price: "0",
  durationMinutes: "30",
  requiresWater: true,
  status: "Active",
};

const getServices = (response: unknown): TWashService[] => {
  const value = response as TApiResponse | undefined;

  const candidates = [
    value?.data,
    (value?.data as TApiResponse | undefined)?.data,
    (value?.data as TApiResponse | undefined)?.result,
    (value?.data as TApiResponse | undefined)?.results,
    (value?.data as TApiResponse | undefined)?.docs,
    (value?.data as TApiResponse | undefined)?.items,
    value?.result,
    value?.results,
    value?.docs,
    value?.items,
  ];

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      return candidate as TWashService[];
    }
  }

  return [];
};

const getErrorMessage = (error: unknown): string => {
  const value = error as {
    data?: { message?: string };
    message?: string;
  };

  return (
    value?.data?.message ||
    value?.message ||
    "Something went wrong. Please try again."
  );
};

const WashServicePage: React.FC = () => {
  const { page, setPage, sortBy, sortOrder, sortByColumn, pageSize } =
    useServerTable("name");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [formOpen, setFormOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [mode, setMode] = useState<TMode>("add");

  const [selectedService, setSelectedService] =
    useState<TWashService | null>(null);

  const [form, setForm] = useState<TForm>({ ...initialForm });
  const [actionError, setActionError] = useState("");

  const {
    data: serviceResponse,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetWashServicesQuery({
    searchTerm: searchTerm.trim() || undefined,
    status: statusFilter === "all" ? undefined : statusFilter,
    page,
    limit: pageSize,
    sortBy,
    sortOrder,
  });
  const { data: serviceStats } = useGetWashServiceStatsQuery();
  const [getWashServicesPage] = useLazyGetWashServicesQuery();

  const [createService, { isLoading: isCreating }] =
    useCreateWashServiceMutation();

  const [updateService, { isLoading: isUpdating }] =
    useUpdateWashServiceMutation();

  const [deleteService, { isLoading: isDeleting }] =
    useDeleteWashServiceMutation();
  const priceHistoryQuery = useGetWashServicePriceHistoryQuery(
    selectedService?._id ?? "",
    { skip: !historyOpen || !selectedService },
  );

  const services = useMemo(
    () => getServices(serviceResponse),
    [serviceResponse]
  );

  const filteredServices = useMemo(() => {
    const search = searchTerm.trim().toLowerCase();

    return services.filter((service) => {
      const matchesSearch =
        !search ||
        (service.name || "").toLowerCase().includes(search) ||
        (service.description || "").toLowerCase().includes(search);

      const matchesStatus =
        statusFilter === "all" || service.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [services, searchTerm, statusFilter]);

  const activeCount = serviceStats?.data.active ?? services.filter(
    (service) => service.status === "Active"
  ).length;

  const inactiveCount = serviceStats?.data.inactive ?? services.filter(
    (service) => service.status === "Inactive"
  ).length;

  const totalValue = serviceStats?.data.totalValue ?? services.reduce(
    (sum, service) => sum + Number(service.price || 0),
    0
  );

  const openAddForm = () => {
    setSelectedService(null);
    setForm({ ...initialForm });
    setMode("add");
    setActionError("");
    setFormOpen(true);
  };

  const openEditForm = (service: TWashService) => {
    setSelectedService(service);
    setForm({
      name: service.name || "",
      description: service.description || "",
      price: String(service.price ?? 0),
      durationMinutes: String(service.durationMinutes ?? 30),
      requiresWater: service.requiresWater !== false,
      status: service.status,
    });
    setMode("edit");
    setActionError("");
    setFormOpen(true);
  };

  const openViewForm = (service: TWashService) => {
    setSelectedService(service);
    setForm({
      name: service.name || "",
      description: service.description || "",
      price: String(service.price ?? 0),
      durationMinutes: String(service.durationMinutes ?? 30),
      requiresWater: service.requiresWater !== false,
      status: service.status,
    });
    setMode("view");
    setActionError("");
    setFormOpen(true);
  };

  const handleFormSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setActionError("");

    const price = parsePriceInput(form.price);
    const durationMinutes = Number(form.durationMinutes);

    if (!form.name.trim()) {
      setActionError("Service name is required.");
      return;
    }

    if (price === null) {
      setActionError("Enter a valid service price.");
      return;
    }

    if (
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 1
    ) {
      setActionError("Duration must be at least one minute.");
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      price,
      durationMinutes,
      requiresWater: form.requiresWater,
      status: form.status,
    };

    try {
      if (mode === "edit" && selectedService) {
        await updateService({
          id: selectedService._id,
          body: payload,
        }).unwrap();

        toast.success("Wash service updated successfully.");
      } else {
        await createService(payload).unwrap();

        toast.success("Wash service created successfully.");
      }

      setFormOpen(false);
      setSelectedService(null);
      setForm({ ...initialForm });
      setActionError("");
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const handleDelete = async () => {
    if (!selectedService) return;

    setActionError("");

    try {
      await deleteService(selectedService._id).unwrap();

      toast.success("Wash service deleted successfully.");
      setDeleteOpen(false);
      setFormOpen(false);
      setSelectedService(null);
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const exportCSV = async () => {
    const allServices: TWashService[] = [];
    let exportPage = 1;
    let totalPages = 1;
    try {
      do {
        const response = await getWashServicesPage({
          searchTerm: searchTerm.trim() || undefined,
          status: statusFilter === "all" ? undefined : statusFilter,
          page: exportPage,
          limit: pageSize,
          sortBy,
          sortOrder,
        }).unwrap();
        allServices.push(...getServices(response));
        totalPages = response.meta?.totalPage ?? response.meta?.totalPages ?? 1;
        exportPage += 1;
      } while (exportPage <= totalPages);
    } catch {
      toast.error("Wash services could not be exported.");
      return;
    }

    const headers = [
      "Service Name",
      "Description",
      "Price",
      "Duration Minutes",
      "Status",
    ];

    const rows = allServices.map((service) => [
      service.name,
      service.description || "",
      service.price,
      service.durationMinutes,
      service.status,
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
    link.download = "wash-services.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const statusClass = (status: string) => {
    switch (status) {
      case "Active":
        return "bg-green-100 text-green-700";
      case "Inactive":
        return "bg-gray-100 text-gray-700";
      default:
        return "bg-gray-100 text-gray-700";
    }
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Wash Service Catalog
          </h1>
          <p className="text-sm text-muted-foreground">
            Each service is an individual wash option. Customers can pay per
            wash or use an eligible purchased membership.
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
              Add Wash Service
            </Button>
          </SupportWriteAction>
        </div>
      </div>

      {/* Stats */}
      <div className="counter-card-grid">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Total Wash Services
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold">{serviceStats?.data.total ?? serviceResponse?.meta?.total ?? services.length}</p>
              <Droplets className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Active Wash Services
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-green-600">
              {activeCount}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Inactive Wash Services
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-gray-600">
              {inactiveCount}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Combined Catalog Price
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold">
              ₹{totalValue.toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </p>
            <p className="text-xs text-muted-foreground">
              Sum of catalog prices, not revenue.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Listing */}
      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={<CardTitle>Individual Wash Services</CardTitle>}
            hasActiveFilters={
              Boolean(searchTerm.trim()) || statusFilter !== "all"
            }
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search service name or description..."
                value={searchTerm}
                onChange={(event) => {
                  setPage(1);
                  setSearchTerm(event.target.value);
                }}
              />
              </div>

            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setPage(1);
                setStatusFilter(value);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="Inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
          </CollapsibleFilterPanel>

          {isLoading ? (
            <div className="py-10 text-center text-muted-foreground">
              Loading wash services...
            </div>
          ) : isError ? (
            <div className="space-y-3 py-10 text-center">
              <p className="text-sm text-red-600">
                Failed to load wash services.
              </p>
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table className="min-w-[1000px]">
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Service" sortKey="name" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Description" sortKey="description" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Price" sortKey="price" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Duration" sortKey="durationMinutes" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Requires water" sortKey="requiresWater" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <SortableTableHead label="Status" sortKey="status" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                    <TableHead className="text-right">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {filteredServices.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="h-24 text-center text-muted-foreground"
                      >
                        No wash services found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredServices.map((service) => (
                      <TableRow key={service._id}>
                        <TableCell className="font-medium">{service.name}</TableCell>
                        <TableCell className="max-w-md">{service.description || "—"}</TableCell>

                        <TableCell className="font-medium">
                          ₹{Number(service.price).toFixed(2)}
                        </TableCell>

                        <TableCell>
                          {service.durationMinutes} min
                        </TableCell>

                        <TableCell>{service.requiresWater === false ? "No" : "Yes"}</TableCell>

                        <TableCell>
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(
                              service.status
                            )}`}
                          >
                            {service.status}
                          </span>
                        </TableCell>

                        <TableCell>
                          <div className="flex justify-end gap-1">
                            <IconActionButton
                              label="Price history"
                              onClick={() => {
                                setSelectedService(service);
                                setHistoryOpen(true);
                              }}
                            ><History className="h-4 w-4" /></IconActionButton>

                            <IconActionButton
                              label="View Service"
                              onClick={() => openViewForm(service)}
                            ><Eye className="h-4 w-4" /></IconActionButton>

                            <SupportWriteAction>
                              <IconActionButton
                                label="Edit Service"
                                onClick={() => openEditForm(service)}
                              ><Pencil className="h-4 w-4" /></IconActionButton>
                              <RequestSoftDeleteAction
                                targetType="wash-service"
                                targetId={service._id}
                                recordLabel={service.name}
                              />
                            </SupportWriteAction>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {isFetching && !isLoading && (
            <p className="text-xs text-muted-foreground">
              Refreshing data...
            </p>
          )}
          {!isLoading && !isError && (
            <ListPagination
              page={page}
              totalPages={serviceResponse?.meta?.totalPage ?? serviceResponse?.meta?.totalPages ?? 1}
              totalItems={serviceResponse?.meta?.total ?? services.length}
              pageSize={pageSize}
              isLoading={isFetching}
              itemLabel="wash services"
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
            setSelectedService(null);
            setActionError("");
          }
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {mode === "add"
                ? "Add Wash Service"
                : mode === "edit"
                  ? "Edit Wash Service"
                  : "View Wash Service"}
            </DialogTitle>
            <DialogDescription>
              {mode === "view"
                ? "Details for this individual wash option."
                : "Set up one wash option that can be booked individually or included in a membership plan."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleFormSubmit} className="space-y-5">
            <div className="form-fields-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
              <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
                Service information
              </h3>
              <div className="space-y-2 sm:col-span-2 xl:col-span-3">
                <Label htmlFor="serviceName">Service Name *</Label>
                <Input
                  id="serviceName"
                  value={form.name}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. Exterior Wash"
                  maxLength={120}
                  required
                  disabled={mode === "view"}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="servicePrice">Price (₹) *</Label>
                <Input
                  id="servicePrice"
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*([.][0-9]{0,2})?"
                  value={form.price}
                  onChange={(event) => {
                    if (isDecimalInput(event.target.value)) {
                      setForm((previous) => ({
                        ...previous,
                        price: event.target.value,
                      }));
                    }
                  }}
                  required
                  disabled={mode === "view"}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="serviceDuration">
                  Duration (minutes) *
                </Label>
                <Input
                  id="serviceDuration"
                  type="number"
                  min="1"
                  step="1"
                  value={form.durationMinutes}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      durationMinutes: event.target.value,
                    }))
                  }
                  required
                  disabled={mode === "view"}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.requiresWater}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      requiresWater: event.target.checked,
                    }))
                  }
                  disabled={mode === "view"}
                />
                Requires water (uncheck for waterless service)
              </label>

              <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
                Availability and description
              </h3>
              <div className="space-y-2 sm:col-span-2 xl:col-span-3">
                <Label htmlFor="serviceStatus">Status *</Label>
                <Select
                  value={form.status}
                  onValueChange={(value: TStatus) =>
                    setForm((previous) => ({
                      ...previous,
                      status: value,
                    }))
                  }
                  disabled={mode === "view"}
                >
                  <SelectTrigger id="serviceStatus">
                    <SelectValue placeholder="Select status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2 sm:col-span-2 xl:col-span-3">
                <Label htmlFor="serviceDescription">Description</Label>
                <Textarea
                  id="serviceDescription"
                  value={form.description}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      description: event.target.value,
                    }))
                  }
                  placeholder="Enter service details..."
                  maxLength={1000}
                  rows={4}
                  disabled={mode === "view"}
                />
              </div>
            </div>

            {actionError && (
              <p role="alert" className="text-sm text-red-600">
                {actionError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setFormOpen(false);
                  setSelectedService(null);
                  setActionError("");
                }}
              >
                {mode === "view" ? "Close" : "Cancel"}
              </Button>

              {mode !== "view" && (
                <Button
                  type="submit"
                  disabled={isCreating || isUpdating}
                >
                  {isCreating || isUpdating
                    ? "Saving..."
                    : mode === "edit"
                      ? "Update Service"
                      : "Create Service"}
                </Button>
              )}
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Price history: {selectedService?.name}</DialogTitle>
            <DialogDescription>
              Service price updates are recorded with the administrator and timestamp.
            </DialogDescription>
          </DialogHeader>
          {priceHistoryQuery.isError ? (
            <p role="alert" className="text-sm text-red-600">
              Price history could not be loaded.
            </p>
          ) : priceHistoryQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading price history...</p>
          ) : priceHistoryQuery.data?.data?.length ? (
            <div className="max-h-80 space-y-3 overflow-y-auto">
              {priceHistoryQuery.data.data.map((entry) => (
                <div key={entry._id} className="rounded-md border p-3 text-sm">
                  <div className="font-medium">
                    ₹{Number(entry.previousPrice).toFixed(2)} → ₹
                    {Number(entry.newPrice).toFixed(2)}
                  </div>
                  <div className="text-muted-foreground">
                    {entry.changedBy?.name || entry.changedBy?.email || "Administrator"}
                    {" · "}
                    {new Date(entry.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              No price changes have been recorded.
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);

          if (!open) {
            setActionError("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Wash Service</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <strong>{selectedService?.name}</strong>? Existing bookings
              may reference this service.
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
              {isDeleting ? "Deleting..." : "Delete Service"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default WashServicePage;
