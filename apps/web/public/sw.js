// MyLife service worker: shows block reminders sent by the API and opens the app on tap. No offline caching.
self.addEventListener("push", (event) => {
	const data = event.data ? event.data.json() : {};
	event.waitUntil(
		self.registration.showNotification(data.title || "MyLife²", {
			body: data.body || "",
			icon: "/icon-192.png",
			badge: "/icon-192.png",
			tag: data.tag,
			data: { url: data.url || "/" },
		}),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	const url = event.notification.data?.url || "/";
	event.waitUntil(
		self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
			const open = wins.find((w) => new URL(w.url).origin === self.location.origin);
			return open ? open.focus().then((w) => w?.navigate(url)) : self.clients.openWindow(url);
		}),
	);
});
