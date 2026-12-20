// Primero la red (así siempre tiene la última versión); si no hay internet, lo que quedó guardado.
// Los datos de la planilla no pasan por acá: van directo a Google.
const CACHE = 'serafina-app';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // no-cache: sin esto el navegador mezcla index.html nuevo con datos.js viejo (GitHub Pages deja guardar 10 min) y la pantalla se rompe.
  // Al abrir la app hay que pedir la dirección (.url): con el pedido original Chrome ignora no-cache y muestra la pantalla vieja hasta 10 min.
  e.respondWith(fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' })
    .then((r) => { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
