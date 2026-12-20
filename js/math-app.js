/* =========================================================
   数学应用题模块（一年级上下册）
   选择题（含图片题）、点字发音+组词、对错反馈、答题记录持久化
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var ANSWER_KEY = "shizi_math_answered_v1";
  var term = "上";
  var currentQ = null;
  var settled = false;   // 当前打开的这道题，本轮是否已经作答（防止重复点选项反复计分）
  var answered = {};     // { 题目id: true/false }，持久化到 localStorage
  var rightCount = 0;
  var autoTimer = null;  // 答完自动跳下一题的倒计时
  var AUTO_NEXT_SEC = { right: 2, wrong: 4 }; // 答对 2 秒、答错 4 秒（留时间看正确答案与解析）

  function clearAutoNext() {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
  }
  // 当前册的题目顺序
  function termQuestions() {
    return (window.MATH_QUESTIONS || []).filter(function (q) { return q.term === term; });
  }
  // 跳到当前册的下一题；已是最后一题则回到题目列表
  function nextQuestion() {
    clearAutoNext();
    var qs = termQuestions();
    var idx = -1;
    for (var i = 0; i < qs.length; i++) if (currentQ && qs[i].id === currentQ.id) { idx = i; break; }
    var next = idx >= 0 ? qs[idx + 1] : null;
    if (next) openQuestion(next);
    else backToList();
  }

  // ---------- 答题记录持久化 ----------
  function loadAnswered() {
    try {
      var raw = localStorage.getItem(ANSWER_KEY);
      if (raw) answered = JSON.parse(raw) || {};
    } catch (e) { answered = {}; }
  }
  function saveAnswered() {
    try { localStorage.setItem(ANSWER_KEY, JSON.stringify(answered)); } catch (e) {}
  }
  loadAnswered();

  // ---------- 渲染题干（逐字可点）----------
  // interactive=false 用于选项：选项里的字不绑点读，避免“想听发音却直接提交答案”
  function renderSegments(container, segments, interactive) {
    container.innerHTML = "";
    if (interactive === undefined) interactive = true;
    segments.forEach(function (item) {
      var ch = item[0], py = item[1];
      if (py && interactive) {
        var span = document.createElement("span");
        span.className = "m-hz";
        span.textContent = ch;
        span.setAttribute("data-ch", ch);
        span.setAttribute("data-py", py);
        span.addEventListener("click", function (ev) {
          ev.stopPropagation();
          showCharInfo(ch, py);
        });
        container.appendChild(span);
      } else {
        container.appendChild(document.createTextNode(ch));
      }
    });
  }

  // ---------- 点字弹窗：拼音 + 组词 + 发音 ----------
  function showCharInfo(ch, py) {
    $("mathChar").textContent = ch;
    $("mathPinyin").textContent = py || "";
    var group = (window.WORD_GROUPS && window.WORD_GROUPS[ch]) || ch + ch;
    // 组词每个字都可点、可发音（如“天空的天”四个字）
    var phrase = window.charWordPhrase ? window.charWordPhrase(ch) : (group + "的" + ch);
    var box = $("mathWord");
    box.innerHTML = "";
    phrase.split('').forEach(function (c) {
      if (!c.trim()) return;
      var span = document.createElement("span");
      span.className = "mw-char";
      span.textContent = c;
      span.setAttribute("data-c", c);
      span.addEventListener("click", function () {
        $("mathChar").textContent = c;              // 顶部大字切换为所点字
        $("mathPinyin").textContent = charPinyin(c) || "";
        speak(c);                                    // 发音
        if (window.Progress) window.Progress.recordClick(c); // 加入常复习字
      });
      box.appendChild(span);
    });
    $("mathCharModal").classList.remove("hidden");
    // 主字发音：先读字，再读“组词的X”
    if (window.speakCharWithGroup) window.speakCharWithGroup(ch);
    else speak(ch);
    // 点击的汉字加入复习池
    if (window.Progress) window.Progress.recordClick(ch);
  }

  // 查拼音：优先组词拼音库（覆盖全），其次主程序的全局索引（带缓存），不再逐题扫描
  function charPinyin(ch) {
    if (window.WORD_PINYIN && window.WORD_PINYIN[ch]) return window.WORD_PINYIN[ch];
    if (window.charPinyinAny) return window.charPinyinAny(ch) || "";
    return "";
  }

  function speak(text) {
    if (window.speak) window.speak(text);
    else if (window.speechSynthesis) {
      try {
        var u = new SpeechSynthesisUtterance(text); u.lang = "zh-CN";
        window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
      } catch (e) {}
    }
  }

  // ---------- 题目列表 ----------
  function renderMathList() {
    var box = $("mathList");
    box.innerHTML = "";
    var qs = (window.MATH_QUESTIONS || []).filter(function (q) { return q.term === term; });
    qs.forEach(function (q) {
      var card = document.createElement("button");
      card.className = "math-card";
      var done = answered[q.id];
      var num = q.id.split('-')[1].replace(/^[a-z]+/, ''); // m1 -> 1，img3 -> 3
      card.innerHTML = '<span class="mc-num">' + num + '</span>' +
        '<span class="mc-text">' + q.stem.map(function (x) { return x[0]; }).join('') + '</span>' +
        '<span class="mc-badge">' + (done === undefined ? (q.type === 'image' ? '🖼️' : '☑️') : (done ? '✅' : '❌')) + '</span>';
      card.addEventListener("click", function () { openQuestion(q); });
      box.appendChild(card);
    });
    $("termShangMath").classList.toggle("sel", term === "上");
    $("termXiaMath").classList.toggle("sel", term === "下");
    var doneCount = qs.filter(function (q) { return answered[q.id] !== undefined; }).length;
    $("mathProgress").textContent = "已做 " + doneCount + " / " + qs.length + " 题";
  }

  // ---------- 打开题目 ----------
  function openQuestion(q) {
    clearAutoNext();
    if (window.stopSpeaking) window.stopSpeaking();
    $("mathCharModal").classList.add("hidden");
    currentQ = q;
    settled = false;
    $("mathQuizScreen").classList.remove("hidden");
    $("mathListScreen").classList.add("hidden");
    renderSegments($("mathStem"), q.stem, true);
    $("mathTypeLabel").textContent = q.type === "image" ? "🖼️ 看图数数" : "☑️ 选择题";
    // 图片题：题干下方显示 SVG 图形
    var imgBox = $("mathImage");
    if (q.type === "image" && q.image) {
      imgBox.innerHTML = q.image;
      imgBox.classList.remove("hidden");
    } else {
      imgBox.innerHTML = "";
      imgBox.classList.add("hidden");
    }
    var ansBox = $("mathAnswerArea");
    ansBox.innerHTML = "";

    // 所有题都是选择题（含图片题）
    (q.options || []).forEach(function (opt) {
      var b = document.createElement("button");
      b.className = "math-opt";
      renderSegments(b, opt, false);
      b.addEventListener("click", function () { checkAnswer(opt.map(function (x) { return x[0]; }).join('')); });
      ansBox.appendChild(b);
    });
    $("mathFeedback").textContent = "";
    $("mathFeedback").className = "math-feedback";
    // 只隐藏解析区并清空文字，不能清空 #mathExplain 本身（会连同 #mathExplainText 一起删掉）
    $("mathExplain").classList.add("hidden");
    $("mathExplainText").innerHTML = "";
    $("mathNextBtn").classList.add("hidden");
    $("mathBackBtn2").classList.add("hidden");
    window.scrollTo(0, 0);
  }

  // ---------- 判断对错 ----------
  function checkAnswer(val) {
    if (!currentQ || settled) return;
    settled = true;
    var correct = (val === currentQ.answer);
    answered[currentQ.id] = correct;
    saveAnswered();
    var fb = $("mathFeedback");
    if (correct) {
      rightCount++;
      fb.textContent = "✅ 答对啦！" + (currentQ.answer || "");
      fb.className = "math-feedback good";
      if (window.beep) window.beep(880, "sine", 0.16);
    } else {
      fb.textContent = "❌ 答错了，正确答案是 " + (currentQ.answer || "");
      fb.className = "math-feedback bad";
      if (window.beep) window.beep(300, "triangle", 0.2);
    }
    // 显示解析（逐字可点），随后自动跳下一题；也可点“下一题”立即跳转
    $("mathExplain").classList.remove("hidden");
    renderSegments($("mathExplainText"), currentQ.explain || [], true);
    $("mathBackBtn2").classList.remove("hidden");
    // 锁定全部选项：正确项高亮，其余置灰，之后点选项不再重复判分
    var opts = $("mathAnswerArea").querySelectorAll(".math-opt");
    opts.forEach(function (b) {
      if (b.textContent === currentQ.answer) b.classList.add("correct");
      b.classList.add("disabled");
    });
    // 自动下一题倒计时（点字弹窗打开时暂停，关闭后继续）
    var nextBtn = $("mathNextBtn");
    var remain = correct ? AUTO_NEXT_SEC.right : AUTO_NEXT_SEC.wrong;
    nextBtn.textContent = "下一题 (" + remain + "s) ➡";
    nextBtn.classList.remove("hidden");
    clearAutoNext();
    autoTimer = setInterval(function () {
      var modal = $("mathCharModal");
      if (modal && !modal.classList.contains("hidden")) return; // 正在点字查看，暂停计时
      if (!$("math-screen").classList.contains("active")) { clearAutoNext(); return; }
      remain--;
      if (remain <= 0) { clearAutoNext(); nextQuestion(); }
      else nextBtn.textContent = "下一题 (" + remain + "s) ➡";
    }, 1000);
  }

  function backToList() {
    clearAutoNext();
    $("mathCharModal").classList.add("hidden");
    $("mathQuizScreen").classList.add("hidden");
    $("mathListScreen").classList.remove("hidden");
    renderMathList();
  }

  // ---------- 事件 ----------
  function bind() {
    $("navMath").addEventListener("click", function () {
      showMathScreen();
      renderMathList();
    });
    $("mathBackBtn").addEventListener("click", backToList);
    $("mathBackBtn2").addEventListener("click", backToList);
    $("mathNextBtn").addEventListener("click", nextQuestion);
    $("termShangMath").addEventListener("click", function () { term = "上"; renderMathList(); });
    $("termXiaMath").addEventListener("click", function () { term = "下"; renderMathList(); });
    $("mathCloseModal").addEventListener("click", function () { $("mathCharModal").classList.add("hidden"); });
    $("mathCharModal").addEventListener("click", function (e) { if (e.target === this) this.classList.add("hidden"); });
  }

  function showMathScreen() {
    // 切换主APP屏幕到数学
    window.showMathScreen();
  }

  function init() { bind(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  // 暴露给主APP
  window.MathApp = { init: init, renderMathList: renderMathList };
})();