/* Raven service worker: shows push pings and opens the right page on tap. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { title: "Raven", body: event.data && event.data.text() }; }
  const title = data.title || "Raven";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      tag: data.tag,
      renotify: Boolean(data.tag),
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      data: { url: data.url || "/" },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin);
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      const u = new URL(c.url);
      if (u.origin === target.origin && u.pathname === target.pathname && "focus" in c) return c.focus();
    }
    // Only ever open pages on our own origin.
    return self.clients.openWindow(target.origin === self.location.origin ? target.href : "/");
  })());
});
