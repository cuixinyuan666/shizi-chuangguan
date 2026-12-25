/* =========================================================
   背景轻音乐 · 儿童轻音乐 10 首 / 成人爵士 10 首（v2.45.0）
   - 设置中开启 / 关闭、选择分类与曲目，配置存 localStorage
   - 播放所选分类的全部 10 首（选中的曲目开始，播完自动接下一首并循环）
   - 语音朗读 / 答题播报时自动压低音量；奖励视频与游戏界面自动暂停，离开后恢复
   - 主声音关闭、页面切到后台时暂停；无需联网，全部内置离线 m4a
   ========================================================= */
(function () {
  "use strict";

  var STORE_KEY = "shizi_bgm_v1";
  var BASE_VOLUME = 0.30;
  var DUCK_VOLUME = 0.06;

  var CATALOG = {
    child: {
      label: "儿童轻音乐",
      short: "儿童",
      tracks: [
        { file: "child-01.m4a", title: "云朵摇篮曲", desc: "钢琴 · 八音盒" },
        { file: "child-02.m4a", title: "森林小松鼠", desc: "木琴 · 钢琴" },
        { file: "child-03.m4a", title: "彩虹糖果屋", desc: "钢片琴 · 钟琴" },
        { file: "child-04.m4a", title: "星星晚安曲", desc: "八音盒 · 竖琴" },
        { file: "child-05.m4a", title: "小溪流叮咚", desc: "长笛 · 钢琴" },
        { file: "child-06.m4a", title: "小兔子的下午茶", desc: "尤克里里 · 木琴" },
        { file: "child-07.m4a", title: "蒲公英的旅行", desc: "钢琴 · 竖琴" },
        { file: "child-08.m4a", title: "积木城堡", desc: "马林巴 · 钢琴" },
        { file: "child-09.m4a", title: "月亮船", desc: "八音盒 · 弦乐" },
        { file: "child-10.m4a", title: "向日葵花园", desc: "钢琴 · 钟琴" }
      ]
    },
    jazz: {
      label: "成人爵士",
      short: "成人",
      tracks: [
        { file: "jazz-01.m4a", title: "午后咖啡馆", desc: "钢琴三重奏" },
        { file: "jazz-02.m4a", title: "雨夜蓝调", desc: "电钢琴 · 刷鼓" },
        { file: "jazz-03.m4a", title: "城市晚风", desc: "萨克斯 · 电钢" },
        { file: "jazz-04.m4a", title: "爵士书房", desc: "钢琴 · 刷鼓" },
        { file: "jazz-05.m4a", title: "海岸波萨诺瓦", desc: "吉他 · 沙锤" },
        { file: "jazz-06.m4a", title: "月光小酒馆", desc: "小号 · 钢琴" },
        { file: "jazz-07.m4a", title: "周末慢板", desc: "颤音琴 · 钢琴" },
        { file: "jazz-08.m4a", title: "云端鸡尾酒", desc: "萨克斯 · 电钢" },
        { file: "jazz-09.m4a", title: "老唱片时光", desc: "单簧管 · 钢琴" },
        { file: "jazz-10.m4a", title: "深夜电台", desc: "电钢 · 萨克斯" }
      ]
    }
  };

  function clone(cfg) {
    return { enabled: !!cfg.enabled, category: cfg.category === "jazz" ? "jazz" : "child", track: Number(cfg.track) || 0 };
  }
  function normalizeTrack(cat, idx) {
    var max = CATALOG[cat] ? CATALOG[cat].tracks.length : 10;
    idx = parseInt(idx, 10);
    if (isNaN(idx) || idx < 0) idx = 0;
    if (idx >= max) idx = idx % max;
    return idx;
  }
  function loadSaved() {
    var c = { enabled: false, category: "child", track: 0 };
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (raw && typeof raw === "object") {
        c.enabled = !!raw.enabled;
        c.category = raw.category === "jazz" ? "jazz" : "child";
        c.track = normalizeTrack(c.category, raw.track);
      }
    } catch (e) {}
    return c;
  }
  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(saved)); } catch (e) {}
  }

  var saved = loadSaved();
  var draft = null;
  var settingsOpen = false;
  var audio = null;
  var currentCat = "";
  var currentIdx = -1;
  var suppressed = {};
  var unlockBound = false;
  var playBlocked = false;
  var initialized = false;
  var ducked = false;
  var errorCount = 0;
  var pollTimer = null;
  var statusTimer = null;

  function $(id) { return document.getElementById(id); }
  function desired() { return (settingsOpen && draft) ? draft : saved; }
  function isSoundOn() {
    try { return window.isSoundOn ? !!window.isSoundOn() : true; } catch (e) { return true; }
  }
  function isSuppressed() {
    for (var k in suppressed) { if (suppressed.hasOwnProperty(k) && suppressed[k]) return true; }
    return false;
  }
  function trackAt(cat, idx) {
    var set = CATALOG[cat] || CATALOG.child;
    return set.tracks[normalizeTrack(cat, idx)];
  }
  function trackSrc(cat, idx) {
    var t = trackAt(cat, idx);
    return "assets/music/" + t.file;
  }

  function ensureAudio() {
    if (audio) return audio;
    try {
      audio = new Audio();
      audio.preload = "none";
      audio.volume = BASE_VOLUME;
      audio.addEventListener("ended", onEnded);
      audio.addEventListener("error", onError);
      audio.addEventListener("playing", function () { errorCount = 0; playBlocked = false; updateNowText(); });
      audio.addEventListener("pause", function () { updateNowText(); });
    } catch (e) { audio = null; }
    return audio;
  }

  function loadTrack(cat, idx) {
    var a = ensureAudio();
    if (!a) return;
    currentCat = cat === "jazz" ? "jazz" : "child";
    currentIdx = normalizeTrack(currentCat, idx);
    try { a.pause(); } catch (e) {}
    a.src = trackSrc(currentCat, currentIdx);
    try { a.load(); } catch (e) {}
    updateVolume();
  }

  function tryPlay() {
    if (playBlocked) return;
    var a = ensureAudio();
    if (!a) return;
    if (!a.src || a.src.indexOf("assets/music/") < 0) {
      var cfg = desired();
      loadTrack(cfg.category, cfg.track);
    }
    var p;
    try { p = a.play(); } catch (e) { playBlocked = true; bindUnlock(); return; }
    if (p && p.catch) {
      p.catch(function () {
        // 自动播放被拦截：等用户第一次点击/按键后再继续
        playBlocked = true;
        bindUnlock();
        updateNowText();
      });
    }
  }

  function bindUnlock() {
    if (unlockBound) return;
    unlockBound = true;
    var handler = function () {
      cleanup();
      playBlocked = false;
      var cfg = desired();
      if (cfg.enabled && isSoundOn() && !isSuppressed() && !document.hidden) syncPlayback();
    };
    function cleanup() {
      unlockBound = false;
      try { document.removeEventListener("pointerdown", handler, true); } catch (e) {}
      try { document.removeEventListener("touchstart", handler, true); } catch (e) {}
      try { document.removeEventListener("keydown", handler, true); } catch (e) {}
    }
    document.addEventListener("pointerdown", handler, true);
    document.addEventListener("touchstart", handler, true);
    document.addEventListener("keydown", handler, true);
  }

  function pauseAudio() {
    if (!audio) return;
    try { if (!audio.paused) audio.pause(); } catch (e) {}
  }

  function updateVolume() {
    if (!audio) return;
    var target = ducked ? DUCK_VOLUME : BASE_VOLUME;
    try { audio.volume = target; } catch (e) {}
  }

  function syncPlayback() {
    var cfg = desired();
    if (!cfg.enabled || !isSoundOn() || isSuppressed() || document.hidden) {
      pauseAudio();
      updateNowText();
      return;
    }
    var a = ensureAudio();
    if (!a) return;
    if (currentCat !== cfg.category || currentIdx !== cfg.track || !a.src || a.src.indexOf("assets/music/") < 0) {
      loadTrack(cfg.category, cfg.track);
    }
    updateVolume();
    if (a.paused) tryPlay();
    updateNowText();
  }

  function onEnded() {
    var cfg = desired();
    if (!cfg.enabled || !isSoundOn() || isSuppressed()) return;
    // 设置里试听时单曲循环，避免自动改变用户当前选择
    if (settingsOpen && draft) {
      try { audio.currentTime = 0; } catch (e) {}
      tryPlay();
      return;
    }
    var cat = currentCat || saved.category;
    var next = (normalizeTrack(cat, currentIdx) + 1) % CATALOG[cat].tracks.length;
    saved.category = cat === "jazz" ? "jazz" : "child";
    saved.track = next;
    persist();
    loadTrack(saved.category, next);
    tryPlay();
  }

  function onError() {
    if (!desired().enabled) return;
    errorCount++;
    if (errorCount >= 10) return; // 防止所有文件都异常时死循环
    setTimeout(function () {
      var cfg = desired();
      if (!cfg.enabled || !isSoundOn() || isSuppressed() || document.hidden) return;
      if (settingsOpen && draft) {
        // 设置试听失败：稍后重试同一首
        try { audio.load(); tryPlay(); } catch (e) {}
        return;
      }
      var cat = saved.category === "jazz" ? "jazz" : "child";
      var next = (normalizeTrack(cat, saved.track) + 1) % CATALOG[cat].tracks.length;
      saved.track = next;
      persist();
      loadTrack(cat, next);
      tryPlay();
    }, 900);
  }

  /* ---------- 语音播报时压低背景音乐 ---------- */
  function checkDuck() {
    var busy = false;
    try { busy = !!(window.isAnswerVoiceBusy && window.isAnswerVoiceBusy()); } catch (e) {}
    if (!busy) {
      try { busy = !!(window.speechSynthesis && window.speechSynthesis.speaking); } catch (e2) {}
    }
    if (busy !== ducked) {
      ducked = busy;
      updateVolume();
    }
  }

  /* ---------- 设置界面 ---------- */
  function renderCatTabs() {
    var cfg = draft || saved;
    var btns = document.querySelectorAll(".bgm-cat-btn");
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      var sel = b.getAttribute("data-bgm-cat") === cfg.category;
      b.classList.toggle("sel", sel);
      b.setAttribute("aria-pressed", sel ? "true" : "false");
    }
  }

  function renderTrackList() {
    var box = $("bgmTrackList");
    if (!box) return;
    var cfg = draft || saved;
    var cat = cfg.category === "jazz" ? "jazz" : "child";
    var list = CATALOG[cat].tracks;
    var html = "";
    for (var i = 0; i < list.length; i++) {
      var sel = i === cfg.track;
      var no = (i + 1 < 10 ? "0" : "") + (i + 1);
      html += '<button type="button" class="bgm-track-btn' + (sel ? " sel" : "") + '" data-bgm-track="' + i + '"' +
        ' aria-pressed="' + (sel ? "true" : "false") + '" title="' + list[i].title + ' · ' + list[i].desc + '">' +
        '<span class="bgm-track-no">' + no + '</span>' +
        '<span class="bgm-track-main"><b>' + list[i].title + '</b><small class="bgm-track-desc">' + list[i].desc + '</small></span>' +
        '<span class="bgm-track-check" aria-hidden="true">✓</span>' +
      '</button>';
    }
    box.innerHTML = html;
  }

  function renderUI() {
    var cfg = draft || saved;
    var en = $("bgmEnabled");
    if (en) en.checked = !!cfg.enabled;
    renderCatTabs();
    renderTrackList();
    updateNowText();
  }

  function updateNowText() {
    var el = $("bgmNowPlaying");
    if (!el) return;
    var cfg = draft || saved;
    var cat = cfg.category === "jazz" ? "jazz" : "child";
    var track = trackAt(cat, cfg.track);
    var n = NormalizeNum(cfg.track);
    var idxTxt = (n + 1 < 10 ? "0" : "") + (n + 1);
    var txt;
    var prefix = "当前选择：" + CATALOG[cat].label + " · 第 " + idxTxt + " 首《" + track.title + "》";
    var draftChanged = settingsOpen && draft && (draft.enabled !== saved.enabled || draft.category !== saved.category || draft.track !== saved.track);
    if (!cfg.enabled) {
      txt = prefix + "（开启背景音乐后播放）";
    } else if (!isSoundOn()) {
      txt = prefix + "（右上角主声音已关闭，打开 🔊 后播放）";
    } else if (isSuppressed()) {
      txt = prefix + "（奖励视频 / 游戏期间暂停，离开后自动继续）";
    } else if (audio && !audio.paused && currentCat === cat && currentIdx === cfg.track) {
      txt = "🎵 正在播放：" + CATALOG[cat].label + " · 第 " + idxTxt + " 首《" + track.title + "》" +
        (draftChanged ? " · 试听中，保存后生效" : (settingsOpen ? " · 保存后保持播放" : " · 播放完自动接下一首"));
    } else {
      txt = prefix + "（准备播放…）";
    }
    if (el.textContent !== txt) el.textContent = txt;
  }
  function NormalizeNum(n) { n = parseInt(n, 10); return isNaN(n) ? 0 : n; }

  function openSettingsUI() {
    draft = clone(saved);
    settingsOpen = true;
    renderUI();
    updateNowText();
  }

  function commitSettings() {
    if (draft) {
      saved = clone(draft);
      saved.track = normalizeTrack(saved.category, saved.track);
      persist();
    }
    settingsOpen = false;
    draft = null;
    syncPlayback();
  }

  function cancelSettings() {
    settingsOpen = false;
    draft = null;
    syncPlayback();
  }

  function bindUI() {
    var en = $("bgmEnabled");
    if (en) en.addEventListener("change", function () {
      if (!draft) draft = clone(saved);
      draft.enabled = !!en.checked;
      syncPlayback();
      updateNowText();
    });
    var catBtns = document.querySelectorAll(".bgm-cat-btn");
    for (var i = 0; i < catBtns.length; i++) {
      catBtns[i].addEventListener("click", function () {
        if (!draft) draft = clone(saved);
        var cat = this.getAttribute("data-bgm-cat") === "jazz" ? "jazz" : "child";
        if (draft.category !== cat) {
          draft.category = cat;
          draft.track = 0;
        }
        renderCatTabs();
        renderTrackList();
        syncPlayback();
        updateNowText();
      });
    }
    var list = $("bgmTrackList");
    if (list) list.addEventListener("click", function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-bgm-track]") : null;
      if (!btn) return;
      if (!draft) draft = clone(saved);
      draft.track = normalizeTrack(draft.category, btn.getAttribute("data-bgm-track"));
      renderTrackList();
      // 电视遥控器：重建曲目列表后把焦点留在刚选中的曲目上，避免跳回顶部
      if (document.body.classList.contains("tv-mode")) {
        var selNow = list.querySelector(".bgm-track-btn.sel");
        if (selNow) {
          try { selNow.focus({ preventScroll: true }); } catch (e1) { try { selNow.focus(); } catch (e2) {} }
        }
      }
      syncPlayback();
      updateNowText();
    });
  }

  function init() {
    initialized = true;
    bindUI();
    ensureAudio();
    renderUI();
    // 首次进入若已开启：等待用户第一次触摸/按键后播放（应用内 WebView 通常可直接播放）
    if (saved.enabled && isSoundOn() && !isSuppressed() && !document.hidden) syncPlayback();
    else updateNowText();
    if (!pollTimer) {
      pollTimer = setInterval(function () {
        checkDuck();
        var cfg = desired();
        if (cfg.enabled && isSoundOn() && !isSuppressed() && !document.hidden) {
          if (!audio || audio.paused) syncPlayback();
        } else {
          pauseAudio();
        }
        updateVolume();
      }, 400);
    }
    if (!statusTimer) {
      statusTimer = setInterval(updateNowText, 1000);
    }
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) pauseAudio();
      else syncPlayback();
      updateNowText();
    });
    window.addEventListener("pagehide", pauseAudio);
    window.addEventListener("pageshow", function () { syncPlayback(); });
  }

  /* ---------- 对外接口 ---------- */
  window.Bgm = {
    openSettingsUI: openSettingsUI,
    commitSettings: commitSettings,
    cancelSettings: cancelSettings,
    syncSound: function () { syncPlayback(); },
    sync: function () { syncPlayback(); },
    setSuppressed: function (key, on) {
      if (!key) return;
      suppressed[key] = !!on;
      if (initialized) syncPlayback();
      else updateNowText();
    },
    getConfig: function () { return clone(saved); },
    getCatalog: function () { return CATALOG; },
    getState: function () {
      return {
        config: clone(saved),
        playing: !!(audio && !audio.paused && audio.src),
        currentCat: currentCat,
        currentIdx: currentIdx,
        volume: audio ? audio.volume : 0,
        paused: audio ? audio.paused : true
      };
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
