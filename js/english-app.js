/* =========================================================
   小学英语 1~6 年级课文（40 篇）：课文列表 / 课文阅读 / 点单词听发音+中文翻译 / 朗读整句全文
   仿照语文课文形式，每句都带中文翻译，统一列表不分年级，卡片上标注适合年级
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var STORE_KEY = "shizi_english_v1";
  var LESSONS = window.ENGLISH_LESSONS || [];
  var WORDS = window.ENGLISH_WORDS || {};
  var learned = { lessons: {}, words: {} };
  var state = { view: "list", lesson: null, readToken: 0, wordToken: 0 };

  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      var obj = JSON.parse(raw) || {};
      learned.lessons = obj.lessons || {};
      learned.words = obj.words || {};
    }
  } catch (e) { learned = { lessons: {}, words: {} }; }

  function saveLearned() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(learned)); } catch (e) {}
  }
  function stopAllSpeech() { if (window.stopSpeaking) window.stopSpeaking(); }
  function soundOn() { return !window.isSoundOn || window.isSoundOn(); }
  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function normWord(w) { return String(w || "").toLowerCase().replace(/’/g, "'"); }
  function findLesson(id) {
    for (var i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === id) return LESSONS[i];
    return null;
  }
  function lessonIndex(id) {
    for (var i = 0; i < LESSONS.length; i++) if (LESSONS[i].id === id) return i;
    return -1;
  }
  // 单词释义：先查词典；所有格、复数、三单形式自动回退到词根（apples → apple）
  function lookupWord(word) {
    var k = normWord(word);
    var hit = WORDS[k];
    if (!hit && k.length > 3 && k.slice(-2) === "'s") {
      hit = WORDS[k.slice(0, -2)];
    }
    if (!hit && k.length > 3 && k.slice(-1) === "s") {
      if (k.slice(-3) === "ies" && WORDS[k.slice(0, -3) + "y"]) hit = WORDS[k.slice(0, -3) + "y"];
      else if (k.slice(-2) === "es" && WORDS[k.slice(0, -2)]) hit = WORDS[k.slice(0, -2)];
      else if (WORDS[k.slice(0, -1)]) hit = WORDS[k.slice(0, -1)];
    }
    if (!hit) return { zh: "暂无翻译", ipa: "" };
    return { zh: hit.zh || "", ipa: hit.ipa || "" };
  }
  // 朗读中文意思时去掉括号里的语法提示，读起来更自然
  function zhForSpeech(zh) {
    if (!zh) return "";
    return String(zh).split(/[（(；;]/)[0].replace(/……/g, " ").trim();
  }
  function tokenize(text) {
    var out = [];
    var re = /[A-Za-z]+(?:['’][A-Za-z]+)?/g;
    var last = 0, m;
    while ((m = re.exec(text)) !== null) {
      // 1st / 2nd / 3rd / 4th 等序数词后缀不单独拆成可点单词
      var prev = m.index > 0 ? text.charAt(m.index - 1) : "";
      if (/[0-9]/.test(prev) && /^(st|nd|rd|th)$/i.test(m[0])) continue;
      if (m.index > last) out.push({ type: "text", text: text.slice(last, m.index) });
      out.push({ type: "word", text: m[0] });
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ type: "text", text: text.slice(last) });
    return out;
  }

  // ---------- 视图切换 ----------
  function showListView() {
    $("englishListView").classList.remove("hidden");
    $("englishReaderView").classList.add("hidden");
  }
  function showReaderView() {
    $("englishListView").classList.add("hidden");
    $("englishReaderView").classList.remove("hidden");
    $("englishText").scrollTop = 0;
    if (window.scrollTo) window.scrollTo(0, 0);
  }
  function renderList() {
    state.view = "list";
    var learnedCount = 0;
    LESSONS.forEach(function (l) { if (learned.lessons[l.id]) learnedCount++; });
    var wordCount = Object.keys(learned.words).length;
    $("englishProgress").textContent = "小学英语 1~6 年级 · 共 " + LESSONS.length + " 篇课文 · 已学 " + learnedCount +
      " 篇 · 学过 " + wordCount + " 个单词";
    var box = $("englishLessonList");
    box.innerHTML = "";
    LESSONS.forEach(function (lesson, i) {
      var done = !!learned.lessons[lesson.id];
      var card = document.createElement("button");
      card.className = "topic-card en-lesson-card";
      var gradeName = lesson.grade || "一年级";
      card.setAttribute("data-grade", String(lesson.gradeOrder || 1));
      card.innerHTML =
        '<span class="tc-icon">' + lesson.icon + '</span>' +
        '<span class="tc-body"><span class="en-card-title"><b>Lesson ' + (i + 1) + ' · ' + escapeHtml(lesson.title) + '</b>' +
        '<span class="en-grade-badge">' + escapeHtml(gradeName) + '</span></span>' +
        '<small>' + escapeHtml(lesson.zh) + ' · ' + escapeHtml(lesson.desc) + ' · ' + lesson.lines.length + ' 句</small>' +
        '<span class="en-preview">' + escapeHtml(lesson.lines[0].en) + '</span>' +
        '</span>' +
        '<span class="en-learned' + (done ? ' done' : '') + '">' + (done ? '✓ 已学' : '›') + '</span>';
      card.addEventListener("click", function () { openLesson(lesson.id); });
      box.appendChild(card);
    });
  }

  function renderReader() {
    var lesson = state.lesson;
    if (!lesson) { showList(); return; }
    var n = lessonIndex(lesson.id) + 1;
    $("englishTitle").textContent = "Lesson " + n + " · " + lesson.title;
    $("englishMeta").textContent = (lesson.grade || "一年级") + " · " + lesson.zh + " · " + lesson.desc + " · 共 " + lesson.lines.length + " 句";
    var box = $("englishText");
    box.innerHTML = "";
    lesson.lines.forEach(function (line, idx) {
      var row = document.createElement("div");
      row.className = "en-line";
      row.setAttribute("data-idx", String(idx));
      var top = document.createElement("div");
      top.className = "en-line-top";
      var en = document.createElement("div");
      en.className = "en-sentence";
      tokenize(line.en).forEach(function (tok) {
        if (tok.type === "word") {
          var span = document.createElement("span");
          span.className = "en-word";
          span.textContent = tok.text;
          span.setAttribute("role", "button");
          span.setAttribute("tabindex", "0");
          span.addEventListener("click", function (ev) { ev.stopPropagation(); openWord(tok.text); });
          en.appendChild(span);
        } else {
          en.appendChild(document.createTextNode(tok.text));
        }
      });
      var spk = document.createElement("button");
      spk.type = "button";
      spk.className = "en-line-speak";
      spk.textContent = "🔊";
      spk.setAttribute("aria-label", "朗读这一句（英文和中文）");
      spk.title = "读整句（英文 + 中文）";
      spk.addEventListener("click", function (ev) { ev.stopPropagation(); speakLine(idx); });
      top.appendChild(en);
      top.appendChild(spk);
      var zh = document.createElement("div");
      zh.className = "en-zh";
      zh.textContent = line.zh;
      row.appendChild(top);
      row.appendChild(zh);
      box.appendChild(row);
    });
    $("englishTip").textContent = "💡 点英文单词：听发音 + 看中文翻译；点 🔊 听整句（英文 + 中文）";
  }

  function openLesson(id) {
    var lesson = findLesson(id);
    if (!lesson) return;
    stopReading();
    closeWord();
    state.lesson = lesson;
    state.view = "reader";
    learned.lessons[id] = true;
    saveLearned();
    renderReader();
    showReaderView();
  }

  function showList() {
    stopReading();
    closeWord();
    state.view = "list";
    state.lesson = null;
    renderList();
    showListView();
  }

  // ---------- 点单词弹窗：音标 + 中文翻译 + 读英文再读中文 ----------
  function openWord(word) {
    stopReading(); // 停掉整篇/整句朗读
    var info = lookupWord(word);
    var token = ++state.wordToken;
    $("englishWord").textContent = word;
    $("englishIpa").textContent = info.ipa || "";
    $("englishZh").textContent = info.zh || "暂无翻译";
    $("englishWordTip").textContent = "";
    $("englishWordModal").classList.remove("hidden");
    var k = normWord(word);
    if (!learned.words[k]) { learned.words[k] = true; saveLearned(); }
    speakWord(word, info.zh, token);
  }

  function speakWord(word, zh, token) {
    var tip = $("englishWordTip");
    if (!soundOn()) { tip.textContent = "🔇 声音已关闭，点右上角喇叭打开声音"; return; }
    if (!window.speakDual) { tip.textContent = "当前环境不支持发音"; return; }
    var say = zhForSpeech(zh);
    tip.textContent = "🔊 正在发音…";
    window.speakDual(word, say, function () {
      if (token === state.wordToken) tip.textContent = "";
    }, function () {
      if (token === state.wordToken) tip.textContent = "发音加载失败，请检查网络后再试";
    }, function () {
      if (token === state.wordToken && say) tip.textContent = "🔊 " + say;
    });
  }

  function closeWord() {
    state.wordToken++;
    var modal = $("englishWordModal");
    if (modal && !modal.classList.contains("hidden")) {
      modal.classList.add("hidden");
      stopAllSpeech();
    }
  }

  // ---------- 整句 / 全文朗读：英文一句 → 中文翻译 → 下一句 ----------
  function clearReadingMark() {
    var rows = $("englishText") ? $("englishText").querySelectorAll(".en-line.reading") : [];
    for (var i = 0; i < rows.length; i++) rows[i].classList.remove("reading");
  }
  function markReading(idx) {
    clearReadingMark();
    var row = $("englishText").querySelector('.en-line[data-idx="' + idx + '"]');
    if (row) row.classList.add("reading");
  }
  function defaultTip() {
    return "💡 点英文单词：听发音 + 看中文翻译；点 🔊 听整句（英文 + 中文）";
  }
  function stopReading() {
    state.readToken++;
    clearReadingMark();
    stopAllSpeech();
    var tip = $("englishTip");
    if (tip) tip.textContent = defaultTip();
  }
  function startRead(indices) {
    stopReading();
    if (!state.lesson) return;
    if (!soundOn()) {
      $("englishTip").textContent = "🔇 声音已关闭，点右上角喇叭打开声音";
      return;
    }
    if (!window.speakDual) {
      $("englishTip").textContent = "当前环境不支持英语发音";
      return;
    }
    var token = ++state.readToken;
    var pos = 0, failed = 0;
    function finish() {
      if (token !== state.readToken) return;
      clearReadingMark();
      $("englishTip").textContent = failed >= indices.length && indices.length > 0
        ? "发音加载失败，请检查网络后再试"
        : defaultTip();
    }
    function next() {
      if (token !== state.readToken) return;
      if (pos >= indices.length) { finish(); return; }
      var idx = indices[pos++];
      var line = state.lesson.lines[idx];
      markReading(idx);
      $("englishTip").textContent = "🔊 正在朗读第 " + (idx + 1) + " 句…";
      // 英文与中文并行预加载，英文读完立刻接中文，再进入下一句
      window.speakDual(line.en, line.zh, function () {
        if (token === state.readToken) next();
      }, function () {
        if (token !== state.readToken) return;
        failed++;
        next();
      });
    }
    next();
  }
  function speakLine(idx) {
    if (!state.lesson || !state.lesson.lines[idx]) return;
    if (!soundOn()) {
      $("englishTip").textContent = "🔇 声音已关闭，点右上角喇叭打开声音";
      return;
    }
    startRead([idx]);
  }
  function readAll() {
    if (!state.lesson) return;
    if (!soundOn()) {
      $("englishTip").textContent = "🔇 声音已关闭，点右上角喇叭打开声音";
      return;
    }
    var all = [];
    for (var i = 0; i < state.lesson.lines.length; i++) all.push(i);
    startRead(all);
  }

  // ---------- 给主程序的接口 ----------
  function openModule() {
    if (window.stopSpeaking) window.stopSpeaking();
    if (window.showEnglishScreen) window.showEnglishScreen();
    showList();
  }
  function leave() {
    state.readToken++;
    state.wordToken++;
    clearReadingMark();
    var modal = $("englishWordModal");
    if (modal) modal.classList.add("hidden");
    if (window.stopSpeaking) window.stopSpeaking();
  }
  function handleBack() {
    var modal = $("englishWordModal");
    if (modal && !modal.classList.contains("hidden")) { closeWord(); return true; }
    if (state.view === "reader") { showList(); return true; }
    return false; // 课文列表页：交给主程序回首页
  }
  function reset() {
    learned = { lessons: {}, words: {} };
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    stopReading();
    closeWord();
    state.lesson = null;
    if (state.view === "reader") state.view = "list";
    if ($("english-screen") && $("english-screen").classList.contains("active")) {
      renderList();
      showListView();
    }
  }

  function bind() {
    var nav = $("navEnglish");
    if (nav) nav.addEventListener("click", openModule);
    var homeBtn = $("homeGoEnglish");
    if (homeBtn) homeBtn.addEventListener("click", openModule);
    $("englishBackBtn").addEventListener("click", function () { showList(); });
    $("englishReadAllBtn").addEventListener("click", readAll);
    $("englishCloseModal").addEventListener("click", closeWord);
    $("englishReplayBtn").addEventListener("click", function () {
      var word = $("englishWord").textContent;
      if (!word) return;
      var info = lookupWord(word);
      var token = ++state.wordToken;
      speakWord(word, info.zh, token);
    });
    $("englishWordModal").addEventListener("click", function (e) { if (e.target === this) closeWord(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && $("englishWordModal") && !$("englishWordModal").classList.contains("hidden")) closeWord();
    });
  }

  function init() { bind(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.EnglishApp = { open: openModule, leave: leave, handleBack: handleBack, reset: reset, showList: showList };
})();
