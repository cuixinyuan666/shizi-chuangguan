/* =========================================================
   卡片收藏奖励机制（v2.50）
   - 萌可卡 / 奥特曼卡 / 宇宙护卫队·风暴卡 / 咖宝车神卡，共 4 系列 × 4 张 = 16 张，每个名字对应独立卡面
   - 不依赖家长门槛：答对题目或累计学习时间均可推进卡片进度
   - 减少机制：每道题第一次答错扣掉最近收集的 1 张卡片，并把下一张卡的答题/学习进度重新累计
   - 卡背蓄力 → 3D 翻牌揭晓 → 星爆彩纸 + 主题音效 + 分级语音
   - 每张卡片解锁后弹出精美卡牌弹窗：先展示新卡，确定后展示系列徽章 / 下一张进度
   - 优先级低于「学习达标 → 视频/游戏选择页」，奖励选择页结束后再弹出卡片
   ========================================================= */
(function () {
  "use strict";
  var KEY = "shizi_card_collection_v1";
  var $ = function (id) { return document.getElementById(id); };
  var lossToast = null;
  var lossTimer = null;
  var lastLostId = "";
  var TYPES = {
    mengke: {
      label: "萌可", short: "萌可", hero: "萌可", badge: "萌可卡", mark: "萌",
      imgs: ["assets/cards/card-mengke-1.jpg", "assets/cards/card-mengke-2.jpg", "assets/cards/card-mengke-3.jpg", "assets/cards/card-mengke-4.jpg"], theme: "mengke",
      cards: ["星光萌可", "甜心萌可", "梦幻萌可", "奇迹萌可"],
      opener: "哇哦！可爱的萌可来啦！"
    },
    ultraman: {
      label: "奥特曼", short: "奥特曼", hero: "光之巨人", badge: "奥特曼卡", mark: "光",
      imgs: ["assets/cards/card-ultraman-1.jpg", "assets/cards/card-ultraman-2.jpg", "assets/cards/card-ultraman-3.jpg", "assets/cards/card-ultraman-4.jpg"], theme: "light",
      cards: ["光之勇者", "闪耀星辉", "银河守护", "传说之光"],
      opener: "光之力量闪耀！"
    },
    storm: {
      label: "宇宙护卫队", short: "风暴", hero: "风暴", badge: "风暴卡", mark: "风",
      imgs: ["assets/cards/card-storm-1.jpg", "assets/cards/card-storm-2.jpg", "assets/cards/card-storm-3.jpg", "assets/cards/card-storm-4.jpg"], theme: "storm",
      cards: ["风之新星", "勇气之拳", "守护之力", "风暴力量"],
      opener: "风暴能量启动！"
    },
    kabao: {
      label: "咖宝车神", short: "咖宝", hero: "咖宝", badge: "咖宝车神卡", mark: "车",
      imgs: ["assets/cards/card-kabao-1.jpg", "assets/cards/card-kabao-2.jpg", "assets/cards/card-kabao-3.jpg", "assets/cards/card-kabao-4.jpg"], theme: "kabao",
      cards: ["出发！咖宝", "极速救援", "变形伙伴", "全能车神"],
      opener: "咖宝变形出发！"
    }
  };
  var SERIES_ORDER = ["mengke", "ultraman", "storm", "kabao"];
  var RARITIES = [
    { code: "R", label: "初遇新星" },
    { code: "SR", label: "闪耀伙伴" },
    { code: "SSR", label: "守护英雄" },
    { code: "UR", label: "传说珍藏" }
  ];
  var ORDER = [];
  for (var round = 1; round <= 4; round++) {
    for (var s = 0; s < SERIES_ORDER.length; s++) {
      ORDER.push(SERIES_ORDER[s] + "-" + round);
    }
  }
  var TOTAL = ORDER.length;

  var store = null;
  var modal = null;
  var albumModal = null;
  var modalOpen = false;
  var albumOpen = false;
  var stage = 1;
  var currentId = null;
  var showTimer = null;
  var revealTimer = null;
  var focusTimer = null;
  var revealPending = false;
  var focusBefore = null;
  var kidWaitAttached = false;
  var initBound = false;

  function defaultStore() {
    return { v: 1, collected: {}, seen: {}, sinceRight: 0, sinceStudySec: 0, totalRight: 0, totalStudySec: 0, lostTotal: 0, lastLost: "" };
  }
  function load() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { raw = null; }
    if (!raw || typeof raw !== "object") raw = defaultStore();
    if (!raw.collected || typeof raw.collected !== "object") raw.collected = {};
    if (!raw.seen || typeof raw.seen !== "object") raw.seen = {};
    raw.sinceRight = Math.max(0, parseInt(raw.sinceRight, 10) || 0);
    raw.sinceStudySec = Math.max(0, parseInt(raw.sinceStudySec, 10) || 0);
    raw.totalRight = Math.max(0, parseInt(raw.totalRight, 10) || 0);
    raw.totalStudySec = Math.max(0, parseInt(raw.totalStudySec, 10) || 0);
    raw.lostTotal = Math.max(0, parseInt(raw.lostTotal, 10) || 0);
    raw.lastLost = typeof raw.lastLost === "string" && ORDER.indexOf(raw.lastLost) >= 0 ? raw.lastLost : "";
    Object.keys(raw.collected).forEach(function (id) {
      if (ORDER.indexOf(id) < 0) delete raw.collected[id];
    });
    Object.keys(raw.seen).forEach(function (id) {
      if (ORDER.indexOf(id) < 0) delete raw.seen[id];
    });
    store = raw;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
  function cardById(id) {
    if (!id) return null;
    var parts = String(id).split("-");
    var type = parts[0], idx = parseInt(parts[1], 10) || 1;
    var conf = TYPES[type];
    if (!conf || idx < 1 || idx > conf.cards.length) return null;
    var no = ORDER.indexOf(id) + 1;
    var rarity = RARITIES[Math.min(idx - 1, RARITIES.length - 1)];
    return {
      id: id, type: type, idx: idx, no: no,
      typeLabel: conf.label, hero: conf.hero, badge: conf.badge, mark: conf.mark,
      title: conf.cards[idx - 1], img: conf.imgs[idx - 1] || conf.imgs[0], theme: conf.theme,
      rarity: rarity.code, rarityLabel: rarity.label,
      displayName: conf.label + " · " + conf.hero + " · " + conf.cards[idx - 1]
    };
  }
  function collectedCount() {
    var n = 0;
    for (var i = 0; i < ORDER.length; i++) if (store && store.collected[ORDER[i]]) n++;
    return n;
  }
  function seriesOwned(type) {
    var conf = TYPES[type], n = 0;
    if (!conf || !store) return 0;
    for (var i = 0; i < conf.cards.length; i++) {
      if (store.collected[type + "-" + (i + 1)]) n++;
    }
    return n;
  }
  function nextCard() {
    if (!store) return null;
    for (var i = 0; i < ORDER.length; i++) if (!store.collected[ORDER[i]]) return cardById(ORDER[i]);
    return null;
  }
  function pendingCard() {
    if (!store) return null;
    for (var i = 0; i < ORDER.length; i++) {
      var id = ORDER[i];
      if (store.collected[id] && !store.seen[id]) return cardById(id);
    }
    return null;
  }
  // 每 3 张提高一档目标，第 13~16 张保持 15 题 / 15 分钟；答对题数或学习分钟满足任一即可
  function needForCount(n) {
    if (n < 3) return { right: 5, min: 5 };
    if (n < 6) return { right: 7, min: 7 };
    if (n < 9) return { right: 9, min: 9 };
    if (n < 12) return { right: 12, min: 12 };
    return { right: 15, min: 15 };
  }
  function checkUnlock() {
    if (!store) return false;
    var next = nextCard();
    if (!next) { save(); return false; }
    var req = needForCount(collectedCount());
    if (store.sinceRight >= req.right || store.sinceStudySec >= req.min * 60) {
      store.collected[next.id] = Date.now();
      store.sinceRight = 0;
      store.sinceStudySec = 0;
      save();
      updateEntry();
      scheduleShow(450);
      return true;
    }
    save();
    return false;
  }
  function onRight(n) {
    if (!store) return;
    n = Math.max(0, parseInt(n, 10) || 0);
    if (!n) return;
    store.sinceRight += n;
    store.totalRight += n;
    if (!checkUnlock()) save();
    updateEntry();
  }
  function onStudySec(sec) {
    if (!store) return;
    sec = Math.max(0, parseInt(sec, 10) || 0);
    if (!sec) return;
    store.sinceStudySec += sec;
    store.totalStudySec += sec;
    if (!checkUnlock()) save();
    updateEntry();
  }

  // ---------- 第一次答错扣卡 ----------
  function latestCollectedCard() {
    if (!store) return null;
    var best = null, bestTs = -1;
    for (var i = 0; i < ORDER.length; i++) {
      var id = ORDER[i];
      if (!store.collected[id]) continue;
      var ts = Number(store.collected[id]) || 0;
      if (!best || ts > bestTs || (ts === bestTs && i > ORDER.indexOf(best.id))) {
        best = cardById(id);
        bestTs = ts;
      }
    }
    return best;
  }
  function ensureLossToast() {
    if (lossToast) return lossToast;
    lossToast = document.createElement("div");
    lossToast.id = "cardLossToast";
    lossToast.className = "card-loss-toast hidden";
    lossToast.setAttribute("role", "status");
    lossToast.setAttribute("aria-live", "polite");
    lossToast.innerHTML =
      '<div id="cltArt" class="clt-art"><img id="cltImg" alt="" /></div>' +
      '<div class="clt-text"><b id="cltTitle"></b><small id="cltSub"></small></div>' +
      '<span id="cltIcon" class="clt-icon" aria-hidden="true">💔</span>';
    document.body.appendChild(lossToast);
    return lossToast;
  }
  function hideLossToast() {
    if (lossTimer) { clearTimeout(lossTimer); lossTimer = null; }
    if (!lossToast) return;
    lossToast.classList.remove("is-in");
    lossToast.classList.add("hidden");
  }
  function showLossToast(card) {
    var el = ensureLossToast();
    if (lossTimer) { clearTimeout(lossTimer); lossTimer = null; }
    var art = $("cltArt"), img = $("cltImg"), icon = $("cltIcon");
    if (card) {
      img.src = card.img;
      img.alt = card.displayName;
      art.className = "clt-art card-theme-" + card.theme;
      el.className = "card-loss-toast card-theme-" + card.theme;
      $("cltTitle").textContent = "第一次答错，扣掉 1 张卡片";
      $("cltSub").textContent = "失去「" + card.displayName + "」 · 当前 " + collectedCount() + " / " + TOTAL + " 张";
      icon.textContent = "💔";
    } else {
      img.removeAttribute("src");
      img.alt = "";
      art.className = "clt-art is-empty";
      el.className = "card-loss-toast is-empty";
      $("cltTitle").textContent = "第一次答错啦，还没有卡片可扣";
      $("cltSub").textContent = "继续加油，答对就能收集卡片！";
      icon.textContent = "💪";
    }
    el.classList.remove("hidden", "is-in");
    try { void el.offsetWidth; } catch (e) {}
    el.classList.add("is-in");
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
    lossTimer = setTimeout(function () {
      lossTimer = null;
      if (lossToast) lossToast.classList.remove("is-in");
      setTimeout(function () { if (lossToast && !lossToast.classList.contains("is-in")) lossToast.classList.add("hidden"); }, 260);
    }, 3600);
  }
  // 每道题第一次答错时调用一次：扣掉最近收集的 1 张卡；没有卡则返回 deducted:null
  function onWrongQuestion() {
    if (!store) return { first: true, deducted: null, count: 0 };
    var lost = latestCollectedCard();
    if (lost) {
      delete store.collected[lost.id];
      delete store.seen[lost.id];
      store.sinceRight = 0;
      store.sinceStudySec = 0;
      store.lostTotal = (store.lostTotal || 0) + 1;
      store.lastLost = lost.id;
      lastLostId = lost.id;
      save();
      updateEntry();
      showLossToast(lost);
      return { first: true, deducted: lost, count: collectedCount() };
    }
    showLossToast(null);
    return { first: true, deducted: null, count: collectedCount() };
  }

  // ---------- 合成音效（卡背蓄力 / 翻牌揭晓 / 收卡 / 图鉴 / 系列集齐） ----------
  var cardAudioCtx = null;
  function soundEnabled() {
    try { if (window.isSoundOn && !window.isSoundOn()) return false; } catch (e) {}
    return true;
  }
  function ensureCardAudio() {
    if (!soundEnabled()) return null;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!cardAudioCtx) {
      try { cardAudioCtx = new AC(); } catch (e) { cardAudioCtx = null; }
    }
    if (cardAudioCtx && cardAudioCtx.state === "suspended") {
      try { cardAudioCtx.resume(); } catch (e) {}
    }
    return cardAudioCtx;
  }
  function cardTone(ctx, freq, offset, dur, wave, peak, opts) {
    if (!ctx) return;
    opts = opts || {};
    try {
      var t = ctx.currentTime + Math.max(0, offset);
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = wave || "sine";
      o.frequency.setValueAtTime(Math.max(30, freq), t);
      if (opts.to) o.frequency.exponentialRampToValueAtTime(Math.max(30, opts.to), t + dur * 0.82);
      o.connect(g); g.connect(ctx.destination);
      var p = peak == null ? 0.07 : peak;
      var attack = opts.attack == null ? 0.018 : opts.attack;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, p), t + Math.min(attack, dur * 0.5));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur + 0.04);
    } catch (e) {}
  }
  function playCardChargeSfx() {
    var ctx = ensureCardAudio();
    if (!ctx) return;
    // 魔法蓄力：上升光流 + 三次心跳脉冲 + 高频星屑
    cardTone(ctx, 261.63, 0.02, 0.98, "sine", 0.055, { to: 783.99, attack: 0.2 });
    cardTone(ctx, 264.2, 0.02, 0.98, "triangle", 0.022, { to: 790, attack: 0.24 });
    cardTone(ctx, 392, 0.02, 0.16, "triangle", 0.07, { to: 523.25 });
    cardTone(ctx, 440, 0.3, 0.16, "triangle", 0.065, { to: 659.25 });
    cardTone(ctx, 523.25, 0.6, 0.18, "triangle", 0.07, { to: 783.99 });
    cardTone(ctx, 1318.51, 0.42, 0.2, "sine", 0.025);
    cardTone(ctx, 1567.98, 0.64, 0.22, "sine", 0.028);
    cardTone(ctx, 1975.53, 0.82, 0.2, "sine", 0.03);
  }
  function playCardRevealSfx(seriesDone, allDone) {
    var ctx = ensureCardAudio();
    if (!ctx) return;
    // 揭晓：低频冲击 + 上行铃音琶音 + 星光尾音，系列集齐时加奏凯旋和弦
    cardTone(ctx, 146.83, 0, 0.38, "triangle", 0.11, { to: 73.42, attack: 0.008 });
    cardTone(ctx, 73.42, 0, 0.42, "sine", 0.08, { attack: 0.012 });
    var notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    for (var i = 0; i < notes.length; i++) {
      var off = 0.03 + i * 0.075;
      cardTone(ctx, notes[i], off, 0.36, i === notes.length - 1 ? "sine" : "triangle", 0.085);
      cardTone(ctx, notes[i] * 2, off, 0.2, "sine", 0.03);
    }
    cardTone(ctx, 1046.5, 0.42, 0.48, "sine", 0.055);
    cardTone(ctx, 1318.51, 0.42, 0.5, "sine", 0.045);
    cardTone(ctx, 1567.98, 0.44, 0.46, "sine", 0.035);
    if (seriesDone || allDone) {
      var fanfare = allDone ? [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093] :
        [659.25, 783.99, 987.77, 1318.51];
      for (var j = 0; j < fanfare.length; j++) {
        cardTone(ctx, fanfare[j], 0.5 + j * 0.095, 0.34, "triangle", 0.075);
        cardTone(ctx, fanfare[j] * 2, 0.5 + j * 0.095, 0.18, "sine", 0.026);
      }
      cardTone(ctx, 261.63, 0.5, 0.6, "triangle", 0.07);
      cardTone(ctx, 392, 0.5, 0.6, "sine", 0.05);
    }
  }
  function playCollectSfx(seriesDone, allDone) {
    var ctx = ensureCardAudio();
    if (!ctx) return;
    cardTone(ctx, 659.25, 0, 0.13, "triangle", 0.065, { to: 783.99 });
    cardTone(ctx, 1046.5, 0.07, 0.26, "sine", 0.07);
    cardTone(ctx, 1567.98, 0.12, 0.24, "sine", 0.032);
    if (seriesDone || allDone) {
      var extra = allDone ? [783.99, 1046.5, 1318.51, 1567.98, 2093] : [783.99, 987.77, 1174.66, 1567.98];
      for (var i = 0; i < extra.length; i++) cardTone(ctx, extra[i], 0.2 + i * 0.085, 0.3, "triangle", 0.06);
    }
  }
  function playAlbumSfx() {
    var ctx = ensureCardAudio();
    if (!ctx) return;
    cardTone(ctx, 587.33, 0, 0.2, "sine", 0.045);
    cardTone(ctx, 880, 0.08, 0.26, "sine", 0.04);
  }

  // ---------- 触发与优先级 ----------
  function rewardScreenActive() {
    var scr = $("reward-screen");
    return !!(scr && scr.classList.contains("active"));
  }
  function visibleModal(id) {
    var el = $(id);
    return !!(el && !el.classList.contains("hidden"));
  }
  function activeScreenName() {
    var el = document.querySelector(".screen.active");
    return el ? String(el.id || "").replace(/-screen$/, "") : "";
  }
  function shouldDefer() {
    if (!store || !pendingCard()) return true;
    if (modalOpen || albumOpen) return true;
    if (document.hidden || document.visibilityState === "hidden") return true;
    if (rewardScreenActive()) return true;
    if (visibleModal("gateRewardModal") || visibleModal("gateNoticeModal")) return true;
    if (visibleModal("pinModal") || visibleModal("settingsModal")) return true;
    if (window.ParentGate) {
      if (window.ParentGate.isOpen && window.ParentGate.isOpen()) return true;
      if (window.ParentGate.isPinOpen && window.ParentGate.isPinOpen()) return true;
      if (window.ParentGate.hasPendingReward && window.ParentGate.hasPendingReward()) return true;
    }
    if (activeScreenName() === "cet46") return true;
    if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) {
      if (!kidWaitAttached && window.KidReward.whenDone) {
        kidWaitAttached = true;
        window.KidReward.whenDone(function () {
          kidWaitAttached = false;
          scheduleShow(220);
        });
      }
      return true;
    }
    return false;
  }
  function scheduleShow(delay) {
    if (showTimer) clearTimeout(showTimer);
    showTimer = setTimeout(function () {
      showTimer = null;
      maybeShow();
    }, delay == null ? 450 : delay);
  }
  function maybeShow() {
    if (modalOpen || albumOpen) return false;
    if (!store) return false;
    var pending = pendingCard();
    if (!pending) return false;
    if (shouldDefer()) return false;
    openCard(pending);
    return true;
  }

  // ---------- 卡片弹窗 ----------
  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "cardRewardModal";
    modal.className = "modal card-reward-modal hidden";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "crcTitle");
    var rays = "";
    for (var r = 0; r < 12; r++) rays += '<i style="transform:rotate(' + (r * 30) + 'deg)"></i>';
    modal.innerHTML =
      '<div class="crc-panel">' +
        '<div class="crc-burst" aria-hidden="true"></div>' +
        '<div class="crc-rays" aria-hidden="true">' + rays + '</div>' +
        '<div class="crc-stage crc-stage1">' +
          '<div id="crcKicker" class="crc-kicker">✨ 新卡片正在发光…</div>' +
          '<h3 id="crcTitle" class="crc-title">神秘卡片即将揭晓！</h3>' +
          '<div class="crc-card-stage">' +
            '<div class="crc-card-glow" aria-hidden="true"></div>' +
            '<div class="crc-ring" aria-hidden="true"></div>' +
            '<div class="crc-flash" aria-hidden="true"></div>' +
            '<div class="crc-card-flip" id="crcCardFlip">' +
              '<div class="crc-card-back" aria-hidden="true">' +
                '<span class="crc-back-star">✦</span>' +
                '<span class="crc-back-q">? ? ?</span>' +
                '<small class="crc-back-sub">神秘卡片</small>' +
              '</div>' +
              '<div class="crc-card" id="crcCard">' +
                '<div class="crc-card-frame">' +
                  '<img id="crcCardImg" class="crc-card-img" alt="" />' +
                  '<div class="crc-card-shine" aria-hidden="true"></div>' +
                  '<div class="crc-card-top"><span id="crcCardNo" class="crc-card-no">NO.01</span><span id="crcCardStars" class="crc-card-stars">★</span></div>' +
                  '<div class="crc-card-bottom">' +
                    '<div class="crc-card-tags"><span id="crcCardBadge" class="crc-badge">萌可卡</span><span id="crcCardRarity" class="crc-rarity">R</span></div>' +
                    '<b id="crcCardHero" class="crc-hero">萌可</b>' +
                    '<small id="crcCardName" class="crc-card-name">星光萌可</small>' +
                  '</div>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div id="crcSparkles" class="crc-sparkles" aria-hidden="true"></div>' +
            '<div id="crcConfetti" class="crc-confetti" aria-hidden="true"></div>' +
          '</div>' +
          '<p id="crcCollection" class="crc-collection"></p>' +
          '<div id="crcSeriesPips" class="crc-series-pips"></div>' +
          '<button id="crcPrimaryBtn" class="big-btn crc-primary" type="button">确定 · 收下卡片</button>' +
        '</div>' +
        '<div class="crc-stage crc-stage2 hidden">' +
          '<div class="crc-done-row">' +
            '<div class="crc-mini-frame" id="crcMiniFrame"><img id="crcMiniImg" alt="" /></div>' +
            '<div class="crc-done-text">' +
              '<span class="crc-done-kicker">✅ 卡片已收下</span>' +
              '<b id="crcMiniTitle"></b>' +
              '<small id="crcMiniMeta"></small>' +
            '</div>' +
          '</div>' +
          '<div id="crcSeriesBanner" class="crc-series-banner hidden">' +
            '<span id="crcSeriesMedal" class="crc-series-medal">🏅</span>' +
            '<div class="crc-series-banner-text">' +
              '<b id="crcSeriesBannerTitle"></b>' +
              '<small id="crcSeriesBannerSub"></small>' +
            '</div>' +
          '</div>' +
          '<div class="crc-next-box">' +
            '<div id="crcNextLabel" class="crc-next-label"></div>' +
            '<div id="crcNextSeries" class="crc-next-series"></div>' +
            '<p id="crcStatsLine" class="crc-stats-line"></p>' +
            '<p id="crcNextLine" class="crc-next-line"></p>' +
            '<div id="crcProgressList" class="crc-progress-list">' +
              '<div class="crc-progress-row"><span class="crc-p-label">✅ 答对</span><span class="crc-bar"><i id="crcRightBar"></i></span><b id="crcRightTxt"></b></div>' +
              '<div class="crc-progress-row"><span class="crc-p-label">📖 学习</span><span class="crc-bar"><i id="crcStudyBar"></i></span><b id="crcStudyTxt"></b></div>' +
            '</div>' +
          '</div>' +
          '<button id="crcContinueBtn" class="big-btn crc-primary" type="button">继续加油</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
    $("crcPrimaryBtn").addEventListener("click", confirmStage1);
    $("crcContinueBtn").addEventListener("click", closeModal);
    return modal;
  }
  function prefersReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch (e) { return false; }
  }
  function makeSparkles(card, burst) {
    var box = $("crcSparkles");
    if (!box) return;
    box.innerHTML = "";
    var glyphs = card.theme === "mengke" ? ["♥", "✦", "★", "✧"] : ["✦", "★", "✧", "◆"];
    for (var i = 0; i < 18; i++) {
      var s = document.createElement("i");
      s.className = "crc-spark s" + (i % 3);
      s.style.left = (4 + Math.random() * 92) + "%";
      s.style.top = (3 + Math.random() * 92) + "%";
      s.style.animationDelay = (Math.random() * 2.2) + "s";
      s.style.fontSize = (10 + Math.random() * 16) + "px";
      s.textContent = glyphs[i % glyphs.length];
      box.appendChild(s);
    }
    var cf = $("crcConfetti");
    if (cf) {
      cf.innerHTML = "";
      var count = burst ? 30 : 20;
      for (var j = 0; j < count; j++) {
        var p = document.createElement("i");
        p.className = "crc-confetti-piece c" + (j % 6) + (j % 3 === 0 ? " round" : "");
        p.style.left = (Math.random() * 100) + "%";
        p.style.animationDelay = (burst ? Math.random() * 0.35 : 0.2 + Math.random() * 0.7) + "s";
        p.style.animationDuration = (1.5 + Math.random() * 1.4) + "s";
        cf.appendChild(p);
      }
    }
  }
  // 翻牌瞬间从卡片中心向四周飞散星光；用 transition 实现，兼容旧电视 WebView
  function makeBurstSparkles() {
    var box = $("crcSparkles");
    if (!box) return;
    if (prefersReducedMotion()) return;
    for (var i = 0; i < 16; i++) {
      var s = document.createElement("i");
      s.className = "crc-burst-spark";
      s.style.left = "50%";
      s.style.top = "48%";
      s.textContent = i % 3 === 0 ? "✦" : (i % 3 === 1 ? "★" : "✧");
      box.appendChild(s);
      (function (el) {
        var ang = (Math.PI * 2 * (i || 0)) / 16 + (Math.random() - 0.5) * 0.25;
        var dist = 84 + Math.random() * 76;
        var dx = Math.cos(ang) * dist, dy = Math.sin(ang) * dist;
        setTimeout(function () {
          try {
            el.style.transform = "translate(-50%, -50%) translate(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px) scale(1.15) rotate(" + Math.round(Math.random() * 180) + "deg)";
            el.style.opacity = "0";
          } catch (e) {}
        }, 20 + i * 5);
      })(s);
    }
  }
  function speakCard(text) {
    if (!text) return;
    if (window.isSoundOn && !window.isSoundOn()) return;
    if (!window.speak) return;
    try { window.speak(text); } catch (e) {}
  }
  function focusEl(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
  }
  function renderSeriesPips(box, type, card) {
    if (!box) return;
    var conf = TYPES[type];
    if (!conf) { box.innerHTML = ""; return; }
    var owned = seriesOwned(type);
    var html = '<span class="crc-pips-label">' + conf.label + '系列 ' + owned + ' / ' + conf.cards.length + '</span><span class="crc-pips-dots">';
    for (var i = 1; i <= conf.cards.length; i++) {
      html += '<i class="' + (store.collected[type + "-" + i] ? "on" : "") + '"></i>';
    }
    html += '</span>';
    if (card && card.rarity) html += '<span class="crc-pips-rarity">' + card.rarity + ' · ' + card.rarityLabel + '</span>';
    box.innerHTML = html;
  }
  function cardVoiceLine(card) {
    var conf = TYPES[card.type] || {};
    var seriesCount = seriesOwned(card.type);
    var allDone = collectedCount() >= TOTAL;
    if (allDone) {
      return "太棒啦！第 " + TOTAL + " 张卡片到手，全部卡片图鉴集齐，你是我们的小小卡片收藏大师！";
    }
    if (seriesCount >= 4) {
      return "太厉害啦！你收集到了第 " + card.no + " 张卡片，" + card.typeLabel + "系列四张全部集齐，获得系列徽章！";
    }
    if (seriesCount === 1 && card.no > 1) {
      return "新系列登场啦！" + (conf.opener || "") + "你已经收集了第 " + card.no + " 张卡片，" + card.typeLabel + "，" + card.hero + "，" + card.title + "！";
    }
    return (conf.opener || "太棒啦！") + "你已经收集了第 " + card.no + " 张卡片，" + card.typeLabel + "，" + card.hero + "，" + card.title + "！";
  }
  function openCard(card) {
    if (!card) return;
    ensureModal();
    if (revealTimer) { clearTimeout(revealTimer); revealTimer = null; }
    if (focusTimer) { clearTimeout(focusTimer); focusTimer = null; }
    revealPending = false;
    focusBefore = document.activeElement;
    modalOpen = true;
    stage = 1;
    currentId = card.id;
    modal.className = "modal card-reward-modal card-theme-" + card.theme + " crc-revealing";
    var flip = $("crcCardFlip");
    var img = $("crcCardImg");
    img.src = card.img;
    img.alt = card.typeLabel + " " + card.hero + " " + card.title;
    $("crcCardNo").textContent = "NO." + (card.no < 10 ? "0" : "") + card.no;
    $("crcCardStars").textContent = new Array(card.idx + 1).join("★");
    $("crcCardBadge").textContent = card.badge;
    $("crcCardRarity").textContent = card.rarity;
    $("crcCardHero").textContent = card.hero;
    $("crcCardName").textContent = card.title;
    $("crcKicker").textContent = "✨ 新卡片正在发光…";
    $("crcTitle").textContent = "神秘卡片即将揭晓！";
    $("crcCollection").textContent = "已收集 " + collectedCount() + " / " + TOTAL + " 张 · 第 " + card.no + " 张";
    renderSeriesPips($("crcSeriesPips"), card.type, card);
    if (flip) flip.classList.remove("is-flipped");
    modal.classList.remove("hidden");
    if (document.body.classList.contains("card-modal-open") === false) document.body.classList.add("card-modal-open");
    showStage(1);
    makeSparkles(card, false);
    // 复位动画后重新触发卡背蓄力
    try { void modal.offsetWidth; } catch (e) {}
    playCardChargeSfx();
    var delay = prefersReducedMotion() ? 50 : 1020;
    revealPending = true;
    revealTimer = setTimeout(function () {
      revealTimer = null;
      if (!modalOpen || currentId !== card.id || stage !== 1) return;
      finishReveal(card);
    }, delay);
    setTimeout(function () { if (modalOpen && stage === 1 && !revealPending) focusEl($("crcPrimaryBtn")); }, 80);
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(40);
  }
  function finishReveal(card) {
    if (!modalOpen || !currentId || stage !== 1) return;
    if (revealTimer) { clearTimeout(revealTimer); revealTimer = null; }
    revealPending = false;
    if (!card) card = cardById(currentId);
    if (!card) return;
    var seriesDone = seriesOwned(card.type) >= 4;
    var allDone = collectedCount() >= TOTAL;
    $("crcKicker").textContent = seriesDone ? "🏅 系列徽章点亮啦！" : "🎉 新卡片到手啦！";
    $("crcTitle").textContent = "你已经收集了第 " + card.no + " 张卡片！";
    var flip = $("crcCardFlip");
    if (flip) flip.classList.add("is-flipped");
    modal.classList.remove("crc-revealing");
    modal.classList.add("crc-revealed");
    makeSparkles(card, true);
    makeBurstSparkles();
    playCardRevealSfx(seriesDone, allDone);
    speakCard(cardVoiceLine(card));
    if (focusTimer) clearTimeout(focusTimer);
    focusTimer = setTimeout(function () {
      focusTimer = null;
      if (modalOpen && stage === 1) focusEl($("crcPrimaryBtn"));
    }, prefersReducedMotion() ? 50 : 480);
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(40);
  }
  function showStage(n) {
    stage = n;
    var s1 = modal.querySelector(".crc-stage1");
    var s2 = modal.querySelector(".crc-stage2");
    if (s1) s1.classList.toggle("hidden", n !== 1);
    if (s2) s2.classList.toggle("hidden", n !== 2);
    var first = n === 1 ? $("crcPrimaryBtn") : $("crcContinueBtn");
    if (n === 2) setTimeout(function () { if (modalOpen && stage === n) focusEl(first); }, 60);
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(40);
  }
  function confirmStage1() {
    if (!modalOpen || stage !== 1 || !currentId) return;
    if (revealPending) return;
    var card = cardById(currentId);
    if (!card) { closeModal(); return; }
    store.seen[currentId] = Date.now();
    save();
    updateEntry();
    var seriesDone = seriesOwned(card.type) >= 4;
    var allDone = collectedCount() >= TOTAL;
    // 填充第二段：已答对/学习时长 + 下一张卡片进度
    var miniImg = $("crcMiniImg");
    miniImg.src = card.img;
    miniImg.alt = card.displayName;
    var miniFrame = $("crcMiniFrame");
    if (miniFrame) miniFrame.className = "crc-mini-frame card-theme-" + card.theme;
    $("crcMiniTitle").textContent = "第 " + card.no + " 张 · " + card.typeLabel + " · " + card.hero;
    $("crcMiniMeta").textContent = card.title + "（已收下）";
    var next = nextCard();
    var totalMin = Math.floor(store.totalStudySec / 60);
    var statsLine = $("crcStatsLine");
    var nextLine = $("crcNextLine");
    var nextLabel = $("crcNextLabel");
    var nextSeries = $("crcNextSeries");
    var list = $("crcProgressList");
    var btn = $("crcContinueBtn");
    var banner = $("crcSeriesBanner");
    var speakText = "";
    if (banner) {
      if (allDone) {
        banner.className = "crc-series-banner is-all card-theme-" + card.theme;
        $("crcSeriesMedal").textContent = "🏆";
        $("crcSeriesBannerTitle").textContent = "全部系列徽章点亮！";
        $("crcSeriesBannerSub").textContent = TOTAL + " 张卡片全部集齐，小小卡片收藏大师诞生啦！";
      } else if (seriesDone) {
        banner.className = "crc-series-banner card-theme-" + card.theme;
        $("crcSeriesMedal").textContent = "🏅";
        $("crcSeriesBannerTitle").textContent = "「" + card.typeLabel + "」系列徽章点亮！";
        $("crcSeriesBannerSub").textContent = card.typeLabel + "系列 4 张卡片全部集齐，太厉害了！";
      } else {
        banner.className = "crc-series-banner hidden";
      }
    }
    if (next) {
      var req = needForCount(collectedCount());
      var needRight = Math.max(0, req.right - store.sinceRight);
      var needSec = Math.max(0, req.min * 60 - store.sinceStudySec);
      var needMin = Math.max(0, Math.ceil(needSec / 60));
      var curMin = Math.floor(store.sinceStudySec / 60);
      nextLabel.textContent = "🎯 下一张：" + next.typeLabel + " · " + next.hero + "（" + next.title + "）";
      renderSeriesPips(nextSeries, next.type, null);
      if (nextSeries) nextSeries.classList.remove("hidden");
      statsLine.textContent = "你已累计答对 " + store.totalRight + " 道题，学习了 " + totalMin + " 分钟。";
      nextLine.textContent = "再答对 " + needRight + " 题，或再学习 " + needMin + " 分钟，就能得到下一张卡片啦！";
      if (list) list.classList.remove("hidden");
      $("crcRightBar").style.width = Math.round(Math.min(1, store.sinceRight / req.right) * 100) + "%";
      $("crcStudyBar").style.width = Math.round(Math.min(1, store.sinceStudySec / (req.min * 60)) * 100) + "%";
      $("crcRightTxt").textContent = store.sinceRight + " / " + req.right + " 题";
      $("crcStudyTxt").textContent = curMin + " / " + req.min + " 分钟";
      btn.textContent = "继续加油";
      speakText = (seriesDone ? "太厉害了！" + card.typeLabel + "系列四张卡片全部集齐，获得系列徽章！" : "") +
        "你已答对 " + store.totalRight + " 道题，学习了 " + totalMin + " 分钟。再答对 " + needRight + " 题，或再学习 " + needMin + " 分钟，就能得到下一张卡片啦！";
    } else {
      nextLabel.textContent = "🏆 图鉴已全部集齐";
      if (nextSeries) nextSeries.classList.add("hidden");
      statsLine.textContent = "你已累计答对 " + store.totalRight + " 道题，学习了 " + totalMin + " 分钟。";
      nextLine.textContent = TOTAL + " 张卡片全部集齐！你已经是我们的小小卡片收藏大师啦！";
      if (list) list.classList.add("hidden");
      btn.textContent = "太棒啦";
      speakText = "太棒啦！" + TOTAL + " 张卡片全部集齐，你已经是小小卡片收藏大师啦！";
    }
    playCollectSfx(seriesDone, allDone);
    showStage(2);
    setTimeout(function () {
      if (modalOpen && stage === 2 && currentId === card.id) speakCard(speakText);
    }, 160);
  }
  function resetRevealState() {
    if (revealTimer) { clearTimeout(revealTimer); revealTimer = null; }
    if (focusTimer) { clearTimeout(focusTimer); focusTimer = null; }
    revealPending = false;
    if (modal) modal.classList.remove("crc-revealing", "crc-revealed");
    var flip = $("crcCardFlip");
    if (flip) flip.classList.remove("is-flipped");
  }
  function closeModal() {
    if (!modalOpen) return;
    resetRevealState();
    modalOpen = false;
    currentId = null;
    stage = 1;
    if (modal) modal.classList.add("hidden");
    document.body.classList.remove("card-modal-open");
    updateEntry();
    try {
      if (focusBefore && document.body.contains(focusBefore) && typeof focusBefore.focus === "function") focusBefore.focus();
    } catch (e) {}
    focusBefore = null;
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(40);
    if (pendingCard()) scheduleShow(650);
  }
  // 游戏/视频奖励选择页优先级更高：让出位置但不把卡片标记为已看，奖励结束后再弹
  function dismissForReward() {
    if (albumOpen) {
      albumOpen = false;
      if (albumModal) albumModal.classList.add("hidden");
    }
    if (!modalOpen) return;
    resetRevealState();
    modalOpen = false;
    if (modal) modal.classList.add("hidden");
    document.body.classList.remove("card-modal-open");
  }

  // ---------- 卡片图鉴 ----------
  function ensureAlbum() {
    if (albumModal) return albumModal;
    albumModal = document.createElement("div");
    albumModal.id = "cardAlbumModal";
    albumModal.className = "modal card-album-modal hidden";
    albumModal.setAttribute("role", "dialog");
    albumModal.setAttribute("aria-modal", "true");
    albumModal.setAttribute("aria-labelledby", "cardAlbumTitle");
    albumModal.innerHTML =
      '<div class="crc-panel crc-album-panel">' +
        '<div class="crc-album-head">' +
          '<h3 id="cardAlbumTitle">🗂️ 卡片图鉴</h3>' +
          '<span id="cardAlbumSummary" class="crc-album-summary">0 / ' + TOTAL + '</span>' +
        '</div>' +
        '<div id="cardAlbumBadges" class="crc-album-badges"></div>' +
        '<div id="cardAlbumGrid" class="crc-album-grid"></div>' +
        '<p id="cardAlbumHint" class="crc-album-hint"></p>' +
        '<button id="cardAlbumCloseBtn" class="big-btn small crc-album-close" type="button">关闭图鉴</button>' +
      '</div>';
    document.body.appendChild(albumModal);
    $("cardAlbumCloseBtn").addEventListener("click", closeAlbum);
    return albumModal;
  }
  function renderAlbumBadges() {
    var box = $("cardAlbumBadges");
    if (!box) return;
    box.innerHTML = "";
    for (var i = 0; i < SERIES_ORDER.length; i++) {
      var type = SERIES_ORDER[i], conf = TYPES[type];
      var owned = seriesOwned(type);
      var done = owned >= conf.cards.length;
      var chip = document.createElement("span");
      chip.className = "crc-series-chip card-theme-" + conf.theme + (done ? " is-complete" : "") + (owned > 0 ? " is-started" : "");
      chip.innerHTML = '<i>' + conf.mark + '</i><em>' + (conf.short || conf.label) + '</em><b>' + owned + ' / ' + conf.cards.length + '</b>';
      box.appendChild(chip);
    }
  }
  function renderAlbum() {
    ensureAlbum();
    renderAlbumBadges();
    var grid = $("cardAlbumGrid");
    if (!grid) return;
    grid.innerHTML = "";
    for (var i = 0; i < ORDER.length; i++) {
      var c = cardById(ORDER[i]);
      var got = !!(store && store.collected[c.id]);
      var tile = document.createElement("div");
      tile.className = "crc-album-tile card-theme-" + c.theme + (got ? " is-owned" : " is-locked");
      if (got) {
        tile.innerHTML =
          '<div class="crc-album-art"><img src="' + c.img + '" alt="' + c.displayName + '" loading="lazy" />' +
          '<span class="crc-album-no">NO.' + (c.no < 10 ? "0" : "") + c.no + '</span>' +
          '<span class="crc-album-rarity">' + c.rarity + '</span></div>' +
          '<b class="crc-album-name">' + c.hero + '</b>' +
          '<small class="crc-album-sub">' + c.typeLabel + ' · ' + c.title + '</small>';
      } else {
        tile.innerHTML =
          '<div class="crc-album-art crc-album-locked-art"><span>❓</span><em>NO.' + (c.no < 10 ? "0" : "") + c.no + '</em></div>' +
          '<b class="crc-album-name">' + c.badge + '</b>' +
          '<small class="crc-album-sub">还没收集到哦</small>';
      }
      grid.appendChild(tile);
    }
    var count = collectedCount();
    $("cardAlbumSummary").textContent = count + " / " + TOTAL;
    var next = nextCard();
    var hint = $("cardAlbumHint");
    if (next) {
      var req = needForCount(count);
      var needRight = Math.max(0, req.right - store.sinceRight);
      var needMin = Math.max(0, Math.ceil((req.min * 60 - store.sinceStudySec) / 60));
      hint.textContent = "下一张：" + next.typeLabel + " · " + next.hero + " —— 再答对 " + needRight + " 题，或再学习 " + needMin + " 分钟就能收集到！";
    } else {
      hint.textContent = "🎉 " + TOTAL + " 张卡片全部集齐，你已经是卡片收藏大师啦！继续学习还能获得更多奖励哦～";
    }
  }
  function openAlbum() {
    if (modalOpen) return;
    ensureAlbum();
    albumOpen = true;
    renderAlbum();
    albumModal.classList.remove("hidden");
    playAlbumSfx();
    setTimeout(function () { if (albumOpen) focusEl($("cardAlbumCloseBtn")); }, 80);
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(40);
  }
  function closeAlbum() {
    if (!albumOpen) return;
    albumOpen = false;
    if (albumModal) albumModal.classList.add("hidden");
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(40);
    if (pendingCard()) scheduleShow(350);
  }
  function isOpen() { return modalOpen || albumOpen; }
  function isCardModalOpen() { return modalOpen; }
  function isAlbumOpen() { return albumOpen; }
  function handleBack() {
    if (modalOpen) {
      if (stage === 1) {
        if (revealPending) { finishReveal(cardById(currentId)); return true; }
        confirmStage1();
      } else closeModal();
      return true;
    }
    if (albumOpen) { closeAlbum(); return true; }
    return false;
  }

  // ---------- 首页 / TV 首页入口 ----------
  function updateEntry() {
    var sub = $("cardAlbumHomeSub");
    if (sub && store) {
      var count = collectedCount();
      var next = nextCard();
      if (next) {
        var req = needForCount(count);
        var needRight = Math.max(0, req.right - store.sinceRight);
        var needMin = Math.max(0, Math.ceil((req.min * 60 - store.sinceStudySec) / 60));
        sub.textContent = count + " / " + TOTAL + " · 还差" + needRight + "题或" + needMin + "分";
      } else {
        sub.textContent = "已集齐 " + TOTAL + " / " + TOTAL + " 🏆";
      }
    }
    var tvSub = $("tvCardsSub");
    if (tvSub && store) {
      tvSub.textContent = "已收集 " + collectedCount() + " / " + TOTAL;
    }
    if (albumOpen) renderAlbum();
  }
  function bindEntry() {
    var b = $("homeCardAlbumBtn");
    if (b && !b.__ccBound) {
      b.__ccBound = true;
      b.addEventListener("click", openAlbum);
    }
    updateEntry();
  }
  function init() {
    load();
    bindEntry();
    if (pendingCard()) scheduleShow(700);
    if (!initBound) {
      initBound = true;
      // 兜底重试：弹窗关闭/切屏后若仍有待展示卡片会自动补弹
      setInterval(function () {
        if (pendingCard() && !modalOpen && !albumOpen) maybeShow();
      }, 1800);
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden && pendingCard()) scheduleShow(500);
      });
    }
  }
  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) {}
    lastLostId = "";
    hideLossToast();
    store = defaultStore();
    save();
    updateEntry();
  }
  function reload() { load(); updateEntry(); }
  function onScreenChange(name) {
    if (!store) return;
    if (name === "reward" || name === "cet46") return;
    if (pendingCard()) scheduleShow(320);
  }

  window.CardCollection = {
    init: init,
    onRight: onRight,
    onStudySec: onStudySec,
    onWrongQuestion: onWrongQuestion,
    maybeShow: maybeShow,
    onScreenChange: onScreenChange,
    dismissForReward: dismissForReward,
    handleBack: handleBack,
    isOpen: isOpen,
    isCardModalOpen: isCardModalOpen,
    isAlbumOpen: isAlbumOpen,
    openAlbum: openAlbum,
    closeAlbum: closeAlbum,
    updateEntry: updateEntry,
    reset: reset,
    reload: reload,
    getState: function () {
      return {
        collected: storedCountSafe(), total: TOTAL, stage: stage, modalOpen: modalOpen,
        albumOpen: albumOpen, sinceRight: store ? store.sinceRight : 0,
        sinceStudySec: store ? store.sinceStudySec : 0, totalRight: store ? store.totalRight : 0,
        totalStudySec: store ? store.totalStudySec : 0, pending: pendingCard() ? pendingCard().id : null,
        revealing: revealPending,
        lostTotal: store ? store.lostTotal : 0, lastLost: lastLostId || (store ? store.lastLost : "")
      };
    }
  };
  function storedCountSafe() { return store ? collectedCount() : 0; }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();