const CACHE_NAME = 'nexuserp-v2';
const ASSETS = [
  './pages/painel.html',
  './css/erp.css',
  './js/erp.js?v=3'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // 1. Ignora métodos diferentes de GET, APIs do Google e qualquer domínio externo
  if (
    event.request.method !== 'GET' ||
    url.hostname.includes('google.com') ||
    url.hostname.includes('googleusercontent.com') ||
    url.origin !== self.location.origin
  ) {
    return;
  }

  // 2. Nunca bloqueia páginas de impressão, validação pública ou telas de configuração
  if (
    url.pathname.includes('validacao.html') ||
    url.pathname.includes('imprimir-') ||
    url.pathname.includes('declaracao-') ||
    url.pathname.includes('config-') ||
    url.pathname.includes('modal-')
  ) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(async () => {
        // Ignora parâmetros de query (?v=123) ao buscar no cache offline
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
