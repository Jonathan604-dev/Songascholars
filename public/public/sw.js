// Lets students open the pages they used before without internet.
// Only keeps the empty page and its program files. Lessons and personal data are not kept here:
// they stay in the browser database, which is emptied when the student signs out.
const PAGES = "songa-pages-v1";
const FILES = "songa-files-v1";
const OFFLINE_PAGE = "/offline.html";
const MAX_FILES = 500;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((cache) => cache.add(OFFLINE_PAGE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith("songa-") && name !== PAGES && name !== FILES)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function keepFile(request, response) {
  const cache = await caches.open(FILES);
  await cache.put(request, response);
  const keys = await cache.keys();
  // Files of older versions of the website go first.
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_FILES)).map((key) => cache.delete(key)));
}

async function page(request, path) {
  try {
    const response = await fetch(request);
    if (path.startsWith("/applicant") && response.ok && !response.redirected) {
      const copy = response.clone();
      const cache = await caches.open(PAGES);
      await cache.put(path, copy);
    }
    return response;
  } catch {
    const cache = await caches.open(PAGES);
    return (await cache.match(path)) || (await cache.match(OFFLINE_PAGE)) || Response.error();
  }
}

async function file(event) {
  const saved = await caches.match(event.request);
  if (saved) return saved;
  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(keepFile(event.request, response.clone()));
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") event.respondWith(page(request, url.pathname));
  // These files never change: a new version gets a new name.
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(file(event));
});
