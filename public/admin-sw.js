// Dashboard new-order notifications (registered by components/admin/order-alerts.tsx, scope /admin).
// It only shows and handles notifications: there is no fetch handler, so nothing is cached or intercepted.
// Phones and tablets (Android Chrome) can only show notifications through a service worker.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Tapping a notification: bring a dashboard tab to the front and open the order there, else open one.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? "/admin", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const tab = tabs.find((c) => new URL(c.url).pathname.startsWith("/admin"));
      if (tab) {
        // the order opens even if the browser won't bring the tab forward
        tab.postMessage({ type: "hh-open", url });
        await tab.focus().catch(() => {});
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
