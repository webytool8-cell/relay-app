/**
 * Lets CaseHub open without a connection. Caches the app's code only: client
 * data is kept by the app itself and /api is never cached.
 */
const CACHE = "casehub-app";
const EXTRAS = ["/manifest.webmanifest", "/icon-192.png"];
const NETWORK_WAIT = 3000;

/** Saves a page and every file it needs; the page goes last, so it's all or nothing. */
async function storePage(response) {
  const html = await response.clone().text();
  const files = new Set([...EXTRAS, ...(html.match(/\/_next\/static\/[^"'\\\s)]+/g) ?? [])]);
  const cache = await caches.open(CACHE);
  await Promise.all([...files].map(async (file) => (await cache.match(file)) ?? cache.add(file)));
  await cache.put("/", response);
  // Clear out files left over from earlier versions.
  for (const request of await cache.keys()) {
    const { pathname, search } = new URL(request.url);
    if (pathname !== "/" && !files.has(pathname + search)) await cache.delete(request);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    fetch("/", { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("App unavailable");
        return storePage(response);
      })
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

async function openPage(event) {
  const cached = await caches.match("/");
  const network = fetch(event.request).then((response) => {
    if (response.ok && !response.redirected) event.waitUntil(storePage(response.clone()).catch(() => {}));
    return response;
  });
  if (!cached) return network;
  event.waitUntil(network.catch(() => {}));
  const slow = new Promise((resolve) => setTimeout(resolve, NETWORK_WAIT, cached));
  return Promise.race([network.then((r) => (r.ok ? r : cached)).catch(() => cached), slow]);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    if (url.pathname === "/") event.respondWith(openPage(event));
  } else {
    event.respondWith(caches.match(request).then((cached) => cached ?? fetch(request)));
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window" })
      .then(([open]) => (open ? open.focus() : self.clients.openWindow("/#/calendar?view=due"))),
  );
});
