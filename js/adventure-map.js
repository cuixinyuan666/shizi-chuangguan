/* =========================================================
   冒险地图共享 UI（v2.46.0）
   识字冒险岛 / 数学森林共用：可滚动插画地图、蜿蜒路线、章节关卡节点、
   进度路径、贴纸手账、滚动入场动画与手机 / 电视两套交互。
   保持 ES5，兼容 Android 6 / Chromium 55。
   ========================================================= */
(function () {
  "use strict";
  if (window.AdventureMap) return;

  // 10 个关卡在 360 × 1000 画布中的交错坐标（严格左右交替，路线自然蜿蜒）
  var POS = [
    { x: 84,  y: 96  },
    { x: 270, y: 178 },
    { x: 82,  y: 270 },
    { x: 278, y: 356 },
    { x: 76,  y: 452 },
    { x: 274, y: 548 },
    { x: 86,  y: 644 },
    { x: 280, y: 738 },
    { x: 80,  y: 834 },
    { x: 262, y: 922 }
  ];
  var TREASURE = { x: 172, y: 956 };

  var SCENES = {
    chinese: ["assets/adventure/adv-island1.jpg", "assets/adventure/adv-island2.jpg", "assets/adventure/adv-island3.jpg"],
    math: ["assets/adventure/math-sun.jpg", "assets/adventure/math-stream.jpg", "assets/adventure/math-peak.jpg"]
  };
  var SCENE_KEYS = {
    chinese: ["adv-island1", "adv-island2", "adv-island3"],
    math: ["math-sun", "math-stream", "math-peak"]
  };

  var SUBJECTS = {
    chinese: {
      rootClass: "am-root--chinese",
      heroImg: "assets/adventure/adv-island1.jpg",
      eyebrow: "恩维安安 · 语文冒险手册",
      title: "识字冒险岛",
      icon: "🗺️",
      tagline: "听一听、找一找、拼一拼，边闯关边认字",
      hintTouch: "沿着发光的小路，一路收集星星吧！",
      hintTv: "遥控器：上下左右沿小路前进 · OK 开始闯关",
      tip: "每关 6 道小游戏题，答对就能过关；答错的字会换一种玩法再练一次，并在两关后复习。闯关只收集星星和贴纸，不消耗看视频和游戏的奖励时长。"
    },
    math: {
      rootClass: "am-root--math",
      heroImg: "assets/adventure/math-sun.jpg",
      eyebrow: "恩维安安 · 数学冒险手册",
      title: "数学森林",
      icon: "🌲",
      tagline: "数一数、算一算、认图形，边闯关边动脑",
      hintTouch: "沿着森林小路，把每一关的星星都摘下来吧！",
      hintTv: "遥控器：上下左右沿小路前进 · OK 开始闯关",
      tip: "每关 6 道一年级数学题，答对就能过关；答错的题会马上换一道同类型题再练，并在两关后自动复习。闯关只收集星星和贴纸，不消耗看视频和游戏的奖励时长。"
    }
  };

  var WORLD_META = {
    chinese: [
      { stop: "第 1 站", desc: "一年级上册 · 拼音与识字启蒙" },
      { stop: "第 2 站", desc: "一年级上册 · 森林里的汉字朋友" },
      { stop: "第 3 站", desc: "一年级下册 · 探索更多汉字" }
    ],
    math: [
      { stop: "第 1 站", desc: "数一数、比大小、认图形" },
      { stop: "第 2 站", desc: "20以内、100以内加减法" },
      { stop: "第 3 站", desc: "人民币、钟表与综合挑战" }
    ]
  };

  var LOCK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 10V7a5 5 0 0 1 10 0v3h1.2A1.8 1.8 0 0 1 20 11.8v7.4A1.8 1.8 0 0 1 18.2 21H5.8A1.8 1.8 0 0 1 4 19.2v-7.4A1.8 1.8 0 0 1 5.8 10H7zm2 0h6V7a3 3 0 0 0-6 0v3z" fill="currentColor"/></svg>';

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function repeat(s, n) { var o = ""; for (var i = 0; i < n; i++) o += s; return o; }
  function starsText(n) { return repeat("★", Math.max(0, Math.min(3, n || 0))) + repeat("☆", Math.max(0, 3 - (n || 0))); }
  function closest(el, sel) {
    while (el && el !== document) {
      if (el.nodeType === 1 && el.matches && el.matches(sel)) return el;
      el = el.parentNode;
    }
    return null;
  }
  function prefersReduced() {
    try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
    catch (e) { return false; }
  }
  function soundOn() { try { return !window.isSoundOn || window.isSoundOn(); } catch (e) { return true; } }

  // Catmull-Rom 转三次贝塞尔，让路线圆润穿过所有关卡节点
  function buildPath(pts) {
    if (!pts || !pts.length) return "";
    var d = "M " + pts[0].x.toFixed(1) + " " + pts[0].y.toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      var c1x = p1.x + (p2.x - p0.x) / 6, c1y = p1.y + (p2.y - p0.y) / 6;
      var c2x = p2.x - (p3.x - p1.x) / 6, c2y = p2.y - (p3.y - p1.y) / 6;
      d += " C " + c1x.toFixed(1) + " " + c1y.toFixed(1) + "," + c2x.toFixed(1) + " " + c2y.toFixed(1) + "," + p2.x.toFixed(1) + " " + p2.y.toFixed(1);
    }
    return d;
  }

  function nearestLength(path, pt, total) {
    var bestD = Infinity, bestL = 0, p, dx, dy, dd, i, l;
    var steps = 240;
    for (i = 0; i <= steps; i++) {
      l = total * i / steps;
      try { p = path.getPointAtLength(l); } catch (e) { break; }
      dx = p.x - pt.x; dy = p.y - pt.y; dd = dx * dx + dy * dy;
      if (dd < bestD) { bestD = dd; bestL = l; }
    }
    var span = total / steps;
    for (i = -8; i <= 8; i++) {
      l = Math.max(0, Math.min(total, bestL + span * i / 8));
      try { p = path.getPointAtLength(l); } catch (e2) { break; }
      dx = p.x - pt.x; dy = p.y - pt.y; dd = dx * dx + dy * dy;
      if (dd < bestD) { bestD = dd; bestL = l; }
    }
    return bestL;
  }

  /* ---------------- 渲染 ---------------- */
  function render(cfg) {
    var subject = cfg.subject === "math" ? "math" : "chinese";
    var meta = SUBJECTS[subject];
    var worlds = cfg.worlds || [];
    var actionAttr = cfg.actionAttr || "data-adv-action";
    var totalLevels = cfg.totalLevels || 30;
    var maxStars = cfg.maxStars || totalLevels * 3;
    var nextLevel = cfg.nextLevel || 1;
    var done = !!cfg.done;
    var firstTime = !cfg.totalStars;
    var nextLevelTitle = cfg.nextLevelTitle || "";
    var nextWorldIdx = 0, nextWorldName = "";
    for (var wi = 0; wi < worlds.length; wi++) {
      var wl = worlds[wi].levels || [];
      for (var li = 0; li < wl.length; li++) {
        if (wl[li].num === nextLevel) {
          nextWorldIdx = wi;
          nextWorldName = worlds[wi].name;
          nextLevelTitle = nextLevelTitle || wl[li].title;
        }
      }
    }
    var continueLabel = done
      ? "全部通关 · 重玩第 " + totalLevels + " 关"
      : (nextLevel === 1 ? "开始第 1 关" : "继续第 " + nextLevel + " 关");
    var continueSub = done
      ? "30 关全部征服 · 再走一遍冒险路"
      : (nextWorldName + (nextLevelTitle ? " · " + nextLevelTitle : ""));

    var h = "";
    h += '<div class="am-root ' + meta.rootClass + '" data-am-subject="' + subject + '">';

    // 顶部导航条
    h += '<div class="am-topbar">' +
      '<button type="button" class="am-back" ' + actionAttr + '="' + esc(cfg.backAction || "back-list") + '" aria-label="' + esc(cfg.backLabel || "返回") + '">' +
        '<span class="am-back-ico" aria-hidden="true">‹</span><span>' + esc(cfg.backLabel || "返回") + '</span>' +
      '</button>' +
      '<div class="am-passport" aria-hidden="true">' +
        '<span class="am-passport-seal">🧭</span>' +
        '<span class="am-passport-text"><b>' + esc(cfg.gradeLabel || "一年级") + '</b><small>冒险手册</small></span>' +
      '</div>' +
      '<span class="am-chip">' + totalLevels + ' 关</span>' +
    '</div>';

    // 英雄横幅
    h += '<section class="am-hero" aria-labelledby="amHeroTitle">' +
      '<img class="am-hero-art" src="' + meta.heroImg + '" alt="" aria-hidden="true" draggable="false">' +
      '<span class="am-hero-shade" aria-hidden="true"></span>' +
      '<span class="am-hero-orbit am-hero-orbit--1" aria-hidden="true"></span>' +
      '<span class="am-hero-orbit am-hero-orbit--2" aria-hidden="true"></span>' +
      '<div class="am-hero-body">' +
        '<div class="am-eyebrow"><span class="am-eyebrow-dot" aria-hidden="true"></span>' + esc(cfg.eyebrow || meta.eyebrow) + '</div>' +
        '<h1 class="am-title" id="amHeroTitle"><span class="am-title-ico" aria-hidden="true">' + (cfg.icon || meta.icon) + '</span><span>' + esc(cfg.title || meta.title) + '</span></h1>' +
        '<p class="am-sub">' + esc(cfg.tagline || meta.tagline) + '</p>' +
        '<div class="am-stats">' +
          '<span class="am-stat"><i aria-hidden="true">⭐</i><span><b>' + (cfg.totalStars || 0) + '</b><em>/' + maxStars + '</em> 星星</span></span>' +
          '<span class="am-stat"><i aria-hidden="true">🏅</i><span><b>' + (cfg.stickerCount || 0) + '</b><em>/' + (cfg.stickerTotal || 12) + '</em> 贴纸</span></span>' +
          '<span class="am-stat"><i aria-hidden="true">📝</i><span><b>' + (cfg.mistakeCount || 0) + '</b> ' + esc(cfg.mistakeUnit || "字") + '待复习</span></span>' +
        '</div>' +
        '<button type="button" class="am-cta" id="' + esc(cfg.continueId || "advContinueBtn") + '" ' + actionAttr + '="continue" aria-label="' + esc(continueLabel + "，" + continueSub) + '">' +
          '<span class="am-cta-play" aria-hidden="true">▶</span>' +
          '<span class="am-cta-text"><b>' + esc(continueLabel) + '</b><small>' + esc(continueSub) + '</small></span>' +
          '<span class="am-cta-arrow" aria-hidden="true">›</span>' +
        '</button>' +
        '<p class="am-hint am-hint-touch">' + esc(meta.hintTouch) + '</p>' +
        '<p class="am-hint am-hint-tv">' + esc(meta.hintTv) + '</p>' +
      '</div>' +
    '</section>';

    // 章节快速跳转
    h += '<nav class="am-chapters" aria-label="冒险章节快速跳转">';
    for (var ci = 0; ci < worlds.length; ci++) {
      var cw = worlds[ci];
      var cDone = 0;
      for (var cj = 0; cj < (cw.levels || []).length; cj++) if (cw.levels[cj].done) cDone++;
      var cTotal = (cw.levels || []).length || 10;
      var cPct = Math.round(cDone / cTotal * 100);
      h += '<button type="button" class="am-cp' + (ci === nextWorldIdx && !done ? " is-current" : "") + '" data-map-chapter="' + ci + '" aria-label="跳到' + esc(cw.name) + '，已过 ' + cDone + ' / ' + cTotal + ' 关">' +
        '<span class="am-cp-ico" aria-hidden="true">' + cw.icon + '</span>' +
        '<span class="am-cp-name">' + esc(cw.name) + '</span>' +
        '<span class="am-cp-bar" aria-hidden="true"><i style="width:' + cPct + '%"></i></span>' +
        '<span class="am-cp-meta">' + cDone + '/' + cTotal + ' 关</span>' +
      '</button>';
    }
    h += '</nav>';

    // 三章互动地图
    h += '<div class="am-worlds">';
    var basePath = buildPath(POS.concat([TREASURE]));
    for (var s = 0; s < worlds.length; s++) {
      var w = worlds[s];
      var wmeta = (WORLD_META[subject] || [])[s] || {};
      var sceneKey = (SCENE_KEYS[subject] || [])[s] || "adv-island1";
      var sceneSrc = (SCENES[subject] || [])[s] || meta.heroImg;
      var levels = w.levels || [];
      var wStars = 0, wDone = 0;
      for (var k = 0; k < levels.length; k++) {
        wStars += levels[k].stars || 0;
        if (levels[k].done) wDone++;
      }
      var wMax = Math.max(1, levels.length * 3);
      var wPct = Math.round(wDone / Math.max(1, levels.length) * 100);
      var gradId = "amTrail-" + subject + "-" + s;

      h += '<section class="am-world" data-world-index="' + s + '" data-scene="' + sceneKey + '" data-progress="' + wDone + '" aria-label="' + esc(w.name) + '，已过 ' + wDone + ' / ' + levels.length + ' 关">';
      h += '<div class="am-world-scene" aria-hidden="true">' +
        '<img src="' + sceneSrc + '" alt="" draggable="false">' +
        '<span class="am-world-glow"></span>' +
      '</div>';
      h += '<div class="am-world-fx" aria-hidden="true"><i class="am-fx am-fx--1"></i><i class="am-fx am-fx--2"></i><i class="am-fx am-fx--3"></i><i class="am-fx am-fx--4"></i><i class="am-fx am-fx--5"></i><i class="am-fx am-fx--6"></i></div>';

      h += '<header class="am-world-head">' +
        '<div class="am-world-top">' +
          '<span class="am-stop">' + esc(wmeta.stop || ("第 " + (s + 1) + " 站")) + '</span>' +
          '<span class="am-range">' + (w.start || (s * 10 + 1)) + '～' + (w.end || (s * 10 + 10)) + ' 关</span>' +
        '</div>' +
        '<div class="am-world-title-row">' +
          '<span class="am-world-ico" aria-hidden="true">' + w.icon + '</span>' +
          '<div class="am-world-title-text"><h2>' + esc(w.name) + '</h2><p>' + esc(wmeta.desc || w.sub || "") + '</p></div>' +
          '<div class="am-world-score"><b><i aria-hidden="true">⭐</i> ' + wStars + '<em>/' + wMax + '</em></b><small>已过 ' + wDone + '/' + levels.length + ' 关</small></div>' +
        '</div>' +
        '<div class="am-world-meter" aria-hidden="true"><i style="width:' + wPct + '%"></i></div>' +
      '</header>';

      h += '<div class="am-world-canvas">' +
        '<svg class="am-path" viewBox="0 0 360 1000" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
          '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">' +
            '<stop offset="0%" stop-color="#ffe066"/><stop offset="55%" stop-color="#ffb703"/><stop offset="100%" stop-color="#ff7b54"/>' +
          '</linearGradient></defs>' +
          '<path class="am-path-shadow" d="' + basePath + '"/>' +
          '<path class="am-path-base" d="' + basePath + '"/>' +
          '<path class="am-path-dots" d="' + basePath + '"/>' +
          '<path class="am-path-done" d="' + basePath + '" stroke="url(#' + gradId + ')"/>' +
        '</svg>';

      for (var li2 = 0; li2 < levels.length && li2 < POS.length; li2++) {
        var lv = levels[li2];
        var pos = POS[li2];
        var isDone = !!lv.done;
        var isLocked = !lv.unlocked && !isDone;
        var isCurrent = !isDone && !isLocked && lv.num === nextLevel;
        var stateCls = isDone ? " is-done" : (isLocked ? " is-locked" : (isCurrent ? " is-current" : " is-ready"));
        var nx = (pos.x / 360 * 100).toFixed(2), ny = (pos.y / 1000 * 100).toFixed(2);
        var aria = "第 " + lv.num + " 关 " + lv.title + (isDone ? "，已通关，获得 " + (lv.stars || 0) + " 颗星" : (isLocked ? "，尚未解锁" : "，可以开始"));
        var bubble = isCurrent ? '<span class="am-node-bubble">' + (firstTime ? "从这里出发" : "从这里继续") + '</span>' : "";
        var disc = isLocked ? LOCK_SVG : '<span class="am-node-num">' + lv.num + '</span>';
        if (isDone) disc += '<span class="am-node-check" aria-hidden="true">✓</span>';
        var metaHtml = isDone
          ? '<span class="am-node-stars" aria-hidden="true">' + starsText(lv.stars || 0) + '</span>'
          : (isCurrent
            ? '<span class="am-node-stars am-node-stars--empty" aria-hidden="true">' + starsText(0) + '</span>'
            : '<span class="am-node-locktext">待解锁</span>');

        h += '<button type="button" class="am-node' + stateCls + '" ' + actionAttr + '="level" data-level="' + lv.num + '"' +
          (isLocked ? ' aria-disabled="true"' : '') +
          ' style="--nx:' + nx + '%;--ny:' + ny + '%;--d:' + (li2 * 0.055).toFixed(3) + 's" aria-label="' + esc(aria) + '">' +
          bubble +
          '<span class="am-node-disc">' + disc + '<span class="am-node-glint" aria-hidden="true"></span></span>' +
          metaHtml +
          '<span class="am-node-label">' + esc(lv.title) + '</span>' +
        '</button>';
      }

      var treasureOpen = wDone >= levels.length && levels.length > 0;
      h += '<div class="am-treasure' + (treasureOpen ? " is-open" : "") + '" style="--nx:' + (TREASURE.x / 360 * 100).toFixed(2) + '%;--ny:' + (TREASURE.y / 1000 * 100).toFixed(2) + '%;" aria-hidden="true">' +
        '<span class="am-treasure-chest">' + (treasureOpen ? "🏆" : "🎁") + '</span>' +
        '<span class="am-treasure-label">' + (treasureOpen ? "章节通关" : "终点宝箱") + '</span>' +
      '</div>';
      h += '</div>'; // canvas

      // 贴纸手账
      var stUnlocked = 0;
      var skHtml = "";
      var stickers = w.stickers || [];
      for (var st = 0; st < stickers.length; st++) {
        var sk = stickers[st];
        var u = cfg.isStickerUnlocked ? !!cfg.isStickerUnlocked(sk.id) : false;
        if (u) stUnlocked++;
        skHtml += '<div class="am-sticker' + (u ? " is-unlocked" : "") + '" title="' + esc(sk.name) + '">' +
          '<span class="am-sticker-ico" aria-hidden="true">' + (u ? sk.icon : LOCK_SVG) + '</span>' +
          '<span class="am-sticker-name">' + esc(u ? sk.name : sk.need + "⭐解锁") + '</span>' +
        '</div>';
      }
      h += '<div class="am-stickers" aria-label="' + esc(w.name) + '贴纸收集：已收集 ' + stUnlocked + ' / ' + stickers.length + '">' +
        '<div class="am-stickers-head"><span><i aria-hidden="true">🎨</i> 贴纸手账</span><small>已收集 ' + stUnlocked + '/' + stickers.length + '</small></div>' +
        '<div class="am-stickers-list">' + skHtml + '</div>' +
      '</div>';

      h += '</section>';
    }
    h += '</div>'; // worlds

    h += '<p class="am-tip"><span class="am-tip-ico" aria-hidden="true">💡</span><span>' + esc(cfg.tip || meta.tip) + '</span></p>';
    h += '<div class="am-toast" role="status" aria-live="polite"></div>';
    h += '</div>';
    return h;
  }

  /* ---------------- 入场动画与路径进度 ---------------- */
  function setupPaths(map) {
    var worlds = map.querySelectorAll(".am-world");
    var pts = POS.concat([TREASURE]);
    for (var i = 0; i < worlds.length; i++) {
      var w = worlds[i];
      var donePath = w.querySelector(".am-path-done");
      if (!donePath) continue;
      var total = 0;
      try { total = donePath.getTotalLength(); } catch (e) { total = 0; }
      if (!total) continue;
      var doneCount = parseInt(w.getAttribute("data-progress"), 10) || 0;
      var levelCount = pts.length - 1;
      // 进度路径只点亮到「最后一个已通关节点」；全部通关后延伸到终点宝箱
      var idx = 0;
      if (doneCount >= levelCount) idx = pts.length - 1;
      else if (doneCount > 0) idx = doneCount - 1;
      var target = pts[idx];
      var progLen = doneCount > 0 ? nearestLength(donePath, target, total) : 0;
      var off = Math.max(0, total - progLen);
      // 先无动画地隐藏整条进度线，等章节进入视口后再从 0 点亮到目标长度，避免刷新时先亮全段再回缩
      donePath.style.transition = "none";
      donePath.style.strokeDasharray = total + " " + total;
      donePath.style.strokeDashoffset = total;
      void donePath.getBoundingClientRect();
      donePath.style.transition = "";
      donePath.setAttribute("data-off", String(off));
    }
  }

  function revealWorld(world) {
    if (!world || world.classList.contains("is-inview")) return;
    world.classList.add("is-inview");
    var p = world.querySelector(".am-path-done");
    if (!p) return;
    var off = p.getAttribute("data-off");
    if (off == null) return;
    if (prefersReduced()) {
      p.style.transition = "none";
      p.style.strokeDashoffset = off;
      return;
    }
    window.requestAnimationFrame(function () {
      p.style.strokeDashoffset = off;
    });
  }

  function setupReveal(rootEl, map) {
    if (rootEl.__amIO) { try { rootEl.__amIO.disconnect(); } catch (e) {} rootEl.__amIO = null; }
    var worlds = map.querySelectorAll(".am-world");
    if (!worlds.length) return;
    if (prefersReduced() || !("IntersectionObserver" in window)) {
      for (var i = 0; i < worlds.length; i++) revealWorld(worlds[i]);
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        if (entries[i].isIntersecting) {
          revealWorld(entries[i].target);
          try { io.unobserve(entries[i].target); } catch (e) {}
        }
      }
    }, { root: null, rootMargin: "0px 0px -4% 0px", threshold: 0.06 });
    rootEl.__amIO = io;
    for (var j = 0; j < worlds.length; j++) {
      io.observe(worlds[j]);
      // 首屏已可见的章节立即入场
      var r = worlds[j].getBoundingClientRect();
      if (r.top < (window.innerHeight || 800) * 0.9 && r.bottom > 0) revealWorld(worlds[j]);
    }
  }

  function afterRender(rootEl, opts) {
    if (!rootEl) return;
    var map = rootEl.querySelector ? (rootEl.querySelector(".am-root") || (rootEl.classList && rootEl.classList.contains("am-root") ? rootEl : null)) : null;
    if (!map) return;
    map.__opts = opts || {};

    // 章节跳转按钮（按钮本身也是 TV 可聚焦元素）
    map.addEventListener("click", function (ev) {
      var chip = closest(ev.target, "[data-map-chapter]");
      if (!chip) return;
      ev.preventDefault();
      ev.stopPropagation();
      var idx = parseInt(chip.getAttribute("data-map-chapter"), 10);
      if (isNaN(idx)) return;
      jumpToChapter(map, idx, { focusOnTv: true });
    });

    setupPaths(map);
    setupReveal(rootEl, map);
  }

  /* ---------------- 章节跳转与提示 ---------------- */
  function scrollToY(scroller, target, done) {
    if (!scroller) { if (done) done(); return; }
    var maxY = Math.max(0, (scroller.scrollHeight || 0) - (scroller.clientHeight || window.innerHeight || 0));
    target = Math.max(0, Math.min(maxY, target));
    if (prefersReduced() || typeof window.requestAnimationFrame !== "function") {
      scroller.scrollTop = target;
      if (done) done();
      return;
    }
    try { if (scroller.__amRAF) window.cancelAnimationFrame(scroller.__amRAF); } catch (e) {}
    var start = scroller.scrollTop || 0;
    var delta = target - start;
    if (Math.abs(delta) < 2) { if (done) done(); return; }
    var dur = Math.min(560, Math.max(260, Math.abs(delta) * 0.42));
    var t0 = 0;
    function step(ts) {
      if (!t0) t0 = ts;
      var p = Math.min(1, (ts - t0) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      scroller.scrollTop = start + delta * e;
      if (p < 1) scroller.__amRAF = window.requestAnimationFrame(step);
      else { scroller.__amRAF = 0; if (done) done(); }
    }
    scroller.__amRAF = window.requestAnimationFrame(step);
  }

  function jumpToChapter(rootEl, idx, opts) {
    var map = rootEl && rootEl.classList && rootEl.classList.contains("am-root") ? rootEl : (rootEl ? rootEl.querySelector(".am-root") : null);
    if (!map) map = document.querySelector(".am-root");
    if (!map) return;
    var worlds = map.querySelectorAll(".am-world");
    var world = worlds[idx];
    if (!world) return;
    // 跳转到尚未滚到的章节时先触发入场，避免节点仍为 opacity:0 导致遥控焦点被判定不可见
    revealWorld(world);
    var isTv = document.body.classList.contains("tv-mode");
    var screen = closest(map, ".screen");
    var scroller, targetY;
    if (isTv && screen) {
      scroller = screen;
      targetY = world.getBoundingClientRect().top - screen.getBoundingClientRect().top + screen.scrollTop - 10;
    } else {
      // 手机端：部分 WebView / 桌面浏览器实际滚动容器是 body 而非 documentElement
      var se = document.scrollingElement || document.documentElement;
      var body = document.body;
      if ((se.scrollHeight - se.clientHeight) > 4) scroller = se;
      else if (body && (body.scrollHeight - body.clientHeight) > 4) scroller = body;
      else scroller = se;
      targetY = world.getBoundingClientRect().top + (window.pageYOffset || se.scrollTop || body.scrollTop || 0) - 10;
    }
    var node = world.querySelector(".am-node.is-current") || world.querySelector(".am-node:not(.is-locked)");
    var lockedNode = node ? null : world.querySelector(".am-node.is-locked");
    if (isTv && opts && opts.focusOnTv && (node || lockedNode)) {
      var focusNode = node || lockedNode;
      try { focusNode.focus({ preventScroll: true }); } catch (e) { try { focusNode.focus(); } catch (e2) {} }
      var nodeY = focusNode.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      targetY = nodeY - (scroller.clientHeight || window.innerHeight || 720) * 0.48;
      scrollToY(scroller, targetY);
      if (lockedNode) pulseLocked(map, lockedNode);
      return;
    }
    scrollToY(scroller, targetY);
  }

  function toast(map, msg) {
    var el = map && map.querySelector ? map.querySelector(".am-toast") : null;
    if (!el) {
      el = document.querySelector(".am-toast");
      if (!el) return;
    }
    el.textContent = msg;
    el.classList.add("is-show");
    try { if (map && map.__amToastTimer) clearTimeout(map.__amToastTimer); } catch (e) {}
    var timer = setTimeout(function () { el.classList.remove("is-show"); }, 2000);
    if (map) map.__amToastTimer = timer;
  }

  function pulseLocked(rootEl, node) {
    var map = rootEl && rootEl.classList && rootEl.classList.contains("am-root") ? rootEl : (rootEl ? rootEl.querySelector(".am-root") : null);
    if (!map) map = document.querySelector(".am-root");
    if (!map) return;
    var msg = "先完成前面的关卡，就能解锁这里啦！";
    if (node && node.classList) {
      node.classList.remove("is-shake");
      try { void node.offsetWidth; } catch (e) {}
      node.classList.add("is-shake");
      setTimeout(function () { try { node.classList.remove("is-shake"); } catch (e2) {} }, 560);
    }
    toast(map, msg);
    if (soundOn() && window.speak) {
      try { window.speak(msg); } catch (e3) {}
    }
  }

  function lockedFeedback(rootEl, node) {
    pulseLocked(rootEl, node);
  }

  window.AdventureMap = {
    version: "1.0.0",
    render: render,
    afterRender: afterRender,
    jumpToChapter: jumpToChapter,
    lockedFeedback: lockedFeedback,
    pulseLocked: pulseLocked,
    toast: toast,
    buildPath: buildPath
  };
})();