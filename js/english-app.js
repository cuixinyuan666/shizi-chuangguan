/* =========================================================
   小学英语模块：1~6 年级课文（40 篇）+ 单词学习（A~Z、130 个图文单词）
   支持点单词听发音+中文翻译 / 朗读整句全文 / 看图学单词
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var STORE_KEY = "shizi_english_v1";
  var LESSONS = window.ENGLISH_LESSONS || [];
  var ALPHABET = window.ENGLISH_ALPHABET || [];
  var WORDS = window.ENGLISH_WORDS || {};
  var learned = { lessons: {}, words: {}, alpha: {} };
  var state = { view: "list", mode: "lessons", lesson: null, readToken: 0, wordToken: 0, letterIndex: 0, vocabToken: 0, vocabReading: false };

  try {
    var raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      var obj = JSON.parse(raw) || {};
      learned.lessons = obj.lessons || {};
      learned.words = obj.words || {};
      learned.alpha = obj.alpha || {};
    }
  } catch (e) { learned = { lessons: {}, words: {}, alpha: {} }; }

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
    if ($("englishLetterView")) $("englishLetterView").classList.add("hidden");
  }
  function showReaderView() {
    $("englishListView").classList.add("hidden");
    if ($("englishLetterView")) $("englishLetterView").classList.add("hidden");
    $("englishReaderView").classList.remove("hidden");
    $("englishText").scrollTop = 0;
    if (window.scrollTo) window.scrollTo(0, 0);
  }
  function setModeTabs(mode) {
    var l = $("enModeLessons"), w = $("enModeWords"), q = $("enModeQuiz");
    if (l) l.classList.toggle("sel", mode === "lessons");
    if (w) w.classList.toggle("sel", mode === "words");
    if (q) q.classList.toggle("sel", mode === "quiz");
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
    stopVocabRead();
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
    stopVocabRead();
    closeWord();
    state.view = "list";
    state.mode = "lessons";
    state.lesson = null;
    if ($("englishLessonsPane")) $("englishLessonsPane").classList.remove("hidden");
    if ($("englishWordsPane")) $("englishWordsPane").classList.add("hidden");
    if ($("englishQuizPane")) $("englishQuizPane").classList.add("hidden");
    setModeTabs("lessons");
    renderList();
    showListView();
  }

  // ---------- 学习单词：A~Z 字母列表 / 图文单词卡片 ----------
  function defaultVocabTip() {
    return "💡 点单词卡片：听发音 + 看图记单词";
  }
  function stopVocabRead() {
    state.vocabToken++;
    state.vocabReading = false;
    var btn = $("englishLetterReadBtn");
    if (btn) btn.textContent = "🔊 朗读本字母";
    var tip = $("englishLetterTip");
    if (tip) tip.textContent = defaultVocabTip();
  }
  function showWordLettersView() {
    stopReading();
    stopVocabRead();
    closeWord();
    state.view = "words";
    state.mode = "words";
    state.lesson = null;
    if ($("englishLessonsPane")) $("englishLessonsPane").classList.add("hidden");
    if ($("englishWordsPane")) $("englishWordsPane").classList.remove("hidden");
    if ($("englishQuizPane")) $("englishQuizPane").classList.add("hidden");
    setModeTabs("words");
    renderLetterGrid();
    showListView();
  }
  function renderLetterGrid() {
    var grid = $("englishLetterGrid");
    if (!grid) return;
    grid.innerHTML = "";
    var totalWords = 0, learnedWords = 0;
    ALPHABET.forEach(function (item, idx) {
      var done = 0;
      item.words.forEach(function (w) {
        totalWords++;
        if (learned.alpha[normWord(w.w)]) { done++; learnedWords++; }
      });
      var card = document.createElement("button");
      card.type = "button";
      card.className = "en-letter-card tone-" + (idx % 6);
      card.setAttribute("data-letter", item.letter);
      card.innerHTML =
        '<span class="en-letter-big">' + escapeHtml(item.letter) + '</span>' +
        '<span class="en-letter-icon" aria-hidden="true">' + item.icon + '</span>' +
        '<span class="en-letter-count">' + (done > 0 ? "✓ " + done + "/" + item.words.length : item.words.length + " 个单词") + '</span>';
      card.addEventListener("click", function () { openLetter(idx); });
      grid.appendChild(card);
    });
    $("englishWordProgress").textContent = "字母 A~Z · 共 " + ALPHABET.length + " 个字母 · " + totalWords + " 个图文单词 · 已学 " + learnedWords + " 个";
    $("englishWordPill").textContent = "A~Z · " + totalWords + " 词";
  }
  function openLetter(index) {
    if (index < 0 || index >= ALPHABET.length) return;
    stopReading();
    stopVocabRead();
    stopAllSpeech();
    closeWord();
    state.letterIndex = index;
    state.view = "letter";
    renderLetter();
    $("englishListView").classList.add("hidden");
    $("englishReaderView").classList.add("hidden");
    $("englishLetterView").classList.remove("hidden");
    $("englishLetterWords").scrollTop = 0;
    if (window.scrollTo) window.scrollTo(0, 0);
  }
  function renderLetter() {
    var item = ALPHABET[state.letterIndex];
    if (!item) { showWordLettersView(); return; }
    $("englishLetterTitle").textContent = "Letter " + item.letter + " · " + item.icon;
    $("englishLetterMeta").textContent = item.desc + " · 共 " + item.words.length + " 个单词";
    $("englishLetterTip").textContent = defaultVocabTip();
    var grid = $("englishLetterWords");
    grid.innerHTML = "";
    item.words.forEach(function (w, idx) {
      var key = normWord(w.w);
      var done = !!learned.alpha[key];
      var card = document.createElement("button");
      card.type = "button";
      card.className = "en-vocab-card tone-" + (idx % 4) + (done ? " learned" : "");
      card.setAttribute("data-word", key);
      card.innerHTML =
        '<span class="en-vocab-pic" aria-hidden="true">' + w.img + '</span>' +
        '<span class="en-vocab-word">' + escapeHtml(w.w) + '</span>' +
        '<span class="en-vocab-ipa">' + escapeHtml(w.ipa || "") + '</span>' +
        '<span class="en-vocab-zh">' + escapeHtml(w.zh) + '</span>' +
        '<span class="en-vocab-mark">' + (done ? "✓ 已学会" : "🔊 点我听") + '</span>';
      card.addEventListener("click", function () { speakVocabWord(w); });
      grid.appendChild(card);
    });
    var next = ALPHABET[state.letterIndex + 1];
    $("englishNextLetterBtn").textContent = next ? ("下一个字母 " + next.letter + " →") : "🎉 完成 A~Z，返回字母表";
    $("englishLetterReadBtn").textContent = "🔊 朗读本字母";
  }
  function markVocabLearned(w) {
    var key = normWord(w.w);
    var changed = false;
    if (!learned.alpha[key]) { learned.alpha[key] = true; changed = true; }
    if (changed) saveLearned();
    var cards = $("englishLetterWords") ? $("englishLetterWords").querySelectorAll(".en-vocab-card") : [];
    for (var i = 0; i < cards.length; i++) {
      if (cards[i].getAttribute("data-word") === key) {
        cards[i].classList.add("learned");
        var mark = cards[i].querySelector(".en-vocab-mark");
        if (mark) mark.textContent = "✓ 已学会";
      }
    }
  }
  function speakVocabWord(w) {
    stopAllSpeech();
    state.vocabReading = false;
    var token = ++state.vocabToken;
    var btn = $("englishLetterReadBtn");
    if (btn) btn.textContent = "🔊 朗读本字母";
    markVocabLearned(w);
    var tip = $("englishLetterTip");
    if (!soundOn()) {
      if (tip) tip.textContent = "🔇 声音已关闭，点右上角喇叭打开声音";
      return;
    }
    if (!window.speakDual) {
      if (tip) tip.textContent = "当前环境不支持英语发音";
      return;
    }
    var say = zhForSpeech(w.zh);
    if (tip) tip.textContent = "🔊 " + w.w + " · " + w.zh;
    window.speakDual(w.w, say, function () {
      if (token === state.vocabToken && tip) tip.textContent = defaultVocabTip();
    }, function () {
      if (token === state.vocabToken && tip) tip.textContent = "发音加载失败，请检查网络后再试";
    }, function () {
      if (token === state.vocabToken && tip && say) tip.textContent = "🔊 " + w.w + " · " + say;
    });
  }
  function readLetterWords() {
    if (state.vocabReading) {
      stopAllSpeech();
      stopVocabRead();
      return;
    }
    var item = ALPHABET[state.letterIndex];
    if (!item) return;
    var tip = $("englishLetterTip");
    if (!soundOn()) {
      if (tip) tip.textContent = "🔇 声音已关闭，点右上角喇叭打开声音";
      return;
    }
    if (!window.speakDual) {
      if (tip) tip.textContent = "当前环境不支持英语发音";
      return;
    }
    stopReading();
    stopAllSpeech();
    var token = ++state.vocabToken;
    state.vocabReading = true;
    var btn = $("englishLetterReadBtn");
    if (btn) btn.textContent = "⏹ 停止朗读";
    var pos = 0;
    function finish() {
      if (token !== state.vocabToken) return;
      state.vocabReading = false;
      if (btn) btn.textContent = "🔊 朗读本字母";
      if (tip) tip.textContent = defaultVocabTip();
    }
    function next() {
      if (token !== state.vocabToken) return;
      if (pos >= item.words.length) { finish(); return; }
      var w = item.words[pos++];
      markVocabLearned(w);
      if (tip) tip.textContent = "🔊 正在朗读 " + w.w + "（" + pos + "/" + item.words.length + "）…";
      window.speakDual(w.w, zhForSpeech(w.zh), function () {
        if (token === state.vocabToken) next();
      }, function () {
        if (token !== state.vocabToken) return;
        next();
      });
    }
    next();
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
    stopVocabRead();
    clearReadingMark();
    var modal = $("englishWordModal");
    if (modal) modal.classList.add("hidden");
    if (window.stopSpeaking) window.stopSpeaking();
  }
  function handleBack() {
    var modal = $("englishWordModal");
    if (modal && !modal.classList.contains("hidden")) { closeWord(); return true; }
    if (state.view === "reader") { showList(); return true; }
    if (state.view === "letter") { showWordLettersView(); return true; }
    return false; // 列表页：交给主程序回首页
  }
  function reset() {
    learned = { lessons: {}, words: {}, alpha: {} };
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    stopReading();
    stopVocabRead();
    closeWord();
    state.lesson = null;
    if (state.view === "reader" || state.view === "letter" || state.view === "words") state.view = "list";
    if ($("english-screen") && $("english-screen").classList.contains("active")) {
      showList();
    }
  }

  function bind() {
    var nav = $("navEnglish");
    if (nav) nav.addEventListener("click", openModule);
    var homeBtn = $("homeGoEnglish");
    if (homeBtn) homeBtn.addEventListener("click", openModule);
    var modeLessons = $("enModeLessons");
    if (modeLessons) modeLessons.addEventListener("click", function () { showList(); });
    var modeWords = $("enModeWords");
    if (modeWords) modeWords.addEventListener("click", function () { showWordLettersView(); });
    var modeQuiz = $("enModeQuiz");
    if (modeQuiz) modeQuiz.addEventListener("click", function () {
      stopReading(); stopVocabRead(); closeWord();
      state.view = "list"; state.mode = "quiz"; state.lesson = null;
      if ($("englishLessonsPane")) $("englishLessonsPane").classList.add("hidden");
      if ($("englishWordsPane")) $("englishWordsPane").classList.add("hidden");
      if ($("englishQuizPane")) $("englishQuizPane").classList.remove("hidden");
      setModeTabs("quiz");
      showListView();
    });
    var letterBack = $("englishLetterBackBtn");
    if (letterBack) letterBack.addEventListener("click", function () { showWordLettersView(); });
    var letterRead = $("englishLetterReadBtn");
    if (letterRead) letterRead.addEventListener("click", readLetterWords);
    var nextLetter = $("englishNextLetterBtn");
    if (nextLetter) nextLetter.addEventListener("click", function () {
      if (state.letterIndex + 1 < ALPHABET.length) openLetter(state.letterIndex + 1);
      else showWordLettersView();
    });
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

  window.EnglishApp = { open: openModule, leave: leave, handleBack: handleBack, reset: reset, showList: showList, showWords: showWordLettersView };
})();
