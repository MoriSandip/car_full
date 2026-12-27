import { FormEvent, useEffect, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import CollapsibleFilterPanel from "@/components/ui/collapsible-filter-panel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  permissionModules,
  type AdminAccount,
  type AdminPermissions,
  type AdminRole,
  type AppSettings,
  type ModulePermission,
  useAssignAdminRoleMutation,
  useCreateAdminRoleMutation,
  useDeleteAdminRoleMutation,
  useGetAdminAccountsQuery,
  useGetCompaniesQuery,
  useGetAdminRolesQuery,
  useGetAppConfigurationQuery,
  useGetMyAdminAccessQuery,
  useGetSettingsSocietiesQuery,
  useResetSocietyConfigurationMutation,
  useUpdateAdminRoleMutation,
  useUpdateAppConfigurationMutation,
} from "@/redux/features/settings/settingsApi";
import { useGetWashServicesQuery } from "@/redux/features/washService/washServiceApi";
import { isDecimalInput, parsePriceInput } from "@/utils/decimalInput";

type RoleDraft = {
  id?: string;
  name: string;
  description: string;
  permissions: AdminPermissions;
  isActive: boolean;
};

const moduleLabels: Record<(typeof permissionModules)[number], string> = {
  dashboard: "Dashboard",
  societies: "Society management",
  flats: "Flat management",
  cars: "Car management",
  customers: "Customer management",
  bookings: "Booking management",
  workers: "Worker management",
  attendancePayroll: "Attendance & payroll",
  services: "Services & slots",
  memberships: "Memberships & plans",
  payments: "Payments & transactions",
  offers: "Offers & referrals",
  announcements: "Notification management",
  reports: "Reports & analytics",
  inventory: "Inventory",
  support: "Complaints & support",
  users: "Admin accounts",
  settings: "Application settings",
};
const dayLabels = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const blankPermissions = (): AdminPermissions =>
  Object.fromEntries(
    permissionModules.map((module) => [
      module,
      { view: false, manage: false },
    ]),
  ) as AdminPermissions;

const normalizedPermissions = (
  permissions?: Partial<AdminPermissions>,
): AdminPermissions => {
  const defaults = blankPermissions();
  for (const module of permissionModules) {
    defaults[module] = {
      view: Boolean(permissions?.[module]?.view),
      manage: Boolean(permissions?.[module]?.manage),
    };
  }
  return defaults;
};

const errorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null && "data" in error) {
    const data = error.data;
    if (typeof data === "object" && data !== null && "message" in data) {
      if (typeof data.message === "string") return data.message;
    }
  }
  return error instanceof Error ? error.message : "Settings update failed.";
};

const roleIdOf = (user: AdminAccount) =>
  typeof user.adminRoleId === "string"
    ? user.adminRoleId
    : user.adminRoleId?._id ?? "";

const SettingsPermissions = () => {
  const accessQuery = useGetMyAdminAccessQuery();
  const access = accessQuery.data?.data;
  const isSuperAdmin = Boolean(access?.isSuperAdmin);
  const rolesQuery = useGetAdminRolesQuery(undefined, { skip: !isSuperAdmin });
  const usersQuery = useGetAdminAccountsQuery(undefined, { skip: !isSuperAdmin });
  const companiesQuery = useGetCompaniesQuery(undefined, { skip: !isSuperAdmin });
  const societiesQuery = useGetSettingsSocietiesQuery(undefined, {
    skip:
      isSuperAdmin ||
      (!access?.permissions?.settings?.view &&
        !access?.permissions?.settings?.manage),
  });
  const societies = societiesQuery.data?.data ?? [];
  const [selectedSocietyId, setSelectedSocietyId] = useState("");
  const canViewSettings =
    !isSuperAdmin &&
    Boolean(
      access?.permissions?.settings?.view ||
        access?.permissions?.settings?.manage,
    );
  const canManageSettings =
    !isSuperAdmin && access?.permissions?.settings?.manage;
  const configQuery = useGetAppConfigurationQuery(
    selectedSocietyId || undefined,
    { skip: !canViewSettings },
  );
  const [configForm, setConfigForm] = useState<AppSettings | null>(null);
  const [servicePriceDrafts, setServicePriceDrafts] = useState<
    Record<string, string>
  >({});
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [roleDraft, setRoleDraft] = useState<RoleDraft | null>(null);
  const [roleSearch, setRoleSearch] = useState("");
  const [pendingDeleteRole, setPendingDeleteRole] = useState<AdminRole | null>(null);
  const [adminCompanySelections, setAdminCompanySelections] = useState<
    Record<string, string>
  >({});
  const [adminRoleSelections, setAdminRoleSelections] = useState<
    Record<string, string>
  >({});
  const [createRole, createRoleState] = useCreateAdminRoleMutation();
  const [updateRole, updateRoleState] = useUpdateAdminRoleMutation();
  const [deleteRole, deleteRoleState] = useDeleteAdminRoleMutation();
  const [assignRole] = useAssignAdminRoleMutation();
  const [saveConfiguration, saveConfigurationState] =
    useUpdateAppConfigurationMutation();
  const [resetConfiguration, resetConfigurationState] =
    useResetSocietyConfigurationMutation();
  const roles = rolesQuery.data?.data ?? [];
  const filteredRoles = roles.filter((role) =>
    `${role.name} ${role.description ?? ""}`
      .toLowerCase()
      .includes(roleSearch.trim().toLowerCase()),
  );
  const adminUsers = usersQuery.data?.data ?? [];
  const companies = companiesQuery.data?.data ?? [];
  const configuration = configQuery.data?.data;
  const serviceQuery = useGetWashServicesQuery({
    status: "Active",
    page: 1,
    limit: 100,
  });
  const services = serviceQuery.data?.data ?? [];
  const [holidayDraft, setHolidayDraft] = useState("");

  useEffect(() => {
    setConfigForm(configuration?.effective ?? null);
    setServicePriceDrafts(
      Object.fromEntries(
        (configuration?.effective?.operations?.servicePriceOverrides ?? []).map(
          (override) => [override.serviceId, String(override.price)],
        ),
      ),
    );
    setHolidayDraft(
      (configuration?.effective?.operations?.holidays ?? [])
        .map((holiday) => `${holiday.date}, ${holiday.label}`)
        .join("\n"),
    );
  }, [configuration, selectedSocietyId]);

  const updateBusinessHours = (
    dayOfWeek: number,
    patch: Partial<AppSettings["operations"]["businessHours"][number]>,
  ) => {
    setConfigForm((current) =>
      current
        ? {
            ...current,
            operations: {
              ...current.operations,
              businessHours: current.operations.businessHours.map((day) =>
                day.dayOfWeek === dayOfWeek ? { ...day, ...patch } : day,
              ),
            },
          }
        : current,
    );
  };

  const openNewRole = () => {
    setRoleDraft({
      name: "",
      description: "",
      permissions: blankPermissions(),
      isActive: true,
    });
    setRoleDialogOpen(true);
  };

  const openRole = (role: AdminRole) => {
    setRoleDraft({
      id: role._id,
      name: role.name,
      description: role.description ?? "",
      permissions: normalizedPermissions(role.permissions),
      isActive: role.isActive,
    });
    setRoleDialogOpen(true);
  };

  const saveRole = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!roleDraft) return;
    const payload = {
      name: roleDraft.name.trim(),
      description: roleDraft.description.trim(),
      permissions: roleDraft.permissions,
      isActive: roleDraft.isActive,
    };
    try {
      if (roleDraft.id) {
        await updateRole({ id: roleDraft.id, body: payload }).unwrap();
        toast.success("Administrator role updated.");
      } else {
        await createRole(payload).unwrap();
        toast.success("Administrator role created.");
      }
      setRoleDialogOpen(false);
      setRoleDraft(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const removeRole = async () => {
    if (!pendingDeleteRole) return;
    try {
      await deleteRole(pendingDeleteRole._id).unwrap();
      toast.success("Administrator role deleted.");
      setPendingDeleteRole(null);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const saveAdminAccess = async (user: AdminAccount) => {
    const roleId = adminRoleSelections[user._id] ?? roleIdOf(user);
    const companyId =
      adminCompanySelections[user._id] ??
      (typeof user.companyId === "string"
        ? user.companyId
        : user.companyId?._id ?? "");
    if (!roleId) {
      toast.error("Choose an active permission role.");
      return;
    }
    if (!companyId) {
      toast.error("Choose a company before assigning an administrator role.");
      return;
    }
    try {
      await assignRole({
        id: user._id,
        adminRoleId: roleId,
        companyId,
      }).unwrap();
      toast.success(`Access updated for ${user.name || user.email}.`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!configForm || !configuration) return;
    const holidays = holidayDraft
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [date = "", ...labelParts] = line.split(",");
        return { date: date.trim(), label: labelParts.join(",").trim() };
      });
    if (
      holidays.some(
        ({ date, label }) =>
          !/^\d{4}-\d{2}-\d{2}$/.test(date) || !label,
      )
    ) {
      toast.error("Enter holidays as YYYY-MM-DD, Holiday name (one per line).");
      return;
    }
    const servicePriceOverrides = [...configForm.operations.servicePriceOverrides]
      .filter(
        (override) =>
          !services.some((service) => service._id === override.serviceId),
      );
    for (const service of services) {
      const current = configForm.operations.servicePriceOverrides.find(
        (override) => override.serviceId === service._id,
      );
      const rawPrice =
        servicePriceDrafts[service._id] ?? String(current?.price ?? "");
      if (!rawPrice) continue;
      const price = parsePriceInput(rawPrice);
      if (price === null) {
        toast.error(`Enter a valid override price for ${service.name}.`);
        return;
      }
      servicePriceOverrides.push({ serviceId: service._id, price });
    }
    try {
      await saveConfiguration({
        ...(selectedSocietyId ? { societyId: selectedSocietyId } : {}),
        settings: {
          ...configForm,
          operations: {
            ...configForm.operations,
            holidays,
            servicePriceOverrides,
          },
        },
      }).unwrap();
      toast.success(
        selectedSocietyId
          ? "Society settings saved."
          : "Global application settings saved.",
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const resetSettings = async () => {
    if (!selectedSocietyId) return;
    try {
      await resetConfiguration(selectedSocietyId).unwrap();
      toast.success("Society settings now inherit global defaults.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const patchPermission = (
    module: keyof AdminPermissions,
    key: keyof ModulePermission,
    value: boolean,
  ) => {
    setRoleDraft((current) =>
      current
        ? {
            ...current,
            permissions: {
              ...current.permissions,
              [module]: { ...current.permissions[module], [key]: value },
            },
          }
        : current,
    );
  };

  const settingsForm = (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <CardTitle>Application configuration</CardTitle>
            <CardDescription className="mt-1">
              Global defaults can be selectively overridden for each society.
              Booking policies are enforced by the server.
            </CardDescription>
          </div>
          <Select
            value={selectedSocietyId || "global"}
            onValueChange={(value) =>
              setSelectedSocietyId(value === "global" ? "" : value)
            }
          >
            <SelectTrigger className="w-full sm:w-64" aria-label="Settings scope">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="global">Global defaults</SelectItem>
              {societies.map((society) => (
                <SelectItem key={society._id} value={society._id}>
                  {society.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {configQuery.isLoading || !configForm ? (
          <p className="text-sm text-slate-500">Loading configuration...</p>
        ) : configQuery.isError ? (
          <p className="text-sm text-red-600">
            Configuration could not be loaded. Check your settings permission.
          </p>
        ) : (
          <form onSubmit={saveSettings} className="space-y-8">
            <section className="space-y-4">
              <h3 className="font-semibold text-slate-900">General</h3>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="settings-app-name">Application name</Label>
                  <Input
                    id="settings-app-name"
                    value={configForm.general.appName}
                    maxLength={60}
                    disabled={!canManageSettings}
                    onChange={(event) =>
                      setConfigForm({
                        ...configForm,
                        general: {
                          ...configForm.general,
                          appName: event.target.value,
                        },
                      })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-support-email">Support email</Label>
                  <Input
                    id="settings-support-email"
                    type="email"
                    value={configForm.general.supportEmail}
                    disabled={!canManageSettings}
                    onChange={(event) =>
                      setConfigForm({
                        ...configForm,
                        general: {
                          ...configForm.general,
                          supportEmail: event.target.value,
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="settings-support-phone">Support phone</Label>
                  <Input
                    id="settings-support-phone"
                    value={configForm.general.supportPhone}
                    maxLength={30}
                    disabled={!canManageSettings}
                    onChange={(event) =>
                      setConfigForm({
                        ...configForm,
                        general: {
                          ...configForm.general,
                          supportPhone: event.target.value,
                        },
                      })
                    }
                  />
                </div>
              </div>
            </section>

            <section className="space-y-4">
              <div>
                <h3 className="font-semibold text-slate-900">Booking policy</h3>
                <p className="text-sm text-slate-500">
                  Cutoffs apply to customer and admin cancellations/rescheduling.
                  A value of zero disables the cutoff.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="max-advance-days">Maximum advance booking (days)</Label>
                  <Input
                    id="max-advance-days"
                    type="number"
                    min={1}
                    max={3650}
                    value={configForm.booking.maxAdvanceDays}
                    disabled={!canManageSettings}
                    onChange={(event) =>
                      setConfigForm({
                        ...configForm,
                        booking: {
                          ...configForm.booking,
                          maxAdvanceDays: Number(event.target.value),
                        },
                      })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cancel-cutoff">Cancellation cutoff (hours)</Label>
                  <Input
                    id="cancel-cutoff"
                    type="number"
                    min={0}
                    max={720}
                    value={configForm.booking.cancellationCutoffHours}
                    disabled={!canManageSettings}
                    onChange={(event) =>
                      setConfigForm({
                        ...configForm,
                        booking: {
                          ...configForm.booking,
                          cancellationCutoffHours: Number(event.target.value),
                        },
                      })
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reschedule-cutoff">Reschedule cutoff (hours)</Label>
                  <Input
                    id="reschedule-cutoff"
                    type="number"
                    min={0}
                    max={720}
                    value={configForm.booking.reschedulingCutoffHours}
                    disabled={!canManageSettings}
                    onChange={(event) =>
                      setConfigForm({
                        ...configForm,
                        booking: {
                          ...configForm.booking,
                          reschedulingCutoffHours: Number(event.target.value),
                        },
                      })
                    }
                    required
                  />
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Checkbox
                  id="same-day-bookings"
                  checked={configForm.booking.allowSameDayBookings}
                  disabled={!canManageSettings}
                  onCheckedChange={(checked) =>
                    setConfigForm({
                      ...configForm,
                      booking: {
                        ...configForm.booking,
                        allowSameDayBookings: checked === true,
                      },
                    })
                  }
                />
                <Label htmlFor="same-day-bookings">
                  Allow same-day bookings
                </Label>
              </div>
            </section>

            <section className="space-y-4 border-t pt-6">
              <div>
                <h3 className="font-semibold text-slate-900">
                  Location operations
                </h3>
                <p className="text-sm text-slate-500">
                  Configure up to two daily booking windows for the selected
                  service location, including overnight windows. Customers
                  choose dates only; service times follow these hours and
                  available workers in the society are assigned automatically.
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {configForm.operations.businessHours
                  .slice()
                  .sort((left, right) => left.dayOfWeek - right.dayOfWeek)
                  .map((hours) => {
                    const secondShift = hours.secondShift;
                    return (
                      <div
                        key={hours.dayOfWeek}
                        className="space-y-3 rounded-md border p-3"
                      >
                        <div className="grid grid-cols-[auto_1fr_1fr_1fr] items-center gap-2">
                          <Checkbox
                            id={`business-open-${hours.dayOfWeek}`}
                            checked={hours.isOpen}
                            disabled={!canManageSettings}
                            onCheckedChange={(checked) =>
                              updateBusinessHours(hours.dayOfWeek, {
                                isOpen: checked === true,
                              })
                            }
                          />
                          <Label htmlFor={`business-open-${hours.dayOfWeek}`}>
                            {dayLabels[hours.dayOfWeek]}
                          </Label>
                          <Input
                            aria-label={`${dayLabels[hours.dayOfWeek]} first shift opening time`}
                            type="time"
                            value={hours.opensAt}
                            disabled={!canManageSettings || !hours.isOpen}
                            onChange={(event) =>
                              updateBusinessHours(hours.dayOfWeek, {
                                opensAt: event.target.value,
                              })
                            }
                          />
                          <Input
                            aria-label={`${dayLabels[hours.dayOfWeek]} first shift closing time`}
                            type="time"
                            value={hours.closesAt}
                            disabled={!canManageSettings || !hours.isOpen}
                            onChange={(event) =>
                              updateBusinessHours(hours.dayOfWeek, {
                                closesAt: event.target.value,
                              })
                            }
                          />
                        </div>
                        {hours.isOpen && secondShift ? (
                          <div className="grid grid-cols-[auto_1fr_1fr_auto] items-center gap-2 pl-8">
                            <span className="text-xs text-muted-foreground">
                              2nd shift
                            </span>
                            <Input
                              aria-label={`${dayLabels[hours.dayOfWeek]} second shift opening time`}
                              type="time"
                              value={secondShift.opensAt}
                              disabled={!canManageSettings}
                              onChange={(event) =>
                                updateBusinessHours(hours.dayOfWeek, {
                                  secondShift: {
                                    ...secondShift,
                                    opensAt: event.target.value,
                                  },
                                })
                              }
                            />
                            <Input
                              aria-label={`${dayLabels[hours.dayOfWeek]} second shift closing time`}
                              type="time"
                              value={secondShift.closesAt}
                              disabled={!canManageSettings}
                              onChange={(event) =>
                                updateBusinessHours(hours.dayOfWeek, {
                                  secondShift: {
                                    ...secondShift,
                                    closesAt: event.target.value,
                                  },
                                })
                              }
                            />
                            <Button
                              type="button"
                              variant="outline"
                              aria-label={`Remove ${dayLabels[hours.dayOfWeek]} second shift window`}
                              disabled={!canManageSettings}
                              onClick={() =>
                                updateBusinessHours(hours.dayOfWeek, {
                                  secondShift: null,
                                })
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        ) : null}
                        {hours.isOpen && !secondShift ? (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={!canManageSettings}
                            onClick={() =>
                              updateBusinessHours(hours.dayOfWeek, {
                                secondShift: {
                                  opensAt: "18:00",
                                  closesAt: "22:00",
                                },
                              })
                            }
                          >
                            Add second shift window
                          </Button>
                        ) : null}
                      </div>
                    );
                  })}
              </div>
              <div className="space-y-2">
                <Label htmlFor="business-holidays">
                  Public holidays (YYYY-MM-DD, name; one per line)
                </Label>
                <Textarea
                  id="business-holidays"
                  value={holidayDraft}
                  disabled={!canManageSettings}
                  onChange={(event) => setHolidayDraft(event.target.value)}
                  placeholder={"2026-12-25, Christmas"}
                  rows={5}
                />
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {[
                  {
                    key: "bookingSuspended" as const,
                    id: "booking-suspended",
                    label: "Temporarily suspend all new bookings",
                  },
                  {
                    key: "weatherPause" as const,
                    id: "weather-pause",
                    label: "Pause bookings due to adverse weather",
                  },
                  {
                    key: "waterAvailable" as const,
                    id: "water-available",
                    label: "Water supply available",
                  },
                  {
                    key: "equipmentAvailable" as const,
                    id: "equipment-available",
                    label: "Essential equipment operational",
                  },
                ].map((control) => (
                  <div key={control.key} className="flex items-start gap-3">
                    <Checkbox
                      id={control.id}
                      checked={configForm.operations[control.key]}
                      disabled={!canManageSettings}
                      onCheckedChange={(checked) =>
                        setConfigForm({
                          ...configForm,
                          operations: {
                            ...configForm.operations,
                            [control.key]: checked === true,
                          },
                        })
                      }
                    />
                    <Label htmlFor={control.id}>{control.label}</Label>
                  </div>
                ))}
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="suspension-reason">
                    Closure reason or customer notice
                  </Label>
                  <Input
                    id="suspension-reason"
                    value={configForm.operations.suspensionReason}
                    maxLength={250}
                    disabled={!canManageSettings}
                    onChange={(event) =>
                      setConfigForm({
                        ...configForm,
                        operations: {
                          ...configForm.operations,
                          suspensionReason: event.target.value,
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="weather-message">
                    Weather pause message
                  </Label>
                  <Input
                    id="weather-message"
                    value={configForm.operations.weatherMessage}
                    maxLength={250}
                    disabled={!canManageSettings}
                    onChange={(event) =>
                      setConfigForm({
                        ...configForm,
                        operations: {
                          ...configForm.operations,
                          weatherMessage: event.target.value,
                        },
                      })
                    }
                  />
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <h4 className="text-sm font-semibold">Location pricing</h4>
                  <p className="text-xs text-slate-500">
                    Leave a price blank to use the company-wide service price.
                    Changes apply to new bookings only.
                  </p>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {services.map((service) => {
                    const override =
                      configForm.operations.servicePriceOverrides.find(
                        (item) => item.serviceId === service._id,
                      );
                    return (
                      <div
                        key={service._id}
                        className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-md border p-3"
                      >
                        <Label htmlFor={`location-price-${service._id}`}>
                          {service.name} (base ₹{service.price})
                        </Label>
                        <Input
                          id={`location-price-${service._id}`}
                          type="text"
                          inputMode="decimal"
                          pattern="[0-9]*([.][0-9]{0,2})?"
                          placeholder="Base price"
                          value={
                            servicePriceDrafts[service._id] ??
                            (override ? String(override.price) : "")
                          }
                          disabled={!canManageSettings}
                          onChange={(event) => {
                            const raw = event.target.value;
                            if (isDecimalInput(raw)) {
                              setServicePriceDrafts((current) => ({
                                ...current,
                                [service._id]: raw,
                              }));
                            }
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {canManageSettings ? (
              <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                {selectedSocietyId && configuration?.societyOverride ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={resetSettings}
                    disabled={resetConfigurationState.isLoading}
                  >
                    Reset to global defaults
                  </Button>
                ) : null}
                <Button
                  type="submit"
                  disabled={
                    saveConfigurationState.isLoading ||
                    resetConfigurationState.isLoading
                  }
                >
                  {saveConfigurationState.isLoading
                    ? "Saving..."
                    : "Save configuration"}
                </Button>
              </div>
            ) : null}
          </form>
        )}
      </CardContent>
    </Card>
  );

  if (accessQuery.isLoading) {
    return (
      <div className="space-y-6 px-4 py-4 text-sm text-slate-500 sm:px-6 lg:px-14">
        Loading permissions...
      </div>
    );
  }
  if (accessQuery.isError || !access) {
    return (
      <div className="space-y-6 px-4 py-4 text-sm text-red-600 sm:px-6 lg:px-14">
        Administrator permissions could not be loaded.
      </div>
    );
  }
  if (!isSuperAdmin && !canViewSettings) {
    return (
      <div className="space-y-6 px-4 py-4 text-sm text-red-600 sm:px-6 lg:px-14">
        Your administrator role does not grant application settings access.
      </div>
    );
  }

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
     

      <Tabs defaultValue={isSuperAdmin ? "roles" : "configuration"}>
        <TabsList className=" h-auto flex-wrap">
          {isSuperAdmin ? (
            <>
              <TabsTrigger value="roles">Roles & permissions</TabsTrigger>
              <TabsTrigger value="admins">Admin access</TabsTrigger>
            </>
          ) : null}
          {!isSuperAdmin ? (
            <TabsTrigger value="configuration">Application settings</TabsTrigger>
          ) : null}
        </TabsList>
        {isSuperAdmin ? (
          <>
            <TabsContent value="roles">
              <Card>
                <CardContent className="space-y-4">
                  <CollapsibleFilterPanel
                    className="max-w-none"
                    title={
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <CardTitle>Administrator roles</CardTitle>
                          <CardDescription className="mt-1">
                            Custom roles control access across the administrator's company.
                          </CardDescription>
                        </div>
                        <Button onClick={openNewRole}>
                          <Plus className="mr-2 h-4 w-4" />
                          Create role
                        </Button>
                      </div>
                    }
                    hasActiveFilters={Boolean(roleSearch.trim())}
                  >
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={roleSearch}
                        onChange={(event) => setRoleSearch(event.target.value)}
                        placeholder="Search roles"
                        className="pl-9"
                      />
                    </div>
                  </CollapsibleFilterPanel>
                  {rolesQuery.isLoading ? (
                    <p className="text-sm text-slate-500">Loading roles...</p>
                  ) : rolesQuery.isError ? (
                    <p className="text-sm text-red-600">Could not load roles.</p>
                  ) : filteredRoles.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      {roleSearch ? "No roles match your search." : "No custom roles yet."}
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Role</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredRoles.map((role) => (
                            <TableRow key={role._id}>
                              <TableCell className="font-medium">{role.name}</TableCell>
                              <TableCell className="max-w-[360px] truncate">
                                {role.description || "—"}
                              </TableCell>
                              <TableCell>
                                <Badge variant={role.isActive ? "default" : "outline"}>
                                  {role.isActive ? "Active" : "Inactive"}
                                </Badge>
                              </TableCell>
                              <TableCell>
                                <div className="flex justify-end gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => openRole(role)}
                                  >
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Edit
                                  </Button>
                                  <Button
                                    variant="destructive"
                                    size="icon"
                                    aria-label={`Delete ${role.name}`}
                                    onClick={() => setPendingDeleteRole(role)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="admins">
              <Card>
                <CardHeader>
                  <CardTitle>Admin account access</CardTitle>
                  <CardDescription>
                    Assign each administrator a company and role. Their
                    permissions apply across that company.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {usersQuery.isLoading ? (
                    <p className="text-sm text-slate-500">
                      Loading administrator accounts...
                    </p>
                  ) : usersQuery.isError ? (
                    <p className="text-sm text-red-600">
                      Could not load administrator accounts.
                    </p>
                  ) : adminUsers.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      No administrator accounts found.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Administrator</TableHead>
                            <TableHead>Company</TableHead>
                            <TableHead>Permission role</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {adminUsers.map((user) => (
                            <TableRow key={user._id}>
                              <TableCell>
                                <p className="font-medium text-slate-900">
                                  {user.name || user.email}
                                </p>
                                <p className="text-xs text-slate-500">{user.email}</p>
                              </TableCell>
                              <TableCell>
                                <Select
                                  value={
                                    adminCompanySelections[user._id] ??
                                    (typeof user.companyId === "string"
                                      ? user.companyId
                                      : user.companyId?._id ?? "")
                                  }
                                  onValueChange={(companyId) => {
                                    setAdminCompanySelections((current) => ({
                                      ...current,
                                      [user._id]: companyId,
                                    }));
                                  }}
                                >
                                  <SelectTrigger
                                    className="min-w-48"
                                    aria-label={`Company for ${user.email}`}
                                  >
                                    <SelectValue placeholder="Select company" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {companies
                                      .filter((company) => company.status === "ACTIVE")
                                      .map((company) => (
                                        <SelectItem key={company._id} value={company._id}>
                                          {company.name}
                                        </SelectItem>
                                      ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell>
                                <Select
                                  value={adminRoleSelections[user._id] ?? roleIdOf(user)}
                                  onValueChange={(value) =>
                                    setAdminRoleSelections((current) => ({
                                      ...current,
                                      [user._id]: value,
                                    }))
                                  }
                                >
                                  <SelectTrigger
                                    className="min-w-48"
                                    aria-label={`Role for ${user.email}`}
                                  >
                                    <SelectValue placeholder="Select role" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {roles
                                      .filter((role) => role.isActive)
                                      .map((role) => (
                                        <SelectItem key={role._id} value={role._id}>
                                          {role.name}
                                        </SelectItem>
                                      ))}
                                  </SelectContent>
                                </Select>
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => saveAdminAccess(user)}
                                >
                                  Save access
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </>
        ) : null}
        {!isSuperAdmin ? (
          <TabsContent value="configuration">{settingsForm}</TabsContent>
        ) : null}
      </Tabs>

      {roleDraft ? (
        <Dialog
          open={roleDialogOpen}
          onOpenChange={(open) => {
            setRoleDialogOpen(open);
            if (!open) setRoleDraft(null);
          }}
        >
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
            <form onSubmit={saveRole} className="space-y-5">
              <DialogHeader>
                <DialogTitle>
                  {roleDraft.id ? "Edit administrator role" : "Create administrator role"}
                </DialogTitle>
                <DialogDescription>
                  Manage is write access; it also permits viewing the module.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="role-name">Role name</Label>
                  <Input
                    id="role-name"
                    value={roleDraft.name}
                    onChange={(event) =>
                      setRoleDraft({ ...roleDraft, name: event.target.value })
                    }
                    minLength={3}
                    maxLength={60}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role-description">Description</Label>
                  <Input
                    id="role-description"
                    value={roleDraft.description}
                    onChange={(event) =>
                      setRoleDraft({
                        ...roleDraft,
                        description: event.target.value,
                      })
                    }
                    maxLength={250}
                  />
                </div>
              </div>
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="bg-slate-50 text-left">
                    <tr>
                      <th className="p-3">Module</th>
                      <th className="p-3 text-center">View</th>
                      <th className="p-3 text-center">Manage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {permissionModules.map((module) => (
                      <tr key={module} className="border-t">
                        <td className="p-3 font-medium">
                          {moduleLabels[module]}
                        </td>
                        {(["view", "manage"] as const).map((key) => (
                          <td key={key} className="p-3 text-center">
                            <Checkbox
                              aria-label={`${key} ${moduleLabels[module]}`}
                              checked={roleDraft.permissions[module][key]}
                              onCheckedChange={(checked) =>
                                patchPermission(module, key, checked === true)
                              }
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center gap-3">
                <Checkbox
                  id="role-active"
                  checked={roleDraft.isActive}
                  onCheckedChange={(checked) =>
                    setRoleDraft({ ...roleDraft, isActive: checked === true })
                  }
                />
                <Label htmlFor="role-active">Role is active</Label>
              </div>
              <DialogFooter>
                <Button
                  type="submit"
                  disabled={createRoleState.isLoading || updateRoleState.isLoading}
                >
                  {createRoleState.isLoading || updateRoleState.isLoading
                    ? "Saving..."
                    : "Save role"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
      <Dialog
        open={Boolean(pendingDeleteRole)}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteRole(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete administrator role?</DialogTitle>
            <DialogDescription>
              The role "{pendingDeleteRole?.name}" will be removed. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingDeleteRole(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={() => void removeRole()}
              disabled={deleteRoleState.isLoading}>
              {deleteRoleState.isLoading ? "Deleting..." : "Delete role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default SettingsPermissions;
