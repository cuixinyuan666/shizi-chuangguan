/* =========================================================
   Android TV 横屏 / 遥控器焦点导航层
   - 仅在 window.__TV_EDITION__ 为 true 时启用
   - 手机版与浏览器普通模式完全不进入本逻辑
   ========================================================= */
(function () {
  "use strict";
  if (!window.__TV_EDITION__) return;
  window.__TV_MODE__ = true;

  var doc = document;
  var FOCUS_SELECTOR = [
    "button", "a[href]", "input:not([type=hidden])", "select", "textarea",
    "[role=button]", "[onclick]", ".hz", ".m-hz", ".mw-char", ".en-word",
    ".cet-token", ".review-chip", ".rr-ch", ".adv-tap-char", "video[controls]"
  ].join(",");
  var EXTRA_SELECTOR = ".hz, .m-hz, .mw-char, .en-word, .cet-token, .review-chip, .rr-ch, .adv-tap-char";
  var OVERLAY_IDS = [
    "kidRewardModal", "gateRewardModal", "gateNoticeModal", "pinModal", "cetQuizModal", "settingsModal", "cetWordModal", "cetTransModal",
    "popupCharScreen", "mathCharModal", "englishWordModal", "generalCharModal", "cardRewardModal", "cardAlbumModal"
  ];

  // 老款 Android 6 电视系统字体缺少的新版 Emoji 兼容映射（避免显示方框）
  var EMOJI_FALLBACK = {
    "\uD83D\uDD90": "\u270B", "\uD83E\uDDF8": "\uD83D\uDC3B", "\uD83E\uDD81": "\uD83D\uDC2F",
    "\uD83D\uDDD3": "\uD83D\uDCC5", "\uD83D\uDECF": "\uD83D\uDCA4", "\uD83C\uDFD9": "\uD83C\uDFE2",
    "\uD83E\uDD1D": "\uD83D\uDC6B", "\uD83E\uDD57": "\uD83C\uDF4E", "\uD83C\uDF26": "\uD83C\uDF08",
    "\uD83C\uDFDB": "\uD83C\uDFEB", "\uD83E\uDDF1": "\uD83C\uDFF0", "\uD83E\uDD86": "\uD83D\uDC24",
    "\uD83E\uDD95": "\uD83D\uDC0A", "\uD83E\uDD5A": "\uD83C\uDF73", "\uD83D\uDC41": "\uD83D\uDC40",
    "\uD83E\uDD85": "\uD83D\uDC26", "\uD83E\uDD92": "\uD83D\uDC2A", "\uD83C\uDFDD": "\uD83C\uDF34",
    "\uD83E\uDDCA": "\u2744\uFE0F", "\uD83E\uDDC3": "\uD83C\uDF79", "\uD83E\uDDE5": "\uD83D\uDC55",
    "\uD83E\uDEBC": "\uD83D\uDC19", "\uD83E\uDE81": "\uD83C\uDF88", "\uD83E\uDD98": "\uD83D\uDC07",
    "\uD83E\uDD5B": "\uD83C\uDF7C", "\uD83E\uDEBA": "\uD83D\uDC23", "\uD83E\uDD89": "\uD83D\uDC26",
    "\uD83E\uDDC5": "\uD83C\uDF30", "\uD83E\uDD2B": "\uD83D\uDE36", "\uD83C\uDF27": "\u2614",
    "\uD83E\uDD16": "\uD83D\uDC7E", "\uD83E\uDD84": "\uD83D\uDC34", "\uD83E\uDD66": "\uD83C\uDF3F",
    "\uD83E\uDDBA": "\uD83D\uDC77", "\uD83E\uDE9F": "\uD83C\uDFE0", "\uD83E\uDD8A": "\uD83D\uDC3A",
    "\uD83E\uDE93": "\uD83D\uDD28", "\uD83E\uDE80": "\u26BD", "\uD83E\uDD63": "\uD83C\uDF72",
    "\uD83E\uDDF6": "\uD83D\uDC11", "\uD83E\uDD93": "\uD83D\uDC34", "\uD83E\uDD52": "\uD83C\uDF48",
    "\uD83E\uDDEE": "\u2795", "\uD83E\uDDE9": "\uD83C\uDFB2", "\uD83E\uDDE0": "\uD83D\uDCA1",
    "\uD83D\uDFE6": "\uD83D\uDD37", "\uD83E\uDDED": "\uD83D\uDCCD", "\uD83D\uDEE1": "\uD83D\uDEA6",
    "\uD83E\uDDEC": "\uD83D\uDD2C", "\uD83E\uDD6C": "\uD83C\uDF3F"
  };

  // 首页左右两栏卡片的遥控器方向映射（纯几何算法会漏掉右侧工具卡）
  // 电视版大屏首页（清爽 6 宫格 + 底部工具栏）的遥控器方向映射
  var TV_HOME_NAV = {
    soundBtn: { right: "settingsBtn", down: "tvGoChinese", left: null, up: null },
    settingsBtn: { left: "soundBtn", down: "tvGoMath", right: null, up: null },
    tvGoChinese: { right: "tvGoMath", down: "tvGoEnglish", left: null, up: "soundBtn" },
    tvGoMath: { left: "tvGoChinese", down: "tvGoGeneral", right: null, up: "settingsBtn" },
    tvGoEnglish: { up: "tvGoChinese", right: "tvGoGeneral", left: null, down: "tvGoMixed" },
    tvGoGeneral: { up: "tvGoMath", left: "tvGoEnglish", right: null, down: "tvGoCet46" },
    tvGoMixed: { up: "tvGoEnglish", right: "tvGoCet46", left: null, down: "tvGoReview" },
    tvGoCet46: { up: "tvGoGeneral", left: "tvGoMixed", right: null, down: "tvGoWrongBook" },
    tvGoReview: { right: "tvGoWrongBook", up: "tvGoMixed", left: null, down: null },
    tvGoWrongBook: { left: "tvGoReview", up: "tvGoCet46", right: "tvGoCards", down: null },
    tvGoCards: { left: "tvGoWrongBook", up: "tvGoCet46", right: null, down: null }
  };
  var HOME_NAV = {
    startReadBtn: { down: "startQuizHomeBtn", up: "settingsBtn" },
    startQuizHomeBtn: { up: "startReadBtn", down: "homeReviewBtn" },
    homeReviewBtn: { up: "startQuizHomeBtn", down: "homeWrongBookBtn" },
    homeWrongBookBtn: { up: "homeReviewBtn", down: "homeMixedBtn" },
    homeMixedBtn: { up: "homeReviewBtn", down: "homeGoCet46" },
    homeGoCet46: { up: "homeMixedBtn" }
  };

  function compatEmojiTree(root) {
    if (!root || !doc.createTreeWalker) return;
    var walker = doc.createTreeWalker(root, 4, null, false); // SHOW_TEXT
    var node;
    while ((node = walker.nextNode())) {
      var v = node.nodeValue;
      if (!v || !/[\uD800-\uDFFF]/.test(v)) continue;
      if (node.__tvEmojiSrc === v) continue;
      var p = node.parentNode;
      var tag = p && p.tagName ? p.tagName : "";
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA") continue;
      var out = "", i = 0, changed = false;
      while (i < v.length) {
        var code = v.charCodeAt(i);
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < v.length) {
          var next = i + 2;
          while (next < v.length) {
            var c2 = v.charCodeAt(next);
            if (c2 === 0xFE0F || c2 === 0x20E3) next++; else break;
          }
          var base = v.substr(i, 2);
          var tok = v.slice(i, next);
          if (EMOJI_FALLBACK[base]) { out += EMOJI_FALLBACK[base]; changed = true; }
          else out += tok;
          i = next;
        } else {
          out += v.charAt(i);
          i++;
        }
      }
      if (changed) node.nodeValue = out;
      node.__tvEmojiSrc = node.nodeValue;
    }
  }

  var currentScreenKey = "";
  var screenFocusMemory = {};
  var lastOverlayId = "";
  var overlayReturnFocus = null;
  var refreshTimer = null;
  var navLockAt = 0;
  var pendingContentUntil = 0;
  var lastVideoSyncAt = 0;
  var iframePreparedDocs = typeof WeakSet === "function" ? new WeakSet() : null;

  function $(id) { return doc.getElementById(id); }
  function isTV() { return true; }
  function visible(el) {
    if (!el) return false;
    if (el.closest && el.closest(".hidden")) return false;
    var cs;
    try { cs = window.getComputedStyle(el); } catch (e) { return false; }
    if (!cs || cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
    var r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }
  function disabled(el) {
    if (!el) return true;
    if (el.disabled) return true;
    // v2.46.0 冒险地图锁定关卡：允许遥控器聚焦预览，按确认/下会抖动并语音提示
    if (el.classList && el.classList.contains("am-node") && el.classList.contains("is-locked")) return false;
    if (el.getAttribute && el.getAttribute("aria-disabled") === "true") return true;
    if (el.classList && (el.classList.contains("locked") || el.classList.contains("disabled") || el.classList.contains("limit-off"))) return true;
    if (el.closest && el.closest(".locked, .disabled, [aria-disabled=true]")) return true;
    return false;
  }
  function overlayVisible(el) {
    if (!el) return false;
    if (el.classList && el.classList.contains("hidden")) return false;
    var cs;
    try { cs = window.getComputedStyle(el); } catch (e) { return false; }
    return !!(cs && cs.display !== "none" && cs.visibility !== "hidden");
  }
  function getActiveOverlay() {
    var best = null, bestZ = -1;
    OVERLAY_IDS.forEach(function (id) {
      var el = $(id);
      if (overlayVisible(el)) {
        var z = parseInt(window.getComputedStyle(el).zIndex, 10) || 50;
        if (z >= bestZ) { bestZ = z; best = el; }
      }
    });
    if (best) return { el: best, key: "overlay:" + best.id };
    var any = doc.querySelectorAll(".modal, .cet-modal");
    for (var i = 0; i < any.length; i++) {
      if (overlayVisible(any[i])) {
        var z2 = parseInt(window.getComputedStyle(any[i]).zIndex, 10) || 50;
        if (z2 >= bestZ) { bestZ = z2; best = any[i]; }
      }
    }
    return best ? { el: best, key: "overlay:" + best.id } : null;
  }
  function getActiveScreen() {
    return doc.querySelector(".screen.active");
  }
  function getScreenKey() {
    var s = getActiveScreen();
    return s ? s.id : "none";
  }
  function getGameFrame() { return $("gameFrame"); }
  function isGameActive() {
    var wrap = $("rewardGameWrap"), frame = getGameFrame();
    return !!(wrap && !wrap.classList.contains("hidden") && frame && frame.getAttribute("src") && frame.getAttribute("src") !== "about:blank");
  }
  function isVideoActive() {
    var wrap = $("rewardVideoWrap");
    return !!(wrap && !wrap.classList.contains("hidden"));
  }

  window.__tvRefreshSoon = function (delay) { scheduleRefresh(delay == null ? 80 : delay); };

  /* ---------- 让可点击的文字/卡片可通过遥控器聚焦 ---------- */
  function decorate(root) {
    var nodes = (root || doc).querySelectorAll(EXTRA_SELECTOR);
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.getAttribute("tabindex") === null) el.setAttribute("tabindex", "0");
      if (!el.getAttribute("role")) el.setAttribute("role", "button");
    }
    var v = $("rewardVideo");
    if (v && v.getAttribute("tabindex") === null) v.setAttribute("tabindex", "0");
  }

  function collectCandidates(scopeEl) {
    var scope = scopeEl || doc;
    decorate(scope);
    var all = scope.querySelectorAll(FOCUS_SELECTOR);
    var out = [];
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (!visible(el) || disabled(el)) continue;
      if (el.id === "videoUrlInput") continue; // 电视端跳过软键盘网址输入框，避免焦点陷阱
      if (el.tagName === "INPUT" && (el.type || "").toLowerCase() === "number") continue; // 数字输入框改用遥控器 +/- 步进按钮
      // 跳过嵌套在另一个可聚焦元素内的元素
      var p = el.parentElement;
      var nested = false;
      while (p && p !== scope && p !== doc.body) {
        if (p.matches && p.matches(FOCUS_SELECTOR)) { nested = true; break; }
        p = p.parentElement;
      }
      if (nested) continue;
      out.push(el);
    }
    return out;
  }
  function rectOf(el) {
    var r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2, w: r.width, h: r.height };
  }
  function focusEl(el) {
    if (!el) return false;
    try {
      el.focus({ preventScroll: true });
    } catch (e) {
      try { el.focus(); } catch (e2) { return false; }
    }
    var r = el.getBoundingClientRect();
    // 卡片弹窗 / 图鉴为居中浮层且高度已适配电视视口，不自动滚动面板，避免顶部标题被滚出视野
    var fixedOverlay = null;
    try { fixedOverlay = el.closest ? el.closest("#cardRewardModal, #cardAlbumModal") : null; } catch (e0) {}
    if (!fixedOverlay && (r.top < 78 || r.bottom > window.innerHeight - 96 || r.left < 8 || r.right > window.innerWidth - 8)) {
      try { el.scrollIntoView({ block: "center", inline: "nearest", behavior: "auto" }); } catch (e3) {}
    }
    return true;
  }

  /* ---------- 初始焦点选择 ---------- */
  function firstMatching(list, selector) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].matches && list[i].matches(selector)) return list[i];
    }
    return null;
  }
  function pickInitialInModal(overlayEl, cands) {
    var id = overlayEl.id;
    var el = null;
    if (id === "cetQuizModal") el = firstMatching(cands, ".cet-qopt");
    else if (id === "cetWordModal") el = $("cetWordSpeak") || $("cetWordClose2");
    else if (id === "cetTransModal") el = $("cetTransClose2") || $("cetTransClose");
    else if (id === "popupCharScreen") el = $("popupSpeak") || $("closePopup");
    else if (id === "englishWordModal") el = $("englishReplayBtn") || $("englishCloseModal");
    else if (id === "mathCharModal" || id === "generalCharModal") el = overlayEl.querySelector(".popup-close") || null;
    else if (id === "kidRewardModal") {
      var lastKid = window.KidReward && window.KidReward.getLast ? window.KidReward.getLast() : null;
      el = (lastKid === "anan" ? $("kidRewardAnan") : $("kidRewardEnwei")) || overlayEl.querySelector(".kid-reward-btn");
    }
    else if (id === "gateRewardModal") el = $("gateRewardNow") || $("gateRewardSave");
    else if (id === "gateNoticeModal") el = $("gateNoticeOk");
    else if (id === "cardRewardModal") el = firstMatching(cands, ".crc-primary");
    else if (id === "cardAlbumModal") el = $("cardAlbumCloseBtn");
    else if (id === "pinModal") el = $("pinKey1") || overlayEl.querySelector(".pin-key");
    else if (id === "settingsModal") el = overlayEl.querySelector(".theme-btn") || overlayEl.querySelector("button, input");
    if (el && cands.indexOf(el) >= 0) return el;
    return cands[0] || null;
  }
  function pickInitialInScreen(screenEl, cands) {
    if (!screenEl) return cands[0] || null;
    var id = screenEl.id;
    var el = null;
    if (id === "home-screen") el = $("tvGoChinese") || $("startReadBtn");
    else if (id === "list-screen") el = firstMatching(cands, ".lesson-card") || $("termShang");
    else if (id === "reader-screen") el = firstMatching(cands, ".hz") || $("readBtn");
    else if (id === "quiz-screen") el = firstMatching(cands, ".opt-btn:not([disabled])") || $("quizSpeakBtn");
    else if (id === "summary-screen") el = $("summaryNextBtn");
    else if (id === "review-screen") el = firstMatching(cands, ".review-chip") || $("reviewStartBtn");
    else if (id === "wrongBook-screen") el = $("wrongBookMixedBtn") || firstMatching(cands, ".wr-del");
    else if (id === "mixed-screen") {
      if (visible($("mixedNextBtn"))) el = $("mixedNextBtn");
      else el = firstMatching(cands, ".math-opt:not(.disabled)") || $("mixedBack");
    }
    else if (id === "mixed-result-screen") el = $("mixedResultBack");
    else if (id === "math-screen") {
      var quiz = $("mathQuizScreen");
      if (quiz && !quiz.classList.contains("hidden")) {
        if (visible($("mathNextBtn"))) el = $("mathNextBtn");
        else el = firstMatching(cands, ".math-opt:not(.disabled)") || $("mathBackBtn");
      } else if (visible($("mathRoundResult"))) {
        if (visible($("mathRewardBtn"))) el = $("mathRewardBtn");
        else el = firstMatching(cands, ".math-round-result button") || $("mathRoundBack");
      } else if (visible($("mathChapterView"))) {
        el = $("mathChapterStart") || firstMatching(cands, ".math-card");
      } else {
        el = firstMatching(cands, ".topic-card") || $("mathRandomBtn");
      }
    }
    else if (id === "english-screen") {
      if (visible($("enQuizArea"))) {
        if (visible($("enQuizNextBtn"))) el = $("enQuizNextBtn");
        else el = firstMatching(cands, ".math-opt:not(.disabled)") || $("enQuizStartBtn");
      } else if (visible($("englishLetterView"))) el = firstMatching(cands, ".en-vocab-card") || firstMatching(cands, ".en-letter-card");
      else if (visible($("englishReaderView"))) el = firstMatching(cands, ".en-word") || $("englishReadAllBtn");
      else if (visible($("englishWordsPane"))) el = firstMatching(cands, ".en-letter-card");
      else if (visible($("englishQuizPane"))) el = $("enQuizStartBtn");
      else el = firstMatching(cands, ".en-lesson-card, .topic-card") || firstMatching(cands, "#englishLessonList button");
    }
    else if (id === "general-screen") {
      var gq = $("generalQuizScreen");
      if (gq && !gq.classList.contains("hidden")) {
        if (visible($("generalNextBtn"))) el = $("generalNextBtn");
        else el = firstMatching(cands, ".math-opt:not(.disabled)") || $("generalBackBtn");
      } else if (visible($("generalRoundResult"))) {
        if (visible($("generalRewardBtn"))) el = $("generalRewardBtn");
        else el = firstMatching(cands, ".math-round-result button") || $("generalRoundBack");
      } else if (visible($("generalChapterView"))) {
        el = $("generalChapterStart") || firstMatching(cands, ".gen-question-card, .math-card");
      } else {
        el = firstMatching(cands, ".topic-card") || $("generalRandomBtn");
      }
    }
    else if (id === "cet46-screen") {
      if (firstMatching(cands, ".cet-token")) el = firstMatching(cands, ".cet-token");
      else if (firstMatching(cands, ".cet-article-card")) el = firstMatching(cands, ".cet-article-card");
      else if (firstMatching(cands, ".cet-new-opt:not([disabled])")) el = firstMatching(cands, ".cet-new-opt:not([disabled])");
      else if (firstMatching(cands, ".cet-rate-btn")) el = firstMatching(cands, ".cet-rate-btn");
      else if (firstMatching(cands, ".cet-next-btn")) el = firstMatching(cands, ".cet-next-btn");
      else if (firstMatching(cands, '#cetBody [data-action="end-review"]')) el = firstMatching(cands, '#cetBody [data-action="end-review"]');
      else if (firstMatching(cands, '#cetBody [data-action="start-new"]:not([disabled])')) el = firstMatching(cands, '#cetBody [data-action="start-new"]:not([disabled])');
      else if (firstMatching(cands, '#cetBody [data-action="start-review"]:not([disabled])')) el = firstMatching(cands, '#cetBody [data-action="start-review"]:not([disabled])');
      else if (firstMatching(cands, '#cetBody [data-action="set-daily"]')) el = firstMatching(cands, '#cetBody [data-action="set-daily"]');
      else el = firstMatching(cands, "#cetBody button, #cetBody .cet-token, #cetBody [data-action]") || firstMatching(cands, "#cetLevel4") || cands[0];
    }
    else if (id === "adventure-screen") {
      if (window.AdventureApp && window.AdventureApp.isPlaying && window.AdventureApp.isPlaying()) {
        if (visible($("advNextBtn"))) el = $("advNextBtn");
        else el = firstMatching(cands, ".adv-opt:not([disabled])") || firstMatching(cands, "#advPrompt button");
      } else if (visible($("advNextLevelBtn"))) el = $("advNextLevelBtn");
      else if (visible($("advReplayBtn"))) el = $("advReplayBtn");
      else if (visible($("advContinueBtn"))) el = $("advContinueBtn");
      else el = firstMatching(cands, ".am-node:not(.is-locked)") || firstMatching(cands, ".am-cp") || firstMatching(cands, "#adventure-screen button");
    }
    else if (id === "math-adventure-screen") {
      if (window.MathAdventureApp && window.MathAdventureApp.isPlaying && window.MathAdventureApp.isPlaying()) {
        if (visible($("maNextBtn"))) el = $("maNextBtn");
        else el = firstMatching(cands, ".adv-opt:not([disabled])") || firstMatching(cands, "#maPrompt button");
      } else if (visible($("maNextLevelBtn"))) el = $("maNextLevelBtn");
      else if (visible($("maReplayBtn"))) el = $("maReplayBtn");
      else if (visible($("maContinueBtn"))) el = $("maContinueBtn");
      else el = firstMatching(cands, ".am-node:not(.is-locked)") || firstMatching(cands, ".am-cp") || firstMatching(cands, "#math-adventure-screen button");
    }
    else if (id === "reward-screen") {
      if (isGameActive()) return null;
      if (isVideoActive()) el = firstMatching(cands, "video[controls]") || $("rewardVideoBackBtn");
      else if (visible($("gameCenterWrap"))) el = firstMatching(cands, ".game-card") || $("gameCenterBackBtn");
      else if (visible($("rewardChoice"))) {
        el = ($("rewardVideoBtn") && !$("rewardVideoBtn").disabled) ? $("rewardVideoBtn") : ($("rewardGameBtn") && !$("rewardGameBtn").disabled ? $("rewardGameBtn") : $("rewardHomeBtn"));
      } else if (visible($("rewardFallback"))) el = $("rewardNextBtn") || $("rewardHomeBtn");
      else el = $("rewardHomeBtn");
    }
    if (el && cands.indexOf(el) >= 0 && !disabled(el)) return el;
    return firstMatching(cands, "button:not([disabled]), [role=button]") || cands[0] || null;
  }

  function isTopbarChrome(el) {
    return !!(el && el.matches && el.matches("#soundBtn, #settingsBtn, .bottom-nav .nav-btn, .cet-nav-btn, .theme-btn"));
  }

  function ensureFocus(force) {
    if (isGameActive()) return;
    var overlay = getActiveOverlay();
    var scope = overlay ? overlay.el : doc;
    var cands = collectCandidates(scope);
    if (!cands.length) return;
    var active = doc.activeElement;
    var activeValid = active && active !== doc.body && cands.indexOf(active) >= 0 && !disabled(active);
    // 刚刚确认了一个内容按钮，但异步渲染时焦点先落到了顶栏/底部导航：把焦点送回新内容
    if (!overlay && pendingContentUntil && Date.now() < pendingContentUntil && activeValid && isTopbarChrome(active)) {
      var prefMain = pickInitialInScreen(getActiveScreen(), cands);
      if (prefMain && prefMain !== active && !disabled(prefMain)) {
        pendingContentUntil = 0;
        focusEl(prefMain);
        return;
      }
    }
    if (overlay) {
      if (lastOverlayId !== overlay.key) {
        if (!lastOverlayId) {
          // 打开弹窗时焦点可能还在弹窗外的触发元素（如题干汉字/选项），也要记住它，关闭后原路返回
          overlayReturnFocus = (active && active !== doc.body && doc.contains(active)) ? active : null;
        }
        lastOverlayId = overlay.key;
        var first = pickInitialInModal(overlay.el, cands);
        if (first) focusEl(first);
        return;
      }
      if (!activeValid) {
        // 四六级小测答对后：优先聚焦“继续学习”；答错后聚焦下一个可选答案
        var pref = firstMatching(cands, "#cetQuizContinueBtn") ||
          (overlay.el.id === "cetQuizModal" ? firstMatching(cands, ".cet-qopt:not([disabled])") : null) ||
          pickInitialInModal(overlay.el, cands);
        if (pref) focusEl(pref);
      }
      return;
    }
    if (lastOverlayId) {
      lastOverlayId = "";
      if (overlayReturnFocus && visible(overlayReturnFocus) && !disabled(overlayReturnFocus)) {
        focusEl(overlayReturnFocus);
        return;
      }
      force = true;
    }
    var key = getScreenKey();
    if (currentScreenKey !== key || force) {
      var prevKey = currentScreenKey;
      currentScreenKey = key;
      // 只有焦点本来就在该屏幕内容内时，才记住为这个屏幕的返回焦点；不要把底部导航按钮记成新屏幕焦点
      if (activeValid && key && !force && active.closest && active.closest(".screen.active") && !isTopbarChrome(active)) {
        screenFocusMemory[key] = active;
      }
      var remembered = screenFocusMemory[key];
      var activeInsideScreen = activeValid && active.closest && active.closest(".screen.active") && active.closest(".screen.active").id === key;
      if (!force && remembered && cands.indexOf(remembered) >= 0 && !disabled(remembered)) {
        focusEl(remembered);
      } else if (!activeInsideScreen || force) {
        var start = pickInitialInScreen(getActiveScreen(), cands);
        if (start) focusEl(start);
      }
    } else if (!activeValid) {
      var start2 = pickInitialInScreen(getActiveScreen(), cands);
      if (start2) focusEl(start2);
    }
  }

  /* ---------- 设置弹窗遥控器专项导航：让家长控制步进按钮可达 ---------- */
  function firstStepBtn(boxId) {
    var box = $(boxId);
    if (!box) return null;
    var btns = box.querySelectorAll(".tv-step-btn");
    for (var i = 0; i < btns.length; i++) if (!btns[i].disabled) return btns[i];
    return null;
  }
  function lastStepBtn(boxId) {
    var box = $(boxId);
    if (!box) return null;
    var btns = box.querySelectorAll(".tv-step-btn");
    for (var i = btns.length - 1; i >= 0; i--) if (!btns[i].disabled) return btns[i];
    return null;
  }
  function siblingStepBtn(active, delta) {
    var box = active.parentNode;
    if (!box) return null;
    var btns = box.querySelectorAll(".tv-step-btn");
    var idx = Array.prototype.indexOf.call(btns, active);
    for (var i = idx + delta; i >= 0 && i < btns.length; i += delta) {
      if (!btns[i].disabled) return btns[i];
    }
    return null;
  }
  function tvSettingsNav(active, direction) {
    if (!active) return null;
    if (active.id === "settingsCancel" && direction === "right") return $("settingsSave");
    if (active.id === "settingsSave" && direction === "left") return $("settingsCancel");
    // 背景轻音乐（儿童轻音乐 / 成人爵士各 10 首）：分类按钮与 2 列曲目网格专用遥控导航
    if (active.id === "bgmEnabled") {
      if (direction === "up") return doc.querySelector(".theme-btn.sel") || doc.querySelector(".theme-btn");
      if (direction === "down" || direction === "right") return doc.querySelector(".bgm-cat-btn.sel") || doc.querySelector(".bgm-cat-btn");
      return active;
    }
    if (active.classList && active.classList.contains("bgm-cat-btn")) {
      var isJazz = active.getAttribute("data-bgm-cat") === "jazz";
      if (direction === "up") return $("bgmEnabled") || active;
      if (direction === "left") return isJazz ? doc.querySelector('.bgm-cat-btn[data-bgm-cat="child"]') : active;
      if (direction === "right") return isJazz ? active : doc.querySelector('.bgm-cat-btn[data-bgm-cat="jazz"]');
      if (direction === "down") return doc.querySelector(".bgm-track-btn.sel") || doc.querySelector(".bgm-track-btn") || active;
      return active;
    }
    if (active.classList && active.classList.contains("bgm-track-btn")) {
      var bgmIdx = parseInt(active.getAttribute("data-bgm-track"), 10);
      if (isNaN(bgmIdx) || bgmIdx < 0) bgmIdx = 0;
      var bgmCol = bgmIdx % 2;
      var bgmTotal = doc.querySelectorAll(".bgm-track-btn").length;
      var bgmTarget = active;
      if (direction === "left") {
        bgmTarget = bgmCol === 1 ? doc.querySelector('.bgm-track-btn[data-bgm-track="' + (bgmIdx - 1) + '"]') : active;
      } else if (direction === "right") {
        bgmTarget = bgmCol === 0 ? doc.querySelector('.bgm-track-btn[data-bgm-track="' + (bgmIdx + 1) + '"]') : active;
      } else if (direction === "up") {
        bgmTarget = bgmIdx >= 2
          ? doc.querySelector('.bgm-track-btn[data-bgm-track="' + (bgmIdx - 2) + '"]')
          : doc.querySelector('.bgm-cat-btn[data-bgm-cat="' + (bgmCol === 0 ? "child" : "jazz") + '"]');
      } else if (direction === "down") {
        bgmTarget = (bgmIdx + 2 < bgmTotal)
          ? doc.querySelector('.bgm-track-btn[data-bgm-track="' + (bgmIdx + 2) + '"]')
          : ($("parentLimitEnabled") || active);
      }
      return bgmTarget || active;
    }
    if (active.id === "parentLimitEnabled") {
      if (direction === "down" || direction === "right") return firstStepBtn("parentVideoMinStepper");
      if (direction === "up") return doc.querySelector(".theme-btn.sel") || doc.querySelector(".theme-btn");
      return null;
    }
    if (active.id === "parentResetUsageBtn") {
      if (direction === "up") return lastStepBtn("parentGameMinStepper") || firstStepBtn("parentVideoMinStepper") || $("parentLimitEnabled");
      return null;
    }
    if (active.classList && active.classList.contains("tv-step-btn")) {
      var box = active.parentNode;
      if (!box) return null;
      if (direction === "left") return siblingStepBtn(active, -1) || $("parentLimitEnabled");
      if (direction === "right") return siblingStepBtn(active, 1);
      if (box.id === "parentVideoMinStepper") {
        if (direction === "up") return $("parentLimitEnabled");
        if (direction === "down") return firstStepBtn("parentGameMinStepper") || $("parentResetUsageBtn");
      } else if (box.id === "parentGameMinStepper") {
        if (direction === "up") return lastStepBtn("parentVideoMinStepper") || $("parentLimitEnabled");
        if (direction === "down") return $("parentResetUsageBtn");
      }
    }
    return null;
  }

  /* ---------- 语文/数学冒险岛：遥控器进入题面点读 ---------- */
  function adventurePromptEl() {
    var scr = getActiveScreen();
    if (!scr) return null;
    if (scr.id === "adventure-screen") return $("advPrompt");
    if (scr.id === "math-adventure-screen") return $("maPrompt");
    return null;
  }
  function adventureTapTokens(prompt) {
    if (!prompt) return [];
    var list = prompt.querySelectorAll(".adv-tap-char");
    var out = [];
    for (var i = 0; i < list.length; i++) if (visible(list[i])) out.push(list[i]);
    return out;
  }
  function adventureTapTier(el) {
    if (el.closest && (el.closest(".madv-stem, .adv-word-blank, .adv-char-big"))) return 2;
    if (el.closest && el.closest(".adv-prompt-main")) return 1;
    return 0;
  }
  // 题面文字上下移动：先在题面文字与题目自带的朗读按钮之间移动，避免直接跳到返回按钮或顶部工具
  function moveAdventurePromptToken(active, direction) {
    if (!active || !active.classList || !active.classList.contains("adv-tap-char")) return false;
    if (direction !== "up" && direction !== "down") return false;
    var prompt = adventurePromptEl();
    if (!prompt) return false;
    var all = prompt.querySelectorAll(".adv-tap-char, button");
    var cur = rectOf(active);
    var curW = Math.max(1, cur.right - cur.left), curH = Math.max(1, cur.bottom - cur.top);
    var best = null, bestScore = Infinity;
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el === active || !visible(el)) continue;
      if (el.tagName === "BUTTON" && disabled(el)) continue;
      var r = rectOf(el);
      var dx = r.cx - cur.cx, dy = r.cy - cur.cy;
      if (direction === "up" && dy > -6) continue;
      if (direction === "down" && dy < 6) continue;
      var primary = direction === "up" ? -dy : dy;
      var secondary = Math.abs(dx);
      var overlap = Math.min(cur.right, r.right) - Math.max(cur.left, r.left);
      var rW = Math.max(1, r.right - r.left), rH = Math.max(1, r.bottom - r.top);
      var sameBand = (overlap >= Math.min(curW, rW) * 0.45) || Math.abs(dx) <= 22;
      var score;
      if (sameBand) score = primary + secondary * 0.08 - 100000;
      else {
        score = primary + secondary * (overlap > 0 ? 0.85 : 2.3);
        if (overlap > 0) score -= Math.min(overlap, 80) * 0.35;
      }
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) { focusEl(best); return true; }
    return false;
  }

  // 从选项按「上」优先进入核心题干（数学题干 / 词语 / 大汉字 / 主问题），再左右逐字移动
  function enterAdventureTextFromOption(active) {
    if (!active || !active.closest || !active.closest(".adv-opt")) return false;
    var prompt = adventurePromptEl();
    var tokens = adventureTapTokens(prompt);
    if (!tokens.length) return false;
    var cur = rectOf(active), best = null, bestScore = Infinity;
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i], r = rectOf(t);
      var dy = cur.top - r.bottom;
      if (dy < -14) continue;
      var dx = Math.abs((r.left + r.right) / 2 - (cur.left + cur.right) / 2);
      var tier = adventureTapTier(t);
      var score = dy + dx * 0.3 - tier * 100000;
      if (score < bestScore) { bestScore = score; best = t; }
    }
    if (best) { focusEl(best); return true; }
    return false;
  }

  /* ---------- 方向键空间导航 ---------- */
  var TOKEN_SELECTOR = ".en-word, .cet-token, .hz, .m-hz, .mw-char, .adv-tap-char";
  function isReadingToken(el) {
    return !!(el && el.matches && el.matches(TOKEN_SELECTOR));
  }

  // 阅读类文字（英语单词、四六级文章词、语文汉字、数学题干汉字）：左右键严格按行文顺序移动
  function moveReadingToken(active, direction, scope) {
    if (!isReadingToken(active)) return false;
    var cetSent = active.closest ? active.closest(".cet-sentence") : null;
    if (cetSent) {
      // 四六级文章：左右键只在本句的单词间移动；到本句最后一个词再按→，把焦点交给同句「读整句」按钮，
      // 这样电视遥控器可以直接从点词读到整句朗读，不会一下跳到下一句开头。
      var sentTokens = Array.prototype.slice.call(cetSent.querySelectorAll(".cet-token")).filter(function (t) {
        return t === active || (t.offsetWidth > 0 && t.offsetHeight > 0 && getComputedStyle(t).visibility !== "hidden");
      });
      var sIdx = sentTokens.indexOf(active);
      if (direction === "right") {
        if (sIdx >= 0 && sIdx < sentTokens.length - 1) { focusEl(sentTokens[sIdx + 1]); return true; }
        var row = active.closest(".cet-sentence-row");
        var speakBtn = row ? row.querySelector(".cet-sent-speak") : null;
        if (speakBtn && visible(speakBtn) && !disabled(speakBtn)) focusEl(speakBtn);
        return true;
      }
      if (sIdx > 0) { focusEl(sentTokens[sIdx - 1]); return true; }
      return true;
    }
    // 数学/常识/综合题干和解析各自成组，左右移动到本段末尾就停住，不会串到另一段
    var group = null;
    if (active.closest) {
      group = active.closest("#mathStem, #generalStem, #mixedStem, #mathExplainText, #generalExplainText, #mixedExplainText, #advPrompt, #maPrompt");
    }
    var root = group || scope;
    var tokens = Array.prototype.slice.call(root.querySelectorAll(TOKEN_SELECTOR)).filter(function (t) {
      return t === active || (t.offsetWidth > 0 && t.offsetHeight > 0 && getComputedStyle(t).visibility !== "hidden");
    });
    var idx = tokens.indexOf(active);
    if (idx < 0) return false;
    var next = tokens[idx + (direction === "right" ? 1 : -1)];
    if (next) focusEl(next);
    return true; // 到头后停住，不跳到顶部按钮
  }

  // 数学/常识/综合测验：从选项按「上」进入题干点字；按「下」可从选项底行进入解析点字
  function nearestCharIn(container, active, wantAbove) {
    if (!container || !visible(container)) return null;
    var chars = container.querySelectorAll(".m-hz");
    var cur = rectOf(active);
    var best = null, bestScore = Infinity;
    for (var i = 0; i < chars.length; i++) {
      var ch = chars[i];
      if (!visible(ch)) continue;
      var r = rectOf(ch);
      var dy = wantAbove ? (cur.top - r.bottom) : (r.top - cur.bottom);
      if (dy < -10) continue; // 方向不对
      var score = Math.max(0, dy) + Math.abs(r.cx - cur.cx) * 0.85;
      if (score < bestScore) { bestScore = score; best = ch; }
    }
    return best;
  }
  function focusStemCharFromOption(active, direction, cands) {
    var scr = getActiveScreen();
    if (!scr) return false;
    var isOpt = active.classList && active.classList.contains("math-opt");
    if (!isOpt) return false;
    if (direction === "up") {
      var stemIds = ["mathStem", "generalStem", "mixedStem"];
      var best = null, bestScore = Infinity;
      for (var i = 0; i < stemIds.length; i++) {
        var stem = $(stemIds[i]);
        if (!stem || !visible(stem)) continue;
        var ch = nearestCharIn(stem, active, true);
        if (!ch) continue;
        var r = rectOf(ch), cur = rectOf(active);
        var score = Math.max(0, cur.top - r.bottom) + Math.abs(r.cx - cur.cx) * 0.85;
        if (score < bestScore) { bestScore = score; best = ch; }
      }
      if (best) { focusEl(best); return true; }
    }
    if (direction === "down") {
      // 如果下面一行还有选项，先正常在选项之间移动
      var cur0 = rectOf(active), hasOptBelow = false;
      for (var k = 0; k < cands.length; k++) {
        var el = cands[k];
        if (el === active || !el.classList || !el.classList.contains("math-opt")) continue;
        if (rectOf(el).top > cur0.bottom - 6) { hasOptBelow = true; break; }
      }
      if (hasOptBelow) return false;
      var expIds = ["mathExplain", "generalExplain", "mixedExplain"];
      var bestExp = null, bestExpScore = Infinity;
      for (var j = 0; j < expIds.length; j++) {
        var exp = $(expIds[j]);
        if (!exp || !visible(exp)) continue;
        var ech = nearestCharIn(exp, active, false);
        if (!ech) continue;
        var er = rectOf(ech);
        var escore = Math.max(0, er.top - cur0.bottom) + Math.abs(er.cx - cur0.cx) * 0.85;
        if (escore < bestExpScore) { bestExpScore = escore; bestExp = ech; }
      }
      if (bestExp) { focusEl(bestExp); return true; }
    }
    return false;
  }

  // ---------- 作答页方向键边界切题（仿手机上下滑动切题） ----------
  // 焦点已经在当前题选项/题干的最下面再按 ↓ → 下一题；在最上面再按 ↑ → 上一题。
  function getQuizBoundaryContext(active) {
    if (!active || !active.matches) return null;
    var screen = getActiveScreen();
    if (!screen) return null;
    var scope = null, selector = "", api = null;
    if (screen.id === "quiz-screen") {
      scope = $("quizSlideInner");
      if (!scope || !visible(scope) || !scope.contains(active) || !active.matches(".opt-btn")) return null;
      selector = ".opt-btn"; api = window.ChineseQuiz;
    } else if (screen.id === "math-screen") {
      scope = $("mathSlideInner");
      if (!scope || !visible(scope) || !scope.contains(active) || !visible($("mathQuizScreen"))) return null;
      if (!active.matches(".math-opt, #mathNextBtn, .m-hz")) return null;
      selector = ".math-opt, #mathNextBtn, .m-hz"; api = window.MathApp;
    } else if (screen.id === "general-screen") {
      scope = $("generalSlideInner");
      if (!scope || !visible(scope) || !scope.contains(active) || !visible($("generalQuizScreen"))) return null;
      if (!active.matches(".math-opt, #generalNextBtn, .m-hz")) return null;
      selector = ".math-opt, #generalNextBtn, .m-hz"; api = window.GeneralApp;
    } else if (screen.id === "english-screen") {
      scope = $("enQuizArea");
      if (!scope || !visible(scope) || !scope.contains(active)) return null;
      if (!active.matches(".math-opt, #enQuizNextBtn")) return null;
      selector = ".math-opt, #enQuizNextBtn"; api = window.EnglishQuiz;
    } else if (screen.id === "mixed-screen") {
      scope = $("mixed-screen");
      if (!scope || !visible(scope) || !scope.contains(active)) return null;
      if (!active.matches(".math-opt, #mixedNextBtn, #mixedStem .m-hz, #mixedExplainText .m-hz")) return null;
      selector = ".math-opt, #mixedNextBtn, #mixedStem .m-hz, #mixedExplainText .m-hz"; api = window.MixedApp;
    } else return null;
    if (!api) return null;
    return { scope: scope, selector: selector, api: api };
  }
  function maybeSwitchQuizByBoundary(active, direction) {
    if (direction !== "up" && direction !== "down") return false;
    var info = getQuizBoundaryContext(active);
    if (!info) return false;
    var fn = direction === "down" ? info.api.next : info.api.prev;
    if (typeof fn !== "function") return false;
    var all = collectCandidates(info.scope);
    var cur = rectOf(active);
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el === active) continue;
      if (!el.matches || !el.matches(info.selector)) continue;
      var r = rectOf(el);
      // 当前方向还有可聚焦的选项/题干字 → 先正常移动；没有到边界才切题
      if (direction === "down" && r.cy > cur.cy + 8) return false;
      if (direction === "up" && r.cy < cur.cy - 8) return false;
    }
    try { if (window.stopSpeaking) window.stopSpeaking(); } catch (e) {}
    fn();
    return true;
  }

  function tvPinNav(active, direction) {
    if (!active) return null;
    var key = active.getAttribute && active.getAttribute("data-key");
    var keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "del"];
    var idx = key ? keys.indexOf(key) : -1;
    if (idx >= 0) {
      var r = Math.floor(idx / 3), c = idx % 3;
      if (direction === "left" && c > 0) return doc.querySelector('.pin-key[data-key="' + keys[idx - 1] + '"]');
      if (direction === "right" && c < 2) return doc.querySelector('.pin-key[data-key="' + keys[idx + 1] + '"]');
      if (direction === "up" && r > 0) return doc.querySelector('.pin-key[data-key="' + keys[idx - 3] + '"]');
      if (direction === "down" && r < 3) return doc.querySelector('.pin-key[data-key="' + keys[idx + 3] + '"]');
      if (direction === "down" && r === 3) return c === 2 ? $("pinOk") : $("pinCancel");
      return null;
    }
    if (active.id === "pinCancel") {
      if (direction === "right") return $("pinOk");
      if (direction === "up") return doc.querySelector('.pin-key[data-key="clear"]');
    }
    if (active.id === "pinOk") {
      if (direction === "left") return $("pinCancel");
      if (direction === "up") return doc.querySelector('.pin-key[data-key="del"]');
    }
    return null;
  }
  /* ---------- v2.46.0 冒险地图遥控器导航：沿蜿蜒小路走，章节胶囊可跳转 ---------- */
  function tvAdventureMapNav(active, direction) {
    if (!active) return false;
    var screen = getActiveScreen();
    if (!screen) return false;
    if (screen.id !== "adventure-screen" && screen.id !== "math-adventure-screen") return false;
    if (screen.id === "adventure-screen" && window.AdventureApp && window.AdventureApp.isPlaying && window.AdventureApp.isPlaying()) return false;
    if (screen.id === "math-adventure-screen" && window.MathAdventureApp && window.MathAdventureApp.isPlaying && window.MathAdventureApp.isPlaying()) return false;
    var map = screen.querySelector(".am-root");
    if (!map) return false;
    var cont = map.querySelector(".am-cta");
    var back = map.querySelector(".am-back");
    var pills = Array.prototype.slice.call(map.querySelectorAll(".am-cp"));
    var unlocked = Array.prototype.slice.call(map.querySelectorAll(".am-node:not(.is-locked)"));
    var allNodes = Array.prototype.slice.call(map.querySelectorAll(".am-node"));
    var node = active.closest ? active.closest(".am-node") : null;
    if (node) {
      var world = node.closest ? node.closest(".am-world") : null;
      var wi = world ? parseInt(world.getAttribute("data-world-index"), 10) || 0 : 0;
      var isLockedNode = node.classList && node.classList.contains("is-locked");
      if (isLockedNode) {
        // 锁定章节：向下/右再次提示；向上/左回到章节胶囊或继续按钮
        if (direction === "down" || direction === "right") {
          if (window.AdventureMap && window.AdventureMap.pulseLocked) window.AdventureMap.pulseLocked(map, node);
          return true;
        }
        if (pills[wi]) { focusEl(pills[wi]); return true; }
        if (cont) { focusEl(cont); return true; }
        return true;
      }
      var uIdx = unlocked.indexOf(node);
      var allIdx = allNodes.indexOf(node);
      if (direction === "down" || direction === "right") {
        if (uIdx >= 0 && uIdx < unlocked.length - 1) { focusEl(unlocked[uIdx + 1]); return true; }
        // 已到当前可走的最远关卡：下一关还锁着，给一个友好提示
        for (var ni = allIdx + 1; ni < allNodes.length; ni++) {
          if (allNodes[ni].classList && allNodes[ni].classList.contains("is-locked")) {
            if (window.AdventureMap && window.AdventureMap.pulseLocked) window.AdventureMap.pulseLocked(map, allNodes[ni]);
            break;
          }
        }
        return true;
      }
      if (direction === "up" || direction === "left") {
        if (uIdx > 0) { focusEl(unlocked[uIdx - 1]); return true; }
        if (pills[wi]) { focusEl(pills[wi]); return true; }
        if (cont) { focusEl(cont); return true; }
        return true;
      }
      return true;
    }
    var pi = pills.indexOf(active);
    if (pi >= 0) {
      if (direction === "left") { if (pi > 0) focusEl(pills[pi - 1]); return true; }
      if (direction === "right") { if (pi < pills.length - 1) focusEl(pills[pi + 1]); return true; }
      if (direction === "up") { if (cont) focusEl(cont); return true; }
      if (direction === "down") {
        var worlds = map.querySelectorAll(".am-world");
        var targetWorld = worlds[pi];
        if (!targetWorld) return true;
        var targetNode = targetWorld.querySelector(".am-node.is-current") || targetWorld.querySelector(".am-node:not(.is-locked)");
        if (targetNode) { focusEl(targetNode); return true; }
        if (window.AdventureMap) {
          if (window.AdventureMap.jumpToChapter) window.AdventureMap.jumpToChapter(map, pi, { focusOnTv: true });
          else {
            var firstLocked = targetWorld.querySelector(".am-node.is-locked");
            if (firstLocked && window.AdventureMap.pulseLocked) window.AdventureMap.pulseLocked(map, firstLocked);
          }
        }
        return true;
      }
      return true;
    }
    if (active === cont) {
      if (direction === "down") {
        // 先落到当前章节胶囊（不跳过章节快捷跳转），再按一次下进入当前关卡
        var activePill = map.querySelector(".am-cp.is-current") || pills[0];
        if (activePill) { focusEl(activePill); return true; }
        return true;
      }
      if (direction === "up" && back) { focusEl(back); return true; }
      return false;
    }
    if (active === back) {
      if (direction === "down") {
        if (cont && visible(cont)) { focusEl(cont); return true; }
        if (pills[0]) { focusEl(pills[0]); return true; }
      }
      return false;
    }
    return false;
  }

  function moveFocus(direction) {
    var overlay = getActiveOverlay();
    var scope = overlay ? overlay.el : doc;
    var cands = collectCandidates(scope);
    if (!cands.length) return;
    var active = doc.activeElement;
    if (!active || active === doc.body || cands.indexOf(active) < 0) {
      ensureFocus(true);
      active = doc.activeElement;
      if (!active || cands.indexOf(active) < 0) return;
    }
    if (overlay && overlay.el.id === "settingsModal") {
      var st = tvSettingsNav(active, direction);
      if (st && cands.indexOf(st) >= 0 && visible(st) && !disabled(st)) { focusEl(st); return; }
    }
    if (overlay && overlay.el.id === "kidRewardModal") {
      var eW = $("kidRewardEnwei"), aN = $("kidRewardAnan");
      var kTarget = null;
      if (active === eW && (direction === "right" || direction === "down")) kTarget = aN;
      else if (active === aN && (direction === "left" || direction === "up")) kTarget = eW;
      if (kTarget && visible(kTarget) && !disabled(kTarget)) { focusEl(kTarget); return; }
      return; // 方向键不离开弹窗，必须先选一位小朋友
    }
    if (overlay && overlay.el.id === "cardRewardModal") {
      return; // 卡片奖励弹窗焦点锁定在当前阶段的主按钮（阶段一收卡 / 阶段二继续加油）
    }
    if (overlay && overlay.el.id === "cardAlbumModal") {
      return; // 卡片图鉴仅关闭按钮可操作，焦点不离开图鉴
    }
    if (overlay && overlay.el.id === "gateRewardModal") {
      var nowBtn = $("gateRewardNow"), saveBtn = $("gateRewardSave");
      var sVisible = saveBtn && visible(saveBtn);
      var gTarget = null;
      if (active === nowBtn && (direction === "right" || direction === "down") && sVisible) gTarget = saveBtn;
      else if (active === saveBtn && (direction === "left" || direction === "up")) gTarget = nowBtn;
      if (gTarget && visible(gTarget) && !disabled(gTarget)) focusEl(gTarget);
      return; // 必须先选择“立即使用”或“存起来”
    }
    if (overlay && overlay.el.id === "pinModal") {
      var pTarget = tvPinNav(active, direction);
      if (pTarget && visible(pTarget) && !disabled(pTarget)) focusEl(pTarget);
      return; // 焦点留在 PIN 数字键盘和操作按钮内
    }
    if (!overlay && getScreenKey() === "reward-screen" && visible($("rewardChoice"))) {
      var rHome = $("rewardHomeBtn"), rVideo = $("rewardVideoBtn"), rGame = $("rewardGameBtn"), rSave = $("rewardSaveQuotaBtn");
      var saveVis = !!(rSave && visible(rSave) && !disabled(rSave));
      var rTarget = null;
      if (direction === "down") {
        if (active === rHome) rTarget = rVideo;
        else if (active === rVideo) rTarget = rGame;
        else if (active === rGame) rTarget = saveVis ? rSave : null;
      } else if (direction === "up") {
        if (active === rSave) rTarget = rGame;
        else if (active === rGame) rTarget = rVideo;
        else if (active === rVideo) rTarget = rHome;
      } else if (direction === "right") {
        if (active === rHome) rTarget = rVideo;
      } else if (direction === "left") {
        if (active === rVideo) rTarget = rHome;
      }
      if (rTarget && visible(rTarget) && !disabled(rTarget)) { focusEl(rTarget); return; }
      if ((direction === "down" || direction === "up") && (active === rVideo || active === rGame || active === rSave) && !rTarget) return; // 已在卡片顶部/底部，不跳到底部导航
    }
    if (!overlay && getScreenKey() === "home-screen" && active.id && (TV_HOME_NAV[active.id] || HOME_NAV[active.id])) {
      var homeMap = TV_HOME_NAV[active.id] || HOME_NAV[active.id];
      if (Object.prototype.hasOwnProperty.call(homeMap, direction)) {
        var targetId = homeMap[direction];
        if (!targetId) return;
        var targetEl = $(targetId);
        if (targetEl && cands.indexOf(targetEl) >= 0 && visible(targetEl) && !disabled(targetEl)) { focusEl(targetEl); return; }
      }
    }
    // v2.46.0 冒险地图：方向键沿蜿蜒小路逐关移动；章节胶囊左右切换、OK 跳转
    if (!overlay) {
      try { if (tvAdventureMapNav(active, direction)) return; } catch (eMapNav) {}
    }
    // 语文 / 数学冒险岛：选项按「上」进入题面点读文字（再左右逐字移动，OK 发音）
    if (!overlay && (getScreenKey() === "adventure-screen" || getScreenKey() === "math-adventure-screen") && direction === "up") {
      try { if (enterAdventureTextFromOption(active)) return; } catch (e) {}
    }
    // 数学森林答题页：让遥控器稳定够到「读题目」按钮，不被顶部工具按钮抢走焦点
    if (!overlay && getScreenKey() === "math-adventure-screen" && active) {
      var maSpeak = firstMatching(cands, "#maPrompt .madv-speak");
      var maBackMap = firstMatching(cands, '#maPlayView [data-ma-action="back-map"]');
      var maFirstOpt = firstMatching(cands, "#maOptions .adv-opt:not([disabled])");
      var maNavTarget = null;
      var inMaOptions = !!(active.closest && active.closest("#maOptions"));
      var isMaSpeak = !!(active.classList && active.classList.contains("madv-speak"));
      if (direction === "up" && inMaOptions && maSpeak) maNavTarget = maSpeak;
      else if (direction === "up" && isMaSpeak && maBackMap) maNavTarget = maBackMap;
      else if (direction === "down" && isMaSpeak && maFirstOpt) maNavTarget = maFirstOpt;
      else if (direction === "down" && active === maBackMap && maSpeak) maNavTarget = maSpeak;
      if (maNavTarget && cands.indexOf(maNavTarget) >= 0 && visible(maNavTarget) && !disabled(maNavTarget)) {
        focusEl(maNavTarget);
        return;
      }
    }
    if (!overlay && (direction === "up" || direction === "down")) {
      try { if (moveAdventurePromptToken(active, direction)) return; } catch (e) {}
      try {
        if (maybeSwitchQuizByBoundary(active, direction)) {
          scheduleRefresh(40);
          setTimeout(function () { scheduleRefresh(40); }, 190);
          return;
        }
      } catch (e) {}
      try {
        if (focusStemCharFromOption(active, direction, cands)) return;
      } catch (e) {}
    }
    if (direction === "left" || direction === "right") {
      var tokenScope = overlay ? overlay.el : (getActiveScreen() || doc);
      if (moveReadingToken(active, direction, tokenScope)) return;
    }
    var cur = rectOf(active);
    var curW = Math.max(1, cur.right - cur.left), curH = Math.max(1, cur.bottom - cur.top);
    var best = null, bestScore = Infinity;
    var activeIsToken = isReadingToken(active);
    for (var i = 0; i < cands.length; i++) {
      var el = cands[i];
      if (el === active) continue;
      var r = rectOf(el);
      var dx = r.cx - cur.cx, dy = r.cy - cur.cy;
      var primary = 0, secondary = 0, overlap = 0, sameBand = false;
      var rW = Math.max(1, r.right - r.left), rH = Math.max(1, r.bottom - r.top);
      if (direction === "left") {
        if (dx > -6) continue;
        primary = -dx; secondary = Math.abs(dy);
        overlap = Math.min(cur.bottom, r.bottom) - Math.max(cur.top, r.top);
        sameBand = (overlap >= Math.min(curH, rH) * 0.45) || Math.abs(dy) <= 22;
      } else if (direction === "right") {
        if (dx < 6) continue;
        primary = dx; secondary = Math.abs(dy);
        overlap = Math.min(cur.bottom, r.bottom) - Math.max(cur.top, r.top);
        sameBand = (overlap >= Math.min(curH, rH) * 0.45) || Math.abs(dy) <= 22;
      } else if (direction === "up") {
        if (dy > -6) continue;
        primary = -dy; secondary = Math.abs(dx);
        overlap = Math.min(cur.right, r.right) - Math.max(cur.left, r.left);
        sameBand = (overlap >= Math.min(curW, rW) * 0.45) || Math.abs(dx) <= 22;
      } else {
        if (dy < 6) continue;
        primary = dy; secondary = Math.abs(dx);
        overlap = Math.min(cur.right, r.right) - Math.max(cur.left, r.left);
        sameBand = (overlap >= Math.min(curW, rW) * 0.45) || Math.abs(dx) <= 22;
      }
      // 优先同一行/同一列：先按主方向距离排序，避免斜上方的小字抢走方向键
      var score;
      if (sameBand) {
        score = primary + secondary * 0.08 - 100000;
      } else {
        score = primary + secondary * (overlap > 0 ? 0.85 : 2.3);
        if (overlap > 0) score -= Math.min(overlap, 80) * 0.35;
      }
      // 普通按钮/选项移动时，不让题干中的可点小字抢焦点
      if (!activeIsToken && isReadingToken(el)) score += 160;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) focusEl(best);
  }

  function activate(el) {
    if (!el) return;
    if (el.classList && el.classList.contains("am-node") && el.classList.contains("is-locked")) {
      var lockedMap = el.closest ? el.closest(".am-root") : null;
      if (window.AdventureMap && window.AdventureMap.pulseLocked) window.AdventureMap.pulseLocked(lockedMap, el);
      return;
    }
    if (disabled(el)) return;
    var chrome = isTopbarChrome(el) || (el.closest && (el.closest(".topbar") || el.closest(".bottom-nav") || el.closest(".cet46-nav"))) ||
      (el.matches && el.matches(".term-btn, .theme-btn, .cet-level-btn, #settingsCancel, #settingsSave"));
    pendingContentUntil = chrome ? 0 : Date.now() + 1100;
    var tag = el.tagName;
    var type = (el.getAttribute("type") || "").toLowerCase();
    if (tag === "INPUT") {
      if (type === "checkbox" || type === "radio") { el.click(); return; }
      if (type === "number") {
        el.focus();
        return;
      }
      el.focus();
      return;
    }
    if (tag === "TEXTAREA" || tag === "SELECT") { el.focus(); return; }
    try { el.click(); } catch (e) {}
  }

  /* ---------- 视频增强：模糊背景 + 两侧标题 / 提示 ---------- */
  function ensureVideoEnhance() {
    if (!isVideoActive()) return;
    var video = $("rewardVideo");
    if (!video) return;
    var stage = video.parentElement;
    if (!stage) return;
    if (!$("tvVideoBg")) {
      var bg = doc.createElement("video");
      bg.id = "tvVideoBg";
      bg.className = "tv-video-bg";
      bg.muted = true;
      bg.playsInline = true;
      bg.setAttribute("muted", "");
      bg.setAttribute("playsinline", "");
      bg.setAttribute("aria-hidden", "true");
      stage.insertBefore(bg, stage.firstChild);
    }
    if (!$("tvVideoSideLeft")) {
      var left = doc.createElement("div");
      left.id = "tvVideoSideLeft";
      left.className = "tv-video-side left";
      left.innerHTML = '<div class="tv-video-badge">🎬 奖励时间</div><h2 id="tvVideoTitle">奖励小视频</h2><p id="tvVideoReason">你真棒！</p>';
      stage.appendChild(left);
      var right = doc.createElement("div");
      right.id = "tvVideoSideRight";
      right.className = "tv-video-side right";
      right.innerHTML = '<div class="tv-video-tip-title">遥控器操作</div><p>← / → 快退 / 快进 10 秒</p><p>OK 键 播放 / 暂停</p><p>↑ 返回按钮 · 返回键退出</p><p class="tv-video-note">联网儿歌动画优先 · 断网自动切离线备用</p>';
      stage.appendChild(right);
    }
    var reason = $("rewardReason") ? $("rewardReason").textContent : "";
    if ($("tvVideoReason")) $("tvVideoReason").textContent = reason || "你真棒！";
    if ($("tvVideoTitle")) $("tvVideoTitle").textContent = "奖励小视频";
    if (!$("rewardVideoBackBtn").classList.contains("tv-ready-btn")) {
      // 视觉上留在左上角，仍可聚焦
      $("rewardVideoBackBtn").classList.add("tv-ready-btn");
    }
  }
  function syncVideoBackground() {
    if (!isVideoActive()) return;
    var now = Date.now();
    if (now - lastVideoSyncAt < 180) return;
    lastVideoSyncAt = now;
    ensureVideoEnhance();
    var video = $("rewardVideo"), bg = $("tvVideoBg");
    if (!video || !bg) return;
    // 老电视只有一颗低性能硬解：主视频已足够，不再同时解码模糊背景视频，避免首个视频起播失败
    if (window.ShiziMedia) {
      try {
        if (bg.getAttribute("data-legacy-off") !== "1") {
          bg.setAttribute("data-legacy-off", "1");
          bg.pause();
          bg.removeAttribute("src");
          bg.load();
          bg.style.display = "none";
        }
      } catch (e) {}
      return;
    }
    try {
      var src = video.currentSrc || video.src || "";
      if (src && bg.getAttribute("data-src") !== src) {
        bg.setAttribute("data-src", src);
        bg.src = src;
        bg.load();
        if (!video.paused) { var p = bg.play(); if (p && p.catch) p.catch(function () {}); }
      }
      if (video.readyState >= 1 && bg.readyState >= 1) {
        if (Math.abs((bg.currentTime || 0) - (video.currentTime || 0)) > 0.75) {
          try { bg.currentTime = video.currentTime; } catch (e) {}
        }
      }
      if (video.paused && !bg.paused) bg.pause();
      if (!video.paused && bg.paused) { var p2 = bg.play(); if (p2 && p2.catch) p2.catch(function () {}); }
    } catch (e) {}
  }

  /* ---------- iframe 游戏遥控适配 ---------- */
  function normalizeKey(e) {
    var k = e.key || "";
    if (k && k !== "Unidentified" && k !== "Unidentified") return k;
    var kc = e.keyCode || e.which || 0;
    if (kc === 19) return "ArrowUp";
    if (kc === 20) return "ArrowDown";
    if (kc === 21) return "ArrowLeft";
    if (kc === 22) return "ArrowRight";
    if (kc === 23 || kc === 66 || kc === 160) return "Enter";
    if (kc === 4 || kc === 27) return "Escape";
    if (kc === 85) return "MediaPlayPause";
    if (kc === 37) return "ArrowLeft";
    if (kc === 38) return "ArrowUp";
    if (kc === 39) return "ArrowRight";
    if (kc === 40) return "ArrowDown";
    if (kc === 13) return "Enter";
    return k;
  }
  function isBackKey(k) {
    return k === "Escape" || k === "BrowserBack" || k === "GoBack" || k === "XF86Back";
  }
  function forwardKeyToGame(e, type) {
    var frame = getGameFrame();
    if (!frame) return false;
    try {
      var win = frame.contentWindow, cdoc = frame.contentDocument;
      if (!win || !cdoc) return false;
      var key = normalizeKey(e);
      var code = e.code || key;
      var kc = e.keyCode || e.which || 0;
      var ev;
      try {
        ev = new win.KeyboardEvent(type, { key: key, code: code, bubbles: true, cancelable: true, repeat: !!e.repeat });
      } catch (err) {
        ev = cdoc.createEvent("Event");
        ev.initEvent(type, true, true);
        ev.key = key;
      }
      try { Object.defineProperty(ev, "keyCode", { get: function () { return kc; } }); } catch (e1) {}
      try { Object.defineProperty(ev, "which", { get: function () { return kc; } }); } catch (e2) {}
      var target = cdoc.activeElement || cdoc.body || cdoc;
      target.dispatchEvent(ev);
      return true;
    } catch (err2) { return false; }
  }

  function injectIframeStyle(cdoc) {
    if (cdoc.getElementById("tvGameStyle")) return;
    var st = cdoc.createElement("style");
    st.id = "tvGameStyle";
    // 电视大屏缩放：全部使用 vh / vw，不依赖 clamp() / min() / aspect-ratio（Android 6 老电视 WebView 不支持）。
    // 游戏原本是手机竖屏布局，字号 11~19px、按钮 38~42px，在 1080p 电视上几乎看不清、遥控器也点不准。
    st.textContent = [
      "html.tv-game, html.tv-game body { cursor: default; }",
      ".tv-game [data-tv-focus], .tv-game .tv-focus, .tv-game :focus { outline: none !important; }",
      ".tv-game .tv-focus, .tv-game [data-tv-focus='1'], .tv-game button:focus, .tv-game .card:focus, .tv-game .gbtn:focus, .tv-game .opt:focus, .tv-game .hanzi-item:focus, .tv-game .btn:focus, .tv-game select:focus, .tv-game input:focus {",
      "  box-shadow: 0 0 0 6px #fff, 0 0 0 12px #ff9d2e, 0 0 32px rgba(255,157,46,.7) !important;",
      "  border-radius: 2vh !important; position: relative; z-index: 5;",
      "}",
      ".tv-game .hole.tv-cursor { box-shadow: inset 0 0 0 6px #fff, inset 0 0 0 12px #ff9d2e !important; }",
      ".tv-game .tv-game-tip { position: fixed; left: 50%; bottom: 1.6vh; transform: translateX(-50%); z-index: 99999; background: rgba(10,14,34,.88); color: #ffe2b0; border: 2px solid rgba(255,209,102,.55); border-radius: 999px; padding: 1.2vh 2.4vw; font-size: 2vh; font-weight: 800; white-space: nowrap; pointer-events: none; }",
      ".tv-game .tv-back-btn { position: fixed; left: 1.6vw; top: 1.4vh; z-index: 99999; border: 0; border-radius: 1.4vh; padding: 1.2vh 2vw; font-size: 2vh; font-weight: 800; color: #fff; background: rgba(10,14,34,.78); cursor: pointer; }",
      // 顶部状态栏 / 按钮：从 12~14px、38~42px 放大到电视比例
      ".tv-game .hud { min-height: 8vh !important; gap: 1.2vh !important; padding: 1.2vh 1.6vw .8vh !important; }",
      ".tv-game .chip { font-size: 2.5vh !important; padding: 1.4vh 2.2vh !important; }",
      ".tv-game .chip b { font-size: 3.4vh !important; min-width: 3.4vh !important; }",
      ".tv-game .icon-btn { width: 6vh !important; height: 6vh !important; font-size: 3vh !important; border-radius: 1.8vh !important; }",
      ".tv-game .nextbox { font-size: 1.9vh !important; padding: 1vh 1.2vw !important; }",
      ".tv-game .nextbox canvas { width: 7vh !important; height: 7vh !important; }",
      ".tv-game .hint { display: none !important; }",
      ".tv-game .pad-btn { min-height: 8vh !important; border-radius: 2vh !important; font-size: 3.4vh !important; }",
      ".tv-game .pad-btn b { font-size: 3.6vh !important; }",
      ".tv-game .pad-btn small { font-size: 1.8vh !important; }",
      // 触屏方向板在电视上用不到（遥控器方向键已由游戏自身处理），隐藏它把高度让给画布/棋盘
      ".tv-game .pad { display: none !important; }",
      // 开始 / 结算弹窗卡片：310x266px → 约 670px 宽，字 19px → 32px
      // 只放大 overlay 里的开始/结算卡片；记忆翻牌的 .card 是棋盘格，不能动
      ".tv-game .overlay .card { width: 62vh !important; max-width: 84vw !important; padding: 4vh 3.4vh 3.4vh !important; border-radius: 4vh !important; }",
      ".tv-game .overlay .card .emoji, .tv-game .overlay .card .card-emoji { font-size: 7vh !important; }",
      ".tv-game .overlay .card h2 { font-size: 4vh !important; }",
      ".tv-game .overlay .card p { font-size: 2.4vh !important; line-height: 1.6 !important; }",
      ".tv-game .overlay .card .big-score { font-size: 3vh !important; }",
      ".tv-game .overlay .card .big-score b { font-size: 4.4vh !important; }",
      ".tv-game .btn { font-size: 3vh !important; min-height: 7vh !important; padding: 1.8vh 2.4vh !important; border-radius: 2.2vh !important; }",
      ".tv-game .btn.secondary { font-size: 2.4vh !important; min-height: 6vh !important; }",
      // 棋盘：430~700px 上限 → 78vh，给顶部 HUD 与底部遥控提示留出安全边距（不再压出舞台）
      ".tv-game .board-wrap { width: 78vh !important; height: 78vh !important; max-width: 92vw !important; max-height: 92vw !important; }",
      ".tv-game .board { gap: 1.4vh !important; padding: 1.6vh !important; border-radius: 4vh !important; }",
      ".tv-game .board-wrap .face, .tv-game .front, .tv-game .back { font-size: 8vh !important; }",
      ".tv-game .tile-face { font-size: 4.6vh !important; }",
      ".tv-game .mole { font-size: 10vh !important; }",
      ".tv-game .gb-cell { border-radius: 1.6vh !important; }",
      ".tv-game .tile-face { border-radius: 1.6vh !important; }",
      ".tv-game .hole { border-radius: 2.6vh !important; }",
      // 汉字抽抽乐：原版 600x803 在 676px 高的电视 iframe 里底部被裁切，压缩纵向留白并放大结果区
      ".tv-game .title-container { margin-bottom: .8vh !important; gap: 1.4vh !important; }",
      ".tv-game .title-container h1 { font-size: 5.2vh !important; line-height: 1.15 !important; margin: 0 !important; }",
      ".tv-game .title-decoration { width: 4vh !important; }",
      ".tv-game .controls { margin-bottom: 1.2vh !important; gap: 1.2vh !important; }",
      ".tv-game .controls select, .tv-game .controls button { font-size: 2.6vh !important; padding: .9vh 2vh !important; min-height: 5.4vh !important; }",
      ".tv-game .game-container { gap: 1.2vh !important; }",
      ".tv-game .viewport-frame { padding: 1.2vh !important; border-width: .7vh !important; border-radius: 1.8vh !important; }",
      ".tv-game .character { font-size: 4.2rem !important; }",
      ".tv-game .pinyin { font-size: 1.4rem !important; }",
      ".tv-game .layout-lr .pinyin { height: 3vh !important; line-height: 3vh !important; }",
      ".tv-game .layout-ud .pinyin { width: 7vh !important; padding-right: 1vh !important; }",
      ".tv-game .result-area { margin-top: 1vh !important; padding: 1.2vh 2.4vh !important; }",
      ".tv-game .result-title { margin-bottom: .6vh !important; font-size: 2.2vh !important; }",
      ".tv-game .result-content { gap: 2vh !important; }",
      ".tv-game .big-char { font-size: 4.2rem !important; }",
      ".tv-game .big-pinyin { font-size: 1.4rem !important; margin-bottom: .4vh !important; }",
      ".tv-game .part-char { font-size: 3.2rem !important; }",
      ".tv-game .part-pinyin { font-size: 1.2rem !important; }",
      ".tv-game .result-equals, .tv-game .result-plus { font-size: 2.8rem !important; }",
      // 趣味数学：菜单与答题页原本铺满超宽扁卡片、字 12~16px，电视上重排为居中大字号
      ".tv-game body:has(.gbtn) { padding: 2vh 4vw !important; }",
      ".tv-game .head { max-width: 118vh !important; margin: 0 auto 1.6vh !important; align-items: center !important; }",
      ".tv-game .head h1 { font-size: 4.4vh !important; }",
      ".tv-game .score { font-size: 3vh !important; }",
      ".tv-game .menu { max-width: 118vh !important; margin: 0 auto !important; gap: 2vh 2.4vw !important; }",
      ".tv-game .gbtn { padding: 3.2vh 2vh !important; border-radius: 2.6vh !important; border-width: .5vh !important; font-family: inherit; }",
      ".tv-game .gbtn .gi { font-size: 7.4vh !important; }",
      ".tv-game .gbtn .gn { font-size: 3.6vh !important; margin-top: 1vh !important; }",
      ".tv-game .gbtn .gd { font-size: 2.3vh !important; margin-top: .6vh !important; color: #7b6a5c !important; }",
      ".tv-game .game.active { max-width: 118vh !important; margin: 0 auto !important; }",
      ".tv-game .game .back { font-size: 2.4vh !important; padding: 1.2vh 2.4vh !important; border-radius: 1.6vh !important; min-height: 5.4vh !important; }",
      ".tv-game .qcard { padding: 2.6vh 2vw !important; border-radius: 2.8vh !important; margin-bottom: 1.8vh !important; }",
      ".tv-game .qtitle { font-size: 2.8vh !important; margin-bottom: 1.2vh !important; }",
      ".tv-game .qmain { font-size: 8vh !important; line-height: 1.3 !important; }",
      ".tv-game .shapes { gap: 1.6vh !important; padding: 1.2vh !important; }",
      ".tv-game .shape { font-size: 7vh !important; }",
      ".tv-game .opts { gap: 2vh 2.4vw !important; }",
      ".tv-game .opt { min-height: 13vh !important; font-size: 5.2vh !important; padding: 2vh 1vw !important; border-radius: 2.6vh !important; border-width: .5vh !important; }",
      ".tv-game .fb { font-size: 3.4vh !important; min-height: 4.4vh !important; margin: 1.4vh 0 !important; }",
      ".tv-game .big-btn.next { width: 100% !important; min-height: 8vh !important; padding: 1.8vh 3vh !important; font-size: 3.4vh !important; border-radius: 2.2vh !important; }",
      // 识字小达人：背景字格与开始按钮同步放大，避免电视上字太小
      ".tv-game .btn-top, .tv-game .go-top { font-size: 2.4vh !important; padding: 1vh 2vh !important; min-height: 5.2vh !important; }",
      ".tv-game .play-button, .tv-game .game-button, .tv-game .action-button { font-size: 3.4vh !important; padding: 1.8vh 3vh !important; border-radius: 2.2vh !important; }",
      // 新开源游戏：四子棋 / 推箱子 电视大字与焦点态
      ".tv-game .cf4-app { padding: 1.2vh 2vw 1vh !important; }",
      ".tv-game .cf4-head { max-width: 112vh !important; margin-bottom: 3.4vh !important; }",
      ".tv-game .cf4-turn { font-size: 4.2vh !important; padding: 1.1vh 2.2vh !important; gap: 1.4vh !important; }",
      ".tv-game .cf4-dot { width: 3.8vh !important; height: 3.8vh !important; }",
      ".tv-game .cf4-score { font-size: 3.1vh !important; }",
      ".tv-game .cf4-tip { display: none !important; }",
      ".tv-game .cf4-board { width: 78vh !important; height: 67vh !important; max-width: 92vw !important; max-height: 67vh !important; padding: 1.8vh !important; border-radius: 3.4vh !important; gap: 1.2vh !important; }",
      ".tv-game .cf4-col { border-radius: 2vh !important; }",
      ".tv-game .cf4-col::before { font-size: 3vh !important; top: -3.4vh !important; }",
      ".tv-game .cf4-col.selected { box-shadow: 0 0 0 .5vh #fff, 0 0 0 1vh #ff9d2e, 0 0 3vh rgba(255,157,46,.7) !important; }",
      ".tv-game .cf4-result { border-radius: 3.4vh !important; }",
      ".tv-game .cf4-card { width: 60vh !important; max-width: 86vw !important; padding: 4vh 3.4vh 3.4vh !important; border-radius: 4vh !important; }",
      ".tv-game .cf4-card .emoji { font-size: 7vh !important; }",
      ".tv-game .cf4-card h2 { font-size: 4.4vh !important; }",
      ".tv-game .cf4-card p { font-size: 2.5vh !important; }",
      ".tv-game .cf4-btn { font-size: 3vh !important; min-height: 7vh !important; padding: 1.8vh 2.4vh !important; border-radius: 2.2vh !important; }",
      ".tv-game .cf4-btn:focus { box-shadow: 0 0 0 6px #fff, 0 0 0 12px #ff9d2e, 0 0 32px rgba(255,157,46,.7) !important; }",
      ".tv-game .sk-app { padding: 1.2vh 2vw 1vh !important; }",
      ".tv-game .sk-head { max-width: 120vh !important; margin-bottom: 1.4vh !important; }",
      ".tv-game .sk-title { font-size: 4.4vh !important; }",
      ".tv-game .sk-chip { font-size: 2.4vh !important; padding: 1vh 2vh !important; }",
      ".tv-game .sk-chip b { font-size: 2.8vh !important; }",
      ".tv-game .sk-pad { display: none !important; }",
      ".tv-game .sk-stage { padding-bottom: 3.2vh !important; }",
      ".tv-game .sk-toast { font-size: 2.4vh !important; padding: 1.2vh 2.6vh !important; top: 3% !important; }",
      ".tv-game .sk-overlay { border-radius: 3vh !important; }",
      ".tv-game .sk-card { width: 60vh !important; max-width: 86vw !important; padding: 4vh 3.4vh 3.4vh !important; border-radius: 4vh !important; }",
      ".tv-game .sk-card .emoji { font-size: 7vh !important; }",
      ".tv-game .sk-card h2 { font-size: 4.4vh !important; }",
      ".tv-game .sk-card p { font-size: 2.4vh !important; }",
      ".tv-game .sk-card .sk-go { font-size: 3vh !important; min-height: 7vh !important; padding: 1.8vh 2.4vh !important; border-radius: 2.2vh !important; }",
      ".tv-game .sk-card .sk-go:focus { box-shadow: 0 0 0 6px #fff, 0 0 0 12px #ff9d2e, 0 0 32px rgba(255,157,46,.7) !important; }"
    ].join("\n");
    (cdoc.head || cdoc.documentElement).appendChild(st);
  }
  function installIframeBackHandler(win, cdoc) {
    if (cdoc.__tvBackBound) return;
    cdoc.__tvBackBound = true;
    cdoc.addEventListener("keydown", function (e) {
      var k = normalizeKey(e);
      if (isBackKey(k)) {
        e.preventDefault();
        e.stopPropagation();
        try {
          if (window.__appBack) window.__appBack();
          if (window.__tvRefreshSoon) window.__tvRefreshSoon(80);
        } catch (err) {}
      }
    }, true);
  }
  function installGenericIframeNav(win, cdoc) {
    if (cdoc.__tvGenericNav) return;
    cdoc.__tvGenericNav = true;
    var SELECTOR = "button, select, input, [onclick], [role=button], .gbtn, .opt, .hanzi-item, .card, .play-button, .game-button, .action-button, .btn, .back, .nav-btn, .btn-top, .go-top, .instructions, .big-char, .pinyin, .cf4-col";
    var activeFocus = null;
    var timer = null;
    var pendingMainUntil = 0;
    var MAIN_SEL = ".board-wrap .card, .option-button, .hanzi-item:not(.locked), .opt, .gbtn, .play-button, .game-button, .action-button, .big-btn";
    function isChrome(el) {
      return !!(el && el.matches && el.matches(".btn-top, .go-top, .audio-img, .icon-btn, #restartBtn, #pauseBtn, .back"));
    }
    function vis(el) {
      if (!el) return false;
      if (el.closest && el.closest(".hidden")) return false;
      var cs = win.getComputedStyle(el);
      if (!cs || cs.display === "none" || cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return false;
      var r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    }
    function disabledEl(el) {
      return !!(el.disabled || el.getAttribute("aria-disabled") === "true" || el.classList.contains("disabled") || el.classList.contains("matched") || el.classList.contains("locked"));
    }
    function candidates() {
      var ov = cdoc.querySelector(".overlay:not(.hidden), .modal:not(.hidden), .dialog:not(.hidden), .popup:not(.hidden)");
      var scope = ov || cdoc;
      var all = scope.querySelectorAll(SELECTOR);
      var out = [];
      for (var i = 0; i < all.length; i++) {
        var el = all[i];
        if (!vis(el) || disabledEl(el)) continue;
        var p = el.parentElement, nested = false;
        while (p && p !== scope && p !== cdoc.body) {
          if (p.matches && p.matches(SELECTOR)) { nested = true; break; }
          p = p.parentElement;
        }
        if (!nested) out.push(el);
      }
      return out;
    }
    function rect(el) {
      var r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, cx: (r.left + r.right) / 2, cy: (r.top + r.bottom) / 2 };
    }
    function setFocus(el) {
      if (!el) return;
      var prev = cdoc.querySelectorAll(".tv-focus");
      for (var i = 0; i < prev.length; i++) prev[i].classList.remove("tv-focus");
      el.classList.add("tv-focus");
      activeFocus = el;
      if (el.matches && el.matches(MAIN_SEL)) pendingMainUntil = 0;
      try { el.focus({ preventScroll: true }); } catch (e) {}
      try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e2) {}
    }
    function ensure() {
      var list = candidates();
      if (!list.length) return;
      // 只用当前可见候选中的首个主内容，避免隐藏菜单里的旧按钮抢占
      var main = null;
      for (var mi = 0; mi < list.length; mi++) {
        if (list[mi].matches && list[mi].matches(MAIN_SEL)) { main = list[mi]; break; }
      }
      if (activeFocus && list.indexOf(activeFocus) >= 0) {
        // 刚点击后异步渲染出主内容，但焦点先落到了顶部工具/返回按钮：交回主内容
        if (main && main !== activeFocus && (isChrome(activeFocus) || (activeFocus.classList && activeFocus.classList.contains("back")))) {
          if (Date.now() < pendingMainUntil || (activeFocus.classList && activeFocus.classList.contains("back"))) {
            setFocus(main);
          }
        }
        return;
      }
      var primary = cdoc.querySelector(".overlay:not(.hidden) .btn, .overlay:not(.hidden) button, .modal:not(.hidden) button");
      if (primary && list.indexOf(primary) >= 0) { setFocus(primary); return; }
      // 游戏主内容优先于顶部 HUD 的暂停/重开按钮
      if (main) { setFocus(main); return; }
      setFocus(list[0]);
    }
    function schedule() {
      clearTimeout(timer);
      timer = setTimeout(ensure, 60);
    }
    cdoc.addEventListener("keydown", function (e) {
      var k = normalizeKey(e);
      if (!(k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight" || k === "Enter" || k === " ")) return;
      // 输入框内保留原生输入
      var ae = cdoc.activeElement;
      if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA")) return;
      if (k === "Enter" || k === " ") {
        var list0 = candidates();
        if (activeFocus && list0.indexOf(activeFocus) >= 0) {
          e.preventDefault();
          pendingMainUntil = Date.now() + 700;
          activeFocus.click();
          schedule();
          setTimeout(ensure, 220);
        }
        return;
      }
      var list = candidates();
      if (!list.length) return;
      if (!activeFocus || list.indexOf(activeFocus) < 0) { ensure(); activeFocus = null; list = candidates(); if (!list.length) return; if (!activeFocus) activeFocus = list[0]; }
      e.preventDefault();
      var cur = rect(activeFocus);
      var dir = k === "ArrowLeft" ? "left" : k === "ArrowRight" ? "right" : k === "ArrowUp" ? "up" : "down";
      var best = null, bestScore = Infinity;
      for (var i = 0; i < list.length; i++) {
        var el = list[i]; if (el === activeFocus) continue;
        var r = rect(el); var dx = r.cx - cur.cx, dy = r.cy - cur.cy;
        var primary, secondary, overlap;
        if (dir === "left") { if (dx > -6) continue; primary = -dx; secondary = Math.abs(dy); overlap = Math.min(cur.bottom, r.bottom) - Math.max(cur.top, r.top); }
        else if (dir === "right") { if (dx < 6) continue; primary = dx; secondary = Math.abs(dy); overlap = Math.min(cur.bottom, r.bottom) - Math.max(cur.top, r.top); }
        else if (dir === "up") { if (dy > -6) continue; primary = -dy; secondary = Math.abs(dx); overlap = Math.min(cur.right, r.right) - Math.max(cur.left, r.left); }
        else { if (dy < 6) continue; primary = dy; secondary = Math.abs(dx); overlap = Math.min(cur.right, r.right) - Math.max(cur.left, r.left); }
        var score = primary + secondary * (overlap > 0 ? 0.85 : 2.3);
        if (overlap > 0) score -= Math.min(overlap, 80) * 0.35;
        if (score < bestScore) { bestScore = score; best = el; }
      }
      if (best) setFocus(best);
    });
    try {
      var mo = new win.MutationObserver(schedule);
      mo.observe(cdoc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "disabled"] });
    } catch (e) {}
    schedule();
  }
  function installSliderNav(win, cdoc) {
    if (cdoc.__tvSliderNav) return;
    cdoc.__tvSliderNav = true;
    var tip = cdoc.createElement("div");
    tip.className = "tv-game-tip";
    tip.textContent = "← → / ↑ ↓ 切换部件 · OK 随机换一题 · 返回键退出";
    cdoc.body.appendChild(tip);
    cdoc.addEventListener("keydown", function (e) {
      var k = normalizeKey(e);
      if (k === "ArrowRight" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowUp") {
        e.preventDefault();
        var btns = cdoc.querySelectorAll("#random-btn");
        // 直接模拟拖动按钮? 使用结构按钮或指针事件太复杂，改为触发自带随机/切换
        var sel = cdoc.querySelector(".char-unit.tv-selected") || cdoc.querySelector(".char-unit");
        var units = cdoc.querySelectorAll(".char-unit");
        if (!units.length) return;
        var cur = cdoc.querySelector(".char-unit.tv-selected");
        var idx = cur ? Array.prototype.indexOf.call(units, cur) : 0;
        var next = idx + ((k === "ArrowRight" || k === "ArrowDown") ? 1 : -1);
        if (next < 0) next = 0;
        if (next >= units.length) next = units.length - 1;
        if (cur) cur.classList.remove("tv-selected");
        units[next].classList.add("tv-selected");
        units[next].style.outline = "4px solid #ffb020";
        units[next].style.outlineOffset = "4px";
        units[next].scrollIntoView({ block: "center" });
        // 调用游戏内置的指示更新：通过点击/触摸事件链不可靠，手工点击对应选项? 直接派发自定义事件到视口
        try {
          var ev = new win.CustomEvent("tv-select", { detail: { index: next } });
          cdoc.dispatchEvent(ev);
        } catch (err) {}
      } else if (k === "Enter") {
        e.preventDefault();
        var rb = cdoc.getElementById("random-btn");
        if (rb) rb.click();
        setTimeout(function () {
          var units2 = cdoc.querySelectorAll(".char-unit");
          if (units2.length) {
            units2.forEach(function (u) { u.classList.remove("tv-selected"); u.style.outline = ""; });
            units2[0].classList.add("tv-selected");
            units2[0].style.outline = "4px solid #ffb020";
            units2[0].style.outlineOffset = "4px";
          }
        }, 120);
      }
    });
    // 自动开始一题
    setTimeout(function () {
      var rb = cdoc.getElementById("random-btn");
      if (rb) rb.click();
      setTimeout(function () {
        var units = cdoc.querySelectorAll(".char-unit");
        if (units.length) {
          units[0].classList.add("tv-selected");
          units[0].style.outline = "4px solid #ffb020";
          units[0].style.outlineOffset = "4px";
        }
      }, 150);
    }, 80);
  }
  // 5 款新游戏原本靠自带 keydown 处理方向键，却没有电视端操作提示，遥控器用户不知道怎么开始/退出
  function tvGameTipText(path) {
    if (path.indexOf("snake") >= 0) return "方向键控制小蛇 · OK 开始 / 重来 · 返回键退出游戏";
    if (path.indexOf("tetris") >= 0) return "← → 移动 · ↑ 旋转 · ↓ 加速 · OK 开始 / 重来 · 返回键退出";
    if (path.indexOf("mole") >= 0) return "方向键移动准星 · OK 敲地鼠 · 返回键退出游戏";
    if (path.indexOf("jump-jump") >= 0) return "按住 OK 蓄力 · 松开起跳 · OK 开始 / 重开 · 返回键退出游戏";
    if (path.indexOf("brick") >= 0) return "← → 移动挡板 · OK 发球 / 开始 · 返回键退出游戏";
    if (path.indexOf("game2048") >= 0) return "方向键合并数字 · OK 开始 / 重来 · 返回键退出游戏";
    if (path.indexOf("memory") >= 0) return "方向键选卡片 · OK 翻牌 · 返回键退出游戏";
    if (path.indexOf("math-games") >= 0) return "方向键选答案 · OK 确认 / 下一题 · 返回键退出游戏";
    if (path.indexOf("hanzi-study") >= 0) return "方向键切换 · OK 确认 · 返回键退出游戏";
    if (path.indexOf("connect-four") >= 0) return "← → 选列 · OK 落子 / 再来一局 · 返回键退出游戏";
    if (path.indexOf("sokoban") >= 0) return "方向键移动小人 · OK 开始 / 重玩本关 · 过关后按 OK 下一关";
    if (path.indexOf("pacman") >= 0) return "方向键移动 · OK / 回车 开始或暂停 · 返回键退出游戏";
    if (path.indexOf("tower-game") >= 0) return "OK / 回车 放下楼层 · 掉 3 块结束 · 返回键退出游戏";
    if (path.indexOf("doodle-jump") >= 0) return "← → 左右移动 · OK / 回车 开始或重新开始 · 返回键退出游戏";
    return "方向键移动 · OK 确认 · 返回键退出游戏";
  }
  function installTvGameHints(win, cdoc, path) {
    if (cdoc.__tvGameHints || cdoc.querySelector(".tv-game-tip")) return;
    cdoc.__tvGameHints = true;
    var tip = cdoc.createElement("div");
    tip.className = "tv-game-tip";
    tip.textContent = tvGameTipText(path);
    cdoc.body.appendChild(tip);
  }

  function prepareGameIframe() {
    if (!isGameActive()) return;
    var frame = getGameFrame();
    if (!frame) return;
    var cdoc, win;
    try { win = frame.contentWindow; cdoc = frame.contentDocument; } catch (e) { return; }
    if (!cdoc || !cdoc.documentElement || !cdoc.body) return;
    if (iframePreparedDocs && iframePreparedDocs.has(cdoc)) return;
    if (iframePreparedDocs) iframePreparedDocs.add(cdoc);
    try {
      cdoc.documentElement.classList.add("tv-game");
      win.__TV_MODE__ = true;
    } catch (e) {}
    // 必须先注入大屏样式再派发 resize：贪吃蛇/俄罗斯方块/2048/弹球会按新尺寸重算画布与方块坐标
    injectIframeStyle(cdoc);
    installIframeBackHandler(win, cdoc);
    var path = "";
    try { path = String(win.location.pathname || frame.getAttribute("src") || ""); } catch (e2) { path = frame.getAttribute("src") || ""; }
    if (path.indexOf("hanzi-slider") >= 0) {
      installSliderNav(win, cdoc);
    } else if (path.indexOf("hanzi-study") >= 0 || path.indexOf("math-games") >= 0 || path.indexOf("memory") >= 0) {
      installGenericIframeNav(win, cdoc);
    }
    installTvGameHints(win, cdoc, path);
    function fireResize() { try { win.dispatchEvent(new win.Event("resize")); } catch (err) {} }
    fireResize();
    setTimeout(fireResize, 160);
    try { win.focus(); } catch (e3) {}
  }

  /* ---------- 设置弹窗：给家长控制的数字输入框提供电视遥控器 +/- 步进按钮 ---------- */
  function enhanceParentSteppers() {
    ["parentVideoMin", "parentGameMin"].forEach(function (id) {
      var inp = $(id);
      if (!inp || !inp.parentNode) return;
      inp.classList.add("tv-number-input");
      var box = $(id + "Stepper");
      if (!box) {
        box = doc.createElement("span");
        box.id = id + "Stepper";
        box.className = "tv-stepper";
        box.innerHTML = '<button type="button" class="tv-step-btn" data-step="-5" aria-label="减少">−</button><span class="tv-step-val"></span><button type="button" class="tv-step-btn" data-step="5" aria-label="增加">+</button>';
        box.__input = inp;
        inp.parentNode.insertBefore(box, inp);
      }
      box.__input = inp;
    });
    syncParentSteppers();
  }
  function syncParentSteppers() {
    ["parentVideoMin", "parentGameMin"].forEach(function (id) {
      var inp = $(id), box = $(id + "Stepper");
      if (!inp || !box) return;
      var val = box.querySelector(".tv-step-val");
      if (val) val.textContent = (inp.value === "" ? "0" : inp.value);
      var btns = box.querySelectorAll(".tv-step-btn");
      var num = parseInt(inp.value, 10);
      if (isNaN(num)) num = 0;
      var min = parseInt(inp.min || "0", 10), max = parseInt(inp.max || "180", 10);
      for (var i = 0; i < btns.length; i++) {
        var st = parseInt(btns[i].getAttribute("data-step"), 10) || 0;
        btns[i].disabled = (st < 0 ? num <= min : num >= max);
      }
    });
  }
  doc.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest(".tv-step-btn") : null;
    if (!btn) return;
    var box = btn.parentNode;
    var inp = box && box.__input;
    if (!inp) return;
    var step = parseInt(btn.getAttribute("data-step"), 10) || 0;
    var min = parseInt(inp.min || "0", 10), max = parseInt(inp.max || "180", 10);
    var cur = parseInt(inp.value, 10);
    if (isNaN(cur)) cur = 0;
    var next = Math.max(min, Math.min(max, cur + step));
    inp.value = next;
    try {
      inp.dispatchEvent(new Event("input", { bubbles: true }));
      inp.dispatchEvent(new Event("change", { bubbles: true }));
    } catch (err) {}
    syncParentSteppers();
    setTimeout(function () { scheduleRefresh(30); }, 30);
  });

  /* ---------- 电视版大屏首页：6 个大功能块 + 1 条工具栏，减少卡片和视觉噪音 ---------- */
  function tvHomeTap(id) {
    if (id === "tvGoChinese") { var b = $("startReadBtn"); if (b) b.click(); return; }
    if (id === "tvGoMath") { var nm = $("navMath"); if (nm) nm.click(); else if (window.showMathScreen) window.showMathScreen(); return; }
    if (id === "tvGoEnglish") { var ne = $("navEnglish"); if (ne) ne.click(); else if (window.showEnglishScreen) window.showEnglishScreen(); return; }
    if (id === "tvGoGeneral") { var ng = $("navGeneral"); if (ng) ng.click(); else if (window.showGeneralScreen) window.showGeneralScreen(); return; }
    if (id === "tvGoMixed") { var m = $("homeMixedBtn"); if (m) m.click(); return; }
    if (id === "tvGoCet46") { var c = $("homeGoCet46"); if (c) c.click(); return; }
    if (id === "tvGoReview") { var r = $("homeReviewBtn"); if (r) r.click(); return; }
    if (id === "tvGoWrongBook") { var w = $("homeWrongBookBtn"); if (w) w.click(); return; }
    if (id === "tvGoCards") { var cb = $("homeCardAlbumBtn"); if (cb) cb.click(); return; }
    // v2.29：电视首页不再提供直接进入视频/小游戏的入口；达标后由奖励确认弹窗选择
  }
  function updateTvHomeStats() {
    var stats = $("homeStats");
    var target = $("tvHomeStats");
    if (!stats || !target) return;
    var items = stats.querySelectorAll(".stat");
    var parts = [];
    for (var i = 0; i < items.length; i++) {
      var b = items[i].querySelector("b"), sp = items[i].querySelector("span");
      if (b && sp) parts.push(sp.textContent.replace(/\s+/g, "") + " " + b.textContent);
    }
    var txt = parts.join("  ·  ");
    if (target.textContent !== txt) target.textContent = txt || "欢迎来到恩维安安快乐学习";
    var reviewBtn = $("tvGoReview");
    if (reviewBtn) {
      var title = $("reviewTitle") ? $("reviewTitle").textContent : "";
      var m = /(\d+)/.exec(title);
      var label = "📌 复习闯关" + (m ? " · " + m[1] + " 字" : "");
      if (reviewBtn.textContent !== label) reviewBtn.textContent = label;
    }
    var cardsSub = $("tvCardsSub");
    if (cardsSub && window.CardCollection && window.CardCollection.getState) {
      try {
        var cs = window.CardCollection.getState();
        var cTxt = "已收集 " + cs.collected + " / " + cs.total;
        if (cardsSub.textContent !== cTxt) cardsSub.textContent = cTxt;
      } catch (eC) {}
    }
  }
  function buildTvHome() {
    if ($("tvHome")) return;
    var home = $("home-screen");
    if (!home) return;
    var wrap = doc.createElement("div");
    wrap.id = "tvHome";
    wrap.className = "tv-home";
    wrap.innerHTML = '' +
      '<div class="tv-home-head">' +
        '<div class="tv-home-title">今天想学什么？</div>' +
        '<div id="tvHomeStats" class="tv-home-stats"></div>' +
      '</div>' +
      '<div class="tv-home-grid">' +
        '<button id="tvGoChinese" class="tv-tile tile-chinese" type="button"><span class="tv-tile-icon">📖</span><span class="tv-tile-text"><b>语文课文</b><small>点字听发音 · 拼音测试</small></span><span class="tv-tile-arrow">›</span></button>' +
        '<button id="tvGoMath" class="tv-tile tile-math" type="button"><span class="tv-tile-icon">🔢</span><span class="tv-tile-text"><b>数学专项</b><small>1~4 年级 · 分章节练习</small></span><span class="tv-tile-arrow">›</span></button>' +
        '<button id="tvGoEnglish" class="tv-tile tile-english" type="button"><span class="tv-tile-icon">🔤</span><span class="tv-tile-text"><b>英语启蒙</b><small>1~6 年级课文 · A~Z 单词</small></span><span class="tv-tile-arrow">›</span></button>' +
        '<button id="tvGoGeneral" class="tv-tile tile-general" type="button"><span class="tv-tile-icon">🌍</span><span class="tv-tile-text"><b>常识世界</b><small>科学 · 社会 · 方位 · 安全</small></span><span class="tv-tile-arrow">›</span></button>' +
        '<button id="tvGoMixed" class="tv-tile tile-mixed" type="button"><span class="tv-tile-icon">🏆</span><span class="tv-tile-text"><b>综合测验</b><small>四科混合 · 主攻错题</small></span><span class="tv-tile-arrow">›</span></button>' +
        '<button id="tvGoCet46" class="tv-tile tile-cet" type="button"><span class="tv-tile-icon">🎓</span><span class="tv-tile-text"><b>四六级 · 成人学习</b><small>独立模块 · 文章 · 背单词</small></span><span class="tv-tile-arrow">›</span></button>' +
      '</div>' +
      '<div class="tv-home-util">' +
        '<button id="tvGoReview" class="tv-util-btn" type="button">📌 复习闯关</button>' +
        '<button id="tvGoWrongBook" class="tv-util-btn" type="button">📕 错题本</button>' +
        '<button id="tvGoCards" class="tv-util-btn" type="button">🃏 卡片图鉴<small id="tvCardsSub" class="tv-util-sub">已收集 0 / 16</small></button>' +
      '</div>';
    home.insertBefore(wrap, home.firstChild);
    var ids = ["tvGoChinese", "tvGoMath", "tvGoEnglish", "tvGoGeneral", "tvGoMixed", "tvGoCet46", "tvGoReview", "tvGoWrongBook", "tvGoCards"];
    ids.forEach(function (id) {
      var b = $(id);
      if (b) b.addEventListener("click", function () { tvHomeTap(id); });
    });
    updateTvHomeStats();
  }

  /* ---------- 事件绑定 ---------- */
  function scheduleRefresh(delay) {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(function () {
      decorate(doc);
      compatEmojiTree(doc.body);
      enhanceParentSteppers();
      buildTvHome();
      updateTvHomeStats();
      ensureFocus(false);
      syncVideoBackground();
      if (isGameActive()) prepareGameIframe();
    }, delay == null ? 70 : delay);
  }

  doc.addEventListener("keydown", function (e) {
    if (!isTV()) return;
    // 家长 PIN 弹窗打开时：方向键/确认键在屏幕数字键盘与按钮间导航，数字键/删除键交给弹窗自己接收
    if (window.ParentGate && window.ParentGate.isPinOpen && window.ParentGate.isPinOpen()) {
      var pinKey = normalizeKey(e);
      if (e.key === " ") pinKey = "Space";
      if (isBackKey(pinKey)) { e.preventDefault(); try { if (window.__appBack) window.__appBack(); } catch (err) {} return; }
      if (pinKey === "ArrowLeft" || pinKey === "ArrowRight" || pinKey === "ArrowUp" || pinKey === "ArrowDown") {
        e.preventDefault();
        var dirPin = pinKey.replace("Arrow", "").toLowerCase();
        var aePin = doc.activeElement;
        if (!aePin || !aePin.classList || (!aePin.classList.contains("pin-key") && aePin.id !== "pinOk" && aePin.id !== "pinCancel")) {
          var firstPin = $("pinKey1");
          if (firstPin) focusEl(firstPin);
          return;
        }
        moveFocus(dirPin);
        return;
      }
      if (pinKey === "Enter" || pinKey === "Space" || pinKey === "DPAD_CENTER" || pinKey === "Select") {
        e.preventDefault();
        var aePin2 = doc.activeElement;
        if (!aePin2 || aePin2 === doc.body) { ensureFocus(true); aePin2 = doc.activeElement; }
        if (aePin2 && aePin2.tagName === "BUTTON" && !disabled(aePin2)) activate(aePin2);
        return;
      }
      return;
    }
    var rawKey = normalizeKey(e);
    var key = rawKey;
    if (e.key === " " || e.key === "Spacebar") key = "Space";
    if (key === "DPAD_CENTER" || key === "Select") key = "Enter";
    if (key === "MediaPlayPause" || key === "MediaPlay" || key === "MediaPause") key = "MediaPlayPause";

    if (isBackKey(key) || (key === "Backspace" && !/^(INPUT|TEXTAREA|SELECT)$/.test((doc.activeElement || {}).tagName || ""))) {
      e.preventDefault();
      e.stopPropagation();
      try { if (window.__appBack) window.__appBack(); } catch (err) {}
      scheduleRefresh(60);
      return;
    }
    if (isGameActive()) {
      // 打地鼠的数字键 1~9 与媒体播放/暂停键、暂停键 p 也要转发进 iframe
      var gameKey = key === "ArrowUp" || key === "ArrowDown" || key === "ArrowLeft" || key === "ArrowRight" ||
        key === "Enter" || key === "Space" || key === "MediaPlayPause" ||
        /^[1-9]$/.test(rawKey) || rawKey === "p" || rawKey === "P";
      if (gameKey) {
        e.preventDefault();
        forwardKeyToGame(e, "keydown");
        return;
      }
    }
    if (isVideoActive()) {
      var video = $("rewardVideo");
      var ae = doc.activeElement;
      var isBtn = ae && (ae.tagName === "BUTTON" || ae.tagName === "A");
      if (video && !isBtn) {
        if (key === "ArrowLeft") {
          e.preventDefault();
          try { video.currentTime = Math.max(0, (video.currentTime || 0) - 10); } catch (err) {}
          return;
        }
        if (key === "ArrowRight") {
          e.preventDefault();
          try { video.currentTime = Math.min(video.duration || 1e9, (video.currentTime || 0) + 10); } catch (err) {}
          return;
        }
        if (key === "Enter" || key === "Space" || key === "MediaPlayPause") {
          e.preventDefault();
          try { if (video.paused) { var p = video.play(); if (p && p.catch) p.catch(function(){}); } else { video.pause(); } } catch (err) {}
          return;
        }
        if (key === "ArrowUp" || key === "ArrowDown") {
          e.preventDefault();
          var backBtn = $("rewardVideoBackBtn");
          if (backBtn && visible(backBtn)) focusEl(backBtn);
          return;
        }
      }
      if (key === "ArrowUp" && isBtn) {
        // 返回按钮按上/下回到视频
        var vid = $("rewardVideo");
        if (vid) { e.preventDefault(); focusEl(vid); return; }
      }
    }
    var dir = null;
    if (key === "ArrowLeft") dir = "left";
    else if (key === "ArrowRight") dir = "right";
    else if (key === "ArrowUp") dir = "up";
    else if (key === "ArrowDown") dir = "down";
    if (dir) {
      e.preventDefault();
      var now = Date.now();
      if (now - navLockAt < 35) return;
      navLockAt = now;
      // 数字输入框：左右键不拦截（默认调整）；上下键调整数值
      var ae2 = doc.activeElement;
      if (ae2 && ae2.tagName === "INPUT" && ae2.type === "number") {
        var step = parseInt(ae2.step || "1", 10) || 1;
        var min = ae2.min !== "" ? parseInt(ae2.min, 10) : -1e9;
        var max = ae2.max !== "" ? parseInt(ae2.max, 10) : 1e9;
        if (dir === "right") { ae2.value = Math.min(max, (parseInt(ae2.value, 10) || 0) + step); ae2.dispatchEvent(new Event("input", { bubbles: true })); return; }
        if (dir === "left") { ae2.value = Math.max(min, (parseInt(ae2.value, 10) || 0) - step); ae2.dispatchEvent(new Event("input", { bubbles: true })); return; }
        // 上下键移出数字输入框，避免焦点被困在设置弹窗里
        moveFocus(dir);
        return;
      }
      moveFocus(dir);
      return;
    }
    if (key === "Enter" || key === "Space") {
      var ae3 = doc.activeElement;
      if (!ae3 || ae3 === doc.body) { ensureFocus(true); ae3 = doc.activeElement; }
      if (!ae3) return;
      if (ae3.tagName === "VIDEO") {
        e.preventDefault();
        try { if (ae3.paused) ae3.play(); else ae3.pause(); } catch (err) {}
        return;
      }
      if (ae3.tagName === "INPUT") {
        var t = (ae3.getAttribute("type") || "").toLowerCase();
        if (t === "checkbox" || t === "radio") { e.preventDefault(); ae3.click(); }
        // 其他输入框交给系统软键盘
        return;
      }
      if (ae3.tagName === "SELECT" || ae3.tagName === "TEXTAREA") return;
      e.preventDefault();
      activate(ae3);
      scheduleRefresh(50);
      setTimeout(function () { scheduleRefresh(30); }, 280);
    }
  }, true);

  doc.addEventListener("keyup", function (e) {
    if (isGameActive()) {
      var k = normalizeKey(e);
      if (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight" || k === "Enter" || k === "Space" || k === " ") {
        forwardKeyToGame(e, "keyup");
      }
    }
  }, true);

  doc.addEventListener("focusin", function (e) {
    if (lastOverlayId) return;
    var key = getScreenKey();
    if (key && key !== "none" && key !== "none" && e.target && e.target !== doc.body && !isTopbarChrome(e.target)) screenFocusMemory[key] = e.target;
  });

  // 四六级底部标签切换后，把焦点送进新页面主操作区（而不是停在底部标签上）
  doc.addEventListener("click", function (e) {
    var navBtn = e.target && e.target.closest ? e.target.closest(".cet-nav-btn") : null;
    if (!navBtn) return;
    setTimeout(function () { ensureFocus(true); }, 90);
  });

  var gameFrame = getGameFrame();
  if (gameFrame) {
    gameFrame.addEventListener("load", function () {
      scheduleRefresh(40);
      setTimeout(prepareGameIframe, 120);
    });
  }
  var rewardVideo = $("rewardVideo");
  if (rewardVideo) {
    ["play", "pause", "loadedmetadata", "seeking", "seeked", "loadstart"].forEach(function (evt) {
      rewardVideo.addEventListener(evt, function () { setTimeout(syncVideoBackground, 0); });
    });
  }

  // 首次进入 + DOM 变化时保持焦点
  var rootObserver = new MutationObserver(function () { scheduleRefresh(70); });
  rootObserver.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "hidden", "disabled"] });

  setInterval(function () {
    if (isVideoActive()) syncVideoBackground();
    if (isGameActive()) prepareGameIframe();
    if ($("settingsModal") && !$("settingsModal").classList.contains("hidden")) syncParentSteppers();
  }, 350);

  doc.addEventListener("DOMContentLoaded", function () {
    doc.body.classList.add("tv-mode");
    buildTvHome();
    var v = $("rewardVideo");
    if (v) v.setAttribute("tabindex", "0");
    scheduleRefresh(80);
  });
  if (doc.readyState !== "loading") {
    doc.body.classList.add("tv-mode");
    buildTvHome();
    scheduleRefresh(80);
  }
})();
