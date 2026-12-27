/* =========================================================
   家长控制门禁（v2.29）
   1) 4 位数字 PIN 保护整个设置弹窗（哈希存储，首次设置 / 验证 / 修改）；电视端自带遥控器数字键盘
   2) 学习解锁门槛：学习活跃时长 或 累计答对题数，满足任一即解锁一次奖励机会
   3) 达标后自动弹出视频/游戏选择页；仅在点击「自动存储额度」时存入存钱罐（下次时长 +5 分钟/份）
   4) 未达标、存储成功、时长用完等场景统一用语音 + 提示弹窗反馈
   5) 答题界面「奖励进度条」+ 首页/TV 首页提示
   6) 奖励音效穿插 ≥24 种俏皮话术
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
  var cheerTimer = null, cheerToken = 0;
  function cancelCheer() {
    cheerToken++;
    if (cheerTimer) { clearTimeout(cheerTimer); cheerTimer = null; }
  }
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
    cancelCheer();
    var token = cheerToken;
    cheerTimer = setTimeout(function () {
      cheerTimer = null;
      if (token !== cheerToken) return;
      if (!window.speak || !soundEnabled()) return;
      if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) return;
      if (!isLearningNow()) return;
      if (window.isAnswerVoiceBusy && window.isAnswerVoiceBusy()) return;
      try { window.speak(text); } catch (e) {}
    }, 1350);
  }

  // ---------- 学习活跃时长：30 秒心跳，仅学习界面前台累加 ----------
  var LEARN_SCREENS = ["list", "reader", "quiz", "review", "wrongBook", "mixed", "mixed-result", "math", "english", "general", "adventure", "math-adventure"];
  var QUIZ_SCREENS = ["quiz", "math", "english", "general", "mixed"];
  function activeScreen() {
    var el = document.querySelector(".screen.active");
    if (!el) return "";
    return String(el.id || "").replace(/-screen$/, "");
  }
  function isLearningNow() {
    if (document.hidden || document.visibilityState === "hidden") return false;
    if ($("pinModal") && !$("pinModal").classList.contains("hidden")) return false;
    if ($("gateRewardModal") && !$("gateRewardModal").classList.contains("hidden")) return false;
    if ($("gateNoticeModal") && !$("gateNoticeModal").classList.contains("hidden")) return false;
    if ($("reward-screen") && $("reward-screen").classList.contains("active")) return false;
    if ($("settingsModal") && !$("settingsModal").classList.contains("hidden")) return false;
    if (window.CardCollection && window.CardCollection.isOpen && window.CardCollection.isOpen()) return false;
    if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) return false;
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
      '<button id="gatePgToggle" type="button" class="gate-pg-toggle" aria-expanded="false" aria-controls="gatePgDetails">' +
        '<span class="gate-pg-badge">🎁 奖励进度</span>' +
        '<span id="gatePgSummary" class="gate-pg-summary"></span>' +
        '<span class="gate-pg-caret" aria-hidden="true">▾</span>' +
      '</button>' +
      '<div id="gatePgDetails" class="gate-pg-details">' +
        '<p id="gatePgHint" class="gate-pg-hint"></p>' +
        '<div class="gate-pg-row"><span class="gate-pg-label">📖 学习</span><span class="gate-pg-track"><i id="gatePgStudy"></i></span><b id="gatePgStudyTxt"></b></div>' +
        '<div class="gate-pg-row"><span class="gate-pg-label">✅ 答对</span><span class="gate-pg-track"><i id="gatePgRight"></i></span><b id="gatePgRightTxt"></b></div>' +
      '</div>';
    var toggle = box.querySelector("#gatePgToggle");
    if (toggle) toggle.addEventListener("click", function () {
      var open = box.classList.toggle("expanded");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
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
  function bankSummary(st) {
    if (!st || !st.banked) return "";
    return "🎁 存钱罐已有 " + st.banked + " 份奖励（下次视频/游戏时长 +" + (st.banked * st.bankBonusMin) + " 分钟）";
  }
  function refresh() {
    if (!P || !P.gateStatus) return;
    ensureNodes();
    var st = P.gateStatus();
    var name = activeScreen();
    mountBox(QUIZ_SCREENS.indexOf(name) >= 0 ? name : "");
    setTxt("gatePgHint", st.active ? (st.unlocked ? "奖励到账！请选择视频/游戏，或点击「自动存储额度」" : st.msg) : "认真学习就有奖励哦");
    var a = $("gatePgStudy"), b = $("gatePgRight");
    if (a) a.style.width = pct(st.studyPct);
    if (b) b.style.width = pct(st.rightPct);
    setTxt("gatePgStudyTxt", st.studyMin <= 0 ? "未设时长" : (Math.floor(st.studySec / 60) + "/" + st.studyMin + " 分"));
    setTxt("gatePgRightTxt", st.rightCount + "/" + st.rightGoal + " 题");
    if (box) {
      var unlockedNow = !!(st.active && st.unlocked);
      var wasUnlocked = box.classList.contains("gate-unlocked");
      box.classList.toggle("gate-unlocked", unlockedNow);
      // 仅在「刚达标」时自动展开一次；平时保持紧凑徽章，用户点击才展开
      if (unlockedNow && !wasUnlocked) box.classList.add("expanded");
      var sum = $("gatePgSummary");
      if (sum) {
        var sTxt = st.studyMin <= 0 ? "" : ("学习 " + Math.floor(st.studySec / 60) + "/" + st.studyMin + " 分");
        var rTxt = "答对 " + st.rightCount + "/" + st.rightGoal + " 题";
        sum.textContent = !st.active ? "未开启门槛" : (unlockedNow ? "🎉 奖励已到账" : (sTxt ? sTxt + " · " + rTxt : rTxt));
      }
      var tg = $("gatePgToggle");
      if (tg) tg.setAttribute("aria-expanded", box.classList.contains("expanded") ? "true" : "false");
    }
    // 首页进度提示
    var home = $("gateHomeTip");
    if (home) {
      var homeTxt = st.active ? (st.unlocked ? "🎁 奖励已解锁，快选择视频/游戏，或点击「自动存储额度」" : "👨‍👩‍👧 " + st.msg) : "";
      var bs = bankSummary(st);
      if (bs && st.active) homeTxt += (homeTxt ? " · " : "") + bs;
      home.textContent = homeTxt;
    }
    // TV 首页提示（不再提供直接进入视频/游戏的按钮，达标后由弹窗选择）
    var tvStat = $("tvGateTip");
    if (tvStat) {
      var tvTxt = st.active ? (st.unlocked ? "🎁 奖励已解锁，快选择视频/游戏，或点击「自动存储额度」" : "👨‍👩‍👧 " + st.msg) : "";
      var bs2 = bankSummary(st);
      if (bs2) tvTxt += (tvTxt ? " · " : "") + bs2;
      tvStat.textContent = tvTxt;
    }
    maybeAutoOffer();
  }
  function onScreenChange(name) { mountBox(QUIZ_SCREENS.indexOf(name) >= 0 ? name : ""); refresh(); }
  function onRight() {
    if (P && P.addRewardRight) P.addRewardRight(1);
    // 延后一帧刷新：先让小朋友表扬弹窗同步打开，避免奖励选择页与表扬弹窗叠在一起
    setTimeout(function () { refresh(); }, 0);
  }

  // ---------- v2.29 奖励确认弹窗：立即使用 / 存起来以后用 ----------
  var rewardPromptOpen = false;
  var rewardPromptCbs = { now: null, save: null };
  function rewardEls() {
    return {
      modal: $("gateRewardModal"), title: $("gateRewardTitle"), desc: $("gateRewardDesc"),
      bank: $("gateRewardBank"), now: $("gateRewardNow"), save: $("gateRewardSave"), tip: $("gateRewardTip"), emoji: $("gateRewardEmoji")
    };
  }
  function buildRewardDialog() {
    if ($("gateRewardModal")) return;
    var d = document.createElement("div");
    d.id = "gateRewardModal";
    d.className = "modal gate-reward-modal hidden";
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-modal", "true");
    d.setAttribute("aria-labelledby", "gateRewardTitle");
    d.innerHTML =
      '<div class="modal-card gate-reward-card">' +
      '<div id="gateRewardEmoji" class="gate-reward-emoji">🎁</div>' +
      '<h3 id="gateRewardTitle">奖励到账啦！</h3>' +
      '<p id="gateRewardDesc" class="gate-reward-desc"></p>' +
      '<div id="gateRewardBank" class="gate-reward-bank"></div>' +
      '<div class="gate-reward-actions">' +
      '<button id="gateRewardNow" class="big-btn small" type="button">🎬 立即使用</button>' +
      '<button id="gateRewardSave" class="small-btn" type="button">📦 自动存储额度</button>' +
      '</div>' +
      '<p id="gateRewardTip" class="field-tip">只有点击「自动存储额度」才会存入存钱罐；下次进入视频或游戏时，本次可用时长 +5 分钟/份（可累计，跨天保留）。</p>' +
      '</div>';
    document.body.appendChild(d);
    $("gateRewardNow").addEventListener("click", useRewardNow);
    $("gateRewardSave").addEventListener("click", saveRewardForLater);
  }
  function speakGateText(text) {
    if (!text || !soundEnabled() || !window.speak) return;
    try { window.speak(text); } catch (e) {}
  }
  function showRewardDialog(opts) {
    ensureNodes();
    buildRewardDialog();
    opts = opts || {};
    var st = P.gateStatus();
    var e = rewardEls();
    rewardPromptCbs.now = typeof opts.onNow === "function" ? opts.onNow : null;
    rewardPromptCbs.save = typeof opts.onSave === "function" ? opts.onSave : null;
    e.title.textContent = opts.title || "奖励到账啦！";
    if (e.emoji) e.emoji.textContent = opts.emoji || (/临时放行/.test(e.title.textContent) ? "🎫" : "🎁");
    e.desc.textContent = opts.reason || "学习达标啦，获得 1 次奖励机会！";
    if (e.bank) e.bank.textContent = st.banked > 0
      ? "🎁 奖励存钱罐：已存 " + st.banked + " 份 · 下次视频/游戏可用时长 +" + st.bankBonusMin + " 分钟/份"
      : "🎁 奖励存钱罐：暂无（点击「自动存储额度」可留到下次用）";
    var canSave = opts.canSave !== false;
    if (e.save) e.save.classList.toggle("hidden", !canSave);
    if (e.tip) e.tip.textContent = canSave
      ? "选「立即使用」会进入视频/游戏选择页；只有点击「自动存储额度」才会存储，下次进入视频/游戏时可用时长 +" + st.bankBonusMin + " 分钟/份（可累计，跨天保留）。"
      : "本次为家长临时放行，仅限这一次使用，不能存储额度。";
    e.modal.classList.remove("hidden");
    rewardPromptOpen = true;
    if (opts.speak !== false) speakGateText(e.title.textContent + "。" + e.desc.textContent);
    setTimeout(function () {
      var first = $("gateRewardNow") || $("gateRewardModal");
      if (first) { try { first.focus(); } catch (err) {} }
    }, 50);
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
  }
  function closeRewardDialog() {
    var m = $("gateRewardModal");
    if (m) m.classList.add("hidden");
    rewardPromptOpen = false;
  }
  function useRewardNow() {
    if (!rewardPromptOpen) return;
    var cb = rewardPromptCbs.now;
    rewardPromptCbs.now = null; rewardPromptCbs.save = null;
    closeRewardDialog();
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
    if (cb) { try { cb(); } catch (e) {} }
    else if (window.__showRewardChoice) { try { window.__showRewardChoice(); } catch (e) {} }
  }
  function saveRewardForLater() {
    if (!rewardPromptOpen) return;
    if (!P || !P.bankGate) { notice("暂时不能存储额度哦", { title: "存储额度失败", emoji: "📦" }); return; }
    var r = P.bankGate();
    if (!r || !r.ok) { notice((r && r.msg) || "暂时不能存储额度哦", { title: "存储额度未成功", emoji: "📦" }); return; }
    var cb = rewardPromptCbs.save;
    rewardPromptCbs.now = null; rewardPromptCbs.save = null;
    closeRewardDialog();
    notice("已自动存储额度 1 份，当前共 " + r.banked + " 份；下次进入视频或游戏时，可用时长 +" + r.bonusMin + " 分钟/份。", { title: "自动存储额度成功", emoji: "📦" });
    if (cb) { try { cb(); } catch (e) {} }
    refresh();
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
  }
  function anyVisible(ids) {
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el && !el.classList.contains("hidden")) return true;
    }
    return false;
  }
  // 仅 PIN / 设置弹窗与四六级成人模块会暂缓奖励自动弹出；其余场景奖励选择页均为最高优先级
  function isBlockingForRewardPopup() {
    if ($("reward-screen") && $("reward-screen").classList.contains("active")) return true;
    if (anyVisible(["pinModal", "settingsModal"])) return true;
    if (activeScreen() === "cet46") return true;
    return false;
  }
  // 防止残留标记导致奖励选择页永远不再弹出：标记为 true 但对应界面并不可见时自动复位
  function syncRewardPromptFlag() {
    if (!rewardPromptOpen) return;
    var onReward = !!($("reward-screen") && $("reward-screen").classList.contains("active"));
    if (!onReward && !isRewardDialogOpen()) rewardPromptOpen = false;
  }
  function hasPendingReward() {
    var st = P && P.gateStatus ? P.gateStatus() : null;
    return !!(st && st.active && (st.progressUnlocked || st.tempPass > 0));
  }
  // 奖励选择页最高优先级：清理小朋友表扬弹窗/语音、鼓励语音、字符弹窗、提示弹窗、卡片弹窗
  function clearCompetingForReward() {
    try { if (window.KidReward && window.KidReward.cancel) window.KidReward.cancel(); } catch (e0) {}
    try { cancelCheer(); } catch (e1) {}
    try { if (window.stopSpeaking) window.stopSpeaking(); } catch (e2) {}
    try { if (window.stopEncouragementAudio) window.stopEncouragementAudio(); } catch (e3) {}
    try { if (window.CardCollection && window.CardCollection.dismissForReward) window.CardCollection.dismissForReward(); } catch (e4) {}
    var ids = ["popupCharScreen", "mathCharModal", "englishWordModal", "generalCharModal"];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (el && !el.classList.contains("hidden")) el.classList.add("hidden");
    }
    if (isNoticeOpen()) { try { closeNotice(); } catch (e5) {} }
  }
  function maybeAutoOffer() {
    syncRewardPromptFlag();
    if (rewardPromptOpen) return;
    if (!P || !P.gateStatus) return;
    var st = P.gateStatus();
    if (!st.active) return;
    if (!hasPendingReward()) return;
    if (isBlockingForRewardPopup()) return;
    var title, reason, canSave = !!st.progressUnlocked;
    if (st.progressUnlocked) {
      var bits = [];
      if (st.studyDone) bits.push("学习满 " + st.studyMin + " 分钟");
      if (st.rightDone) bits.push("累计答对 " + st.rightCount + " 题");
      title = "奖励到账啦！";
      reason = (bits.length ? "太棒啦！" + bits.join("、") + "，" : "太棒啦！") + "获得 1 次奖励机会！";
    } else {
      title = "家长临时放行一次";
      reason = "家长已临时放行一次，本次可以直接使用奖励～";
    }
    // 达标后立即抢占所有非必要弹窗，自动弹出「视频 / 游戏」选择页；冒险岛关卡会被暂停并在奖励结束后恢复
    clearCompetingForReward();
    rewardPromptOpen = true;
    var opened = false;
    if (typeof window.__openGateRewardChoice === "function") {
      try { opened = window.__openGateRewardChoice({ title: title, reason: reason, canSave: canSave, temp: !st.progressUnlocked }) !== false; }
      catch (e) { opened = false; }
    }
    if (!opened) {
      rewardPromptOpen = false;
      showRewardDialog({ title: title, reason: reason, canSave: canSave });
      return;
    }
    speakGateText(st.progressUnlocked
      ? "太棒啦！学习达标啦，获得一次奖励机会，快选择视频或者游戏，也可以点击自动存储额度存起来以后用！"
      : "家长已临时放行一次，快选择视频或者游戏吧！");
  }
  function saveQuotaFromReward() {
    if (!P || !P.bankGate) {
      notice("暂时不能存储额度哦", { title: "存储额度失败", emoji: "📦" });
      return { ok: false, msg: "暂时不能存储额度哦" };
    }
    var r;
    try { r = P.bankGate(); }
    catch (e) { r = { ok: false, msg: "暂时不能存储额度哦" }; }
    if (!r || !r.ok) {
      notice((r && r.msg) || "暂时不能存储额度哦", { title: "存储额度未成功", emoji: "📦" });
      return { ok: false, msg: r && r.msg };
    }
    rewardPromptOpen = false;
    notice("已自动存储额度 1 份，当前共 " + r.banked + " 份；下次进入视频或游戏时，可用时长 +" + r.bonusMin + " 分钟/份。", { title: "自动存储额度成功", emoji: "📦" });
    refresh();
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
    return { ok: true, banked: r.banked, bonusMin: r.bonusMin };
  }
  function offerReward(reason, opts) {
    ensureNodes();
    opts = opts || {};
    if (!P || !P.gateStatus) {
      if (window.__showRewardChoice) { window.__showRewardChoice(); return true; }
      return false;
    }
    var st = P.gateStatus();
    if (st.active && !st.unlocked) { notice(st.msg, { title: "奖励还没解锁", emoji: "📚" }); return false; }
    var canSave = !(opts.canSave === false);
    if (st.active && st.tempPass > 0 && !st.progressUnlocked) canSave = false;
    var isTemp = st.active && st.tempPass > 0 && !st.progressUnlocked;
    showRewardDialog({
      title: opts.title || (isTemp ? "家长临时放行一次" : "奖励到账啦！"),
      reason: reason || opts.reason || (isTemp ? "家长已临时放行一次，本次可以直接使用奖励～" : "学习达标啦，获得 1 次奖励机会！"),
      canSave: canSave,
      onNow: opts.onNow,
      onSave: opts.onSave
    });
    return true;
  }
  function isRewardDialogOpen() { var m = $("gateRewardModal"); return !!(m && !m.classList.contains("hidden")); }
  function isBusy() {
    if (rewardPromptOpen) return true;
    if (hasPendingReward()) return true;
    try { if (window.CardCollection && window.CardCollection.isOpen && window.CardCollection.isOpen()) return true; } catch (e) {}
    return false;
  }

  // ---------- 统一语音提示弹窗（未达标、存储成功、时长用完等）----------
  var noticeOpen = false;
  function buildNoticeModal() {
    if ($("gateNoticeModal")) return;
    var d = document.createElement("div");
    d.id = "gateNoticeModal";
    d.className = "modal gate-notice-modal hidden";
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-modal", "true");
    d.setAttribute("aria-labelledby", "gateNoticeTitle");
    d.innerHTML =
      '<div class="modal-card gate-notice-card">' +
      '<div id="gateNoticeEmoji" class="gate-reward-emoji">🔔</div>' +
      '<h3 id="gateNoticeTitle">提示</h3>' +
      '<p id="gateNoticeMsg" class="gate-notice-msg"></p>' +
      '<div class="gate-reward-actions"><button id="gateNoticeOk" class="big-btn small" type="button">知道啦</button></div>' +
      '</div>';
    document.body.appendChild(d);
    $("gateNoticeOk").addEventListener("click", closeNotice);
  }
  function isNoticeOpen() { var m = $("gateNoticeModal"); return !!(m && !m.classList.contains("hidden")); }
  function closeNotice() {
    var m = $("gateNoticeModal");
    if (m) m.classList.add("hidden");
    noticeOpen = false;
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
    try { if (window.CardCollection && window.CardCollection.maybeShow) setTimeout(function () { window.CardCollection.maybeShow(); }, 260); } catch (e) {}
  }
  function notice(msg, opts) {
    ensureNodes();
    buildNoticeModal();
    opts = opts || {};
    var title = opts.title || "提示";
    $("gateNoticeTitle").textContent = title;
    var emo = $("gateNoticeEmoji");
    if (emo) emo.textContent = opts.emoji || "🔔";
    $("gateNoticeMsg").textContent = msg || "";
    $("gateNoticeModal").classList.remove("hidden");
    noticeOpen = true;
    setTimeout(function () {
      var b = $("gateNoticeOk");
      if (b) { try { b.focus(); } catch (e) {} }
    }, 50);
    if (opts.speak !== false) speakGateText(opts.speech || (title + "。" + (msg || "")));
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
    return true;
  }

  // ---------- 提示条（次要场景的轻量提示）----------
  var toastTimer = null;
  function toast(msg, opts) {
    opts = opts || {};
    var el = $("gateToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "gateToast";
      el.className = "gate-toast hidden";
      document.body.appendChild(el);
    }
    var icon = opts.icon === undefined ? "🔒 " : opts.icon;
    el.textContent = icon + msg;
    el.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add("hidden"); }, 3600);
    if (opts.speak !== false) { try { if (window.speak) window.speak(msg); } catch (e) {} }
  }

  // ---------- 门禁：进入视频 / 游戏即消耗一次许可 ----------
  function enter(kind) {
    if (!P || !P.consumeGate) return true;
    var ok = P.consumeGate(kind);
    if (ok) rewardPromptOpen = false;
    refresh();
    if (!ok) {
      var st = P.gateStatus();
      notice(st.msg, { title: "奖励还没解锁", emoji: "📚" });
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
    var keys = "";
    for (var n = 1; n <= 9; n++) keys += '<button id="pinKey' + n + '" class="pin-key" type="button" data-key="' + n + '">' + n + '</button>';
    keys += '<button id="pinKeyClear" class="pin-key fn" type="button" data-key="clear">清除</button>' +
      '<button id="pinKey0" class="pin-key" type="button" data-key="0">0</button>' +
      '<button id="pinKeyDel" class="pin-key fn" type="button" data-key="del">⌫</button>';
    d.innerHTML =
      '<div class="modal-card pin-card">' +
      '<h3 id="pinTitle">🔒 家长验证</h3>' +
      '<p id="pinDesc" class="pin-desc">请输入 4 位家长密码</p>' +
      '<div id="pinDots" class="pin-dots"><i></i><i></i><i></i><i></i></div>' +
      '<input id="pinInput" class="pin-input" type="text" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="4 位数字" aria-label="4 位数字密码" />' +
      '<div id="pinKeypad" class="pin-keypad" role="group" aria-label="数字键盘">' + keys + '</div>' +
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
    // 电视端屏幕数字键盘（遥控器方向键 + OK 操作，不依赖系统输入法）
    var kp = $("pinKeypad");
    if (kp) kp.addEventListener("click", function (ev) {
      var b = ev.target;
      while (b && b !== kp && !(b.classList && b.classList.contains("pin-key"))) b = b.parentNode;
      if (!b || b === kp) return;
      var k = b.getAttribute("data-key") || "";
      if (/^\d$/.test(k)) pinAppend(k);
      else if (k === "del") pinDelete();
      else if (k === "clear") pinReset();
      if (window.__tvRefreshSoon) window.__tvRefreshSoon(30);
    });
    // 电视遥控器数字键直接输入
    document.addEventListener("keydown", function (ev) {
      if (!isPinOpen()) return;
      // 方向键 / 确认键由 tv-mode.js 的键盘导航处理，这里只处理数字与删除
      if (/^\d$/.test(ev.key)) {
        ev.preventDefault();
        pinAppend(ev.key);
      } else if (ev.key === "Backspace" || ev.key === "Delete") {
        ev.preventDefault();
        pinDelete();
      }
    }, true);
  }
  function pinSetValue(v) {
    pinBuf = String(v || "").replace(/\D/g, "").slice(0, 4);
    var e = pinEls();
    if (e.input) e.input.value = pinBuf;
    paintDots();
    if (pinBuf.length === 4) setTimeout(submitPin, 160);
  }
  function pinAppend(d) {
    if (pinBuf.length >= 4) return;
    pinSetValue(pinBuf + d);
  }
  function pinDelete() {
    var e = pinEls();
    if (e.input) e.input.value = "";
    pinBuf = pinBuf.slice(0, -1);
    paintDots();
  }
  function pinReset() {
    var e = pinEls();
    if (e.input) e.input.value = "";
    pinBuf = "";
    paintDots();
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
      e.title.textContent = pinStage === 0 ? "设置家长密码 · 1/2" : "确认家长密码 · 2/2";
      e.desc.textContent = pinStage === 0 ? "设置 4 位数字密码，保护学习设置和家长控制" : "请再输入一次刚才的 4 位数字";
    } else if (pinMode === "change") {
      e.title.textContent = "修改家长密码";
      e.desc.textContent = ["请输入旧的 4 位密码", "请输入新的 4 位密码", "再输一次新密码确认"][pinStage] || "";
    } else {
      e.title.textContent = "家长验证";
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
    setTimeout(function () {
      var target = window.__TV_EDITION__ ? $("pinKey1") : $("pinInput");
      if (target) { try { target.focus(); } catch (e) {} }
    }, 60);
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
    offerReward: offerReward, isOpen: isRewardDialogOpen, isBusy: isBusy,
    notice: notice, closeNotice: closeNotice, isNoticeOpen: isNoticeOpen,
    hasPendingReward: hasPendingReward, saveQuotaFromReward: saveQuotaFromReward,
    openSettings: openSettings, openPin: openPin, closePin: closePin, isPinOpen: isPinOpen,
    maybeCheer: maybeCheer, cancelCheer: cancelCheer, cheerText: cheerText, CHEERS: CHEERS,
    tick: tick, isLearningNow: isLearningNow
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
