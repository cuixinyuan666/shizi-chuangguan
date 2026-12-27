/* =========================================================
   卡片收藏奖励机制（v2.48）
   - 奥特曼卡 / 宇宙护卫队·风暴卡 / 咖宝车神卡，共 3 系列 × 4 张 = 12 张
   - 不依赖家长门槛：答对题目或累计学习时间均可推进卡片进度
   - 每张卡片解锁后弹出精美卡牌弹窗：先展示新卡，确定后展示下一张进度提醒
   - 优先级低于「学习达标 → 视频/游戏选择页」，奖励选择页结束后再弹出卡片
   ========================================================= */
(function () {
  "use strict";
  var KEY = "shizi_card_collection_v1";
  var $ = function (id) { return document.getElementById(id); };
  var TYPES = {
    ultraman: {
      label: "奥特曼", hero: "光之巨人", badge: "奥特曼卡",
      img: "assets/cards/card-light.svg", theme: "light",
      cards: ["光之勇者", "闪耀星辉", "银河守护", "传说之光"]
    },
    storm: {
      label: "宇宙护卫队", hero: "风暴", badge: "风暴卡",
      img: "assets/cards/card-storm.jpg", theme: "storm",
      cards: ["风之新星", "勇气之拳", "守护之力", "风暴力量"]
    },
    kabao: {
      label: "咖宝车神", hero: "咖宝", badge: "咖宝车神卡",
      img: "assets/cards/card-kabao.jpg", theme: "kabao",
      cards: ["出发！咖宝", "极速救援", "变形伙伴", "全能车神"]
    }
  };
  var ORDER = [];
  for (var round = 1; round <= 4; round++) {
    ORDER.push("ultraman-" + round, "storm-" + round, "kabao-" + round);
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
  var focusBefore = null;
  var kidWaitAttached = false;
  var initBound = false;

  function defaultStore() {
    return { v: 1, collected: {}, seen: {}, sinceRight: 0, sinceStudySec: 0, totalRight: 0, totalStudySec: 0 };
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
    return {
      id: id, type: type, idx: idx, no: no,
      typeLabel: conf.label, hero: conf.hero, badge: conf.badge,
      title: conf.cards[idx - 1], img: conf.img, theme: conf.theme,
      displayName: conf.label + " · " + conf.hero + " · " + conf.cards[idx - 1]
    };
  }
  function collectedCount() {
    var n = 0;
    for (var i = 0; i < ORDER.length; i++) if (store && store.collected[ORDER[i]]) n++;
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
  // 每 3 张提高一档目标；答对题数或学习分钟满足任一即可
  function needForCount(n) {
    if (n < 3) return { right: 5, min: 5 };
    if (n < 6) return { right: 7, min: 7 };
    if (n < 9) return { right: 9, min: 9 };
    return { right: 12, min: 12 };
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
    modal.innerHTML =
      '<div class="crc-panel">' +
        '<div class="crc-burst" aria-hidden="true"></div>' +
        '<div class="crc-stage crc-stage1">' +
          '<div class="crc-kicker">🎉 新卡片到手啦！</div>' +
          '<h3 id="crcTitle" class="crc-title">你已经收集了第 1 张卡片！</h3>' +
          '<div class="crc-card-stage">' +
            '<div class="crc-card-glow" aria-hidden="true"></div>' +
            '<div class="crc-card" id="crcCard">' +
              '<div class="crc-card-frame">' +
                '<img id="crcCardImg" class="crc-card-img" alt="" />' +
                '<div class="crc-card-shine" aria-hidden="true"></div>' +
                '<div class="crc-card-top"><span id="crcCardNo" class="crc-card-no">NO.01</span><span id="crcCardStars" class="crc-card-stars">★</span></div>' +
                '<div class="crc-card-bottom">' +
                  '<span id="crcCardBadge" class="crc-badge">奥特曼卡</span>' +
                  '<b id="crcCardHero" class="crc-hero">光之巨人</b>' +
                  '<small id="crcCardName" class="crc-card-name">光之勇者</small>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div id="crcSparkles" class="crc-sparkles" aria-hidden="true"></div>' +
            '<div id="crcConfetti" class="crc-confetti" aria-hidden="true"></div>' +
          '</div>' +
          '<p id="crcCollection" class="crc-collection"></p>' +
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
          '<div class="crc-next-box">' +
            '<div id="crcNextLabel" class="crc-next-label"></div>' +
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
  function makeSparkles(card) {
    var box = $("crcSparkles");
    if (!box) return;
    box.innerHTML = "";
    for (var i = 0; i < 14; i++) {
      var s = document.createElement("i");
      s.className = "crc-spark";
      s.style.left = (8 + Math.random() * 84) + "%";
      s.style.top = (4 + Math.random() * 84) + "%";
      s.style.animationDelay = (Math.random() * 1.8) + "s";
      s.style.fontSize = (10 + Math.random() * 14) + "px";
      s.textContent = i % 3 === 0 ? "✦" : (i % 3 === 1 ? "✧" : "★");
      box.appendChild(s);
    }
    var cf = $("crcConfetti");
    if (cf) {
      cf.innerHTML = "";
      for (var j = 0; j < 22; j++) {
        var p = document.createElement("i");
        p.className = "crc-confetti-piece c" + (j % 5);
        p.style.left = (Math.random() * 100) + "%";
        p.style.animationDelay = (Math.random() * 0.7) + "s";
        p.style.animationDuration = (1.6 + Math.random() * 1.4) + "s";
        cf.appendChild(p);
      }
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
  function openCard(card) {
    if (!card) return;
    ensureModal();
    focusBefore = document.activeElement;
    modalOpen = true;
    stage = 1;
    currentId = card.id;
    modal.className = "modal card-reward-modal card-theme-" + card.theme;
    var title = $("crcTitle");
    title.textContent = "你已经收集了第 " + card.no + " 张卡片！";
    var img = $("crcCardImg");
    img.src = card.img;
    img.alt = card.typeLabel + " " + card.hero + " " + card.title;
    $("crcCardNo").textContent = "NO." + (card.no < 10 ? "0" : "") + card.no;
    $("crcCardStars").textContent = new Array(card.idx + 1).join("★");
    $("crcCardBadge").textContent = card.badge;
    $("crcCardHero").textContent = card.hero;
    $("crcCardName").textContent = card.title;
    $("crcCollection").textContent = "已收集 " + collectedCount() + " / " + TOTAL + " 张 · 第 " + card.no + " 张";
    modal.classList.remove("hidden");
    if (document.body.classList.contains("card-modal-open") === false) document.body.classList.add("card-modal-open");
    showStage(1);
    makeSparkles(card);
    speakCard("太棒啦！你已经收集了第 " + card.no + " 张卡片，" + card.typeLabel + "，" + card.hero + "，" + card.title + "！");
    setTimeout(function () { if (modalOpen && stage === 1) focusEl($("crcPrimaryBtn")); }, 80);
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(40);
  }
  function showStage(n) {
    stage = n;
    var s1 = modal.querySelector(".crc-stage1");
    var s2 = modal.querySelector(".crc-stage2");
    if (s1) s1.classList.toggle("hidden", n !== 1);
    if (s2) s2.classList.toggle("hidden", n !== 2);
    var first = n === 1 ? $("crcPrimaryBtn") : $("crcContinueBtn");
    setTimeout(function () { if (modalOpen && stage === n) focusEl(first); }, 60);
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(40);
  }
  function confirmStage1() {
    if (!modalOpen || stage !== 1 || !currentId) return;
    var card = cardById(currentId);
    if (!card) { closeModal(); return; }
    store.seen[currentId] = Date.now();
    save();
    updateEntry();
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
    var list = $("crcProgressList");
    var btn = $("crcContinueBtn");
    var speakText = "";
    if (next) {
      var req = needForCount(collectedCount());
      var needRight = Math.max(0, req.right - store.sinceRight);
      var needSec = Math.max(0, req.min * 60 - store.sinceStudySec);
      var needMin = Math.max(0, Math.ceil(needSec / 60));
      var curMin = Math.floor(store.sinceStudySec / 60);
      nextLabel.textContent = "🎯 下一张：" + next.typeLabel + " · " + next.hero + "（" + next.title + "）";
      statsLine.textContent = "你已累计答对 " + store.totalRight + " 道题，学习了 " + totalMin + " 分钟。";
      nextLine.textContent = "再答对 " + needRight + " 题，或再学习 " + needMin + " 分钟，就能得到下一张卡片啦！";
      if (list) list.classList.remove("hidden");
      $("crcRightBar").style.width = Math.round(Math.min(1, store.sinceRight / req.right) * 100) + "%";
      $("crcStudyBar").style.width = Math.round(Math.min(1, store.sinceStudySec / (req.min * 60)) * 100) + "%";
      $("crcRightTxt").textContent = store.sinceRight + " / " + req.right + " 题";
      $("crcStudyTxt").textContent = curMin + " / " + req.min + " 分钟";
      btn.textContent = "继续加油";
      speakText = "你已答对 " + store.totalRight + " 道题，学习了 " + totalMin + " 分钟。再答对 " + needRight + " 题，或再学习 " + needMin + " 分钟，就能得到下一张卡片啦！";
    } else {
      nextLabel.textContent = "🏆 图鉴已全部集齐";
      statsLine.textContent = "你已累计答对 " + store.totalRight + " 道题，学习了 " + totalMin + " 分钟。";
      nextLine.textContent = "12 张卡片全部集齐！你已经是我们的小小卡片收藏大师啦！";
      if (list) list.classList.add("hidden");
      btn.textContent = "太棒啦";
      speakText = "太棒啦！12 张卡片全部集齐，你已经是小小卡片收藏大师啦！";
    }
    showStage(2);
    speakCard(speakText);
  }
  function closeModal() {
    if (!modalOpen) return;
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
          '<span id="cardAlbumSummary" class="crc-album-summary">0 / 12</span>' +
        '</div>' +
        '<div id="cardAlbumGrid" class="crc-album-grid"></div>' +
        '<p id="cardAlbumHint" class="crc-album-hint"></p>' +
        '<button id="cardAlbumCloseBtn" class="big-btn small crc-album-close" type="button">关闭图鉴</button>' +
      '</div>';
    document.body.appendChild(albumModal);
    $("cardAlbumCloseBtn").addEventListener("click", closeAlbum);
    return albumModal;
  }
  function renderAlbum() {
    ensureAlbum();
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
          '<span class="crc-album-no">NO.' + (c.no < 10 ? "0" : "") + c.no + '</span></div>' +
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
      hint.textContent = "🎉 12 张卡片全部集齐，你已经是卡片收藏大师啦！继续学习还能获得更多奖励哦～";
    }
  }
  function openAlbum() {
    if (modalOpen) return;
    ensureAlbum();
    albumOpen = true;
    renderAlbum();
    albumModal.classList.remove("hidden");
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
      if (stage === 1) confirmStage1(); else closeModal();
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
        totalStudySec: store ? store.totalStudySec : 0, pending: pendingCard() ? pendingCard().id : null
      };
    }
  };
  function storedCountSafe() { return store ? collectedCount() : 0; }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
