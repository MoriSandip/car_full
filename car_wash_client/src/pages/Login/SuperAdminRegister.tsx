import { FormEvent, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ImagePlus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import ImagePreview from "@/components/ImagePreview";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useRegisterSuperAdminMutation,
  useSuperAdminBootstrapStatusQuery,
} from "@/redux/features/auth/authApi";
import { setUser } from "@/redux/features/auth/authSlice";
import { useAppDispatch } from "@/redux/hooks";
import { verifyToken } from "@/utils/VeryfiedToken";
import { TUser } from "@/redux/features/auth/authSlice";
import { MAX_IMAGE_UPLOAD_SIZE_BYTES } from "@/utils/imageLimits";

type ProfileImageMimeType = "image/jpeg" | "image/png" | "image/webp";
type ValidProfileImage = File & { type: ProfileImageMimeType };

const isValidProfileImage = (file: File): file is ValidProfileImage =>
  ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
  file.size > 0 &&
  file.size <= MAX_IMAGE_UPLOAD_SIZE_BYTES;

const encodeProfileImage = async (file: ValidProfileImage) => {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return { image: btoa(binary), mimeType: file.type };
};

const SuperAdminRegister = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { data, isLoading, isError, error } = useSuperAdminBootstrapStatusQuery(
    undefined,
    { refetchOnMountOrArgChange: true },
  );
  const [register, { isLoading: isRegistering }] = useRegisterSuperAdminMutation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [setupSecret, setSetupSecret] = useState("");
  const [profileImage, setProfileImage] = useState<File | null>(null);
  const [profilePreview, setProfilePreview] = useState("");
  const profileImageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profileImage || !isValidProfileImage(profileImage)) {
      setProfilePreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(profileImage);
    setProfilePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [profileImage]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (profileImage && !isValidProfileImage(profileImage)) {
      toast.error("Choose a JPEG, PNG, or WebP profile photo up to 15 MB.");
      return;
    }
    try {
      const encodedProfileImage = profileImage
        ? await encodeProfileImage(profileImage)
        : undefined;
      const response = await register({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        setupSecret,
        ...(encodedProfileImage ? { profileImage: encodedProfileImage } : {}),
      }).unwrap();
      const user = verifyToken(response.data.accessToken) as TUser;
      if (user.role !== "superadmin") {
        throw new Error("Invalid Super Admin token.");
      }
      dispatch(setUser({ user, token: response.data.accessToken }));
      toast.success("Super Admin account created.");
      navigate("/dashboard/super-admin", { replace: true });
    } catch (error) {
      const response = error as { data?: { message?: string }; message?: string };
      toast.error(
        response.data?.message || response.message || "Super Admin registration failed.",
      );
    }
  };

  const registrationOpen = data?.data.registrationOpen === true;
  const registrationClosedReason = data?.data.reason;
  const apiErrorStatus =
    typeof error === "object" && error !== null && "status" in error
      ? error.status
      : undefined;

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white">
          <ShieldCheck size={25} />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          One-time platform setup
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Register Super Admin</h1>
        {isLoading ? (
          <p className="mt-4 text-sm text-slate-600">Checking registration availability...</p>
        ) : isError ? (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {apiErrorStatus === 404
              ? "The deployed API does not have the Super Admin setup endpoint yet. Deploy the latest backend, then refresh this page."
              : "Could not check setup availability. Check that the API is running, then try again."}
          </p>
        ) : !registrationOpen ? (
          <div
            role="status"
            className="mt-5 rounded-lg bg-amber-50 p-4 text-sm text-amber-900"
          >
            {registrationClosedReason === "already-registered"
              ? "Initial registration is closed because a Super Admin account already exists. Sign in with that account."
              : "Registration setup is incomplete: the server operator must configure SUPER_ADMIN_SETUP_SECRET (32-256 characters) in the API environment, then restart or redeploy the API."}
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-600">
              Use the private setup secret supplied by your platform operator. Registration closes
              after the first Super Admin is created.
            </p>
            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <label className="block space-y-2 text-sm font-medium">
                <span>Full name</span>
                <input required minLength={2} maxLength={120} value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 px-3" />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                <span>Email address</span>
                <input type="email" autoComplete="username" required value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 px-3" />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                <span>Phone number</span>
                <input type="tel" autoComplete="tel" required minLength={7} maxLength={30}
                  value={phone} onChange={(event) => setPhone(event.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 px-3" />
              </label>
              <div className="space-y-2">
                <Label htmlFor="super-admin-profile-image">Profile photo (optional)</Label>
                <div className="flex items-center gap-3">
                  <Input
                    id="super-admin-profile-image"
                    ref={profileImageInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      if (file && !isValidProfileImage(file)) {
                        toast.error("Choose a JPEG, PNG, or WebP profile photo up to 15 MB.");
                        event.target.value = "";
                        setProfileImage(null);
                        return;
                      }
                      setProfileImage(file);
                    }}
                  />
                  <ImagePlus className="h-5 w-5 shrink-0 text-slate-500" />
                </div>
                <p className="text-xs text-slate-500">JPEG, PNG or WebP, up to 15 MB.</p>
                {profilePreview ? (
                  <div className="flex items-center gap-3">
                    <ImagePreview
                      src={profilePreview}
                      alt="Selected profile preview"
                      className="h-20 w-20 rounded-full object-cover"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setProfileImage(null);
                        if (profileImageInputRef.current) {
                          profileImageInputRef.current.value = "";
                        }
                      }}
                    >
                      Remove photo
                    </Button>
                  </div>
                ) : null}
              </div>
              <label className="block space-y-2 text-sm font-medium">
                <span>Password (at least 12 characters)</span>
                <input type="password" autoComplete="new-password" required minLength={12}
                  maxLength={128} value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 px-3" />
              </label>
              <label className="block space-y-2 text-sm font-medium">
                <span>Private setup secret</span>
                <input type="password" autoComplete="off" required minLength={32}
                  maxLength={256} value={setupSecret}
                  onChange={(event) => setSetupSecret(event.target.value)}
                  className="h-11 w-full rounded-lg border border-slate-300 px-3" />
              </label>
              <Button type="submit" disabled={isRegistering} className="h-11 w-full text-white">
                {isRegistering ? "Creating account..." : "Create Super Admin"}
              </Button>
            </form>
          </>
        )}
        <p className="mt-6 text-center text-sm">
          <Link className="font-semibold text-slate-700 underline" to="/super-admin/login">
            Go to Super Admin sign-in
          </Link>
        </p>
      </section>
    </main>
  );
};

export default SuperAdminRegister;
