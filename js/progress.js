/* =========================================================
   学习进度与复习策略 + 奖励进度 + 媒体/游戏进度保存
   ========================================================= */
(function () {
  "use strict";

  var KEY = "shizi_progress_v2";
  var REWARD_KEY = "shizi_reward_v2";
  var PARENT_KEY = "shizi_parent_control_v1";
  var WRONG_KEY = "shizi_wrongbook_v1";
  var wrongBook = {};  // { 题目key: {subject, stem, wrongTimes, last} }
  var data = {};       // { 字: {clicks, wrong, right, last} }
  var reward = null;   // 奖励进度状态
  var parentCtl = null; // 家长控制：每日视频/游戏时长限制与今日已用

  var W_WRONG = 25, W_CLICK = 5, W_RIGHT = 8;
  var DECAY_DAYS = 3;
  var REVIEW_THRESHOLD = 60;
  var REWARD_GOAL = 20; // 累计答对 20 个触发奖励

  function load() {
    try { var r = localStorage.getItem(KEY); if (r) data = JSON.parse(r) || {}; } catch (e) { data = {}; }
    try { var rr = localStorage.getItem(REWARD_KEY); if (rr) reward = JSON.parse(rr); } catch (e) { reward = null; }
    if (!reward) reward = { pending: false, totalRight: 0, video: {}, game: {}, watched: {}, lastRound: 0 };
    if (!reward.watched) reward.watched = {};
    try { var pr = localStorage.getItem(PARENT_KEY); if (pr) parentCtl = JSON.parse(pr); } catch (e) { parentCtl = null; }
    parentCtl = normalizeParent(parentCtl);
    saveParent(); // 规格化（含跨天清零）后立即落盘，避免旧数据残留
    try { var wb = localStorage.getItem(WRONG_KEY); if (wb) wrongBook = JSON.parse(wb) || {}; } catch (e) { wrongBook = {}; }
  }
  function saveWrongBook() { try { localStorage.setItem(WRONG_KEY, JSON.stringify(wrongBook)); } catch (e) {} }

  // ---------- 全局错题本 ----------
  function recordWrongQuestion(key, subject, stemText) {
    if (!wrongBook[key]) wrongBook[key] = { subject: subject, stem: stemText || key, wrongTimes: 0, last: 0 };
    wrongBook[key].wrongTimes++;
    wrongBook[key].last = Date.now();
    wrongBook[key].subject = subject;
    wrongBook[key].stem = stemText || wrongBook[key].stem;
    saveWrongBook();
  }
  function clearWrongQuestion(key) { if (wrongBook[key]) { delete wrongBook[key]; saveWrongBook(); } }
  function getWrongBook() {
    return Object.keys(wrongBook).map(function (k) {
      return { key: k, subject: wrongBook[k].subject, stem: wrongBook[k].stem,
               wrongTimes: wrongBook[k].wrongTimes, last: wrongBook[k].last };
    }).sort(function (a, b) { return b.wrongTimes - a.wrongTimes || b.last - a.last; });
  }
  function wrongBookCount() { return Object.keys(wrongBook).length; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
  }
  function saveReward() {
    try { localStorage.setItem(REWARD_KEY, JSON.stringify(reward)); } catch (e) {}
  }
  function get(ch) {
    if (!data[ch]) data[ch] = { clicks: 0, wrong: 0, right: 0, last: 0 };
    return data[ch];
  }

  function recordClick(ch) {
    var d = get(ch); d.clicks++; d.last = Date.now(); d.review = 1; // 点击过的字标记为常复习（答对且及格后清除）
    save();
  }
  function recordRight(ch, opts) {
    var d = get(ch); d.right++; d.last = Date.now();
    // 答对且掌握度达到及格线后，清除“常复习”标记，复习池才能收敛
    if (d.review && mastery(ch) >= REVIEW_THRESHOLD) delete d.review;
    save();
    // 累计答对计数（用于满20奖励）；发音小测验可传 noReward 跳过奖励计数
    if (!(opts && opts.noReward)) {
      reward.totalRight++;
      saveReward();
      addRewardRight(1);   // v2.28 家长门槛：四科统一累计答对题数
    }
  }
  function recordWrong(ch) { var d = get(ch); d.wrong++; d.last = Date.now(); d.review = 1; save(); } // 答错必进复习池，答对且达到及格线后才清除

  function mastery(ch) {
    var d = data[ch];
    if (!d || (!d.right && !d.wrong && !d.clicks)) return 0;
    var score = 100 - d.wrong * W_WRONG - d.clicks * W_CLICK + d.right * W_RIGHT;
    score = Math.max(0, Math.min(100, score));
    if (d.last) {
      var days = (Date.now() - d.last) / 86400000;
      if (days > DECAY_DAYS) score = score * Math.max(0.5, 1 - (days - DECAY_DAYS) * 0.08);
    }
    return Math.round(score);
  }

  function reviewPool(limit) {
    var arr = [];
    Object.keys(data).forEach(function (ch) {
      var d = data[ch];
      if (!d.right && !d.wrong && !d.clicks) return;
      var m = mastery(ch);
      if (m < REVIEW_THRESHOLD || d.review) arr.push({ ch: ch, score: m, wrong: d.wrong, clicks: d.clicks, right: d.right });
    });
    arr.sort(function (a, b) {
      if (a.score === b.score) return b.wrong - a.wrong;
      return a.score - b.score;
    });
    return limit ? arr.slice(0, limit) : arr;
  }

  function stats() {
    var learned = 0, totalWrong = 0, totalRight = 0, mastered = 0;
    Object.keys(data).forEach(function (ch) {
      var d = data[ch];
      if (d.right || d.wrong || d.clicks) {
        learned++; totalWrong += d.wrong; totalRight += d.right;
        if (mastery(ch) >= 80) mastered++;
      }
    });
    return {
      learned: learned, wrong: totalWrong, right: totalRight, mastered: mastered,
      reviewCount: reviewPool().length,
      rewardRight: reward.totalRight, rewardGoal: REWARD_GOAL
    };
  }

  // ---------- 奖励进度 ----------
  function markRewardPending() { reward.pending = true; saveReward(); }
  function clearRewardPending() { reward.pending = false; saveReward(); }
  function isRewardPending() { return !!reward.pending; }
  function rewardProgress() { return { right: reward.totalRight, goal: REWARD_GOAL }; }
  function resetRewardCounter() { reward.totalRight = 0; saveReward(); }

  // ---------- 视频进度（按视频URL记录）----------
  function saveVideoProgress(url, time, duration) {
    reward.video[url] = { time: time, duration: duration, updated: Date.now() };
    saveReward();
  }
  function getVideoProgress(url) {
    var v = reward.video[url];
    if (!v) return null;
    // 超过7天的进度作废（避免过期）
    if (Date.now() - (v.updated || 0) > 7 * 86400000) { delete reward.video[url]; saveReward(); return null; }
    return v;
  }

  // ---------- 已看完的视频（不再重复播放）----------
  function markWatched(url) {
    reward.watched[url] = Date.now();
    saveReward();
  }
  function isWatched(url) { return !!reward.watched[url]; }
  function watchedCount() { return Object.keys(reward.watched).length; }
  function resetWatched() { reward.watched = {}; saveReward(); }

  // ---------- 游戏进度（按游戏ID记录）----------
  function saveGameProgress(gameId, state) {
    reward.game[gameId] = { state: state, updated: Date.now() };
    saveReward();
  }
  function getGameProgress(gameId) {
    var g = reward.game[gameId];
    if (!g) return null;
    if (Date.now() - (g.updated || 0) > 30 * 86400000) { delete reward.game[gameId]; saveReward(); return null; }
    return g.state;
  }

  function reset() {
    data = {}; reward = { pending: false, totalRight: 0, video: {}, game: {}, watched: {}, lastRound: 0 };
    save(); saveReward();
    try {
      localStorage.removeItem("shizi_math_answered_v1");
      localStorage.removeItem("shizi_english_v1");
      localStorage.removeItem("shizi_general_answered_v1");
      localStorage.removeItem("shizi_adventure_v1");
      localStorage.removeItem("shizi_math_adventure_v1");
      localStorage.removeItem("shizi_card_collection_v1");
    } catch (e) {}
    try { if (window.CardCollection && window.CardCollection.reset) window.CardCollection.reset(); } catch (e) {}
  }

  // ---------- 家长控制：每日视频 / 游戏时长 ----------
  function p2(n) { return n < 10 ? "0" + n : "" + n; }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
  }
  function clampMin(v, fallback) {
    var n = parseInt(v, 10);
    if (isNaN(n)) n = fallback;
    return Math.max(0, Math.min(180, n));
  }
  var BANK_BONUS_MIN = 5; // v2.29：每存下 1 份奖励，下次视频/游戏可用时长 +5 分钟
  var BANK_MAX = 9;
  function defaultParent() {
    return {
      enabled: false, videoMin: 20, gameMin: 20, date: todayKey(), videoSec: 0, gameSec: 0,
      // v2.28 家长控制：PIN + 学习解锁门槛
      pinHash: "", pinSalt: "", gateEnabled: false, studyMin: 15, rightGoal: 20,
      studySec: 0, rightCount: 0, lastConsumeAt: 0, tempPass: 0,
      // v2.29：存起来的奖励 + 当天已生效的加时
      banked: 0, bonusVideoSec: 0, bonusGameSec: 0
    };
  }
  function normalizeParent(obj) {
    var def = defaultParent();
    if (!obj || typeof obj !== "object") return def;
    var out = {
      enabled: !!obj.enabled,
      videoMin: clampMin(obj.videoMin, 20),
      gameMin: clampMin(obj.gameMin, 20),
      date: typeof obj.date === "string" && obj.date ? obj.date : todayKey(),
      videoSec: Math.max(0, parseInt(obj.videoSec, 10) || 0),
      gameSec: Math.max(0, parseInt(obj.gameSec, 10) || 0),
      pinHash: typeof obj.pinHash === "string" ? obj.pinHash : "",
      pinSalt: typeof obj.pinSalt === "string" ? obj.pinSalt : "",
      gateEnabled: obj.gateEnabled === undefined ? !!obj.pinHash : !!obj.gateEnabled,
      studyMin: obj.studyMin === undefined ? 15 : Math.max(0, Math.min(180, parseInt(obj.studyMin, 10) || 0)),
      rightGoal: Math.max(1, Math.min(200, parseInt(obj.rightGoal, 10) || 20)),
      studySec: Math.max(0, parseInt(obj.studySec, 10) || 0),
      rightCount: Math.max(0, parseInt(obj.rightCount, 10) || 0),
      lastConsumeAt: Math.max(0, parseInt(obj.lastConsumeAt, 10) || 0),
      tempPass: Math.max(0, Math.min(9, parseInt(obj.tempPass, 10) || 0)),
      banked: Math.max(0, Math.min(BANK_MAX, parseInt(obj.banked, 10) || 0)),
      bonusVideoSec: Math.max(0, Math.min(12 * 3600, parseInt(obj.bonusVideoSec, 10) || 0)),
      bonusGameSec: Math.max(0, Math.min(12 * 3600, parseInt(obj.bonusGameSec, 10) || 0))
    };
    // 跨天自动清零今日用量与解锁进度（每天 0 点重新累计）；存下的奖励保留
    if (out.date !== todayKey()) {
      out.date = todayKey();
      out.videoSec = 0;
      out.gameSec = 0;
      out.studySec = 0;
      out.rightCount = 0;
      out.tempPass = 0;
      out.bonusVideoSec = 0;
      out.bonusGameSec = 0;
    }
    return out;
  }
  function saveParent() {
    try { localStorage.setItem(PARENT_KEY, JSON.stringify(parentCtl)); } catch (e) {}
  }
  function getParentSettings() {
    parentCtl = normalizeParent(parentCtl);
    return { enabled: parentCtl.enabled, videoMin: parentCtl.videoMin, gameMin: parentCtl.gameMin };
  }
  function setParentSettings(s) {
    parentCtl = normalizeParent(parentCtl);
    parentCtl.enabled = !!(s && s.enabled);
    parentCtl.videoMin = clampMin(s && s.videoMin, 20);
    parentCtl.gameMin = clampMin(s && s.gameMin, 20);
    saveParent();
    return getParentSettings();
  }
  function getTodayUsage() {
    var before = parentCtl && parentCtl.date;
    parentCtl = normalizeParent(parentCtl);
    if (before !== parentCtl.date) saveParent();
    return { date: parentCtl.date, videoSec: parentCtl.videoSec, gameSec: parentCtl.gameSec };
  }
  function addUsage(kind, sec) {
    parentCtl = normalizeParent(parentCtl);
    sec = Number(sec) || 0;
    if (sec <= 0) return getTodayUsage();
    if (kind === "video") parentCtl.videoSec += sec;
    else if (kind === "game") parentCtl.gameSec += sec;
    saveParent();
    return getTodayUsage();
  }
  function getLimitSec(kind) {
    var s = getParentSettings();
    if (!s.enabled) return null;
    var m = kind === "video" ? s.videoMin : s.gameMin;
    if (m <= 0) return null;
    return m * 60;
  }
  function getRemainingSec(kind) {
    var lim = getLimitSec(kind);
    if (lim === null) return null;
    var u = getTodayUsage();
    var used = kind === "video" ? u.videoSec : u.gameSec;
    var c = freshParent();
    var applied = kind === "video" ? c.bonusVideoSec : c.bonusGameSec;
    // 存钱罐里的奖励会在下一次进入视频/游戏时转为当天加时；这里把下一份待用奖励也计入剩余额度，
    // 避免"已用完今日时长但存了奖励"时被误判为 0 分钟而无法进入。
    var pending = c.banked > 0 ? BANK_BONUS_MIN * 60 : 0;
    return Math.max(0, lim + applied + pending - used);
  }
  function isLimitReached(kind) {
    var r = getRemainingSec(kind);
    return r !== null && r <= 0;
  }
  function resetTodayUsage() {
    parentCtl = normalizeParent(parentCtl);
    parentCtl.date = todayKey();
    parentCtl.videoSec = 0;
    parentCtl.gameSec = 0;
    saveParent();
    return getTodayUsage();
  }

  // ---------- v2.28 家长 PIN 与「学习解锁」门槛 ----------
  // PIN 只存哈希（FNV-1a 加盐），本地不留明文；无账号体系、不提供找回。
  // 规格化后原地写回，保持 parentCtl 引用稳定：
  // 否则 consumeGate 中途调用 gateStatus() 会让局部变量指向废弃对象，清零丢失。
  function freshParent() {
    if (!parentCtl || typeof parentCtl !== "object") parentCtl = defaultParent();
    var n = normalizeParent(parentCtl);
    Object.keys(n).forEach(function (k) { parentCtl[k] = n[k]; });
    return parentCtl;
  }
  function hashPin(pin, salt) {
    var h = 2166136261, s = String(salt) + "|" + String(pin) + "|shizi-parent";
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return h.toString(36);
  }
  function validPin(pin) { return /^\d{4}$/.test(String(pin || "")); }
  function hasPin() { return !!freshParent().pinHash; }
  function setPin(pin) {
    var c = freshParent();
    if (c.pinHash) return { ok: false, msg: "已设置过密码，请先验证旧密码再修改" };
    if (!validPin(pin)) return { ok: false, msg: "请输入 4 位数字密码" };
    c.pinSalt = String(Math.random()).slice(2, 10);
    c.pinHash = hashPin(pin, c.pinSalt);
    c.gateEnabled = true;   // 设 PIN 即启用解锁门槛（可在设置里关闭）
    saveParent();
    return { ok: true };
  }
  function verifyPin(pin) {
    var c = freshParent();
    if (!c.pinHash) return false;
    return hashPin(pin, c.pinSalt) === c.pinHash;
  }
  function changePin(oldPin, newPin) {
    if (!verifyPin(oldPin)) return { ok: false, msg: "旧密码不对哦" };
    if (!validPin(newPin)) return { ok: false, msg: "新密码要 4 位数字" };
    var c = freshParent();
    c.pinSalt = String(Math.random()).slice(2, 10);
    c.pinHash = hashPin(newPin, c.pinSalt);
    saveParent();
    return { ok: true };
  }
  function getGateSettings() {
    var c = freshParent();
    return { pinSet: !!c.pinHash, gateEnabled: !!c.gateEnabled, studyMin: c.studyMin, rightGoal: c.rightGoal };
  }
  function setGateSettings(s) {
    var c = freshParent();
    s = s || {};
    if (s.gateEnabled !== undefined) c.gateEnabled = !!s.gateEnabled;
    if (s.studyMin !== undefined) c.studyMin = Math.max(0, Math.min(180, parseInt(s.studyMin, 10) || 0));
    if (s.rightGoal !== undefined) c.rightGoal = Math.max(1, Math.min(200, parseInt(s.rightGoal, 10) || 20));
    saveParent();
    return getGateSettings();
  }
  // 计数变化后延后一帧通知家长门槛：达标即刻弹出视频/游戏选择页（若表扬弹窗正在显示会自动等它结束）
  function notifyGateSoon() {
    setTimeout(function () {
      if (window.ParentGate && window.ParentGate.refresh) { try { window.ParentGate.refresh(); } catch (e) {} }
    }, 0);
  }
  // 学习活跃时长：仅学习界面前台时由 ParentGate 每 30 秒心跳累加
  function addStudySec(sec) {
    var c = freshParent();
    sec = Number(sec) || 0;
    if (sec <= 0) return c.studySec;
    c.studySec += sec;
    saveParent();
    notifyGateSoon();
    try { if (window.CardCollection && window.CardCollection.onStudySec) window.CardCollection.onStudySec(sec); } catch (e) {}
    return c.studySec;
  }
  // 累计答对题数：四科统一埋点（答错不计数，答错后重选答对也算 +1）
  function addRewardRight(n) {
    var c = freshParent();
    var added = (Number(n) || 1);
    c.rightCount += added;
    saveParent();
    notifyGateSoon();
    try { if (window.CardCollection && window.CardCollection.onRight) window.CardCollection.onRight(added); } catch (e) {}
    return c.rightCount;
  }
  function gateStatus() {
    var c = freshParent();
    var active = !!c.pinHash && !!c.gateEnabled;
    var studyMin = c.studyMin, rightGoal = c.rightGoal;
    var studyDone = studyMin <= 0 ? false : c.studySec >= studyMin * 60;
    var rightDone = c.rightCount >= rightGoal;
    var progressUnlocked = studyDone || rightDone;
    var unlocked = !active || c.tempPass > 0 || progressUnlocked;
    var needMin = studyMin <= 0 ? 0 : Math.max(0, Math.ceil((studyMin * 60 - c.studySec) / 60));
    var needRight = Math.max(0, rightGoal - c.rightCount);
    var parts = [];
    if (needMin > 0 && studyMin > 0) parts.push("再学 " + needMin + " 分钟");
    if (needRight > 0) parts.push("再答对 " + needRight + " 题");
    var msg = parts.length ? parts.join(" 或 ") + "，就能看视频或玩游戏啦～" : "奖励已解锁，选择立即使用或存起来吧！";
    return {
      active: active, unlocked: unlocked, tempPass: c.tempPass,
      studyMin: studyMin, studySec: c.studySec, rightGoal: rightGoal, rightCount: c.rightCount,
      needMin: needMin, needRight: needRight,
      studyDone: studyDone, rightDone: rightDone, progressUnlocked: progressUnlocked,
      banked: c.banked, bankBonusMin: BANK_BONUS_MIN,
      bonusVideoSec: c.bonusVideoSec, bonusGameSec: c.bonusGameSec,
      studyPct: studyMin <= 0 ? 1 : Math.min(1, c.studySec / (studyMin * 60)),
      rightPct: Math.min(1, c.rightCount / rightGoal),
      msg: msg
    };
  }
  // 进入视频/游戏那一刻消耗一次许可：进度清零重新累计（中途返回不退还）
  // v2.29：若存钱罐里有奖励，本次进入自动取出 1 份，把当天对应类型的时长上限 +5 分钟
  function consumeGate(kind) {
    var c = freshParent();
    var gateActive = !!c.pinHash && !!c.gateEnabled;
    var limitMin = kind === "game" ? c.gameMin : c.videoMin;
    var limitEnabled = !!c.enabled && limitMin > 0;
    function applyBanked() {
      if (!limitEnabled || c.banked <= 0) return false;
      c.banked -= 1;
      if (kind === "game") c.bonusGameSec += BANK_BONUS_MIN * 60;
      else c.bonusVideoSec += BANK_BONUS_MIN * 60;
      return true;
    }
    if (!gateActive) { applyBanked(); saveParent(); return true; }
    if (c.tempPass > 0) { c.tempPass--; saveParent(); return true; } // 家长临时放行不消耗学习进度
    var studyDone = c.studyMin <= 0 ? false : c.studySec >= c.studyMin * 60;
    var rightDone = c.rightCount >= c.rightGoal;
    if (!studyDone && !rightDone) return false;
    c.studySec = 0; c.rightCount = 0; c.lastConsumeAt = Date.now();
    applyBanked();
    saveParent();
    return true;
  }
  // 存起来以后用：清零本次学习进度，奖励进入存钱罐（跨天保留，下次使用时加时）
  function bankGate() {
    var c = freshParent();
    var gateActive = !!c.pinHash && !!c.gateEnabled;
    if (gateActive) {
      var studyDone = c.studyMin <= 0 ? false : c.studySec >= c.studyMin * 60;
      var rightDone = c.rightCount >= c.rightGoal;
      if (!studyDone && !rightDone) return { ok: false, msg: "还没有完成学习目标哦" };
      c.studySec = 0; c.rightCount = 0; c.lastConsumeAt = Date.now();
    }
    if (c.banked >= BANK_MAX) return { ok: false, msg: "存钱罐已经存满 " + BANK_MAX + " 份啦，先用掉一份吧" };
    c.banked += 1;
    saveParent();
    return { ok: true, banked: c.banked, bonusMin: BANK_BONUS_MIN };
  }
  function grantTempPass() {
    var c = freshParent();
    c.tempPass = 1;
    saveParent();
    return gateStatus();
  }

  // ---------- 学习记录备份 / 恢复 ----------
  var BACKUP_KEYS = [
    "shizi_progress_v2", "shizi_reward_v2", "shizi_math_answered_v1", "shizi_math_grade_v1",
    "shizi_english_v1", "shizi_general_answered_v1",
    "shizi_tts_pref_v1", "shizi_sound_on", "rewardVideoUrl", "shizi_parent_control_v1",
    "shizi_adventure_v1", "shizi_math_adventure_v1", "shizi_card_collection_v1"
  ];
  function exportBackup() {
    var out = { app: "shizi-chuangguan", version: 1, exportedAt: new Date().toISOString(), data: {} };
    BACKUP_KEYS.forEach(function (k) {
      try { var v = localStorage.getItem(k); if (v !== null) out.data[k] = v; } catch (e) {}
    });
    return out;
  }
  function importBackup(obj) {
    if (!obj || typeof obj !== "object" || !obj.data || typeof obj.data !== "object") return false;
    var n = 0;
    Object.keys(obj.data).forEach(function (k) {
      if (BACKUP_KEYS.indexOf(k) >= 0 && typeof obj.data[k] === "string") {
        try { localStorage.setItem(k, obj.data[k]); n++; } catch (e) {}
      }
    });
    return n > 0;
  }

  load();

  window.Progress = {
    recordClick: recordClick, recordRight: recordRight, recordWrong: recordWrong,
    mastery: mastery, reviewPool: reviewPool, stats: stats, reset: reset, get: get,
    REVIEW_THRESHOLD: REVIEW_THRESHOLD, REWARD_GOAL: REWARD_GOAL,
    markRewardPending: markRewardPending, clearRewardPending: clearRewardPending,
    isRewardPending: isRewardPending, rewardProgress: rewardProgress, resetRewardCounter: resetRewardCounter,
    saveVideoProgress: saveVideoProgress, getVideoProgress: getVideoProgress,
    markWatched: markWatched, isWatched: isWatched, watchedCount: watchedCount, resetWatched: resetWatched,
    saveGameProgress: saveGameProgress, getGameProgress: getGameProgress,
    getParentSettings: getParentSettings, setParentSettings: setParentSettings,
    getTodayUsage: getTodayUsage, addUsage: addUsage,
    getRemainingSec: getRemainingSec, isLimitReached: isLimitReached, resetTodayUsage: resetTodayUsage,
    hasPin: hasPin, setPin: setPin, verifyPin: verifyPin, changePin: changePin,
    getGateSettings: getGateSettings, setGateSettings: setGateSettings,
    addStudySec: addStudySec, addRewardRight: addRewardRight,
    gateStatus: gateStatus, consumeGate: consumeGate, bankGate: bankGate, grantTempPass: grantTempPass,
    BANK_BONUS_MIN: BANK_BONUS_MIN, BANK_MAX: BANK_MAX,
    exportBackup: exportBackup, importBackup: importBackup,
    recordWrongQuestion: recordWrongQuestion, clearWrongQuestion: clearWrongQuestion,
    getWrongBook: getWrongBook, wrongBookCount: wrongBookCount
  };
})();
