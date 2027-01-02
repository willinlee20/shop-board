/* 這個 Service Worker 故意「什麼都不快取」。
   存在的理由只有一個：Android 的 Chrome 要有 fetch 事件，才肯跳出
   「加到主畫面」的安裝提示。

   ⚠ 千萬不要在這裡加快取。這個儀錶板每次改版都要馬上吃到新的
      index.html / app.js / sales.js，快取起來會讓同事一直用到舊版，
      版本徽章也會一直紅的。本來瀏覽器就已經會快取 10 分鐘左右了。  */
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* 一律走網路，不攔截 */ });
