import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  useCreateCarMutation,
  useDeleteCarMutation,
  useGetCarsQuery,
  useLazyGetCarsQuery,
  useUpdateCarMutation,
  useVerifyCarMutation,
  useRejectCarMutation,
  useGetCarStatsQuery,
  type TCar,
  type TCarPayload,
  type TCarStats,
  type TCarVerificationStatus,
} from "@/redux/features/car/carApi";
import {
  useGetSocietiesQuery,
  type TSociety,
} from "@/redux/features/society/societyApi";
import { useGetFlatsQuery, type TFlat } from "@/redux/features/flat/flatApi";
import { getApiList } from "@/utils/getApiList";

import CarForm from "./CarForm";
import ListImage from "@/components/ListImage";
import ListPagination from "@/components/ListPagination";
import SortableTableHead from "@/components/SortableTableHead";
import IconActionButton from "@/components/IconActionButton";
import useServerTable from "@/components/useServerTable";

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
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  CarFront,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";

type TMode = "add" | "edit" | "view";

type TRelatedItem = {
  _id: string;
  name?: string;
  societyName?: string;
  flatNumber?: string;
  block?: string;
  floorNumber?: number;
};

type TCarWithVerification = TCar & {
  verificationStatus?: TCarVerificationStatus;
  verificationNote?: string;
  createdByRole?: string;
  verifiedAt?: string;
};

const getList = (response: unknown): TCarWithVerification[] => {
  if (!response || typeof response !== "object") return [];

  const value = response as Record<string, unknown>;
  const data =
    value.data && typeof value.data === "object"
      ? (value.data as Record<string, unknown>)
      : undefined;
  const candidates = [
    value.data,
    data?.result,
    data?.data,
    data?.results,
    data?.docs,
    value.result,
    value.results,
    value.docs,
  ];

  for (const candidate of candidates) {
    if (
      Array.isArray(candidate) &&
      candidate.every(
        (item) =>
          item &&
          typeof item === "object" &&
          typeof (item as Record<string, unknown>)._id === "string",
      )
    ) {
      return candidate as TCarWithVerification[];
    }
  }

  return [];
};

const getId = (
  value: string | TRelatedItem | null | undefined,
): string => {
  if (typeof value === "string") return value;
  return value?._id || "";
};

const getSocietyName = (car: TCar): string => {
  const society = car.societyId;

  if (society && typeof society === "object") {
    return society.name || society.societyName || "—";
  }

  return "—";
};

const getFlatName = (car: TCar): string => {
  const flat = car.flatId;

  if (flat && typeof flat === "object") {
    const number = flat.flatNumber || "—";
    const block = flat.block ? ` (${flat.block})` : "";
    return `${number}${block}`;
  }

  return "—";
};

const getErrorMessage = (error: unknown): string => {
  if (!error || typeof error !== "object") {
    return "Something went wrong. Please try again.";
  }
  const value = error as {
    data?: {
      message?: string;
      errorMessages?: { message?: string }[];
    };
    message?: string;
  };
  return (
    value.data?.message ||
    value.data?.errorMessages?.[0]?.message ||
    value.message ||
    "Something went wrong. Please try again."
  );
};

const getVerification = (
  car: TCarWithVerification,
): TCarVerificationStatus =>
  car.verificationStatus || "VERIFIED";

const verificationLabel = (status: TCarVerificationStatus) => {
  switch (status) {
    case "VERIFIED":
      return "Verified";
    case "REJECTED":
      return "Rejected";
    default:
      return "Pending";
  }
};

const verificationClass = (status: TCarVerificationStatus) => {
  switch (status) {
    case "VERIFIED":
      return "border border-green-200 bg-green-50 text-green-700";
    case "REJECTED":
      return "border border-red-200 bg-red-50 text-red-700";
    default:
      return "border border-amber-200 bg-amber-50 text-amber-700";
  }
};

const carStatusClass = (status: string) => {
  switch (status) {
    case "Active":
      return "bg-green-100 text-green-700";
    case "Inactive":
      return "bg-gray-100 text-gray-700";
    case "Maintenance":
      return "bg-orange-100 text-orange-700";
    default:
      return "bg-gray-100 text-gray-700";
  }
};

const Car: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [societyFilter, setSocietyFilter] = useState("all");
  const [flatFilter, setFlatFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [verificationFilter, setVerificationFilter] = useState("all");
  const table = useServerTable("createdAt");
  const [isExporting, setIsExporting] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);

  const [mode, setMode] = useState<TMode>("add");
  const [selectedCar, setSelectedCar] =
    useState<TCarWithVerification | null>(null);
  const [carToReject, setCarToReject] =
    useState<TCarWithVerification | null>(null);

  const [rejectionNote, setRejectionNote] = useState("");
  const [actionError, setActionError] = useState("");

  const {
    data: carResponse,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetCarsQuery({
    page: table.page,
    limit: table.pageSize,
    search: searchTerm.trim() || undefined,
    societyId: societyFilter === "all" ? undefined : societyFilter,
    flatId: flatFilter === "all" ? undefined : flatFilter,
    status:
      statusFilter === "all" ? undefined : (statusFilter as TCar["status"]),
    verificationStatus:
      verificationFilter === "all"
        ? undefined
        : (verificationFilter as TCarVerificationStatus),
    sortBy: table.sortBy,
    sortOrder: table.sortOrder,
  });
  const [loadCarsPage] = useLazyGetCarsQuery();
  const { data: carStatsResponse } = useGetCarStatsQuery();
  const {
    data: societyResponse,
    isError: societiesError,
  } = useGetSocietiesQuery();
  const {
    data: flatResponse,
    isError: flatsError,
  } = useGetFlatsQuery();

  const [createCar, { isLoading: isCreating }] = useCreateCarMutation();
  const [updateCar, { isLoading: isUpdating }] = useUpdateCarMutation();
  const [deleteCar, { isLoading: isDeleting }] = useDeleteCarMutation();
  const [verifyCar, { isLoading: isVerifying }] = useVerifyCarMutation();
  const [rejectCar, { isLoading: isRejecting }] = useRejectCarMutation();

  const cars = useMemo(
    () => getList(carResponse),
    [carResponse],
  );
  const carsTotal =
    carResponse?.data &&
    !Array.isArray(carResponse.data) &&
    "meta" in carResponse.data
      ? carResponse.data.meta?.total ?? carResponse.data.total ?? cars.length
      : carResponse?.meta?.total ?? cars.length;
  const carsTotalPages =
    carResponse?.data &&
    !Array.isArray(carResponse.data) &&
    "meta" in carResponse.data
      ? carResponse.data.meta?.totalPages ??
        Math.ceil(carsTotal / table.pageSize)
      : carResponse?.meta?.totalPages ??
        Math.ceil(carsTotal / table.pageSize);
  const carStats: TCarStats | undefined =
    carStatsResponse?.data && "result" in carStatsResponse.data
      ? carStatsResponse.data.result
      : (carStatsResponse?.data as TCarStats | undefined) ??
        carStatsResponse?.result;

  const societyOptions = useMemo(
    () => getApiList<TSociety>(societyResponse),
    [societyResponse],
  );
  const flatOptions = useMemo(
    () => getApiList<TFlat>(flatResponse),
    [flatResponse],
  );

  const statusOptions: TCar["status"][] = [
    "Active",
    "Inactive",
    "Maintenance",
  ];
  const verificationOptions: TCarVerificationStatus[] = [
    "PENDING",
    "VERIFIED",
    "REJECTED",
  ];

  const filteredCars = cars;

  const openAddForm = () => {
    setSelectedCar(null);
    setMode("add");
    setActionError("");
    setFormOpen(true);
  };

  const openEditForm = (car: TCarWithVerification) => {
    setSelectedCar(car);
    setMode("edit");
    setActionError("");
    setFormOpen(true);
  };

  const openViewForm = (car: TCarWithVerification) => {
    setSelectedCar(car);
    setMode("view");
    setActionError("");
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setSelectedCar(null);
    setActionError("");
  };

  const handleFormSubmit = async (payload: TCarPayload) => {
    try {
      setActionError("");

      if (mode === "edit" && selectedCar) {
        await updateCar({
          id: selectedCar._id,
          data: payload,
        }).unwrap();
      } else {
        await createCar(payload).unwrap();
      }

      closeForm();
    } catch (error) {
      const message = getErrorMessage(error);
      setActionError(message);
      throw error;
    }
  };

  const handleDelete = async () => {
    if (!selectedCar) return;

    try {
      setActionError("");
      await deleteCar(selectedCar._id).unwrap();
      setDeleteOpen(false);
      setSelectedCar(null);
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const handleVerifyCar = async (car: TCarWithVerification) => {
    try {
      setActionError("");
      await verifyCar(car._id).unwrap();
      toast.success(
        "Car verified. Its QR code is now available in the customer's app.",
      );
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const openRejectDialog = (car: TCarWithVerification) => {
    setCarToReject(car);
    setRejectionNote("");
    setActionError("");
    setRejectOpen(true);
  };

  const handleRejectCar = async () => {
    if (!carToReject) return;

    if (!rejectionNote.trim()) {
      setActionError("Please enter a reason for rejecting this car.");
      return;
    }

    try {
      setActionError("");

      await rejectCar({
        id: carToReject._id,
        data: { verificationNote: rejectionNote.trim() },
      }).unwrap();

      setRejectOpen(false);
      setCarToReject(null);
      setRejectionNote("");
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const exportCSV = async () => {
    setIsExporting(true);
    try {
      const query = {
        limit: 100,
        search: searchTerm.trim() || undefined,
        societyId: societyFilter === "all" ? undefined : societyFilter,
        flatId: flatFilter === "all" ? undefined : flatFilter,
        status:
          statusFilter === "all"
            ? undefined
            : (statusFilter as TCar["status"]),
        verificationStatus:
          verificationFilter === "all"
            ? undefined
            : (verificationFilter as TCarVerificationStatus),
        sortBy: table.sortBy,
        sortOrder: table.sortOrder,
      };
      const firstPage = await loadCarsPage({ ...query, page: 1 }).unwrap();
      const allCars = getList(firstPage);
      const pageCount =
        firstPage.data &&
        !Array.isArray(firstPage.data) &&
        "meta" in firstPage.data
          ? firstPage.data.meta?.totalPages ?? 1
          : firstPage.meta?.totalPages ?? 1;
      for (let page = 2; page <= pageCount; page += 1) {
        const response = await loadCarsPage({ ...query, page }).unwrap();
        allCars.push(...getList(response));
      }

    const headers = [
      "Society",
      "Flat",
      "Owner Name",
      "Owner Phone",
      "Owner Email",
      "Registration Number",
      "Make",
      "Model",
      "Color",
      "Car Type",
      "Parking Slot",
      "Car Status",
      "Verification Status",
      "Verification Note",
      "Description",
    ];

    const rows = allCars.map((car) => [
      getSocietyName(car),
      getFlatName(car),
      car.ownerName,
      car.ownerPhone,
      car.ownerEmail || "",
      car.registrationNumber,
      car.make,
      car.model,
      car.color,
      car.carType,
      car.parkingSlot || "",
      car.status,
      verificationLabel(getVerification(car)),
      car.verificationNote || "",
      car.description || "",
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
    link.download = "cars.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsExporting(false);
    }
  };

  const pendingCount = carStats?.pending ?? cars.filter(
    (car) => getVerification(car) === "PENDING",
  ).length;

  const verifiedCount = carStats?.verified ?? cars.filter(
    (car) => getVerification(car) === "VERIFIED",
  ).length;

  const rejectedCount = carStats?.rejected ?? cars.filter(
    (car) => getVerification(car) === "REJECTED",
  ).length;

  const activeCount = carStats?.active ?? cars.filter(
    (car) => car.status === "Active",
  ).length;
 
  return (
   <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Car Management
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage cars and review customer-submitted car registrations.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={`mr-2 h-4 w-4 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>

          <CompanyFeatureGate feature="dataImportExport">
            <Button variant="outline" onClick={exportCSV} disabled={isExporting}>
              <Download className="mr-2 h-4 w-4" />
              Export CSV
            </Button>
          </CompanyFeatureGate>

          <SupportWriteAction>
            <Button onClick={openAddForm}>
              <Plus className="mr-2 h-4 w-4" />
              Add Car
            </Button>
          </SupportWriteAction>
        </div>
      </div>

      {actionError && !formOpen && !deleteOpen && !rejectOpen && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {actionError}
        </div>
      )}

      <div className="counter-card-grid">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Cars</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <p className="text-2xl font-bold">
              {carStats?.total ?? carsTotal}
            </p>
            <CarFront className="h-5 w-5 text-muted-foreground" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Pending Approval</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <p className="text-2xl font-bold text-amber-600">{pendingCount}</p>
            <Clock3 className="h-5 w-5 text-amber-600" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Verified</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <p className="text-2xl font-bold text-green-600">{verifiedCount}</p>
            <ShieldCheck className="h-5 w-5 text-green-600" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Rejected</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <p className="text-2xl font-bold text-red-600">{rejectedCount}</p>
            <XCircle className="h-5 w-5 text-red-600" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Active Cars</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between">
            <p className="text-2xl font-bold">{activeCount}</p>
            <CarFront className="h-5 w-5 text-muted-foreground" />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="space-y-4">
          <CollapsibleFilterPanel
            title={<CardTitle>All Cars</CardTitle>}
            hasActiveFilters={
              Boolean(searchTerm.trim()) ||
              societyFilter !== "all" ||
              flatFilter !== "all" ||
              statusFilter !== "all" ||
              verificationFilter !== "all"
            }
          >
            <div className="space-y-3">
            <div className="relative md:max-w-md">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search car, owner or registration..."
                value={searchTerm}
                onChange={(event) => {
                  setSearchTerm(event.target.value);
                  table.setPage(1);
                }}
              />
              </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Select
                value={societyFilter}
                onValueChange={(value) => {
                  setSocietyFilter(value);
                  setFlatFilter("all");
                  table.setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Filter by Society" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Societies</SelectItem>
                  {societyOptions.map((society) => (
                    <SelectItem key={society._id} value={society._id}>
                      {society.name || society._id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={flatFilter}
                onValueChange={(value) => {
                  setFlatFilter(value);
                  table.setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Filter by Flat" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Flats</SelectItem>
                  {flatOptions
                    .filter(
                      (flat) =>
                        societyFilter === "all" ||
                        getId(flat.societyId) === societyFilter,
                    )
                    .map((flat) => (
                      <SelectItem key={flat._id} value={flat._id}>
                        {flat.flatNumber || flat._id}
                        {flat.block ? ` (${flat.block})` : ""}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  setStatusFilter(value);
                  table.setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Filter by Car Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Car Statuses</SelectItem>
                  {statusOptions.map((status) => (
                    <SelectItem key={status} value={status}>
                      {status}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={verificationFilter}
                onValueChange={(value) => {
                  setVerificationFilter(value);
                  table.setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Verification Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Verification Statuses</SelectItem>
                  {verificationOptions.map((status) => (
                    <SelectItem key={status} value={status}>
                      {verificationLabel(status)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {societiesError || flatsError ? (
              <p role="alert" className="text-sm text-red-600 md:col-span-4">
                Could not load society or flat filter options.
              </p>
            ) : null}
          </div>
          </CollapsibleFilterPanel>

          {isLoading ? (
            <div className="py-10 text-center text-muted-foreground">
              Loading cars...
            </div>
          ) : isError ? (
            <div className="space-y-3 py-10 text-center">
              <p className="text-sm text-red-600">
                Failed to load cars. Please try again.
              </p>
              <Button variant="outline" onClick={() => refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <Table className="min-w-[1500px]">
                <TableHeader>
                  <TableRow>
                    <SortableTableHead label="Society" sortKey="societyId" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Flat" sortKey="flatId" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <TableHead>Image</TableHead>
                    <SortableTableHead label="Registration No." sortKey="registrationNumber" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Make" sortKey="make" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Model" sortKey="model" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Color" sortKey="color" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Type" sortKey="carType" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Owner" sortKey="ownerName" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Owner email" sortKey="ownerEmail" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Phone" sortKey="ownerPhone" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Car Status" sortKey="status" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Verification" sortKey="verificationStatus" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <SortableTableHead label="Verification note" sortKey="verificationNote" activeSortKey={table.sortBy} sortDirection={table.sortOrder} onSort={table.sortByColumn} />
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {filteredCars.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={15}
                        className="h-24 text-center text-muted-foreground"
                      >
                        No cars found.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredCars.map((car) => {
                      const verification = getVerification(car);

                      return (
                        <TableRow key={car._id}>
                          <TableCell className="font-medium">
                            {getSocietyName(car)}
                          </TableCell>
                          <TableCell>{getFlatName(car)}</TableCell>
                          <TableCell>
                            <ListImage
                              source={car.imageUrl}
                              alt={`${car.registrationNumber || "Car"} image`}
                              className="h-12 w-16"
                            />
                          </TableCell>
                          <TableCell className="font-semibold">
                            {car.registrationNumber}
                          </TableCell>
                          <TableCell>{car.make || "—"}</TableCell>
                          <TableCell>{car.model || "—"}</TableCell>
                          <TableCell>{car.color || "—"}</TableCell>
                          <TableCell>{car.carType || "—"}</TableCell>
                          <TableCell>{car.ownerName}</TableCell>
                          <TableCell>{car.ownerEmail || "—"}</TableCell>
                          <TableCell>{car.ownerPhone}</TableCell>
                          <TableCell>
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${carStatusClass(car.status)}`}
                            >
                              {car.status}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${verificationClass(verification)}`}
                            >
                              {verificationLabel(verification)}
                            </span>
                          </TableCell>
                          <TableCell>{car.verificationNote || "—"}</TableCell>
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              <IconActionButton
                                label="View Car"
                                onClick={() => openViewForm(car)}
                              >
                                <Eye className="h-4 w-4" />
                              </IconActionButton>

                              <SupportWriteAction>
                                <IconActionButton
                                  label="Edit Car"
                                  onClick={() => openEditForm(car)}
                                >
                                  <Pencil className="h-4 w-4" />
                                </IconActionButton>
                                <IconActionButton
                                  label="Delete Car"
                                  className="text-red-600 hover:text-red-700"
                                  onClick={() => {
                                    setSelectedCar(car);
                                    setActionError("");
                                    setDeleteOpen(true);
                                  }}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </IconActionButton>
                              </SupportWriteAction>

                              {verification === "PENDING" && (
                                <SupportWriteAction>
                                <>
                                  <IconActionButton
                                    label="Approve Car"
                                    className="text-green-600 hover:text-green-700"
                                    disabled={isVerifying}
                                    onClick={() => handleVerifyCar(car)}
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </IconActionButton>

                                  <IconActionButton
                                    label="Reject Car"
                                    className="text-red-600 hover:text-red-700"
                                    onClick={() => openRejectDialog(car)}
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </IconActionButton>
                                </>
                                </SupportWriteAction>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
              <ListPagination
                page={table.page}
                totalPages={carsTotalPages}
                totalItems={carsTotal}
                pageSize={table.pageSize}
                itemLabel="cars"
                isLoading={isFetching}
                onPageChange={table.setPage}
              />
            </div>
          )}

          <p className="text-sm text-muted-foreground">
            Showing {filteredCars.length} of {carsTotal} cars.
          </p>

          {isFetching && !isLoading && (
            <p className="text-xs text-muted-foreground">
              Refreshing data...
            </p>
          )}
        </CardContent>
      </Card>

      <CarForm
        open={formOpen}
        onClose={closeForm}
        onSubmit={handleFormSubmit}
        initialData={selectedCar}
        mode={mode}
        loading={isCreating || isUpdating}
      />

      <Dialog
        open={deleteOpen}
        onOpenChange={(open) => {
          setDeleteOpen(open);
          if (!open) setActionError("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Car</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete car{" "}
              <strong>{selectedCar?.registrationNumber}</strong>? This action
              will soft-delete the record.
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
              {isDeleting ? "Deleting..." : "Delete Car"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={rejectOpen}
        onOpenChange={(open) => {
          setRejectOpen(open);
          if (!open) {
            setCarToReject(null);
            setRejectionNote("");
            setActionError("");
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Reject Car Registration</DialogTitle>
            <DialogDescription>
              Enter the reason for rejecting{" "}
              <strong>{carToReject?.registrationNumber}</strong>. The customer
              can see this reason in their car details.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Rejection Reason *
            </label>
            <Textarea
              value={rejectionNote}
              onChange={(event) => {
                setRejectionNote(event.target.value);
                setActionError("");
              }}
              placeholder="Explain why this car registration is being rejected..."
              rows={4}
            />
          </div>

          {actionError && (
            <p role="alert" className="text-sm text-red-600">
              {actionError}
            </p>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRejectOpen(false)}
              disabled={isRejecting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleRejectCar}
              disabled={isRejecting || !rejectionNote.trim()}
            >
              {isRejecting ? "Rejecting..." : "Reject Car"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Car;