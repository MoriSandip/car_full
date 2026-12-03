import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useSuperAdminLoginMutation } from "@/redux/features/auth/authApi";
import { setUser } from "@/redux/features/auth/authSlice";
import { useAppDispatch } from "@/redux/hooks";
import { SUPPORT_SESSION_STORAGE_KEY } from "@/redux/api/baseApi";
import { verifyToken } from "@/utils/VeryfiedToken";
import { TUser } from "@/redux/features/auth/authSlice";

const SuperAdminLogin = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [login, { isLoading }] = useSuperAdminLoginMutation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      window.sessionStorage.removeItem(SUPPORT_SESSION_STORAGE_KEY);
      const response = await login({ email: email.trim(), password }).unwrap();
      const user = verifyToken(response.data.accessToken) as TUser;
      if (user.role !== "superadmin") {
        throw new Error("Invalid Super Admin token.");
      }
      dispatch(setUser({ user, token: response.data.accessToken }));
      toast.success("Super Admin signed in.");
      navigate("/dashboard/super-admin", { replace: true });
    } catch (error) {
      const response = error as { data?: { message?: string }; message?: string };
      toast.error(
        response.data?.message || response.message || "Super Admin sign-in failed.",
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
        <form onSubmit={onSubmit} className="mt-7 space-y-5">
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
          <Button type="submit" disabled={isLoading} className="h-11 w-full text-white">
            {isLoading ? "Signing in..." : "Sign in"}
          </Button>
        </form>
        <p className="mt-4 text-right text-sm">
          <Link className="text-slate-600 underline" to="/forgot-password?role=SUPER_ADMIN">
            Forgot password?
          </Link>
        </p>
        <p className="mt-6 text-center text-sm text-slate-600">
          First-time setup?{" "}
          <Link className="font-semibold text-slate-900 underline" to="/super-admin/register">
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
