const CACHE = "eugi-private-collection-v10";
const FILES = [
  "./",
  "./index.html",
  "./styles.css",
  "./src/app.js",
  "./src/api.js",
  "./src/core.js",
  "./src/delivery.js",
  "./supabase/functions/_shared/schedule.js",
  "./supabase/functions/_shared/format.js",
  "./supabase/functions/_shared/weekly.js",
  "./assets/buddha.svg",
  "./config.js",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
];
self.addEventListener("install", (event) =>
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES))),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)),
        ),
      ),
  ),
);
// Never cache APIs, private photos or authenticated responses. Network-first shell.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    !FILES.some(
      (p) => new URL(p, self.registration.scope).pathname === url.pathname,
    )
  )
    return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((c) => c.put(event.request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((r) => r || Response.error()),
      ),
  );
});
