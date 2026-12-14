import { FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  useRequestLoginOtpMutation,
  useResendLoginOtpMutation,
  useSuperAdminLoginMutation,
  useVerifyLoginOtpMutation,
} from "@/redux/features/auth/authApi";
import { setUser } from "@/redux/features/auth/authSlice";
import { useAppDispatch } from "@/redux/hooks";
import { SUPPORT_SESSION_STORAGE_KEY } from "@/redux/api/baseApi";
import { verifyToken } from "@/utils/VeryfiedToken";
import { TUser } from "@/redux/features/auth/authSlice";

const SuperAdminLogin = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [login, { isLoading }] = useSuperAdminLoginMutation();
  const [requestOtp, requestOtpState] = useRequestLoginOtpMutation();
  const [resendOtp, resendOtpState] = useResendLoginOtpMutation();
  const [verifyOtp, verifyOtpState] = useVerifyLoginOtpMutation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [method, setMethod] = useState<"password" | "otp">("password");
  const [otpRequested, setOtpRequested] = useState(false);
  const [otp, setOtp] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const busy =
    isLoading ||
    requestOtpState.isLoading ||
    resendOtpState.isLoading ||
    verifyOtpState.isLoading;

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setTimeout(
      () => setResendSeconds((seconds) => seconds - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  const completeLogin = (accessToken: string) => {
    const user = verifyToken(accessToken) as TUser;
    if (user.role !== "superadmin") {
      throw new Error("Invalid Super Admin token.");
    }
    window.sessionStorage.removeItem(SUPPORT_SESSION_STORAGE_KEY);
    dispatch(setUser({ user, token: accessToken }));
    toast.success("Super Admin signed in.");
    navigate("/dashboard/super-admin", { replace: true });
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (method === "otp") {
      if (otpRequested) await verifyEmailOtp();
      else await requestEmailOtp();
      return;
    }
    try {
      const response = await login({ email: email.trim(), password }).unwrap();
      completeLogin(response.data.accessToken);
    } catch (error) {
      const response = error as {
        data?: { message?: string };
        message?: string;
      };
      toast.error(
        response.data?.message ||
          response.message ||
          "Super Admin sign-in failed.",
      );
    }
  };

  const requestEmailOtp = async (resend = false) => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      toast.error("Enter a valid email address.");
      return;
    }
    try {
      const request = resend ? resendOtp : requestOtp;
      const result = await request({
        role: "superadmin",
        email: email.trim().toLowerCase(),
      }).unwrap();
      setOtpRequested(true);
      setOtp("");
      setResendSeconds(60);
      toast.success(result.message);
    } catch (error) {
      const response = error as {
        data?: { message?: string };
        message?: string;
      };
      toast.error(
        response.data?.message ||
          response.message ||
          "Could not send the code.",
      );
    }
  };

  const verifyEmailOtp = async () => {
    try {
      const result = await verifyOtp({
        role: "superadmin",
        email: email.trim().toLowerCase(),
        otp,
      }).unwrap();
      completeLogin(result.data.accessToken);
    } catch (error) {
      const response = error as {
        data?: { message?: string };
        message?: string;
      };
      toast.error(
        response.data?.message ||
          response.message ||
          "Code verification failed.",
      );
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-white">
          <ShieldCheck size={25} />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
          Platform access
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Super Admin</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in to manage platform-wide settings and activity.
        </p>
        <div className="mt-7 mb-5 grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1">
          {(["password", "otp"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setMethod(option);
                setOtpRequested(false);
                setOtp("");
                setResendSeconds(0);
              }}
              className={`rounded-md px-3 py-2 text-sm font-semibold capitalize ${method === option ? "bg-slate-900 text-white" : "text-slate-600"}`}
            >
              {option === "otp" ? "Email code" : "Password"}
            </button>
          ))}
        </div>
        <form onSubmit={onSubmit} className="space-y-5">
          <label className="block space-y-2 text-sm font-medium">
            <span>Email address</span>
            <input
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-slate-900"
            />
          </label>
          {method === "password" && (
            <label className="block space-y-2 text-sm font-medium">
              <span>Password</span>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-slate-900"
              />
            </label>
          )}
          {method === "otp" && otpRequested && (
            <>
              <p className="text-sm text-slate-600">
                If this email matches an active Super Admin account, a 6-digit
                code has been sent.
              </p>
              <label className="block space-y-2 text-sm font-medium">
                <span>6-digit email code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(event) =>
                    setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  className="h-11 w-full rounded-lg border border-slate-300 px-3 outline-none focus:border-slate-900"
                />
              </label>
            </>
          )}
          <Button
            type="submit"
            disabled={busy}
            className="h-11 w-full text-white"
          >
            {busy
              ? "Please wait..."
              : method === "password"
                ? "Sign in"
                : otpRequested
                  ? "Verify code and sign in"
                  : "Send email code"}
          </Button>
        </form>
        {method === "otp" && otpRequested && (
          <button
            type="button"
            disabled={busy || resendSeconds > 0}
            onClick={() => void requestEmailOtp(true)}
            className="mt-4 w-full text-sm font-semibold text-slate-600 underline disabled:opacity-50"
          >
            {resendSeconds > 0
              ? `Resend code in ${resendSeconds}s`
              : "Resend code"}
          </button>
        )}
        <p className="mt-4 text-right text-sm">
          <Link
            className="text-slate-600 underline"
            to="/forgot-password?role=SUPER_ADMIN"
          >
            Forgot password?
          </Link>
        </p>
        <p className="mt-6 text-center text-sm text-slate-600">
          First-time setup?{" "}
          <Link
            className="font-semibold text-slate-900 underline"
            to="/super-admin/register"
          >
            Register Super Admin
          </Link>
        </p>
        <p className="mt-3 text-center text-sm">
          <Link className="text-slate-600 underline" to="/login">
            Return to standard sign-in
          </Link>
        </p>
      </section>
    </main>
  );
};

export default SuperAdminLogin;
