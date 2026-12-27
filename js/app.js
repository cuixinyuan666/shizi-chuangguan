/* =========================================================
   小学生识字闯关 —— 课文版主逻辑
   课文阅读 / 点字发音 / 每课测试 / 奖励 / 复习策略
   ========================================================= */
(function () {
  "use strict";

  // ---------- 配置 ----------
  // 奖励视频池：3 支离线原创竖屏短片保底 + 6 支高赞联网热门儿童竖屏短视频（抖音）。
  // 每轮随机一个未看过的；联网视频加载失败/超时会自动切下一支，并优先回退到离线短片。
  var REWARD_VIDEOS = [
    { name: "小黄龙·泡泡乐园（离线竖屏 20秒）", url: "videos/reward_dragon.mp4", offline: true },
    { name: "粉粉猪·彩虹雨（离线竖屏 20秒）", url: "videos/reward_pig.mp4", offline: true },
    { name: "小狗巡逻队·出发啦（离线竖屏 20秒）", url: "videos/reward_puppy.mp4", offline: true },
    { name: "奶龙·搞笑小剧场（抖音 16.3万赞 · 竖屏）", url: "https://aweme.snssdk.com/aweme/v1/play/?video_id=v0200fg10000cuvb5p7og65pfj05m640&ratio=720p&line=0", online: true, likes: 163008 },
    { name: "奶龙·可爱日常（抖音 3.0万赞 · 竖屏）", url: "https://aweme.snssdk.com/aweme/v1/play/?video_id=v2700fgi0000d8ta0anog65hk679keig&ratio=720p&line=0", online: true, likes: 29570 },
    { name: "小猪佩奇·水滑梯（抖音 9千赞 · 竖屏）", url: "https://aweme.snssdk.com/aweme/v1/play/?video_id=v1e00fgi0000d9h9s5nog65smt72cgmg&ratio=720p&line=0", online: true, likes: 9035 },
    { name: "汪汪队·救援小故事（抖音 4.0万赞 · 竖屏）", url: "https://aweme.snssdk.com/aweme/v1/play/?video_id=v1e00fgi0000d5a7oivog65mb6a3skf0&ratio=720p&line=0", online: true, likes: 39685 },
    { name: "宝宝巴士·早教儿歌（抖音 4.1万赞 · 竖屏）", url: "https://aweme.snssdk.com/aweme/v1/play/?video_id=v2800fgi0000dch3f1nog65tkvd01n10&ratio=720p&line=0", online: true, likes: 40933 },
    { name: "奶龙与小七·搞笑合集（抖音 1.8万赞 · 竖屏）", url: "https://aweme.snssdk.com/aweme/v1/play/?video_id=v0200fg10000cb8aiijc77udvagq86dg&ratio=720p&line=0", online: true, likes: 18154 }
  ];
  var DEFAULT_REWARD_VIDEO = REWARD_VIDEOS[0].url;
  var BUILTIN_OFFLINE_URLS = REWARD_VIDEOS.filter(function (v) { return v.offline; }).map(function (v) { return v.url; });
  // 电视版专用联网视频池：兔小贝儿歌/故事（国内 CDN 直链 mp4，1280x720 横屏）。
  // 乐视 X4-65T 等老电视的 OMX.MS.AVC.Decoder 硬解上限为 1920x1080（高度不能超过 1080），
  // 抖音 720x1280 竖屏视频在电视上只能出声音、画面黑屏；这里统一使用高度 720 的联网资源。
  var TV_REWARD_VIDEOS = [
    { name: "儿歌·采蘑菇的小姑娘（兔小贝 · 联网）", url: "https://resource-cdn.tuxiaobei.com/video/fa/a0/faa0590e6b3a066a085f8e593b5314b0.mp4", online: true },
    { name: "儿歌·虫儿飞（兔小贝 · 联网）", url: "https://resource-cdn.tuxiaobei.com/video/d3/38/d338ff66f203edc8aae959717ff54a64.mp4", online: true },
    { name: "儿歌·捉泥鳅（兔小贝 · 联网）", url: "https://resource-cdn.tuxiaobei.com/video/79/cd/79cd35195baba2ab1ed67f34978c1f08.mp4", online: true },
    { name: "儿歌·乖乖吃饭歌（兔小贝 · 联网）", url: "https://resource-cdn.tuxiaobei.com/video/6d/c1/6dc1c72f19baf008c9ef56ece9ed31e4.mp4", online: true },
    { name: "动画·三只小猪（兔小贝 · 联网）", url: "https://resource-cdn.tuxiaobei.com/video/lpo7QQa2sjia2eHIA25lsinm4b96.mp4", online: true },
    { name: "儿歌·两只小鹦鹉（兔小贝 · 联网）", url: "https://resource-cdn.tuxiaobei.com/video/90/17/9017a1457fea7a3d086e72b0b4645e7e.mp4", online: true },
    { name: "儿歌·保护眼睛手册（兔小贝 · 联网）", url: "https://resource-cdn.tuxiaobei.com/video/85/a9/85a9f3f163750579af61dd34a7e91dc8.mp4", online: true },
    { name: "儿歌·刷牙呀（兔小贝 · 联网）", url: "https://resource-cdn.tuxiaobei.com/video/lpqyex8P7cpayZVDoeUewVPT91Av.mp4", online: true },
    { name: "动画·认识时钟（兔小贝 · 联网）", url: "https://resource-cdn.tuxiaobei.com/video/ljDJUmCRpjZ7j4wGaQQMoV1Goruc.mp4", online: true }
  ];
  function isTvEdition() {
    try { return !!(window.__TV_EDITION__ || (document.body && document.body.classList.contains("tv-mode"))); } catch (e) { return false; }
  }
  function isBuiltinOfflineVideo(url) { return !!url && BUILTIN_OFFLINE_URLS.indexOf(url) >= 0; }
  function isCustomRewardUrl(url) { return !!url && url !== DEFAULT_REWARD_VIDEO && !isBuiltinOfflineVideo(url); }
  // 安卓旧版 WebView（Android 6 及以下）无法让原生播放器直接播放 Capacitor 的 https://localhost 虚拟地址，
  // 主 Activity 会启动仅监听 127.0.0.1 的本地媒体服务，这里把内置 videos/ 地址映射到该回环地址。
  function resolveRewardVideoUrl(url) {
    try {
      if (window.ShiziMedia && typeof window.ShiziMedia.videoBaseUrl === "function" && /^videos\//.test(url)) {
        var base = window.ShiziMedia.videoBaseUrl();
        if (base) return base + url;
      }
    } catch (e) {}
    return url;
  }
  var REWARD_TIMEOUT = 12000;
  var QUIZ_COUNT = 10;

  // 内置游戏清单（随 APP 打包，可离线玩）
  var GAMES = [
    { id: "hanzi-slider", name: "汉字抽抽乐", icon: "🧩", desc: "拖偏旁组汉字，带拼音", path: "games/hanzi-slider/index.html" },
    { id: "hanzi-study", name: "识字小达人", icon: "✏️", desc: "听音识字、笔顺书写、古诗数学", path: "games/hanzi-study/index.html" },
    { id: "math-games", name: "趣味数学", icon: "🎮", desc: "比大小、加法、数一数、找不同", path: "games/math-games/index.html" },
    { id: "snake", name: "贪吃蛇", icon: "🐍", desc: "全屏畅玩，滑动屏幕控制方向", path: "games/snake/index.html" },
    { id: "tetris", name: "俄罗斯方块", icon: "🧱", desc: "全屏触控，大按钮轻松摆放", path: "games/tetris/index.html" },
    { id: "mole", name: "欢乐打地鼠", icon: "🐹", desc: "眼疾手快，45 秒敲地鼠挑战", path: "games/mole/index.html", resume: false },
    { id: "memory", name: "记忆翻牌", icon: "🃏", desc: "翻开卡片找相同，锻炼记忆力", path: "games/memory/index.html" },
    { id: "connect-four", name: "四子棋", icon: "🔴", desc: "红黄轮流落子，连成四子获胜", path: "games/connect-four/index.html" },
    { id: "sokoban", name: "推箱子", icon: "📦", desc: "100 关经典益智，把箱子推到目标点", path: "games/sokoban/index.html" },
    { id: "pacman", name: "吃豆人", icon: "🟡", desc: "经典迷宫吃豆，躲开幽灵闯 12 关", path: "games/pacman/index.html" },
    { id: "tower-game", name: "盖楼大挑战", icon: "🏢", desc: "看准时机按 OK，一块块盖起摩天大楼", path: "games/tower-game/index.html" },
    { id: "doodle-jump", name: "涂鸦跳跳乐", icon: "🐸", desc: "左右移动踩平台，越跳越高", path: "games/doodle-jump/index.html" },
    { id: "jump-jump", name: "跳一跳", icon: "🐇", desc: "按住 OK 蓄力，松开起跳，落准方块中心加分", path: "games/jump-jump/index.html" },
    { id: "brick", name: "弹球打砖块", icon: "🏓", desc: "遥控器左右移动挡板，弹球击碎砖块", path: "games/brick/index.html" },
    { id: "game2048", name: "数字叠叠乐", icon: "🔢", desc: "滑动合并数字，挑战 2048", path: "games/game2048/index.html" }
  ];

  // 发音源：有道快但约 1/4 的字返回 500；换一套参数再覆盖一部分；百度作为主兜底
  // 注意：页面必须带 <meta name="referrer" content="no-referrer">，否则百度 gettts 带 Referer 会返回空 HTML
  var TTS_SOURCES = [
    function (t) { return "https://dict.youdao.com/dictvoice?audio=" + encodeURIComponent(t) + "&type=2&le=zh"; },
    function (t) { return "https://dict.youdao.com/dictvoice?audio=" + encodeURIComponent(t) + "&type=1&le=zh"; },
    function (t) { return "https://fanyi.baidu.com/gettts?lan=zh&text=" + encodeURIComponent(t) + "&spd=3&source=web"; }
  ];
  // 英语发音源：有道美音 / 英音 + 百度英文兜底
  var TTS_SOURCES_EN = [
    function (t) { return "https://dict.youdao.com/dictvoice?audio=" + encodeURIComponent(t) + "&type=2"; },
    function (t) { return "https://dict.youdao.com/dictvoice?audio=" + encodeURIComponent(t) + "&type=1"; },
    function (t) { return "https://fanyi.baidu.com/gettts?lan=en&text=" + encodeURIComponent(t) + "&spd=3&source=web"; }
  ];

  // ---------- 状态 ----------
  var state = {
    screen: "home",
    term: "上",
    soundOn: true,
    rewardSrc: DEFAULT_REWARD_VIDEO,
    currentLesson: null,
    quizWords: [],
    quizIdx: 0,
    quizFirstTry: 0,
    quizMissed: false,
    quizResolved: false,
    quizLessonId: null,
    quizIsReview: false,
    quizCombo: 0,
    quizSessionCorrect: 0,
    rewardReturn: null
  };

  var $ = function (id) { return document.getElementById(id); };
  var SCREENS = ["home", "list", "reader", "quiz", "summary", "review", "reward", "math", "english", "general", "cet46", "wrongBook", "mixed", "mixed-result", "adventure", "math-adventure"];
  var NAV_MAP = { home: "navHome", list: "navList", reader: "navList", quiz: "navList", summary: "navList", review: "navHome", math: "navMath", english: "navEnglish", general: "navGeneral", adventure: "navList", "math-adventure": "navMath" };
  var quizAdvanceTimer = null, quizWrongTimer = null;
  function clearQuizTimers() {
    if (quizAdvanceTimer) { clearTimeout(quizAdvanceTimer); quizAdvanceTimer = null; }
    if (quizWrongTimer) { clearTimeout(quizWrongTimer); quizWrongTimer = null; }
  }
  /* ---------- 游戏 iframe 统一卸载 / 静音 ----------
     只把 #rewardGameWrap 隐藏而不清空 iframe.src 时，游戏文档仍在后台运行：
     识字小达人的循环背景音、各游戏 AudioContext 的振荡器与 setInterval 循环都会继续响。
     这里在卸载前主动暂停媒体、关闭收集到的 AudioContext，再置 about:blank 彻底销毁文档。 */
  var gameAudioContexts = [];
  function hookGameAudio(win) {
    if (!win || win.__shiziAudioHooked) return;
    win.__shiziAudioHooked = true;
    ["AudioContext", "webkitAudioContext"].forEach(function (name) {
      var Orig = win[name];
      if (typeof Orig !== "function" || Orig.__shiziWrapped) return;
      var Wrapped = function () {
        var inst = new Orig();
        try { gameAudioContexts.push(inst); } catch (e) {}
        return inst;
      };
      Wrapped.__shiziWrapped = true;
      Wrapped.prototype = Orig.prototype;
      try { win[name] = Wrapped; } catch (e) {}
    });
    // 文档被卸载（含 iframe.src 切换）时再做一次兜底静音，老 WebView 尤其需要
    try {
      win.addEventListener("pagehide", function () {
        try {
          var media = win.document.querySelectorAll("audio, video");
          for (var i = 0; i < media.length; i++) { try { media[i].pause(); } catch (e) {} }
          gameAudioContexts.forEach(function (c) { try { c.close(); } catch (e) {} });
          if (win.speechSynthesis) win.speechSynthesis.cancel();
        } catch (e2) {}
      });
    } catch (e3) {}
  }
  function unloadGameFrame() {
    var frame = $("gameFrame");
    if (!frame) return;
    var src = "";
    try { src = frame.getAttribute("src") || ""; } catch (e) {}
    try {
      var win = frame.contentWindow, cdoc = frame.contentDocument;
      if (win && cdoc && src && src !== "about:blank") {
        try {
          var media = cdoc.querySelectorAll("audio, video");
          for (var i = 0; i < media.length; i++) {
            try { media[i].pause(); media[i].currentTime = 0; } catch (e) {}
          }
        } catch (e1) {}
        try { if (win.speechSynthesis) win.speechSynthesis.cancel(); } catch (e2) {}
        try { if (win.__shiziGameSuspend) win.__shiziGameSuspend(); } catch (e3) {}
        gameAudioContexts.forEach(function (c) { try { c.suspend(); c.close(); } catch (e) {} });
      }
    } catch (e4) {}
    gameAudioContexts = [];
    try { frame.src = "about:blank"; } catch (e5) {}
    var wrap = $("rewardGameWrap");
    if (wrap) wrap.classList.add("hidden");
  }

  function showScreen(name) {
    if (name !== state.screen) { try { cancelKidReward(); } catch (e) {} }
    state.screen = name;
    // 奖励视频 / 游戏界面自动暂停背景音乐，离开奖励页后自动恢复
    if (window.Bgm && window.Bgm.setSuppressed) { try { window.Bgm.setSuppressed("reward", name === "reward"); } catch (e) {} }
    if (name !== "reader" && readingLesson) stopReading();
    if (name !== "quiz") { clearQuizTimers(); stopAnnouncer(); }
    if (name !== "reward") stopUsageTicker();
    if (name !== "reward") {
      var rvEl = $("rewardVideo");
      if (rvEl && !rvEl.paused) { try { rvEl.pause(); } catch (e) {} }
      unloadGameFrame(); // 离开奖励页时，游戏 iframe 必须一起销毁
    }
    if (name !== "math" && window.MathApp && window.MathApp.leave) window.MathApp.leave();
    if (name !== "english" && window.EnglishApp && window.EnglishApp.leave) window.EnglishApp.leave();
    if (name !== "general" && window.GeneralApp && window.GeneralApp.leave) window.GeneralApp.leave();
    if (name !== "cet46" && window.Cet46App && window.Cet46App.leave) window.Cet46App.leave();
    if (name !== "adventure" && window.AdventureApp && window.AdventureApp.leave) {
      // 奖励选择页优先级最高：冒险岛关卡进行中被奖励打断时暂停保留进度，奖励结束后可原题恢复
      var pausedAdv = false;
      if (name === "reward" && window.AdventureApp.pauseForReward) {
        try { pausedAdv = window.AdventureApp.pauseForReward(); } catch (eP1) { pausedAdv = false; }
      }
      if (!pausedAdv) window.AdventureApp.leave();
    }
    if (name !== "math-adventure" && window.MathAdventureApp && window.MathAdventureApp.leave) {
      var pausedMathAdv = false;
      if (name === "reward" && window.MathAdventureApp.pauseForReward) {
        try { pausedMathAdv = window.MathAdventureApp.pauseForReward(); } catch (eP2) { pausedMathAdv = false; }
      }
      if (!pausedMathAdv) window.MathAdventureApp.leave();
    }
    document.body.classList.toggle("cet46-mode", name === "cet46");
    // v2.37：阅读 / 答题沉浸模式（隐藏底部导航，保留页面内返回/退出按钮）
    document.body.classList.toggle("immersive-mode", name === "reader" || name === "quiz");
    SCREENS.forEach(function (s) {
      var el = $(s + "-screen");
      if (el) el.classList.toggle("active", s === name);
    });
    // 同步底部导航高亮
    var navId = NAV_MAP[name];
    if (navId) {
      ["navHome", "navList", "navEnglish", "navMath", "navGeneral", "navReview"].forEach(function (id) {
        var el = $(id);
        if (el) el.classList.toggle("active", id === navId);
      });
    }
    if (window.ParentGate && window.ParentGate.onScreenChange) {
      try { window.ParentGate.onScreenChange(name); } catch (e) {}
    }
    if (name === "adventure" && window.AdventureApp && window.AdventureApp.resumeAfterReward) {
      try { window.AdventureApp.resumeAfterReward(); } catch (eR1) {}
    }
    if (name === "math-adventure" && window.MathAdventureApp && window.MathAdventureApp.resumeAfterReward) {
      try { window.MathAdventureApp.resumeAfterReward(); } catch (eR2) {}
    }
    if (window.CardCollection && window.CardCollection.onScreenChange) {
      try { window.CardCollection.onScreenChange(name); } catch (eC) {}
    }
  }

  // ---------- 工具 ----------
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function repeat(s, n) { var o = ""; for (var i = 0; i < n; i++) o += s; return o; }
  function isHan(ch) { return ch && '\u4e00' <= ch && ch <= '\u9fff'; }
  function findLesson(id) {
    for (var i = 0; i < window.LESSONS.length; i++) if (window.LESSONS[i].id === id) return window.LESSONS[i];
    return null;
  }
  // 收集课文里所有 (字,拼音)，去重按字（结果缓存在 lesson 上，避免重复遍历）
  function lessonChars(lesson) {
    if (lesson.__chars) return lesson.__chars;
    var map = {};
    lesson.paras.forEach(function (para) {
      para.forEach(function (item) {
        if (item[1]) { if (!map[item[0]]) map[item[0]] = item[1]; }
      });
    });
    lesson.__chars = map;
    return map; // {字:拼音}
  }

  // 全量拼音索引：只在首次使用时遍历一遍全部课文
  // any: {字: 首个拼音}；list: 去重后的全部拼音（作答选项池）
  var pyIndex = null;
  function getPinyinIndex() {
    if (pyIndex) return pyIndex;
    var any = {}, list = [], seen = {};
    window.LESSONS.forEach(function (l) {
      var m = lessonChars(l);
      Object.keys(m).forEach(function (ch) {
        var py = m[ch];
        if (!any[ch]) any[ch] = py;
        if (!seen[py]) { seen[py] = true; list.push(py); }
      });
    });
    pyIndex = { any: any, list: list };
    return pyIndex;
  }

  // ---------- 发音：多源自动切换 + 预加载无缝衔接 + 超时重试 + 系统 TTS 兜底 ----------
  var activeAudios = [];
  var activeLoaders = [];
  var ttsToken = 0;
  var speakSeq = 0;
  var systemSpeakActive = false;
  var systemSpeakToken = 0;
  var TTS_PREF_KEY = "shizi_tts_pref_v1";
  var ttsPref = {};
  try {
    var savedPref = localStorage.getItem(TTS_PREF_KEY);
    if (savedPref) {
      var parsedPref = JSON.parse(savedPref);
      if (parsedPref && typeof parsedPref === "object") ttsPref = parsedPref;
    }
  } catch (e) { ttsPref = {}; }
  function saveTtsPref() {
    try { localStorage.setItem(TTS_PREF_KEY, JSON.stringify(ttsPref)); } catch (e) {}
  }
  var TTS_TIMEOUT = 3500;

  // ---------- 已加载音频本地缓存（Android APP 端） ----------
  // 网页端受第三方接口 CORS 限制无法读取音频字节；APP 端用 CapacitorHttp 原生请求下载音频并存入 IndexedDB，
  // 同一个字/词语第二次点击直接本地播放，不依赖网络。网页端仍走原来的多源网络加载 + 系统 TTS 兜底。
  var AUDIO_DB_NAME = "shizi_audio_cache_v1";
  var AUDIO_STORE = "audio";
  var audioDbPromise = null;
  var blobUrlCache = {};
  var cachePending = {};

  function audioCacheAvailable() {
    var cap = window.Capacitor;
    return !!(window.indexedDB && cap && cap.Plugins && cap.Plugins.CapacitorHttp &&
      typeof cap.Plugins.CapacitorHttp.get === "function");
  }
  function openAudioDb() {
    if (!window.indexedDB) return Promise.reject(new Error("no indexedDB"));
    if (audioDbPromise) return audioDbPromise;
    audioDbPromise = new Promise(function (resolve, reject) {
      try {
        var req = window.indexedDB.open(AUDIO_DB_NAME, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(AUDIO_STORE)) db.createObjectStore(AUDIO_STORE, { keyPath: "text" });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error("db error")); };
      } catch (e) { reject(e); }
    });
    return audioDbPromise;
  }
  function readCachedAudio(text) {
    return openAudioDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(AUDIO_STORE, "readonly");
          var req = tx.objectStore(AUDIO_STORE).get(text);
          req.onsuccess = function () { resolve(req.result && req.result.blob ? req.result.blob : null); };
          req.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }
  function writeCachedAudio(text, blob) {
    if (!blob || blob.size < 200) return;
    openAudioDb().then(function (db) {
      try {
        var tx = db.transaction(AUDIO_STORE, "readwrite");
        tx.objectStore(AUDIO_STORE).put({ text: text, blob: blob, ts: Date.now() });
      } catch (e) {}
    }).catch(function () {});
  }
  function removeCachedAudio(text) {
    openAudioDb().then(function (db) {
      try {
        var tx = db.transaction(AUDIO_STORE, "readwrite");
        tx.objectStore(AUDIO_STORE).delete(text);
      } catch (e) {}
    }).catch(function () {});
  }
  function base64ToBlob(b64, mime) {
    var bin = atob(b64);
    var len = bin.length;
    var arr = new Uint8Array(len);
    for (var i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime || "audio/mpeg" });
  }
  // 网络播放成功后，用原生 HTTP 再取一份存本地（后台进行，不影响当前播放）
  function cacheAudioNative(text, si, sources, cacheKey) {
    cacheKey = cacheKey || text;
    if (!audioCacheAvailable() || cachePending[cacheKey] || blobUrlCache[cacheKey]) return;
    cachePending[cacheKey] = true;
    try {
      var http = window.Capacitor.Plugins.CapacitorHttp;
      var url = (sources || TTS_SOURCES)[si](text);
      var p = http.get({ url: url, responseType: "arraybuffer", connectTimeout: 5000, readTimeout: 8000 });
      if (!p || typeof p.then !== "function") { delete cachePending[text]; return; }
      p.then(function (res) {
        delete cachePending[cacheKey];
        if (!res || res.status !== 200 || typeof res.data !== "string" || res.data.length < 200) return;
        var mime = "audio/mpeg";
        if (res.headers) {
          for (var k in res.headers) {
            if (k && k.toLowerCase() === "content-type") { mime = res.headers[k] || mime; break; }
          }
        }
        try { writeCachedAudio(cacheKey, base64ToBlob(res.data, mime)); } catch (e) {}
      }).catch(function () { delete cachePending[cacheKey]; });
    } catch (e) { delete cachePending[cacheKey]; }
  }

  function stopActive() {
    activeAudios.forEach(function (a) { try { a.pause(); } catch (e) {} });
    activeAudios = [];
    activeLoaders.slice().forEach(function (l) { l.cancel(); });
    activeLoaders = [];
  }
  function stopSpeaking() {
    speakSeq++;
    ttsToken++;
    systemSpeakToken++;
    systemSpeakActive = false;
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    stopActive();
    stopAnnouncer();
  }
  // 取消尚未触发的激励俏皮话语音（避免延迟到下一题自动发音时突然插话）
  function cancelPendingCheer() {
    try { if (window.ParentGate && window.ParentGate.cancelCheer) window.ParentGate.cancelCheer(); } catch (e) {}
  }
  // 进入带自动发音的题目/手动读题前调用：清掉可能残留的鼓励语音、激励计时器和小朋友表扬语音
  function stopEncouragementAudio() {
    cancelPendingCheer();
    stopAnnouncer();
    try { if (window.KidReward && window.KidReward.cancel) window.KidReward.cancel(); } catch (e) {}
  }
  window.stopEncouragementAudio = stopEncouragementAudio;

  // 系统自带 TTS（最后兜底，不依赖网络）；lang 用于中/英文切换
  function systemSpeak(text, onDone, onFail, lang) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { if (onFail) onFail(); return; }
    var sysId = ++systemSpeakToken;
    try {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = lang || "zh-CN";
      if (u.lang.indexOf("en") === 0 && window.speechSynthesis.getVoices) {
        var vs = window.speechSynthesis.getVoices() || [];
        for (var i = 0; i < vs.length; i++) {
          if (vs[i] && /^en[-_]/i.test(vs[i].lang || "")) { u.voice = vs[i]; u.lang = vs[i].lang; break; }
        }
      }
      systemSpeakActive = true;
      u.onend = function () { if (sysId === systemSpeakToken) systemSpeakActive = false; if (onDone) onDone(); };
      u.onerror = function () { if (sysId === systemSpeakToken) systemSpeakActive = false; if (onFail) onFail(); };
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch (e) { if (sysId === systemSpeakToken) systemSpeakActive = false; if (onFail) onFail(); }
  }

  // 预加载一段文本的音频（只下载缓冲、不播放）：自动按源切换
  // options: { sources, prefKey, cacheKey }，用于中文/英文共用同一套加载与缓存逻辑
  function loadAudio(text, token, options) {
    var sources = (options && options.sources) || TTS_SOURCES;
    var prefKey = (options && options.prefKey) || text;
    var cacheKey = (options && options.cacheKey) || text;
    var idx = ttsPref[prefKey] || 0;
    var tried = 0;
    var cur = null;
    var timer = null;
    var state = "loading"; // loading | ready | failed | cancelled
    var readyCbs = [];
    var failCbs = [];

    function clearTimer() { if (timer) { clearTimeout(timer); timer = null; } }
    function removeLoader() {
      var p = activeLoaders.indexOf(loader);
      if (p >= 0) activeLoaders.splice(p, 1);
    }
    function finish(newState, audio) {
      if (state !== "loading") return;
      state = newState;
      clearTimer();
      removeLoader();
      var cbs = newState === "ready" ? readyCbs : failCbs;
      readyCbs = []; failCbs = [];
      cbs.forEach(function (cb) { try { cb(audio); } catch (e) {} });
    }
    function cancel() {
      if (state === "cancelled") return;
      var wasLoading = state === "loading";
      state = "cancelled";
      clearTimer();
      removeLoader();
      readyCbs = []; failCbs = [];
      if (wasLoading && cur) { try { cur.pause(); } catch (e) {} }
    }
    function nextSource() {
      clearTimer();
      if (state !== "loading") return;
      if (token !== ttsToken) { cancel(); return; }
      if (tried >= sources.length) { finish("failed"); return; }
      var si = idx % sources.length;
      idx++; tried++;
      // 每次换源都创建全新 Audio 实例（复用同一实例时 onerror 后状态不可靠）
      var audio = new Audio();
      audio.preload = "auto";
      cur = audio;
      activeAudios.push(audio);
      var done = false;
      function failThis() {
        if (done || state !== "loading") return;
        done = true;
        clearTimer();
        try { audio.pause(); } catch (e) {}
        if (token !== ttsToken) { cancel(); return; }
        ttsPref[prefKey] = (si + 1) % sources.length; // 记住这个源不行，下次直接跳过
        saveTtsPref();
        nextSource();
      }
      audio.onerror = failThis;
      // 缓冲到可以连续播放即视为就绪，轮到它时直接 play()，不用再等网络
      audio.oncanplay = function () {
        if (done || state !== "loading") return;
        done = true;
        clearTimer();
        ttsPref[prefKey] = si; // 记住可用源，下次直接用
        saveTtsPref();
        if (audioCacheAvailable()) cacheAudioNative(text, si, sources, cacheKey); // 后台存一份到本地缓存
        finish("ready", audio);
      };
      // 迟迟加载不出来（网络卡住）也要换源，不能无限等
      timer = setTimeout(function () { if (!done) failThis(); }, TTS_TIMEOUT);
      audio.src = sources[si](text);
      try { audio.load(); } catch (e) {}
    }
    function playCachedBlob(blob) {
      clearTimer();
      var url = blobUrlCache[cacheKey];
      if (!url) {
        url = URL.createObjectURL(blob);
        blobUrlCache[cacheKey] = url;
      }
      var audio = new Audio();
      audio.preload = "auto";
      cur = audio;
      activeAudios.push(audio);
      var done = false;
      function failCached() {
        if (done || state !== "loading") return;
        done = true;
        clearTimer();
        try { audio.pause(); } catch (e) {}
        delete blobUrlCache[cacheKey];
        removeCachedAudio(cacheKey);
        if (token !== ttsToken) { cancel(); return; }
        nextSource();
      }
      audio.onerror = failCached;
      audio.oncanplay = function () {
        if (done || state !== "loading") return;
        done = true;
        clearTimer();
        finish("ready", audio);
      };
      timer = setTimeout(failCached, 1500);
      audio.src = url;
      try { audio.load(); } catch (e) { failCached(); }
    }
    function startLoading() {
      if (state !== "loading") return;
      if (token !== ttsToken) { cancel(); return; }
      if (audioCacheAvailable()) {
        readCachedAudio(cacheKey).then(function (blob) {
          if (state !== "loading" || token !== ttsToken) return;
          if (blob) {
            try { playCachedBlob(blob); return; } catch (e) {}
          }
          nextSource();
        }).catch(function () {
          if (state === "loading") nextSource();
        });
      } else {
        nextSource();
      }
    }
    var loader = {
      cancel: cancel,
      onReady: function (cb) {
        if (state === "ready") cb(cur);
        else if (state === "loading") readyCbs.push(cb);
      },
      onFail: function (cb) {
        if (state === "failed") cb();
        else if (state === "loading") failCbs.push(cb);
      }
    };
    activeLoaders.push(loader);
    startLoading();
    return loader;
  }

  // 播放已预加载（或仍在加载）的音频；网络源全失败时退回系统 TTS
  function playPrepared(text, token, loader, onDone, onFail, lang) {
    var finished = false;
    function finish(ok) {
      if (finished) return;
      finished = true;
      if (token !== ttsToken) return;
      if (ok) { if (onDone) onDone(); }
      else if (onFail) onFail();
    }
    function systemFallback() {
      if (finished || token !== ttsToken) return;
      systemSpeak(text, function () { finish(true); }, function () { finish(false); }, lang);
    }
    function start(audio) {
      if (finished || token !== ttsToken) return;
      audio.onended = function () { finish(true); };
      audio.onerror = function () { finish(false); };
      var p;
      try { p = audio.play(); } catch (e) { systemFallback(); return; }
      if (p && p.catch) p.catch(function () {
        if (finished || token !== ttsToken) return;
        // 播放被拒绝（如自动播放受限）→ 系统 TTS 兜底
        systemFallback();
      });
    }
    loader.onReady(function (audio) { start(audio); });
    loader.onFail(function () {
      if (token !== ttsToken) return;
      systemFallback();
    });
  }

  function speakWith(text, sources, lang, prefix, onDone, onFail) {
    if (!state.soundOn || !text) { if (onFail) onFail(); return; }
    cancelPendingCheer();
    stopAnnouncer();
    var token = ++ttsToken;
    stopActive();
    var opts = prefix ? { sources: sources, prefKey: prefix + text, cacheKey: prefix + text } : null;
    var loader = loadAudio(text, token, opts);
    playPrepared(text, token, loader, onDone, onFail, lang);
  }
  function speak(text, onDone, onFail) {
    speakWith(text, TTS_SOURCES, "zh-CN", "", onDone, onFail);
  }
  // 英语发音：英文源 + 独立的 en: 缓存键 + en-US 系统 TTS 兜底
  function speakEnglish(text, onDone, onFail) {
    speakWith(text, TTS_SOURCES_EN, "en-US", "en:", onDone, onFail);
  }
  // 英文 + 中文翻译连读：两段音频并行预加载，英文播完立刻接中文，避免中间干等
  // onZhStart 可选：中文开始播放时触发；全部音频都失败才走 onFail
  function speakDual(en, zh, onDone, onFail, onZhStart) {
    if (!state.soundOn) { if (onFail) onFail(); return; }
    cancelPendingCheer();
    stopAnnouncer();
    var token = ++ttsToken;
    stopActive();
    var enLoader = loadAudio(en, token, { sources: TTS_SOURCES_EN, prefKey: "en:" + en, cacheKey: "en:" + en });
    var zhLoader = zh ? loadAudio(zh, token) : null;
    var ok = 0, finished = false;
    function finish(success) {
      if (finished || token !== ttsToken) return;
      finished = true;
      if (success) { if (onDone) onDone(); }
      else if (onFail) onFail();
    }
    function playZh() {
      if (token !== ttsToken) return;
      if (!zhLoader) { finish(ok > 0); return; }
      if (onZhStart) { try { onZhStart(); } catch (e) {} }
      playPrepared(zh, token, zhLoader, function () { ok++; finish(ok > 0); }, function () { finish(ok > 0); }, "zh-CN");
    }
    playPrepared(en, token, enLoader, function () { ok++; playZh(); }, playZh, "en-US");
  }

  // 顺序朗读多段文本（先读字，再读组词短语）：下一段与当前段并行预加载，播完立即衔接
  function speakSequence(parts, onFinish, onAllFail, onPart) {
    if (!parts || !parts.length) { if (onFinish) onFinish(); return; }
    if (!state.soundOn) {
      if (onAllFail) onAllFail();
      if (onFinish) onFinish();
      return;
    }
    var seq = ++speakSeq;
    var token = ++ttsToken;
    cancelPendingCheer();
    stopActive();
    stopAnnouncer();
    var i = 0, ok = 0;
    var loaders = [];
    function ensure(idx) {
      if (idx >= parts.length) return null;
      if (!loaders[idx]) loaders[idx] = loadAudio(parts[idx], token);
      return loaders[idx];
    }
    function step() {
      if (seq !== speakSeq || token !== ttsToken) return;
      if (i >= parts.length) {
        if (ok === 0 && onAllFail) onAllFail();
        if (onFinish) onFinish();
        return;
      }
      var idx = i++;
      var loader = ensure(idx);
      ensure(idx + 1); // 趁当前段播放/加载时，把下一段提前下载好
      if (onPart) { try { onPart(idx); } catch (e) {} }
      playPrepared(parts[idx], token, loader, function () { ok++; step(); }, function () { step(); });
    }
    step();
  }

  // ---------- 点字 + 组词 连读 ----------
  // 组词短语：“天” → “天空的天”；无组词数据时沿用“X X 的 X”兜底（与数学弹窗显示保持一致）
  function charWordPhrase(ch) {
    var g = (window.WORD_GROUPS && window.WORD_GROUPS[ch]) || ("这个" + ch);
    return g + "的" + ch;
  }
  function speakCharWithGroup(ch, onAllFail, onFinish) {
    if (!ch) return;
    var parts = [ch];
    var phrase = charWordPhrase(ch);
    if (phrase && phrase !== ch) parts.push(phrase);
    speakSequence(parts, onFinish, onAllFail);
  }

  // 简单音效（答对/答错）
  var audioCtx = null;
  function tapSfx() {
    if (!state.soundOn) return;
    ensureAudio();
    sfxTone(740, 0, 0.055, "sine", 0.055);
    sfxTone(988, 0.025, 0.045, "sine", 0.032);
  }
  function ensureAudio() {
    if (!audioCtx) {
      try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  }
  function beep(freq, type, dur) {
    if (!state.soundOn || !audioCtx) return;
    try {
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || "sine"; o.frequency.value = freq;
      o.connect(g); g.connect(audioCtx.destination);
      var t = audioCtx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.18));
      o.start(t); o.stop(t + (dur || 0.18) + 0.02);
    } catch (e) {}
  }

  // ---------- 答题音效引擎 v2.33：扩充对错音效库（100 条离线播报 + 6 套答对音 + 4 套答错音） ----------
  var AS_DATA = window.AnswerSoundData || {};
  var ANNOUNCER_FILES = AS_DATA.files || [
    "unbelievable", "first_blood", "unstoppable", "legendary", "excellent",
    "amazing", "awesome", "well_done", "good_job", "nice", "perfect",
    "oops", "try_again", "keep_going", "victory", "godlike",
    "double_kill", "triple_kill", "quadra_kill", "penta_kill", "ace",
    "rampage", "killing_spree", "dominating", "mega_kill"
  ];
  var ANNOUNCER_TEXT = {
    zh_tai_bang: "太棒了！",
    zh_da_dui: "答对啦，真棒！",
    zh_hao_cong_ming: "好聪明呀！",
    zh_wan_quan_zheng_que: "完全正确！",
    zh_zhen_li_hai: "真厉害，继续保持！",
    zh_wei_ni_dian_zan: "太优秀了，为你点赞！",
    zh_piao_liang: "漂亮，这题也难不倒你！",
    zh_you_da_dui: "你真厉害，又答对啦！",
    zh_yue_lai_yue_hao: "非常棒，越来越好了！",
    zh_hao_yang_de: "好样的，继续加油！",
    zh_da_de_zhen_zhun: "答得真准，给你点赞！",
    zh_xiao_hong_hua: "太棒了，奖励你一朵小红花！",
    zh_mei_guan_xi: "没关系，再想想哦。",
    zh_cha_yi_dian: "差一点点，再试一次吧。",
    zh_bu_zhao_ji: "别着急，慢慢想一想。",
    zh_da_cuo_mei_guan_xi: "答错啦，没关系，再试一次。",
    zh_dong_dong_xiao_nao_dai: "再动动小脑筋，你可以的。",
    zh_jiu_cha_yi_dian: "就差一点点，加油哦。",
    zh_bu_yao_hui_xin: "不要灰心，再来一次吧。",
    zh_zi_xi_kan_kan: "仔细看看题目，再想一想。",
    zh_cuo_wu_ye_shi_xue_xi: "没关系，错误也是学习哦。",
    zh_man_man_xiang: "慢慢想，你一定可以的。",
    zh_da_cuo_kou_ka: "第一次答错，扣掉一张卡片，继续加油哦！",
    zh_da_cuo_wu_ka: "第一次答错啦，还没有卡片可以扣，继续加油哦！",
    zh_jiayou_correct_1: "答对啦，继续加油！",
    zh_jiayou_correct_2: "不错哦，再努力一下！",
    zh_jiayou_correct_3: "这次答对啦，继续加油！",
    zh_jiayou_correct_4: "有进步，继续加油哦！"
  };
  (function () {
    var z = AS_DATA.zhTexts || {};
    for (var k in z) { if (z.hasOwnProperty(k)) ANNOUNCER_TEXT[k] = z[k]; }
  })();

  // 答对普通池：传统英文 10 + 新增英文 35 + 新增中文鼓励 12 = 57 条
  var CORRECT_BASE_KEYS = ["nice", "good_job", "well_done", "keep_going", "excellent", "amazing", "awesome", "perfect", "unbelievable", "victory"];
  var CORRECT_NEW_KEYS = AS_DATA.enCorrectNew || ["bravo", "fantastic", "incredible", "outstanding", "superb", "hooray", "woohoo", "brilliant", "impressive", "way_to_go", "great_answer", "proud_of_you"];
  var ZH_CORRECT_KEYS = AS_DATA.zhCorrect || ["zh_tai_bang", "zh_da_dui", "zh_hao_cong_ming", "zh_wan_quan_zheng_que", "zh_zhen_li_hai", "zh_wei_ni_dian_zan", "zh_piao_liang", "zh_you_da_dui", "zh_yue_lai_yue_hao", "zh_hao_yang_de", "zh_da_de_zhen_zhun", "zh_xiao_hong_hua"];
  var ZH_WRONG_KEYS = AS_DATA.zhWrong || ["zh_mei_guan_xi", "zh_cha_yi_dian", "zh_bu_zhao_ji", "zh_da_cuo_mei_guan_xi", "zh_dong_dong_xiao_nao_dai", "zh_jiu_cha_yi_dian", "zh_bu_yao_hui_xin", "zh_zi_xi_kan_kan", "zh_cuo_wu_ye_shi_xue_xi", "zh_man_man_xiang"];
  function unionKeys() {
    var out = [], seen = {};
    for (var i = 0; i < arguments.length; i++) {
      var arr = arguments[i] || [];
      for (var j = 0; j < arr.length; j++) {
        var key = arr[j];
        if (key && !seen[key]) { seen[key] = true; out.push(key); }
      }
    }
    return out;
  }
  var CORRECT_COMMON_KEYS = unionKeys(CORRECT_BASE_KEYS, CORRECT_NEW_KEYS, ZH_CORRECT_KEYS);
  var CORRECT_STARTER_KEYS = ["first_blood", "bravo", "fantastic", "outstanding", "superb", "hooray", "woohoo", "zh_tai_bang", "zh_da_dui", "zh_hao_cong_ming"];
  var COMBO_ALT_KEYS = ["great_answer", "well_played", "top_marks", "brilliant", "impressive", "proud_of_you", "you_nailed_it", "spot_on", "yes_you_did_it", "zh_piao_liang", "zh_you_da_dui", "zh_wei_ni_dian_zan"];
  var EN_WRONG_NEW_KEYS = AS_DATA.enWrongNew || ["not_quite", "almost_there", "so_close", "give_it_another_try", "dont_give_up", "think_again", "no_worries", "you_can_do_it", "nice_try", "good_effort"];
  var WRONG_KEYS = unionKeys(["oops", "try_again", "keep_going"], EN_WRONG_NEW_KEYS, ZH_WRONG_KEYS);
  // v2.50：第一次答错后第二次答对，只给温和鼓励，不再使用「太棒了 / 真聪明 / 奖励小红花」等大奖式夸奖
  var ENCOURAGE_CORRECT_KEYS = AS_DATA.zhEncourageCorrect || ["zh_jiayou_correct_1", "zh_jiayou_correct_2", "zh_jiayou_correct_3", "zh_jiayou_correct_4"];
  var CARD_LOST_KEY = AS_DATA.zhCardLost || "zh_da_cuo_kou_ka";
  var NO_CARD_LOST_KEY = AS_DATA.zhNoCardLost || "zh_da_cuo_wu_ka";

  // 仅预加载核心播报，其余按需加载，避免旧电视启动时创建过多音频对象
  var PRELOAD_KEYS = ["unbelievable", "first_blood", "unstoppable", "legendary", "excellent", "amazing", "awesome", "well_done", "good_job", "nice", "perfect", "oops", "try_again", "keep_going", "victory", "bravo", "fantastic", "zh_tai_bang", "zh_da_dui", "zh_mei_guan_xi", "zh_jiayou_correct_1", "zh_da_cuo_kou_ka", "zh_da_cuo_wu_ka"];
  var announcerPool = {};
  var currentAnnouncer = null;
  var wrongVoiceTimer = null;
  var lastCorrectVoiceKey = "";
  var lastWrongVoiceKey = "";
  var lastEncourageVoiceKey = "";
  // 播报音频时长（毫秒，实测值），用于语文测试答对后等播报念完再自动跳下一题
  var ANNOUNCER_MS = {
    unbelievable: 1700, first_blood: 1000, unstoppable: 1100, legendary: 1750,
    excellent: 1400, amazing: 1000, awesome: 1400, well_done: 1000, good_job: 1000,
    nice: 1200, perfect: 1400, oops: 1250, try_again: 1000, keep_going: 1000,
    victory: 1500, godlike: 900,
    double_kill: 1320, triple_kill: 1490, quadra_kill: 1400, penta_kill: 1370,
    ace: 850, rampage: 1350, killing_spree: 1230, dominating: 940, mega_kill: 1350
  };
  (function () {
    var m = AS_DATA.durationsMs || {};
    for (var k in m) { if (m.hasOwnProperty(k) && m[k]) ANNOUNCER_MS[k] = m[k]; }
  })();
  function announcerMsFor(key) { return ANNOUNCER_MS[key] || 1800; }
  function pickAvoid(pool, last) {
    if (!pool || !pool.length) return "";
    var i = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && pool[i] === last) i = (i + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    return pool[i];
  }
  function pickCorrectKeyFrom(pool) {
    var key = pickAvoid(pool, lastCorrectVoiceKey);
    if (key) lastCorrectVoiceKey = key;
    return key;
  }
  function pickWrongVoiceKey() {
    var key = pickAvoid(WRONG_KEYS, lastWrongVoiceKey);
    if (key) lastWrongVoiceKey = key;
    return key;
  }
  function pickEncourageCorrectKey() {
    var key = pickAvoid(ENCOURAGE_CORRECT_KEYS, lastEncourageVoiceKey);
    if (key) lastEncourageVoiceKey = key;
    return key;
  }
  function notifyFirstWrong() {
    var res = { first: true, deducted: null, count: 0 };
    try {
      if (window.CardCollection && window.CardCollection.onWrongQuestion) {
        res = window.CardCollection.onWrongQuestion() || res;
      }
    } catch (e) {}
    return res;
  }
  window.notifyFirstWrong = notifyFirstWrong;
  function firstWrongSoundOpts(res) {
    return { firstWrong: true, cardLost: !!(res && res.deducted) };
  }
  window.firstWrongSoundOpts = firstWrongSoundOpts;

  function preloadAnnouncers() {
    if (!window.Audio) return;
    PRELOAD_KEYS.forEach(function (k) {
      if (announcerPool[k]) return;
      try {
        var a = new Audio("assets/announcer/" + k + ".mp3");
        a.preload = "auto";
        a.volume = 0.95;
        announcerPool[k] = a;
      } catch (e) {}
    });
  }
  function stopAnnouncer() {
    if (wrongVoiceTimer) { clearTimeout(wrongVoiceTimer); wrongVoiceTimer = null; }
    if (currentAnnouncer) {
      try { currentAnnouncer.pause(); currentAnnouncer.currentTime = 0; } catch (e) {}
      currentAnnouncer = null;
    }
  }
  function playAnnouncer(key) {
    if (!state.soundOn || !key) return;
    try {
      var a = announcerPool[key];
      if (!a) {
        a = new Audio("assets/announcer/" + key + ".mp3");
        a.preload = "auto";
        a.volume = 0.95;
        announcerPool[key] = a;
      }
      if (currentAnnouncer && currentAnnouncer !== a) stopAnnouncer();
      try { a.pause(); } catch (e) {}
      try { a.currentTime = 0; } catch (e) {}
      currentAnnouncer = a;
      a.onended = function () { if (currentAnnouncer === a) currentAnnouncer = null; };
      a.onerror = function () { if (currentAnnouncer === a) currentAnnouncer = null; };
      var p = a.play();
      if (p && p.catch) p.catch(function () { if (currentAnnouncer === a) currentAnnouncer = null; });
    } catch (e) {}
  }

  function sfxTone(freq, startOffset, dur, type, peak) {
    if (!audioCtx) return;
    try {
      var t = audioCtx.currentTime + startOffset;
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || "sine";
      o.frequency.setValueAtTime(freq, t);
      o.connect(g); g.connect(audioCtx.destination);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak || 0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }

  // 答对连击音：6 套轮换（分解和弦 / 铃音上行 / 五声琶音 / 星光长串等），音高随连对升高
  var CORRECT_SFX_STYLES = [
    { notes: [0, 4, 7, 12], step: 0.055, dur: 0.25, wave: "triangle", shimmer: true, bass: false, tail: 0.24 },
    { notes: [0, 2, 4, 7, 12], step: 0.05, dur: 0.22, wave: "sine", shimmer: true, bass: true, tail: 0.25 },
    { notes: [0, 5, 9, 12, 17], step: 0.052, dur: 0.24, wave: "triangle", shimmer: true, bass: false, tail: 0.26 },
    { notes: [0, 4, 9, 12, 16, 19], step: 0.046, dur: 0.2, wave: "sine", shimmer: true, bass: true, tail: 0.22 },
    { notes: [0, 7, 12, 16], step: 0.062, dur: 0.28, wave: "sine", shimmer: false, bass: true, tail: 0.28 },
    { notes: [0, 3, 7, 10, 12, 15, 19], step: 0.045, dur: 0.22, wave: "triangle", shimmer: true, bass: false, tail: 0.26 }
  ];
  var correctSfxStyleIdx = -1;
  function playCorrectSfx(combo) {
    if (!state.soundOn) return;
    ensureAudio();
    if (!audioCtx) return;
    correctSfxStyleIdx = (correctSfxStyleIdx + 1) % CORRECT_SFX_STYLES.length;
    var style = CORRECT_SFX_STYLES[correctSfxStyleIdx];
    var n = Math.max(0, Math.min((combo || 1) - 1, 6));
    var base = 523.25 * Math.pow(2, n / 12); // 每连对一次升半音，最高升 6 个半音
    style.notes.forEach(function (semi, i) {
      var f = base * Math.pow(2, semi / 12);
      sfxTone(f, i * style.step, style.dur, i === style.notes.length - 1 ? "sine" : style.wave, 0.16);
      if (style.shimmer) sfxTone(f * 2, i * style.step, 0.14, "sine", 0.035);
    });
    var tailAt = (style.notes.length - 1) * style.step + 0.08;
    sfxTone(base * 4, tailAt, style.tail, "sine", 0.06 + Math.min(n, 4) * 0.015);
    if (style.bass || (combo || 1) >= 2) sfxTone(base * 1.5, 0.02, 0.3, "sine", 0.05);
    if (correctSfxStyleIdx % 2 === 1) sfxTone(base * 3, tailAt + 0.09, 0.18, "sine", 0.045);
  }

  // 二答答对（先答错过一次）：3 套轻柔鼓励音，短促温和，不和第一次答对的大奖励音混淆
  var ENCOURAGE_SFX_STYLES = [
    { notes: [523.25, 659.25], step: 0.11, dur: 0.2, wave: "sine", peak: 0.09, tail: 0.22 },
    { notes: [587.33, 783.99], step: 0.1, dur: 0.2, wave: "sine", peak: 0.085, tail: 0.2 },
    { notes: [493.88, 659.25], step: 0.11, dur: 0.22, wave: "triangle", peak: 0.075, tail: 0.22 }
  ];
  var encourageSfxStyleIdx = -1;
  function playEncourageSfx() {
    if (!state.soundOn) return;
    ensureAudio();
    if (!audioCtx) return;
    encourageSfxStyleIdx = (encourageSfxStyleIdx + 1) % ENCOURAGE_SFX_STYLES.length;
    var style = ENCOURAGE_SFX_STYLES[encourageSfxStyleIdx];
    style.notes.forEach(function (f, i) {
      sfxTone(f, i * style.step, style.dur, style.wave, style.peak);
    });
    sfxTone(style.notes[style.notes.length - 1] * 2, 0.1 + style.step, style.tail, "sine", 0.028);
  }

  // 答错音：6 套柔和音型轮换（下滑两声 / 轻 boop / 双木鱼 / 软软叹气 / 轻木琴 / 下行铃音），不刺耳
  var WRONG_SFX_STYLES = [
    [{ f: 330, to: 237.6, off: 0, dur: 0.28, wave: "triangle", peak: 0.16 }, { f: 262, to: 188.6, off: 0.16, dur: 0.28, wave: "triangle", peak: 0.16 }],
    [{ f: 220, to: 196, off: 0, dur: 0.2, wave: "sine", peak: 0.15 }, { f: 196, to: 174.6, off: 0.2, dur: 0.24, wave: "sine", peak: 0.14 }],
    [{ f: 392, to: 369, off: 0, dur: 0.16, wave: "triangle", peak: 0.12 }, { f: 330, to: 311, off: 0.18, dur: 0.2, wave: "triangle", peak: 0.12 }],
    [{ f: 294, to: 261, off: 0, dur: 0.22, wave: "sine", peak: 0.14 }, { f: 247, to: 220, off: 0.24, dur: 0.26, wave: "sine", peak: 0.12 }],
    [{ f: 349.23, to: 329.63, off: 0, dur: 0.18, wave: "sine", peak: 0.13 }, { f: 293.66, to: 277.18, off: 0.14, dur: 0.2, wave: "triangle", peak: 0.12 }, { f: 246.94, to: 233.08, off: 0.3, dur: 0.22, wave: "sine", peak: 0.1 }],
    [{ f: 440, to: 415.3, off: 0, dur: 0.14, wave: "sine", peak: 0.1 }, { f: 392, to: 370, off: 0.12, dur: 0.16, wave: "sine", peak: 0.1 }, { f: 329.63, to: 311.13, off: 0.26, dur: 0.2, wave: "triangle", peak: 0.11 }]
  ];
  var wrongSfxStyleIdx = -1;
  function playWrongSfx() {
    if (!state.soundOn) return 0;
    ensureAudio();
    if (!audioCtx) return 0;
    wrongSfxStyleIdx = (wrongSfxStyleIdx + 1) % WRONG_SFX_STYLES.length;
    var style = WRONG_SFX_STYLES[wrongSfxStyleIdx];
    var endAt = 0;
    style.forEach(function (n) {
      endAt = Math.max(endAt, n.off + n.dur + 0.08);
      try {
        var t = audioCtx.currentTime + n.off;
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = n.wave;
        o.frequency.setValueAtTime(n.f, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(40, n.to), t + n.dur * 0.75);
        o.connect(g); g.connect(audioCtx.destination);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(n.peak, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur + 0.04);
        o.start(t); o.stop(t + n.dur + 0.08);
      } catch (e) {}
    });
    return Math.round(endAt * 1000);
  }

  // 通关胜利音效：5 套轮换（经典小号角 / 明亮铃音琶音 / 凯旋铜管 / 星光奇幻 / 英雄鼓点号角）
  var VICTORY_SFX_STYLES = [
    { kind: "fanfare", notes: [523.25, 659.25, 783.99, 1046.5], step: 0.11, dur: 0.3, wave: "triangle", bass: false, shimmer: true, tailAt: 0.47, tailDur: 0.5 },
    { kind: "bells", notes: [523.25, 659.25, 783.99, 987.77, 1174.66], step: 0.085, dur: 0.28, wave: "sine", bass: false, shimmer: true, tailAt: 0.46, tailDur: 0.48 },
    { kind: "brass", notes: [392, 523.25, 659.25, 783.99, 1046.5], step: 0.095, dur: 0.28, wave: "triangle", bass: true, shimmer: true, tailAt: 0.5, tailDur: 0.42 },
    { kind: "sparkle", notes: [659.25, 783.99, 987.77, 1318.51, 1567.98], step: 0.078, dur: 0.24, wave: "sine", bass: false, shimmer: true, tailAt: 0.43, tailDur: 0.52 },
    { kind: "hero", notes: [261.63, 392, 523.25, 659.25, 783.99, 1046.5], step: 0.09, dur: 0.3, wave: "triangle", bass: true, shimmer: false, tailAt: 0.56, tailDur: 0.46 }
  ];
  var victorySfxStyleIdx = -1;
  function playVictorySfx(perfect) {
    if (!state.soundOn) return 0;
    ensureAudio();
    if (!audioCtx) return 0;
    victorySfxStyleIdx = (victorySfxStyleIdx + 1) % VICTORY_SFX_STYLES.length;
    var style = VICTORY_SFX_STYLES[victorySfxStyleIdx];
    var lift = perfect ? 1.03 : 1;
    var endAt = 0;
    style.notes.forEach(function (f, i) {
      var freq = f * lift;
      endAt = Math.max(endAt, i * style.step + style.dur);
      sfxTone(freq, i * style.step, style.dur, style.wave, 0.16);
      if (style.shimmer) sfxTone(freq * 2, i * style.step, 0.16, "sine", 0.04);
    });
    if (style.bass) sfxTone(style.notes[0] / 2, 0.02, 0.34, "sine", 0.08);
    style.notes.forEach(function (f) { sfxTone(f * lift, style.tailAt, style.tailDur, "sine", 0.07); });
    endAt = Math.max(endAt, style.tailAt + style.tailDur);
    return Math.round(endAt * 1000);
  }

  // 答对播报：普通答对从 57 条中英文混合池随机（约一半不播报，避免听觉疲劳）；连对里程碑保留游戏播报并穿插新池
  function correctAnnouncerFor(combo, firstInSession) {
    combo = combo || 1;
    if (combo === 1) {
      if (firstInSession) return pickCorrectKeyFrom(CORRECT_STARTER_KEYS);
      if (Math.random() < 0.52) return null;
      return pickCorrectKeyFrom(CORRECT_COMMON_KEYS);
    }
    var milestone = { 2: "double_kill", 3: "triple_kill", 4: "quadra_kill", 5: "penta_kill" }[combo];
    if (milestone) return Math.random() < 0.62 ? milestone : pickCorrectKeyFrom(COMBO_ALT_KEYS);
    if (combo === 6) return Math.random() < 0.7 ? "mega_kill" : pickCorrectKeyFrom(COMBO_ALT_KEYS);
    var cycle = ["mega_kill", "on_fire", "unstoppable", "combo_master", "ace", "superstar", "legendary", "rampage", "level_up", "godlike", "dominating", "killing_spree", "unbelievable", "champion", "perfect"];
    return cycle[(combo - 6) % cycle.length];
  }
  function playCorrectAnnouncer(combo, firstInSession, forcedKey) {
    if (!state.soundOn) return;
    playAnnouncer(forcedKey || correctAnnouncerFor(combo, firstInSession));
  }
  // 供各科在「未触发小朋友表扬」时播放普通答对播报，避免先播普通播报又被表扬语音打断
  // opts.afterWrong=true：先前答错过一次，本次只播温和鼓励语音，不触发小朋友大奖表扬
  function playCorrectVoice(combo, firstInSession, forcedKey, opts) {
    if (!state.soundOn) return;
    opts = opts || {};
    if (opts.afterWrong) {
      playAnnouncer(forcedKey || pickEncourageCorrectKey());
      return;
    }
    if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) return;
    if (window.ParentGate && window.ParentGate.isOpen && window.ParentGate.isOpen()) return;
    playCorrectAnnouncer(combo, firstInSession, forcedKey);
  }
  window.playCorrectVoice = playCorrectVoice;

  // 统一判断答题语音是否还在播放，供奖励进度激励语音避开答题播报/小朋友表扬
  function isAnswerVoiceBusy() {
    if (systemSpeakActive) return true;
    if (wrongVoiceTimer) return true;
    if (currentAnnouncer) {
      try { if (!currentAnnouncer.paused && !currentAnnouncer.ended) return true; } catch (e) { return true; }
    }
    if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) return true;
    if (activeLoaders && activeLoaders.length) return true;
    for (var i = 0; i < activeAudios.length; i++) {
      try {
        var a = activeAudios[i];
        if (a && !a.paused && !a.ended) return true;
      } catch (e) {}
    }
    return false;
  }
  window.isAnswerVoiceBusy = isAnswerVoiceBusy;

  // 统一答题音效入口：
  // correct=true 且 afterWrong 未设置：先播成功连击音，普通播报可由各科在确认未触发小朋友奖励后用 playCorrectVoice 播放；
  // correct=true 且 afterWrong=true：只播轻柔鼓励音和「继续加油」类鼓励语音，不播大奖播报；
  // false：先播柔和失败音，等失败音收尾后再播中英文鼓励/提示；若 firstWrong=true 则播报第一次答错扣卡提示
  function playAnswerSound(correct, combo, opts) {
    opts = opts || {};
    if (!state.soundOn) return;
    stopSpeaking();
    if (correct) {
      if (opts.afterWrong) {
        playEncourageSfx();
        if (opts.voice !== false) playAnnouncer(opts.correctKey || pickEncourageCorrectKey());
        return;
      }
      playCorrectSfx(combo);
      if (opts.voice !== false) playCorrectAnnouncer(combo, opts.firstInSession, opts.correctKey);
      // v2.28：奖励音效里穿插俏皮的「还差几题就能玩」话术（多话术轮换，忙时自动让路）
      if (window.ParentGate && window.ParentGate.maybeCheer) {
        try { window.ParentGate.maybeCheer(); } catch (e) {}
      }
    } else {
      var sfxMs = playWrongSfx() || 520;
      if (opts.voice !== false) {
        var key = opts.firstWrong
          ? (opts.cardLost ? CARD_LOST_KEY : NO_CARD_LOST_KEY)
          : (opts.wrongKey || pickWrongVoiceKey());
        var delay = typeof opts.voiceDelay === "number" ? opts.voiceDelay : Math.max(320, sfxMs - 40);
        wrongVoiceTimer = setTimeout(function () {
          wrongVoiceTimer = null;
          if (state.soundOn) playAnnouncer(key);
        }, delay);
      }
    }
  }

  var VICTORY_PERFECT_KEYS = ["unstoppable", "legendary", "flawless", "godlike", "champion", "ace", "perfect", "penta_kill", "unbelievable", "zh_wan_quan_zheng_que"];
  var VICTORY_CLEAR_KEYS = ["victory", "well_played", "great_answer", "top_marks", "proud_of_you", "bravo", "hooray", "woohoo", "zh_tai_bang", "zh_hao_yang_de"];
  var lastVictoryVoiceKey = "";
  function pickVictoryVoice(perfect) {
    var pool = perfect ? VICTORY_PERFECT_KEYS : VICTORY_CLEAR_KEYS;
    var key = pickAvoid(pool, lastVictoryVoiceKey);
    if (key) lastVictoryVoiceKey = key;
    return key;
  }

  // 暴露音效库信息供回归测试与排查
  window.AnswerVoiceLib = {
    files: ANNOUNCER_FILES.slice(),
    correctPool: CORRECT_COMMON_KEYS.slice(),
    starterPool: CORRECT_STARTER_KEYS.slice(),
    comboAltPool: COMBO_ALT_KEYS.slice(),
    wrongPool: WRONG_KEYS.slice(),
    encouragePool: ENCOURAGE_CORRECT_KEYS.slice(),
    cardLostKey: CARD_LOST_KEY,
    noCardLostKey: NO_CARD_LOST_KEY,
    victoryPerfectPool: VICTORY_PERFECT_KEYS.slice(),
    victoryClearPool: VICTORY_CLEAR_KEYS.slice(),
    durationsMs: ANNOUNCER_MS,
    texts: ANNOUNCER_TEXT,
    correctSfxStyles: CORRECT_SFX_STYLES.length,
    encourageSfxStyles: ENCOURAGE_SFX_STYLES.length,
    wrongSfxStyles: WRONG_SFX_STYLES.length,
    victorySfxStyles: VICTORY_SFX_STYLES.length,
    pickCorrect: correctAnnouncerFor,
    pickWrong: pickWrongVoiceKey,
    pickEncourage: pickEncourageCorrectKey,
    pickVictory: pickVictoryVoice,
    playAnnouncer: playAnnouncer,
    stopAnnouncer: stopAnnouncer,
    isBusy: isAnswerVoiceBusy
  };

  // 闯关结算：胜利音效轮换 + 胜利/完美通关专属播报池随机（不再固定一条英文）
  function startVictoryAudio(perfect) {
    if (!state.soundOn) return;
    stopSpeaking();
    var sfxMs = playVictorySfx(perfect);
    var delay = sfxMs ? Math.min(720, Math.max(560, Math.round(sfxMs * 0.66))) : 650;
    var vkey = pickVictoryVoice(!!perfect);
    wrongVoiceTimer = setTimeout(function () {
      wrongVoiceTimer = null;
      if (state.soundOn) playAnnouncer(vkey);
    }, delay);
  }
  function playVictorySound(perfect) {
    if (!state.soundOn) return;
    // 如果小朋友表扬/选择框还在进行，等它结束再播胜利音，避免胜利音效盖住“恩维/安安你真棒”
    if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy() && window.KidReward.whenDone) {
      window.KidReward.whenDone(function () {
        setTimeout(function () { startVictoryAudio(perfect); }, 60);
      });
      return;
    }
    startVictoryAudio(perfect);
  }

  var PRAISE = ["真棒！", "太厉害了！", "答对啦！", "你真聪明！", "好样的！", "了不起！"];
  function pickPraise() { return PRAISE[Math.floor(Math.random() * PRAISE.length)]; }

  // =========================================================
  // 小朋友答对奖励：偶尔弹出「你是哪位小朋友？」→ 专属表扬语音
  // 手机端 + 电视端共用；四六级成人模块不触发
  // =========================================================
  // 小朋友专属表扬话术：共 34 条；恩维、安安各预录 34 条离线 mp3（共 68 条），另与 100 条对错播报库交叉选用
  var KID_PRAISE_LINES = [
    "{n}，你太棒了！",
    "{n}，你真是太厉害了！",
    "{n}，你真聪明！",
    "{n}，为你点赞！",
    "{n}，你学得真快！",
    "{n}，你真认真！",
    "{n}，你太优秀了！",
    "{n}，你真了不起！",
    "{n}，你真是个小天才！",
    "{n}，你答得真准确！",
    "{n}，你进步好大呀！",
    "{n}，你的小脑袋真灵活！",
    "{n}，你又答对啦，真厉害！",
    "{n}，你坚持得真棒！",
    "{n}，你观察得真仔细！",
    "{n}，你的记性真好！",
    "{n}，你是学习小达人！",
    "{n}，你真勇敢！",
    "{n}，你太有耐心了！",
    "{n}，你真是个聪明宝贝！",
    "{n}，你做得太好了！",
    "{n}，你越来越棒了！",
    "{n}，你真是个小学霸！",
    "{n}，你思考得真深入！",
    "{n}，你的表现真出色！",
    "{n}，给你一个大大的赞！",
    "{n}，你的努力真让人佩服！",
    "{n}，你真是大家的小榜样！",
    "{n}，你真是太用心了！",
    "{n}，你的回答真精彩！",
    "{n}，你真是个机灵鬼！",
    "{n}，你学得真扎实！",
    "{n}，你真会动脑筋！",
    "{n}，你读得真有感情！"
  ];
  function buildKidTexts(name) {
    return KID_PRAISE_LINES.map(function (t) { return t.replace(/\{n\}/g, name); });
  }
  function kidFileList(prefix) {
    if (AS_DATA.kidFiles && AS_DATA.kidFiles[prefix] && AS_DATA.kidFiles[prefix].length) {
      return AS_DATA.kidFiles[prefix].slice();
    }
    var arr = [];
    for (var i = 0; i < KID_PRAISE_LINES.length; i++) arr.push(prefix + "_" + i);
    return arr;
  }
  var KID_PRAISE = {
    enwei: {
      key: "enwei", name: "恩维", label: "恩维小朋友",
      files: kidFileList("enwei"),
      texts: buildKidTexts("恩维")
    },
    anan: {
      key: "anan", name: "安安", label: "安安小朋友",
      files: kidFileList("anan"),
      texts: buildKidTexts("安安")
    }
  };
  // 穿插的纯英文游戏感音效（不叠加小朋友名字）：传统 15 条 + 新增 35 条 = 50 条
  var KID_ENGLISH_SFX = unionKeys([
    "unstoppable", "amazing", "awesome", "excellent", "perfect",
    "legendary", "unbelievable", "godlike", "dominating", "rampage",
    "mega_kill", "ace", "well_done", "good_job", "nice"
  ], AS_DATA.enCorrectNew || [
    "bravo", "fantastic", "incredible", "outstanding", "superb", "hooray", "woohoo",
    "brilliant", "impressive", "way_to_go", "great_answer", "proud_of_you"
  ]);
  // 穿插的通用中文鼓励播报（不叠加小朋友名字，避免每次都是同一句）
  var KID_CHINESE_PRAISE = (ZH_CORRECT_KEYS || []).slice();
  var KID_CUSTOM_KEY = "shizi_kid_reward_custom_v1";
  var KID_AUDIO_DB = "shizi_kid_audio_v1";
  var KID_AUDIO_STORE = "audio";
  var kidCustom = { enabled: false, enwei: { text: "", audioName: "" }, anan: { text: "", audioName: "" } };
  var kidCustomAudioUrl = { enwei: "", anan: "" };
  var kidAudioDbPromise = null;
  var pendingKidAudio = {};

  function loadKidCustom() {
    try {
      var raw = localStorage.getItem(KID_CUSTOM_KEY);
      if (!raw) return;
      var o = JSON.parse(raw);
      if (!o || typeof o !== "object") return;
      kidCustom.enabled = !!o.enabled;
      ["enwei", "anan"].forEach(function (kid) {
        var c = o[kid] && typeof o[kid] === "object" ? o[kid] : {};
        kidCustom[kid] = {
          text: typeof c.text === "string" ? c.text.slice(0, 60) : "",
          audioName: typeof c.audioName === "string" ? c.audioName.slice(0, 80) : ""
        };
      });
    } catch (e) {}
  }
  function saveKidCustom() {
    try {
      localStorage.setItem(KID_CUSTOM_KEY, JSON.stringify({
        enabled: !!kidCustom.enabled,
        enwei: { text: kidCustom.enwei.text || "", audioName: kidCustom.enwei.audioName || "" },
        anan: { text: kidCustom.anan.text || "", audioName: kidCustom.anan.audioName || "" }
      }));
    } catch (e) {}
  }
  function openKidAudioDb() {
    if (!window.indexedDB) return Promise.reject(new Error("no indexedDB"));
    if (kidAudioDbPromise) return kidAudioDbPromise;
    kidAudioDbPromise = new Promise(function (resolve, reject) {
      try {
        var req = window.indexedDB.open(KID_AUDIO_DB, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(KID_AUDIO_STORE)) db.createObjectStore(KID_AUDIO_STORE, { keyPath: "kid" });
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { reject(req.error || new Error("db error")); };
      } catch (e) { reject(e); }
    });
    return kidAudioDbPromise;
  }
  function readKidAudioRecord(kid) {
    return openKidAudioDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(KID_AUDIO_STORE, "readonly");
          var req = tx.objectStore(KID_AUDIO_STORE).get(kid);
          req.onsuccess = function () { resolve(req.result && req.result.blob ? req.result : null); };
          req.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    }).catch(function () { return null; });
  }
  function writeKidAudioRecord(kid, blob, name) {
    return openKidAudioDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        try {
          var tx = db.transaction(KID_AUDIO_STORE, "readwrite");
          tx.objectStore(KID_AUDIO_STORE).put({ kid: kid, blob: blob, name: name || "自定义音频", ts: Date.now() });
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { reject(tx.error || new Error("write error")); };
          tx.onabort = function () { reject(tx.error || new Error("write abort")); };
        } catch (e) { reject(e); }
      });
    });
  }
  function deleteKidAudioRecord(kid) {
    return openKidAudioDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(KID_AUDIO_STORE, "readwrite");
          tx.objectStore(KID_AUDIO_STORE).delete(kid);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }).catch(function () { return false; });
  }
  function setKidAudioUrl(kid, blob) {
    if (kidCustomAudioUrl[kid]) {
      try { URL.revokeObjectURL(kidCustomAudioUrl[kid]); } catch (e) {}
      kidCustomAudioUrl[kid] = "";
    }
    if (blob && window.URL && URL.createObjectURL) {
      try { kidCustomAudioUrl[kid] = URL.createObjectURL(blob); } catch (e) {}
    }
  }
  function restoreKidAudioFromDb() {
    if (window.__TV_EDITION__) return;
    ["enwei", "anan"].forEach(function (kid) {
      readKidAudioRecord(kid).then(function (rec) {
        if (!rec || !rec.blob) return;
        setKidAudioUrl(kid, rec.blob);
        kidCustom[kid].audioName = rec.name || "自定义音频";
        updateKidAudioLabels();
      });
    });
  }
  function kidAudioLabelId(kid) { return kid === "enwei" ? "kidEnweiAudioName" : "kidAnanAudioName"; }
  function updateKidAudioLabels() {
    ["enwei", "anan"].forEach(function (kid) {
      var label = $(kidAudioLabelId(kid));
      if (!label) return;
      if (pendingKidAudio[kid] === null) label.textContent = "已移除（保存后生效）";
      else if (pendingKidAudio[kid]) label.textContent = "待保存：" + pendingKidAudio[kid].name;
      else if (kidCustomAudioUrl[kid]) label.textContent = "已上传：" + (kidCustom[kid].audioName || "自定义音频");
      else label.textContent = "未上传，使用文字朗读 / 内置语音";
    });
  }
  function openKidSettingsUI() {
    if (window.__TV_EDITION__) return;
    loadKidCustom();
    pendingKidAudio = {};
    var en = $("kidCustomEnabled");
    if (en) en.checked = !!kidCustom.enabled;
    var et = $("kidEnweiText"), at = $("kidAnanText");
    if (et) et.value = kidCustom.enwei.text || "";
    if (at) at.value = kidCustom.anan.text || "";
    updateKidAudioLabels();
  }
  function saveKidSettingsUI() {
    if (window.__TV_EDITION__) return Promise.resolve(false);
    var en = $("kidCustomEnabled");
    kidCustom.enabled = !!(en && en.checked);
    var et = $("kidEnweiText"), at = $("kidAnanText");
    kidCustom.enwei.text = et ? String(et.value || "").trim().slice(0, 60) : "";
    kidCustom.anan.text = at ? String(at.value || "").trim().slice(0, 60) : "";
    var jobs = [];
    ["enwei", "anan"].forEach(function (kid) {
      if (pendingKidAudio[kid] === null) {
        jobs.push(deleteKidAudioRecord(kid).then(function () {
          setKidAudioUrl(kid, null);
          kidCustom[kid].audioName = "";
        }));
      } else if (pendingKidAudio[kid] && pendingKidAudio[kid].blob) {
        var blob = pendingKidAudio[kid].blob, name = pendingKidAudio[kid].name || "自定义音频";
        jobs.push(writeKidAudioRecord(kid, blob, name).then(function () {
          setKidAudioUrl(kid, blob);
          kidCustom[kid].audioName = name;
        }).catch(function () {}));
      } else {
        kidCustom[kid].audioName = kidCustomAudioUrl[kid] ? (kidCustom[kid].audioName || "自定义音频") : "";
      }
    });
    pendingKidAudio = {};
    return Promise.all(jobs).catch(function () {}).then(function () {
      saveKidCustom();
      updateKidAudioLabels();
      return true;
    });
  }
  function customKidVoiceConfigured(kid) {
    if (window.__TV_EDITION__ || !kidCustom.enabled) return false;
    var c = kidCustom[kid] || {};
    return !!(kidCustomAudioUrl[kid] || (c.text || "").trim());
  }
  var kidLastTextIdx = { enwei: -1, anan: -1 };
  var kidEnglishLast = -1;
  var kidChineseLast = -1;
  function pickKidEnglishSfx() {
    var i = Math.floor(Math.random() * KID_ENGLISH_SFX.length);
    if (i === kidEnglishLast) i = (i + 1 + Math.floor(Math.random() * (KID_ENGLISH_SFX.length - 1))) % KID_ENGLISH_SFX.length;
    kidEnglishLast = i;
    return KID_ENGLISH_SFX[i];
  }
  function pickKidChinesePraise() {
    if (!KID_CHINESE_PRAISE.length) return "";
    var i = Math.floor(Math.random() * KID_CHINESE_PRAISE.length);
    if (i === kidChineseLast) i = (i + 1 + Math.floor(Math.random() * (KID_CHINESE_PRAISE.length - 1))) % KID_CHINESE_PRAISE.length;
    kidChineseLast = i;
    return KID_CHINESE_PRAISE[i];
  }
  function pickKidVoice(kid, opts) {
    opts = opts || {};
    var conf = KID_PRAISE[kid];
    if (!window.__TV_EDITION__ && kidCustom.enabled) {
      var c = kidCustom[kid] || {};
      var customText = (c.text || "").trim();
      var customUrl = kidCustomAudioUrl[kid] || "";
      if (customUrl || customText) {
        return { text: customText || (conf.name + "，你太棒了！"), audioUrl: customUrl, custom: true, english: false };
      }
    }
    // 交叉选用：
    // 自动沿用已选小朋友时 → 恩维/安安预录表扬 58% + 新增通用中文鼓励 24% + 扩充英文游戏音效 18%
    // 首次选择（forceKid）或非自动场景 → 优先使用该小朋友的预录专属表扬；未选名字的旧入口仍穿插 28% 英文音效
    if (opts.auto && !opts.forceKid && !customKidVoiceConfigured(kid)) {
      var roll = Math.random();
      if (roll < 0.18) {
        var ekey = pickKidEnglishSfx();
        return { text: ekey.replace(/_/g, " "), audioUrl: "assets/announcer/" + ekey + ".mp3", custom: false, english: true, key: ekey, mix: "english" };
      }
      if (roll < 0.42) {
        var zkey = pickKidChinesePraise();
        if (zkey) {
          var ztext = ANNOUNCER_TEXT[zkey] || "你真棒！";
          return { text: ztext, audioUrl: "assets/announcer/" + zkey + ".mp3", custom: false, english: false, generic: true, key: zkey, mix: "generic_zh" };
        }
      }
    } else if (!opts.forceKid && !customKidVoiceConfigured(kid) && Math.random() < 0.28) {
      var okey = pickKidEnglishSfx();
      return { text: okey.replace(/_/g, " "), audioUrl: "assets/announcer/" + okey + ".mp3", custom: false, english: true, key: okey, mix: "english" };
    }
    var len = conf.texts.length;
    var idx = Math.floor(Math.random() * len);
    if (idx === kidLastTextIdx[kid]) idx = (idx + 1 + Math.floor(Math.random() * (len - 1))) % len;
    kidLastTextIdx[kid] = idx;
    var audioUrl = idx < conf.files.length ? "assets/praise/" + conf.files[idx] + ".mp3" : "";
    return { text: conf.texts[idx], audioUrl: audioUrl, custom: false, english: false, mix: "kid", kid: kid, lineIndex: idx };
  }
  var KID_NAME_KEY = "shizi_kid_name_v1";
  var KID_AUTO_LEFT_KEY = "shizi_kid_praise_left_v1";
  var KID_AUTO_CYCLE = 20;
  var lastKid = null;
  try { lastKid = localStorage.getItem(KID_NAME_KEY); if (!KID_PRAISE[lastKid]) lastKid = null; } catch (e) {}
  var kidAutoLeft = 0;
  try {
    var savedKidLeft = localStorage.getItem(KID_AUTO_LEFT_KEY);
    if (savedKidLeft !== null) kidAutoLeft = Math.max(0, Math.min(KID_AUTO_CYCLE, parseInt(savedKidLeft, 10) || 0));
    else if (lastKid) kidAutoLeft = KID_AUTO_CYCLE; // 旧版本已选过小朋友：直接沿用接下来的 20 次
  } catch (e) {}
  function saveKidAutoLeft() {
    try { localStorage.setItem(KID_AUTO_LEFT_KEY, String(kidAutoLeft)); } catch (e) {}
  }
  var kidRewardOpen = false;
  var kidRewardBusy = false;
  var kidRewardSessionFirst = true;
  var kidRewardLastAt = 0;
  var kidCorrectCount = 0;
  var kidCorrectSinceReward = 0;
  var kidRewardCbs = [];
  var kidPraiseAudio = null;
  var kidPraiseTimer = null;

  function kidEls() {
    return {
      modal: $("kidRewardModal"),
      toast: $("kidPraiseToast")
    };
  }
  function hideKidToast() {
    var t = $("kidPraiseToast");
    if (t) { t.classList.add("hidden"); t.textContent = ""; }
  }
  function showKidToast(text) {
    var t = $("kidPraiseToast");
    if (!t) return;
    t.textContent = text;
    t.classList.remove("hidden");
  }
  function stopKidPraiseAudio() {
    if (kidPraiseAudio) {
      try { kidPraiseAudio.onended = null; kidPraiseAudio.onerror = null; kidPraiseAudio.pause(); } catch (e) {}
      kidPraiseAudio = null;
    }
    if (kidPraiseTimer) { clearTimeout(kidPraiseTimer); kidPraiseTimer = null; }
  }
  function shouldGiveKidReward(combo, opts) {
    opts = opts || {};
    if (state.screen === "cet46") return false; // 四六级成人模块严格隔离，即使测试强制也不弹出
    if (opts.force) { kidCorrectSinceReward = 0; return true; }
    if (kidRewardOpen || kidRewardBusy) return false;
    var now = Date.now();
    // 每次打开 APP 的第一次答对一定给一次，让小朋友知道有这个奖励
    if (kidRewardSessionFirst) {
      kidRewardSessionFirst = false;
      kidRewardLastAt = now;
      kidCorrectSinceReward = 0;
      return true;
    }
    // 奖励语音出现频率高于普通答题音效：5 秒冷却后大概率出现，最多隔 2 题必出
    if (now - kidRewardLastAt < 5000) return false;
    if (kidCorrectSinceReward >= 2) return true;
    combo = combo || 1;
    var chance = combo >= 3 ? 0.9 : (combo >= 2 ? 0.82 : 0.72);
    return Math.random() < chance;
  }
  function maybeKidReward(combo, opts) {
    opts = opts || {};
    if (opts.afterWrong) return false; // 先答错再答对只给温和鼓励，不触发大奖式表扬
    if (state.screen === "cet46") return false;
    if (window.ParentGate && window.ParentGate.isOpen && window.ParentGate.isOpen()) return false;
    if (!opts.force && (kidRewardOpen || kidRewardBusy)) return false;
    kidCorrectCount++;
    kidCorrectSinceReward++;
    if (!shouldGiveKidReward(combo, opts)) return false;
    kidCorrectSinceReward = 0;
    kidRewardLastAt = Date.now();
    stopAnnouncer();
    // 已经选过恩维/安安且还有自动额度：接下来 20 次直接沿用，不再弹选择框
    if (lastKid && KID_PRAISE[lastKid] && kidAutoLeft > 0 && !opts.forceSelect) {
      kidAutoLeft--;
      saveKidAutoLeft();
      playKidPraise(lastKid, { auto: true });
      return true;
    }
    var el = kidEls();
    if (!el.modal) return false;
    kidRewardOpen = true;
    kidRewardBusy = true;
    var sub = el.modal.querySelector(".kid-reward-sub");
    if (sub) sub.textContent = lastKid ? "再选一次，接下来 20 次会自动使用这个名字～" : "选一个名字，接下来 20 次自动使用这个名字的专属表扬～";
    el.modal.classList.remove("hidden");
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
    return true;
  }
  function runKidRewardCbs() {
    var cbs = kidRewardCbs.slice();
    kidRewardCbs = [];
    for (var i = 0; i < cbs.length; i++) {
      try { cbs[i](); } catch (e) {}
    }
  }
  function finishKidPraise() {
    if (!kidRewardBusy) return;
    stopKidPraiseAudio();
    if (kidRewardHideTimer) clearTimeout(kidRewardHideTimer);
    kidRewardHideTimer = setTimeout(function () {
      kidRewardHideTimer = null;
      hideKidToast();
      kidRewardBusy = false;
      if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
      if (window.ParentGate && window.ParentGate.refresh) { try { window.ParentGate.refresh(); } catch (e) {} }
      runKidRewardCbs();
    }, 420);
  }
  var kidRewardHideTimer = null;
  function playKidPraise(kid, opts) {
    opts = opts || {};
    var conf = KID_PRAISE[kid];
    if (!conf) return;
    var el = kidEls();
    if (el.modal) el.modal.classList.add("hidden");
    kidRewardOpen = false;
    kidRewardBusy = true;
    var voice = pickKidVoice(kid, opts);
    var text = voice.text || "";
    showKidToast("🎉 " + text + " 🎉");
    stopAnnouncer();
    if (window.stopSpeaking) { try { window.stopSpeaking(); } catch (e) {} }
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
    function fallbackSpeak() {
      if (!text) { finishKidPraise(); return; }
      var fn = voice.english && window.speakEnglish ? window.speakEnglish : window.speak;
      if (!fn && window.speak) fn = window.speak;
      if (!fn) { finishKidPraise(); return; }
      try { fn(text, finishKidPraise, finishKidPraise); } catch (e) { finishKidPraise(); }
      if (kidPraiseTimer) clearTimeout(kidPraiseTimer);
      kidPraiseTimer = setTimeout(finishKidPraise, 9000);
    }
    if (state.soundOn && window.Audio) {
      if (voice.audioUrl) {
        try {
          var a = new Audio(voice.audioUrl);
          a.preload = "auto";
          a.volume = 0.95;
          kidPraiseAudio = a;
          a.onended = finishKidPraise;
          a.onerror = function () {
            if (kidPraiseAudio === a) { kidPraiseAudio = null; }
            fallbackSpeak();
          };
          var p = a.play();
          if (p && p.catch) {
            p.catch(function () {
              if (kidPraiseAudio !== a) return;
              fallbackSpeak();
            });
          }
          kidPraiseTimer = setTimeout(finishKidPraise, voice.custom ? 12000 : (voice.english ? 5000 : 8000));
        } catch (e) {
          fallbackSpeak();
        }
      } else {
        fallbackSpeak();
      }
    } else {
      kidRewardHideTimer = setTimeout(function () {
        kidRewardHideTimer = null;
        finishKidPraise();
      }, 900);
    }
  }
  function chooseKid(kid) {
    if (!kidRewardOpen) return;
    var conf = KID_PRAISE[kid];
    if (!conf) return;
    lastKid = kid;
    try { localStorage.setItem(KID_NAME_KEY, kid); } catch (e) {}
    kidAutoLeft = KID_AUTO_CYCLE;
    saveKidAutoLeft();
    playKidPraise(kid, { forceKid: true });
  }
  function whenKidRewardDone(cb) {
    if (typeof cb !== "function") return;
    if (!kidRewardOpen && !kidRewardBusy) { cb(); return; }
    kidRewardCbs.push(cb);
  }
  function isKidRewardOpen() { return kidRewardOpen; }
  function isKidRewardBusy() { return kidRewardOpen || kidRewardBusy; }
  function cancelKidReward() {
    if (!kidRewardOpen && !kidRewardBusy) return;
    stopKidPraiseAudio();
    if (kidRewardHideTimer) { clearTimeout(kidRewardHideTimer); kidRewardHideTimer = null; }
    kidRewardOpen = false;
    kidRewardBusy = false;
    kidRewardCbs = [];
    var el = kidEls();
    if (el.modal) el.modal.classList.add("hidden");
    hideKidToast();
  }
  function bindKidReward() {
    var e = $("kidRewardEnwei"), a = $("kidRewardAnan");
    if (e) e.addEventListener("click", function () { chooseKid("enwei"); });
    if (a) a.addEventListener("click", function () { chooseKid("anan"); });
    [["enwei", "kidEnweiAudio", "kidEnweiAudioClear"], ["anan", "kidAnanAudio", "kidAnanAudioClear"]].forEach(function (ids) {
      var kid = ids[0], input = $(ids[1]), clearBtn = $(ids[2]);
      if (input) input.addEventListener("change", function () {
        var file = this.files && this.files[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
          alert("自定义音频请控制在 5MB 以内");
          this.value = "";
          return;
        }
        pendingKidAudio[kid] = { blob: file, name: file.name || "自定义音频" };
        updateKidAudioLabels();
      });
      if (clearBtn) clearBtn.addEventListener("click", function () {
        pendingKidAudio[kid] = null;
        updateKidAudioLabels();
        if (input) input.value = "";
      });
    });
  }
  window.maybeKidReward = maybeKidReward;
  window.KidReward = {
    maybeShow: maybeKidReward,
    show: function () { return maybeKidReward(1, { force: true, forceSelect: true }); },
    choose: chooseKid,
    whenDone: whenKidRewardDone,
    isOpen: isKidRewardOpen,
    isBusy: isKidRewardBusy,
    cancel: cancelKidReward,
    getLast: function () { return lastKid; },
    getAutoLeft: function () { return kidAutoLeft; },
    openSettingsUI: openKidSettingsUI,
    saveSettingsUI: saveKidSettingsUI,
    pickVoice: pickKidVoice,
    getVoiceStats: function () {
      return {
        kidFiles: { enwei: KID_PRAISE.enwei.files.length, anan: KID_PRAISE.anan.files.length },
        kidTexts: KID_PRAISE_LINES.length,
        englishSfx: KID_ENGLISH_SFX.length,
        chinesePraise: KID_CHINESE_PRAISE.length
      };
    }
  };

  // =========================================================
  // 首页
  // =========================================================
  function renderHome() {
    var s = window.Progress.stats();
    $("homeStats").innerHTML =
      '<div class="stat"><b>' + s.learned + '</b><span>学过字数</span></div>' +
      '<div class="stat"><b>' + s.mastered + '</b><span>已掌握</span></div>' +
      '<div class="stat"><b>' + s.reviewCount + '</b><span>待复习</span></div>';

    var pool = window.Progress.reviewPool(8);
    var box = $("homeReview");
    if (pool.length) {
      $("reviewTitle").textContent = "📌 今日复习建议（" + window.Progress.reviewPool().length + " 字）";
      box.innerHTML = pool.map(function (it) {
        return '<span class="review-chip" data-ch="' + it.ch + '">' + it.ch + '<small>' + it.score + '</small></span>';
      }).join('');
      box.querySelectorAll(".review-chip").forEach(function (chip) {
        chip.addEventListener("click", function () {
          var ch = chip.getAttribute("data-ch");
          showCharPopup(ch, charPinyinAny(ch));
        });
      });
    } else {
      $("reviewTitle").textContent = "📌 复习建议";
      box.innerHTML = '<p class="empty-tip">还没产生复习记录。先去课文里点字、做测试吧！</p>';
    }
    // 错题本数量
    var wc = $("wrongBookCount");
    if (wc && window.Progress.wrongBookCount) wc.textContent = window.Progress.wrongBookCount() + " 道错题";
  }

  // 查任意字的拼音（走全局拼音索引，只建一次）
  function charPinyinAny(ch) {
    return getPinyinIndex().any[ch] || "";
  }

  // =========================================================
  // 课文列表
  // =========================================================
  function renderList() {
    var wrap = $("lessonList");
    wrap.innerHTML = "";
    var lessons = window.LESSONS.filter(function (l) { return l.term === state.term; });
    // 按类型分组
    var groups = [];
    lessons.forEach(function (l) {
      var g = groups.find(function (x) { return x.type === l.type; });
      if (!g) { g = { type: l.type, items: [] }; groups.push(g); }
      g.items.push(l);
    });
    groups.forEach(function (g) {
      var h = document.createElement("div");
      h.className = "group-title";
      h.textContent = g.type === "识字" ? "🔤 识字" : g.type === "古诗" ? "📜 古诗" : "📖 课文";
      wrap.appendChild(h);
      var grid = document.createElement("div");
      grid.className = "lesson-grid";
      g.items.forEach(function (l) {
        var card = document.createElement("button");
        card.className = "lesson-card";
        card.innerHTML = '<span class="lesson-num">' + l.id.split('-')[1] + '</span>' +
          '<span class="lesson-name">' + l.title + '</span>';
        card.addEventListener("click", function () { openLesson(l); });
        grid.appendChild(card);
      });
      wrap.appendChild(grid);
    });
    // 册别切换按钮状态
    $("termShang").classList.toggle("sel", state.term === "上");
    $("termXia").classList.toggle("sel", state.term === "下");
    if (window.AdventureApp && window.AdventureApp.updateEntry) { try { window.AdventureApp.updateEntry(); } catch (e) {} }
  }

  // =========================================================
  // 课文阅读器
  // =========================================================
  function openLesson(lesson) {
    state.currentLesson = lesson;
    $("readerTitle").textContent = lesson.title;
    $("readerMeta").textContent = "一年级" + lesson.term + "册 · " + lesson.type;
    var box = $("readerText");
    box.innerHTML = "";
    lesson.paras.forEach(function (para) {
      var p = document.createElement("p");
      p.className = "reader-para";
      para.forEach(function (item) {
        var ch = item[0], py = item[1];
        if (py) {
          var span = document.createElement("span");
          span.className = "hz";
          span.textContent = ch;
          span.setAttribute("data-ch", ch);
          span.setAttribute("data-py", py);
          span.addEventListener("click", function () {
            window.Progress.recordClick(ch);
            showCharPopup(ch, py);
          });
          p.appendChild(span);
        } else if (ch === '　') {
          p.appendChild(document.createTextNode('　　'));
        } else {
          p.appendChild(document.createTextNode(ch));
        }
      });
      box.appendChild(p);
    });
    showScreen("reader");
  }

  // 点字弹窗：显示拼音 + 组词短语，先读字再读“组词的X”
  function showCharPopup(ch, py) {
    if (readingLesson) stopReading();
    $("popupChar").textContent = ch;
    $("popupPinyin").textContent = py || "";
    $("popupWord").textContent = charWordPhrase(ch);
    $("popupCharScreen").classList.remove("hidden");
    // 自动发音（先设提示文字，再调用，避免被同步 onFail 覆盖）
    $("popupTip").textContent = "正在发音…";
    speakCharWithGroup(ch, function () {
      $("popupTip").textContent = "发音加载失败，请检查网络";
    }, function () {
      if ($("popupChar").textContent === ch) $("popupTip").textContent = "";
    });
  }
  function closeCharPopup() {
    $("popupCharScreen").classList.add("hidden");
    stopSpeaking();
  }

  // 朗读整篇课文（逐句，可中途停止）
  var readingLesson = false;
  function stopReading() {
    readingLesson = false;
    stopSpeaking();
    $("readBtn").textContent = "🔊 朗读全文";
  }
  function readWholeLesson() {
    if (readingLesson) { stopReading(); return; }
    var lesson = state.currentLesson;
    if (!lesson) return;
    var sentences = [];
    lesson.paras.forEach(function (para) {
      var txt = para.map(function (x) { return x[0]; }).join('').replace(/　/g, '');
      if (txt) sentences.push(txt);
    });
    if (!sentences.length) return;
    readingLesson = true;
    // 整篇按句顺序预加载朗读：下一句与当前句并行下载，句间无 250ms 空档
    speakSequence(sentences, function () {
      if (readingLesson) stopReading();
    }, null, function (idx) {
      if (!readingLesson) return;
      $("readBtn").textContent = "⏹ 停止朗读（" + (idx + 1) + "/" + sentences.length + "）";
    });
  }

  // =========================================================
  // 测试（每课 / 复习通用）
  // =========================================================
  function startQuiz(lessonId, isReview) {
    clearQuizTimers();
    state.quizLessonId = lessonId;
    state.quizIsReview = !!isReview;
    state.quizIdx = 0;
    state.quizFirstTry = 0;
    state.quizMissed = false;
    state.quizResolved = false;
    state.quizWrongCredited = false;
    state.quizCardLost = false;
    state.quizCombo = 0;
    state.quizSessionCorrect = 0;

    if (isReview) {
      var pool = window.Progress.reviewPool(QUIZ_COUNT);
      if (!pool.length) {
        alert("还没有复习记录，先去课文里学习吧！");
        renderReview();
        showScreen("review");
        return;
      }
      state.quizWords = pool.map(function (it) { return { ch: it.ch, py: charPinyinAny(it.ch) }; })
        .filter(function (x) { return x.py; });
    } else {
      var lesson = findLesson(lessonId);
      var map = lessonChars(lesson);
      var chars = Object.keys(map).map(function (ch) { return { ch: ch, py: map[ch] }; });
      state.quizWords = shuffle(chars).slice(0, Math.min(QUIZ_COUNT, chars.length));
    }
    renderQuiz();
    showScreen("quiz");
  }

  function buildOptions(correctPy, exclude, prevOrder) {
    if (window.QuizOptions) {
      var fresh = window.QuizOptions.freshPinyin(correctPy, exclude || {}, 3);
      return window.QuizOptions.build(correctPy, fresh, prevOrder || null);
    }
    var base = stripTone(correctPy);
    var all = getPinyinIndex().list;
    var sameTone = shuffle(all.filter(function (p) { return stripTone(p) === base && p !== correctPy; }));
    var diffTone = shuffle(all.filter(function (p) { return stripTone(p) !== base; }));
    var picks = [];
    sameTone.forEach(function (p) { if (picks.length < 2 && picks.indexOf(p) === -1) picks.push(p); });
    diffTone.forEach(function (p) { if (picks.length < 3 && picks.indexOf(p) === -1) picks.push(p); });
    while (picks.length < 3) {
      var r = all[Math.floor(Math.random() * all.length)];
      if (r !== correctPy && picks.indexOf(r) === -1) picks.push(r);
    }
    return shuffle([correctPy].concat(picks.slice(0, 3)));
  }

  function renderQuizOptionButtons(options) {
    var grid = $("quizOptions");
    grid.innerHTML = "";
    options.forEach(function (py) {
      var b = document.createElement("button");
      b.className = "opt-btn";
      b.textContent = py;
      b.addEventListener("click", function () { selectQuizOption(py, b); });
      grid.appendChild(b);
    });
  }
  function stripTone(py) {
    var M = { 'ā':'a','á':'a','ǎ':'a','à':'a','ē':'e','é':'e','ě':'e','è':'e','ī':'i','í':'i','ǐ':'i','ì':'i','ō':'o','ó':'o','ǒ':'o','ò':'o','ū':'u','ú':'u','ǔ':'u','ù':'u','ǖ':'ü','ǘ':'ü','ǚ':'ü','ǜ':'ü' };
    var s = '';
    for (var i = 0; i < py.length; i++) s += (M[py[i]] || py[i]);
    return s;
  }

  function renderQuiz() {
    clearQuizTimers();
    var item = state.quizWords[state.quizIdx];
    state.quizResolved = false;
    state.quizMissed = false;
    state.quizWrongCredited = false;
    state.quizCardLost = false;
    $("quizProgress").textContent = "第 " + (state.quizIdx + 1) + " / " + state.quizWords.length + " 字";
    $("quizFill").style.width = (state.quizIdx / state.quizWords.length * 100) + "%";
    $("quizChar").textContent = item.ch;
    $("quizStars").textContent = state.quizFirstTry > 0 ? repeat("⭐", state.quizFirstTry) : "🌱";
    $("quizSource").textContent = state.quizIsReview ? "复习闯关" : (findLesson(state.quizLessonId) || {}).title || "";

    state.quizSeenWrong = {};
    state.quizPrevOrder = null;
    var initialOpts = buildOptions(item.py, state.quizSeenWrong, null);
    state.quizPrevOrder = initialOpts.slice();
    renderQuizOptionButtons(initialOpts);
    setFeedback("", "");
  }

  function setFeedback(text, cls) {
    var f = $("quizFeedback");
    f.textContent = text;
    f.className = "feedback" + (cls ? " " + cls : "");
  }

  function selectQuizOption(py, btn) {
    if (state.quizResolved) return;
    var item = state.quizWords[state.quizIdx];
    if (py === item.py) {
      state.quizResolved = true;
      state.quizCombo++;
      state.quizSessionCorrect++;
      var firstInSession = state.quizSessionCorrect === 1;
      var comboNow = state.quizCombo;
      var afterWrong = !!state.quizMissed;
      btn.classList.add("correct");
      // 最终答对就记一次 right（用于掌握度）；是否一次答对单独统计
      window.Progress.recordRight(item.ch);
      if (!afterWrong) {
        state.quizFirstTry++;
        $("quizStars").textContent = repeat("⭐", state.quizFirstTry);
      }
      setFeedback(afterWrong ? "✅ 这次答对啦，继续加油！" : pickPraise() + (comboNow >= 2 ? " 连对" + comboNow + "题！" : ""), "good");
      // 成功连击音（二答答对只播轻柔鼓励音，避免盖住汉字读音）；汉字读音结束后再播对应播报
      playAnswerSound(true, comboNow, { voice: false, firstInSession: firstInSession, afterWrong: afterWrong });
      var kidRewardShown = false;
      if (!afterWrong && window.maybeKidReward) {
        try { kidRewardShown = window.maybeKidReward(comboNow, { firstInSession: firstInSession }); } catch (e) { kidRewardShown = false; }
      }
      // 答对计数可能刚好达标：下一帧刷新家长门槛；若表扬弹窗正在显示，会自动等它结束后再弹出奖励选择页
      setTimeout(function () {
        if (window.ParentGate && window.ParentGate.refresh) { try { window.ParentGate.refresh(); } catch (e) {} }
      }, 0);
      var answeredIdx = state.quizIdx;
      var voiceKey = afterWrong ? pickEncourageCorrectKey() : correctAnnouncerFor(comboNow, firstInSession);
      var voiceStarted = false;
      function scheduleAdvance(ms) {
        if (quizAdvanceTimer) clearTimeout(quizAdvanceTimer);
        quizAdvanceTimer = setTimeout(function () {
          quizAdvanceTimer = null;
          if (state.screen !== "quiz") return;
          if (window.ParentGate && window.ParentGate.isBusy && window.ParentGate.isBusy()) { scheduleAdvance(350); return; }
          if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) { scheduleAdvance(350); return; }
          advanceQuiz();
        }, ms);
      }
      // 读完汉字 →（若触发小朋友奖励则等选完名字、听完表扬）→ 播英文播报 → 等播报念完再跳下一题
      function startVoiceThenAdvance() {
        if (voiceStarted) return;
        voiceStarted = true;
        if (state.screen !== "quiz" || state.quizIdx !== answeredIdx) return;
        if (kidRewardShown) return; // 由下方 KidReward.whenDone 统一接管跳题
        if (!state.soundOn) { scheduleAdvance(900); return; }
        if (voiceKey) {
          playAnnouncer(voiceKey);
          scheduleAdvance(announcerMsFor(voiceKey) + 220);
        } else {
          scheduleAdvance(900);
        }
      }
      clearQuizTimers();
      if (kidRewardShown && window.KidReward && window.KidReward.whenDone) {
        window.KidReward.whenDone(function () {
          if (state.screen === "quiz" && state.quizIdx === answeredIdx) scheduleAdvance(950);
        });
      }
      if (state.soundOn && !kidRewardShown) {
        scheduleAdvance(3200); // 先设兜底：极端情况下语音回调没回来，也不至于卡住
        speak(item.ch, startVoiceThenAdvance, startVoiceThenAdvance);
      } else if (!kidRewardShown) {
        scheduleAdvance(900);
      }
      // kidRewardShown 时不再朗读汉字：避免汉字 TTS 与「恩维/安安你真棒」专属表扬叠音，交给 KidReward.whenDone 统一跳题
    } else {
      // 答错：只标红所点项，不揭示答案、不锁定；稍后重新洗牌从头再选
      state.quizMissed = true;
      state.quizCombo = 0;
      var firstWrong = !state.quizWrongCredited;
      if (firstWrong) {
        state.quizWrongCredited = true;
        window.Progress.recordWrong(item.ch);
        if (window.Progress.recordWrongQuestion) {
          window.Progress.recordWrongQuestion("chinese:" + item.ch, "语文", item.ch + "（" + item.py + "）");
        }
        var lossRes = window.notifyFirstWrong ? window.notifyFirstWrong() : null;
        state.quizCardLost = !!(lossRes && lossRes.deducted);
      }
      if (!state.quizSeenWrong) state.quizSeenWrong = {};
      (state.quizPrevOrder || []).forEach(function (p) { if (p !== item.py) state.quizSeenWrong[p] = true; });
      playAnswerSound(false, 0, firstWrong ? { firstWrong: true, cardLost: !!state.quizCardLost } : undefined);
      setFeedback("再想想～", "bad");
      var cur = item;
      if (quizWrongTimer) clearTimeout(quizWrongTimer);
      quizWrongTimer = setTimeout(function () {
        quizWrongTimer = null;
        if (state.quizResolved || state.screen !== "quiz") return;
        var nextOpts = buildOptions(cur.py, state.quizSeenWrong, state.quizPrevOrder);
        state.quizPrevOrder = nextOpts.slice();
        renderQuizOptionButtons(nextOpts);
        setFeedback("换一组新选项，再想一想～", "bad");
        if (window.QuizOptions) window.QuizOptions.focusFirst($("quizOptions"));
      }, 700);
    }
  }

  function prevQuiz() {
    clearQuizTimers();
    if (state.quizIdx > 0) {
      state.quizIdx--;
      renderQuiz();
    }
  }

  function advanceQuiz() {
    state.quizIdx++;
    if (state.quizIdx < state.quizWords.length) renderQuiz();
    else endQuiz();
  }

  function endQuiz() {
    var total = state.quizWords.length;
    var rp = window.Progress.rewardProgress();
    var allFirst = state.quizFirstTry === total;
    var cumulativeFull = rp.right >= rp.goal;
    var gateActive = false;
    try { gateActive = !!(window.Progress && window.Progress.gateStatus && window.Progress.gateStatus().active); } catch (e) {}
    // 家长学习门槛启用时，奖励统一由「学习达标」弹窗发放，避免旧的全对/累计奖励绕过门槛或重复发放
    var eligible = (allFirst || cumulativeFull) && !gateActive;
    var rewardReason = "";
    if (eligible) {
      if (!allFirst && cumulativeFull) {
        rewardReason = "累计答对 " + rp.right + " 个字，解锁奖励！";
        window.Progress.resetRewardCounter();
      } else {
        rewardReason = "全部一次答对，太厉害啦！";
      }
      state.reason = rewardReason;
      window.Progress.markRewardPending();
    }
    showScreen("summary");
    $("summaryEmoji").textContent = state.quizFirstTry >= total - 2 ? "🎈" : "💪";
    var miss = total - state.quizFirstTry;
    if (eligible) {
      $("summaryTitle").textContent = allFirst ? "全部一次答对，太厉害啦！" : "累计答对解锁奖励啦！";
      $("summaryText").textContent = "本轮一次答对 " + state.quizFirstTry + " / " + total + " 个字。请在弹出的窗口里选择立即使用奖励，或点击「自动存储额度」存起来以后再用～";
    } else {
      $("summaryTitle").textContent = state.quizFirstTry >= total - 2 ? "这一轮很棒！" : "再接再厉！";
      $("summaryText").textContent = gateActive
        ? "本轮一次答对 " + state.quizFirstTry + " / " + total + " 个字。学习奖励进度见题目上方进度条，达标后会自动弹出视频/游戏选择页，点「自动存储额度」就能存起来～"
        : "本轮一次答对 " + state.quizFirstTry + " / " + total + " 个字，" +
          "累计奖励进度 " + rp.right + "/" + rp.goal +
          (miss > 0 ? "。有 " + miss + " 个字进了复习池，下次优先练它们～" : "。全对就能立刻看奖励！");
    }
    if (eligible) {
      if (window.ParentGate && window.ParentGate.offerReward) {
        window.ParentGate.offerReward(rewardReason, { onSave: function () { state.rewardReturn = null; } });
      } else {
        showRewardChoice();
      }
    }
    playVictorySound(allFirst);
  }

  // =========================================================
  // 奖励（视频 / 游戏 二选一，均支持进度保留）
  // =========================================================
  var rewardTimer = null, videoStarted = false;
  var currentVideoUrl = null;
  var rewardSaveLast = 0, rewardSaveAt = 0, rewardEnded = false;
  // 家长控制：游戏/视频今日已用时长计时器
  var parentUsageTimer = null, parentUsageKind = null, parentUsageAt = 0;

  function fmtUsageSec(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    if (sec < 60) return sec + " 秒";
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + " 分钟" + (s ? " " + s + " 秒" : "");
  }
  function refreshParentUsageUI() {
    var el = $("parentUsage");
    if (!el || !window.Progress || !window.Progress.getTodayUsage) return;
    var u = window.Progress.getTodayUsage();
    var txt = "今日已用：视频 " + fmtUsageSec(u.videoSec) + " · 游戏 " + fmtUsageSec(u.gameSec);
    try {
      var st = window.Progress.gateStatus();
      if (st && st.banked > 0) txt += " · 🎁 存下 " + st.banked + " 份奖励（下次视频/游戏 +" + st.bankBonusMin + " 分钟/份）";
    } catch (e) {}
    el.textContent = txt;
  }
  function stopUsageTicker() {
    if (parentUsageTimer) { clearInterval(parentUsageTimer); parentUsageTimer = null; }
    parentUsageKind = null;
    parentUsageAt = 0;
  }
  function startUsageTicker(kind) {
    stopUsageTicker();
    if (!window.Progress || !window.Progress.addUsage) return;
    parentUsageKind = kind;
    parentUsageAt = Date.now();
    parentUsageTimer = setInterval(function () {
      var now = Date.now();
      var elapsed = Math.round((now - parentUsageAt) / 1000);
      if (elapsed < 1) return;
      if (parentUsageKind === "video") {
        var v = $("rewardVideo");
        if (!v || v.paused || v.ended || v.currentTime <= 0) { parentUsageAt = now; return; }
      }
      parentUsageAt = now;
      window.Progress.addUsage(kind, elapsed);
      if (window.Progress.isLimitReached(kind)) {
        stopUsageTicker();
        onParentLimitReached(kind);
      }
    }, 1000);
  }
  function showLimitNotice(kind) {
    var msg = kind === "video" ? "今天的视频时间到啦，先休息一下，明天再来吧！" : "今天的游戏时间到啦，先休息一下，明天再来吧！";
    if (window.ParentGate && window.ParentGate.notice) window.ParentGate.notice(msg, { title: "今日时长已用完", emoji: "⏰" });
    else if (window.speak) window.speak(msg);
  }
  function onParentLimitReached(kind) {
    stopUsageTicker();
    if (kind === "video") {
      if (window.__rewardCleanup) { window.__rewardCleanup(); window.__rewardCleanup = null; }
      try { $("rewardVideo").pause(); } catch (e) {}
      $("rewardVideoWrap").classList.add("hidden");
    } else {
      unloadGameFrame();
      $("gameCenterWrap").classList.add("hidden");
    }
    showRewardChoice();
    showLimitNotice(kind);
  }
  function updateRewardLimitUI() {
    if (!window.Progress || !window.Progress.getRemainingSec) return;
    var rv = window.Progress.getRemainingSec("video");
    var rg = window.Progress.getRemainingSec("game");
    var gateMsg = (window.ParentGate && window.ParentGate.gateMessage) ? window.ParentGate.gateMessage() : "";
    var gateSt = window.Progress.gateStatus ? window.Progress.gateStatus() : null;
    function apply(btnId, subId, rem) {
      var btn = $(btnId), sub = $(subId);
      if (sub && sub.dataset.base) {
        var suffix = "";
        if (rem !== null) suffix = rem <= 0 ? " · 今日时长已用完" : " · 今日还剩 " + Math.max(1, Math.ceil(rem / 60)) + " 分钟" +
          (gateSt && gateSt.banked > 0 ? "（含存下的 +" + gateSt.bankBonusMin + " 分钟奖励）" : "");
        if (gateMsg) suffix += " · " + gateMsg;
        sub.textContent = sub.dataset.base + suffix;
      }
      if (btn) {
        var off = (rem !== null && rem <= 0) || !!gateMsg;
        btn.disabled = off;
        btn.classList.toggle("limit-off", off);
      }
    }
    apply("rewardVideoBtn", "rewardVideoSub", rv);
    apply("rewardGameBtn", "rewardGameSub", rg);
    var tip = $("rewardLimitTip"), msgs = [];
    if (gateMsg) msgs.push("🔒 " + gateMsg);
    if (rv !== null) msgs.push(rv <= 0 ? "今日视频时长已用完，明天再来～" : "今日视频还剩 " + Math.max(1, Math.ceil(rv / 60)) + " 分钟");
    if (rg !== null) msgs.push(rg <= 0 ? "今日游戏时长已用完，明天再来～" : "今日游戏还剩 " + Math.max(1, Math.ceil(rg / 60)) + " 分钟");
    if (gateSt && gateSt.banked > 0) msgs.push("🎁 存钱罐已有 " + gateSt.banked + " 份奖励，进入时本次时长 +" + gateSt.bankBonusMin + " 分钟");
    if (tip) {
      if (msgs.length) { tip.textContent = "👨‍👩‍👧 家长控制：" + msgs.join(" · "); tip.classList.remove("hidden"); }
      else { tip.textContent = ""; tip.classList.add("hidden"); }
    }
  }

  function currentScreenName() {
    var el = document.querySelector(".screen.active");
    return el ? String(el.id || "").replace(/-screen$/, "") : state.screen;
  }
  function restoreAfterGateReward(prev) {
    stopUsageTicker();
    if (window.__rewardCleanup) { window.__rewardCleanup(); window.__rewardCleanup = null; }
    unloadGameFrame();
    prev = prev || "home";
    if (prev === "home" || prev === "reward") { renderHome(); showScreen("home"); }
    else if (prev === "quiz") {
      showScreen("quiz");
      if (state.quizResolved && window.ChineseQuiz && window.ChineseQuiz.next) {
        try { window.ChineseQuiz.next(); } catch (e) {}
      }
    }
    else if (prev === "review") { renderReview(); showScreen("review"); }
    else if (prev === "list") { renderList(); showScreen("list"); }
    else { showScreen(prev); }
    if (window.ParentGate && window.ParentGate.refresh) { try { window.ParentGate.refresh(); } catch (e) {} }
    if (window.CardCollection && window.CardCollection.maybeShow) { try { setTimeout(function () { window.CardCollection.maybeShow(); }, 720); } catch (e) {} }
  }
  // 奖励选择面板：达标后可直接自动进入；「自动存储额度」是唯一存储入口
  function showRewardChoice(opts) {
    opts = opts || {};
    var inRewardFlow = state.screen === "reward";
    if (!inRewardFlow && window.ParentGate && window.ParentGate.gateMessage && window.ParentGate.gateMessage()) {
      var gmsg = window.ParentGate.gateMessage();
      if (window.ParentGate.notice) window.ParentGate.notice(gmsg, { title: "奖励还没解锁", emoji: "📚" });
      else window.ParentGate.toast(gmsg);
      return false;
    }
    var fromGate = opts.fromGate === true;
    if (!inRewardFlow) {
      if (fromGate) {
        state.gateRewardPrevScreen = currentScreenName();
        state.gateRewardCanSave = opts.canSave !== false;
      } else {
        state.gateRewardPrevScreen = null;
        state.gateRewardCanSave = false;
      }
    }
    stopUsageTicker();
    showScreen("reward");
    $("rewardChoice").classList.remove("hidden");
    $("rewardVideoWrap").classList.add("hidden");
    unloadGameFrame();
    $("gameCenterWrap").classList.add("hidden");
    $("rewardLoading").classList.add("hidden");
    $("rewardFallback").classList.add("hidden");
    $("rewardNextBtn").classList.add("hidden");
    $("rewardReason").textContent = opts.reason || state.reason || "你真棒！";
    // 视频续播提示
    var lastVid = lastVideoUrl();
    var vp = lastVid ? window.Progress.getVideoProgress(lastVid) : null;
    var fixedVideo = !isTvEdition() && isCustomRewardUrl(state.rewardSrc);
    var defaultSub = isTvEdition()
      ? "联网儿歌动画优先 · 断网自动切离线备用"
      : "联网儿童短视频优先 · 离线只做兜底";
    $("rewardVideoSub").dataset.base = (vp && vp.time > 0)
      ? "上次看到 " + fmtTime(vp.time) + "，可接着看"
      : (fixedVideo ? "播放你选定的联网小视频" : defaultSub);
    $("rewardVideoWrap").classList.remove("landscape-video");
    // 游戏进度提示
    var gp = window.Progress.getGameProgress("hanzi-slider");
    $("rewardGameSub").dataset.base = gp ? "上次玩过，接着玩" : "全屏小游戏：贪吃蛇、俄罗斯方块等";
    // 自动存储额度：只在达标自动弹出的选择页显示，点击才真正落库
    var saveBtn = $("rewardSaveQuotaBtn");
    var pendingReward = !window.ParentGate || !window.ParentGate.hasPendingReward || window.ParentGate.hasPendingReward();
    var canSave = state.gateRewardCanSave === true && pendingReward && opts.canSave !== false;
    if (saveBtn) {
      saveBtn.classList.toggle("hidden", !canSave);
      saveBtn.dataset.busy = "";
      var gs = window.Progress && window.Progress.gateStatus ? window.Progress.gateStatus() : null;
      var banked = gs ? gs.banked : 0, bonus = gs ? gs.bankBonusMin : 5, maxBank = 9;
      var full = canSave && banked >= maxBank;
      saveBtn.disabled = full;
      var sub = saveBtn.querySelector(".ro-text small");
      if (sub) sub.textContent = full
        ? "存钱罐已存满 " + maxBank + " 份，先用掉一份吧"
        : "存起来以后用 · 下次视频/游戏 +" + bonus + " 分钟/份（已存 " + banked + " 份）";
    }
    updateRewardLimitUI();
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(40);
    return true;
  }
  function saveQuotaFromScreen() {
    var btn = $("rewardSaveQuotaBtn");
    if (btn && btn.dataset.busy === "1") return;
    if (!window.ParentGate || !window.ParentGate.saveQuotaFromReward) return;
    if (btn) { btn.dataset.busy = "1"; btn.disabled = true; }
    var res = window.ParentGate.saveQuotaFromReward();
    if (!res || !res.ok) {
      if (btn) { btn.dataset.busy = ""; btn.disabled = false; }
      return;
    }
    var prev = state.gateRewardPrevScreen || "home";
    state.gateRewardPrevScreen = null;
    restoreAfterGateReward(prev);
  }
  window.__openGateRewardChoice = function (opts) {
    opts = opts || {};
    state.reason = opts.reason || state.reason || "学习达标啦！";
    return showRewardChoice({ fromGate: true, canSave: opts.canSave !== false, reason: state.reason });
  };
  window.__showRewardChoice = showRewardChoice;

  function fmtTime(sec) {
    sec = Math.floor(sec || 0);
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  // 上次播放的视频地址（从进度里取最近更新的）
  function lastVideoUrl() {
    var best = null, bestT = 0;
    try {
      var raw = localStorage.getItem("shizi_reward_v2");
      if (!raw) return null;
      var videos = (JSON.parse(raw).video) || {};
      Object.keys(videos).forEach(function (u) { if (videos[u].updated > bestT) { bestT = videos[u].updated; best = u; } });
    } catch (e) {}
    return best;
  }

  function playReward() {
    if (window.Progress && window.Progress.isLimitReached && window.Progress.isLimitReached("video")) {
      showRewardChoice();
      showLimitNotice("video");
      return;
    }
    // 家长控制：学习达标才允许进入，一进入即消耗一次许可
    if (window.ParentGate && window.ParentGate.enter && !window.ParentGate.enter("video")) {
      showRewardChoice();
      return;
    }
    $("rewardChoice").classList.add("hidden");
    unloadGameFrame();
    $("rewardVideoWrap").classList.remove("hidden");
    var video = $("rewardVideo"), loading = $("rewardLoading"), fallback = $("rewardFallback"), nextBtn = $("rewardNextBtn");
    loading.classList.remove("hidden"); fallback.classList.add("hidden"); nextBtn.classList.add("hidden");
    video.classList.remove("hidden"); videoStarted = false;

    var tv = isTvEdition();
    var offlinePool = REWARD_VIDEOS.filter(function (v) { return v.offline; });
    var onlinePool = tv ? TV_REWARD_VIDEOS.slice() : REWARD_VIDEOS.filter(function (v) { return v.online && !v.offline; });
    // 离线内置短片只做兜底：即使旧版本 localStorage 里存过离线预设，也按默认联网优先队列处理
    var custom = !tv && isCustomRewardUrl(state.rewardSrc);
    var queue = [];
    if (custom) {
      var fixedName = (REWARD_VIDEOS.filter(function (v) { return v.url === state.rewardSrc; })[0] || {}).name || "家长自定义的联网小视频";
      queue.push({ name: fixedName, url: state.rewardSrc, online: /^https?:/i.test(state.rewardSrc), offline: !/^https?:/i.test(state.rewardSrc), custom: true });
      var freshOffline0 = offlinePool.filter(function (v) { return !window.Progress.isWatched(v.url); });
      if (!freshOffline0.length) freshOffline0 = offlinePool.slice();
      queue = queue.concat(shuffle(freshOffline0).map(function (v) { return { name: v.name, url: v.url, online: false, offline: true }; }));
    } else {
      // 联网视频优先：只取未看过的；全部看过则自动开启新一轮，避免“全部看完”卡死
      var freshOnline = onlinePool.filter(function (v) { return !window.Progress.isWatched(v.url); });
      if (!freshOnline.length) freshOnline = onlinePool.slice();
      var freshOffline = offlinePool.filter(function (v) { return !window.Progress.isWatched(v.url); });
      if (!freshOffline.length) freshOffline = offlinePool.slice();
      var onQ = shuffle(freshOnline).map(function (v) { return { name: v.name, url: v.url, online: true, offline: false }; });
      var offQ = shuffle(freshOffline).map(function (v) { return { name: v.name, url: v.url, online: false, offline: true }; });
      var onlineNow = true;
      try { onlineNow = navigator.onLine !== false; } catch (e) {}
      // 有网时全部联网视频排在前面；离线时直接先播离线备用，联网视频留在后面
      queue = onlineNow ? onQ.concat(offQ) : offQ.concat(onQ);
      if (!queue.length) {
        showFallback();
        return;
      }
    }
    var qIdx = 0;
    var onlineFails = 0;
    var MAX_ONLINE_FAILS = 2;
    var debug = {
      tv: tv,
      queue: queue.map(function (x) { return { name: x.name, url: x.url, online: !!x.online, offline: !!x.offline }; }),
      qIdx: 0, onlineFails: 0
    };
    window.__rewardDebug = function () { return debug; };

    function syncVideoLayout() {
      var wrap = $("rewardVideoWrap");
      if (!wrap) return;
      // 老电视 WebView 在 loadedmetadata/playing 早期 videoWidth 可能仍为 0，
      // 等尺寸就绪后再切换横屏/竖屏舞台；在 timeupdate 和延时回调里持续校正。
      if (!video.videoWidth || !video.videoHeight) return;
      if (video.videoWidth > video.videoHeight) wrap.classList.add("landscape-video");
      else wrap.classList.remove("landscape-video");
    }

    function playCurrent() {
      videoStarted = false;
      rewardSaveLast = 0; rewardSaveAt = Date.now(); rewardEnded = false;
      debug.qIdx = qIdx; debug.onlineFails = onlineFails;
      var item = queue[qIdx];
      currentVideoUrl = item.url;
      loading.textContent = item.online
        ? "🌐 正在联网加载儿童视频（" + (qIdx + 1) + "/" + queue.length + "）…"
        : "📦 联网视频暂不可用，正在播放离线备用视频（" + (qIdx + 1) + "/" + queue.length + "）…";
      $("rewardVideoWrap").classList.remove("landscape-video");
      clearRewardTimer();

      var saved = window.Progress.getVideoProgress(item.url);
      function onMeta() {
        syncVideoLayout();
        // 老电视硬解上限 1920x1080：遇到 720x1280 竖屏会“有声音没画面”，提前跳过并换下一支
        if (tv && video.videoHeight > 1080) { nextVideo(); return; }
        if (saved && saved.time > 1 && saved.time < (video.duration || 0) - 2) {
          try { video.currentTime = saved.time; loading.textContent = "▶️ 从 " + fmtTime(saved.time) + " 接着看…"; } catch (e) {}
        }
      }
      function onTime() {
        syncVideoLayout();
        if (video.currentTime > 0) {
          var now = Date.now();
          // 节流：每前进 5 秒或每 5 秒才写一次 localStorage，避免每帧读写卡顿
          if (video.currentTime - rewardSaveLast >= 5 || now - rewardSaveAt >= 5000) {
            rewardSaveLast = video.currentTime; rewardSaveAt = now;
            window.Progress.saveVideoProgress(item.url, video.currentTime, video.duration);
          }
        }
      }
      function onPlaying() {
        syncVideoLayout();
        if (tv && video.videoHeight > 1080) { nextVideo(); return; }
        videoStarted = true;
        loading.classList.add("hidden");
        if (item.online) onlineFails = 0;
        clearRewardTimer();
        // 老电视尺寸就绪较晚，起播后再延时校正两次舞台比例
        setTimeout(syncVideoLayout, 250);
        setTimeout(syncVideoLayout, 900);
      }
      function onEnded() {
        rewardEnded = true;
        window.Progress.saveVideoProgress(item.url, 0, video.duration); // 看完清零
        window.Progress.markWatched(item.url); // 标记已看完，以后不再播放
        cleanup(); afterReward();
      }
      function onError() { syncVideoLayout(); nextVideo(); }
      video.onloadedmetadata = onMeta;
      video.onloadeddata = syncVideoLayout;
      video.onresize = syncVideoLayout;
      video.ontimeupdate = onTime;
      video.onplaying = onPlaying; video.onended = onEnded; video.onerror = onError;
      video.src = resolveRewardVideoUrl(item.url);
      video.load();
      startUsageTicker("video");
      // 老电视（Android 6 / Chromium 55）首次启动原生播放器时偶发 ERROR_SERVER_DIED，
      // play() Promise 会被拒绝，稍等重试即可正常起播；连续失败再提示用户点按视频。
      var playAttempts = 0;
      function tryPlayReward() {
        var p = video.play();
        if (p && p.catch) p.catch(function () {
          if (rewardEnded || currentVideoUrl !== item.url) return;
          if (playAttempts < 3) {
            playAttempts += 1;
            clearRewardTimer();
            loading.textContent = item.online ? "🌐 联网视频加载中…" : "📦 正在准备离线视频…";
            setTimeout(function () {
              if (!rewardEnded && currentVideoUrl === item.url) tryPlayReward();
            }, 450);
            return;
          }
          clearRewardTimer();
          loading.textContent = "👆 点一下视频开始播放";
          try { video.controls = true; } catch (e) {}
        });
      }
      tryPlayReward();
      rewardTimer = setTimeout(function () { if (!videoStarted) nextVideo(); }, item.online ? 7000 : REWARD_TIMEOUT);
    }

    function nextVideo() {
      clearRewardTimer();
      var failed = queue[qIdx];
      if (failed && failed.online) {
        onlineFails += 1;
        debug.onlineFails = onlineFails;
      }
      qIdx++;
      if (qIdx < queue.length) {
        var offlineNow = false;
        try { offlineNow = navigator.onLine === false; } catch (e) {}
        // 只有断网、或连续 2 次联网视频失败时才启用离线备用；只要网络正常就不提前切离线
        if (failed && failed.online && (offlineNow || onlineFails >= MAX_ONLINE_FAILS)) {
          for (var j = qIdx; j < queue.length; j++) {
            if (queue[j].offline) {
              var pick = queue.splice(j, 1)[0];
              queue.splice(qIdx, 0, pick);
              break;
            }
          }
        }
        debug.qIdx = qIdx;
        playCurrent();
      } else {
        showFallback(); // 全部失败才回退庆祝动画
      }
    }

    function clearRewardTimer() {
      if (rewardTimer) { clearTimeout(rewardTimer); rewardTimer = null; }
    }
    function cleanup() {
      stopUsageTicker();
      clearRewardTimer();
      if (!rewardEnded && currentVideoUrl && video.currentTime > 1 && !video.paused) {
        // 中途退出时补存一次进度（与节流逻辑互补）
        window.Progress.saveVideoProgress(currentVideoUrl, video.currentTime, video.duration);
      }
      video.onloadedmetadata = video.onloadeddata = video.onresize = video.ontimeupdate = video.onplaying = video.onended = video.onerror = null;
    }
    window.__rewardCleanup = cleanup;
    playCurrent();
  }

  // 游戏中途退出：保存进度
  function finishGame() {
    stopUsageTicker();
    window.Progress.clearRewardPending();
    unloadGameFrame();
    afterReward();
  }

  function showFallback() {
    if (window.__rewardCleanup) window.__rewardCleanup();
    unloadGameFrame();
    $("rewardChoice").classList.add("hidden");
    $("rewardVideoWrap").classList.add("hidden");
    $("rewardVideo").classList.add("hidden");
    $("rewardLoading").classList.add("hidden");
    // 还原默认兜底文案（可能被“视频都看完啦”分支改写过）
    var fb = $("rewardFallback");
    fb.querySelector("h2").textContent = "你真棒！";
    fb.querySelector("p").textContent = "全部答对啦，给自己鼓鼓掌！";
    fb.classList.remove("hidden");
    $("rewardNextBtn").classList.remove("hidden");
    launchConfetti();
    speak("你真棒");
    beep(660, "sine", 0.2);
    setTimeout(function () { beep(880, "sine", 0.25); }, 220);
  }
  function launchConfetti() {
    var box = $("confetti"); box.innerHTML = "";
    var emojis = ["🎉", "⭐", "🌟", "🎊", "💛", "🌈", "🍎", "🍊"];
    for (var i = 0; i < 40; i++) {
      var s = document.createElement("span");
      s.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      s.style.left = Math.random() * 100 + "vw";
      s.style.animationDuration = (2 + Math.random() * 2.5) + "s";
      s.style.animationDelay = (Math.random() * 1.5) + "s";
      box.appendChild(s);
    }
    setTimeout(function () { box.innerHTML = ""; }, 6500);
  }
  // ---------- 游戏中心 ----------
  function openGameCenter(skipGate) {
    var skip = skipGate === true; // 仅内部“从游戏返回游戏列表”显式传 true，避免点击事件对象被误判
    stopUsageTicker();
    if (!skip && window.Progress && window.Progress.isLimitReached && window.Progress.isLimitReached("game")) {
      showRewardChoice();
      showLimitNotice("game");
      return;
    }
    // 家长控制：学习达标才允许进入，一进入即消耗一次许可；从游戏返回游戏列表不重复消耗
    if (!skip && window.ParentGate && window.ParentGate.enter && !window.ParentGate.enter("game")) {
      showRewardChoice();
      return;
    }
    $("rewardChoice").classList.add("hidden");
    $("rewardVideoWrap").classList.add("hidden");
    unloadGameFrame();
    $("gameCenterWrap").classList.remove("hidden");
    renderGameList();
  }

  function renderGameList() {
    var box = $("gameList");
    box.innerHTML = "";
    var tip = document.createElement("p");
    tip.className = "game-count-tip";
    tip.textContent = "共 " + GAMES.length + " 款小游戏 · 全屏畅玩 · 离线可用";
    box.appendChild(tip);
    GAMES.forEach(function (g) {
      var gp = window.Progress.getGameProgress(g.id);
      var card = document.createElement("button");
      card.className = "game-card";
      var history = gp ? (g.resume === false ? '<em>🏆 已有最高分记录</em>' : '<em>💾 上次玩过，可继续</em>') : '';
      card.innerHTML = '<span class="gc-icon">' + g.icon + '</span>' +
        '<span class="gc-text"><b>' + g.name + '</b><small>' + g.desc + '</small>' +
        history + '</span>' +
        '<span class="gc-arrow">›</span>';
      card.addEventListener("click", function () { launchGame(g); });
      box.appendChild(card);
    });
  }

  function launchGame(g) {
    stopUsageTicker();
    if (window.Progress && window.Progress.isLimitReached && window.Progress.isLimitReached("game")) {
      showRewardChoice();
      showLimitNotice("game");
      return;
    }
    $("gameCenterWrap").classList.add("hidden");
    $("rewardGameWrap").classList.remove("hidden");
    $("gameTitle").textContent = g.name;
    $("gameFrame").src = g.path;
    startUsageTicker("game");
  }

  // 接收游戏进度上报
  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "gameProgress" && e.data.game) {
      window.Progress.saveGameProgress(e.data.game, e.data.state);
    }
  });

  function afterReward() {
    stopUsageTicker();
    unloadGameFrame();
    if (window.__rewardCleanup) { window.__rewardCleanup(); window.__rewardCleanup = null; }
    window.Progress.clearRewardPending();
    // 数学闯关奖励：看完奖励回到数学结算页
    if (state.rewardReturn) {
      var cb = state.rewardReturn;
      state.rewardReturn = null;
      try { cb(); } catch (e) {}
      return;
    }
    // 达标后自动弹出的奖励：用完回到进入奖励前的学习界面，不误跳语文测试
    if (state.gateRewardPrevScreen) {
      var prev = state.gateRewardPrevScreen;
      state.gateRewardPrevScreen = null;
      restoreAfterGateReward(prev);
      return;
    }
    // 全对后自动开启下一轮（同类型）；复习池已清空则回首页，避免再弹“没有复习记录”
    if (state.quizIsReview) {
      if (window.Progress.reviewPool(1).length) startQuiz(null, true);
      else { renderHome(); showScreen("home"); }
    } else {
      startQuiz(state.quizLessonId, false);
    }
  }

  // 数学/常识闯关达成奖励条件后，先弹「立即使用 / 存起来」，不直接跳奖励页
  window.showRewardForMath = function (reason, callback) {
    state.reason = reason || "数学闯关真棒！";
    state.rewardReturn = typeof callback === "function" ? callback : null;
    if (window.ParentGate && window.ParentGate.offerReward) {
      var ok = window.ParentGate.offerReward(state.reason, {
        onNow: function () { window.__showRewardChoice(); },
        onSave: function () { state.rewardReturn = null; }
      });
      if (!ok) state.rewardReturn = null;
      return;
    }
    window.Progress.markRewardPending();
    showRewardChoice();
  };

  // =========================================================
  // 复习页
  // =========================================================
  function renderReview() {
    var pool = window.Progress.reviewPool();
    var box = $("reviewList");
    if (!pool.length) {
      box.innerHTML = '<p class="empty-tip">还没有复习记录。先去课文里点字、做测试吧！</p>';
      $("reviewSummary").textContent = "";
      return;
    }
    $("reviewSummary").textContent = "共 " + pool.length + " 个字需要复习（分数越低越优先）";
    box.innerHTML = "";
    pool.forEach(function (it) {
      var row = document.createElement("div");
      row.className = "review-row";
      var bar = Math.max(0, Math.min(100, it.score));
      row.innerHTML = '<span class="rr-ch">' + it.ch + '</span>' +
        '<span class="rr-py">' + (charPinyinAny(it.ch) || '') + '</span>' +
        '<div class="rr-bar"><div style="width:' + bar + '%"></div></div>' +
        '<span class="rr-score">' + it.score + '分</span>' +
        '<span class="rr-meta">错' + it.wrong + ' 点' + it.clicks + '</span>';
      row.querySelector('.rr-ch').addEventListener('click', function () {
        showCharPopup(it.ch, charPinyinAny(it.ch));
      });
      box.appendChild(row);
    });
  }

  // =========================================================
  // 设置
  // =========================================================
  function openSettingsUnlocked() {
    if (window.KidReward && window.KidReward.openSettingsUI) { try { window.KidReward.openSettingsUI(); } catch (e) {} }
    // 默认池留空；固定选了某一支或自定义地址时显示出来，方便家长修改
    $("videoUrlInput").value = (!isTvEdition() && isCustomRewardUrl(state.rewardSrc)) ? state.rewardSrc : "";
    var rwBtn = $("resetWatchedBtn");
    if (rwBtn) rwBtn.textContent = "↺ 重置已看过的奖励视频";
    // 回填家长控制
    if (window.Progress && window.Progress.getParentSettings) {
      var ps = window.Progress.getParentSettings();
      if ($("parentLimitEnabled")) $("parentLimitEnabled").checked = !!ps.enabled;
      if ($("parentVideoMin")) $("parentVideoMin").value = ps.videoMin;
      if ($("parentGameMin")) $("parentGameMin").value = ps.gameMin;
      refreshParentUsageUI();
    }
    // 回填学习解锁门槛
    if (window.Progress && window.Progress.getGateSettings) {
      var gs = window.Progress.getGateSettings();
      if ($("gateEnabled")) $("gateEnabled").checked = !!gs.gateEnabled;
      if ($("gateStudyMin")) $("gateStudyMin").value = gs.studyMin;
      if ($("gateRightGoal")) $("gateRightGoal").value = gs.rightGoal;
      refreshGateProgress();
    }
    // 主题按钮高亮
    var curTheme = window.Theme && window.Theme.get();
    document.querySelectorAll(".theme-btn").forEach(function (b) {
      b.classList.toggle("sel", b.getAttribute("data-theme") === curTheme);
    });
    // 背景轻音乐：载入已保存配置到设置草稿
    if (window.Bgm && window.Bgm.openSettingsUI) { try { window.Bgm.openSettingsUI(); } catch (e) {} }
    $("settingsModal").classList.remove("hidden");
    // 应用内更新：打开设置时刷新版本信息并自动检查更新（无网络失败不打扰）
    if (window.AppUpdate && window.AppUpdate.onSettingsOpen) { try { window.AppUpdate.onSettingsOpen(); } catch (e) {} }
  }
  function refreshGateProgress() {
    var el = $("gateProgress");
    if (!el || !window.Progress || !window.Progress.gateStatus) return;
    var st = window.Progress.gateStatus();
    var bankTxt = st.banked > 0 ? " · 🎁 存下 " + st.banked + " 份奖励（下次视频/游戏 +" + st.bankBonusMin + " 分钟/份）" : "";
    el.textContent = (st.active
      ? "今日进度：学习 " + Math.floor(st.studySec / 60) + "/" + st.studyMin + " 分钟 · 答对 " + st.rightCount + "/" + st.rightGoal + " 题" +
        (st.unlocked ? " · ✅ 已解锁一次奖励" : " · " + st.msg)
      : "尚未启用学习门槛；设置家长密码后自动开启。") + bankTxt;
    el.classList.toggle("gate-unlocked", !!st.unlocked);
  }
  window.__openSettingsUnlocked = openSettingsUnlocked;
  function closeSettings() {
    if (window.Bgm && window.Bgm.cancelSettings) { try { window.Bgm.cancelSettings(); } catch (e) {} }
    $("settingsModal").classList.add("hidden");
    if (window.ParentGate && window.ParentGate.refresh) { try { window.ParentGate.refresh(); } catch (e) {} }
  }
  function saveSettings() {
    if (window.KidReward && window.KidReward.saveSettingsUI) { try { window.KidReward.saveSettingsUI(); } catch (e) {} }
    var v = $("videoUrlInput").value.trim();
    // 内置离线短片只做断网兜底，不能设为固定视频；电视版统一使用电视专用联网池
    if (isTvEdition() || isBuiltinOfflineVideo(v)) v = "";
    state.rewardSrc = v || DEFAULT_REWARD_VIDEO; // 清空即恢复默认
    try {
      if (state.rewardSrc === DEFAULT_REWARD_VIDEO) localStorage.removeItem("rewardVideoUrl");
      else localStorage.setItem("rewardVideoUrl", state.rewardSrc);
    } catch (e) {}
    if (window.Progress && window.Progress.setParentSettings) {
      window.Progress.setParentSettings({
        enabled: !!($("parentLimitEnabled") && $("parentLimitEnabled").checked),
        videoMin: $("parentVideoMin") ? $("parentVideoMin").value : 20,
        gameMin: $("parentGameMin") ? $("parentGameMin").value : 20
      });
    }
    if (window.Progress && window.Progress.setGateSettings) {
      window.Progress.setGateSettings({
        gateEnabled: !!($("gateEnabled") && $("gateEnabled").checked),
        studyMin: $("gateStudyMin") ? $("gateStudyMin").value : 15,
        rightGoal: $("gateRightGoal") ? $("gateRightGoal").value : 20
      });
    }
    // 背景轻音乐配置保存（关闭弹窗时 cancelSettings 会保留刚提交的 saved）
    if (window.Bgm && window.Bgm.commitSettings) { try { window.Bgm.commitSettings(); } catch (e) {} }
    closeSettings();
  }

  function leaveRewardToHome() {
    if (window.ParentGate && window.ParentGate.hasPendingReward && window.ParentGate.hasPendingReward()) {
      if (window.ParentGate.notice) {
        window.ParentGate.notice("请先选择视频或游戏；如果想留到以后用，请点击「自动存储额度」保存奖励。", { title: "先选择奖励吧", emoji: "🎁" });
      }
      return;
    }
    state.gateRewardPrevScreen = null;
    stopUsageTicker();
    if (window.__rewardCleanup) { window.__rewardCleanup(); window.__rewardCleanup = null; }
    unloadGameFrame();
    window.Progress.clearRewardPending();
    if (state.rewardReturn) { state.rewardReturn = null; if (window.MathApp && window.MathApp.backToTopics) window.MathApp.backToTopics(); }
    renderHome(); showScreen("home");
  }

  // 安卓硬件返回键 / 浏览器返回统一入口：有浮层先关浮层，再逐级回退；返回 true 表示已处理
  function isVisibleEl(id) {
    var el = $(id);
    return !!(el && !el.classList.contains("hidden"));
  }
  window.__appBack = function () {
    try {
      // 卡片奖励弹窗 / 卡片图鉴优先响应返回：阶段一确认收卡，阶段二关闭，图鉴关闭
      if (window.CardCollection && window.CardCollection.handleBack && window.CardCollection.handleBack()) return true;
      // 语音提示弹窗（未达标 / 存储成功 / 时长用完等）可先按返回关闭
      if (window.ParentGate && window.ParentGate.isNoticeOpen && window.ParentGate.isNoticeOpen()) {
        window.ParentGate.closeNotice(); return true;
      }
      // 家长 PIN 弹窗优先关闭
      if (window.ParentGate && window.ParentGate.isPinOpen && window.ParentGate.isPinOpen()) {
        window.ParentGate.closePin(); return true;
      }
      // 小朋友奖励选择弹窗必须先选一位小朋友，按返回键不关闭
      if (isVisibleEl("kidRewardModal")) return true;
      // 奖励确认弹窗必须先选择「立即使用」或「存起来以后用」
      if (isVisibleEl("gateRewardModal")) return true;
      if (isVisibleEl("settingsModal")) { closeSettings(); return true; }
      if (!$("popupCharScreen").classList.contains("hidden")) { closeCharPopup(); return true; }
      if (!$("mathCharModal").classList.contains("hidden")) { $("mathCharModal").classList.add("hidden"); return true; }
      if (state.screen === "reward") {
        if (isVisibleEl("rewardGameWrap")) {
          stopUsageTicker();
          unloadGameFrame();
          openGameCenter(true);
          return true;
        }
        if (isVisibleEl("gameCenterWrap")) {
          $("gameCenterWrap").classList.add("hidden");
          showRewardChoice();
          return true;
        }
        if (isVisibleEl("rewardVideoWrap")) {
          stopUsageTicker();
          if (window.__rewardCleanup) { window.__rewardCleanup(); window.__rewardCleanup = null; }
          try { $("rewardVideo").pause(); } catch (e) {}
          showRewardChoice();
          return true;
        }
        leaveRewardToHome();
        return true;
      }
      if (state.screen === "wrongBook" || state.screen === "mixed" || state.screen === "mixed-result") {
        showScreen("home"); return true;
      }
      if (state.screen === "adventure") {
        if (window.AdventureApp && window.AdventureApp.handleBack && window.AdventureApp.handleBack()) return true;
        renderList(); showScreen("list"); return true;
      }
      if (state.screen === "math-adventure") {
        if (window.MathAdventureApp && window.MathAdventureApp.handleBack && window.MathAdventureApp.handleBack()) return true;
        showScreen("math"); return true;
      }
      if (state.screen === "reader") {
        renderList(); showScreen("list"); return true;
      }
      if (state.screen === "quiz") {
        if (state.quizIsReview) { renderReview(); showScreen("review"); }
        else if (state.currentLesson) openLesson(state.currentLesson);
        else showScreen("home");
        return true;
      }
      if (state.screen === "summary") {
        renderHome(); showScreen("home"); return true;
      }
      if (state.screen === "list" || state.screen === "review") {
        renderHome(); showScreen("home"); return true;
      }
      if (state.screen === "cet46") {
        if (window.Cet46App && window.Cet46App.handleBack) return window.Cet46App.handleBack();
        return true;
      }
      if (state.screen === "math") {
        if (window.MathApp && window.MathApp.handleBack && window.MathApp.handleBack()) return true;
        renderHome(); showScreen("home"); return true;
      }
      if (state.screen === "english") {
        if (window.EnglishApp && window.EnglishApp.handleBack && window.EnglishApp.handleBack()) return true;
        renderHome(); showScreen("home"); return true;
      }
      if (state.screen === "general") {
        if (window.GeneralApp && window.GeneralApp.handleBack && window.GeneralApp.handleBack()) return true;
        renderHome(); showScreen("home"); return true;
      }
      return false; // 已经在首页：交给系统退出 APP
    } catch (e) { return false; }
  };

  // =========================================================
  // 事件绑定
  // =========================================================
  function bind() {
    bindKidReward();
    // 游戏 iframe 加载后挂钩 AudioContext，退出游戏时可主动关闭，避免残留音效
    var gf = $("gameFrame");
    if (gf) gf.addEventListener("load", function () {
      try {
        var w = gf.contentWindow;
        if (w && w.location && w.location.href !== "about:blank") hookGameAudio(w);
      } catch (e) {}
    });
    // 语文闯关：上下滑动切题（跟手位移 + 松手动画，像滑视频）
    var quizArea = $("quiz-screen");
    var qsy = null, qsX = null, qdy = 0, qdrag = false;
    var qSlide = $("quizSlideInner");
    quizArea.addEventListener("touchstart", function (e) {
      if (state.screen !== "quiz" || e.touches.length !== 1) return;
      if (!$("popupCharScreen") || !$("popupCharScreen").classList.contains("hidden")) return;
      qsy = e.touches[0].clientY; qsX = e.touches[0].clientX; qdy = 0; qdrag = true;
      qSlide.classList.remove("snap-back", "slide-in-from-below", "slide-in-from-above");
      qSlide.classList.add("dragging");
    }, { passive: true });
    quizArea.addEventListener("touchmove", function (e) {
      if (!qdrag || qsy === null) return;
      qdy = e.touches[0].clientY - qsy;
      var dx = e.touches[0].clientX - qsX;
      if (Math.abs(dx) > Math.abs(qdy)) return;
      qSlide.style.transform = "translateY(" + (qdy * 0.6) + "px)";
      qSlide.style.opacity = String(Math.max(0.4, 1 - Math.abs(qdy) / 500));
    }, { passive: true });
    quizArea.addEventListener("touchend", function (e) {
      if (!qdrag || qsy === null) return;
      qdrag = false; qSlide.classList.remove("dragging"); qsX = qsy = null;
      var THRESH = 70;
      var dir = qdy < -THRESH ? "up" : (qdy > THRESH ? "down" : null);
      if (!dir) {
        qSlide.classList.add("snap-back");
        qSlide.style.transform = "translateY(0)"; qSlide.style.opacity = "1";
        return;
      }
      qSlide.classList.add(dir === "up" ? "slide-out-up" : "slide-out-down");
      qSlide.style.transform = ""; qSlide.style.opacity = "";
      setTimeout(function () {
        if (dir === "up") {
          clearQuizTimers();
          if (state.quizIdx < state.quizWords.length - 1) { state.quizIdx++; renderQuiz(); }
          else advanceQuiz();
        } else prevQuiz();
        var el = $("quizSlideInner");
        el.classList.remove("slide-out-up", "slide-out-down");
        el.style.transform = ""; el.style.opacity = "";
        el.classList.add(dir === "up" ? "slide-in-from-below" : "slide-in-from-above");
        setTimeout(function () { el.classList.remove("slide-in-from-below", "slide-in-from-above"); }, 300);
      }, 240);
    }, { passive: true });

    // 全局按钮轻点音效（选项按钮有自己的答题音效，不重复叠加）
    document.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("button") : null;
      if (!b) return;
      if (b.classList.contains("math-opt") || b.classList.contains("opt-btn") || b.classList.contains("adv-opt")) return;
      tapSfx();
    });
    // 首次触摸/点击时初始化 AudioContext（浏览器要求用户手势后才能出声）
    document.addEventListener("pointerdown", ensureAudio, { once: true });
    $("navHome").addEventListener("click", function () { renderHome(); showScreen("home"); });
    $("navList").addEventListener("click", function () { renderList(); showScreen("list"); });
    var navReviewBtn = $("navReview");
    if (navReviewBtn) navReviewBtn.addEventListener("click", function () { renderReview(); showScreen("review"); });
    $("backFromList").addEventListener("click", function () { renderHome(); showScreen("home"); });
    $("backFromReview").addEventListener("click", function () { renderHome(); showScreen("home"); });
    $("reviewStartBtn").addEventListener("click", function () { startQuiz(null, true); });

    $("startReadBtn").addEventListener("click", function () { renderList(); showScreen("list"); });
    $("startQuizHomeBtn").addEventListener("click", function () {
      // 默认从当前册第一篇开始测试
      var first = window.LESSONS.find(function (l) { return l.term === state.term; });
      if (first) startQuiz(first.id, false);
    });
    $("homeReviewBtn").addEventListener("click", function () { renderReview(); showScreen("review"); });

    $("termShang").addEventListener("click", function () { state.term = "上"; renderList(); });
    $("termXia").addEventListener("click", function () { state.term = "下"; renderList(); });

    $("backFromReader").addEventListener("click", function () { renderList(); showScreen("list"); });
    $("quizBtnReader").addEventListener("click", function () { startQuiz(state.currentLesson.id, false); });
    $("readBtn").addEventListener("click", readWholeLesson);
    $("closePopup").addEventListener("click", closeCharPopup);
    $("popupSpeak").addEventListener("click", function () { speakCharWithGroup($("popupChar").textContent); });

    $("backFromQuiz").addEventListener("click", function () {
      if (state.quizIsReview) { renderReview(); showScreen("review"); }
      else if (state.currentLesson) { openLesson(state.currentLesson); }
      else showScreen("home");
    });
    function speakQuizChar() {
      var item = state.quizWords[state.quizIdx];
      if (!item) return;
      speak(item.ch);
    }
    $("quizSpeakBtn").addEventListener("click", speakQuizChar);
    $("quizChar").addEventListener("click", speakQuizChar);

    $("summaryNextBtn").addEventListener("click", function () {
      if (state.quizIsReview) startQuiz(null, true);
      else startQuiz(state.quizLessonId, false);
    });
    $("summaryBackBtn").addEventListener("click", function () { renderHome(); showScreen("home"); });
    $("rewardNextBtn").addEventListener("click", afterReward);
    $("rewardHomeBtn").addEventListener("click", leaveRewardToHome);
    $("gameCenterHomeBtn").addEventListener("click", function () {
      stopUsageTicker();
      unloadGameFrame();
      $("gameCenterWrap").classList.add("hidden");
      state.gateRewardPrevScreen = null;
      state.gateRewardCanSave = false;
      window.Progress.clearRewardPending();
      if (state.rewardReturn) { state.rewardReturn = null; renderHome(); showScreen("home"); return; }
      renderHome(); showScreen("home");
    });
    $("rewardVideoBtn").addEventListener("click", playReward);
    $("rewardGameBtn").addEventListener("click", function () { openGameCenter(); });
    if ($("rewardSaveQuotaBtn")) $("rewardSaveQuotaBtn").addEventListener("click", saveQuotaFromScreen);
    $("gameCenterBackBtn").addEventListener("click", function () {
      $("gameCenterWrap").classList.add("hidden");
      showRewardChoice();
    });
    $("gameBackBtn").addEventListener("click", function () {
      stopUsageTicker();
      unloadGameFrame(); // 主动静音并销毁游戏文档，避免退出后残留背景音
      openGameCenter(true);
    });
    $("rewardVideoBackBtn").addEventListener("click", function () {
      stopUsageTicker();
      if (window.__rewardCleanup) window.__rewardCleanup();
      showRewardChoice();
    });

    $("soundBtn").addEventListener("click", function () {
      state.soundOn = !state.soundOn;
      try { localStorage.setItem("shizi_sound_on", state.soundOn ? "1" : "0"); } catch (e) {}
      this.classList.toggle("off", !state.soundOn);
      this.textContent = state.soundOn ? "🔊" : "🔇";
      this.setAttribute("aria-label", state.soundOn ? "声音开" : "声音关");
      if (!state.soundOn) stopSpeaking();
      if (window.Bgm && window.Bgm.syncSound) { try { window.Bgm.syncSound(); } catch (e) {} }
    });
    $("settingsBtn").addEventListener("click", function () {
      if (window.ParentGate && window.ParentGate.openSettings) window.ParentGate.openSettings();
      else openSettingsUnlocked();
    });
    $("settingsCancel").addEventListener("click", closeSettings);
    $("settingsSave").addEventListener("click", saveSettings);
    // 主题切换
    document.querySelectorAll(".theme-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var t = b.getAttribute("data-theme");
        if (window.Theme) { window.Theme.set(t); window.Theme.apply(); }
        document.querySelectorAll(".theme-btn").forEach(function (x) { x.classList.toggle("sel", x === b); });
      });
    });
    var parentResetBtn = $("parentResetUsageBtn");
    if (parentResetBtn) parentResetBtn.addEventListener("click", function () {
      if (window.Progress && window.Progress.resetTodayUsage) window.Progress.resetTodayUsage();
      refreshParentUsageUI();
      var btn = this;
      btn.textContent = "已重置今日已用时间 ✓";
      setTimeout(function () { btn.textContent = "↺ 重置今日已用时间"; }, 1500);
    });
    var gatePinBtn = $("gateChangePinBtn");
    if (gatePinBtn) gatePinBtn.addEventListener("click", function () {
      if (window.ParentGate) window.ParentGate.openPin("change");
    });
    var gatePassBtn = $("gateTempPassBtn");
    if (gatePassBtn) gatePassBtn.addEventListener("click", function () {
      if (!window.Progress || !window.Progress.grantTempPass) return;
      window.Progress.grantTempPass();
      if (window.ParentGate) { window.ParentGate.refresh(); window.ParentGate.toast("已临时放行一次，可以去看视频或玩游戏啦", { icon: "🎫 " }); }
      refreshGateProgress();
      updateRewardLimitUI();
      var btn = this;
      btn.textContent = "✅ 已放行一次";
      setTimeout(function () { btn.textContent = "🎫 临时放行一次（不消耗学习进度）"; }, 1800);
    });
    var rwBtn = $("resetWatchedBtn");
    if (rwBtn) rwBtn.addEventListener("click", function () {
      window.Progress.resetWatched();
      this.textContent = "已重置，下次奖励会重新播放 ✓";
    });
    document.querySelectorAll(".preset-btn").forEach(function (b) {
      b.addEventListener("click", function () { $("videoUrlInput").value = b.getAttribute("data-url"); });
    });
    $("settingsModal").addEventListener("click", function (e) { if (e.target === this) closeSettings(); });

    $("resetBtn").addEventListener("click", function () {
      if (confirm("确定要清空所有学习记录和复习数据吗？")) {
        window.Progress.reset();
        if (window.MathApp && window.MathApp.reset) window.MathApp.reset();
        if (window.EnglishApp && window.EnglishApp.reset) window.EnglishApp.reset();
        if (window.GeneralApp && window.GeneralApp.reset) window.GeneralApp.reset();
        if (window.AdventureApp && window.AdventureApp.reset) window.AdventureApp.reset();
        if (window.MathAdventureApp && window.MathAdventureApp.reset) window.MathAdventureApp.reset();
        renderHome();
      }
    });
    // 弹窗无障碍：Esc 关闭弹窗，点击遮罩关闭弹窗
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (window.ParentGate && window.ParentGate.isPinOpen && window.ParentGate.isPinOpen()) { window.ParentGate.closePin(); return; }
      if (!$("popupCharScreen").classList.contains("hidden")) closeCharPopup();
      else if (!$("settingsModal").classList.contains("hidden")) closeSettings();
    });
    $("popupCharScreen").addEventListener("click", function (e) { if (e.target === this) closeCharPopup(); });
    var exportBtn = $("exportDataBtn");
    if (exportBtn) exportBtn.addEventListener("click", function () {
      var data = window.Progress.exportBackup();
      var blob = new Blob([JSON.stringify(data)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "恩维安安-学习记录-" + new Date().toISOString().slice(0, 10) + ".json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
    var importInput = $("importDataInput");
    if (importInput) importInput.addEventListener("change", function () {
      var file = this.files && this.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var obj = JSON.parse(reader.result);
          if (!window.Progress.importBackup(obj)) { alert("文件格式不正确"); return; }
          alert("导入成功，页面将刷新加载记录。");
          location.reload();
        } catch (e) { alert("文件格式不正确"); }
      };
      reader.readAsText(file);
    });
  }

  function init() {
    loadKidCustom();
    restoreKidAudioFromDb();
    try {
      var saved = localStorage.getItem("rewardVideoUrl");
      if (saved && !isBuiltinOfflineVideo(saved) && !isTvEdition()) state.rewardSrc = saved;
      else if (saved && (isBuiltinOfflineVideo(saved) || isTvEdition())) localStorage.removeItem("rewardVideoUrl");
    } catch (e) {}
    try {
      if (localStorage.getItem("shizi_sound_on") === "0") {
        state.soundOn = false;
        var sb = document.getElementById("soundBtn");
        if (sb) { sb.classList.add("off"); sb.textContent = "🔇"; sb.setAttribute("aria-label", "声音关"); }
      }
    } catch (e) {}
    bind();
    preloadAnnouncers();
    renderHome();
    renderList();
    showScreen("home");
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").then(function (reg) { if (reg && reg.update) reg.update(); }).catch(function () {}); });
    }
  }
  document.addEventListener("DOMContentLoaded", init);

  // 暴露给数学模块
  window.speak = speak;
  window.speakEnglish = speakEnglish;
  window.speakDual = speakDual;
  window.isSoundOn = function () { return state.soundOn; };
  window.speakSequence = speakSequence;
  window.stopSpeaking = stopSpeaking;
  window.stopReadingIfAny = function () { if (readingLesson) stopReading(); };
  window.charWordPhrase = charWordPhrase;
  window.speakCharWithGroup = speakCharWithGroup;
  window.beep = beep;
  window.playAnswerSound = playAnswerSound;
  window.playCorrectAnnouncer = playCorrectAnnouncer;
  window.playVictorySound = playVictorySound;
  window.stopAnnouncer = stopAnnouncer;
  window.charPinyinAny = charPinyinAny;
  window.showMathScreen = function () { showScreen("math"); };
  window.showEnglishScreen = function () { showScreen("english"); };
  window.showGeneralScreen = function () { showScreen("general"); };
  window.showScreen = showScreen;
  // 兼容旧调用：不再提供直接进入视频/游戏的入口；达标自动弹选择页，其他场景语音弹提示
  window.requestReward = function () {
    if (window.ParentGate && window.ParentGate.offerReward) return window.ParentGate.offerReward("学习奖励");
    return false;
  };
  window.__appTapSfx = tapSfx;
  // 暴露给 TV 遥控器边界切题
  window.ChineseQuiz = { next: advanceQuiz, prev: prevQuiz };
})();
