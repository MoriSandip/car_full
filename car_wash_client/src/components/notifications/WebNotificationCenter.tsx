import {getApp, getApps, initializeApp} from "firebase/app";
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type Messaging,
} from "firebase/messaging";
import {Bell, CheckCheck, X} from "lucide-react";
import {useCallback, useEffect, useRef, useState} from "react";
import {useLocation, useNavigate} from "react-router-dom";
import {API_BASE_URL} from "@/redux/api/baseApi";
import {
  useGetNotificationsQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useRegisterWebNotificationDeviceMutation,
} from "@/redux/features/notification/notificationApi";
import {useAppDispatch, useAppSelector} from "@/redux/hooks";
import {baseApi} from "@/redux/api/baseApi";

type PushRegistration = {
  identity: string;
  authToken: string;
  token: string;
  messaging: Messaging;
};

const DEVICE_ID_KEY = "carwash-web-push-device-id";

const getFirebaseConfig = () => ({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
});

const getDeviceId = () => {
  const existing = window.localStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  const deviceId = window.crypto.randomUUID();
  window.localStorage.setItem(DEVICE_ID_KEY, deviceId);
  return deviceId;
};

const createMessaging = async (): Promise<{
  messaging: Messaging;
  serviceWorkerRegistration: ServiceWorkerRegistration;
}> => {
  const config = getFirebaseConfig();
  if (Object.values(config).some((value) => !value?.trim())) {
    throw new Error("Web push is not configured for this application.");
  }
  if (!("serviceWorker" in navigator) || !(await isSupported())) {
    throw new Error("This browser does not support Firebase web push.");
  }
  const app = getApps().length ? getApp() : initializeApp(config);
  const serviceWorkerUrl = new URL(
    "/firebase-messaging-sw.js",
    window.location.origin,
  );
  Object.entries(config).forEach(([key, value]) => {
    if (value) serviceWorkerUrl.searchParams.set(key, value);
  });
  const serviceWorkerRegistration = await navigator.serviceWorker.register(
    serviceWorkerUrl,
  );
  return {
    messaging: getMessaging(app),
    serviceWorkerRegistration,
  };
};

const unregisterRegistration = async (registration: PushRegistration) => {
  const response = await fetch(`${API_BASE_URL}/notifications/devices`, {
    method: "DELETE",
    headers: {
      authorization: `Bearer ${registration.authToken}`,
      "content-type": "application/json",
      "x-client-platform": "web",
    },
    body: JSON.stringify({token: registration.token}),
  });
  if (!response.ok) {
    throw new Error(
      `Could not unregister web notification device (${response.status}).`,
    );
  }
  await deleteToken(registration.messaging);
};

const roleRoute = (role: string, referenceType?: string) => {
  const normalizedRole = role.toUpperCase();
  const type = (referenceType || "").toLowerCase().replace(/[\s_-]/g, "");
  const isCustomer = normalizedRole === "CUSTOMER";
  const isWorker = normalizedRole === "WORKER";
  const isAdmin =
    normalizedRole === "ADMIN" ||
    normalizedRole === "SUPERADMIN" ||
    normalizedRole === "SUPER_ADMIN";

  if (type.includes("payment") || type.includes("transaction")) {
    if (isCustomer) return "/customer/transactions";
    if (isWorker) return "/worker/cash-transactions";
    if (isAdmin) return "/dashboard/payments";
  }
  if (type.includes("complaint") || type.includes("support") || type.includes("ticket")) {
    if (isCustomer) return "/customer/support";
    if (isWorker) return "/worker";
    if (isAdmin) return "/dashboard/support";
  }
  if (type.includes("leave") || type.includes("payroll")) {
    if (isWorker) return "/worker/leave-payroll";
    if (isAdmin) return "/dashboard/leave-payroll";
  }
  if (type.includes("worker")) {
    if (isAdmin) return "/dashboard/workers";
    if (isWorker) return "/worker";
    if (isCustomer) return "/customer/bookings";
  }
  if (type.includes("booking") || type.includes("service") || type.includes("task")) {
    if (isCustomer) return "/customer/bookings";
    if (isWorker) return "/bookings";
    if (isAdmin) return "/dashboard/bookingsNew";
  }
  if (isCustomer) return "/customer";
  if (isWorker) return "/worker";
  return "/dashboard";
};

const WebNotificationCenter = () => {
  const token = useAppSelector((state) => state.auth.token);
  const user = useAppSelector((state) => state.auth.user);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [foregroundMessage, setForegroundMessage] = useState<{
    title: string;
    body: string;
    referenceType?: string;
  } | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>(() =>
    typeof Notification === "undefined" ? "denied" : Notification.permission,
  );
  const [pushError, setPushError] = useState("");
  const [tokenRefreshEpoch, setTokenRefreshEpoch] = useState(0);
  const registrationRef = useRef<PushRegistration | null>(null);
  const [registerDevice] = useRegisterWebNotificationDeviceMutation();
  const [markRead] = useMarkNotificationReadMutation();
  const [markAllRead, markAllState] = useMarkAllNotificationsReadMutation();
  const {data, isLoading, isFetching, isError} = useGetNotificationsQuery(
    {page, limit: 10},
    {skip: !token || !user},
  );
  const notifications = data?.data?.notifications ?? [];
  const unreadCount = data?.data?.unreadCount ?? 0;
  const totalPages = data?.data?.meta?.totalPages ?? 1;
  const identity =
    token && user ? `${token}:${user.userId}:${user.role}` : "";

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      if (typeof Notification !== "undefined") {
        setPermission(Notification.permission);
      }
      setTokenRefreshEpoch((current) => current + 1);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  const navigateForReference = useCallback(
    (referenceType?: string) => {
      if (!user) return;
      navigate(roleRoute(user.role, referenceType));
      setOpen(false);
      setForegroundMessage(null);
    },
    [navigate, user],
  );

  const connectPush = useCallback(async () => {
    if (!token || !user || permission !== "granted") return;
    const {messaging, serviceWorkerRegistration} = await createMessaging();
    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY?.trim();
    if (!vapidKey) {
      throw new Error("The Firebase web push VAPID key is not configured.");
    }
    const fcmToken = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration,
    });
    if (!fcmToken) {
      throw new Error("Firebase did not return a web push token.");
    }

    const previous = registrationRef.current;
    if (
      previous &&
      (previous.identity !== identity || previous.token !== fcmToken)
    ) {
      await unregisterRegistration(previous);
      registrationRef.current = null;
    }
    if (!registrationRef.current) {
      await registerDevice({
        token: fcmToken,
        deviceId: getDeviceId(),
      }).unwrap();
      registrationRef.current = {
        identity,
        authToken: token,
        token: fcmToken,
        messaging,
      };
    }
    setPushError("");
    return messaging;
  }, [identity, permission, registerDevice, token, user]);

  useEffect(() => {
    if (!user || !location.search) return;
    const query = new URLSearchParams(location.search);
    if (!query.has("referenceType")) return;
    navigateForReference(query.get("referenceType") || undefined);
  }, [location.search, navigateForReference, user]);

  useEffect(() => {
    let active = true;
    let unsubscribeMessage: (() => void) | undefined;
    let unsubscribeServiceWorker: (() => void) | undefined;
    const existing = registrationRef.current;

    const attach = async () => {
      if (
        existing &&
        existing.identity !== identity
      ) {
        await unregisterRegistration(existing);
        registrationRef.current = null;
      }
      if (!identity || permission !== "granted") return;
      const messaging = await connectPush();
      if (!messaging || !active) return;
      unsubscribeMessage = onMessage(messaging, (message) => {
        dispatch(baseApi.util.invalidateTags(["Notifications"]));
        setForegroundMessage({
          title: message.notification?.title || "Notification",
          body: message.notification?.body || "",
          referenceType: message.data?.referenceType,
        });
      });
      const onServiceWorkerMessage = (event: MessageEvent) => {
        if (event.data?.type !== "notification-click") return;
        const referenceType = event.data.data?.referenceType;
        navigateForReference(
          typeof referenceType === "string" ? referenceType : undefined,
        );
      };
      navigator.serviceWorker.addEventListener(
        "message",
        onServiceWorkerMessage,
      );
      unsubscribeServiceWorker = () =>
        navigator.serviceWorker.removeEventListener(
          "message",
          onServiceWorkerMessage,
        );
    };

    attach().catch((error: unknown) => {
      if (active) {
        const message =
          error instanceof Error ? error.message : "Web push setup failed.";
        setPushError(message);
        console.error("Web push setup failed.", error);
      }
    });
    return () => {
      active = false;
      unsubscribeMessage?.();
      unsubscribeServiceWorker?.();
    };
  }, [
    connectPush,
    dispatch,
    identity,
    navigateForReference,
    permission,
    tokenRefreshEpoch,
  ]);

  useEffect(() => {
    if (identity || !registrationRef.current) return;
    const previous = registrationRef.current;
    registrationRef.current = null;
    unregisterRegistration(previous).catch((error: unknown) => {
      console.error("Could not clean up the signed-out web push token.", error);
      setPushError("Could not unregister this browser's notification token.");
    });
  }, [identity]);

  const enableNotifications = async () => {
    if (typeof Notification === "undefined") {
      setPushError("This browser does not support notifications.");
      return;
    }
    try {
      const result =
        Notification.permission === "default"
          ? await Notification.requestPermission()
          : Notification.permission;
      setPermission(result);
      if (result !== "granted") {
        setPushError("Notification permission was not granted.");
      }
    } catch (error) {
      setPushError(
        error instanceof Error
          ? error.message
          : "Could not request notification permission.",
      );
    }
  };

  const openNotification = (referenceType?: string) => {
    navigateForReference(referenceType);
  };

  if (!user || !token) return null;

  return (
    <div className="relative shrink-0">
      {foregroundMessage && !open && (
        <button
          type="button"
          aria-live="polite"
          onClick={() =>
            openNotification(foregroundMessage.referenceType)
          }
          className="fixed right-4 top-16 z-[60] w-[min(90vw,24rem)] rounded-xl border border-slate-200 bg-white p-4 text-left shadow-xl"
        >
          <span className="block text-sm font-bold text-slate-800">
            {foregroundMessage.title}
          </span>
          <span className="mt-1 block text-xs text-slate-600">
            {foregroundMessage.body}
          </span>
        </button>
      )}
      <button
        type="button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <section
          aria-label="Notification center"
          className="absolute right-0 top-12 z-50 w-[min(92vw,24rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-slate-800">Notifications</h2>
              <p className="text-xs text-slate-500">
                {unreadCount} unread
              </p>
            </div>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  aria-label="Mark all notifications as read"
                  disabled={markAllState.isLoading}
                  onClick={() => {
                    markAllRead()
                      .unwrap()
                      .catch(() =>
                        setPushError("Could not mark notifications as read."),
                      );
                  }}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                >
                  <CheckCheck className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          {permission !== "granted" && (
            <div className="border-b border-slate-100 p-3">
              <button
                type="button"
                onClick={enableNotifications}
                className="w-full rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white hover:opacity-90"
              >
                Enable browser notifications
              </button>
            </div>
          )}
          {pushError && (
            <p role="alert" className="px-4 py-2 text-xs text-red-700">
              {pushError}
            </p>
          )}
          {foregroundMessage && (
            <button
              type="button"
              onClick={() =>
                openNotification(foregroundMessage.referenceType)
              }
              className="w-full border-b border-slate-100 bg-emerald-50 px-4 py-3 text-left"
            >
              <span className="block text-sm font-semibold text-slate-800">
                {foregroundMessage.title}
              </span>
              <span className="mt-1 block text-xs text-slate-600">
                {foregroundMessage.body}
              </span>
            </button>
          )}
          <div className="max-h-[min(65vh,28rem)] overflow-y-auto">
            {isLoading ? (
              <p role="status" className="p-5 text-center text-sm text-slate-500">
                Loading notifications…
              </p>
            ) : isError ? (
              <p role="alert" className="p-5 text-center text-sm text-red-700">
                Could not load notifications.
              </p>
            ) : notifications.length ? (
              notifications.map((notification) => (
                <div
                  key={notification._id}
                  className={`border-b border-slate-100 ${
                    notification.readAt ? "" : "bg-emerald-50/60"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!notification.readAt) {
                        markRead(notification._id)
                          .unwrap()
                          .catch(() =>
                            setPushError(
                              "Could not mark this notification as read.",
                            ),
                          );
                      }
                      openNotification(notification.referenceType);
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50"
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="text-sm font-semibold text-slate-800">
                        {notification.title}
                      </span>
                      {!notification.readAt && (
                        <span
                          aria-label="Unread"
                          className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary"
                        />
                      )}
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-slate-600">
                      {notification.body}
                    </span>
                    <time className="mt-2 block text-[11px] text-slate-400">
                      {new Date(notification.createdAt).toLocaleString()}
                    </time>
                  </button>
                </div>
              ))
            ) : (
              <p className="p-5 text-center text-sm text-slate-500">
                You have no notifications.
              </p>
            )}
          </div>
          {page < totalPages && (
            <button
              type="button"
              disabled={isFetching}
              onClick={() => setPage((current) => current + 1)}
              className="w-full border-t border-slate-100 px-4 py-3 text-sm font-semibold text-primary hover:bg-slate-50 disabled:opacity-50"
            >
              {isFetching ? "Loading…" : "Load more"}
            </button>
          )}
        </section>
      )}
    </div>
  );
};

export default WebNotificationCenter;
