// NOT-04: shows a push as a notification and opens its link on click
self.addEventListener("push", (e) => {
  const m = e.data ? e.data.json() : { title: "YatraKhoj", body: "" };
  e.waitUntil(self.registration.showNotification(m.title, { body: m.body, data: { url: m.url || "/" } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data.url));
});
