// Service Worker to add COOP/COEP headers for SharedArrayBuffer support on GitHub Pages

self.addEventListener('install', (event) => {
  console.log('[SW] Installing');
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('[SW] Activating');
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // Only handle same-origin requests
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) {
    return;
  }

  // Intercept all requests and add COOP/COEP headers
  event.respondWith(
    fetch(event.request).then((response) => {
      // Clone the response to modify headers
      const newHeaders = new Headers(response.headers);
      newHeaders.set('Cross-Origin-Opener-Policy', 'same-origin');
      newHeaders.set('Cross-Origin-Embedder-Policy', 'require-corp');
      
      console.log('[SW] Added COOP/COEP to:', url.pathname);
      
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: newHeaders,
      });
    }).catch(err => {
      console.error('[SW] Fetch failed:', err);
      throw err;
    })
  );
});
