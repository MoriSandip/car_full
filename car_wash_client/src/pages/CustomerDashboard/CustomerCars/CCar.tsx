
import React, { useMemo, useState } from "react";
import {
  Plus,
  Search,
  CarFront,
  RefreshCw,
  Pencil,
  Eye,
  Clock,
  CheckCircle2,
  XCircle,
  MoreHorizontal,
  QrCode,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import ImagePreview from "@/components/ImagePreview";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import CCarForm from "./CCarForm";
import ListImage from "@/components/ListImage";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import IconActionButton from "@/components/IconActionButton";
import useServerTable from "@/components/useServerTable";

import {
  useGetMyCarsQuery,
  useGetMyCarQrQuery,
  useCreateCarMutation,
  useUpdateCarMutation,
  type TCar,
  type TCarPayload,
} from "@/redux/features/car/carApi";
import { useGetMyCompanyFeaturesQuery } from "@/redux/features/settings/settingsApi";

type TFormMode = "add" | "edit" | "view";

type TRelatedEntity =
  | string
  | {
      _id?: string;
      id?: string;
      name?: string;
      societyName?: string;
      flatNumber?: string;
    };

type TCarItem = TCar & {
  _id?: string;
  id?: string;
  registrationNumber?: string;
  make?: string;
  model?: string;
  color?: string;
  parkingSlot?: string;
  verificationStatus?: string;
  societyId?: TRelatedEntity;
  flatId?: TRelatedEntity;
};

type TCarsApiResponse = {
  success?: boolean;
  message?: string;
  data?: {
    result?: TCarItem[];
    total?: number;
  } | TCarItem[];
  result?: TCarItem[];
  total?: number;
};

const getId = (value: unknown): string => {
  if (!value) return "";

  if (typeof value === "string") return value;

  if (typeof value === "object") {
    const item = value as { _id?: string; id?: string };
    return item._id || item.id || "";
  }

  return "";
};

const getName = (value: unknown): string => {
  if (!value) return "-";

  if (typeof value === "string") return value;

  if (typeof value === "object") {
    const item = value as {
      name?: string;
      societyName?: string;
      flatNumber?: string;
      registrationNumber?: string;
    };

    return (
      item.name ||
      item.societyName ||
      item.flatNumber ||
      item.registrationNumber ||
      "-"
    );
  }

  return "-";
};

const getVerificationStatus = (car: TCarItem): string =>
  (car.verificationStatus || "PENDING").toUpperCase();

const getStatusClasses = (status: string) => {
  switch (status.toUpperCase()) {
    case "VERIFIED":
    case "APPROVED":
      return "bg-green-100 text-green-700";

    case "REJECTED":
      return "bg-red-100 text-red-700";

    case "PENDING":
    default:
      return "bg-amber-100 text-amber-700";
  }
};

/**
 * Supports:
 * { data: { result: [...], total: 1 } }
 * { data: [...] }
 * { result: [...] }
 * [...]
 */
const extractCars = (response: unknown): TCarItem[] => {
  if (!response) return [];

  if (Array.isArray(response)) {
    return response as TCarItem[];
  }

  if (typeof response !== "object") {
    return [];
  }

  const body = response as TCarsApiResponse;

  if (Array.isArray(body.data)) {
    return body.data;
  }

  if (body.data && !Array.isArray(body.data)) {
    if (Array.isArray(body.data.result)) {
      return body.data.result;
    }
  }

  if (Array.isArray(body.result)) {
    return body.result;
  }

  return [];
};

const getCarsTotal = (response: unknown, fallback: number): number => {
  if (!response || typeof response !== "object") return fallback;
  const body = response as {
    data?: { total?: number; meta?: { total?: number } };
    meta?: { total?: number };
  };
  return body.data?.meta?.total ?? body.data?.total ?? body.meta?.total ?? fallback;
};

const getCarCounts = (response: unknown, cars: TCarItem[]) => {
  const body =
    response && typeof response === "object"
      ? (response as {
          data?: {
            meta?: {
              allTotal?: number;
              pending?: number;
              verified?: number;
              rejected?: number;
            };
          };
        })
      : undefined;
  const meta = body?.data?.meta;
  return {
    total:
      meta?.allTotal ??
      cars.length,
    pending:
      meta?.pending ??
      cars.filter((car) => getVerificationStatus(car) === "PENDING").length,
    verified:
      meta?.verified ??
      cars.filter((car) =>
        ["VERIFIED", "APPROVED"].includes(getVerificationStatus(car)),
      ).length,
    rejected:
      meta?.rejected ??
      cars.filter((car) => getVerificationStatus(car) === "REJECTED").length,
  };
};

const CCar: React.FC = () => {
  const [search, setSearch] = useState("");
  const [verificationFilter, setVerificationFilter] = useState("ALL");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [mode, setMode] = useState<TFormMode>("add");
  const [selectedCar, setSelectedCar] = useState<TCar | undefined>();
  const [carQrTarget, setCarQrTarget] = useState<TCarItem | null>(null);
  const table = useServerTable("createdAt");
  const { data: companyFeaturesResponse } = useGetMyCompanyFeaturesQuery();
  const canShowCarQr =
    companyFeaturesResponse?.data.features.customerCarQr !== false &&
    companyFeaturesResponse?.data.features.workerCarScan !== false;

  const {
    data: carsResponse,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetMyCarsQuery({
    page: table.page,
    limit: table.pageSize,
    search: search.trim() || undefined,
    verificationStatus:
      verificationFilter === "ALL" ? undefined : verificationFilter,
    sortBy: table.sortBy,
    sortOrder: table.sortOrder,
  });

  const [createCar, { isLoading: isCreating }] = useCreateCarMutation();
  const [updateCar, { isLoading: isUpdating }] = useUpdateCarMutation();
  const carQrId = carQrTarget?._id || carQrTarget?.id || "";
  const carQrQuery = useGetMyCarQrQuery(carQrId, { skip: !carQrId });

  // FIX: Backend cars are inside response.data.result.
  const cars = useMemo<TCarItem[]>(
    () => extractCars(carsResponse),
    [carsResponse],
  );
  const carsTotal = getCarsTotal(carsResponse, cars.length);

  const filteredCars = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return cars.filter((car) => {
      const matchesSearch =
        !keyword ||
        [
          car.registrationNumber,
          car.make,
          car.model,
          car.color,
          car.parkingSlot,
          getName(car.societyId),
          getName(car.flatId),
        ].some((value) =>
          String(value || "").toLowerCase().includes(keyword),
        );

      const status = getVerificationStatus(car);

      const matchesStatus =
        verificationFilter === "ALL" ||
        status === verificationFilter;

      return matchesSearch && matchesStatus;
    });
  }, [cars, search, verificationFilter]);

  const counts = getCarCounts(carsResponse, cars);

  const openCreateDialog = () => {
    setSelectedCar(undefined);
    setMode("add");
    setDialogOpen(true);
  };

  const openEditDialog = (car: TCarItem) => {
    setSelectedCar(car);
    setMode("edit");
    setDialogOpen(true);
  };

  const openViewDialog = (car: TCarItem) => {
    setSelectedCar(car);
    setMode("view");
    setDialogOpen(true);
  };

  const handleSubmit = async (payload: TCarPayload) => {
    try {
      if (mode === "edit" && selectedCar) {
        const id = getId(
          (selectedCar as TCarItem)._id ||
            (selectedCar as TCarItem).id,
        );

        if (!id) {
          throw new Error("Car ID is missing");
        }

        await updateCar({
          id,
          data: payload,
        }).unwrap();
      } else {
        await createCar(payload).unwrap();
      }

      setDialogOpen(false);
      setSelectedCar(undefined);

      // Fetch the latest cars after saving.
      await refetch();
    } catch {
      toast.error("Failed to save car. Please try again.");
    }
  };

  const renderStatus = (car: TCarItem) => {
    const status = getVerificationStatus(car);

    return (
      <span
        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${getStatusClasses(
          status,
        )}`}
      >
        {status}
      </span>
    );
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <CarFront className="h-7 w-7" />
            My Cars
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Add your cars and track their verification status.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${
                isFetching ? "animate-spin" : ""
              }`}
            />
            Refresh
          </Button>

          <Button type="button" onClick={openCreateDialog}>
            <Plus className="mr-2 h-4 w-4" />
            Add Car
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="counter-card-grid">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-gray-500">Total Cars</p>
              <p className="mt-1 text-2xl font-bold">{counts.total}</p>
            </div>
            <CarFront className="h-8 w-8 text-gray-500" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-gray-500">Pending</p>
              <p className="mt-1 text-2xl font-bold">{counts.pending}</p>
            </div>
            <Clock className="h-8 w-8 text-amber-500" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-gray-500">Verified</p>
              <p className="mt-1 text-2xl font-bold">{counts.verified}</p>
            </div>
            <CheckCircle2 className="h-8 w-8 text-green-600" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-gray-500">Rejected</p>
              <p className="mt-1 text-2xl font-bold">{counts.rejected}</p>
            </div>
            <XCircle className="h-8 w-8 text-red-500" />
          </CardContent>
        </Card>
      </div>

      {/* Cars list */}
      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={<CardTitle>My Car List</CardTitle>}
            hasActiveFilters={Boolean(search.trim()) || verificationFilter !== "ALL"}
          >
            <div className="flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  table.setPage(1);
                }}
                placeholder="Search registration, make, model, society..."
                className="pl-9"
              />
              </div>

            <Select
              value={verificationFilter}
              onValueChange={(value) => {
                setVerificationFilter(value);
                table.setPage(1);
              }}
            >
              <SelectTrigger className="w-full md:w-48">
                <SelectValue placeholder="Verification status" />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="ALL">All Statuses</SelectItem>
                <SelectItem value="PENDING">Pending</SelectItem>
                <SelectItem value="VERIFIED">Verified</SelectItem>
                <SelectItem value="REJECTED">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
          </CollapsibleFilterPanel>

          {isLoading ? (
            <div className="py-12 text-center text-gray-500">
              Loading your cars...
            </div>
          ) : isError ? (
            <div className="py-12 text-center">
              <p className="font-medium text-red-600">
                Failed to load your cars.
              </p>
              <Button
                className="mt-3"
                variant="outline"
                onClick={() => refetch()}
              >
                Try Again
              </Button>
            </div>
          ) : filteredCars.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <CarFront className="mb-3 h-12 w-12 text-gray-300" />

              <h3 className="text-lg font-semibold">
                {cars.length > 0 ? "No matching cars found" : "No cars found"}
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                {cars.length > 0
                  ? "Try changing your search or verification filter."
                  : "Add your first car to get started."}
              </p>

              {cars.length === 0 && (
                <Button className="mt-4" onClick={openCreateDialog}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Car
                </Button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                <table className="list-table">
                  <thead>
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Image</th>
                      <SortableTableHead
                        label="Registration"
                        sortKey="registrationNumber"
                        activeSortKey={table.sortBy}
                        sortDirection={table.sortOrder}
                        onSort={table.sortByColumn}
                      />
                      <SortableTableHead
                        label="Make"
                        sortKey="make"
                        activeSortKey={table.sortBy}
                        sortDirection={table.sortOrder}
                        onSort={table.sortByColumn}
                      />
                      <SortableTableHead
                        label="Model"
                        sortKey="model"
                        activeSortKey={table.sortBy}
                        sortDirection={table.sortOrder}
                        onSort={table.sortByColumn}
                      />
                      <SortableTableHead
                        label="Society"
                        sortKey="societyId"
                        activeSortKey={table.sortBy}
                        sortDirection={table.sortOrder}
                        onSort={table.sortByColumn}
                      />
                      <SortableTableHead
                        label="Flat"
                        sortKey="flatId"
                        activeSortKey={table.sortBy}
                        sortDirection={table.sortOrder}
                        onSort={table.sortByColumn}
                      />
                      <SortableTableHead
                        label="Verification"
                        sortKey="verificationStatus"
                        activeSortKey={table.sortBy}
                        sortDirection={table.sortOrder}
                        onSort={table.sortByColumn}
                      />
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredCars.map((car, index) => (
                      <tr
                        key={car._id || car.id || car.registrationNumber}
                        className="border-t hover:bg-gray-50"
                      >
                        <td className="px-4 py-3">
                          {(table.page - 1) * table.pageSize + index + 1}
                        </td>
                        <td className="px-4 py-3">
                          <ListImage
                            source={car.imageUrl}
                            alt={`${car.registrationNumber || "Car"} image`}
                            className="h-12 w-16"
                          />
                        </td>

                        <td className="px-4 py-3 font-medium">
                          {car.registrationNumber || "-"}
                        </td>

                        <td className="px-4 py-3">{car.make || "-"}</td>

                        <td className="px-4 py-3">{car.model || "-"}</td>

                        <td className="px-4 py-3">
                          {getName(car.societyId)}
                        </td>

                        <td className="px-4 py-3">
                          {getName(car.flatId)}
                        </td>

                        <td className="px-4 py-3">
                          {renderStatus(car)}
                        </td>

                        <td className="px-4 py-3 text-right">
                          {canShowCarQr && ["VERIFIED", "APPROVED"].includes(
                            getVerificationStatus(car),
                          ) ? (
                            <IconActionButton
                              label={`Show QR code for ${car.registrationNumber || "car"}`}
                              onClick={() => setCarQrTarget(car)}
                            >
                              <QrCode className="h-4 w-4" />
                            </IconActionButton>
                          ) : null}
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                title="More actions"
                                aria-label={`More actions for ${car.registrationNumber || "car"}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>

                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => openViewDialog(car)}
                              >
                                <Eye className="mr-2 h-4 w-4" />
                                View
                              </DropdownMenuItem>

                              {!["VERIFIED", "APPROVED"].includes(
                                getVerificationStatus(car),
                              ) && (
                                <DropdownMenuItem
                                  onClick={() => openEditDialog(car)}
                                >
                                  <Pencil className="mr-2 h-4 w-4" />
                                  Edit
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <ListPagination
                page={table.page}
                totalPages={Math.max(1, Math.ceil(carsTotal / table.pageSize))}
                totalItems={carsTotal}
                pageSize={table.pageSize}
                isLoading={isFetching}
                itemLabel="cars"
                onPageChange={table.setPage}
              />
            </>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit / View dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="form-dialog-panel max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {mode === "add"
                ? "Add Car"
                : mode === "edit"
                  ? "Edit Car"
                  : "Car Details"}
            </DialogTitle>
          </DialogHeader>

          <CCarForm
            mode={mode}
            initialData={selectedCar}
            loading={isCreating || isUpdating}
            onClose={() => setDialogOpen(false)}
            onSubmit={handleSubmit}
          />
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(carQrTarget)}
        onOpenChange={(open) => {
          if (!open) setCarQrTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Verified car QR code</DialogTitle>
            <DialogDescription>
              Show this code to your assigned worker before the wash starts.
            </DialogDescription>
          </DialogHeader>
          {carQrQuery.isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Loading QR code...
            </p>
          ) : carQrQuery.isError || !carQrQuery.data?.data.qrCodeImage ? (
            <div className="space-y-3 py-6 text-center">
              <p className="text-sm text-red-600">
                The QR code could not be loaded. Confirm the car is verified and
                try again.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => void carQrQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <ImagePreview
                src={carQrQuery.data.data.qrCodeImage}
                alt={`Verification QR for ${carQrQuery.data.data.registrationNumber}`}
                className="h-64 w-64 rounded-md border bg-white p-2"
              />
              <p className="font-semibold">
                {carQrQuery.data.data.registrationNumber}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CCar;
