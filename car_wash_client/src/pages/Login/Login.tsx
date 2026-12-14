import CarInput from "@/components/form/CarInput";
import CarForm from "@/components/form/CarForm";
import { Button } from "@/components/ui/button";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { FieldValues, SubmitHandler } from "react-hook-form";
import {
  useLoginMutation,
  useWorkerLoginMutation,
  useCustomerLoginMutation,
  useRequestLoginOtpMutation,
  useResendLoginOtpMutation,
  useVerifyLoginOtpMutation,
} from "@/redux/features/auth/authApi";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppDispatch } from "@/redux/hooks";
import { verifyToken } from "@/utils/VeryfiedToken";
import { setUser, TUser } from "@/redux/features/auth/authSlice";
import { toast } from "sonner";
import {
  ShieldCheck,
  UserRound,
  BriefcaseBusiness,
  ArrowRight,
} from "lucide-react";
import { useEffect, useState } from "react";

type TLoginRole = "admin" | "customer" | "worker";

const getLoginErrorMessage = (error: unknown) => {
  if (typeof error === "object" && error !== null) {
    if ("data" in error) {
      const data = error.data;
      if (
        typeof data === "object" &&
        data !== null &&
        "message" in data &&
        typeof data.message === "string"
      ) {
        return data.message;
      }
    }
    if ("error" in error && typeof error.error === "string") {
      return error.error;
    }
  }
  if (error instanceof Error) return error.message;
  return "Login failed. Check your credentials and try again.";
};

const LoginForm = ({ onSubmit }: { onSubmit: SubmitHandler<FieldValues> }) => (
  <CarForm onSubmit={onSubmit} defaultValues={{ email: "", password: "" }}>
    <div className="space-y-4">
      <CarInput
        type="email"
        name="email"
        label="Email address"
        placeholder="Enter your email"
      />
      <CarInput
        type="password"
        name="password"
        label="Password"
        placeholder="Enter your password"
        className="text-black"
      />
    </div>

    <Button
      type="submit"
      className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-black font-semibold text-white transition"
    >
      Sign in
      <ArrowRight size={17} />
    </Button>
  </CarForm>
);

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();

  const [login] = useLoginMutation();
  const [workerLogin] = useWorkerLoginMutation();
  const [customerLogin] = useCustomerLoginMutation();
  const [requestLoginOtp, requestOtpState] = useRequestLoginOtpMutation();
  const [resendLoginOtp, resendOtpState] = useResendLoginOtpMutation();
  const [verifyLoginOtp, verifyOtpState] = useVerifyLoginOtpMutation();
  const [loginMethod, setLoginMethod] = useState<"password" | "otp">(
    "password",
  );
  const [otpIdentifier, setOtpIdentifier] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = window.setTimeout(
      () => setResendSeconds((seconds) => seconds - 1),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [resendSeconds]);

  const [activeRole, setActiveRole] = useState<TLoginRole>(
    location.pathname === "/customer/login" ? "customer" : "admin",
  );

  const finishLogin = (token: string) => {
    const user = verifyToken(token) as TUser;
    const expectedRole =
      activeRole === "admin"
        ? "admin"
        : activeRole === "worker"
          ? "WORKER"
          : "CUSTOMER";
    if (user.role !== expectedRole) {
      throw new Error(`Invalid ${activeRole} token payload`);
    }
    dispatch(setUser({ user, token }));
    toast.success(
      `${activeRole[0].toUpperCase()}${activeRole.slice(1)} logged in`,
    );
    const destination =
      location.state?.from ||
      (activeRole === "admin"
        ? "/dashboard"
        : activeRole === "worker"
          ? "/worker"
          : "/customer");
    navigate(destination, { replace: true });
  };

  const onSubmit: SubmitHandler<FieldValues> = async (data) => {
    try {
      let response;
      if (activeRole === "worker") {
        response = await workerLogin({
          email: String(data.email ?? "").trim(),
          password: String(data.password ?? ""),
        }).unwrap();
      } else if (activeRole === "customer") {
        response = await customerLogin({
          email: String(data.email ?? "").trim(),
          password: String(data.password ?? ""),
        }).unwrap();
      } else {
        response = await login({
          email: String(data.email ?? "").trim(),
          password: String(data.password ?? ""),
        }).unwrap();
      }
      finishLogin(response.data.accessToken);
    } catch (error) {
      toast.error(getLoginErrorMessage(error));
    }
  };

  const sendOtp = async () => {
    const email = otpIdentifier.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("Enter a valid email address.");
      return;
    }
    try {
      const response = await requestLoginOtp({
        role: activeRole,
        email,
      }).unwrap();
      setOtpRequested(true);
      setOtpCode("");
      setResendSeconds(60);
      toast.success(response.message);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Could not request an OTP.");
    }
  };

  const resendOtp = async () => {
    try {
      const response = await resendLoginOtp({
        role: activeRole,
        email: otpIdentifier.trim().toLowerCase(),
      }).unwrap();
      setResendSeconds(60);
      setOtpCode("");
      toast.success(response.message);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "Could not resend the code.");
    }
  };

  const verifyOtp = async () => {
    if (otpCode.length !== 6) {
      toast.error("Enter the 6-digit code.");
      return;
    }
    try {
      const response = await verifyLoginOtp({
        role: activeRole,
        email: otpIdentifier.trim().toLowerCase(),
        otp: otpCode,
      }).unwrap();
      finishLogin(response.data.accessToken);
    } catch (error) {
      const response = error as { data?: { message?: string } };
      toast.error(response.data?.message || "OTP verification failed.");
    }
  };

  const otpForm = (
    <OtpLoginForm
      identifier={otpIdentifier}
      code={otpCode}
      requested={otpRequested}
      resendSeconds={resendSeconds}
      loading={
        requestOtpState.isLoading ||
        resendOtpState.isLoading ||
        verifyOtpState.isLoading
      }
      onIdentifierChange={(identifier) => {
        setOtpIdentifier(identifier);
        setOtpRequested(false);
        setOtpCode("");
      }}
      onCodeChange={setOtpCode}
      onSend={sendOtp}
      onResend={resendOtp}
      onVerify={verifyOtp}
    />
  );

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden">
      {/* Monochrome background decoration */}

      <div className="relative z-10 grid w-full max-w-5xl overflow-hidden rounded-3xl border border-black/10 bg-white md:grid-cols-2">
        {/* Left panel */}
        <section className="relative hidden min-h-[620px] flex-col justify-between overflow-hidden bg-white p-10 text-black md:flex lg:p-12">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full border border-white/15" />
          <div className="absolute -right-10 -top-10 h-44 w-44 rounded-full border border-white/15" />
          <div className="absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-white/[0.04]" />

          <div className="relative z-10">
            <div className="flex items-center gap-4">
              <img
                src="/web_logo.png"
                alt="Cromi logo"
                className="h-14 w-14 shrink-0 object-contain"
              />
              <div>
                <p className="text-xl font-bold tracking-tight">Cromi</p>
                <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
                  Your Car, Our Care
                </p>
              </div>
            </div>

            <h1 className="mt-5 text-4xl font-bold leading-tight lg:text-5xl">
              Welcome
              <br />
              back.
            </h1>

            <p className="mt-5 max-w-xs text-sm leading-7 text-black/65">
              Sign in to manage your bookings, services, and account from one
              convenient place.
            </p>
          </div>
        </section>

        {/* Right panel */}
        <section className="flex min-w-0 flex-col justify-center p-6 sm:p-10 lg:p-12">
          <div className="mb-8 md:hidden">
            <div className="flex items-center gap-3">
              <img
                src="/web_logo.png"
                alt="Cromi logo"
                className="h-11 w-11 shrink-0 object-contain"
              />
              <div>
                <p className="text-base font-bold tracking-tight">Cromi</p>
                <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-primary">
                  Your Car, Our Care
                </p>
              </div>
            </div>
          </div>

          <div className="mb-8">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-black/50">
              Your account
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Sign in
            </h2>
            <p className="mt-3 text-sm leading-6 text-black/55">
              Choose your account type and sign in with a password or one-time
              code.
            </p>
          </div>

          <div className="w-full">
            <Tabs
              value={activeRole}
              onValueChange={(value) => {
                if (
                  value === "admin" ||
                  value === "customer" ||
                  value === "worker"
                ) {
                  setActiveRole(value);
                  setOtpRequested(false);
                  setOtpCode("");
                }
              }}
            >
              <TabsList className="mb-6 grid h-12 w-full grid-cols-3 rounded-xl bg-black/5 p-1">
                <TabsTrigger
                  value="admin"
                  className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <ShieldCheck size={16} />
                  Admin
                </TabsTrigger>
                <TabsTrigger
                  value="customer"
                  className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <UserRound size={16} />
                  Customer
                </TabsTrigger>
                <TabsTrigger
                  value="worker"
                  className="gap-2 rounded-lg data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  <BriefcaseBusiness size={16} />
                  Worker
                </TabsTrigger>
              </TabsList>
              <div className="mb-6 grid grid-cols-2 gap-2 rounded-xl bg-black/5 p-1">
                <button
                  type="button"
                  onClick={() => setLoginMethod("password")}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold ${loginMethod === "password" ? "bg-primary text-primary-foreground" : "text-black/70"}`}
                >
                  Email &amp; password
                </button>
                <button
                  type="button"
                  onClick={() => setLoginMethod("otp")}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold ${loginMethod === "otp" ? "bg-primary text-primary-foreground" : "text-black/70"}`}
                >
                  Login with OTP
                </button>
              </div>
              <TabsContent value="admin" className="mt-0">
                {loginMethod === "password" ? (
                  <LoginForm onSubmit={onSubmit} />
                ) : (
                  otpForm
                )}
              </TabsContent>
              <TabsContent value="customer" className="mt-0">
                {loginMethod === "password" ? (
                  <LoginForm onSubmit={onSubmit} />
                ) : (
                  otpForm
                )}
              </TabsContent>
              <TabsContent value="worker" className="mt-0">
                {loginMethod === "password" ? (
                  <LoginForm onSubmit={onSubmit} />
                ) : (
                  otpForm
                )}
              </TabsContent>
            </Tabs>
            <div className="mt-4 text-right">
              <Link
                to={`/forgot-password?role=${activeRole.toUpperCase()}`}
                className="text-sm font-semibold text-black underline underline-offset-4"
              >
                Forgot password?
              </Link>
            </div>
          </div>

          {activeRole === "customer" && (
            <p className="mt-6 text-center text-sm text-black/60">
              New customer?{" "}
              <Link
                to="/customer/register"
                className="font-semibold text-black underline underline-offset-4"
              >
                Create an account
              </Link>
            </p>
          )}
        </section>
      </div>
    </main>
  );
};

export default Login;

const OtpLoginForm = ({
  identifier,
  code,
  requested,
  resendSeconds,
  loading,
  onIdentifierChange,
  onCodeChange,
  onSend,
  onResend,
  onVerify,
}: {
  identifier: string;
  code: string;
  requested: boolean;
  resendSeconds: number;
  loading: boolean;
  onIdentifierChange: (value: string) => void;
  onCodeChange: (value: string) => void;
  onSend: () => void;
  onResend: () => void;
  onVerify: () => void;
}) => (
  <div className="space-y-4">
    <label className="block space-y-2 text-sm font-medium">
      <span>Registered email address</span>
      <input
        type="email"
        autoComplete="email"
        value={identifier}
        onChange={(event) => onIdentifierChange(event.target.value)}
        placeholder="Enter your registered email"
        className="h-11 w-full rounded-md border border-black/15 px-3 text-black"
      />
    </label>
    {requested ? (
      <>
        <p className="text-sm text-black/60">
          If the email matches an active account, a 6-digit code has been sent.
          The code expires in 5 minutes.
        </p>
        <label className="block space-y-2 text-sm font-medium">
          <span>6-digit OTP</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(event) =>
              onCodeChange(event.target.value.replace(/\D/g, "").slice(0, 6))
            }
            placeholder="Enter OTP"
            className="h-11 w-full rounded-md border border-black/15 px-3 text-black"
          />
        </label>
        <Button
          type="button"
          onClick={onVerify}
          disabled={loading}
          className="h-12 w-full rounded-xl font-semibold text-white"
        >
          {loading ? "Please wait..." : "Verify OTP & sign in"}
        </Button>
        <button
          type="button"
          onClick={onResend}
          disabled={loading || resendSeconds > 0}
          className="w-full text-center text-sm font-semibold text-black underline underline-offset-4 disabled:opacity-50"
        >
          {resendSeconds > 0
            ? `Resend code in ${resendSeconds}s`
            : "Resend code"}
        </button>
      </>
    ) : (
      <Button
        type="button"
        onClick={onSend}
        disabled={loading}
        className="h-12 w-full rounded-xl font-semibold text-white"
      >
        {loading ? "Please wait..." : "Send OTP"}
      </Button>
    )}
  </div>
);
