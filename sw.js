// Bump VERSION whenever any asset changes.
const VERSION = 'nous-shell-v0.7.0';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './src/styles.css', './src/app.js',
  ...['text', 'epistemic', 'nodes', 'contradiction', 'pipeline', 'memory', 'identity', 'store', 'report', 'external', 'adapt'].map(n => `./src/core/${n}.js`),
  './public/nous.svg', './public/icon-192.png', './public/icon-512.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('nous-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c =>
    (await c.match(e.request, { ignoreSearch: true }))
    || fetch(e.request).catch(async () => (e.request.mode === 'navigate' && await c.match('./index.html')) || Response.error())));
});
