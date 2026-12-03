const CACHE_NAME = 'nexuserp-v3';
const RUNTIME_CACHE = 'nexuserp-runtime-v3';

// App Shell mínimo (pré-carregado apenas o essencial)
const CORE_ASSETS = [
  './pages/painel.html',
  './css/erp.css',
  './js/erp.js?v=3'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  const cachesAtivos = [CACHE_NAME, RUNTIME_CACHE];
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => !cachesAtivos.includes(key)).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // 1. Ignora métodos diferentes de GET, APIs do Google e domínios externos
  if (
    event.request.method !== 'GET' ||
    url.hostname.includes('google.com') ||
    url.hostname.includes('googleusercontent.com') ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // 2. Bypass total: telas críticas, impressão, validação pública e configurações
  if (
    url.pathname.includes('validacao.html') ||
    url.pathname.includes('public-') ||
    url.pathname.includes('imprimir-') ||
    url.pathname.includes('config-') ||
    url.pathname.includes('sys-') ||
    url.pathname.includes('modal-')
  ) {
    return;
  }

  const isStaticAsset = /\.(js|css|png|jpg|jpeg|svg|webp|woff2?|ttf)$/i.test(url.pathname);

  // 3. Lazy Loading de JS/CSS/Imagens (Stale-While-Revalidate)
  // Entrega imediato do cache se já visitado, e atualiza em segundo plano
  if (isStaticAsset) {
    event.respondWith(
      caches.open(RUNTIME_CACHE).then(async (cache) => {
        const cached = await cache.match(event.request, { ignoreSearch: true });

        const networkFetch = fetch(event.request)
          .then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              cache.put(event.request, response.clone());
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
    return;
  }

  // 4. Lazy Loading de Páginas HTML (Network-First com fallback offline)
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(RUNTIME_CACHE).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(event.request, { ignoreSearch: true });
        if (cached) return cached;

        return new Response('Recurso indisponível offline.', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      })
  );
});
