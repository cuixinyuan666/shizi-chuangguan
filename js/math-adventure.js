/* =========================================================
   v2.39 数学森林：一年级数学游戏化学习 MVP
   独立于数学专项练习与识字冒险岛：
   - 30 关 / 3 片森林 / 12 枚原创造型贴纸
   - 每关 6 道一年级数学题，答错穿插同类型变体题加练
   - 错题进入独立错题池，隔两关自动复习
   - 独立存储 shizi_math_adventure_v1，不写数学专项答题记录
   - 手机触屏与电视遥控器通用；保持 ES5，兼容 Android 6 Chromium 55
   ========================================================= */
(function () {
  "use strict";

  var KEY = "shizi_math_adventure_v1";
  var GRADE_KEY = "shizi_math_grade_v1";
  var BASE_COUNT = 6;
  var MAX_REINFORCE = 2;

  var TOPIC_KEYS = ["g1-number", "g1-order", "g1-shape", "g1-add20", "g1-add100", "g1-money", "g1-clock"];
  var TOPIC_META = {
    "g1-number": { name: "数的认识与找规律", short: "数的认识" },
    "g1-order": { name: "几和第几", short: "几和第几" },
    "g1-shape": { name: "认识图形", short: "认识图形" },
    "g1-add20": { name: "20以内加减法", short: "20以内加减" },
    "g1-add100": { name: "100以内加减法", short: "100以内加减" },
    "g1-money": { name: "认识人民币", short: "认识人民币" },
    "g1-clock": { name: "认识钟表", short: "认识钟表" },
    "mixed": { name: "综合挑战", short: "综合挑战" }
  };

  var ISLANDS = [
    {
      id: "sun", name: "阳光林", icon: "☀️", sub: "数一数、比大小、认图形", start: 1, end: 10,
      stickers: [
        { id: "sun_mushroom", icon: "🍄", name: "小蘑菇", need: 5 },
        { id: "sun_fox", icon: "🦊", name: "小狐狸", need: 12 },
        { id: "sun_sunflower", icon: "🌻", name: "向日葵", need: 20 },
        { id: "sun_tree", icon: "🌳", name: "森林大树", need: 28 }
      ]
    },
    {
      id: "stream", name: "计算溪", icon: "💧", sub: "20以内、100以内加减法", start: 11, end: 20,
      stickers: [
        { id: "stream_frog", icon: "🐸", name: "小青蛙", need: 5 },
        { id: "stream_fish", icon: "🐟", name: "溪水小鱼", need: 12 },
        { id: "stream_duck", icon: "🦆", name: "小鸭子", need: 20 },
        { id: "stream_camp", icon: "⛺", name: "溪边营地", need: 28 }
      ]
    },
    {
      id: "peak", name: "应用山", icon: "⛰️", sub: "人民币、钟表与综合挑战", start: 21, end: 30,
      stickers: [
        { id: "peak_owl", icon: "🦉", name: "猫头鹰", need: 5 },
        { id: "peak_deer", icon: "🦌", name: "小鹿", need: 12 },
        { id: "peak_tent", icon: "🏕️", name: "山顶帐篷", need: 20 },
        { id: "peak_trophy", icon: "🏆", name: "数学小达人", need: 28 }
      ]
    }
  ];

  var LEVEL_DEFS = [
    { title: "数一数", topic: "g1-number" },
    { title: "比大小", topic: "g1-number" },
    { title: "找规律", topic: "g1-number" },
    { title: "数字屋", topic: "g1-number" },
    { title: "排排队", topic: "g1-order" },
    { title: "认方向", topic: "g1-order" },
    { title: "第几个", topic: "g1-order" },
    { title: "认图形", topic: "g1-shape" },
    { title: "数图形", topic: "g1-shape" },
    { title: "立体积木", topic: "g1-shape" },
    { title: "加法热身", topic: "g1-add20" },
    { title: "减法热身", topic: "g1-add20" },
    { title: "加减口算", topic: "g1-add20" },
    { title: "口算小将", topic: "g1-add20" },
    { title: "二十以内", topic: "g1-add20" },
    { title: "整十探险", topic: "g1-add100" },
    { title: "两位数加", topic: "g1-add100" },
    { title: "两位数减", topic: "g1-add100" },
    { title: "百数闯关", topic: "g1-add100" },
    { title: "解决问题", topic: "g1-add100" },
    { title: "认人民币", topic: "g1-money" },
    { title: "元角分", topic: "g1-money" },
    { title: "小小商店", topic: "g1-money" },
    { title: "购物达人", topic: "g1-money" },
    { title: "认识钟面", topic: "g1-clock" },
    { title: "整时半时", topic: "g1-clock" },
    { title: "时间主人", topic: "g1-clock" },
    { title: "经过时间", topic: "g1-clock" },
    { title: "森林综合", topic: "mixed" },
    { title: "数学达人", topic: "mixed" }
  ];

  var ALL_Q = [];
  var Q_BY_ID = {};
  var RAW_BY_ID = {};
  var BY_TOPIC = {};
  var LEVELS = [];
  var STICKER_IDS = {};
  var store = null;
  var pendingGateCorrect = 0;
  var gateFlushTimer = null;
  var pausedForReward = false;
  var varSeq = 0;
  var repSeq = 0;

  var view = {
    mode: "map",
    level: null,
    questions: [],
    qIndex: 0,
    current: null,
    currentAnswered: false,
    currentWrong: 0,
    combo: 0,
    sessionCorrect: 0,
    gateCorrect: 0,
    firstTryBase: 0,
    baseTotal: BASE_COUNT,
    wrongTotal: 0,
    starWrong: 0,
    reinforceCount: {},
    result: null,
    speakTimer: null
  };

  // ---------- 基础工具 ----------
  function $(id) { return document.getElementById(id); }
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function repeat(s, n) {
    var o = "";
    for (var i = 0; i < n; i++) o += s;
    return o;
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function soundOn() { try { return !window.isSoundOn || window.isSoundOn(); } catch (e) { return true; } }
  function stopSpeakingSafe() { try { if (window.stopSpeaking) window.stopSpeaking(); } catch (e) {} }
  function isHanChar(ch) { return !!ch && ch.length === 1 && ch >= "\u4e00" && ch <= "\u9fff"; }
  function tapCharSpan(text) {
    var t = escapeHtml(text);
    return '<span class="adv-tap-char" data-ma-action="tap-char" data-text="' + t + '">' + t + '</span>';
  }
  // 题目文字逐字可点：汉字按单字，数字/字母按连续片段，其余字符保持原样
  function tapTextHTML(text) {
    var s = String(text == null ? "" : text), out = "", i = 0;
    while (i < s.length) {
      var ch = s.charAt(i);
      if (isHanChar(ch)) { out += tapCharSpan(ch); i++; continue; }
      if (/[0-9A-Za-z]/.test(ch)) {
        var j = i + 1;
        while (j < s.length && /[0-9A-Za-z]/.test(s.charAt(j))) j++;
        out += tapCharSpan(s.slice(i, j));
        i = j; continue;
      }
      out += escapeHtml(ch);
      i++;
    }
    return out;
  }
  function speakTapText(text) {
    if (!text || !soundOn()) return;
    stopSpeakingSafe();
    if (isHanChar(text) && window.speakCharWithGroup) {
      try { window.speakCharWithGroup(text); return; } catch (e) {}
    }
    if (window.speak) { try { window.speak(text); } catch (e) {} }
  }
  function tvRefreshSoon(delay) { try { if (window.__tvRefreshSoon) window.__tvRefreshSoon(delay == null ? 50 : delay); } catch (e) {} }
  function currentMathGrade() {
    var g = 1;
    try { g = parseInt(localStorage.getItem(GRADE_KEY), 10) || 1; } catch (e) {}
    return g;
  }

  function rawText(v) {
    if (typeof v === "string") return v;
    if (!v || !v.length) return "";
    var parts = [];
    for (var i = 0; i < v.length; i++) {
      var seg = v[i];
      if (typeof seg === "string") parts.push(seg);
      else if (seg && seg[0] != null) parts.push(String(seg[0]));
    }
    return parts.join("");
  }

  function hashSeed(str) {
    var h = 2166136261;
    str = String(str || "");
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h += (h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24);
    }
    return h >>> 0;
  }
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  function shuffled(arr, seed) {
    var a = arr.slice(), rnd = makeRng(seed == null ? Date.now() : seed), i, j, t;
    for (i = a.length - 1; i > 0; i--) {
      j = Math.floor(rnd() * (i + 1));
      t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // ---------- 题库整理与关卡生成 ----------
  function normalizeBankQuestion(raw) {
    if (!raw || !raw.id || Number(raw.grade) !== 1) return null;
    var opts = [], seen = {}, i;
    var rawOpts = raw.options || [];
    for (i = 0; i < rawOpts.length; i++) {
      var t = rawText(rawOpts[i]);
      if (!t || seen[t]) continue;
      seen[t] = 1;
      opts.push(t);
    }
    var answer = raw.answer == null ? "" : String(raw.answer);
    if (!answer || opts.indexOf(answer) < 0) return null;
    var stemText0 = rawText(raw.stem);
    if (window.QuizOptions && window.QuizOptions.enrichMath && opts.length > 2) {
      opts = window.QuizOptions.enrichMath(answer, opts, stemText0, raw.topic || "mixed", 1, 5);
    }
    var theme = TOPIC_META[raw.topic] || { name: "数学综合", short: "数学" };
    return {
      id: String(raw.id),
      bankId: String(raw.id),
      originId: String(raw.id),
      topic: raw.topic || "mixed",
      topicName: theme.name,
      short: theme.short,
      stem: rawText(raw.stem),
      options: opts,
      answer: answer,
      explain: rawText(raw.explain),
      image: raw.image || "",
      kind: "base"
    };
  }

  function cloneQuestion(q) {
    return {
      id: q.id,
      bankId: q.bankId || q.id,
      originId: q.originId || q.id,
      topic: q.topic,
      topicName: q.topicName,
      short: q.short,
      stem: q.stem,
      options: q.options.slice(),
      answer: q.answer,
      explain: q.explain || "",
      image: q.image || "",
      kind: q.kind || "base"
    };
  }

  function buildBank() {
    ALL_Q = [];
    Q_BY_ID = {};
    RAW_BY_ID = {};
    BY_TOPIC = {};
    var src = window.MATH_QUESTIONS || [];
    for (var i = 0; i < src.length; i++) {
      var raw = src[i];
      if (!raw || Number(raw.grade) !== 1) continue;
      var nq = normalizeBankQuestion(raw);
      if (!nq || Q_BY_ID[nq.id]) continue;
      ALL_Q.push(nq);
      Q_BY_ID[nq.id] = nq;
      RAW_BY_ID[nq.id] = raw;
      if (!BY_TOPIC[nq.topic]) BY_TOPIC[nq.topic] = [];
      BY_TOPIC[nq.topic].push(nq);
    }
  }

  function buildLevels() {
    LEVELS = [];
    var pools = {}, cursor = {}, used = {}, k, i, n;
    for (k = 0; k < TOPIC_KEYS.length; k++) {
      var key = TOPIC_KEYS[k];
      pools[key] = shuffled(BY_TOPIC[key] || [], hashSeed("mathforest:pool:" + key));
    }
    for (n = 0; n < LEVEL_DEFS.length; n++) {
      var def = LEVEL_DEFS[n];
      LEVELS.push({
        num: n + 1,
        title: def.title,
        topic: def.topic,
        topicName: (TOPIC_META[def.topic] || TOPIC_META.mixed).name,
        short: (TOPIC_META[def.topic] || TOPIC_META.mixed).short,
        islandIndex: Math.floor(n / 10),
        qids: []
      });
    }
    // 先分配 28 个专项关卡：每关 6 题，同一专题内按固定乱序取题，不重复
    for (i = 0; i < LEVELS.length; i++) {
      var lv = LEVELS[i];
      if (lv.topic === "mixed") continue;
      var pool = pools[lv.topic] || [];
      var pos = cursor[lv.topic] || 0;
      while (pos < pool.length && lv.qids.length < BASE_COUNT) {
        var q = pool[pos++];
        if (used[q.id]) continue;
        used[q.id] = 1;
        lv.qids.push(q.id);
      }
      cursor[lv.topic] = pos;
    }
    // 再分配 2 个综合关：各从不同专题剩余题池里轮转抽题，避免同一关集中在一个专题
    var remaining = {};
    for (k = 0; k < TOPIC_KEYS.length; k++) {
      var tk = TOPIC_KEYS[k], arr = [];
      for (i = 0; i < pools[tk].length; i++) {
        if (!used[pools[tk][i].id]) arr.push(pools[tk][i]);
      }
      remaining[tk] = shuffled(arr, hashSeed("mathforest:mix:" + tk));
    }
    for (i = 0; i < LEVELS.length; i++) {
      var mlv = LEVELS[i];
      if (mlv.topic !== "mixed") continue;
      var start = mlv.num % TOPIC_KEYS.length;
      for (var step = 0; step < TOPIC_KEYS.length && mlv.qids.length < BASE_COUNT; step++) {
        var mk = TOPIC_KEYS[(start + step) % TOPIC_KEYS.length];
        var list = remaining[mk];
        while (list.length && used[list[list.length - 1].id]) list.pop();
        if (list.length) {
          var picked = list.pop();
          used[picked.id] = 1;
          mlv.qids.push(picked.id);
        }
      }
      // 极端兜底：若仍有空位，从全库未用题目补齐
      for (var ai = 0; ai < ALL_Q.length && mlv.qids.length < BASE_COUNT; ai++) {
        if (!used[ALL_Q[ai].id]) {
          used[ALL_Q[ai].id] = 1;
          mlv.qids.push(ALL_Q[ai].id);
        }
      }
    }
    STICKER_IDS = {};
    for (i = 0; i < ISLANDS.length; i++) {
      for (var si = 0; si < ISLANDS[i].stickers.length; si++) {
        STICKER_IDS[ISLANDS[i].stickers[si].id] = 1;
      }
    }
  }

  function levelByNum(num) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].num === num) return LEVELS[i];
    return null;
  }
  function levelDone(num) { return !!(store && store.levels[num] && store.levels[num].done); }
  function levelUnlocked(num) {
    if (num === 1) return true;
    var prev = store && store.levels[num - 1];
    return !!(prev && prev.done);
  }
  function allDone() {
    for (var i = 0; i < LEVELS.length; i++) if (!levelDone(LEVELS[i].num)) return false;
    return LEVELS.length > 0;
  }
  function nextLevelNum() {
    for (var i = 0; i < LEVELS.length; i++) if (!levelDone(LEVELS[i].num)) return LEVELS[i].num;
    return store.lastPlayed || LEVELS[LEVELS.length - 1].num;
  }
  function totalStars() {
    var total = 0;
    for (var i = 0; i < LEVELS.length; i++) {
      var rec = store.levels[LEVELS[i].num];
      if (rec) total += rec.stars || 0;
    }
    return total;
  }
  function islandStars(isl) {
    var total = 0;
    for (var n = isl.start; n <= isl.end; n++) {
      var rec = store.levels[n];
      if (rec) total += rec.stars || 0;
    }
    return total;
  }
  function islandDoneCount(isl) {
    var total = 0;
    for (var n = isl.start; n <= isl.end; n++) if (levelDone(n)) total++;
    return total;
  }
  function stickerCount() { return Object.keys(store.stickers).length; }
  function mistakeCount() { return Object.keys(store.mistakes).length; }
  function starsText(n) { return repeat("★", clamp(n || 0, 0, 3)); }

  // ---------- 独立存储 ----------
  function defaultStore() {
    return { version: 1, levels: {}, stickers: {}, mistakes: {}, lastPlayed: 0 };
  }
  function sanitizeStore(raw) {
    var s = defaultStore();
    if (!raw || typeof raw !== "object") return s;
    var k, n, lv;
    if (raw.levels && typeof raw.levels === "object") {
      for (k in raw.levels) {
        if (!Object.prototype.hasOwnProperty.call(raw.levels, k)) continue;
        n = parseInt(k, 10);
        if (!(n >= 1 && n <= LEVELS.length)) continue;
        lv = raw.levels[k];
        if (!lv || typeof lv !== "object") continue;
        s.levels[String(n)] = {
          done: 1,
          stars: clamp(parseInt(lv.stars, 10) || 0, 0, 3),
          bestWrong: Math.max(0, parseInt(lv.bestWrong, 10) || 0),
          last: Math.max(0, parseInt(lv.last, 10) || 0)
        };
      }
    }
    if (raw.stickers && typeof raw.stickers === "object") {
      for (k in raw.stickers) {
        if (!Object.prototype.hasOwnProperty.call(raw.stickers, k)) continue;
        if (STICKER_IDS[k]) s.stickers[k] = Math.max(1, parseInt(raw.stickers[k], 10) || 1);
      }
    }
    if (raw.mistakes && typeof raw.mistakes === "object") {
      for (k in raw.mistakes) {
        if (!Object.prototype.hasOwnProperty.call(raw.mistakes, k)) continue;
        var m = raw.mistakes[k];
        if (!Q_BY_ID[k] || !m || typeof m !== "object") continue;
        s.mistakes[k] = {
          count: Math.max(1, parseInt(m.count, 10) || 1),
          due: Math.max(1, parseInt(m.due, 10) || 1),
          at: Math.max(0, parseInt(m.at, 10) || 0)
        };
      }
    }
    n = parseInt(raw.lastPlayed, 10) || 0;
    if (n >= 1 && n <= LEVELS.length) s.lastPlayed = n;
    return s;
  }
  function loadStore() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { raw = null; }
    store = sanitizeStore(raw);
  }
  function saveStore() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
  }

  // ---------- 音效、家长门槛与口播 ----------
  function clearSpeakTimer() {
    if (view.speakTimer) { clearTimeout(view.speakTimer); view.speakTimer = null; }
  }
  function syncPageMode() {
    var playing = view.mode === "play" && !pausedForReward;
    document.body.classList.toggle("adventure-playing", playing);
  }
  function flushGateCorrect() {
    if (gateFlushTimer) { clearTimeout(gateFlushTimer); gateFlushTimer = null; }
    var n = pendingGateCorrect;
    pendingGateCorrect = 0;
    if (n > 0 && window.Progress && window.Progress.addRewardRight) {
      try { window.Progress.addRewardRight(n); } catch (e) {}
    }
  }
  function scheduleGateFlush() {
    if (gateFlushTimer) clearTimeout(gateFlushTimer);
    gateFlushTimer = setTimeout(function () {
      gateFlushTimer = null;
      var n = pendingGateCorrect;
      pendingGateCorrect = 0;
      if (n > 0 && window.Progress && window.Progress.addRewardRight) {
        try { window.Progress.addRewardRight(n); } catch (e) {}
        if (window.ParentGate && window.ParentGate.refresh) { try { window.ParentGate.refresh(); } catch (e2) {} }
      }
    }, 900);
  }
  function speakQuestion(q) {
    if (!q || !soundOn()) return;
    if (window.stopEncouragementAudio) { try { window.stopEncouragementAudio(); } catch (e0) {} }
    stopSpeakingSafe();
    if (window.speak && q.stem) {
      try { window.speak(q.stem); } catch (e) {}
    }
  }

  // ---------- 错题、复习与加练 ----------
  function recordMistake(q, levelNum) {
    var id = q.originId || q.id;
    if (!Q_BY_ID[id]) return;
    var maxDue = LEVELS.length || (levelNum + 2);
    var due = Math.min(levelNum + 2, maxDue);
    if (!store.mistakes[id]) store.mistakes[id] = { count: 0, due: due, at: Date.now() };
    store.mistakes[id].count++;
    store.mistakes[id].due = due;
    store.mistakes[id].at = Date.now();
    saveStore();
  }

  function normalizeVariant(raw, src, origin) {
    if (!raw || typeof raw !== "object") return null;
    var opts = [], seen = {}, i;
    for (i = 0; i < (raw.options || []).length; i++) {
      var t = rawText(raw.options[i]);
      if (!t || seen[t]) continue;
      seen[t] = 1;
      opts.push(t);
    }
    var answer = raw.answer == null ? "" : String(raw.answer);
    if (!answer || opts.indexOf(answer) < 0) return null;
    var stem = rawText(raw.stem);
    if (!stem) return null;
    if (window.QuizOptions && window.QuizOptions.enrichMath && opts.length > 2) {
      opts = window.QuizOptions.enrichMath(answer, opts, stem, src.topic || "mixed", 1, 5);
    }
    var meta = TOPIC_META[src.topic] || { name: "数学综合", short: "数学" };
    return {
      id: "var:" + (++varSeq) + ":" + origin,
      bankId: "",
      originId: origin,
      topic: src.topic,
      topicName: meta.name,
      short: meta.short,
      stem: stem,
      options: opts,
      answer: answer,
      explain: rawText(raw.explain),
      image: raw.image || "",
      kind: "reinforce"
    };
  }

  function queueReinforcement(q) {
    var origin = q.originId || q.id;
    if (!origin) return;
    if (q._queued) return;
    if (q.kind === "reinforce" && (view.reinforceCount[origin] || 0) >= MAX_REINFORCE) return;
    q._queued = true;
    view.reinforceCount[origin] = (view.reinforceCount[origin] || 0) + 1;
    var rawSrc = RAW_BY_ID[origin];
    var variant = null;
    if (rawSrc && window.MathVariants && window.MathVariants.make) {
      var usedStems = {};
      for (var i = 0; i < view.questions.length; i++) usedStems[view.questions[i].stem] = 1;
      try {
        variant = window.MathVariants.make(rawSrc, {
          used: usedStems,
          seed: hashSeed("reinf:" + origin + ":" + view.reinforceCount[origin] + ":" + (view.level ? view.level.num : 0))
        });
      } catch (e) { variant = null; }
    }
    var nq = variant ? normalizeVariant(variant, Q_BY_ID[origin] || q, origin) : null;
    if (nq) {
      view.questions.push(nq);
      return;
    }
    // 变体引擎不可用时退回同题重练：同一道题重新打乱选项
    var copy = cloneQuestion(Q_BY_ID[origin] || q);
    copy.id = "rep:" + (++repSeq) + ":" + origin;
    copy.originId = origin;
    copy.kind = "reinforce";
    copy.options = shuffled(copy.options, Date.now() + repSeq);
    view.questions.push(copy);
  }

  function buildQuestions(level) {
    var base = [], baseSet = {}, i;
    for (i = 0; i < level.qids.length; i++) {
      var q = Q_BY_ID[level.qids[i]];
      if (!q) continue;
      var cq = cloneQuestion(q);
      cq.kind = "base";
      cq.originId = q.id;
      cq.options = shuffled(cq.options, hashSeed("opt:" + q.id + ":" + level.num));
      base.push(cq);
      baseSet[q.id] = 1;
    }
    view.baseTotal = level.qids.length || BASE_COUNT;
    var due = [];
    var ids = Object.keys(store.mistakes);
    for (i = 0; i < ids.length; i++) {
      var id = ids[i];
      if (baseSet[id] || !Q_BY_ID[id]) continue;
      var m = store.mistakes[id];
      if (m && m.due <= level.num) due.push({ id: id, due: m.due, at: m.at || 0 });
    }
    due.sort(function (a, b) { return a.due - b.due || a.at - b.at; });
    for (i = 0; i < due.length && i < 2; i++) {
      var rq = cloneQuestion(Q_BY_ID[due[i].id]);
      rq.kind = "review";
      rq.originId = due[i].id;
      rq.options = shuffled(rq.options, hashSeed("opt:" + due[i].id + ":" + level.num + ":review"));
      base.push(rq);
    }
    return base;
  }

  // 答错重做：换掉全部错误选项并打乱顺序（判断题只有对/错，只能重排顺序）
  function freshMathAdventureOptions(q) {
    var count = Math.max(0, q.options.length - 1);
    if (!window.QuizOptions) return q.options.slice();
    if (count <= 1) return window.QuizOptions.shuffleOrder(q.options, q.options);
    var wrongs = window.QuizOptions.freshMath(q.answer, q.options, q._seenWrong || {}, q.topic, 1, count, q.stem || "");
    return window.QuizOptions.build(q.answer, wrongs, q.options);
  }

  function renderMathAdventureOptions(q) {
    var box = $("maOptions");
    if (!box) return;
    box.innerHTML = "";
    if (q.options.length >= 5) box.classList.add("adv-options-5");
    else box.classList.remove("adv-options-5");
    for (var i = 0; i < q.options.length; i++) {
      var val = q.options[i];
      var cls = "adv-opt";
      if (val.length >= 6) cls += " adv-opt-word adv-opt-long";
      else if (val.length >= 3) cls += " adv-opt-word";
      var b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.setAttribute("data-ma-action", "option");
      b.setAttribute("data-index", String(i));
      b.setAttribute("data-value", val);
      b.textContent = val;
      box.appendChild(b);
    }
  }

  // ---------- 地图 ----------
  function worldMapData() {
    return ISLANDS.map(function (isl) {
      var levels = [];
      for (var n = isl.start; n <= isl.end; n++) {
        var lv = levelByNum(n);
        if (!lv) continue;
        levels.push({
          num: n,
          title: lv.title,
          unlocked: levelUnlocked(n),
          done: levelDone(n),
          stars: store.levels[n] ? store.levels[n].stars : 0
        });
      }
      return {
        id: isl.id, icon: isl.icon, name: isl.name, sub: isl.sub,
        start: isl.start, end: isl.end, stickers: isl.stickers, levels: levels
      };
    });
  }
  function renderMap() {
    clearSpeakTimer();
    pausedForReward = false;
    view.mode = "map";
    view.current = null;
    syncPageMode();
    var mapEl = $("maMapView"), playEl = $("maPlayView"), resEl = $("maResultView");
    if (!mapEl) return;
    if (playEl) playEl.classList.add("hidden");
    if (resEl) resEl.classList.add("hidden");
    mapEl.classList.remove("hidden");
    var next = nextLevelNum();
    var done = allDone();
    var nextLv = levelByNum(next);
    var h = window.AdventureMap ? window.AdventureMap.render({
      subject: "math",
      actionAttr: "data-ma-action",
      backAction: "back-list",
      backLabel: "返回数学",
      gradeLabel: "一年级",
      totalLevels: LEVELS.length,
      totalStars: totalStars(),
      maxStars: LEVELS.length * 3,
      stickerCount: stickerCount(),
      stickerTotal: 12,
      mistakeCount: mistakeCount(),
      mistakeUnit: "题",
      nextLevel: next,
      nextLevelTitle: nextLv ? nextLv.title : "",
      done: done,
      continueId: "maContinueBtn",
      worlds: worldMapData(),
      isStickerUnlocked: function (id) { return !!store.stickers[id]; }
    }) : "";
    mapEl.innerHTML = h;
    if (window.AdventureMap) window.AdventureMap.afterRender(mapEl, { subject: "math" });
    updateEntry();
    tvRefreshSoon(60);
  }

  // ---------- 关卡进行中 ----------
  function startLevel(num) {
    var level = levelByNum(num);
    if (!level || !levelUnlocked(num)) return;
    clearSpeakTimer();
    stopSpeakingSafe();
    pausedForReward = false;
    view.mode = "play";
    syncPageMode();
    flushGateCorrect();
    view.level = level;
    view.questions = buildQuestions(level);
    view.qIndex = 0;
    view.current = null;
    view.currentAnswered = false;
    view.currentWrong = 0;
    view.starWrong = 0;
    view.wrongTotal = 0;
    view.firstTryBase = 0;
    view.combo = 0;
    view.sessionCorrect = 0;
    view.gateCorrect = 0;
    view.reinforceCount = {};
    view.result = null;
    var mapEl = $("maMapView"), playEl = $("maPlayView"), resEl = $("maResultView");
    if (mapEl) mapEl.classList.add("hidden");
    if (resEl) resEl.classList.add("hidden");
    if (playEl) { playEl.classList.remove("hidden"); playEl.innerHTML = ""; }
    renderQuestion();
  }

  function kindLabel(q) {
    var label = q.short || (TOPIC_META[q.topic] || TOPIC_META.mixed).short;
    if (q.kind === "review") label += " · 复习";
    else if (q.kind === "reinforce") label += " · 加练";
    return label;
  }
  function defaultFeedback(q) {
    if (q.kind === "review") return "复习一下，选对就能把错题清掉哦。";
    if (q.kind === "reinforce") return "同类型再练一道，选对就掌握啦。";
    if (q.image) return "先看图，再选出正确答案。";
    return "读一读题目，选出正确答案。";
  }
  function questionHint(q) {
    if (q.explain) return "小提示：" + q.explain;
    return "再读一遍题目，换个选项试试～";
  }
  function successFeedback(q, afterWrong) {
    var lead = afterWrong ? "✅ 这次答对啦，继续加油！" : "✅ 答对啦！";
    if (q.explain) return lead + q.explain;
    return lead + (afterWrong ? "" : "真棒！");
  }

  function promptHTML(q) {
    var label = q.kind === "review" ? "复习题" : q.kind === "reinforce" ? "加练题" : (q.image ? "看图作答" : "想一想");
    var h = '<div class="madv-topline">' +
      '<span class="adv-prompt-label">' + escapeHtml(label) + '</span>' +
      '<button type="button" class="adv-speak-mini madv-speak" data-ma-action="speak" aria-label="朗读题目">🔊 读题目</button>' +
      '</div>';
    if (q.image) {
      var imgCls = q.image.indexOf('width="100%"') >= 0 ? "madv-image madv-image-wide" : "madv-image madv-image-fixed";
      h += '<div class="' + imgCls + '">' + q.image + '</div>';
    }
    h += '<p class="madv-stem">' + tapTextHTML(q.stem) + '</p>';
    return h;
  }

  function renderQuestion() {
    var playEl = $("maPlayView");
    if (!playEl || view.mode !== "play") return;
    if (view.qIndex >= view.questions.length) { finishLevel(); return; }
    var q = view.questions[view.qIndex];
    view.current = q;
    q._seenWrong = {};
    view.currentAnswered = false;
    view.currentWrong = 0;
    view.currentCardLost = false;
    var totalQ = view.questions.length;
    var pct = totalQ ? Math.round((view.qIndex / totalQ) * 100) : 0;
    var h = "";
    h += '<div class="adv-head">' +
      '<button type="button" class="back-btn" data-ma-action="back-map">‹ 返回地图</button>' +
      '<span class="adv-head-pill">第 ' + view.level.num + ' 关 · ' + escapeHtml(view.level.title) + '</span></div>';
    h += '<div class="adv-play-progress">' +
      '<div class="adv-progress-text"><span>第 <b>' + (view.qIndex + 1) + '</b> / <b>' + totalQ + '</b> 题</span>' +
      '<span class="adv-kind-tag">' + escapeHtml(kindLabel(q)) + '</span></div>' +
      '<div class="adv-bar"><div class="adv-bar-fill" style="width:' + pct + '%"></div></div></div>';
    h += '<div class="adv-card">' +
      '<div class="adv-prompt" id="maPrompt" data-ma-action="speak">' + promptHTML(q) + '</div>' +
      '<div class="adv-feedback" id="maFeedback" role="status" aria-live="polite">' + escapeHtml(defaultFeedback(q)) + '</div>' +
      '<div class="adv-options' + (q.options.length >= 5 ? ' adv-options-5' : '') + '" id="maOptions">';
    for (var i = 0; i < q.options.length; i++) {
      var val = q.options[i];
      var optCls = "adv-opt";
      if (val.length >= 6) optCls += " adv-opt-word adv-opt-long";
      else if (val.length >= 3) optCls += " adv-opt-word";
      h += '<button type="button" class="' + optCls + '" data-ma-action="option" data-index="' + i + '" data-value="' + escapeHtml(val) + '">' + escapeHtml(val) + '</button>';
    }
    h += '</div>' +
      '<button type="button" class="big-btn adv-next-btn hidden" id="maNextBtn" data-ma-action="next">' +
      (view.qIndex === totalQ - 1 ? "查看闯关结果 🏆" : "下一题 ➡") + '</button>' +
    '</div>';
    playEl.innerHTML = h;
    var screen = $("math-adventure-screen");
    if (screen) { try { screen.scrollTop = 0; } catch (e) {} }
    tvRefreshSoon(55);
  }

  function setFeedback(text, cls) {
    var el = $("maFeedback");
    if (!el) return;
    el.textContent = text;
    el.className = "adv-feedback" + (cls ? " " + cls : "");
  }
  function showNextButton() {
    var btn = $("maNextBtn");
    if (!btn) return;
    btn.classList.remove("hidden");
    btn.textContent = view.qIndex === view.questions.length - 1 ? "查看闯关结果 🏆" : "下一题 ➡";
    tvRefreshSoon(50);
  }
  function focusNextSoon(delay) {
    setTimeout(function () {
      if (view.mode !== "play" || !view.currentAnswered) return;
      var btn = $("maNextBtn");
      if (btn && !btn.classList.contains("hidden")) {
        try { if (window.__TV_EDITION__) btn.focus(); } catch (e) {}
      }
      tvRefreshSoon(40);
    }, delay == null ? 80 : delay);
  }

  function onOptionClick(btn) {
    var q = view.current;
    if (!q || view.currentAnswered || btn.disabled) return;
    stopSpeakingSafe();
    var val = btn.getAttribute("data-value");
    var opts = $("maOptions") ? $("maOptions").querySelectorAll(".adv-opt") : [];
    if (val === q.answer) {
      view.currentAnswered = true;
      for (var i = 0; i < opts.length; i++) {
        opts[i].disabled = true;
        opts[i].setAttribute("aria-disabled", "true");
        opts[i].classList.remove("wrong");
      }
      btn.classList.add("correct");
      q._correct = true;
      view.combo++;
      view.sessionCorrect++;
      view.gateCorrect++;
      // v2.48：每答对一题即时累计奖励进度（数学森林达标后立即自动弹出视频/游戏选择页，并可推进卡片收集）
      if (window.Progress && window.Progress.addRewardRight) {
        try { window.Progress.addRewardRight(1); } catch (eGate) {}
      }
      if (q.kind === "base" && view.currentWrong === 0) view.firstTryBase++;
      var mid = q.originId || q.id;
      if (q.kind !== "reinforce" && view.currentWrong === 0 && store.mistakes[mid]) {
        delete store.mistakes[mid];
        saveStore();
      }
      var afterWrong = view.currentWrong > 0;
      setFeedback(successFeedback(q, afterWrong), "ok");
      showNextButton();
      var firstInSession = view.sessionCorrect === 1;
      if (window.playAnswerSound) {
        try { window.playAnswerSound(true, view.combo, { voice: false, firstInSession: firstInSession, afterWrong: afterWrong }); } catch (e3) {}
      }
      var kidShown = false;
      if (!afterWrong && window.maybeKidReward) {
        try { kidShown = window.maybeKidReward(view.combo, { firstInSession: firstInSession }); } catch (e4) { kidShown = false; }
      }
      if (!kidShown && window.playCorrectVoice) {
        try { window.playCorrectVoice(view.combo, firstInSession, null, { afterWrong: afterWrong }); } catch (e5) {}
      }
      if (kidShown && window.KidReward && window.KidReward.whenDone) {
        try { window.KidReward.whenDone(function () { focusNextSoon(100); }); } catch (e6) { focusNextSoon(300); }
      } else {
        focusNextSoon(120);
      }
    } else {
      view.currentWrong++;
      view.wrongTotal++;
      view.combo = 0;
      if (!q._seenWrong) q._seenWrong = {};
      for (var wi = 0; wi < q.options.length; wi++) {
        if (q.options[wi] !== q.answer) q._seenWrong[q.options[wi]] = 1;
      }
      q.options = freshMathAdventureOptions(q);
      renderMathAdventureOptions(q);
      if (q.kind !== "reinforce" && view.currentWrong === 1) view.starWrong++;
      recordMistake(q, view.level.num);
      queueReinforcement(q);
      setFeedback("❌ 换一组新选项，再试一次～", "bad");
      var firstWrong = view.currentWrong === 1;
      if (firstWrong) {
        var lossRes = window.notifyFirstWrong ? window.notifyFirstWrong() : null;
        view.currentCardLost = !!(lossRes && lossRes.deducted);
      }
      if (window.playAnswerSound) {
        try { window.playAnswerSound(false, 0, firstWrong ? { firstWrong: true, cardLost: !!view.currentCardLost } : undefined); } catch (e8) {}
      }
      var maBox = $("maOptions");
      if (window.QuizOptions && maBox) window.QuizOptions.focusFirst(maBox);
      tvRefreshSoon(50);
    }
  }

  function nextQuestion() {
    if (view.mode !== "play" || !view.currentAnswered) return;
    clearSpeakTimer();
    stopSpeakingSafe();
    if (view.qIndex + 1 < view.questions.length) {
      view.qIndex++;
      renderQuestion();
    } else {
      finishLevel();
    }
  }

  function finishLevel() {
    clearSpeakTimer();
    stopSpeakingSafe();
    var lv = view.level;
    if (!lv) { renderMap(); return; }
    var stars = view.starWrong === 0 ? 3 : (view.starWrong <= 2 ? 2 : 1);
    var prev = store.levels[lv.num];
    var bestStars = Math.max(stars, prev ? prev.stars : 0);
    store.levels[lv.num] = {
      done: 1,
      stars: bestStars,
      bestWrong: prev ? Math.min(prev.bestWrong, view.wrongTotal) : view.wrongTotal,
      last: Date.now()
    };
    store.lastPlayed = lv.num;
    var newStickers = [];
    for (var si = 0; si < ISLANDS.length; si++) {
      var isl = ISLANDS[si], isStars = islandStars(isl);
      for (var k = 0; k < isl.stickers.length; k++) {
        var sk = isl.stickers[k];
        if (!store.stickers[sk.id] && isStars >= sk.need) {
          store.stickers[sk.id] = Date.now();
          newStickers.push(sk);
        }
      }
    }
    saveStore();
    view.result = {
      levelNum: lv.num,
      title: lv.title,
      stars: stars,
      bestStars: bestStars,
      firstTryBase: view.firstTryBase,
      baseTotal: view.baseTotal,
      wrongTotal: view.wrongTotal,
      correct: view.sessionCorrect,
      newStickers: newStickers
    };
    view.mode = "result";
    syncPageMode();
    renderResult();
    if (window.playVictorySound) { try { window.playVictorySound(stars === 3); } catch (e) {} }
    updateEntry();
  }

  function renderResult() {
    var r = view.result, playEl = $("maPlayView"), resEl = $("maResultView");
    if (!r || !resEl) return;
    if (playEl) playEl.classList.add("hidden");
    resEl.classList.remove("hidden");
    var hasNext = r.levelNum < LEVELS.length;
    var h = "";
    h += '<div class="adv-result-card">' +
      '<div class="adv-result-emoji">' + (r.stars === 3 ? "🏆" : r.stars === 2 ? "🎉" : "🌟") + '</div>' +
      '<h2 class="adv-result-title">' + (r.stars === 3 ? "太厉害了，三颗星！" : "闯关成功！") + '</h2>' +
      '<p class="adv-result-sub">第 ' + r.levelNum + ' 关 · ' + escapeHtml(r.title) + '</p>' +
      '<div class="adv-result-stars" aria-label="获得 ' + r.stars + ' 颗星">' +
        '<span class="lit">' + repeat("★", r.stars) + '</span><span class="dim">' + repeat("☆", 3 - r.stars) + '</span>' +
      '</div>' +
      '<p class="adv-result-summary">本关答对 ' + r.correct + ' 题 · 首答正确 ' + r.firstTryBase + ' / ' + r.baseTotal + ' 题 · 答错 ' + r.wrongTotal + ' 次</p>';
    if (r.newStickers && r.newStickers.length) {
      h += '<div class="adv-result-reward"><b>🎉 解锁新贴纸！</b>';
      for (var i = 0; i < r.newStickers.length; i++) {
        h += '<span class="adv-result-sticker"><i>' + r.newStickers[i].icon + '</i>' + escapeHtml(r.newStickers[i].name) + '</span>';
      }
      h += '</div>';
    } else {
      h += '<div class="adv-result-progress">当前共 ⭐ ' + totalStars() + ' / ' + (LEVELS.length * 3) + ' · 🏅 贴纸 ' + stickerCount() + ' / 12</div>';
    }
    h += '<div class="adv-result-actions">';
    if (hasNext) h += '<button type="button" class="big-btn" id="maNextLevelBtn" data-ma-action="next-level">下一关：第 ' + (r.levelNum + 1) + ' 关 ➡</button>';
    h += '<button type="button" class="big-btn ' + (hasNext ? "ghost" : "") + '" id="maReplayBtn" data-ma-action="replay">🔁 再玩一次</button>' +
      '<button type="button" class="small-btn adv-map-btn" id="maMapBtn" data-ma-action="map">🗺️ 返回地图</button>' +
    '</div></div>';
    resEl.innerHTML = h;
    var screen = $("math-adventure-screen");
    if (screen) { try { screen.scrollTop = 0; } catch (e) {} }
    tvRefreshSoon(60);
  }

  // ---------- 入口统计 ----------
  function updateEntry(grade) {
    var entry = $("maEntry");
    if (entry && grade !== undefined && grade !== null) {
      if (Number(grade) !== 1) {
        entry.classList.add("hidden");
        entry.setAttribute("aria-hidden", "true");
      } else {
        entry.classList.remove("hidden");
        entry.removeAttribute("aria-hidden");
      }
    }
    var st = $("maEntryStats");
    if (!st || !store) return;
    var done = 0;
    for (var i = 0; i < LEVELS.length; i++) if (levelDone(LEVELS[i].num)) done++;
    if (done >= LEVELS.length && LEVELS.length) {
      st.textContent = "全部通关 · ⭐ " + totalStars() + "/90 · 贴纸 " + stickerCount() + "/12";
    } else if (done > 0) {
      st.textContent = "已通关 " + done + "/" + LEVELS.length + " · ⭐ " + totalStars() + "/90 · 待复习 " + mistakeCount() + " 题";
    } else {
      st.textContent = LEVELS.length + " 关等你来闯 · 先摘星星，再收集 12 枚贴纸";
    }
  }

  // ---------- 事件与生命周期 ----------
  function openMathAdventure() {
    stopSpeakingSafe();
    renderMap();
    if (window.showScreen) window.showScreen("math-adventure");
    tvRefreshSoon(60);
  }
  function goMathList() {
    clearSpeakTimer();
    stopSpeakingSafe();
    flushGateCorrect();
    pausedForReward = false;
    view.mode = "map";
    view.current = null;
    syncPageMode();
    if (window.showScreen) window.showScreen("math");
    if (window.MathApp && window.MathApp.backToTopics) {
      try { window.MathApp.backToTopics(); } catch (e) {}
    }
    updateEntry();
    tvRefreshSoon(50);
  }
  function leaveCurrentToMap() {
    clearSpeakTimer();
    stopSpeakingSafe();
    flushGateCorrect();
    view.mode = "map";
    view.current = null;
    view.level = null;
    view.result = null;
    syncPageMode();
    renderMap();
  }
  function handleBack() {
    if (view.mode === "play") { leaveCurrentToMap(); return true; }
    if (view.mode === "result") { renderMap(); return true; }
    goMathList();
    return true;
  }
  function leave() {
    clearSpeakTimer();
    stopSpeakingSafe();
    flushGateCorrect();
    pausedForReward = false;
    if (view.mode === "play") view.mode = "idle";
    syncPageMode();
  }
  function pauseForReward() {
    if (view.mode !== "play") { pausedForReward = false; return false; }
    if (!pausedForReward) {
      pausedForReward = true;
      clearSpeakTimer();
      stopSpeakingSafe();
      flushGateCorrect();
      syncPageMode();
    }
    return true;
  }
  function resumeAfterReward() {
    if (!pausedForReward) { syncPageMode(); return; }
    pausedForReward = false;
    syncPageMode();
    if (window.__tvRefreshSoon) window.__tvRefreshSoon(60);
  }
  function reset() {
    clearSpeakTimer();
    stopSpeakingSafe();
    if (gateFlushTimer) { clearTimeout(gateFlushTimer); gateFlushTimer = null; }
    pendingGateCorrect = 0;
    store = defaultStore();
    try { localStorage.removeItem(KEY); } catch (e) {}
    pausedForReward = false;
    view.mode = "map";
    view.result = null;
    view.current = null;
    view.level = null;
    view.questions = [];
    syncPageMode();
    if ($("math-adventure-screen") && $("math-adventure-screen").classList.contains("active")) renderMap();
    else updateEntry(currentMathGrade());
  }

  function onClick(e) {
    var target = e.target;
    while (target && target !== document && !(target.getAttribute && target.getAttribute("data-ma-action"))) target = target.parentNode;
    if (!target || target === document || !target.getAttribute) return;
    var action = target.getAttribute("data-ma-action");
    if (!action) return;
    if (target.disabled) return;
    if (action === "back-list") {
      goMathList();
    } else if (action === "back-map") {
      leaveCurrentToMap();
    } else if (action === "continue") {
      startLevel(nextLevelNum());
    } else if (action === "level") {
      var num = parseInt(target.getAttribute("data-level"), 10);
      if (!num) return;
      if (!levelUnlocked(num)) {
        if (window.AdventureMap) window.AdventureMap.lockedFeedback($("maMapView"), target);
        return;
      }
      startLevel(num);
    } else if (action === "tap-char") {
      speakTapText(target.getAttribute("data-text"));
    } else if (action === "speak") {
      speakQuestion(view.current);
    } else if (action === "option") {
      onOptionClick(target);
    } else if (action === "next") {
      nextQuestion();
    } else if (action === "replay") {
      if (view.result) startLevel(view.result.levelNum);
    } else if (action === "next-level") {
      if (view.result) startLevel(view.result.levelNum + 1);
    } else if (action === "map") {
      renderMap();
    }
  }

  function init() {
    buildBank();
    buildLevels();
    loadStore();
    updateEntry(currentMathGrade());
    var entry = $("maEntry");
    if (entry) entry.addEventListener("click", function (ev) { ev.preventDefault(); openMathAdventure(); });
    var screen = $("math-adventure-screen");
    if (screen) screen.addEventListener("click", onClick);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.MathAdventureApp = {
    open: openMathAdventure,
    leave: leave,
    handleBack: handleBack,
    reset: reset,
    updateEntry: updateEntry,
    isPlaying: function () {
      var scr = $("math-adventure-screen");
      return !!(scr && scr.classList.contains("active") && view.mode === "play" && !pausedForReward);
    },
    pauseForReward: pauseForReward,
    resumeAfterReward: resumeAfterReward,
    isPausedForReward: function () { return pausedForReward; },
    getDebugState: function () {
      var q = view.current;
      return {
        mode: view.mode,
        level: view.level ? view.level.num : 0,
        qIndex: view.qIndex,
        qTotal: view.questions.length,
        kind: q ? q.kind : "",
        topic: q ? q.topic : "",
        short: q ? q.short : "",
        stem: q ? q.stem : "",
        answer: q ? q.answer : "",
        options: q ? q.options.slice() : [],
        hasImage: !!(q && q.image),
        answered: view.currentAnswered,
        stars: view.result ? view.result.stars : 0,
        resultLevel: view.result ? view.result.levelNum : 0,
        gateCorrect: view.gateCorrect,
        pendingGateCorrect: pendingGateCorrect,
        levels: LEVELS.map(function (l) { return { num: l.num, title: l.title, topic: l.topic, qids: l.qids.slice() }; }),
        store: JSON.parse(JSON.stringify(store))
      };
    }
  };
})();