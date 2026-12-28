const CACHE_NAME = "torito-static-v39";
const CACHE_PREFIX = "torito-static-";
const APP_SHELL = [
  "./torito-apple-touch-icon.png",
  "./torito-pwa-icon-512.png",
  "./manifest.webmanifest"
];
const MAX_CACHE_ENTRIES = 180;

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

async function limitarCache(cache) {
  const keys = await cache.keys();
  if (keys.length > MAX_CACHE_ENTRIES) {
    await Promise.all(keys.slice(0, keys.length - MAX_CACHE_ENTRIES).map(key => cache.delete(key)));
  }
}

async function fetchActualizado(request) {
  const freshRequest = new Request(request, { cache: "no-store" });
  return fetch(freshRequest);
}

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Nunca entregar HTML antiguo desde Cache Storage ni desde la caché HTTP.
  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(
      fetchActualizado(request).catch(() =>
        new Response(
          "<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>TORITO · Sin conexión</title><body style=\"font:16px Arial;max-width:560px;margin:12vh auto;padding:24px;color:#222\"><h1>Sin conexión</h1><p>No se pudo abrir TORITO porque no hay conexión. Tus cambios locales se conservan. Volvé a conectarte y recargá la página.</p><button onclick=\"location.reload()\">Reintentar</button></body></html>",
          { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
        )
      )
    );
    return;
  }

  if (!/\\.(?:js|css|png|jpe?g|webp|avif|svg|ico|woff2?|ttf|webmanifest)$/i.test(url.pathname)) return;

  const esCodigo = /\\.(?:js|css)$/i.test(url.pathname);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (esCodigo) {
      // Código: primero red para evitar servir JS/CSS viejo tras un deploy.
      try {
        const response = await fetchActualizado(request);
        if (response && response.ok && response.type === "basic") {
          await cache.put(request, response.clone());
          await limitarCache(cache);
        }
        return response;
      } catch (error) {
        const copia = await cache.match(request);
        if (copia) return copia;
        return new Response("Código temporalmente no disponible. Revisá la conexión.", {
          status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
        });
      }
    }

    // Recursos gráficos: caché primero y actualización en segundo plano.
    const cached = await cache.match(request);
    const update = fetch(request).then(async response => {
      if (response && response.ok && response.type === "basic") {
        await cache.put(request, response.clone());
        await limitarCache(cache);
      }
      return response;
    });
    if (cached) {
      event.waitUntil(update.catch(error => console.warn("TORITO: no se pudo actualizar un recurso estático.", error)));
      return cached;
    }
    try { return await update; }
    catch (error) {
      return new Response("Recurso temporalmente no disponible.", { status: 503 });
    }
  })());
});
