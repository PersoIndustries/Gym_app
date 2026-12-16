// Push-only worker: shows notices and opens the app on tap. It caches nothing.
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = {}; }
  const at = typeof d.timestamp === "number" && Number.isFinite(d.timestamp) ? d.timestamp : Date.now();
  event.waitUntil(self.registration.showNotification(d.title || "Meowscle", {
    body: d.body || "", icon: "/icon-192.png", badge: "/icon-192.png", tag: d.tag, timestamp: at,
    data: { url: d.url || "/dashboard" },
  }));
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/dashboard";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (list) => {
    const open = list.find((c) => "focus" in c);
    if (!open) return self.clients.openWindow(url);
    await open.focus();
    return open.navigate(url).catch(() => self.clients.openWindow(url));
  }));
});
