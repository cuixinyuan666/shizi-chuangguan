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
    } catch (e) {}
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
  function defaultParent() {
    return { enabled: false, videoMin: 20, gameMin: 20, date: todayKey(), videoSec: 0, gameSec: 0 };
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
      gameSec: Math.max(0, parseInt(obj.gameSec, 10) || 0)
    };
    // 跨天自动清零今日用量
    if (out.date !== todayKey()) {
      out.date = todayKey();
      out.videoSec = 0;
      out.gameSec = 0;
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
    return Math.max(0, lim - used);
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

  // ---------- 学习记录备份 / 恢复 ----------
  var BACKUP_KEYS = [
    "shizi_progress_v2", "shizi_reward_v2", "shizi_math_answered_v1", "shizi_math_grade_v1",
    "shizi_english_v1", "shizi_general_answered_v1",
    "shizi_tts_pref_v1", "shizi_sound_on", "rewardVideoUrl", "shizi_parent_control_v1"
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
    exportBackup: exportBackup, importBackup: importBackup,
    recordWrongQuestion: recordWrongQuestion, clearWrongQuestion: clearWrongQuestion,
    getWrongBook: getWrongBook, wrongBookCount: wrongBookCount
  };
})();
