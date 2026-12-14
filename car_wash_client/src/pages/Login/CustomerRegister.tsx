import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Loader2, UserRound, Mail, Phone, MapPin, Lock, Building2, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import ImagePreview from "@/components/ImagePreview";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useGetPublicCompaniesQuery,
  useGetPublicCompanyBrandingQuery,
  useRegisterCustomerMutation,
} from "@/redux/features/customer/customerApi";
import { MAX_IMAGE_UPLOAD_SIZE_BYTES } from "@/utils/imageLimits";

const CustomerRegister: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [registerCustomer, { isLoading }] = useRegisterCustomerMutation();
  const companiesQuery = useGetPublicCompaniesQuery();
  const profileImageInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState({
    name: "",
    companyId: new URLSearchParams(location.search).get("companyId") || "",
    email: "",
    phone: "",
    address: "",
    password: "",
    confirmPassword: "",
  });
  const [profileImage, setProfileImage] = useState<File | null>(null);
  const [profilePreview, setProfilePreview] = useState("");
  const brandingQuery = useGetPublicCompanyBrandingQuery(formData.companyId, {
    skip: !formData.companyId,
  });
  const companyBranding = brandingQuery.data?.data;

  useEffect(() => {
    if (!profileImage) {
      setProfilePreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(profileImage);
    setProfilePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [profileImage]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleProfileImageChange = (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0] ?? null;
    if (
      file &&
      (!["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        file.size === 0 ||
        file.size > MAX_IMAGE_UPLOAD_SIZE_BYTES)
    ) {
      toast.error("Choose a JPEG, PNG, or WebP profile photo up to 15 MB.");
      event.currentTarget.value = "";
      setProfileImage(null);
      return;
    }

    setProfileImage(file);
  };

  const removeProfileImage = () => {
    setProfileImage(null);
    if (profileImageInputRef.current) {
      profileImageInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (formData.password !== formData.confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (formData.password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (
      profileImage &&
      (!["image/jpeg", "image/png", "image/webp"].includes(profileImage.type) ||
        profileImage.size === 0 ||
        profileImage.size > MAX_IMAGE_UPLOAD_SIZE_BYTES)
    ) {
      toast.error("Choose a JPEG, PNG, or WebP profile photo up to 15 MB.");
      return;
    }

    try {
      let encodedProfileImage:
        | {image: string; mimeType: "image/jpeg" | "image/png" | "image/webp"}
        | undefined;
      if (profileImage) {
        const bytes = new Uint8Array(await profileImage.arrayBuffer());
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 0x8000) {
          binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        }
        encodedProfileImage = {
          image: btoa(binary),
          mimeType: profileImage.type as
            | "image/jpeg"
            | "image/png"
            | "image/webp",
        };
      }
      const response = await registerCustomer({
        name: formData.name.trim(),
        companyId: formData.companyId,
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        address: formData.address.trim(),
        password: formData.password,
        ...(encodedProfileImage ? {profileImage: encodedProfileImage} : {}),
      }).unwrap();

      toast.success(response?.message || "Registration successful");
      navigate("/customer/login", { replace: true });
    } catch (error: unknown) {
      const message =
        typeof error === "object" &&
        error !== null &&
        "data" in error &&
        typeof error.data === "object" &&
        error.data !== null &&
        "message" in error.data &&
        typeof error.data.message === "string"
          ? error.data.message
          : "Customer registration failed";
      toast.error(message);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <Card className="w-full max-w-lg border-slate-200 shadow-lg">
        <CardHeader className="space-y-2 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
            <UserRound className="h-7 w-7 text-primary" />
          </div>

          <CardTitle className="text-2xl font-bold text-slate-900">
            Create Customer Account
          </CardTitle>

          <CardDescription>
            Register to book and manage your car wash services.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Full Name</Label>
              <div className="relative">
                <UserRound className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="name"
                  name="name"
                  placeholder="Enter your full name"
                  value={formData.name}
                  onChange={handleChange}
                  className="pl-9"
                  required
                  autoComplete="name"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="companyId">Car wash company</Label>
              <div className="relative">
                <Building2 className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <select
                  id="companyId"
                  name="companyId"
                  value={formData.companyId}
                  onChange={handleChange}
                  className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm"
                  required
                  disabled={companiesQuery.isLoading}
                >
                  <option value="">
                    {companiesQuery.isLoading
                      ? "Loading companies..."
                      : "Select your car wash company"}
                  </option>
                  {(companiesQuery.data?.data ?? []).map((company) => (
                    <option key={company._id} value={company._id}>
                      {company.name}{company.city ? ` - ${company.city}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              {companiesQuery.isError ? (
                <p className="text-sm text-red-600">
                  Companies could not be loaded. Please refresh and try again.
                </p>
              ) : null}
              {companyBranding ? (
                <div className="flex items-center gap-3 rounded-md border border-slate-200 bg-white p-3">
                  {companyBranding.branding.logoUrl ? (
                    <ImagePreview
                      src={companyBranding.branding.logoUrl}
                      alt={`${companyBranding.companyName} logo`}
                      className="h-10 w-10 rounded object-contain"
                    />
                  ) : null}
                  <div>
                    <p className="font-medium text-slate-800">
                      {companyBranding.branding.appName || companyBranding.companyName}
                    </p>
                    {companyBranding.branding.supportEmail ||
                    companyBranding.branding.supportPhone ? (
                      <p className="text-xs text-slate-500">
                        Support:{" "}
                        {[
                          companyBranding.branding.supportEmail,
                          companyBranding.branding.supportPhone,
                        ]
                          .filter(Boolean)
                          .join(" / ")}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="you@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  className="pl-9"
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Mobile Number</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  placeholder="Enter mobile number"
                  value={formData.phone}
                  onChange={handleChange}
                  className="pl-9"
                  required
                  autoComplete="tel"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <div className="relative">
                <MapPin className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="address"
                  name="address"
                  placeholder="Enter your address"
                  value={formData.address}
                  onChange={handleChange}
                  className="pl-9"
                  required
                  autoComplete="street-address"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="profileImage">Profile photo (optional)</Label>
              <Input
                id="profileImage"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                ref={profileImageInputRef}
                onChange={handleProfileImageChange}
              />
              {profilePreview ? (
                <div className="flex items-center gap-3">
                  <ImagePreview
                    src={profilePreview}
                    alt="Selected profile preview"
                    className="h-20 w-20 rounded-full object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm text-slate-600">
                      {profileImage?.name}
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={removeProfileImage}
                      aria-label="Remove selected profile photo"
                      className="mt-1"
                    >
                      <X className="mr-1 h-4 w-4" />
                      Remove photo
                    </Button>
                  </div>
                </div>
              ) : null}
              <p className="text-xs text-slate-500">
                JPEG, PNG, or WebP. Maximum file size: 15 MB.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  placeholder="Minimum 6 characters"
                  value={formData.password}
                  onChange={handleChange}
                  className="pl-9"
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  placeholder="Re-enter your password"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  className="pl-9"
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full bg-primary hover:bg-primary/90"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating Account...
                </>
              ) : (
                "Create Account"
              )}
            </Button>
          </form>

          <div className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{" "}
            <Link
              to="/customer/login"
              className="font-semibold text-primary hover:underline"
            >
              Customer Login
            </Link>
          </div>

          <div className="mt-3 text-center text-sm">
            <Link to="/" className="text-slate-500 hover:text-slate-800">
              Back to Home
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default CustomerRegister;
