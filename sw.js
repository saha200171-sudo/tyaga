// Сервис-воркер: приложение открывается и без интернета.
// Сначала сеть (чтобы обновления приходили сразу), без сети — сохранённая копия.
const VERSION = 'tyaga-v2';
const SHELL = ['./', 'index.html', 'styles.css', 'js/app.js', 'js/store.js', 'js/icons.js', 'js/visuals.js', 'js/bodymap.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'fonts/fonts.css', 'fonts/geologica-cyrillic.woff2', 'fonts/geologica-latin.woff2', 'fonts/onest-cyrillic.woff2', 'fonts/onest-latin.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const isPage = e.request.mode === 'navigate';
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => {
    // в кэш — только целые ответы и никогда HTML вместо файла
    const okType = isPage || !/text\/html/.test(r.headers.get('content-type') || '');
    if (r.ok && okType) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(isPage ? 'index.html' : e.request, copy)); }
    return r;
  }).catch(() => caches.match(isPage ? 'index.html' : e.request).then(r => r || (isPage ? caches.match('./') : Response.error()))));
});
