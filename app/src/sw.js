const VERSION = 'posewear-development';
// The preview homepage is cached when the online workspace opens.
// The static production build supplies its own precache list.
const PRECACHE = ['theme.js','style.css','i18n.js','catalog.js','references.js','palette.js','app.js','sketch.js','command-palette.js','compare.js','zip.js','extras.js','image-providers.js','board-export.js','recipes.js','canvas.js','studio.js','history.js','favicon.svg'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('posewear-') && key !== VERSION).map(key => caches.delete(key))
  )));
});
self.addEventListener('message', event => {
  if (event.data !== 'cache-preview-home') return;
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    if (await cache.match('/') && await cache.match('/index.html')) return;
    const response = await fetch('/');
    if (response.ok && !response.redirected) {
      await Promise.all([cache.put('/', response.clone()), cache.put('/index.html', response)]);
    }
  })().catch(() => {}));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    let response;
    try { response = await fetch(request); }
    catch (error) { return await cache.match(request) || Promise.reject(error); }
    if (response.ok && response.status === 200 && !response.redirected) {
      event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
    }
    return response;
  })());
});
