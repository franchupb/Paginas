const CACHE_NAME = "torito-static-v10";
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
        keys.filter(key => key.startsWith("torito-") && key !== CACHE_NAME)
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

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // El HTML no se guarda en Cache Storage: así nunca se sirve una versión
  // vieja de una página autenticada. Pero tampoco forzamos cache:"no-store":
  // el navegador puede aprovechar el prefetch iniciado desde el menú y su
  // caché HTTP normal, reduciendo la espera al navegar entre módulos.
  // Firestore y Auth no se interceptan; sus SDK administran reconexión y cola.
  if (request.mode === "navigate" || request.destination === "document") {
    event.respondWith(
      fetch(request).catch(() =>
        new Response(
          "<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>TORITO · Sin conexión</title><body style=\"font:16px Arial;max-width:560px;margin:12vh auto;padding:24px;color:#222\"><h1>Sin conexión</h1><p>No se pudo abrir TORITO porque no hay conexión. Tus datos guardados en la nube no se modificaron. Volvé a conectarte y recargá la página.</p><button onclick=\"location.reload()\">Reintentar</button></body></html>",
          { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
        )
      )
    );
    return;
  }

  // Caché solo para recursos estáticos del mismo sitio. Estrategia stale-while-revalidate:
  // muestra rápido la copia disponible y actualiza en segundo plano.
  const esEstatico = /\.(?:js|css|png|jpe?g|webp|avif|svg|ico|woff2?|ttf|webmanifest)$/i.test(url.pathname);
  if (!esEstatico) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    const actualizacion = fetch(request).then(async response => {
      if (response && response.ok && response.type === "basic") {
        await cache.put(request, response.clone());
        await limitarCache(cache);
      }
      return response;
    }).catch(() => null);

    if (cached) {
      event.waitUntil(actualizacion);
      return cached;
    }
    const response = await actualizacion;
    return response || new Response("Recurso temporalmente no disponible", { status: 503 });
  })());
});
