import { FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  useForgotPasswordMutation,
  useResendPasswordOtpMutation,
  useResetPasswordMutation,
  useVerifyPasswordOtpMutation,
} from "@/redux/features/auth/authApi";

type ResetRole = "ADMIN" | "SUPER_ADMIN" | "CUSTOMER" | "WORKER";

const errorMessage = (error: unknown) => {
  const response = error as {
    data?: { message?: string };
    message?: string;
  };
  return response.data?.message || response.message || "Password reset failed.";
};

const ForgotPassword = () => {
  const [searchParams] = useSearchParams();
  const initialRole = searchParams.get("role")?.toUpperCase();
  const [role, setRole] = useState<ResetRole>(
    initialRole === "CUSTOMER" ||
      initialRole === "WORKER" ||
      initialRole === "SUPER_ADMIN"
      ? initialRole
      : "ADMIN",
  );
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [complete, setComplete] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [showPasswords, setShowPasswords] = useState(false);
  const [requestCode, requestState] = useForgotPasswordMutation();
  const [resendCode, resendState] = useResendPasswordOtpMutation();
  const [verifyCode, verifyState] = useVerifyPasswordOtpMutation();
  const [resetPassword, resetState] = useResetPasswordMutation();
  const busy =
    requestState.isLoading ||
    resendState.isLoading ||
    verifyState.isLoading ||
    resetState.isLoading;

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setTimeout(
      () => setResendSeconds((seconds) => seconds - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  const account = { email: email.trim().toLowerCase(), role };

  const sendCode = async (resend = false) => {
    const result = resend
      ? await resendCode(account).unwrap()
      : await requestCode(account).unwrap();
    toast.success(result.message);
    setCodeSent(true);
    setResendSeconds(60);
    setOtp("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      if (!codeSent) {
        await sendCode();
        return;
      }
      if (!resetToken) {
        const result = await verifyCode({ ...account, otp }).unwrap();
        setResetToken(result.data.resetToken);
        toast.success(result.message);
        return;
      }
      const result = await resetPassword({
        resetToken,
        newPassword,
        confirmPassword,
      }).unwrap();
      toast.success(result.message);
      setComplete(true);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const changeAccount = () => {
    setCodeSent(false);
    setResetToken("");
    setOtp("");
    setNewPassword("");
    setConfirmPassword("");
    setResendSeconds(0);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-4 py-10">
      <section className="w-full max-w-md rounded-3xl border border-black/10 p-6 sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-black/50">
          Deverp account security
        </p>
        <h1 className="mt-4 text-3xl font-bold tracking-tight">
          {complete
            ? "Password changed"
            : resetToken
              ? "Set a new password"
              : codeSent
                ? "Verify your email"
                : "Forgot your password?"}
        </h1>
        <p className="mt-3 text-sm leading-6 text-black/60">
          {complete
            ? "Your password has been changed successfully. Sign in with your new password."
            : resetToken
              ? "Choose a strong password that you have not used before."
              : codeSent
                ? `If an active account matches ${email}, a 6-digit code has been sent. It expires in 5 minutes.`
                : "Enter your registered email address. If it matches an active account, we will send a reset code."}
        </p>

        {complete ? (
          <Link
            to={role === "SUPER_ADMIN" ? "/super-admin/login" : "/login"}
            className="mt-8 flex h-12 w-full items-center justify-center rounded-xl bg-black font-semibold text-white hover:bg-gray-800"
          >
            Return to sign in
          </Link>
        ) : (
          <>
            <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
              {!codeSent && (
                <label className="block space-y-2 text-sm font-medium">
                  Account type
                  <select
                    value={role}
                    onChange={(event) =>
                      setRole(event.target.value as ResetRole)
                    }
                    className="h-12 w-full rounded-xl border border-black/15 bg-white px-3"
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="SUPER_ADMIN">Super Admin</option>
                    <option value="CUSTOMER">Customer</option>
                    <option value="WORKER">Worker</option>
                  </select>
                </label>
              )}

              {!resetToken && (
                <label className="block space-y-2 text-sm font-medium">
                  Email address
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    disabled={codeSent}
                    placeholder="you@example.com"
                    className="h-12 w-full rounded-xl border border-black/15 px-3"
                  />
                </label>
              )}

              {codeSent && !resetToken && (
                <label className="block space-y-2 text-sm font-medium">
                  6-digit email code
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={otp}
                    onChange={(event) =>
                      setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="Enter code"
                    className="h-12 w-full rounded-xl border border-black/15 px-3"
                  />
                </label>
              )}

              {resetToken && (
                <>
                  <label className="block space-y-2 text-sm font-medium">
                    New password
                    <input
                      type={showPasswords ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={72}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="Uppercase, lowercase and a number"
                      className="h-12 w-full rounded-xl border border-black/15 px-3"
                    />
                  </label>
                  <label className="block space-y-2 text-sm font-medium">
                    Confirm new password
                    <input
                      type={showPasswords ? "text" : "password"}
                      required
                      minLength={8}
                      maxLength={72}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      placeholder="Re-enter your new password"
                      className="h-12 w-full rounded-xl border border-black/15 px-3"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={showPasswords}
                      onChange={(event) =>
                        setShowPasswords(event.target.checked)
                      }
                    />
                    Show passwords
                  </label>
                </>
              )}

              <button
                type="submit"
                disabled={busy}
                className="h-12 w-full rounded-xl bg-black font-semibold text-white hover:bg-gray-800 disabled:opacity-60"
              >
                {busy
                  ? "Please wait..."
                  : resetToken
                    ? "Reset password"
                    : codeSent
                      ? "Verify code"
                      : "Send reset code"}
              </button>
            </form>

            {codeSent && (
              <div className="mt-4 flex justify-center gap-5 text-sm font-semibold">
                <button
                  type="button"
                  disabled={busy}
                  onClick={changeAccount}
                  className="underline underline-offset-4"
                >
                  Change account
                </button>
                {!resetToken && (
                  <button
                    type="button"
                    disabled={busy || resendSeconds > 0}
                    onClick={() => {
                      void sendCode(true).catch((error: unknown) =>
                        toast.error(errorMessage(error)),
                      );
                    }}
                    className="underline underline-offset-4 disabled:opacity-50"
                  >
                    {resendSeconds > 0
                      ? `Resend code in ${resendSeconds}s`
                      : "Resend code"}
                  </button>
                )}
              </div>
            )}
          </>
        )}

        {!complete && (
          <Link
            to="/login"
            className="mt-6 block text-center text-sm font-semibold underline underline-offset-4"
          >
            Return to sign in
          </Link>
        )}
      </section>
    </main>
  );
};

export default ForgotPassword;
