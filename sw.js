const CACHE_NAME = 'nexuserp-v7';
const RUNTIME_CACHE = 'nexuserp-runtime-v7';

// App Shell mínimo
const CORE_ASSETS = [
  './pages/painel.html',
  './css/erp.css',
  './js/routes.js',
  './js/erp.js'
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
    ).then(() => self.clients.claim())
  );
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

  // 3. Network-First para scripts de núcleo e rotas (sempre pega a alteração na hora)
  const isCoreConfig =
    url.pathname.endsWith('/routes.js') ||
    url.pathname.endsWith('/rotas.js') ||
    url.pathname.endsWith('/erp.js') ||
    url.pathname.endsWith('/authGuard.js');

  if (isCoreConfig) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  const isStaticAsset = /\.(js|css|png|jpg|jpeg|svg|webp|woff2?|ttf)$/i.test(url.pathname);

  // 4. Demais assets estáticos (Stale-While-Revalidate)
  if (isStaticAsset) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const networkFetch = fetch(event.request)
          .then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              const clone = response.clone();
              caches.open(RUNTIME_CACHE).then((cache) => cache.put(event.request, clone));
            }
            return response;
          })
          .catch(() => cached);

        return cached || networkFetch;
      })
    );
    return;
  }

  // 5. Páginas HTML (Network-First com fallback offline)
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
        const cached = await caches.match(event.request);
        if (cached) return cached;

        return new Response('Recurso indisponível offline.', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      })
  );
});
