import React, { useEffect, useState } from "react";
import type {
  TPlan,
  TPlanPayload,
  TPlanStatus,
  TBillingCycle,
} from "@/redux/features/plan/planApi";
import { useGetSocietiesQuery } from "@/redux/features/society/societyApi";

import { Button } from "@/components/ui/button";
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
import { useGetWashServicesQuery } from "@/redux/features/washService/washServiceApi";
import { isDecimalInput, parsePriceInput } from "@/utils/decimalInput";

type TSocietyOption = { _id: string; name: string; city?: string };
type Props = {
  initialData?: TPlan | null;
  mode: "add" | "edit" | "view";
  loading?: boolean;
  onSubmit: (data: TPlanPayload) => Promise<void> | void;
  onClose: () => void;
};

const defaultForm: TPlanPayload = {
  societyId: "",
  name: "",
  description: "",
  billingCycle: "Monthly",
  price: 0,
  includedWashes: 30,
  validityDays: 30,
  dailyWashServiceId: "",
  services: ["Exterior Wash", "Interior Cleaning"],
  status: "Active",
};

const getSocieties = (response: unknown): TSocietyOption[] => {
  const value = (response as { data?: unknown } | null)?.data;
  if (Array.isArray(value)) return value;
  if (
    value &&
    typeof value === "object" &&
    "result" in value &&
    Array.isArray(value.result)
  ) {
    return value.result as TSocietyOption[];
  }
  return [];
};

const getSocietyId = (plan?: TPlan | null) => {
  if (!plan) return "";
  return typeof plan.societyId === "string"
    ? plan.societyId
    : plan.societyId?._id || "";
};

const getDailyWashServiceId = (plan?: TPlan | null) => {
  const service = plan?.dailyWashServiceId;
  return typeof service === "string" ? service : service?._id || "";
};

const PlanForm: React.FC<Props> = ({
  initialData,
  mode,
  loading = false,
  onSubmit,
  onClose,
}) => {
  const [form, setForm] = useState<TPlanPayload>(defaultForm);
  const [servicesText, setServicesText] = useState(defaultForm.services.join(", "));
  const [priceText, setPriceText] = useState(String(defaultForm.price));
  const [error, setError] = useState("");
  const { data: societyResponse, isLoading: societiesLoading } =
    useGetSocietiesQuery();
  const { data: washServiceResponse, isLoading: washServicesLoading } =
    useGetWashServicesQuery({ status: "Active", page: 1, limit: 100 });
  const societies = getSocieties(societyResponse);
  const washServices = washServiceResponse?.data ?? [];
  const isView = mode === "view";

  useEffect(() => {
    if (initialData) {
      const services = initialData.services || [];
      setForm({
        societyId: getSocietyId(initialData),
        name: initialData.name || "",
        description: initialData.description || "",
        billingCycle: initialData.billingCycle || "Monthly",
        price: initialData.price ?? 0,
        includedWashes: initialData.includedWashes ?? 0,
        validityDays: initialData.validityDays ?? 30,
        dailyWashServiceId: getDailyWashServiceId(initialData),
        services,
        status: initialData.status || "Active",
      });
      setPriceText(String(initialData.price ?? 0));
      setServicesText(services.join(", "));
    } else {
      setForm(defaultForm);
      setPriceText(String(defaultForm.price));
      setServicesText(defaultForm.services.join(", "));
    }
    setError("");
  }, [initialData, mode]);

  const updateField = <K extends keyof TPlanPayload>(
    key: K,
    value: TPlanPayload[K]
  ) => setForm((previous) => ({ ...previous, [key]: value }));

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const services = servicesText
      .split(/[,;\n]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .filter((item, index, all) => all.findIndex(
        (candidate) => candidate.toLowerCase() === item.toLowerCase()
      ) === index);

    if (!form.societyId) return setError("Please select a Society.");
    if (!form.name.trim()) return setError("Plan name is required.");
    const price = parsePriceInput(priceText);
    if (price === null)
      return setError("Price must be zero or greater.");
    if (!Number.isInteger(Number(form.includedWashes)) || Number(form.includedWashes) < 0)
      return setError("Included washes must be a whole number of zero or greater.");
    if (!Number.isInteger(Number(form.validityDays)) || Number(form.validityDays) < 1)
      return setError("Validity must be at least 1 day.");
    if (
      form.billingCycle === "Monthly" &&
      Number(form.includedWashes) < Number(form.validityDays)
    )
      return setError("A monthly plan must include at least one wash for every validity day.");
    if (!form.dailyWashServiceId)
      return setError("Select the membership WashService for this plan.");
    if (services.length === 0) return setError("Enter at least one cleaning service.");

    const selectedWashService = washServices.find(
      (service) => service._id === form.dailyWashServiceId,
    );
    if (
      selectedWashService &&
      !services.some(
        (service) =>
          service.toLowerCase() === selectedWashService.name.toLowerCase(),
      )
    ) {
      services.push(selectedWashService.name);
    }

    try {
      await onSubmit({
        ...form,
        name: form.name.trim(),
        description: form.description?.trim() || "",
        price,
        includedWashes: Number(form.includedWashes),
        validityDays: Number(form.validityDays),
        dailyWashServiceId: form.dailyWashServiceId || undefined,
        services,
      });
    } catch (err: unknown) {
      const error = err as { data?: { message?: string }; message?: string };
      setError(
        error.data?.message ||
          error.message ||
          "Unable to save Plan. Please try again."
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="form-fields-grid grid grid-cols-1 gap-4 md:grid-cols-2">
        <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
          Membership plan details
        </h3>
        <div className="space-y-2 md:col-span-2 xl:col-span-3">
          <Label htmlFor="societyId">Society *</Label>
          <Select
            value={form.societyId}
            onValueChange={(value) => updateField("societyId", value)}
            disabled={isView || societiesLoading}
          >
            <SelectTrigger id="societyId">
              <SelectValue placeholder={societiesLoading ? "Loading Societies..." : "Select Society"} />
            </SelectTrigger>
            <SelectContent>
              {societies.map((society) => (
                <SelectItem key={society._id} value={society._id}>
                  {society.name}{society.city ? ` — ${society.city}` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="name">Membership Plan Name *</Label>
          <Input id="name" value={form.name}
            onChange={(e) => updateField("name", e.target.value)}
            placeholder="e.g. Premium Plan" maxLength={80} required disabled={isView} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="billingCycle">Billing Cycle *</Label>
          <Select value={form.billingCycle}
            onValueChange={(value) => updateField("billingCycle", value as TBillingCycle)}
            disabled={isView}>
            <SelectTrigger id="billingCycle"><SelectValue placeholder="Select billing cycle" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Monthly">Monthly</SelectItem>
              <SelectItem value="Quarterly">Quarterly</SelectItem>
              <SelectItem value="Half-Yearly">Half-Yearly</SelectItem>
              <SelectItem value="Yearly">Yearly</SelectItem>
              <SelectItem value="Custom">Custom</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
          Pricing and services
        </h3>
        <div className="space-y-2">
          <Label htmlFor="price">Price (₹) *</Label>
          <Input id="price" type="text" inputMode="decimal" pattern="[0-9]*([.][0-9]{0,2})?" value={priceText}
            onChange={(e) => {
              if (isDecimalInput(e.target.value)) setPriceText(e.target.value);
            }}
            required disabled={isView} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="includedWashes">Included Washes *</Label>
          <Input id="includedWashes" type="number" min={0} step={1}
            value={form.includedWashes}
            onChange={(e) => updateField("includedWashes", e.target.value === "" ? 0 : Number(e.target.value))}
            required disabled={isView} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="validityDays">Validity (Days) *</Label>
          <Input id="validityDays" type="number" min={1} step={1}
            value={form.validityDays}
            onChange={(e) => updateField("validityDays", e.target.value === "" ? 0 : Number(e.target.value))}
            required disabled={isView} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="dailyWashServiceId">Membership wash service *</Label>
          <Select
            value={form.dailyWashServiceId || ""}
            onValueChange={(value) => updateField("dailyWashServiceId", value)}
            disabled={isView || washServicesLoading}
          >
            <SelectTrigger id="dailyWashServiceId">
              <SelectValue placeholder={washServicesLoading ? "Loading services..." : "Select membership wash service"} />
            </SelectTrigger>
            <SelectContent>
              {washServices.map((service) => (
                <SelectItem key={service._id} value={service._id}>
                  {service.name} ({service.durationMinutes} min)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Select the catalog wash this membership can use. Monthly plans
            schedule this wash automatically for each validity day.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="status">Status *</Label>
          <Select value={form.status}
            onValueChange={(value) => updateField("status", value as TPlanStatus)}
            disabled={isView}>
            <SelectTrigger id="status"><SelectValue placeholder="Select status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Active">Active</SelectItem>
              <SelectItem value="Inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2 md:col-span-2 xl:col-span-3">
          <Label htmlFor="services">Plan service description *</Label>
          <Textarea id="services" value={servicesText}
            onChange={(e) => setServicesText(e.target.value)}
            placeholder="Exterior Wash, Interior Cleaning, Dashboard, Tyre Dressing"
            rows={3} disabled={isView} />
          <p className="text-xs text-muted-foreground">
            Informational plan description. Separate items with commas or new
            lines. The selected membership wash service above is the
            enforceable catalog service for bookings.
          </p>
        </div>

        <div className="space-y-2 md:col-span-2 xl:col-span-3">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" value={form.description || ""}
            onChange={(e) => updateField("description", e.target.value)}
            placeholder="Optional plan details..." rows={3} disabled={isView} />
        </div>
      </div>

      {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}

      <div className="flex justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onClose}>{isView ? "Close" : "Cancel"}</Button>
        {!isView && <Button type="submit" disabled={loading}>
          {loading ? "Saving..." : mode === "edit" ? "Update Membership Plan" : "Create Membership Plan"}
        </Button>}
      </div>
    </form>
  );
};

export default PlanForm;
