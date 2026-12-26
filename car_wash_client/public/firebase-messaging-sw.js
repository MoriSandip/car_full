importScripts(
  "https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js",
  "https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js",
);

const config = new URL(self.location.href).searchParams;
const firebaseConfig = Object.fromEntries(
  [
    ["apiKey", "apiKey"],
    ["authDomain", "authDomain"],
    ["projectId", "projectId"],
    ["storageBucket", "storageBucket"],
    ["messagingSenderId", "messagingSenderId"],
    ["appId", "appId"],
  ].map(([key, parameter]) => [key, config.get(parameter) || ""]),
);

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notification = payload.notification || {};
  const data = payload.data || {};
  const title = notification.title || data.title || "Deverp notification";
  self.registration.showNotification(title, {
    body: notification.body || data.body || "",
    icon: "/favicon.ico",
    data,
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const target = new URL("/", self.location.origin);
  for (const key of ["referenceType", "referenceId", "action", "deepLink"]) {
    if (typeof data[key] === "string" && data[key]) {
      target.searchParams.set(key, data[key]);
    }
  }
  event.waitUntil(
    self.clients.matchAll({type: "window", includeUncontrolled: true}).then(
      async (clients) => {
        const client = clients.find((candidate) => "focus" in candidate);
        if (client) {
          const openedClient = await client.navigate(target.toString());
          await (openedClient || client).focus();
          client.postMessage({type: "notification-click", data});
          return;
        }
        await self.clients.openWindow(target.toString());
      },
    ),
  );
});
