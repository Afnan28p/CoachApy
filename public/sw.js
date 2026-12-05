// Service worker Coach Apy: membuat aplikasi bisa dipasang dan tetap jalan tanpa jaringan.
//  - halaman dan data: jaringan dulu, salinan tersimpan bila offline (data tidak pernah basi saat online)
//  - aset ber-hash dan gambar hero: cache dulu (isi tidak berubah untuk URL yang sama)
const VERSION = 'coach-apy-v7';
const APP = `${VERSION}-app`;
const IMAGES = `${VERSION}-img`;
const MAX_IMAGES = 400;
const SHELL = ['./', './index.html', './manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(req, fallback) {
  const cache = await caches.open(APP);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(req, { ignoreSearch: true })) ?? (fallback && (await cache.match(fallback)));
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(APP);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

/** Selalu mode CORS: respons opaque tidak bisa dipakai ekspor PNG yang membaca gambar yang sama. */
async function heroImage(req) {
  const cache = await caches.open(IMAGES);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  try {
    const res = await fetch(req.url, { mode: 'cors' });
    if (res.ok) {
      await cache.put(req.url, res.clone());
      const keys = await cache.keys();
      if (keys.length > MAX_IMAGES) await cache.delete(keys[0]);
    }
    return res;
  } catch {
    return fetch(req);
  }
}

self.addEventListener('fetch', (e) => {
  const { request: req } = e;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'wsrv.nl') return e.respondWith(heroImage(req));
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate') return e.respondWith(networkFirst(req, './index.html'));
  if (url.pathname.includes('/assets/') || url.pathname.includes('/icons/') || url.pathname.includes('/screens/') || url.pathname.includes('/map/')) return e.respondWith(cacheFirst(req));
  if (url.pathname.includes('/data/')) return e.respondWith(networkFirst(req));
});

/** Berkas yang dimuat sebelum service worker aktif tidak lewat sini, jadi halaman mengirim daftarnya. */
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'cache-urls') return;
  e.waitUntil(
    caches.open(APP).then((c) =>
      Promise.all(
        e.data.urls.map(async (u) => {
          if (await c.match(u)) return;
          const res = await fetch(u).catch(() => null);
          if (res?.ok) await c.put(u, res);
        }),
      ),
    ),
  );
});
