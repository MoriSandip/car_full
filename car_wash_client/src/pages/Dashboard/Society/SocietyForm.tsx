
import React, { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

import type {
  TSociety,
  TSocietyPayload,
} from "@/redux/features/society/societyApi";
import {
  useGetWashServicesQuery,
  type WashService,
} from "@/redux/features/washService/washServiceApi";

type SocietyFormProps = {
  initialData?: TSociety | null;
  mode: "add" | "edit" | "view";
  loading?: boolean;
  onSubmit: (data: TSocietyPayload) => void | Promise<void>;
  onClose: () => void;
};

const emptyForm: TSocietyPayload = {
  name: "",
  address: "",
  city: "",
  state: "",
  pincode: "",
  contactPerson: "",
  phone: "",
  email: "",
  description: "",
  latitude: null,
  longitude: null,
  trialTravelFee: null,
  trialWashServiceId: null,
};

const statusStyles: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  VERIFIED: "bg-green-100 text-green-800",
  REJECTED: "bg-red-100 text-red-800",
};

const SocietyForm: React.FC<SocietyFormProps> = ({
  initialData,
  mode,
  loading = false,
  onSubmit,
  onClose,
}) => {
  const [formData, setFormData] =
    useState<TSocietyPayload>({ ...emptyForm });
  const washServicesQuery = useGetWashServicesQuery({
    status: "Active",
    limit: 100,
  });
  const washServices = (washServicesQuery.data?.data ?? []).filter(
    (service: WashService) => service.status === "Active",
  );

  const [error, setError] = useState("");

  const isView = mode === "view";

  // Verification information comes from the API's TSociety type.
  const societyStatus = initialData?.status || (
    mode === "add" ? undefined : "PENDING"
  );

  const verificationNote = initialData?.verificationNote;

  useEffect(() => {
    if (initialData) {
      setFormData({
        name: initialData.name || "",
        address: initialData.address || "",
        city: initialData.city || "",
        state: initialData.state || "",
        pincode: initialData.pincode || "",
        contactPerson: initialData.contactPerson || "",
        phone: initialData.phone || "",
        email: initialData.email || "",
        description: initialData.description || "",
        latitude: initialData.latitude ?? null,
        longitude: initialData.longitude ?? null,
        trialTravelFee: initialData.trialTravelFee ?? null,
        trialWashServiceId: initialData.trialWashServiceId ?? null,
      });
    } else {
      setFormData({ ...emptyForm });
    }

    setError("");
  }, [initialData, mode]);

  const handleChange = (
    event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = event.target;
    const nextValue =
      name === "latitude" || name === "longitude"
        ? value === ""
          ? null
          : Number(value)
        : value;

    setFormData((previous) => ({
      ...previous,
      [name]: nextValue,
    }));

    if (error) {
      setError("");
    }
  };

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    if (isView || loading) {
      return;
    }

    setError("");

    const name = formData.name.trim();
    const address = formData.address.trim();
    const city = formData.city.trim();
    const pincode = formData.pincode?.trim() || "";
    const phone = formData.phone?.trim() || "";
    const email = formData.email?.trim() || "";

    if (!name) {
      setError("Society Name is required.");
      return;
    }

    if (!address) {
      setError("Address is required.");
      return;
    }

    if (!city) {
      setError("City is required.");
      return;
    }

    if (pincode && !/^\d{6}$/.test(pincode)) {
      setError("Please enter a valid 6-digit Pincode.");
      return;
    }

    if (phone && !/^[6-9]\d{9}$/.test(phone)) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    const latitude = formData.latitude ?? null;
    const longitude = formData.longitude ?? null;
    if (
      (latitude === null) !== (longitude === null) ||
      (latitude !== null &&
        (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) ||
      (longitude !== null &&
        (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))
    ) {
      setError("Enter both valid GPS coordinates, or leave both empty.");
      return;
    }

    // Correct email validation regex.
    if (
      email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      setError("Please enter a valid email address.");
      return;
    }

    const payload: TSocietyPayload = {
      name,
      address,
      city,
      state: formData.state?.trim() || "",
      pincode,
      contactPerson: formData.contactPerson?.trim() || "",
      phone,
      email,
      description: formData.description?.trim() || "",
      latitude: formData.latitude ?? null,
      longitude: formData.longitude ?? null,
      trialTravelFee: formData.trialTravelFee ?? null,
      trialWashServiceId: formData.trialWashServiceId || null,
    };

    try {
      await onSubmit(payload);
    } catch (err: unknown) {
      const apiError = err as {
        data?: {
          message?: string;
          errorSources?: Array<{ message?: string }>;
        };
        message?: string;
      };

      setError(
        apiError?.data?.message ||
          apiError?.data?.errorSources?.[0]?.message ||
          apiError?.message ||
          "Unable to save society. Please try again.",
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Society verification status */}
      {societyStatus && (
        <div className="rounded-lg border bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">
                Society Verification
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                {societyStatus === "PENDING" &&
                  "Your society registration is awaiting admin approval."}

                {societyStatus === "VERIFIED" &&
                  "Your society has been verified by the admin."}

                {societyStatus === "REJECTED" &&
                  "Your society registration has been rejected."}
              </p>
            </div>

            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                statusStyles[societyStatus] ||
                "bg-gray-100 text-gray-700"
              }`}
            >
              {societyStatus}
            </span>
          </div>

          {/* Rejection reason */}
          {societyStatus === "REJECTED" && verificationNote && (
            <div className="mt-3 rounded-md border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-semibold text-red-800">
                Rejection Reason
              </p>

              <p className="mt-1 whitespace-pre-wrap text-sm text-red-700">
                {verificationNote}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Society details */}
      <div className="form-fields-grid grid grid-cols-1 gap-4 md:grid-cols-2">
        <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
          Society and location
        </h3>
        {/* Society name */}
        <div className="space-y-2">
          <Label htmlFor="society-name">
            Society Name <span className="text-red-500">*</span>
          </Label>

          <Input
            id="society-name"
            name="name"
            value={formData.name}
            onChange={handleChange}
            placeholder="Enter Society Name"
            maxLength={150}
            required
            disabled={isView || loading}
          />
        </div>

        {/* City */}
        <div className="space-y-2">
          <Label htmlFor="society-city">
            City <span className="text-red-500">*</span>
          </Label>

          <Input
            id="society-city"
            name="city"
            value={formData.city}
            onChange={handleChange}
            placeholder="Enter City"
            required
            disabled={isView || loading}
          />
        </div>

        {/* State */}
        <div className="space-y-2">
          <Label htmlFor="society-state">State</Label>

          <Input
            id="society-state"
            name="state"
            value={formData.state || ""}
            onChange={handleChange}
            placeholder="Enter State"
            disabled={isView || loading}
          />
        </div>

        {/* Pincode */}
        <div className="space-y-2">
          <Label htmlFor="society-pincode">Pincode</Label>

          <Input
            id="society-pincode"
            name="pincode"
            type="text"
            inputMode="numeric"
            value={formData.pincode || ""}
            onChange={handleChange}
            placeholder="Enter 6-digit Pincode"
            pattern="[0-9]{6}"
            maxLength={6}
            disabled={isView || loading}
          />
        </div>

        {/* Contact person */}
        <div className="space-y-2">
          <Label htmlFor="society-contact-person">
            Contact Person
          </Label>

          <Input
            id="society-contact-person"
            name="contactPerson"
            value={formData.contactPerson || ""}
            onChange={handleChange}
            placeholder="Enter Contact Person"
            disabled={isView || loading}
          />
        </div>

        {/* Mobile */}
        <div className="space-y-2">
          <Label htmlFor="society-phone">Mobile Number</Label>

          <Input
            id="society-phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            pattern="[6-9][0-9]{9}"
            maxLength={10}
            value={formData.phone || ""}
            onChange={handleChange}
            placeholder="Enter 10-digit Mobile Number"
            disabled={isView || loading}
          />
        </div>

        <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
          Contact and address
        </h3>
        <div className="space-y-2 md:col-span-2 xl:col-span-3">
          <p className="text-sm font-medium">Attendance geofence</p>
          <p className="text-xs text-muted-foreground">
            Set the society worksite coordinates. Worker punch-in and punch-out
            must be within the configured 400 or 500 metre radius.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="society-latitude">Latitude</Label>
          <Input
            id="society-latitude"
            name="latitude"
            type="number"
            min="-90"
            max="90"
            step="any"
            value={formData.latitude ?? ""}
            onChange={handleChange}
            disabled={isView || loading}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="society-longitude">Longitude</Label>
          <Input
            id="society-longitude"
            name="longitude"
            type="number"
            min="-180"
            max="180"
            step="any"
            value={formData.longitude ?? ""}
            onChange={handleChange}
            disabled={isView || loading}
          />
        </div>
        {/* Email */}
        <div className="space-y-2 md:col-span-2 xl:col-span-3">
          <Label htmlFor="society-email">Email Address</Label>

          <Input
            id="society-email"
            name="email"
            type="email"
            value={formData.email || ""}
            onChange={handleChange}
            placeholder="Enter Email Address"
            disabled={isView || loading}
          />
        </div>

        {/* Address */}
        <div className="space-y-2 md:col-span-2 xl:col-span-3">
          <Label htmlFor="society-address">
            Complete Address <span className="text-red-500">*</span>
          </Label>

          <Textarea
            id="society-address"
            name="address"
            value={formData.address}
            onChange={handleChange}
            placeholder="Enter complete society address"
            rows={3}
            required
            disabled={isView || loading}
          />
        </div>

        {/* Description */}
        <div className="space-y-2 md:col-span-2 xl:col-span-3">
          <Label htmlFor="society-description">Description</Label>

          <Textarea
            id="society-description"
            name="description"
            value={formData.description || ""}
            onChange={handleChange}
            placeholder="Enter optional details..."
            rows={3}
            disabled={isView || loading}
          />
        </div>
        {mode !== "add" ? (
          <>
            <h3 className="col-span-full border-b pb-2 text-sm font-semibold">
              Free trial setup
            </h3>
            <div className="space-y-2">
              <Label htmlFor="society-trial-service">
                Basic trial wash service
              </Label>
              <select
                id="society-trial-service"
                value={formData.trialWashServiceId ?? ""}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    trialWashServiceId: event.target.value || null,
                  }))
                }
                disabled={isView || loading || washServicesQuery.isLoading}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Do not offer a free trial</option>
                {washServices.map((service) => (
                  <option key={service._id} value={service._id}>
                    {service.name} ({service.durationMinutes} min)
                  </option>
                ))}
              </select>
              {washServicesQuery.isError ? (
                <p role="alert" className="text-sm text-red-600">
                  Active wash services could not be loaded.
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="society-trial-travel-fee">
                Fixed travel fee (₹)
              </Label>
              <Input
                id="society-trial-travel-fee"
                type="number"
                min="0"
                step="0.01"
                value={formData.trialTravelFee ?? ""}
                onChange={(event) =>
                  setFormData((previous) => ({
                    ...previous,
                    trialTravelFee:
                      event.target.value === ""
                        ? null
                        : Number(event.target.value),
                  }))
                }
                disabled={isView || loading}
                placeholder="Set the society travel fee"
              />
              <p className="text-xs text-muted-foreground">
                The customer pays this amount in cash to the worker after the wash.
              </p>
            </div>
          </>
        ) : null}
      </div>

      {/* Error message */}
      {error && (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      )}

      {/* Form actions */}
      <div className="flex justify-end gap-2 border-t pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={onClose}
          disabled={loading}
        >
          {isView ? "Close" : "Cancel"}
        </Button>

        {!isView && (
          <Button type="submit" disabled={loading}>
            {loading
              ? "Saving..."
              : mode === "edit"
                ? "Update Society"
                : "Register Society"}
          </Button>
        )}
      </div>
    </form>
  );
};

export default SocietyForm;
