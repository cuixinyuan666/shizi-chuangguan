// 小学生识字闯关 —— Service Worker（缓存应用外壳，支持离线当 App 用）
// 发布新版本时请同步修改 CACHE 版本号，旧缓存会在 activate 时清理
const CACHE = "shizi-v2.9.0";
const SHELL = [
  "./",
  "./index.html",
  "./css/style.css",
  "./js/lessons.js",
  "./js/progress.js",
  "./js/app.js",
  "./js/math.js",
  "./js/words.js",
  "./js/math-app.js",
  "./manifest.webmanifest",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./games/hanzi-slider/index.html",
  "./games/hanzi-slider/css/style.css",
  "./games/hanzi-slider/js/data.js",
  "./games/hanzi-slider/js/game.js",
  "./games/hanzi-slider/js/progress-hook.js",
  "./games/math-games/index.html",
  "./games/math-games/game.js",
  "./games/snake/index.html",
  "./games/tetris/index.html"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  // 奖励视频/大音频是媒体文件，不缓存，直接走网络
  if (/\.(mp4|mp3|ogg|wav)(\?.*)?$/i.test(req.url)) return;
  if (/^https?:\/\//.test(req.url) && !req.url.startsWith(self.location.origin)) return;

  e.respondWith(
    caches.match(req).then(function (cached) {
      var network = fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === "basic") {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return cached; });
      return cached || network;
    })
  );
});