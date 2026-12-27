
import React, { useMemo, useState } from "react";

import {
  useCreateWorkerMutation,
  useDeleteWorkerMutation,
  useGetWorkersQuery,
  useGetWorkerStatsQuery,
  useLazyGetWorkersQuery,
  useUpdateWorkerMutation,
  useVerifyWorkerMutation,
  type TWorker,
  type TWorkerPayload,
  type TWorkerStatus,
} from "@/redux/features/worker/workerApi";

import WorkerForm from "./WorkerForm";
import { useGetMyAdminAccessQuery } from "@/redux/features/settings/settingsApi";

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
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import IconActionButton from "@/components/IconActionButton";
import useServerTable from "@/components/useServerTable";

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

import {
  CheckCircle2,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Users,
  UserX,
} from "lucide-react";

type TMode = "add" | "edit" | "view";

const getErrorMessage = (error: unknown): string => {
  if (error && typeof error === "object") {
    if ("data" in error) {
      const data = (error as { data?: { message?: string } }).data;
      if (data?.message) return data.message;
    }
    if ("message" in error && typeof (error as { message?: unknown }).message === "string") {
      return (error as { message: string }).message;
    }
  }
  return "Something went wrong.";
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

const formatLastActive = (value?: string | null) => {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Unknown";
  if (Date.now() - date.getTime() < 5 * 60 * 1000) return "Active now";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const statusClass = (status: TWorkerStatus) => {
  switch (status) {
    case "ACTIVE":
      return "bg-green-100 text-green-700";
    case "INACTIVE":
      return "bg-red-100 text-red-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

const Worker: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const table = useServerTable("createdAt");
  const [isExporting, setIsExporting] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [mode, setMode] = useState<TMode>("add");

  const [selectedWorker, setSelectedWorker] =
    useState<TWorker | null>(null);

  const [actionError, setActionError] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const {
    data: workerResponse,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetWorkersQuery(
    {
      page: table.page,
      limit: table.pageSize,
      searchTerm: searchTerm.trim() || undefined,
      status: statusFilter === "all" ? undefined : statusFilter as TWorkerStatus,
      sortBy: table.sortBy,
      sortOrder: table.sortOrder,
    },
    { pollingInterval: 30_000 },
  );
  const { data: workerStats } = useGetWorkerStatsQuery();
  const [fetchWorkers] = useLazyGetWorkersQuery();
  const accessQuery = useGetMyAdminAccessQuery();
  const societies = accessQuery.data?.data?.societies ?? [];

  const [createWorker, { isLoading: isCreating }] =
    useCreateWorkerMutation();

  const [updateWorker, { isLoading: isUpdating }] =
    useUpdateWorkerMutation();

  const [verifyWorker, { isLoading: isVerifying }] =
    useVerifyWorkerMutation();

  const [deleteWorker, { isLoading: isDeleting }] =
    useDeleteWorkerMutation();

  const workers = useMemo(
    () => workerResponse?.data ?? [],
    [workerResponse],
  );
  const totalWorkers = workerStats?.total ?? workerResponse?.meta?.total ?? 0;
  const activeCount = workerStats?.active ?? 0;
  const inactiveCount = workerStats?.inactive ?? 0;

  const openAddForm = () => {
    setSelectedWorker(null);
    setMode("add");
    setActionError("");
    setFormOpen(true);
  };

  const openEditForm = (worker: TWorker) => {
    setSelectedWorker(worker);
    setMode("edit");
    setActionError("");
    setFormOpen(true);
  };

  const openViewForm = (worker: TWorker) => {
    setSelectedWorker(worker);
    setMode("view");
    setActionError("");
    setFormOpen(true);
  };

  const handleFormSubmit = async (payload: TWorkerPayload) => {
    setActionError("");
    setStatusMessage("");

    try {
      if (mode === "edit" && selectedWorker) {
        const result = await updateWorker({
          id: selectedWorker._id,
          data: payload,
        }).unwrap();
        if (result.assignmentRecovery) {
          setStatusMessage(
            `${result.assignmentRecovery.reassigned} future booking(s) reassigned; ${result.assignmentRecovery.unassigned} need manual assignment; ${result.assignmentRecovery.membershipsUnassigned} membership assignment(s) cleared.`,
          );
        }
      } else {
        if (!payload.password) {
          throw new Error("Password is required for a new worker.");
        }

        await createWorker(payload).unwrap();
      }

      setFormOpen(false);
      setSelectedWorker(null);
    } catch (error: unknown) {
      const message = getErrorMessage(error);
      setActionError(message);
      throw error;
    }
  };

  const handleDelete = async () => {
    if (!selectedWorker) return;

    setActionError("");
    setStatusMessage("");

    try {
      const result = await deleteWorker(selectedWorker._id).unwrap();
      if (result.assignmentRecovery) {
        setStatusMessage(
          `${result.assignmentRecovery.reassigned} future booking(s) reassigned; ${result.assignmentRecovery.unassigned} need manual assignment; ${result.assignmentRecovery.membershipsUnassigned} membership assignment(s) cleared.`,
        );
      }

      setDeleteOpen(false);
      setSelectedWorker(null);
    } catch (error: unknown) {
      setActionError(getErrorMessage(error));
    }
  };

  const handleVerifyWorker = async (worker: TWorker) => {
    setActionError("");
    setStatusMessage("");
    try {
      await verifyWorker(worker._id).unwrap();
      setStatusMessage(
        `${worker.name}'s identity and uniform are marked verified.`,
      );
    } catch (error: unknown) {
      setActionError(getErrorMessage(error));
    }
  };

  const exportCSV = async () => {
    setIsExporting(true);
    setActionError("");
    let matchingWorkers: TWorker[] = [];
    try {
      const exportParams = {
        limit: 100,
        searchTerm: searchTerm.trim() || undefined,
        status: statusFilter === "all" ? undefined : statusFilter as TWorkerStatus,
        sortBy: table.sortBy,
        sortOrder: table.sortOrder,
      };
      const firstPage = await fetchWorkers({
        ...exportParams,
        page: 1,
      }).unwrap();
      const totalPages = Math.max(
        1,
        firstPage.meta?.totalPages ??
          Math.ceil((firstPage.meta?.total ?? firstPage.data.length) / 100),
      );
      const remainingPages = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, index) =>
          fetchWorkers({ ...exportParams, page: index + 2 }).unwrap(),
        ),
      );
      matchingWorkers = [
        ...firstPage.data,
        ...remainingPages.flatMap((page) => page.data),
      ];
    } catch (error: unknown) {
      setActionError(getErrorMessage(error));
      setIsExporting(false);
      return;
    }

    const headers = [
      "Name",
      "Email",
      "Phone",
      "Monthly Salary",
      "Status",
      "Verification",
      "Address",
      "Created At",
      "Last Active",
    ];

    const rows = matchingWorkers.map((worker) => [
      worker.name,
      worker.email,
      worker.phone,
      worker.monthlySalary,
      worker.status,
      worker.verificationStatus ?? "Verified",
      worker.address || "",
      formatDate(worker.createdAt),
      formatLastActive(worker.lastActiveAt),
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
    link.download = "workers.csv";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
    setIsExporting(false);
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Worker Management
          </h1>

          <p className="text-sm text-muted-foreground">
            Register workers and manage their account details and access.
          </p>
        </div>

        {statusMessage && (
          <p role="status" className="text-sm text-muted-foreground">
            {statusMessage}
          </p>
        )}
        {actionError && !formOpen && (
          <p role="alert" className="text-sm text-red-600">
            {actionError}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <CompanyFeatureGate feature="dataImportExport">
            <Button
              variant="outline"
              onClick={exportCSV}
              disabled={isExporting || workers.length === 0}
            >
              <Download className="mr-2 h-4 w-4" />
              {isExporting ? "Exporting..." : "Export CSV"}
            </Button>
          </CompanyFeatureGate>

          <SupportWriteAction>
            <Button onClick={openAddForm}>
              <Plus className="mr-2 h-4 w-4" />
              Register Worker
            </Button>
          </SupportWriteAction>
        </div>
      </div>

      {/* Statistics */}
      <div className="counter-card-grid">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Total Workers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold">{totalWorkers}</p>
              <Users className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Active Workers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold text-green-600">
                {activeCount}
              </p>
              <CheckCircle2 className="h-5 w-5 text-green-600" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">
              Inactive Workers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <p className="text-2xl font-bold text-red-600">
                {inactiveCount}
              </p>
              <UserX className="h-5 w-5 text-red-600" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Workers table */}
      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={<CardTitle>All Workers</CardTitle>}
            hasActiveFilters={Boolean(searchTerm.trim()) || statusFilter !== "all"}
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />

              <Input
                className="pl-9"
                placeholder="Search name, email, phone..."
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  table.setPage(1);
                }}
              />
              </div>

            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value);
                table.setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="INACTIVE">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
          </CollapsibleFilterPanel>

          {isLoading ? (
            <div className="py-10 text-center text-muted-foreground">
              Loading workers...
            </div>
          ) : isError ? (
            <div className="space-y-3 py-10 text-center">
              <p className="text-sm text-red-600">
                Failed to load workers. Please try again.
              </p>

              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table className="min-w-[1450px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>Worker code</TableHead>
                    <SortableTableHead label="Worker" sortKey="name" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Email" sortKey="email" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Phone" sortKey="phone" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Address" sortKey="address" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Monthly salary" sortKey="monthlySalary" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Status" sortKey="status" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Verification" sortKey="verificationStatus" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Registered" sortKey="createdAt" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Last active" sortKey="lastActiveAt" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <TableHead className="text-right">
                      Actions
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {workers.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={11}
                        className="h-24 text-center text-muted-foreground"
                      >
                        No workers found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    workers.map((worker) => (
                      <TableRow key={worker._id}>
                        <TableCell className="font-mono font-semibold">
                          {worker.workerCode || "—"}
                        </TableCell>
                        <TableCell className="font-medium">{worker.name}</TableCell>

                        <TableCell>{worker.email}</TableCell>
                        <TableCell>{worker.phone}</TableCell>

                        <TableCell className="max-w-[220px] truncate">
                          {worker.address || "—"}
                        </TableCell>

                        <TableCell>
                          ₹{Number(worker.monthlySalary || 0).toLocaleString("en-IN")}
                        </TableCell>

                        <TableCell>
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${statusClass(
                              worker.status,
                            )}`}
                          >
                            {worker.status === "ACTIVE"
                              ? "Active"
                              : "Inactive"}
                          </span>
                        </TableCell>

                        <TableCell>
                          {worker.verificationStatus === "Pending" ? (
                            <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800">
                              Pending
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700">
                              Verified
                            </span>
                          )}
                        </TableCell>

                        <TableCell>
                          {formatDate(worker.createdAt)}
                        </TableCell>

                        <TableCell>{formatLastActive(worker.lastActiveAt)}</TableCell>

                        <TableCell>
                          <div className="flex justify-end gap-1">
                            {worker.verificationStatus === "Pending" && (
                              <SupportWriteAction>
                                <IconActionButton
                                  label="Verify worker"
                                  disabled={isVerifying}
                                  onClick={() => handleVerifyWorker(worker)}
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                </IconActionButton>
                              </SupportWriteAction>
                            )}
                            <IconActionButton
                              label="View worker"
                              onClick={() => openViewForm(worker)}
                            >
                              <Eye className="h-4 w-4" />
                            </IconActionButton>

                            <SupportWriteAction>
                              <IconActionButton
                                label="Edit worker"
                                onClick={() => openEditForm(worker)}
                              >
                                <Pencil className="h-4 w-4" />
                              </IconActionButton>
                              <RequestSoftDeleteAction
                                targetType="worker"
                                targetId={worker._id}
                                recordLabel={worker.name}
                              />
                            </SupportWriteAction>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
              <ListPagination
                page={workerResponse?.meta?.page ?? table.page}
                totalPages={Math.max(
                  1,
                  workerResponse?.meta?.totalPages ??
                    Math.ceil((workerResponse?.meta?.total ?? workers.length) / table.pageSize),
                )}
                totalItems={workerResponse?.meta?.total ?? workers.length}
                pageSize={table.pageSize}
                isLoading={isFetching}
                itemLabel="workers"
                onPageChange={table.setPage}
              />
            </div>
          )}

          {isFetching && !isLoading && (
            <p className="text-xs text-muted-foreground">
              Refreshing worker data...
            </p>
          )}
        </CardContent>
      </Card>

      {/* Add / Edit / View */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);

          if (!open) {
            setSelectedWorker(null);
            setActionError("");
          }
        }}
      >
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {mode === "add"
                ? "Register Worker"
                : mode === "edit"
                  ? "Edit Worker"
                  : "Worker Details"}
            </DialogTitle>

            <DialogDescription>
              {mode === "view"
                ? "View worker account details."
                : mode === "add"
                  ? "Enter the worker details below. New workers must be identity- and uniform-verified before they can log in or receive bookings."
                  : "Update the worker details below."}
            </DialogDescription>
          </DialogHeader>

          <WorkerForm
            key={`${mode}-${selectedWorker?._id || "new"}`}
            initialData={selectedWorker}
            societies={societies}
            societiesError={accessQuery.isError}
            mode={mode}
            loading={isCreating || isUpdating}
            onSubmit={handleFormSubmit}
            onClose={() => {
              setFormOpen(false);
              setSelectedWorker(null);
              setActionError("");
            }}
          />

          {actionError && (
            <p role="alert" className="text-sm text-red-600">
              {actionError}
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* Deactivation confirmation */}
      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setActionError("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Deactivate Worker</DialogTitle>
            <DialogDescription>
              Are you sure you want to deactivate{" "}
              <strong>{selectedWorker?.name || "this worker"}</strong>?
              They will lose access, upcoming assignments will be reassigned
              where possible, and historical records will be retained.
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
              {isDeleting ? "Deactivating..." : "Deactivate Worker"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Worker;
