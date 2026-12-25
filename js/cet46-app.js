/* =========================================================
   四六级 · 成人独立学习模块（v2.20）
   独立界面 / 独立 cet46_ 存储 / CET4+CET6 离线词库 / 原创双语文章
   点词发音+中文释义 / 先测后学 / 艾宾浩斯间隔复习 / 每日计划
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var PROFILE_KEY = "cet46_profile_v1";
  var WORDS_KEY = "cet46_words_v1";
  var STAGES = [
    10 * 60 * 1000,
    24 * 60 * 60 * 1000,
    2 * 24 * 60 * 60 * 1000,
    4 * 24 * 60 * 60 * 1000,
    7 * 24 * 60 * 60 * 1000,
    15 * 24 * 60 * 60 * 1000,
    30 * 24 * 60 * 60 * 1000,
    60 * 24 * 60 * 60 * 1000
  ];
  var STAGE_LABELS = ["10分钟", "1天", "2天", "4天", "7天", "15天", "30天", "60天"];
  var DAILY_OPTIONS = [10, 20, 30, 50];
  var LEVEL_NAMES = { cet4: "CET-4 四级", cet6: "CET-6 六级" };

  var dict = null;
  var dictReady = false;
  var dataLoading = false;
  var dataQueue = [];

  var state = {
    loaded: false,
    opening: false,
    level: "cet4",
    tab: "articles",
    view: "list",
    articleId: null,
    showSentenceZh: true,
    newSession: null,
    reviewSession: null,
    popup: null,
    profile: null,
    words: {},
    toastTimer: null
  };

  // ---------- 小工具 ----------
  function pad2(n) { return n < 10 ? "0" + n : "" + n; }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function dayKey(ts) {
    var d = new Date(ts);
    return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
  }
  function todayKey() { return dayKey(Date.now()); }
  function formatDue(ts) {
    if (!ts) return "";
    var d = new Date(ts);
    var now = new Date();
    var time = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
    if (dayKey(ts) === dayKey(now.getTime())) return "今天 " + time;
    var tmr = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    if (dayKey(ts) === dayKey(tmr.getTime())) return "明天 " + time;
    return (d.getMonth() + 1) + "月" + d.getDate() + "日 " + time;
  }
  function showToast(msg) {
    var old = document.querySelector(".cet-toast");
    if (old) old.remove();
    var el = document.createElement("div");
    el.className = "cet-toast";
    el.textContent = msg;
    document.body.appendChild(el);
    window.setTimeout(function () { if (el && el.parentNode) el.parentNode.removeChild(el); }, 2200);
  }

  // ---------- 数据加载 ----------
  function loadScript(src, onLoad, onError) {
    var s = document.createElement("script");
    s.src = src;
    s.async = false;
    s.onload = function () { if (onLoad) onLoad(); };
    s.onerror = function () { if (onError) onError(src); };
    document.head.appendChild(s);
  }
  function ensureData(cb, onError) {
    if (window.CET_WORDS && window.CET_ARTICLES) {
      buildDict();
      if (cb) cb();
      return;
    }
    if (cb) dataQueue.push(cb);
    if (dataLoading) { if (onError) dataQueue.push({ __error: onError }); return; }
    dataLoading = true;
    var fail = function (src) {
      dataLoading = false;
      var q = dataQueue.slice();
      dataQueue = [];
      q.forEach(function (fn) {
        if (typeof fn === "function") fn(new Error("load failed: " + src));
        else if (fn && fn.__error) fn.__error();
      });
    };
    loadScript("js/cet46-words-data.js", function () {
      loadScript("js/cet46-articles.js", function () {
        dataLoading = false;
        buildDict();
        var q = dataQueue.slice();
        dataQueue = [];
        q.forEach(function (fn) { if (typeof fn === "function") fn(); });
      }, fail);
    }, fail);
  }

  function buildDict() {
    if (dictReady) return;
    dict = {};
    (window.CET_WORDS || []).forEach(function (arr) {
      if (!arr || !arr[0]) return;
      var k = String(arr[0]).toLowerCase();
      if (!dict[k]) dict[k] = { w: arr[0], us: arr[1] || "", uk: arr[2] || "", zh: arr[3] || [] };
    });
    var supp = window.CET_SUPP || {};
    Object.keys(supp).forEach(function (k0) {
      var k = normalizeWord(k0);
      if (!k || dict[k]) return;
      var a = supp[k0] || [];
      if (a && !Array.isArray(a) && typeof a === "object") {
        dict[k] = { w: a.w || k0, us: a.us || "", uk: a.uk || "", zh: a.zh || [] };
      } else {
        dict[k] = { w: k0, us: a[0] || "", uk: a[1] || "", zh: a[2] || [] };
      }
    });
    dictReady = true;
  }

  // ---------- 本地存储（只使用 cet46_ 前缀） ----------
  function defaultProfile() {
    return {
      version: 1, level: "cet4", dailyNew: 20,
      studyDays: {}, readArticles: {}, quizStats: { right: 0, wrong: 0 }
    };
  }
  function loadProfile() {
    var p = defaultProfile();
    try {
      var raw = localStorage.getItem(PROFILE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          p.level = parsed.level === "cet6" ? "cet6" : "cet4";
          p.dailyNew = DAILY_OPTIONS.indexOf(Number(parsed.dailyNew)) >= 0 ? Number(parsed.dailyNew) : 20;
          p.studyDays = parsed.studyDays && typeof parsed.studyDays === "object" ? parsed.studyDays : {};
          p.readArticles = parsed.readArticles && typeof parsed.readArticles === "object" ? parsed.readArticles : {};
          p.quizStats = parsed.quizStats && typeof parsed.quizStats === "object"
            ? { right: Number(parsed.quizStats.right) || 0, wrong: Number(parsed.quizStats.wrong) || 0 }
            : { right: 0, wrong: 0 };
        }
      }
    } catch (e) { p = defaultProfile(); }
    state.profile = p;
    state.level = p.level;
  }
  function saveProfile() {
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(state.profile)); } catch (e) {}
  }
  function loadWords() {
    var words = {};
    try {
      var raw = localStorage.getItem(WORDS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          Object.keys(parsed).forEach(function (k) {
            var e = parsed[k];
            if (!e || typeof e !== "object") return;
            words[normalizeWord(k)] = {
              stage: Math.max(0, Math.min(STAGES.length - 1, Number(e.stage) || 0)),
              dueAt: Number(e.dueAt) || 0,
              firstLearnedAt: Number(e.firstLearnedAt) || 0,
              lastSeenAt: Number(e.lastSeenAt) || 0,
              right: Number(e.right) || 0,
              wrong: Number(e.wrong) || 0,
              fuzzy: Number(e.fuzzy) || 0,
              quizRight: Number(e.quizRight) || 0,
              quizWrong: Number(e.quizWrong) || 0
            };
          });
        }
      }
    } catch (e) { words = {}; }
    state.words = words;
  }
  function saveWords() {
    try { localStorage.setItem(WORDS_KEY, JSON.stringify(state.words)); } catch (e) {}
  }
  function loadAll() {
    loadProfile();
    loadWords();
    buildDict();
    state.loaded = true;
  }

  // ---------- 统计算法 ----------
  function markStudyToday() {
    if (!state.profile) return;
    state.profile.studyDays = state.profile.studyDays || {};
    state.profile.studyDays[todayKey()] = true;
    saveProfile();
  }
  function calcStreak() {
    var days = (state.profile && state.profile.studyDays) || {};
    var d = new Date();
    if (!days[dayKey(d.getTime())]) {
      d.setDate(d.getDate() - 1);
      if (!days[dayKey(d.getTime())]) return 0;
    }
    var count = 0;
    while (days[dayKey(d.getTime())]) {
      count++;
      d.setDate(d.getDate() - 1);
    }
    return count;
  }
  function todayNewCount() {
    var today = todayKey();
    var count = 0;
    Object.keys(state.words).forEach(function (k) {
      var w = state.words[k];
      if (w && w.firstLearnedAt && dayKey(w.firstLearnedAt) === today) count++;
    });
    return count;
  }
  function dueKeys() {
    var now = Date.now();
    return Object.keys(state.words).filter(function (k) {
      var w = state.words[k];
      return !!(w && w.dueAt && w.dueAt <= now && dict && dict[k]);
    }).sort(function (a, b) { return (state.words[a].dueAt || 0) - (state.words[b].dueAt || 0); });
  }
  function nextDueAt() {
    var now = Date.now();
    var min = 0;
    Object.keys(state.words).forEach(function (k) {
      var w = state.words[k];
      if (w && w.dueAt && w.dueAt > now && (!min || w.dueAt < min)) min = w.dueAt;
    });
    return min;
  }
  function masteredCount() {
    var n = 0;
    Object.keys(state.words).forEach(function (k) { if ((state.words[k].stage || 0) >= 6) n++; });
    return n;
  }
  function learnedCount() {
    var n = 0;
    Object.keys(state.words).forEach(function (k) { if (state.words[k] && state.words[k].firstLearnedAt) n++; });
    return n;
  }
  function articlesFor(level) {
    return (window.CET_ARTICLES || []).filter(function (a) { return a.level === level; });
  }
  function getArticle(id) {
    var list = window.CET_ARTICLES || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  // ---------- 自动分句与长篇文章规范化（v2.34）----------
  // 兼容两种文章格式：
  // 1) 精读短文：paras = [ [ [英文句, 中文句], ... ], ... ]
  // 2) 长篇精读：paras = [ { text: "一整段英文，多句话", zh: ["第一句译文", "第二句译文", ...] }, ... ]
  // 长篇段落不手工拆句，由 splitEnglishSentences() 按标点、引号与常见缩写自动识别每句话的范围。
  var SENTENCE_ABBREV = {
    mr: 1, mrs: 1, ms: 1, dr: 1, prof: 1, sr: 1, jr: 1, st: 1, vs: 1, etc: 1,
    no: 1, fig: 1, inc: 1, ltd: 1, co: 1, dept: 1, univ: 1, approx: 1, mt: 1, ft: 1,
    gen: 1, gov: 1, sen: 1, rep: 1, capt: 1, col: 1, lt: 1, sgt: 1, rev: 1, hon: 1,
    est: 1, al: 1, ed: 1, eds: 1, vol: 1, pp: 1, ch: 1, sec: 1
  };
  function isSentenceAbbrev(rawWord) {
    var raw = String(rawWord || "");
    var w = raw.toLowerCase().replace(/^["'“‘(\[]+/, "");
    if (!w) return false;
    if (SENTENCE_ABBREV[w]) return true;
    if (/^(?:[a-z]\.)+[a-z]$/.test(w)) return true; // U.S / e.g / i.e / p.m
    if (/^[a-z]$/.test(w) && /[A-Z]/.test(raw)) return true; // 人名首字母 J. K.
    return false;
  }
  function splitEnglishSentences(text) {
    text = String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    if (!text) return [];
    var out = [];
    var start = 0, i = 0, n = text.length;
    var ENDERS = ".!?…。！？";
    while (i < n) {
      var ch = text.charAt(i);
      if (ENDERS.indexOf(ch) < 0) { i++; continue; }
      // 3.14、10.30 这类数字中的点不视为句末
      if (ch === "." && i > 0 && /\d/.test(text.charAt(i - 1)) && i + 1 < n && /\d/.test(text.charAt(i + 1))) {
        i++; continue;
      }
      // Mr. / Dr. / U.S. / e.g. 等缩写点不视为句末
      if (ch === ".") {
        var ws = i;
        while (ws > start && !/\s/.test(text.charAt(ws - 1))) ws--;
        if (isSentenceAbbrev(text.slice(ws, i))) { i++; continue; }
      }
      var j = i + 1;
      while (j < n && ENDERS.indexOf(text.charAt(j)) >= 0) j++;
      // 把句末标点后的引号、括号一起算进本句范围
      while (j < n && "\"'”’)]}".indexOf(text.charAt(j)) >= 0) j++;
      var k = j;
      while (k < n && /\s/.test(text.charAt(k))) k++;
      var next = k < n ? text.charAt(k) : "";
      var boundary = (k >= n) || !/[a-z]/.test(next);
      if (ch === "." && k < n && /[a-z]/.test(next)) boundary = false;
      if (boundary) {
        var seg = text.slice(start, j).trim();
        if (seg) out.push(seg);
        start = k;
        i = k;
        continue;
      }
      i = j;
    }
    var rest = text.slice(start).trim();
    if (rest) out.push(rest);
    return out;
  }
  function articleParaPairs(para) {
    if (Array.isArray(para)) {
      return para.filter(function (pair) { return Array.isArray(pair) && pair.length; });
    }
    if (para && typeof para === "object" && typeof para.text === "string") {
      var sents = splitEnglishSentences(para.text);
      var zhs = para.zh || [];
      return sents.map(function (en, idx) {
        return [en, zhs[idx] || ""];
      });
    }
    return [];
  }
  function articleParas(a) {
    return ((a && a.paras) || []).map(articleParaPairs).filter(function (p) { return p.length; });
  }
  function articleSentenceCount(a) {
    var n = 0;
    articleParas(a).forEach(function (p) { n += p.length; });
    return n;
  }
  function articleWordCount(a) {
    var n = 0;
    articleParas(a).forEach(function (p) {
      p.forEach(function (s) { n += String((s && s[0]) || "").split(/\s+/).filter(Boolean).length; });
    });
    return n;
  }
  function articleMinutes(a) {
    return Math.max(1, Math.round(articleWordCount(a) / 130));
  }
  function readArticleCount(level) {
    var n = 0;
    articlesFor(level).forEach(function (a) { if (state.profile.readArticles[a.id]) n++; });
    return n;
  }

  // ---------- 词典与释义 ----------
  function normalizeWord(raw) {
    return String(raw || "").toLowerCase().replace(/[’`]/g, "'").replace(/^[-']+|[-']+$/g, "").trim();
  }
  function lookupWord(raw) {
    buildDict();
    var original = String(raw || "").trim();
    var key = normalizeWord(original);
    if (!key) return null;
    var found = null, foundKey = key;
    if (dict[key]) { found = dict[key]; foundKey = key; }
    if (!found && key.slice(-2) === "'s") {
      var b = key.slice(0, -2);
      if (dict[b]) { found = dict[b]; foundKey = b; }
    }
    if (!found && key.slice(-1) === "'") {
      var b2 = key.slice(0, -1);
      if (dict[b2]) { found = dict[b2]; foundKey = b2; }
    }
    if (!found && key.indexOf("'") >= 0) {
      var noAp = key.replace(/'/g, "");
      if (dict[noAp]) { found = dict[noAp]; foundKey = noAp; }
    }
    if (!found && key.indexOf("-") >= 0) {
      var parts = key.split("-").filter(Boolean);
      var items = [];
      var ok = parts.length > 1;
      for (var i = 0; i < parts.length; i++) {
        if (dict[parts[i]]) items.push(dict[parts[i]]);
        else { ok = false; break; }
      }
      if (ok) {
        var zhParts = items.map(function (it, idx) { return parts[idx] + "：" + shortMeaning(it); });
        return {
          w: original || key, us: items[0].us || "", uk: items[0].uk || "",
          zh: [zhParts.join("；")], key: key, composite: true
        };
      }
    }
    if (!found) return null;
    return { w: found.w, us: found.us, uk: found.uk, zh: found.zh, key: foundKey, raw: original };
  }
  function shortMeaning(entry) {
    if (!entry || !entry.zh || !entry.zh.length) return "";
    var z = String(entry.zh[0]).replace(/\s+/g, " ").trim();
    if (z.length > 54) z = z.slice(0, 53) + "…";
    return z;
  }
  function formatPhon(entry) {
    if (!entry) return "";
    var us = String(entry.us || "").trim();
    var uk = String(entry.uk || "").trim();
    if (us && uk && us !== uk) return "美 /" + us + "/ · 英 /" + uk + "/";
    if (us) return "美 /" + us + "/";
    if (uk) return "英 /" + uk + "/";
    return "";
  }
  function getQuizOptions(wordOrKey, exclude) {
    buildDict();
    var target = lookupWord(wordOrKey);
    if (!target) return null;
    var correct = shortMeaning(target);
    if (!correct) return null;
    var used = {};
    used[correct] = true;
    if (exclude) {
      if (Array.isArray(exclude)) {
        for (var ei = 0; ei < exclude.length; ei++) { if (exclude[ei]) used[String(exclude[ei])] = true; }
      } else if (typeof exclude === "object") {
        Object.keys(exclude).forEach(function (k) { if (exclude[k]) used[String(k)] = true; });
      }
    }
    var picks = [];
    var levelKeys = (window.CET_BOOKS && window.CET_BOOKS[state.level]) || [];
    var tries = 0;
    while (picks.length < 3 && tries < 800 && levelKeys.length) {
      tries++;
      var k = levelKeys[Math.floor(Math.random() * levelKeys.length)];
      if (!k || k === target.key) continue;
      var e = dict[k];
      if (!e) continue;
      var m = shortMeaning(e);
      if (!m || used[m]) continue;
      used[m] = true;
      picks.push(m);
    }
    if (picks.length < 3) {
      var allKeys = Object.keys(dict);
      tries = 0;
      while (picks.length < 3 && tries < 2500) {
        tries++;
        var k2 = allKeys[Math.floor(Math.random() * allKeys.length)];
        if (!k2 || k2 === target.key) continue;
        var e2 = dict[k2];
        if (!e2) continue;
        var m2 = shortMeaning(e2);
        if (!m2 || used[m2]) continue;
        used[m2] = true;
        picks.push(m2);
      }
    }
    if (picks.length < 3) return null;
    var options = shuffle([correct].concat(picks));
    return { correct: correct, options: options, word: target.w, entry: target };
  }

  // ---------- 渲染：头部/底部/主体 ----------
  function syncHeader() {
    if (!state.profile) return;
    var hs = $("cetHeaderStat");
    if (hs) hs.textContent = "今日 " + todayNewCount() + "/" + state.profile.dailyNew + " · 复习 " + dueKeys().length;
    var sb = $("cetSoundBtn");
    if (sb) {
      var on = window.isSoundOn ? window.isSoundOn() : true;
      sb.textContent = on ? "🔊" : "🔇";
      sb.classList.toggle("off", !on);
      sb.setAttribute("aria-label", on ? "声音开" : "声音关");
    }
  }
  function syncTabsAndLevels() {
    document.querySelectorAll(".cet-nav-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-cet-tab") === state.tab);
    });
    ["cetLevel4", "cetLevel6"].forEach(function (id) {
      var b = $(id);
      if (b) b.classList.toggle("active", b.getAttribute("data-level") === state.level);
    });
  }
  function dashboardHtml() {
    var today = todayNewCount();
    var daily = state.profile.dailyNew;
    var due = dueKeys().length;
    var master = masteredCount();
    var streak = calcStreak();
    return '<div class="cet-dashboard">' +
      '<button type="button" class="cet-dash-item" data-action="goto-tab" data-tab="words"><b>' + today + '<small>/' + daily + '</small></b><span>今日新词</span></button>' +
      '<button type="button" class="cet-dash-item" data-action="goto-tab" data-tab="review"><b>' + due + '</b><span>待复习</span></button>' +
      '<div class="cet-dash-item"><b>' + master + '</b><span>已掌握</span></div>' +
      '<div class="cet-dash-item"><b>' + streak + '<small>天</small></b><span>连续打卡</span></div>' +
      '</div>';
  }

  function renderAll(resetTop) {
    if (!state.profile || !dictReady) return;
    stopSentenceSpeech(true);
    syncHeader();
    syncTabsAndLevels();
    renderBody();
    if (resetTop !== false) {
      var b = $("cetBody");
      if (b) b.scrollTop = 0;
    }
  }
  function renderBody() {
    var body = $("cetBody");
    if (!body) return;
    if (state.tab === "articles") {
      if (state.view === "reader") renderReader(body);
      else renderArticles(body);
    } else if (state.tab === "words") {
      renderWords(body);
    } else if (state.tab === "review") {
      renderReview(body);
    } else {
      renderProfile(body);
    }
  }

  // ---------- 文章列表 ----------
  function renderArticles(body) {
    var list = articlesFor(state.level);
    var read = readArticleCount(state.level);
    var longCount = list.filter(function (a) { return !!a.long; }).length;
    var html = dashboardHtml();
    html += '<div class="cet-section-head">' +
      '<div><h3>' + LEVEL_NAMES[state.level] + ' · 双语精读</h3>' +
      '<p>' + list.length + ' 篇原创文章' + (longCount ? '（含 ' + longCount + ' 篇长篇）' : '') + ' · 点词发音/释义 · 自动分句与整句朗读</p></div>' +
      '<span class="cet-pill">已读 ' + read + '/' + list.length + '</span></div>';
    html += '<div class="cet-article-list">';
    list.forEach(function (a) {
      var isRead = !!state.profile.readArticles[a.id];
      var wc = articleWordCount(a);
      var sc = articleSentenceCount(a);
      var mins = articleMinutes(a);
      html += '<button type="button" class="cet-article-card' + (a.long ? ' is-long' : '') + '" data-action="open-article" data-id="' + esc(a.id) + '">' +
        '<span class="cet-art-icon">' + esc(a.icon || "📖") + '</span>' +
        '<span class="cet-art-main">' +
          '<span class="cet-art-top"><b class="cet-art-title">' + esc(a.title) + '</b>' +
            (a.long ? '<span class="cet-read-tag long">长篇</span>' : '') +
            (isRead ? '<span class="cet-read-tag">已读</span>' : '') + '</span>' +
          '<span class="cet-art-zh">' + esc(a.titleZh) + '</span>' +
          '<span class="cet-art-desc">' + esc(a.desc || "") + '</span>' +
          '<span class="cet-art-meta"><span class="cet-chip">' + esc(a.topic) + '</span>' +
            '<span class="cet-chip">' + wc + ' 词</span>' +
            (a.long
              ? '<span class="cet-chip cet-chip-long">' + sc + ' 句 · 约 ' + mins + ' 分钟</span>'
              : '<span class="cet-chip">逐句译文</span>') +
          '</span>' +
        '</span>' +
        '<span class="cet-art-arrow">›</span>' +
      '</button>';
    });
    html += '</div>';
    html += '<div class="cet-foot-note">📚 每篇含全文翻译与逐句翻译；点英文单词可听发音、看音标和中文释义；点句内空白处或「🔊 读整句」可自动识别整句范围并朗读</div>';
    body.innerHTML = html;
  }

  function renderEnglishTokens(sentence) {
    var re = /[A-Za-z]+(?:[-'’][A-Za-z]+)*/g;
    var out = "";
    var last = 0;
    var m;
    while ((m = re.exec(sentence)) !== null) {
      out += esc(sentence.slice(last, m.index));
      out += '<span class="cet-token" data-word="' + esc(m[0]) + '">' + esc(m[0]) + '</span>';
      last = m.index + m[0].length;
    }
    out += esc(sentence.slice(last));
    return out;
  }

  // ---------- 整句朗读（v2.33）----------
  var activeSentenceSpeech = null;
  function clearSentenceHighlight(block) {
    if (block && block.classList) block.classList.remove("reading");
  }
  function resetSentenceBtn(btn, block) {
    if (btn) {
      btn.classList.remove("speaking");
      btn.textContent = "🔊 读整句";
      btn.setAttribute("aria-label", "朗读整句");
    }
    clearSentenceHighlight(block);
  }
  function stopSentenceSpeech(stopAudio) {
    var cur = activeSentenceSpeech;
    activeSentenceSpeech = null;
    if (cur) {
      if (cur.timer) { clearTimeout(cur.timer); cur.timer = null; }
      resetSentenceBtn(cur.btn, cur.block);
    }
    if (stopAudio && window.stopSpeaking) { try { window.stopSpeaking(); } catch (e) {} }
  }
  function speakSentenceText(text, btn, block) {
    text = String(text || "").replace(/\s+/g, " ").trim();
    if (!text) { showToast("这一句暂时没有可朗读的内容"); return; }
    if (window.isSoundOn && !window.isSoundOn()) {
      showToast("声音已关闭，先点右上角 🔊 打开声音哦");
      return;
    }
    if (!block && btn && btn.closest) block = btn.closest(".cet-sentence-block");
    if (!btn && block && block.querySelector) btn = block.querySelector(".cet-sent-speak");
    if (activeSentenceSpeech && activeSentenceSpeech.btn === btn) {
      stopSentenceSpeech(true);
      return;
    }
    stopSentenceSpeech(true);
    var session = { btn: btn, block: block, text: text, timer: null };
    activeSentenceSpeech = session;
    if (block && block.classList) block.classList.add("reading");
    if (btn) {
      btn.classList.add("speaking");
      btn.textContent = "⏹ 停止";
      btn.setAttribute("aria-label", "停止朗读整句");
    }
    function finish(success) {
      if (activeSentenceSpeech !== session) return;
      if (session.timer) { clearTimeout(session.timer); session.timer = null; }
      activeSentenceSpeech = null;
      resetSentenceBtn(btn, block);
      if (!success) showToast("整句朗读暂时不可用，请检查网络或系统语音");
    }
    if (!window.speakEnglish) { finish(false); return; }
    try {
      window.speakEnglish(text, function () { finish(true); }, function () { finish(false); });
    } catch (e) { finish(false); return; }
    // 兜底：防止部分电视/系统 TTS 不触发 onend，按钮一直卡在“停止”
    session.timer = setTimeout(function () {
      if (activeSentenceSpeech === session) finish(true);
    }, Math.max(12000, text.length * 160));
  }

  // ---------- 文章阅读器 ----------
  function renderReader(body) {
    var a = getArticle(state.articleId);
    if (!a) { state.view = "list"; renderArticles(body); return; }
    var list = articlesFor(state.level);
    var num = 0;
    list.forEach(function (x, i) { if (x.id === a.id) num = i + 1; });
    var paras = articleParas(a);
    var wc = articleWordCount(a);
    var sc = articleSentenceCount(a);
    var mins = articleMinutes(a);
    var on = state.showSentenceZh;
    var html = '<div class="cet-reader-top">' +
      '<button type="button" class="cet-back-link" data-action="back-articles">‹ 文章列表</button>' +
      '<span class="cet-reader-pos">' + LEVEL_NAMES[state.level] + ' · ' + pad2(num) + '/' + pad2(list.length) + '</span></div>';
    html += '<article class="cet-article-reader">' +
      '<div class="cet-article-hero"><div class="cet-hero-icon">' + esc(a.icon || "📖") + '</div>' +
      '<div class="cet-hero-text"><h2>' + esc(a.title) + '</h2><p>' + esc(a.titleZh) + '</p>' +
      '<div class="cet-art-meta"><span class="cet-chip">' + esc(a.topic) + '</span>' +
        (a.long ? '<span class="cet-chip cet-chip-long">长篇 · 约 ' + mins + ' 分钟</span>' : '') +
        '<span class="cet-chip">' + wc + ' 词</span><span class="cet-chip">' + paras.length + ' 段 · ' + sc + ' 句</span></div></div></div>';
    html += '<div class="cet-reader-tools">' +
      '<button type="button" class="cet-tool-btn' + (on ? " on" : "") + '" data-action="toggle-zh">' + (on ? "▣" : "▢") + ' 逐句译文：' + (on ? "开" : "关") + '</button>' +
      '<button type="button" class="cet-tool-btn" data-action="full-trans">🌐 全文翻译</button>' +
      '<span class="cet-auto-chip" aria-label="已自动识别句子数量">✨ 自动分句 · 共 ' + sc + ' 句</span></div>';
    html += '<div class="cet-article-body">';
    var globalIdx = 0;
    paras.forEach(function (pairs, pIdx) {
      html += '<div class="cet-para" data-para-index="' + pIdx + '">';
      pairs.forEach(function (pair, sIdx) {
        var n = globalIdx + 1;
        html += '<div class="cet-sentence-block" id="cetSent' + pIdx + '_' + sIdx + '" data-sentence-index="' + globalIdx + '" data-sentence-text="' + esc(pair[0]) + '">' +
          '<div class="cet-sentence-row">' +
            '<div class="cet-sentence" data-action="speak-sentence" aria-label="朗读第 ' + n + ' 句">' + renderEnglishTokens(pair[0]) + '</div>' +
            '<button type="button" class="cet-sent-speak" data-action="speak-sentence" aria-label="朗读第 ' + n + ' 句">🔊 读整句</button>' +
          '</div>';
        if (on) html += '<div class="cet-sent-zh">' + esc(pair[1] || "") + '</div>';
        html += '</div>';
        globalIdx++;
      });
      html += '</div>';
    });
    html += '</div>';
    html += '<div class="cet-reader-tip">💡 自动分句已识别每句话的范围：点击句子中的空白标点或右侧「🔊 读整句」可整句朗读，正在朗读的句子会高亮；点击英文单词可听发音、看音标与中文释义（词义与整句朗读互斥，点词会停止整句）。四六级模块点词后约 60 秒会弹出单词小测，答对才能继续。</div>';
    html += '</article>';
    body.innerHTML = html;
  }

  function openWordPopup(raw, context) {
    var info = lookupWord(raw);
    if (!info) {
      showToast("暂未收录该词：" + raw);
      return;
    }
    state.popup = { raw: raw, entry: info, context: context || "" };
    $("cetWordText").textContent = info.w;
    $("cetWordPhon").textContent = formatPhon(info) || "暂无音标";
    $("cetWordZh").innerHTML = (info.zh && info.zh.length)
      ? info.zh.map(function (z) { return '<div class="cet-zh-line">' + esc(z) + '</div>'; }).join("")
      : '<div class="cet-zh-line">暂无释义</div>';
    $("cetWordCtx").textContent = context ? "原句：" + context : "";
    $("cetWordModal").classList.remove("hidden");
    stopSentenceSpeech(false);
    // 只在四六级点词触发发音时交给四六级 60 秒小测 tracker
    if (window.Cet46Quiz && window.Cet46Quiz.track) window.Cet46Quiz.track(info.key || info.w);
    if (window.speakEnglish) window.speakEnglish(info.w);
  }
  function closeWordModal() {
    var m = $("cetWordModal");
    if (m) m.classList.add("hidden");
    state.popup = null;
  }
  function openTransModal() {
    var a = getArticle(state.articleId);
    if (!a) return;
    $("cetTransTitle").textContent = a.title + " · " + a.titleZh;
    var html = "";
    articleParas(a).forEach(function (para, idx) {
      html += '<div class="cet-trans-para"><span class="cet-trans-no">' + (idx + 1) + '</span>' + para.map(function (s) { return esc(s[1] || ""); }).join("") + '</div>';
    });
    $("cetTransBody").innerHTML = html;
    $("cetTransModal").classList.remove("hidden");
  }
  function closeTransModal() {
    var m = $("cetTransModal");
    if (m) m.classList.add("hidden");
  }

  // ---------- 背单词：方案与先测后学 ----------
  function unlearnedKeys() {
    var keys = (window.CET_BOOKS && window.CET_BOOKS[state.level]) || [];
    return keys.filter(function (k) { return !state.words[k] && dict[k]; });
  }
  function remainingNewCount() {
    var dailyLeft = Math.max(0, state.profile.dailyNew - todayNewCount());
    return Math.min(dailyLeft, unlearnedKeys().length);
  }
  function prepareNewQuestion() {
    var ses = state.newSession;
    if (!ses) return;
    var key = ses.queue[ses.idx];
    ses.wordKey = key;
    ses.entry = lookupWord(key) || { w: key, us: "", uk: "", zh: [], key: key };
    var data = getQuizOptions(key);
    if (!data) {
      var m = shortMeaning(ses.entry) || "暂无释义";
      data = { correct: m, options: [m], entry: ses.entry };
    }
    ses.optionsData = data;
    ses.answered = false;
    ses.selected = -1;
    ses.correct = false;
  }
  function startNewSession() {
    var dailyLeft = state.profile.dailyNew - todayNewCount();
    if (dailyLeft <= 0) { showToast("今日新词计划已完成，去复习吧"); renderAll(); return; }
    var queue = unlearnedKeys().slice(0, dailyLeft);
    if (!queue.length) { showToast("当前级别词库已全部学完"); renderAll(); return; }
    state.newSession = {
      queue: queue, idx: 0, answered: false, selected: -1, correct: false,
      optionsData: null, wordKey: null, entry: null, spokenKey: null, todayStart: todayNewCount()
    };
    prepareNewQuestion();
    state.tab = "words";
    renderAll(true);
  }
  function renderWords(body) {
    if (state.newSession) { renderNewSession(body); return; }
    var daily = state.profile.dailyNew;
    var today = todayNewCount();
    var remain = remainingNewCount();
    var due = dueKeys().length;
    var learned = learnedCount();
    var pct = Math.min(100, Math.round(today / daily * 100));
    var exhausted = unlearnedKeys().length === 0;
    var btnText = remain > 0 ? ("开始学习今日新词（剩 " + remain + " 个）") : (exhausted ? "本级别词库已学完 ✓" : "今日新词已完成 ✓");
    var html = '<div class="cet-section-head"><div><h3>' + LEVEL_NAMES[state.level] + ' · 背单词</h3>' +
      '<p>先测后学 · 四选一 · 艾宾浩斯间隔复习</p></div>' +
      '<span class="cet-pill">已学 ' + learned + ' 词</span></div>';
    html += '<div class="cet-card cet-plan-card">' +
      '<div class="cet-plan-top"><div><span class="cet-label">今日新词计划</span>' +
        '<div class="cet-plan-big"><b>' + today + '</b><span>/ ' + daily + '</span></div></div>' +
        '<div class="cet-plan-side"><span>待复习 <b>' + due + '</b></span><span>已掌握 <b>' + masteredCount() + '</b></span></div></div>' +
      '<div class="cet-progress"><div style="width:' + pct + '%"></div></div>' +
      '<p class="cet-muted">每日新词量可在「我的」中调整为 10 / 20 / 30 / 50 个；四六级进度独立保存。</p>' +
      '<button type="button" class="cet-btn-primary" data-action="start-new"' + (remain <= 0 ? " disabled" : "") + '>' + btnText + '</button>' +
      (due > 0 ? '<button type="button" class="cet-btn-ghost" data-action="goto-tab" data-tab="review">🔁 去复习 ' + due + ' 个到期单词</button>' : '') +
    '</div>';
    html += '<div class="cet-info-card"><b>🧠 学习节奏</b>' +
      '<p>每个新词先看单词和音标并自动发音，再从 4 个中文释义中选一个。答错会立刻显示正确答案，并把该词放入 10 分钟后的复习队列；之后按 10 分钟 → 1 天 → 2 天 → 4 天 → 7 天 → 15 天 → 30 天 → 60 天逐步拉长间隔。</p></div>';
    body.innerHTML = html;
  }
  function renderNewSession(body) {
    var ses = state.newSession;
    if (!ses) { state.newSession = null; renderWords(body); return; }
    var entry = ses.entry || lookupWord(ses.wordKey) || { w: ses.wordKey, us: "", uk: "", zh: [] };
    var info = ses.optionsData || { correct: "", options: [] };
    var pos = ses.idx + 1;
    var total = ses.queue.length;
    var today = todayNewCount();
    var daily = state.profile.dailyNew;
    var optsHtml = (info.options || []).map(function (opt, i) {
      var cls = "cet-new-opt";
      if (ses.answered) {
        if (opt === info.correct) cls += " correct";
        else if (i === ses.selected) cls += " wrong";
        cls += " locked";
      }
      return '<button type="button" class="' + cls + '" data-action="answer-new" data-opt-index="' + i + '"' +
        (ses.answered ? " disabled" : "") + '>' + esc(opt) + '</button>';
    }).join("");
    var feedback = "";
    if (ses.answered) {
      if (ses.correct) {
        feedback = '<div class="cet-feedback good">✅ 答对了！10 分钟后会安排第一次复习</div>';
      } else {
        feedback = '<div class="cet-feedback bad">❌ 正确答案：<b>' + esc(info.correct) + '</b><br><small>已记录，10 分钟后会安排重学</small></div>';
      }
    }
    var nextText = ses.idx >= ses.queue.length - 1 ? "完成今日新词" : "下一个单词 →";
    var html = '<div class="cet-session-top"><button type="button" class="cet-back-link" data-action="cancel-new">‹ 退出背词</button>' +
      '<span class="cet-reader-pos">新词 ' + pos + '/' + total + ' · 今日 ' + today + '/' + daily + '</span></div>';
    html += '<div class="cet-word-card">' +
      '<div class="cet-word-card-head"><span class="cet-chip gold">先测后学</span><span class="cet-word-hint">看单词，选中文释义</span></div>' +
      '<div class="cet-word-main">' + esc(entry.w) + '</div>' +
      '<div class="cet-word-phon">' + esc(formatPhon(entry) || "暂无音标") + '</div>' +
      '<button type="button" class="cet-speak-btn" data-action="speak-current">🔊 听发音</button>' +
      '<div class="cet-new-options">' + optsHtml + '</div>' +
      feedback +
      (ses.answered ? '<button type="button" class="cet-btn-primary cet-next-btn" data-action="next-new">' + nextText + '</button>' : '') +
    '</div>';
    html += '<div class="cet-foot-note">答错没关系：会显示正确释义，并把这个词放入 10 分钟后的复习队列</div>';
    body.innerHTML = html;
    // 每个新词只自动读一次；答题后重新渲染同一词不会重复朗读
    if (ses.spokenKey !== ses.wordKey) {
      ses.spokenKey = ses.wordKey;
      if (window.speakEnglish) { try { window.speakEnglish(entry.w); } catch (e) {} }
    }
  }
  function answerNew(optIdx) {
    var ses = state.newSession;
    if (!ses || ses.answered) return;
    var info = ses.optionsData;
    if (!info || optIdx < 0 || optIdx >= info.options.length) return;
    var chosen = info.options[optIdx];
    var correct = chosen === info.correct;
    ses.selected = optIdx;
    ses.correct = correct;
    ses.answered = true;
    var now = Date.now();
    var key = ses.wordKey;
    var prev = state.words[key] || {};
    state.words[key] = {
      stage: 0,
      dueAt: now + STAGES[0],
      firstLearnedAt: prev.firstLearnedAt || now,
      lastSeenAt: now,
      right: (prev.right || 0) + (correct ? 1 : 0),
      wrong: (prev.wrong || 0) + (correct ? 0 : 1),
      fuzzy: prev.fuzzy || 0,
      quizRight: prev.quizRight || 0,
      quizWrong: prev.quizWrong || 0
    };
    saveWords();
    markStudyToday();
    if (window.playAnswerSound) {
      try {
        if (correct) window.playAnswerSound(true, 1, { voice: false, firstInSession: false });
        else window.playAnswerSound(false, 0, { voice: false });
      } catch (e) {}
    }
    renderAll(true);
  }
  function nextNew() {
    var ses = state.newSession;
    if (!ses || !ses.answered) return;
    if (ses.idx >= ses.queue.length - 1) {
      state.newSession = null;
      showToast("今日新词已完成，10 分钟后记得回来复习");
      renderAll(true);
      return;
    }
    ses.idx++;
    prepareNewQuestion();
    renderAll(true);
  }

  // ---------- 复习（艾宾浩斯） ----------
  function startReviewSession() {
    var due = dueKeys();
    if (!due.length) { showToast("目前没有到期单词"); renderAll(); return; }
    state.reviewSession = {
      queue: due, idx: 0, revealed: false,
      counts: { know: 0, fuzzy: 0, forgot: 0 },
      done: false, spokenKey: null
    };
    state.tab = "review";
    renderAll(true);
  }
  function renderReview(body) {
    if (state.reviewSession) { renderReviewSession(body); return; }
    var due = dueKeys();
    var next = nextDueAt();
    var html = '<div class="cet-section-head"><div><h3>' + LEVEL_NAMES[state.level] + ' · 间隔复习</h3>' +
      '<p>艾宾浩斯记忆曲线 · 认识 / 模糊 / 不认识</p></div>' +
      '<span class="cet-pill">待复习 ' + due.length + '</span></div>';
    html += '<div class="cet-card cet-plan-card">' +
      '<div class="cet-plan-top"><div><span class="cet-label">已到期待复习</span>' +
        '<div class="cet-plan-big"><b>' + due.length + '</b><span>词</span></div></div>' +
        '<div class="cet-plan-side"><span>已掌握 <b>' + masteredCount() + '</b></span><span>已学 <b>' + learnedCount() + '</b></span></div></div>' +
      '<button type="button" class="cet-btn-primary" data-action="start-review"' + (due.length ? "" : " disabled") + '>' +
        (due.length ? "开始复习（" + due.length + " 个）" : "暂无到期单词") + '</button>' +
      '<p class="cet-muted">' + (due.length
        ? "复习时先回忆释义，再点显示答案给自己评分；完成后按间隔阶梯安排下次复习。"
        : (next ? "下次复习：" + esc(formatDue(next)) : "还没有学习过单词，先去背单词吧")) + '</p>' +
      (due.length === 0 ? '<button type="button" class="cet-btn-ghost" data-action="goto-tab" data-tab="words">🧠 去背单词</button>' : '') +
    '</div>';
    html += '<div class="cet-stage-card"><b>📈 艾宾浩斯复习阶梯</b>' +
      '<div class="cet-stage-flow">' + STAGE_LABELS.map(function (l, i) {
        return '<span class="cet-stage-pill' + (i === 0 ? " first" : "") + '">' + l + '</span>' + (i < STAGE_LABELS.length - 1 ? '<i>→</i>' : '');
      }).join("") + '</div>' +
      '<p>新词答对或答错后 10 分钟首次复习。选择「认识」升一阶并拉长间隔；「模糊」保持当前阶段、缩短一半间隔；「不认识」退回 10 分钟重学。连续选择认识会逐步升至 60 天间隔。</p></div>';
    body.innerHTML = html;
  }
  function renderReviewSession(body) {
    var ses = state.reviewSession;
    if (!ses) { state.reviewSession = null; renderReview(body); return; }
    if (ses.done) {
      var c = ses.counts;
      var htmlDone = '<div class="cet-card cet-review-done">' +
        '<div class="cet-done-emoji">✅</div><h3>本轮复习完成</h3>' +
        '<div class="cet-review-counts"><span>认识 <b>' + c.know + '</b></span><span>模糊 <b>' + c.fuzzy + '</b></span><span>不认识 <b>' + c.forgot + '</b></span></div>' +
        '<p>记忆需要间隔回来：到期的单词会再次出现在复习队列里。</p>' +
        '<button type="button" class="cet-btn-primary" data-action="end-review">返回复习首页</button></div>';
      body.innerHTML = htmlDone;
      return;
    }
    var key = ses.queue[ses.idx];
    var entry = lookupWord(key) || { w: key, us: "", uk: "", zh: [], key: key };
    var stage = Math.max(0, Math.min(STAGE_LABELS.length - 1, (state.words[key] && state.words[key].stage) || 0));
    var pos = ses.idx + 1;
    var total = ses.queue.length;
    var html = '<div class="cet-session-top"><button type="button" class="cet-back-link" data-action="cancel-review">‹ 退出复习</button>' +
      '<span class="cet-reader-pos">复习 ' + pos + '/' + total + '</span></div>';
    html += '<div class="cet-word-card cet-review-card">' +
      '<div class="cet-word-card-head"><span class="cet-chip blue">第 ' + (stage + 1) + ' 阶 · ' + STAGE_LABELS[stage] + '</span>' +
        '<span class="cet-word-hint">' + (ses.revealed ? "回忆一下，再给自己评分" : "先回忆中文释义") + '</span></div>' +
      '<div class="cet-word-main">' + esc(entry.w) + '</div>' +
      '<div class="cet-word-phon">' + esc(formatPhon(entry) || "") + '</div>' +
      '<button type="button" class="cet-speak-btn" data-action="speak-review">🔊 听发音</button>';
    if (!ses.revealed) {
      html += '<button type="button" class="cet-btn-primary cet-reveal-btn" data-action="reveal-review">显示中文释义</button>';
    } else {
      html += '<div class="cet-review-zh">' + (entry.zh || []).map(function (z) {
        return '<div class="cet-zh-line">' + esc(z) + '</div>';
      }).join("") + '</div>' +
      '<div class="cet-rate-row">' +
        '<button type="button" class="cet-rate-btn know" data-action="rate-review" data-rate="know"><b>认识</b><small>升一阶<br>拉长间隔</small></button>' +
        '<button type="button" class="cet-rate-btn fuzzy" data-action="rate-review" data-rate="fuzzy"><b>模糊</b><small>保持阶段<br>缩短间隔</small></button>' +
        '<button type="button" class="cet-rate-btn forgot" data-action="rate-review" data-rate="forgot"><b>不认识</b><small>退回 10 分钟<br>重新记忆</small></button>' +
      '</div>';
    }
    html += '</div>';
    html += '<div class="cet-foot-note">评分会写入四六级独立复习队列，不影响儿童学习数据</div>';
    body.innerHTML = html;
    if (ses.spokenKey !== key) {
      ses.spokenKey = key;
      if (window.speakEnglish) { try { window.speakEnglish(entry.w); } catch (e) {} }
    }
  }
  function revealReview() {
    var ses = state.reviewSession;
    if (!ses || ses.done) return;
    ses.revealed = true;
    renderAll(false);
  }
  function rateReview(rate) {
    var ses = state.reviewSession;
    if (!ses || ses.done || !ses.revealed) return;
    var key = ses.queue[ses.idx];
    var w = state.words[key];
    if (!w) {
      ses.idx++;
      if (ses.idx >= ses.queue.length) ses.done = true;
      renderAll(true);
      return;
    }
    var now = Date.now();
    var stage = Math.max(0, Math.min(STAGES.length - 1, Number(w.stage) || 0));
    if (rate === "know") {
      var ns = Math.min(STAGES.length - 1, stage + 1);
      w.stage = ns;
      w.dueAt = now + STAGES[ns];
      w.right = (w.right || 0) + 1;
      ses.counts.know++;
    } else if (rate === "fuzzy") {
      w.stage = stage;
      var interval = stage === 0 ? STAGES[0] : Math.max(STAGES[0], Math.round(STAGES[stage] / 2));
      w.dueAt = now + interval;
      w.fuzzy = (w.fuzzy || 0) + 1;
      ses.counts.fuzzy++;
    } else {
      w.stage = 0;
      w.dueAt = now + STAGES[0];
      w.wrong = (w.wrong || 0) + 1;
      ses.counts.forgot++;
    }
    w.lastSeenAt = now;
    state.words[key] = w;
    saveWords();
    markStudyToday();
    if (window.playAnswerSound) {
      try {
        if (rate === "know") window.playAnswerSound(true, 1, { voice: false, firstInSession: false });
        else if (rate === "forgot") window.playAnswerSound(false, 0, { voice: false });
      } catch (e) {}
    }
    ses.idx++;
    ses.revealed = false;
    if (ses.idx >= ses.queue.length) ses.done = true;
    renderAll(true);
  }

  // ---------- 我的 ----------
  function renderProfile(body) {
    var p = state.profile;
    var qs = p.quizStats || { right: 0, wrong: 0 };
    var totalQ = (qs.right || 0) + (qs.wrong || 0);
    var acc = totalQ ? Math.round((qs.right || 0) / totalQ * 100) : 0;
    var read = readArticleCount(state.level);
    var totalArt = articlesFor(state.level).length;
    var html = '<div class="cet-profile-hero"><div class="cet-profile-avatar">🎓</div>' +
      '<div><h3>成人学习档案</h3><p>' + LEVEL_NAMES[state.level] + ' · 四六级独立空间</p></div></div>';
    html += '<div class="cet-profile-grid">' +
      '<div class="cet-p-stat"><b>' + todayNewCount() + '<small>/' + p.dailyNew + '</small></b><span>今日新词</span></div>' +
      '<div class="cet-p-stat"><b>' + dueKeys().length + '</b><span>待复习</span></div>' +
      '<div class="cet-p-stat"><b>' + masteredCount() + '</b><span>已掌握</span></div>' +
      '<div class="cet-p-stat"><b>' + calcStreak() + '<small>天</small></b><span>连续打卡</span></div>' +
      '<div class="cet-p-stat"><b>' + learnedCount() + '</b><span>已学单词</span></div>' +
      '<div class="cet-p-stat"><b>' + acc + '<small>%</small></b><span>点词测验正确率</span></div>' +
      '<div class="cet-p-stat"><b>' + read + '<small>/' + totalArt + '</small></b><span>已读文章</span></div>' +
      '<div class="cet-p-stat"><b>' + totalQ + '</b><span>点词测验题数</span></div>' +
    '</div>';
    html += '<div class="cet-section-card"><h4>每日新词量</h4>' +
      '<div class="cet-daily-opts">' + DAILY_OPTIONS.map(function (n) {
        return '<button type="button" class="' + (p.dailyNew === n ? "active" : "") + '" data-action="set-daily" data-val="' + n + '">' + n + ' 个/天</button>';
      }).join("") + '</div>' +
      '<p class="cet-muted">调整后从下一次背词开始生效；每日新词与复习队列相互独立。</p></div>';
    html += '<div class="cet-section-card"><h4>记忆节奏</h4>' +
      '<div class="cet-stage-flow">' + STAGE_LABELS.map(function (l, i) {
        return '<span class="cet-stage-pill' + (i === 0 ? " first" : "") + '">' + l + '</span>' + (i < STAGE_LABELS.length - 1 ? '<i>→</i>' : '');
      }).join("") + '</div>' +
      '<p class="cet-muted">新词答对/答错后均进入 10 分钟后的首次复习；复习评分「认识 / 模糊 / 不认识」决定下一次到期时间。</p></div>';
    html += '<div class="cet-section-card"><h4>模块说明</h4>' +
      '<p class="cet-muted">四六级学习数据全部保存在 cet46_ 前缀的独立存储中，不读取也不修改儿童语文、数学、常识、英语的进度、错题本、奖励与复习队列。点词后约 60 秒的单词小测仅在四六级模块内出现。</p></div>';
    html += '<div class="cet-section-card danger"><h4>数据管理</h4>' +
      '<button type="button" class="cet-btn-danger" data-action="reset-cet">清空四六级学习数据</button>' +
      '<p class="cet-muted">仅清除四六级词库进度与阅读记录，不影响儿童任何学习记录。</p></div>';
    body.innerHTML = html;
  }
  function setDaily(n) {
    var val = Number(n);
    if (DAILY_OPTIONS.indexOf(val) < 0) return;
    state.profile.dailyNew = val;
    saveProfile();
    state.newSession = null;
    showToast("每日新词量已设为 " + val + " 个");
    renderAll(false);
  }
  function resetCetData() {
    if (!window.confirm("确定清空四六级学习数据吗？\n只清除四六级词库进度、复习记录和阅读记录，不影响儿童学习数据。")) return;
    try {
      localStorage.removeItem(PROFILE_KEY);
      localStorage.removeItem(WORDS_KEY);
    } catch (e) {}
    state.profile = defaultProfile();
    state.words = {};
    state.level = "cet4";
    state.tab = "articles";
    state.view = "list";
    state.newSession = null;
    state.reviewSession = null;
    state.popup = null;
    closeWordModal();
    closeTransModal();
    if (window.Cet46Quiz && window.Cet46Quiz.reset) window.Cet46Quiz.reset();
    showToast("四六级学习数据已清空");
    renderAll(true);
  }

  // ---------- 导航/切换 ----------
  function switchTab(tab) {
    if (["articles", "words", "review", "profile"].indexOf(tab) < 0) return;
    state.tab = tab;
    if (tab === "articles") state.view = "list";
    renderAll(true);
  }
  function setLevel(level) {
    if (level !== "cet4" && level !== "cet6") return;
    if (state.level === level) return;
    state.level = level;
    state.profile.level = level;
    saveProfile();
    state.newSession = null;
    state.reviewSession = null;
    state.view = "list";
    closeWordModal();
    closeTransModal();
    renderAll(true);
  }
  function openArticle(id) {
    var a = getArticle(id);
    if (!a) return;
    state.articleId = id;
    state.view = "reader";
    state.tab = "articles";
    if (!state.profile.readArticles[id]) {
      state.profile.readArticles[id] = true;
      saveProfile();
    }
    renderAll(true);
  }

  // ---------- 打开/离开与返回 ----------
  function open() {
    state.opening = true;
    if (!state.loaded) {
      if (window.showScreen) window.showScreen("cet46");
      var body0 = $("cetBody");
      if (body0) body0.innerHTML = '<div class="cet-loading">🎓 正在加载四六级词库与双语文章…</div>';
    }
    ensureData(function (err) {
      if (err) {
        state.opening = false;
        var eb = $("cetBody");
        if (eb) eb.innerHTML = '<div class="cet-loading cet-load-error">词库加载失败，请检查网络后重试<br><button type="button" class="cet-btn-ghost" data-action="retry-load">重试</button></div>';
        return;
      }
      if (!state.opening) return;
      loadAll();
      state.view = "list";
      state.newSession = null;
      state.reviewSession = null;
      renderAll(true);
      if (window.showScreen) window.showScreen("cet46");
    }, function () {
      var eb = $("cetBody");
      if (eb) eb.innerHTML = '<div class="cet-loading cet-load-error">词库加载失败，请检查网络后重试</div>';
    });
  }
  function leave() {
    state.opening = false;
    if (!state.loaded) return;
    stopSentenceSpeech(false);
    closeWordModal();
    closeTransModal();
    if (window.Cet46Quiz && window.Cet46Quiz.reset) window.Cet46Quiz.reset();
    state.view = "list";
    state.newSession = null;
    state.reviewSession = null;
    state.popup = null;
    document.body.classList.remove("cet-quiz-open");
    if (window.stopSpeaking) { try { window.stopSpeaking(); } catch (e) {} }
  }
  function isVisible(id) {
    var el = $(id);
    return !!(el && !el.classList.contains("hidden"));
  }
  function handleBack() {
    if (window.Cet46Quiz && window.Cet46Quiz.isOpen && window.Cet46Quiz.isOpen()) return true;
    if (isVisible("cetWordModal")) { closeWordModal(); return true; }
    if (isVisible("cetTransModal")) { closeTransModal(); return true; }
    if (state.tab === "articles" && state.view === "reader") { state.view = "list"; renderAll(true); return true; }
    if (state.newSession) { state.newSession = null; renderAll(true); return true; }
    if (state.reviewSession) { state.reviewSession = null; renderAll(true); return true; }
    if (state.tab !== "articles") { state.tab = "articles"; state.view = "list"; renderAll(true); return true; }
    if (window.showScreen) window.showScreen("home");
    return true;
  }
  function isQuizAllowed() {
    if (!document.body.classList.contains("cet46-mode")) return false;
    var s = $("cet46-screen");
    if (!s || !s.classList.contains("active")) return false;
    var modals = document.querySelectorAll(".cet-modal");
    for (var i = 0; i < modals.length; i++) {
      if (modals[i].id !== "cetQuizModal" && !modals[i].classList.contains("hidden")) return false;
    }
    return true;
  }
  function recordQuizResult(correct, key) {
    if (!state.profile) return;
    state.profile.quizStats = state.profile.quizStats || { right: 0, wrong: 0 };
    if (correct) state.profile.quizStats.right = (state.profile.quizStats.right || 0) + 1;
    else state.profile.quizStats.wrong = (state.profile.quizStats.wrong || 0) + 1;
    saveProfile();
    if (key && state.words[key]) {
      var w = state.words[key];
      if (correct) w.quizRight = (w.quizRight || 0) + 1;
      else w.quizWrong = (w.quizWrong || 0) + 1;
      saveWords();
    }
    syncHeader();
  }
  function refreshHeader() { syncHeader(); }

  // ---------- 事件 ----------
  function handleBodyClick(e) {
    var tok = e.target.closest ? e.target.closest(".cet-token") : null;
    if (tok && $("cetBody").contains(tok)) {
      var word = tok.getAttribute("data-word") || tok.textContent;
      var sentEl = tok.closest(".cet-sentence");
      openWordPopup(word, sentEl ? sentEl.textContent : "");
      return;
    }
    var el = e.target.closest ? e.target.closest("[data-action]") : null;
    if (!el) return;
    var action = el.getAttribute("data-action");
    if (action === "open-article") { openArticle(el.getAttribute("data-id")); return; }
    if (action === "back-articles") { state.view = "list"; renderAll(true); return; }
    if (action === "toggle-zh") {
      var top = $("cetBody") ? $("cetBody").scrollTop : 0;
      state.showSentenceZh = !state.showSentenceZh;
      renderAll(false);
      if ($("cetBody")) $("cetBody").scrollTop = top;
      return;
    }
    if (action === "full-trans") { stopSentenceSpeech(true); openTransModal(); return; }
    if (action === "speak-sentence") {
      var blk = el.closest ? el.closest(".cet-sentence-block") : null;
      var sEl = blk ? blk.querySelector(".cet-sentence") : null;
      var speakBtn = blk ? blk.querySelector(".cet-sent-speak") : null;
      speakSentenceText(sEl ? sEl.textContent : "", speakBtn || el, blk);
      return;
    }
    if (action === "goto-tab") { switchTab(el.getAttribute("data-tab")); return; }
    if (action === "start-new") { startNewSession(); return; }
    if (action === "cancel-new") { state.newSession = null; renderAll(true); return; }
    if (action === "answer-new") { answerNew(Number(el.getAttribute("data-opt-index"))); return; }
    if (action === "next-new") { nextNew(); return; }
    if (action === "speak-current") {
      var ses = state.newSession;
      if (ses && ses.entry && window.speakEnglish) window.speakEnglish(ses.entry.w);
      return;
    }
    if (action === "start-review") { startReviewSession(); return; }
    if (action === "cancel-review") { state.reviewSession = null; renderAll(true); return; }
    if (action === "reveal-review") { revealReview(); return; }
    if (action === "rate-review") { rateReview(el.getAttribute("data-rate")); return; }
    if (action === "end-review") { state.reviewSession = null; renderAll(true); return; }
    if (action === "speak-review") {
      var rs = state.reviewSession;
      if (rs && !rs.done) {
        var key = rs.queue[rs.idx];
        var en = lookupWord(key);
        if (en && window.speakEnglish) window.speakEnglish(en.w);
      }
      return;
    }
    if (action === "set-daily") { setDaily(el.getAttribute("data-val")); return; }
    if (action === "reset-cet") { resetCetData(); return; }
    if (action === "retry-load") {
      dataLoading = false;
      state.opening = true;
      open();
      return;
    }
  }

  function bind() {
    var homeGo = $("homeGoCet46");
    if (homeGo) homeGo.addEventListener("click", function () { open(); });
    var backBtn = $("cetBackChild");
    if (backBtn) backBtn.addEventListener("click", function () { if (window.showScreen) window.showScreen("home"); });
    var soundBtn = $("cetSoundBtn");
    if (soundBtn) soundBtn.addEventListener("click", function () {
      var sb = $("soundBtn");
      if (sb) sb.click();
      if (window.isSoundOn && !window.isSoundOn()) {
        stopSentenceSpeech(false);
        if (window.stopSpeaking) window.stopSpeaking();
      }
      syncHeader();
    });
    ["cetLevel4", "cetLevel6"].forEach(function (id) {
      var b = $(id);
      if (b) b.addEventListener("click", function () { setLevel(b.getAttribute("data-level")); });
    });
    document.querySelectorAll(".cet-nav-btn").forEach(function (b) {
      b.addEventListener("click", function () { switchTab(b.getAttribute("data-cet-tab")); });
    });
    var body = $("cetBody");
    if (body) body.addEventListener("click", handleBodyClick);

    // 单词弹窗
    var wc = $("cetWordClose"); if (wc) wc.addEventListener("click", closeWordModal);
    var wc2 = $("cetWordClose2"); if (wc2) wc2.addEventListener("click", closeWordModal);
    var ws = $("cetWordSpeak");
    if (ws) ws.addEventListener("click", function () {
      if (state.popup && state.popup.entry && window.speakEnglish) window.speakEnglish(state.popup.entry.w);
    });
    var wm = $("cetWordModal");
    if (wm) wm.addEventListener("click", function (e) { if (e.target === wm) closeWordModal(); });
    // 全文翻译弹窗
    var tc = $("cetTransClose"); if (tc) tc.addEventListener("click", closeTransModal);
    var tc2 = $("cetTransClose2"); if (tc2) tc2.addEventListener("click", closeTransModal);
    var tm = $("cetTransModal");
    if (tm) tm.addEventListener("click", function (e) { if (e.target === tm) closeTransModal(); });

    // 键盘 Esc 只关闭普通释义/翻译弹窗；小测弹窗由 cet46-quiz.js 强制拦截
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !document.body.classList.contains("cet46-mode")) return;
      if (window.Cet46Quiz && window.Cet46Quiz.isOpen && window.Cet46Quiz.isOpen()) return;
      if (isVisible("cetTransModal")) { closeTransModal(); return; }
      if (isVisible("cetWordModal")) closeWordModal();
    });
  }

  // 暴露给 cet46-quiz.js 与主应用
  window.Cet46App = {
    open: open,
    leave: leave,
    handleBack: handleBack,
    closeWordModal: closeWordModal,
    closeTransModal: closeTransModal,
    resetSentenceSpeech: stopSentenceSpeech,
    isQuizAllowed: isQuizAllowed,
    refreshHeader: refreshHeader,
    lookupWord: lookupWord,
    getQuizOptions: getQuizOptions,
    shortMeaning: shortMeaning,
    formatPhon: formatPhon,
    recordQuizResult: recordQuizResult,
    normalizeWord: normalizeWord,
    splitEnglishSentences: splitEnglishSentences,
    articleParas: articleParas,
    articleSentenceCount: articleSentenceCount,
    articleMinutes: articleMinutes,
    getLevel: function () { return state.level; },
    getProfile: function () { return state.profile; },
    getWords: function () { return state.words; },
    isLoaded: function () { return !!(state.loaded && dictReady); }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})();