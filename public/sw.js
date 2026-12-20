// FORGE service worker — PWA shell cache + offline fallback + push notifications.
// Hand-rolled (sem Serwist/Workbox) pra não adicionar deps.
//
// Estratégias:
//   - Navegação (document): network-first, timeout 3s, fallback pro cache, último recurso /offline
//   - Estáticos do Next (/_next/static/*): cache-first
//   - Imagens do app (/icons, /assets, /next-image): stale-while-revalidate
//   - API/server actions (/api/*, _rsc params): never cache
//   - Push notifications: mostra via showNotification; clique abre a URL

const SW_VERSION = "v1-2026-12-20";
const STATIC_CACHE = `forge-static-${SW_VERSION}`;
const RUNTIME_CACHE = `forge-runtime-${SW_VERSION}`;
const IMAGE_CACHE = `forge-images-${SW_VERSION}`;

const OFFLINE_URL = "/offline";
const PRECACHE = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/assets/forge-logo.svg",
];

// ─── Install: precache do shell mínimo ─────────────────────────────
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

// ─── Activate: limpa caches de versões antigas ─────────────────────
self.addEventListener("activate", (event) => {
  const keep = new Set([STATIC_CACHE, RUNTIME_CACHE, IMAGE_CACHE]);
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k.startsWith("forge-") && !keep.has(k)).map((k) => caches.delete(k))),
    ).then(() => self.clients.claim()),
  );
});

// ─── Fetch: roteamento por tipo de requisição ──────────────────────
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Nunca interfere em outra origem (Clerk, S3, Strava, OpenRouter, etc.)
  if (url.origin !== self.location.origin) return;

  // Nunca cacheia API nem server actions nem data fetches do RSC
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.startsWith("/_next/data/") ||
    url.search.includes("_rsc=") ||
    req.headers.get("accept")?.includes("text/x-component")
  ) return;

  // Navegação (páginas HTML): network-first com fallback offline
  if (req.mode === "navigate" || (req.destination === "" && req.headers.get("accept")?.includes("text/html"))) {
    event.respondWith(networkFirstNavigation(req));
    return;
  }

  // Imagens (ícones, assets do site, otimizadas pelo Next): stale-while-revalidate
  if (req.destination === "image" || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/assets/")) {
    event.respondWith(staleWhileRevalidate(req, IMAGE_CACHE));
    return;
  }

  // Estáticos do Next (JS/CSS/fonts): cache-first com atualização em background
  if (url.pathname.startsWith("/_next/static/") || req.destination === "script" || req.destination === "style" || req.destination === "font") {
    event.respondWith(cacheFirst(req, STATIC_CACHE));
    return;
  }

  // Fallback: network only (sem cache)
});

async function networkFirstNavigation(req) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const net = await Promise.race([
      fetch(req),
      new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 3000)),
    ]);
    if (net && net.status === 200 && net.type === "basic") {
      cache.put(req, net.clone()).catch(() => {});
    }
    return net;
  } catch {
    const cached = await cache.match(req);
    if (cached) return cached;
    const offline = await caches.match(OFFLINE_URL);
    return offline ?? Response.error();
  }
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const net = await fetch(req);
    if (net && net.status === 200) cache.put(req, net.clone()).catch(() => {});
    return net;
  } catch {
    return cached ?? Response.error();
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fetchPromise = fetch(req)
    .then((net) => {
      if (net && net.status === 200) cache.put(req, net.clone()).catch(() => {});
      return net;
    })
    .catch(() => null);
  return cached ?? (await fetchPromise) ?? Response.error();
}

// ─── Push notifications ─────────────────────────────────────────────
self.addEventListener("push", (event) => {
  const data = (() => {
    try { return event.data ? event.data.json() : {}; } catch { return { body: event.data?.text() ?? "" }; }
  })();
  const title = data.title || "FORGE";
  const options = {
    body: data.body || "",
    icon: data.icon || "/icons/icon-192.png",
    badge: data.badge || "/icons/icon-96.png",
    data: { url: data.url || "/aluno", id: data.id ?? null },
    tag: data.tag || undefined, // tag colapsa notificações da mesma categoria
    requireInteraction: data.requireInteraction === true,
    silent: data.silent === true,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/aluno";
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    // Reusa aba aberta se bater com a origem
    for (const client of all) {
      const clientUrl = new URL(client.url);
      if (clientUrl.origin === self.location.origin) {
        await client.focus();
        if (client.url !== target) await client.navigate(target).catch(() => {});
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});

// Mensagem do cliente pra aplicar update imediato (skipWaiting on-demand)
self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});
