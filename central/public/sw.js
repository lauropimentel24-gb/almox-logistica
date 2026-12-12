const version = 'almox-v2.1';
const files = ['/', '/icon.svg', '/app.webmanifest', '/style.css', '/app.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(version).then((c) => c.addAll(files))));
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((a) =>
        Promise.all(a.filter((k) => k.startsWith('almox-') && k !== version).map((k) => caches.delete(k))),
      ),
  ),
);
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.origin === self.location.origin && files.includes(u.pathname))
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
