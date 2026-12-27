
import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  type TWorker,
  type TWorkerPayload,
  type TWorkerStatus,
} from "@/redux/features/worker/workerApi";

import { Button } from "@/components/ui/button";
import ImagePreview from "@/components/ImagePreview";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import imageUpload from "@/utils/ImageUp";
import {
  getSupportedImageMimeType,
  MAX_IMAGE_UPLOAD_SIZE_BYTES,
} from "@/utils/imageLimits";
import { isDecimalInput, parsePriceInput } from "@/utils/decimalInput";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type TWorkerFormProps = {
  initialData?: TWorker | null;
  societies: Array<{ _id: string; name: string; status: string }>;
  societiesError?: boolean;
  mode: "add" | "edit" | "view";
  loading?: boolean;
  onSubmit: (data: TWorkerPayload) => Promise<void> | void;
  onClose: () => void;
};

const defaultForm: TWorkerPayload = {
  name: "",
  email: "",
  phone: "",
  societyIds: [],
  password: "",
  status: "ACTIVE",
  address: "",
  imageUrl: "",
  monthlySalary: 0,
  isExperienced: false,
  isTrialWorker: false,
};

const getErrorMessage = (error: unknown) => {
  const value = error as {
    data?: { message?: string };
    message?: string;
  };

  return value.data?.message ||
  value.message ||
  "Unable to save worker. Please try again.";
};

const normalizeIds = (ids: unknown[] | undefined) =>
  (ids ?? [])
    .map((id) =>
      typeof id === "string"
        ? id
        : id && typeof id === "object"
          ? String(
              ("_id" in id && (id as {_id?: unknown})._id) ||
                ("id" in id && (id as {id?: unknown}).id) ||
                ("$oid" in id && (id as {$oid?: unknown}).$oid) ||
                "",
            )
          : "",
    )
    .filter(Boolean);

const WorkerForm: React.FC<TWorkerFormProps> = ({
  initialData,
  societies,
  societiesError = false,
  mode,
  loading = false,
  onSubmit,
  onClose,
}) => {
  const [form, setForm] = useState<TWorkerPayload>({
    ...defaultForm,
  });
  const [error, setError] = useState("");
  const [alertOpen, setAlertOpen] = useState(false);
  const [salaryText, setSalaryText] = useState(
    String(defaultForm.monthlySalary ?? ""),
  );
  const [profileImage, setProfileImage] = useState<File | null>(null);
  const workerCodePrefix =
    form.name.trim().replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase().padEnd(3, "X");
  const workerCodePreview =
    workerCodePrefix.length === 3
      ? `${workerCodePrefix}${new Date().getFullYear()}****`
      : "";
  const [profilePreview, setProfilePreview] = useState("");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const profileImageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profileImage) {
      setProfilePreview(form.imageUrl || "");
      return;
    }
    const previewUrl = URL.createObjectURL(profileImage);
    setProfilePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [profileImage, form.imageUrl]);

  const isView = mode === "view";

  useEffect(() => {
    if (!initialData) {
      setForm({ ...defaultForm });
      setSalaryText(String(defaultForm.monthlySalary ?? ""));
      setError("");
      setProfileImage(null);
      return;
    }

    const societyIds = normalizeIds(initialData.societyIds as unknown[] | undefined);
    setForm({
      name: initialData.name || "",
      // workerCode is generated and maintained by the backend.
      email: initialData.email || "",
      phone: initialData.phone || "",
      societyIds,
      password: "",
      status: initialData.status || "ACTIVE",
      address: initialData.address || "",
      imageUrl: initialData.imageUrl || "",
      monthlySalary: initialData.monthlySalary || 0,
      isExperienced: initialData.isExperienced || false,
      isTrialWorker: initialData.isTrialWorker || false,
    });

    setError("");
    setSalaryText(String(initialData.monthlySalary ?? ""));
    setProfileImage(null);
  }, [initialData, mode]);

  const updateField = <K extends keyof TWorkerPayload>(
    key: K,
    value: TWorkerPayload[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const showError = (message: string) => {
    setError(message);
    setAlertOpen(true);
  };

  const removeSociety = (societyId: string) => {
    setForm((previous) => ({
      ...previous,
      societyIds: (previous.societyIds ?? []).filter((id) => id !== societyId),
    }));
  };

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setError("");

    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim();
    const selectedSocietyIds = normalizeIds(
      form.societyIds as unknown[] | undefined,
    );
    if (selectedSocietyIds.length === 0) {
      showError("Assigned societies is required.");
      return;
    }
    const monthlySalary = parsePriceInput(salaryText);

    if (!name || !email || !phone || selectedSocietyIds.length === 0) {
      showError("Name, email, phone and at least one society are required.");
      return;
    }
    if (monthlySalary === null || monthlySalary <= 0) {
      showError("Enter a valid monthly salary greater than zero.");
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError("Please enter a valid email address.");
      return;
    }

    if (mode === "add" && (form.password || "").length < 8) {
      showError("Password must be at least 8 characters.");
      return;
    }

    if (mode === "edit" && form.password && form.password.length < 8) {
      showError("Password must be at least 8 characters.");
      return;
    }

    const payload: TWorkerPayload = {
      name,
      email,
      phone,
      societyIds: selectedSocietyIds,
      status: form.status,
      address: form.address?.trim() || "",
      imageUrl: form.imageUrl || "",
      monthlySalary,
      isExperienced: Boolean(form.isExperienced),
      isTrialWorker: Boolean(form.isTrialWorker),
    };

    if (mode === "add" || form.password) {
      payload.password = form.password;
    }

    try {
      if (profileImage) {
        if (
          !getSupportedImageMimeType(profileImage) ||
          profileImage.size > MAX_IMAGE_UPLOAD_SIZE_BYTES
        ) {
          showError("Choose a JPEG, PNG, or WebP profile photo up to 5 MB.");
          return;
        }
        setIsUploadingImage(true);
        const uploaded = await imageUpload(profileImage);
        payload.imageUrl = uploaded.data.url;
        setForm((previous) => ({
          ...previous,
          imageUrl: uploaded.data.url,
        }));
        setProfileImage(null);
        if (profileImageInputRef.current) {
          profileImageInputRef.current.value = "";
        }
      }
      await onSubmit(payload);
    } catch (err: unknown) {
      showError(getErrorMessage(err));
    } finally {
      setIsUploadingImage(false);
    }
  };

  return (
    <>
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="form-fields-grid grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="worker-code">Worker code</Label>
          <Input
            id="worker-code"
            value={
              mode === "edit" || mode === "view"
                ? initialData?.workerCode || ""
                : workerCodePreview
            }
            readOnly
            placeholder="Enter worker name to generate code preview"
            className="bg-muted font-semibold"
          />
          <p className="text-xs text-muted-foreground">
            Generated automatically as first 3 name characters + current year + sequence.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="worker-name">Full Name *</Label>
          <Input
            id="worker-name"
            value={form.name}
            onChange={(event) =>
              updateField("name", event.target.value)
            }
            placeholder="Enter full name"
            disabled={isView}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="worker-email">Email *</Label>
          <Input
            id="worker-email"
            type="email"
            value={form.email}
            onChange={(event) =>
              updateField("email", event.target.value)
            }
            placeholder="worker@example.com"
            disabled={isView}
            autoCapitalize="none"
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="worker-phone">Phone *</Label>
          <Input
            id="worker-phone"
            type="tel"
            value={form.phone}
            onChange={(event) =>
              updateField("phone", event.target.value)
            }
            placeholder="Enter phone number"
            disabled={isView}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="worker-password">
            Password {mode === "add" ? "*" : ""}
          </Label>
          <Input
            id="worker-password"
            type="password"
            value={form.password || ""}
            onChange={(event) =>
              updateField("password", event.target.value)
            }
            placeholder={
              mode === "edit"
                ? "Leave blank to keep current password"
                : "Minimum 8 characters"
            }
            minLength={8}
            disabled={isView}
            autoComplete="new-password"
            required={mode === "add"}
          />
        </div>

        <div className="space-y-2 md:col-span-2">
          <Label htmlFor="worker-societies">Assigned societies *</Label>
          <div
            id="worker-societies"
            className="flex min-h-10 flex-wrap gap-2 rounded-md border border-input bg-background p-2"
          >
            {(form.societyIds ?? []).map((societyId) => {
              const society = societies.find(
                (option) => option._id === societyId,
              );
              return (
                <span
                  key={societyId}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-sm text-primary"
                >
                  <span className="truncate">
                    {society?.name || `Assigned society (${societyId})`}
                  </span>
                  {!isView ? (
                    <button
                      type="button"
                      aria-label={`Remove ${society?.name || societyId}`}
                      className="rounded-full p-0.5 text-primary hover:bg-primary/15"
                      onClick={() => removeSociety(societyId)}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </span>
              );
            })}
            {(form.societyIds ?? []).length === 0 ? (
              <span className="py-0.5 text-sm text-muted-foreground">
                No societies assigned
              </span>
            ) : null}
          </div>
          <select
            id="worker-societies-select"
            multiple
            size={Math.min(Math.max(societies.length, 2), 5)}
            value={form.societyIds || []}
            onChange={(event) =>
              updateField(
                "societyIds",
                Array.from(
                  event.currentTarget.selectedOptions,
                  (option) => option.value,
                ),
              )
            }
            disabled={isView || societies.length === 0}
            required
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {(form.societyIds ?? [])
              .filter(
                (id) => !societies.some((society) => society._id === id),
              )
              .map((id) => (
                <option key={id} value={id}>
                  Assigned society ({id})
                </option>
              ))}
            {societies.map((society) => (
              <option key={society._id} value={society._id}>
                {society.name}
              </option>
            ))}
          </select>
          {societiesError ? (
            <p role="alert" className="text-sm text-red-600">
              Society assignments could not be loaded.
            </p>
          ) : societies.length === 0 ? (
            <p className="text-sm text-amber-700">
              No assigned societies are available to assign.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Use Ctrl or Command to select more than one society.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="worker-salary">Monthly salary (₹) *</Label>
          <Input
            id="worker-salary"
            type="text"
            inputMode="decimal"
            pattern="[0-9]*([.][0-9]{0,2})?"
            value={salaryText}
            onChange={(event) => {
              if (isDecimalInput(event.target.value)) {
                setSalaryText(event.target.value);
              }
            }}
            disabled={isView}
            required
          />
        </div>

        <label className="flex items-center gap-2 text-sm md:col-span-2">
          <input
            type="checkbox"
            checked={Boolean(form.isExperienced)}
            onChange={(event) =>
              updateField("isExperienced", event.target.checked)
            }
            disabled={isView}
            className="h-4 w-4 rounded border"
          />
          <span>
            Experienced worker{" "}
            <span className="text-muted-foreground">
              (eligible for complimentary premium services)
            </span>
          </span>
        </label>

        <label className="flex items-center gap-2 text-sm md:col-span-2">
          <input
            type="checkbox"
            checked={Boolean(form.isTrialWorker)}
            onChange={(event) =>
              updateField("isTrialWorker", event.target.checked)
            }
            disabled={isView}
            className="h-4 w-4 rounded border"
          />
          <span>
            Trial worker{" "}
            <span className="text-muted-foreground">
              (prioritized for free-trial bookings)
            </span>
          </span>
        </label>

        <div className="space-y-2">
          <Label htmlFor="worker-profile-image">Profile photo</Label>
          <Input
            id="worker-profile-image"
            ref={profileImageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isView}
            onChange={(event) => {
              const file = event.target.files?.[0] ?? null;
              if (
                file &&
                (!getSupportedImageMimeType(file) ||
                  file.size > MAX_IMAGE_UPLOAD_SIZE_BYTES)
              ) {
                showError(
                  "Choose a JPEG, PNG, or WebP profile photo up to 5 MB.",
                );
                event.target.value = "";
                return;
              }
              setError("");
              setProfileImage(file);
            }}
          />
          {profilePreview ? (
            <div className="flex items-center gap-3">
              <ImagePreview
                src={profilePreview}
                alt={`${form.name || "Worker"} profile`}
                className="h-16 w-16 rounded-full object-cover"
              />
              {profilePreview ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setProfileImage(null);
                    setForm((previous) => ({
                      ...previous,
                      imageUrl: "",
                    }));
                    if (profileImageInputRef.current) {
                      profileImageInputRef.current.value = "";
                    }
                  }}
                >
                  Remove photo
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label>Account Status *</Label>
          <Select
            value={form.status}
            onValueChange={(value) =>
              updateField("status", value as TWorkerStatus)
            }
            disabled={isView}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ACTIVE">Active</SelectItem>
              <SelectItem value="INACTIVE">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2 md:col-span-2 xl:col-span-3">
          <Label htmlFor="worker-address">Address</Label>
          <Textarea
            id="worker-address"
            value={form.address || ""}
            onChange={(event) =>
              updateField("address", event.target.value)
            }
            placeholder="Enter worker address"
            rows={3}
            disabled={isView}
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          {isView ? "Close" : "Cancel"}
        </Button>

        {!isView && (
          <Button type="submit" disabled={loading || isUploadingImage}>
            {isUploadingImage
              ? "Uploading photo..."
              : loading
              ? "Saving..."
              : mode === "edit"
                ? "Update Worker"
                : "Register Worker"}
          </Button>
        )}
      </div>
    </form>
    <Dialog open={alertOpen} onOpenChange={setAlertOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Unable to save worker</DialogTitle>
          <DialogDescription>{error}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" onClick={() => setAlertOpen(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
};

export default WorkerForm;
