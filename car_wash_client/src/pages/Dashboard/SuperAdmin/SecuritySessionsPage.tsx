import { Clock3, Fingerprint, Globe2, Laptop, LogOut, RefreshCw, ShieldCheck, Smartphone } from "lucide-react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { logout } from "@/redux/features/auth/authSlice";
import {
  useGetSuperAdminSessionsQuery,
  useRevokeOtherSuperAdminSessionsMutation,
  useRevokeSuperAdminSessionMutation,
} from "@/redux/features/auth/authApi";
import { SuperAdminPageHeader } from "./SuperAdminRouteGuard";
import SuperAdminMetrics from "./SuperAdminMetrics";

const formatDate = (value: string) =>
  new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

const SecuritySessionsPage = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const sessionsQuery = useGetSuperAdminSessionsQuery();
  const [revokeSession, revokeSessionState] =
    useRevokeSuperAdminSessionMutation();
  const [revokeOtherSessions, revokeOtherSessionsState] =
    useRevokeOtherSuperAdminSessionsMutation();
  const sessions = sessionsQuery.data?.data ?? [];
  const currentSessions = sessions.filter(({ isCurrent }) => isCurrent);
  const uniqueIps = new Set(sessions.map(({ ip }) => ip).filter(Boolean));
  const recentSessions = sessions.filter(
    ({ lastSeenAt }) => Date.now() - new Date(lastSeenAt).getTime() <= 24 * 60 * 60 * 1000,
  );
  const uniqueDevices = new Set(
    sessions.map(({ userAgent }) => userAgent.trim()).filter(Boolean),
  );

  const handleRevokeSession = async (sessionId: string) => {
    try {
      const result = await revokeSession(sessionId).unwrap();
      toast.success("Session signed out.");
      if (result.data.currentSessionRevoked) {
        dispatch(logout());
        navigate("/super-admin/login", { replace: true });
      }
    } catch {
      toast.error("Could not sign out this session.");
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      const result = await revokeOtherSessions().unwrap();
      toast.success(`${result.data.revokedCount} other session(s) signed out.`);
    } catch {
      toast.error("Could not sign out other sessions.");
    }
  };

  return (
    <main className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <SuperAdminPageHeader
        title="Security & active sessions"
        description="Review devices signed in to your Super Admin account and end sessions you no longer recognize."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => void sessionsQuery.refetch()}
              disabled={sessionsQuery.isFetching}
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
            <Button
              variant="outline"
              onClick={() => void handleRevokeOtherSessions()}
              disabled={
                revokeOtherSessionsState.isLoading ||
                !sessions.some((session) => !session.isCurrent)
              }
            >
              <LogOut className="mr-2 h-4 w-4" />
              Sign out other sessions
            </Button>
          </>
        }
      />

      <SuperAdminMetrics
        metrics={[
          { label: "Sessions", value: sessions.length, detail: "Signed-in devices", Icon: Fingerprint },
          { label: "Current", value: currentSessions.length, detail: "This device", Icon: Laptop },
          { label: "Other sessions", value: sessions.length - currentSessions.length, detail: "Can be revoked", Icon: Smartphone },
          { label: "Recent activity", value: recentSessions.length, detail: "Seen in 24 hours", Icon: Clock3 },
          { label: "IP addresses", value: uniqueIps.size, detail: "Distinct addresses", Icon: Globe2 },
          { label: "Devices", value: uniqueDevices.size, detail: "Distinct device details", Icon: ShieldCheck },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-sky-700" />
            Signed-in devices
          </CardTitle>
          <CardDescription>
            Session activity is updated periodically while a device is being used.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {sessionsQuery.isLoading ? (
            <p className="text-sm text-slate-500">Loading active sessions...</p>
          ) : sessionsQuery.isError ? (
            <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-700">
              Could not load active sessions.
            </p>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-slate-500">No active sessions found.</p>
          ) : (
            sessions.map((session) => (
              <article
                key={session.sessionId}
                className="flex flex-col gap-4 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-900">
                      {session.userAgent || "Unknown device"}
                    </p>
                    {session.isCurrent ? (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
                        Current session
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm text-slate-600">
                    IP address: {session.ip || "Unavailable"}
                  </p>
                  <p className="text-xs text-slate-500">
                    Last active {formatDate(session.lastSeenAt)} · Signed in{" "}
                    {formatDate(session.createdAt)}
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() => void handleRevokeSession(session.sessionId)}
                  disabled={revokeSessionState.isLoading}
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  {session.isCurrent ? "Sign out this session" : "Sign out"}
                </Button>
              </article>
            ))
          )}
        </CardContent>
      </Card>
    </main>
  );
};

export default SecuritySessionsPage;
