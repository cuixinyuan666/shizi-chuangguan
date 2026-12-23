// 小学生识字闯关 —— Service Worker（缓存应用外壳，支持离线当 App 用）
// 发布新版本时请同步修改 CACHE 版本号，旧缓存会在 activate 时清理
const CACHE = "shizi-v2.30.0";
const SHELL = [
  "./",
  "./index.html",
  "./css/style.css",
  "./css/tv.css",
  "./css/tv-legacy.css",
  "./js/platform.js",
  "./js/theme.js",
  "./js/lessons.js",
  "./js/progress.js",
  "./js/app.js",
  "./js/math.js",
  "./js/words.js",
  "./js/math-app.js",
  "./js/english.js",
  "./js/english-vocab.js",
  "./js/english-app.js",
  "./js/english-quiz.js",
  "./js/general.js",
  "./js/general-app.js",
  "./js/mixed-app.js",
  "./js/cet46-app.js",
  "./js/cet46-quiz.js",
  "./js/cet46-articles.js",
  "./js/cet46-words-data.js",
  "./js/tv-mode.js",
  "./manifest.webmanifest",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/announcer/amazing.mp3",
  "./assets/announcer/awesome.mp3",
  "./assets/announcer/excellent.mp3",
  "./assets/announcer/first_blood.mp3",
  "./assets/announcer/godlike.mp3",
  "./assets/announcer/good_job.mp3",
  "./assets/announcer/keep_going.mp3",
  "./assets/announcer/legendary.mp3",
  "./assets/announcer/nice.mp3",
  "./assets/announcer/oops.mp3",
  "./assets/announcer/perfect.mp3",
  "./assets/announcer/try_again.mp3",
  "./assets/announcer/unbelievable.mp3",
  "./assets/announcer/unstoppable.mp3",
  "./assets/announcer/victory.mp3",
  "./assets/announcer/well_done.mp3",
  "./games/hanzi-slider/index.html",
  "./games/hanzi-slider/css/style.css",
  "./games/hanzi-slider/js/data.js",
  "./games/hanzi-slider/js/game.js",
  "./games/hanzi-slider/js/progress-hook.js",
  "./games/math-games/index.html",
  "./games/math-games/game.js",
  "./games/snake/index.html",
  "./games/tetris/index.html",
  "./games/mole/index.html",
  "./games/memory/index.html",
  "./games/connect-four/index.html",
  "./games/connect-four/js/connect-four-core.js",
  "./games/connect-four/js/game.js",
  "./games/sokoban/index.html",
  "./games/sokoban/js/levels.js",
  "./games/sokoban/js/game.js",
  "./games/brick/index.html",
  "./games/game2048/index.html"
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
  // 奖励视频等大媒体文件不缓存，直接走网络；答题播报音效（assets/announcer）走离线缓存
  var isMedia = /\.(mp4|mp3|ogg|wav)(\?.*)?$/i.test(req.url);
  var isAnnouncer = req.url.indexOf("/assets/announcer/") !== -1;
  if (isMedia && !isAnnouncer) return;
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