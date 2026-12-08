import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, File, Pencil, PlusCircle, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ListImage from "@/components/ListImage";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import { useSupportReadOnly } from "@/components/layout/SupportModeReadOnlyContext";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
  useGetServiceQuery,
  useDeleteServiceMutation,
  useLazyGetServiceQuery,
} from "@/redux/features/service/serviceApi";
import { Input } from "@/components/ui/input";
import SortableTableHead from "@/components/SortableTableHead";
import useServerTable from "@/components/useServerTable";
import ListPagination from "@/components/ListPagination";
import IconActionButton from "@/components/IconActionButton";

type ServiceItem = {
  _id: string;
  id?: number;
  title: string;
  description: string;
  price: string | number;
  duration: number | string;
  image?: string[];
  isDeleted?: boolean;
  createdAt?: string;
};

const AllService = () => {
  const { page, setPage, sortBy, sortOrder, sortByColumn, pageSize } =
    useServerTable("createdAt");
  const supportReadOnly = useSupportReadOnly();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const listParams = {
    searchTerm: searchTerm.trim() || undefined,
    page,
    limit: pageSize,
    sortBy,
    sortOrder,
  };

  const { data, isLoading, isFetching, isError } = useGetServiceQuery(listParams);
  const [getServicePage] = useLazyGetServiceQuery();
  const [deleteService, { isLoading: isDeleting }] =
    useDeleteServiceMutation();

  // Supports APIs that return either an array or a paginated result.
  const responseData = data?.data as unknown as {
    data?: ServiceItem[] | {
      result?: ServiceItem[];
      meta?: { page?: number; limit?: number; total?: number; totalPage?: number };
    };
  }["data"];
  const services: ServiceItem[] = Array.isArray(responseData)
    ? responseData
    : responseData?.result ?? [];
  const serviceMeta = Array.isArray(responseData) ? undefined : responseData?.meta;

  const handleDelete = async (id: string) => {
    try {
      const response = await deleteService(id).unwrap();
      toast.success(response?.message || "Service deleted successfully!");
    } catch (error: unknown) {
      const message =
        error && typeof error === "object" &&
        "data" in error &&
        error.data &&
        typeof error.data === "object" &&
        "message" in error.data
          ? String(error.data.message)
          : "Failed to delete service.";
      toast.error(
        message
      );
    }
  };

  const handleExport = async () => {
    const allServices: ServiceItem[] = [];
    let exportPage = 1;
    let totalPages = 1;
    try {
      do {
        const response = await getServicePage({
          ...listParams,
          page: exportPage,
        }).unwrap();
        allServices.push(...(response.data?.result ?? []));
        totalPages = response.data?.meta?.totalPage ?? 1;
        exportPage += 1;
      } while (exportPage <= totalPages);
    } catch {
      toast.error("Services could not be exported.");
      return;
    }

    if (!allServices.length) {
      toast.error("No services available to export.");
      return;
    }

    const headers = [
      "Title",
      "Description",
      "Price",
      "Duration",
      "Status",
      "Created At",
    ];

    const rows = allServices.map((service) => [
      service.title,
      service.description,
      service.price,
      service.duration,
      service.isDeleted ? "Deleted" : "Active",
      service.createdAt?.split("T")[0] || "",
    ]);

    const escapeCsv = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "services.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex min-h-screen w-full flex-col space-y-6 bg-muted/40 px-4 py-4 sm:px-6 lg:px-14">
      <main className="grid flex-1 items-start gap-4 md:gap-8">
        <Card>
          <CardHeader>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>All Services</CardTitle>
                <CardDescription>
                  Manage your services, prices, duration, and status.
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 gap-2"
                  onClick={handleExport}
                >
                  <File className="h-4 w-4" />
                  Export CSV
                </Button>

                <SupportWriteAction>
                  <Button
                    size="sm"
                    className="h-9 gap-2"
                    onClick={() => navigate("/dashboard/addService")}
                  >
                    <PlusCircle className="h-4 w-4" />
                    Add Service
                  </Button>
                </SupportWriteAction>
              </div>
            </div>
          </CardHeader>

          <CardContent>
            <div className="relative mb-4 max-w-md">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search services..."
                value={searchTerm}
                onChange={(event) => {
                  setPage(1);
                  setSearchTerm(event.target.value);
                }}
              />
            </div>
            {isLoading ? (
              <div className="py-10 text-center text-muted-foreground">
                Loading services...
              </div>
            ) : isError ? (
              <div className="py-10 text-center text-red-500">
                Failed to load services. Please try again.
              </div>
            ) : services.length === 0 ? (
              <div className="py-10 text-center text-muted-foreground">
                No services found. Click Add Service to create one.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-md border">
                <Table className="min-w-[1100px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Image</TableHead>
                      <SortableTableHead label="Title" sortKey="title" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                          <SortableTableHead label="Description" sortKey="description" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                          <SortableTableHead label="Price" sortKey="price" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                          <SortableTableHead label="Duration" sortKey="duration" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                          <SortableTableHead label="Status" sortKey="isDeleted" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                          <SortableTableHead label="Created At" sortKey="createdAt" activeSortKey={sortBy} sortDirection={sortOrder} onSort={sortByColumn} />
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {services.map((service) => (
                      <TableRow key={service._id}>
                        <TableCell>
                          <ListImage
                            source={service.image}
                            alt={service.title}
                            className="h-14 w-14"
                          />
                        </TableCell>

                        <TableCell className="min-w-[130px] font-medium">
                          {service.title}
                        </TableCell>

                        <TableCell className="max-w-[250px]">
                          <p className="line-clamp-2">
                            {service.description}
                          </p>
                        </TableCell>

                        <TableCell>₹{service.price}</TableCell>

                        <TableCell>{service.duration} min</TableCell>

                        <TableCell>
                          {service.isDeleted ? (
                            <Badge variant="destructive">Deleted</Badge>
                          ) : (
                            <Badge className="bg-green-600">Active</Badge>
                          )}
                        </TableCell>

                        <TableCell>
                          {service.createdAt?.split("T")[0] || "-"}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <IconActionButton
                              label="View Service"
                              onClick={() => navigate(`/service/${service._id}`)}
                            ><Eye className="h-4 w-4" /></IconActionButton>
                            <IconActionButton
                              label="Edit Service"
                              disabled={supportReadOnly}
                              onClick={() => navigate(`/dashboard/editService/${service._id}`)}
                            ><Pencil className="h-4 w-4" /></IconActionButton>
                            <IconActionButton
                              label="Delete Service"
                              disabled={supportReadOnly || isDeleting || service.isDeleted}
                              className="text-red-600 hover:text-red-700"
                              onClick={() => handleDelete(service._id)}
                            ><Trash2 className="h-4 w-4" /></IconActionButton>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {!isLoading && !isError && (
              <ListPagination
                page={page}
                totalPages={serviceMeta?.totalPage ?? 1}
                totalItems={serviceMeta?.total ?? services.length}
                pageSize={pageSize}
                isLoading={isFetching}
                itemLabel="services"
                onPageChange={setPage}
              />
            )}
          </CardContent>

          <CardFooter>
            <p className="text-sm text-muted-foreground">
              Total services: <strong>{serviceMeta?.total ?? services.length}</strong>
            </p>
          </CardFooter>
        </Card>
      </main>
    </div>
  );
};

export default AllService;
