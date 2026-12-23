/* =========================================================
   家长控制门禁（v2.28）
   1) 4 位数字 PIN 保护整个设置弹窗（哈希存储，首次设置 / 验证 / 修改）
   2) 学习解锁门槛：学习活跃时长 或 累计答对题数，满足任一即解锁一次奖励机会
   3) 答题界面「奖励进度条」+ 首页/TV 首页提示
   4) 奖励音效穿插 ≥24 种俏皮话术
   ========================================================= */
(function () {
  "use strict";
  var P = window.Progress;
  var $ = function (id) { return document.getElementById(id); };

  // ---------- 俏皮话术池（{n}=还差答对题数，{m}=还差学习分钟数）----------
  var CHEERS = [
    "再答对{n}题，就可以玩游戏或者看视频喽～",
    "加油加油！还差{n}道题，奖励视频在向你招手啦！",
    "哇哦，你离小游戏只差{n}题啦，冲鸭！",
    "小脑袋转得真快！再答对{n}题，动画就开场咯～",
    "叮～奖励进度又前进一格，再来{n}题就满格啦！",
    "你再答对{n}次题，看视频的按钮就亮起来喽！",
    "厉害啦！还剩{n}题，游戏王国的大门马上打开～",
    "悄悄告诉你：再答对{n}题，就能挑一个游戏玩啦！",
    "稳住稳住，{n}题之后就是你的快乐时间～",
    "答得真棒！再攒{n}个答对，奖励就到手啦！",
    "小火箭已点火，还差{n}题就能飞去看视频啦！",
    "再来{n}题，就可以痛痛快快玩一局游戏喽～",
    "别急别急，{n}题之后，🎬 和 🎮 都归你！",
    "再学{m}分钟，视频和游戏就向你开门啦～",
    "认真学习的样子真好看！再学{m}分钟就有奖励哦～",
    "还差{m}分钟学习时间，坚持一下下就到啦！",
    "小闹钟滴答滴答，再学{m}分钟就能玩啦～",
    "你再专心学{m}分钟，我就把游戏交给你！",
    "再学{m}分钟或者答对{n}题，随便哪个都算数哦～",
    "两条小路都能到奖励：再学{m}分钟，或再答对{n}题！",
    "选一个吧：学{m}分钟，或者答对{n}题，奖励都在终点～",
    "真棒！{n}题或{m}分钟，哪个先到都给你发奖励！",
    "集齐{n}个答对就能召唤小游戏，加油呀！",
    "进度条快满啦，再答对{n}题我们就去玩！",
    "你的奖励储蓄罐还差{n}个答对就装满喽～",
    "答对一题，离奖励近一步，还差{n}步！",
    "哇，这题也难不倒你！再答对{n}题就看视频～",
    "小游戏在排队等你，前面只剩{n}道题啦！",
    "继续继续！{n}题之后是专属快乐时光～"
  ];
  var cheerLastIdx = -1, cheerLastAt = 0;
  function nextCheerIdx() {
    var i = Math.floor(Math.random() * CHEERS.length);
    if (i === cheerLastIdx) i = (i + 1 + Math.floor(Math.random() * (CHEERS.length - 1))) % CHEERS.length;
    cheerLastIdx = i;
    return i;
  }
  function cheerVars() {
    var st = P && P.gateStatus ? P.gateStatus() : null;
    var n = st && st.active ? Math.max(1, st.needRight) : 5;
    var m = st && st.active ? Math.max(1, st.needMin) : 5;
    if (!st || !st.active) {
      try {
        var rp = P.rewardProgress();
        n = Math.max(1, rp.goal - rp.right);
      } catch (e) {}
      m = 5;
    }
    var allowMin = !(st && st.active && st.studyMin <= 0); // 关掉时长门槛时不说"再学几分钟"
    return { n: n, m: m, allowMin: allowMin };
  }
  var lastCheerText = "";
  function cheerText(forceIdx) {
    var v = cheerVars();
    var pool = v.allowMin ? CHEERS : CHEERS.filter(function (t) { return t.indexOf("{m}") < 0; });
    var tpl;
    if (forceIdx !== undefined) tpl = pool[forceIdx % pool.length];
    else {
      tpl = pool[Math.floor(Math.random() * pool.length)];
      if (tpl === lastCheerText) tpl = pool[(pool.indexOf(tpl) + 1) % pool.length];
    }
    lastCheerText = tpl;
    return tpl.replace(/\{n\}/g, v.n).replace(/\{m\}/g, v.m);
  }
  function soundEnabled() {
    try { return localStorage.getItem("shizi_sound_on") !== "0"; } catch (e) { return true; }
  }
  // 答对音效后穿插一句俏皮话（有冷却与概率，避免吵）
  function maybeCheer(force) {
    if (!force && !soundEnabled()) return;
    if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) return;
    var now = Date.now();
    if (!force && (now - cheerLastAt < 20000 || Math.random() > 0.42)) return;
    cheerLastAt = now;
    var text = cheerText();
    setTimeout(function () {
      if (!window.speak || !soundEnabled()) return;
      if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) return;
      try { window.speak(text); } catch (e) {}
    }, 1350);
  }

  // ---------- 学习活跃时长：30 秒心跳，仅学习界面前台累加 ----------
  var LEARN_SCREENS = ["list", "reader", "quiz", "review", "wrongBook", "mixed", "mixed-result", "math", "english", "general"];
  var QUIZ_SCREENS = ["quiz", "math", "english", "general", "mixed"];
  function activeScreen() {
    var el = document.querySelector(".screen.active");
    if (!el) return "";
    return String(el.id || "").replace(/-screen$/, "");
  }
  function isLearningNow() {
    if (document.hidden || document.visibilityState === "hidden") return false;
    if ($("pinModal") && !$("pinModal").classList.contains("hidden")) return false;
    if ($("reward-screen") && $("reward-screen").classList.contains("active")) return false;
    if ($("settingsModal") && !$("settingsModal").classList.contains("hidden")) return false;
    return LEARN_SCREENS.indexOf(activeScreen()) >= 0;
  }
  function tick() {
    if (!P || !P.addStudySec) return;
    if (isLearningNow()) P.addStudySec(30);
    refresh();
  }

  // ---------- 奖励进度条（挂在题目上方）----------
  var box = null;
  var HOSTS = {
    quiz: "#quizSlideInner",
    math: "#mathSlideInner",
    english: "#enQuizArea .math-stem-card",
    general: "#generalSlideInner .math-stem-card",
    mixed: "#mixed-screen .math-stem-card"
  };
  function buildBox() {
    if (box) return box;
    box = document.createElement("div");
    box.id = "gateProgressBox";
    box.className = "gate-progress-box";
    box.innerHTML =
      '<div class="gate-pg-head"><span class="gate-pg-title">🎁 看视频 / 玩游戏 · 奖励进度</span><span id="gatePgHint" class="gate-pg-hint"></span></div>' +
      '<div class="gate-pg-row"><span class="gate-pg-label">📖 学习</span><span class="gate-pg-track"><i id="gatePgStudy"></i></span><b id="gatePgStudyTxt"></b></div>' +
      '<div class="gate-pg-row"><span class="gate-pg-label">✅ 答对</span><span class="gate-pg-track"><i id="gatePgRight"></i></span><b id="gatePgRightTxt"></b></div>';
    return box;
  }
  function mountBox(name) {
    var b = buildBox();
    var sel = HOSTS[name];
    var target = sel ? document.querySelector(sel) : null;
    if (target && target.parentNode) {
      if (b.parentNode !== target.parentNode || b.nextSibling !== target) target.parentNode.insertBefore(b, target);
      b.style.display = "";
    } else {
      b.style.display = "none";
    }
  }
  function pct(x) { return Math.round(Math.max(0, Math.min(1, x || 0)) * 100) + "%"; }
  function setTxt(id, v) { var el = $(id); if (el && el.textContent !== v) el.textContent = v; }
  function refresh() {
    if (!P || !P.gateStatus) return;
    ensureNodes();
    var st = P.gateStatus();
    var name = activeScreen();
    mountBox(QUIZ_SCREENS.indexOf(name) >= 0 ? name : "");
    setTxt("gatePgHint", st.active ? (st.unlocked ? "已解锁，快去领奖励！" : st.msg) : "认真学习就有奖励哦");
    var a = $("gatePgStudy"), b = $("gatePgRight");
    if (a) a.style.width = pct(st.studyPct);
    if (b) b.style.width = pct(st.rightPct);
    setTxt("gatePgStudyTxt", st.studyMin <= 0 ? "未设时长" : (Math.floor(st.studySec / 60) + "/" + st.studyMin + " 分"));
    setTxt("gatePgRightTxt", st.rightCount + "/" + st.rightGoal + " 题");
    if (box) box.classList.toggle("gate-unlocked", !!st.unlocked);
    // 首页进度提示
    var home = $("gateHomeTip");
    if (home) home.textContent = st.active ? (st.unlocked ? "🎁 奖励已解锁，去看视频或玩游戏吧！" : "👨‍👩‍👧 " + st.msg) : "";
    // TV 首页按钮置灰 + 差额提示
    ["tvGoVideo", "tvGoGame"].forEach(function (id) {
      var btn = $(id);
      if (!btn) return;
      var limited = false;
      try {
        limited = (id === "tvGoVideo" ? P.isLimitReached("video") : P.isLimitReached("game")) || false;
      } catch (e) {}
      btn.disabled = !st.unlocked || limited;
      btn.classList.toggle("limit-off", !st.unlocked || limited);
      if (!st.unlocked) btn.title = st.msg;
      var sm = btn.querySelector("small");
      if (sm) sm.textContent = st.unlocked ? "学习达标，可以玩啦" : st.msg;
    });
    var tvStat = $("tvGateTip");
    if (tvStat) tvStat.textContent = st.active ? (st.unlocked ? "🎁 奖励已解锁" : "👨‍👩‍👧 " + st.msg) : "";
  }
  function onScreenChange(name) { mountBox(QUIZ_SCREENS.indexOf(name) >= 0 ? name : ""); refresh(); }
  function onRight() {
    if (P && P.addRewardRight) P.addRewardRight(1);
    refresh();
  }

  // ---------- 提示条（未达门槛时的统一文案）----------
  var toastTimer = null;
  function toast(msg) {
    var el = $("gateToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "gateToast";
      el.className = "gate-toast hidden";
      document.body.appendChild(el);
    }
    el.textContent = "🔒 " + msg;
    el.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add("hidden"); }, 3600);
    try { if (window.speak) window.speak(msg); } catch (e) {}
  }

  // ---------- 门禁：进入视频 / 游戏即消耗一次许可 ----------
  function enter(kind) {
    if (!P || !P.consumeGate) return true;
    var ok = P.consumeGate();
    refresh();
    if (!ok) {
      var st = P.gateStatus();
      toast(st.msg);
      return false;
    }
    return true;
  }
  function gateMessage() {
    var st = P && P.gateStatus ? P.gateStatus() : null;
    return st && st.active && !st.unlocked ? st.msg : "";
  }

  // ---------- PIN 弹窗 ----------
  var pinMode = "verify";   // first / verify / change
  var pinStage = 0;         // first: 0 输入 1 确认；change: 0 旧 1 新 2 确认
  var pinBuf = "", pinNew = "", pinOld = "", pinErr = null;
  function pinEls() {
    return {
      modal: $("pinModal"), title: $("pinTitle"), desc: $("pinDesc"), dots: $("pinDots"),
      input: $("pinInput"), err: $("pinErr"), ok: $("pinOk"), cancel: $("pinCancel")
    };
  }
  function buildPinModal() {
    if ($("pinModal")) return;
    var d = document.createElement("div");
    d.id = "pinModal";
    d.className = "modal hidden";
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-modal", "true");
    d.innerHTML =
      '<div class="modal-card pin-card">' +
      '<h3 id="pinTitle">🔒 家长验证</h3>' +
      '<p id="pinDesc" class="pin-desc">请输入 4 位家长密码</p>' +
      '<div id="pinDots" class="pin-dots"><i></i><i></i><i></i><i></i></div>' +
      '<input id="pinInput" class="pin-input" type="text" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="4 位数字密码" />' +
      '<p id="pinErr" class="pin-err"></p>' +
      '<div class="pin-actions"><button id="pinCancel" class="small-btn" type="button">取消</button>' +
      '<button id="pinOk" class="big-btn small" type="button">确定</button></div>' +
      '<p class="field-tip">🔑 忘记密码不能找回：清除本 APP 数据即可重置（家长控制只存在本机，不会联网）。</p>' +
      '</div>';
    document.body.appendChild(d);
    var e = pinEls();
    e.input.addEventListener("input", function () {
      pinBuf = String(e.input.value || "").replace(/\D/g, "").slice(0, 4);
      e.input.value = pinBuf;
      paintDots();
      if (pinBuf.length === 4) setTimeout(submitPin, 160);
    });
    e.input.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); submitPin(); }
    });
    e.ok.addEventListener("click", submitPin);
    e.cancel.addEventListener("click", closePin);
    d.addEventListener("click", function (ev) { if (ev.target === d) closePin(); });
    // 电视遥控器数字键直接输入
    document.addEventListener("keydown", function (ev) {
      if (!isPinOpen()) return;
      if (/^\d$/.test(ev.key) && pinBuf.length < 4) {
        ev.preventDefault();
        pinBuf += ev.key;
        e.input.value = pinBuf;
        paintDots();
        if (pinBuf.length === 4) setTimeout(submitPin, 160);
      } else if (ev.key === "Backspace" || ev.key === "Delete") {
        ev.preventDefault();
        pinBuf = pinBuf.slice(0, -1);
        e.input.value = pinBuf;
        paintDots();
      }
    }, true);
  }
  function paintDots() {
    var dots = $("pinDots");
    if (!dots) return;
    var arr = dots.querySelectorAll("i");
    for (var i = 0; i < arr.length; i++) arr[i].classList.toggle("on", i < pinBuf.length);
  }
  function isPinOpen() { var m = $("pinModal"); return !!(m && !m.classList.contains("hidden")); }
  function pinLabel() {
    var e = pinEls();
    if (pinMode === "first") {
      e.title.textContent = "🔐 首次设置家长密码";
      e.desc.textContent = pinStage === 0 ? "请设置 4 位数字密码（孩子不能改设置）" : "再输一次，确认刚才的 4 位密码";
    } else if (pinMode === "change") {
      e.title.textContent = "🔑 修改家长密码";
      e.desc.textContent = ["请输入旧的 4 位密码", "请输入新的 4 位密码", "再输一次新密码确认"][pinStage] || "";
    } else {
      e.title.textContent = "🔒 家长验证";
      e.desc.textContent = "请输入 4 位家长密码，才能打开设置";
    }
    e.err.textContent = pinErr || "";
    e.input.value = "";
    pinBuf = "";
    paintDots();
  }
  function openPin(mode) {
    buildPinModal();
    pinMode = mode || (P && P.hasPin && P.hasPin() ? "verify" : "first");
    pinStage = 0; pinNew = ""; pinErr = "";
    pinLabel();
    $("pinModal").classList.remove("hidden");
    setTimeout(function () { var i = $("pinInput"); if (i) { try { i.focus(); } catch (e) {} } }, 60);
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
  }
  function closePin() {
    var m = $("pinModal");
    if (m) m.classList.add("hidden");
    pinBuf = ""; pinErr = "";
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
  }
  function submitPin() {
    if (pinBuf.length !== 4) { pinErr = "请输入完整的 4 位数字哦"; pinLabel(); return; }
    var v = pinBuf;
    if (pinMode === "first") {
      if (pinStage === 0) { pinNew = v; pinStage = 1; pinErr = ""; pinLabel(); return; }
      if (v !== pinNew) { pinErr = "两次输入不一样，请重新设置"; pinStage = 0; pinNew = ""; pinLabel(); return; }
      var r = P.setPin(v);
      if (!r.ok) { pinErr = r.msg; pinLabel(); return; }
      closePin();
      openSettingsAfterPin();
      return;
    }
    if (pinMode === "change") {
      if (pinStage === 0) {
        if (!P.verifyPin(v)) { pinErr = "旧密码不对哦"; pinLabel(); return; }
        pinOld = v; pinStage = 1; pinErr = ""; pinLabel(); return;
      }
      if (pinStage === 1) { pinNew = v; pinStage = 2; pinErr = ""; pinLabel(); return; }
      if (v !== pinNew) { pinErr = "两次输入不一样，请重来"; pinStage = 1; pinNew = ""; pinLabel(); return; }
      var c = P.changePin(pinOld, v);
      if (!c.ok) { pinErr = c.msg; pinStage = 0; pinOld = ""; pinLabel(); return; }
      closePin();
      toast("家长密码已修改");
      return;
    }
    if (!P.verifyPin(v)) { pinErr = "密码不对，再试一次"; pinLabel(); return; }
    closePin();
    openSettingsAfterPin();
  }
  function openSettingsAfterPin() {
    if (window.__openSettingsUnlocked) window.__openSettingsUnlocked();
    else {
      var m = $("settingsModal");
      if (m) m.classList.remove("hidden");
    }
    refresh();
  }
  // 打开设置：先过 PIN 门禁
  function openSettings() {
    if (!P || !P.hasPin || !P.hasPin()) { openPin("first"); return; }
    openPin("verify");
  }

  function ensureNodes() {
    // 首页进度提示
    var home = document.querySelector("#home-screen .home-card");
    if (home && !$("gateHomeTip")) {
      var tip = document.createElement("p");
      tip.id = "gateHomeTip";
      tip.className = "gate-home-tip";
      var tag = home.querySelector(".version-tag");
      home.insertBefore(tip, tag || null);
    }
    // TV 首页进度提示
    var wrap = document.querySelector(".tv-home-util");
    if (wrap && !$("tvGateTip")) {
      var t = document.createElement("p");
      t.id = "tvGateTip";
      t.className = "tv-gate-tip";
      wrap.parentNode.insertBefore(t, wrap.nextSibling);
    }
    ["tvGoVideo", "tvGoGame"].forEach(function (id) {
      var btn = $(id);
      if (btn && !btn.querySelector("small")) {
        var sm = document.createElement("small");
        sm.className = "tv-util-sub";
        btn.appendChild(sm);
      }
    });
  }
  function init() {
    ensureNodes();
    refresh();
    setInterval(tick, 30000);
    setInterval(refresh, 2000);
    document.addEventListener("visibilitychange", refresh);
  }

  window.ParentGate = {
    init: init, refresh: refresh, onScreenChange: onScreenChange, onRight: onRight,
    enter: enter, gateMessage: gateMessage, toast: toast,
    openSettings: openSettings, openPin: openPin, closePin: closePin, isPinOpen: isPinOpen,
    maybeCheer: maybeCheer, cheerText: cheerText, CHEERS: CHEERS,
    tick: tick, isLearningNow: isLearningNow
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
