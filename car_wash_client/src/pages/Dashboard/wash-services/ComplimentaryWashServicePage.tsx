import React, { useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SupportWriteAction } from "@/components/layout/SupportModeContext";
import IconActionButton from "@/components/IconActionButton";
import ListPagination from "@/components/ListPagination";
import useServerTable from "@/components/useServerTable";
import {
  useCreateComplimentaryWashServiceMutation,
  useDeleteComplimentaryWashServiceMutation,
  useGetComplimentaryWashServicesQuery,
  useUpdateComplimentaryWashServiceMutation,
  type ComplimentaryWashService,
  type ComplimentaryWashServicePayload,
} from "@/redux/features/complimentaryWashService/complimentaryWashServiceApi";

type ServiceForm = {
  name: string;
  description: string;
  durationMinutes: string;
  requiresWater: boolean;
  status: "Active" | "Inactive";
};

const initialForm: ServiceForm = {
  name: "",
  description: "",
  durationMinutes: "30",
  requiresWater: true,
  status: "Active",
};

const errorMessage = (error: unknown) => {
  if (!error || typeof error !== "object") {
    return "Something went wrong. Please try again.";
  }
  const value = error as {
    data?: { message?: unknown };
    message?: unknown;
  };
  const message = value.data?.message ?? value.message;
  return typeof message === "string"
    ? message
    : "Something went wrong. Please try again.";
};

const ComplimentaryWashServicePage: React.FC = () => {
  const { page, setPage, pageSize } = useServerTable("name");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingService, setEditingService] =
    useState<ComplimentaryWashService | null>(null);
  const [form, setForm] = useState<ServiceForm>({ ...initialForm });
  const [actionError, setActionError] = useState("");

  const {
    data: response,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useGetComplimentaryWashServicesQuery({
    searchTerm: searchTerm.trim() || undefined,
    status: statusFilter === "all" ? undefined : statusFilter,
    page,
    limit: pageSize,
    sortBy: "name",
    sortOrder: "asc",
  });
  const [createService, { isLoading: isCreating }] =
    useCreateComplimentaryWashServiceMutation();
  const [updateService, { isLoading: isUpdating }] =
    useUpdateComplimentaryWashServiceMutation();
  const [deleteService] = useDeleteComplimentaryWashServiceMutation();

  const services = response?.data ?? [];
  const meta = response?.meta;

  const openAddForm = () => {
    setEditingService(null);
    setForm({ ...initialForm });
    setActionError("");
    setFormOpen(true);
  };

  const openEditForm = (service: ComplimentaryWashService) => {
    setEditingService(service);
    setForm({
      name: service.name,
      description: service.description ?? "",
      durationMinutes: String(service.durationMinutes),
      requiresWater: service.requiresWater !== false,
      status: service.status,
    });
    setActionError("");
    setFormOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError("");
    const payload: ComplimentaryWashServicePayload = {
      name: form.name.trim(),
      description: form.description.trim(),
      durationMinutes: Number(form.durationMinutes),
      requiresWater: form.requiresWater,
      status: form.status,
    };

    try {
      if (editingService) {
        await updateService({ id: editingService._id, body: payload }).unwrap();
        toast.success("Free wash service updated.");
      } else {
        await createService(payload).unwrap();
        toast.success("Free wash service created.");
      }
      setFormOpen(false);
      setEditingService(null);
      setForm({ ...initialForm });
      refetch();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const handleDelete = async (service: ComplimentaryWashService) => {
    if (
      !window.confirm(
        `Delete "${service.name}" from the free wash service catalog?`,
      )
    ) {
      return;
    }
    try {
      await deleteService(service._id).unwrap();
      toast.success("Free wash service deleted.");
      refetch();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Free Wash Services
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage standalone services available for complimentary membership
            bookings.
          </p>
        </div>
        <SupportWriteAction>
          <Button onClick={openAddForm}>
            <Plus className="mr-2 h-4 w-4" />
            Add Free Wash Service
          </Button>
        </SupportWriteAction>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search free wash services..."
            value={searchTerm}
            onChange={(event) => {
              setSearchTerm(event.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={statusFilter}
          onValueChange={(value) => {
            setStatusFilter(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-48">
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="Active">Active</SelectItem>
            <SelectItem value="Inactive">Inactive</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Service</TableHead>
              <TableHead>Duration</TableHead>
              <TableHead>Water</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center">
                  Loading free wash services...
                </TableCell>
              </TableRow>
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center">
                  <p className="mb-3 text-destructive">
                    Unable to load free wash services.
                  </p>
                  <Button variant="outline" onClick={() => refetch()}>
                    Try again
                  </Button>
                </TableCell>
              </TableRow>
            ) : services.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-10 text-center text-muted-foreground"
                >
                  No free wash services found.
                </TableCell>
              </TableRow>
            ) : (
              services.map((service) => (
                <TableRow key={service._id}>
                  <TableCell>
                    <p className="font-medium">{service.name}</p>
                    {service.description ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {service.description}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>{service.durationMinutes} min</TableCell>
                  <TableCell>
                    {service.requiresWater ? "Required" : "Not required"}
                  </TableCell>
                  <TableCell>{service.status}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <SupportWriteAction>
                        <IconActionButton
                          label="Edit free wash service"
                          onClick={() => openEditForm(service)}
                        >
                          <Pencil className="h-4 w-4" />
                        </IconActionButton>
                        <IconActionButton
                          label="Delete free wash service"
                          onClick={() => handleDelete(service)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </IconActionButton>
                      </SupportWriteAction>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ListPagination
        page={page}
        totalPages={meta?.totalPage ?? 1}
        totalItems={meta?.total ?? services.length}
        pageSize={pageSize}
        isLoading={isFetching}
        itemLabel="free wash services"
        onPageChange={setPage}
      />

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingService ? "Edit Free Wash Service" : "Add Free Wash Service"}
            </DialogTitle>
            <DialogDescription>
              These standalone services appear in complimentary membership
              allocations.
            </DialogDescription>
          </DialogHeader>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <Label htmlFor="free-service-name">Name *</Label>
              <Input
                id="free-service-name"
                value={form.name}
                onChange={(event) =>
                  setForm((current) => ({ ...current, name: event.target.value }))
                }
                minLength={2}
                maxLength={120}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="free-service-description">Description</Label>
              <Input
                id="free-service-description"
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    description: event.target.value,
                  }))
                }
                maxLength={1000}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="free-service-duration">Duration (minutes) *</Label>
                <Input
                  id="free-service-duration"
                  type="number"
                  min={1}
                  step={1}
                  value={form.durationMinutes}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      durationMinutes: event.target.value,
                    }))
                  }
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={form.status}
                  onValueChange={(status: "Active" | "Inactive") =>
                    setForm((current) => ({ ...current, status }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.requiresWater}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    requiresWater: event.target.checked,
                  }))
                }
              />
              Requires water
            </label>
            {actionError ? (
              <p role="alert" className="text-sm text-destructive">
                {actionError}
              </p>
            ) : null}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating || isUpdating}>
                {isCreating || isUpdating ? "Saving..." : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ComplimentaryWashServicePage;
