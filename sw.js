// عامل خدمة النسخة المحمية: يخزّن واجهة التطبيق فقط، لا بيانات ولا جلسات.
const C = 'ajf-churches-secure-v17';
const ASSETS = ['.', 'index.html', 'styles.css?v=1', 'config.js?v=4', 'core.js?v=1',
  'app.js?v=15', 'manifest.webmanifest', 'version.json',
  'icon.svg', 'icon.svg', 'icon.svg',
  'icon.svg', 'icon.svg', 'icon.svg',
  'icon.svg', 'icon.svg', 'icon.svg',
  'icon.svg'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(C).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (/OneSignalSDKWorker\.js$|\/sw\.js$/.test(url.pathname)) return;
  if (url.searchParams.has('setup')) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) {
      const cl = res.clone();
      caches.open(C).then((c) => c.put(e.request, cl)).catch(() => {});
    }
    return res;
  }).catch(async () => {
    const cached = await caches.match(e.request, { ignoreSearch: true });
    if (cached) return cached;
    if (e.request.mode === 'navigate') return caches.match('index.html');
    return Response.error();
  }));
});
