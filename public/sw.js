const CACHE_NAME = 'renote-v3.0.0';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/favicon.svg',
  '/renote_v3.ico',
  '/manifest.json',
];

// 安裝階段：快取基本應用骨架
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS);
    }).then(() => self.skipWaiting())
  );
});

// 啟動階段：清除舊快取版本
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// 攔截網路請求：支援完全離線載入
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // 略過非 GET、YouTube API、Supabase API 或 blob 音訊請求（Blob 由 IndexedDB 本機提供）
  if (
    event.request.method !== 'GET' ||
    url.protocol === 'blob:' ||
    url.hostname.includes('youtube.com') ||
    url.hostname.includes('googlevideo.com') ||
    url.hostname.includes('supabase.co')
  ) {
    return;
  }

  // 本機開發環境 (localhost) 永遠直連最新伺服器，避免舊快取蓋掉剛修改的畫面與名稱
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
    return;
  }

  // 網路優先策略 (Network-First)：有網路時永遠拿最新版，斷網時才自動退回離線快取
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          url.origin === self.location.origin
        ) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        return caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.headers.get('accept')?.includes('text/html')) {
            return caches.match('/index.html');
          }
        });
      })
  );
});
