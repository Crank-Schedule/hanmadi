// 오프라인 캐시: 저장된 파일로 바로 열고(로밍이 약해도 즉시 실행), 새 버전은 뒤에서 한꺼번에 받는다.
// 파일을 전부 받은 뒤에만 교체하므로 옛 파일과 새 파일이 섞이지 않는다. 배포할 때 버전을 올릴 필요도 없다.
const PREFIX = 'hanmadi-';
const CACHE = PREFIX + 'v1';
const FILES = ['./', 'index.html', 'styles.css', 'data.js', 'voices.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

// 서버의 캐시 지시(10분)를 그대로 저장하면 새로고침해도 브라우저가 메모리의 옛 스크립트를 다시 쓴다
async function store(cache, f, r) {
  const type = r.headers.get('Content-Type') || '';
  await cache.put(f, new Response(await r.blob(), { headers: { 'Content-Type': type, 'Cache-Control': 'no-cache' } }));
}
async function download(mode) {
  return Promise.all(FILES.map(async (f) => {
    const r = await fetch(f, { cache: mode });
    if (!r.ok) throw new Error(f);
    return r;
  }));
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const [cache, files] = [await caches.open(CACHE), await download('reload')];
    await Promise.all(FILES.map((f, i) => store(cache, f, files[i])));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  // 같은 주소(github.io)를 쓰는 다른 앱의 캐시는 건드리지 않는다
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // 녹음 파일은 이름에 내용 표시가 붙어 바뀌지 않으므로 한 번 받으면 계속 쓴다
  if (new URL(e.request.url).pathname.includes('/voice/')) {
    e.respondWith(caches.open('hanmadivoice').then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) await c.put(e.request, r.clone());
      return r;
    }));
    return;
  }
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});

async function refresh() {
  const cache = await caches.open(CACHE);
  const fresh = await download('no-cache');
  let changed = false;
  for (let i = 0; i < FILES.length; i++) {
    const old = await cache.match(FILES[i]);
    const [a, b] = await Promise.all([old ? old.text() : '', fresh[i].clone().text()]);
    if (a !== b) changed = true;
  }
  if (changed) await Promise.all(FILES.map((f, i) => store(cache, f, fresh[i])));
  return changed;
}
self.addEventListener('message', (e) => {
  if (e.data !== 'refresh') return;
  e.waitUntil(refresh().then((changed) => { if (changed && e.source) e.source.postMessage('updated'); }).catch(() => {}));
});
