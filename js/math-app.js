/* =========================================================
   数学专项练习模块（小学 1~4 年级，按年级 + 专项章节组织）
   章节练习 / 随机闯关 10 题 / 错题本 / 点字发音+组词 / 读题 / 自动下一题
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var ANSWER_KEY = "shizi_math_answered_v1";
  var GRADE_KEY = "shizi_math_grade_v1";
  var AUTO_NEXT_SEC = { right: 2, wrong: 4 }; // 答对 2 秒、答错 4 秒（留时间看正确答案与解析）
  var ROUND_SIZE = 10;
  var ROUND_REWARD_RIGHT = 8; // 随机闯关 10 题一次答对 8 题及以上可领奖励
  var GRADE_NAMES = { 1: "一年级", 2: "二年级", 3: "三年级", 4: "四年级" };

  var QUESTIONS = window.MATH_QUESTIONS || [];
  var TOPICS = window.MATH_TOPICS || [];
  var topicMap = {};
  TOPICS.forEach(function (t) { topicMap[t.id] = t; });

  var grade = 1;
  try {
    var sg = parseInt(localStorage.getItem(GRADE_KEY), 10);
    if (sg >= 1 && sg <= 4) grade = sg;
  } catch (e) {}

  var answered = {};     // { 题目id: true/false }，持久化到 localStorage
  var view = "topics";   // topics | chapter | wrong
  var activeTopic = null;
  var playlist = [];     // 当前练习的题目序列（章节 / 错题本 / 随机闯关）
  var playlistIndex = 0;
  var playlistReturn = "topics"; // topics | chapter | wrong | round
  var currentQ = null;
  var settled = false;   // 当前打开的这道题，本轮是否已经作答（防止重复点选项反复计分）
  var autoTimer = null;  // 答完自动跳下一题的倒计时
  var roundInfo = null;  // 随机闯关状态：{ right, total, grade }
  var combo = 0;         // 当前练习连续答对次数（用于连击音效与英文播报）
  var sessionCorrect = 0;
  var roundCelebrated = false;

  // ---------- 同题型巩固（答错→答对→换一题同类型→答对才进下一类型，循环）----------
  var missed = {};             // { 题目id: true }：本题本次作答过程中曾经答错过
  var reinforceCount = 0;      // 本轮已插入的巩固题数
  var reinforceNotified = false; // 是否已告知小朋友"会再出一题、答对才能继续"
  var awaitingCorrect = false; // 当前题解错后还没答对：不允许滑到下一类型
  var MAX_REINFORCE = 60;      // 防异常膨胀的保护上限
  var TIP_FIRST_WRONG = "小朋友，这道题先答对哦～我再给你出一道同类型的题，那题答对了才能接着往下做！";
  var TIP_VARIANT = "小朋友，我再给你出一道同类型的题哦～这题答对了，才能继续答接下来的问题！";

  // ---------- 基础数据 ----------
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

  function questionsByGrade(g) {
    return QUESTIONS.filter(function (q) { return q.grade === g; });
  }
  function questionsByTopic(tid) {
    return QUESTIONS.filter(function (q) { return q.topic === tid; });
  }
  function wrongQuestions() {
    return QUESTIONS.filter(function (q) { return answered[q.id] === false; });
  }
  function segText(segments) {
    return (segments || []).map(function (x) { return x[0]; }).join("");
  }
  function problemStemText(q) { return segText(q.stem); }
  function isJudge(q) {
    if (!q.options || q.options.length !== 2) return false;
    var a = segText(q.options[0]), b = segText(q.options[1]);
    return (a === "对" && b === "错") || (a === "错" && b === "对");
  }
  function escapeHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function clearAutoNext() {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
  }

  // ---------- 渲染题干（逐字可点）----------
  // interactive=false 用于选项：选项里的字不绑点读，避免“想听发音却直接提交答案”
  function renderSegments(container, segments, interactive) {
    container.innerHTML = "";
    if (interactive === undefined) interactive = true;
    (segments || []).forEach(function (item) {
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
    var phrase = window.charWordPhrase ? window.charWordPhrase(ch)
      : (((window.WORD_GROUPS && window.WORD_GROUPS[ch]) || "这个" + ch) + "的" + ch);
    var box = $("mathWord");
    box.innerHTML = "";
    phrase.split("").forEach(function (c) {
      if (!c.trim()) return;
      var span = document.createElement("span");
      span.className = "mw-char";
      span.textContent = c;
      span.setAttribute("data-c", c);
      span.addEventListener("click", function () {
        $("mathChar").textContent = c;              // 顶部大字切换为所点字
        $("mathPinyin").textContent = charPinyin(c) || "";
        if (window.speakCharWithGroup) window.speakCharWithGroup(c);
        else speak(c);
        if (window.Progress) window.Progress.recordClick(c); // 加入常复习字
      });
      box.appendChild(span);
    });
    $("mathCharModal").classList.remove("hidden");
    $("mathTip").textContent = "🔊 正在发音…";
    // 主字发音：先读字，再读“组词的X”
    function onAllFail() {
      if ($("mathChar").textContent === ch) $("mathTip").textContent = "发音加载失败，请检查网络";
    }
    function onFinish() {
      if ($("mathChar").textContent === ch) $("mathTip").textContent = "";
    }
    if (window.speakCharWithGroup) window.speakCharWithGroup(ch, onAllFail, onFinish);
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

  // ---------- 列表界面 ----------
  function showListBase() {
    $("mathListScreen").classList.remove("hidden");
    $("mathQuizScreen").classList.add("hidden");
    $("mathRoundResult").classList.add("hidden");
  }
  function showQuizBase() {
    $("mathListScreen").classList.add("hidden");
    $("mathRoundResult").classList.add("hidden");
    $("mathQuizScreen").classList.remove("hidden");
  }

  function renderTopics() {
    view = "topics";
    activeTopic = null;
    $("math-screen").classList.remove("tv-chapter-open");
    $("mathTopicsView").classList.remove("hidden");
    $("mathChapterView").classList.add("hidden");
    $("mathGradeTabs").querySelectorAll(".term-btn").forEach(function (b) {
      var sel = parseInt(b.getAttribute("data-grade"), 10) === grade;
      b.classList.toggle("sel", sel);
      b.setAttribute("aria-selected", sel ? "true" : "false");
    });
    var gqs = questionsByGrade(grade);
    var done = 0, right = 0, wrong = 0;
    gqs.forEach(function (q) {
      if (answered[q.id] !== undefined) {
        done++;
        if (answered[q.id]) right++; else wrong++;
      }
    });
    $("mathProgress").textContent = GRADE_NAMES[grade] + " · 共 " + gqs.length + " 题 · 已做 " + done +
      " 题" + (done ? " · 答对 " + right + " 题" : "") + (wrong ? " · 错题 " + wrong + " 道" : "");
    var allWrong = wrongQuestions().length;
    $("mathWrongCount").textContent = allWrong;
    if (window.MathAdventureApp && window.MathAdventureApp.updateEntry) {
      try { window.MathAdventureApp.updateEntry(grade); } catch (e) {}
    }

    var box = $("mathTopics");
    box.innerHTML = "";
    TOPICS.filter(function (t) { return t.grade === grade; }).forEach(function (t) {
      var qs = questionsByTopic(t.id);
      var doneT = 0, wrongT = 0;
      qs.forEach(function (q) {
        if (answered[q.id] !== undefined) {
          doneT++;
          if (answered[q.id] === false) wrongT++;
        }
      });
      var pct = qs.length ? Math.round(doneT / qs.length * 100) : 0;
      var card = document.createElement("button");
      card.className = "topic-card";
      card.innerHTML =
        '<span class="tc-icon">' + t.icon + '</span>' +
        '<span class="tc-body"><b>' + escapeHtml(t.name) + '</b>' +
        '<small>' + escapeHtml(t.desc) + '</small>' +
        '<span class="tc-meta"><span>已做 ' + doneT + '/' + qs.length + '</span>' +
        '<span class="tc-bar"><i style="width:' + pct + '%"></i></span>' +
        (wrongT ? '<em class="tc-wrong">错 ' + wrongT + '</em>' : '') +
        '</span></span>' +
        '<span class="tc-arrow">›</span>';
      card.addEventListener("click", function () { openTopic(t.id); });
      box.appendChild(card);
    });
    boxScrollTop("mathTopics");
  }

  function renderQuestionCards(qs, returnType, showTag) {
    var box = $("mathList");
    box.innerHTML = "";
    if (!qs.length) {
      box.innerHTML = '<p class="math-empty">🎉 这里暂时没有题目，去别的专项看看吧！</p>';
      return;
    }
    qs.forEach(function (q, idx) {
      var card = document.createElement("button");
      card.className = "math-card";
      var done = answered[q.id];
      var badge = done === undefined ? (q.type === "image" ? "🖼️" : (isJudge(q) ? "⚖️" : "☑️")) : (done ? "✅" : "❌");
      var t = topicMap[q.topic] || { icon: "", name: "" };
      var tag = showTag ? '<span class="mc-tag">' + t.icon + ' ' + escapeHtml(t.name) + '</span>' : "";
      card.innerHTML = '<span class="mc-num">' + (idx + 1) + '</span>' +
        '<span class="mc-text">' + tag + escapeHtml(problemStemText(q)) + '</span>' +
        '<span class="mc-badge">' + badge + '</span>';
      card.addEventListener("click", function () { beginPlaylist(qs, idx, returnType); });
      box.appendChild(card);
    });
  }

  function openTopic(tid) {
    var t = topicMap[tid];
    if (!t) { renderTopics(); return; }
    view = "chapter";
    activeTopic = tid;
    $("math-screen").classList.add("tv-chapter-open");
    $("mathTopicsView").classList.add("hidden");
    $("mathChapterView").classList.remove("hidden");
    var qs = questionsByTopic(tid);
    var done = 0, wrong = 0;
    qs.forEach(function (q) { if (answered[q.id] !== undefined) { done++; if (answered[q.id] === false) wrong++; } });
    $("mathChapterTitle").textContent = t.icon + " " + t.name;
    $("mathChapterDesc").textContent = t.desc + " · 共 " + qs.length + " 题 · 已做 " + done + " 题" +
      (wrong ? " · 错题 " + wrong + " 道" : "");
    var startBtn = $("mathChapterStart");
    startBtn.classList.remove("hidden");
    startBtn.textContent = done > 0 ? "▶ 继续练习本章" : "▶ 开始练习本章";
    renderQuestionCards(qs, "chapter", false);
    boxScrollTop("mathList");
  }

  function openWrongView() {
    showListBase();
    view = "wrong";
    activeTopic = null;
    $("math-screen").classList.add("tv-chapter-open");
    $("mathTopicsView").classList.add("hidden");
    $("mathChapterView").classList.remove("hidden");
    var qs = wrongQuestions();
    $("mathChapterTitle").textContent = "📕 错题本";
    $("mathChapterDesc").textContent = qs.length
      ? "共 " + qs.length + " 道错题，答对后会自动移出错题本。"
      : "太棒了，现在没有错题！";
    var startBtn = $("mathChapterStart");
    if (qs.length) {
      startBtn.classList.remove("hidden");
      startBtn.textContent = "▶ 重练错题";
      renderQuestionCards(qs, "wrong", true);
    } else {
      startBtn.classList.add("hidden");
      $("mathList").innerHTML = '<p class="math-empty">🎉 错题都消灭啦，继续保持！</p>';
    }
    boxScrollTop("mathList");
  }

  function boxScrollTop(id) {
    var el = $(id);
    if (el) el.scrollTop = 0;
  }

  function backToTopics() {
    clearAutoNext();
    if (window.stopSpeaking) window.stopSpeaking();
    $("mathCharModal").classList.add("hidden");
    roundInfo = null;
    showListBase();
    renderTopics();
  }

  // ---------- 练习会话 ----------
  function beginPlaylist(qs, startIdx, returnTo) {
    if (!qs || !qs.length) return;
    if (returnTo !== "round") roundInfo = null;
    playlist = qs.slice();
    playlistIndex = Math.max(0, Math.min(startIdx || 0, playlist.length - 1));
    playlistReturn = returnTo;
    combo = 0;
    sessionCorrect = 0;
    missed = {};
    reinforceCount = 0;
    reinforceNotified = false;
    clearReinforceTip();
    showQuizBase();
    openQuestion(playlist[playlistIndex]);
  }

  // ---------- 同题型巩固：提示条 + 变体题生成 ----------
  function showReinforceTip(text, speakIt) {
    var el = $("mathReinforceTip");
    if (!el) return;
    el.textContent = text;
    el.classList.remove("hidden");
    if (speakIt) {
      // 稍延迟，避开 openQuestion 里的 stopSpeaking 竞态
      setTimeout(function () {
        if ($("mathQuizScreen") && !$("mathQuizScreen").classList.contains("hidden") &&
            el.textContent === text) speak(text);
      }, 420);
    }
  }
  function clearReinforceTip() {
    var el = $("mathReinforceTip");
    if (el) { el.textContent = ""; el.classList.add("hidden"); }
  }
  function makeReinforce(src) {
    if (!window.MathVariants || reinforceCount >= MAX_REINFORCE) return null;
    var used = {};
    playlist.forEach(function (q) { used[window.MathVariants.stemText(q)] = true; });
    var v = window.MathVariants.make(src, { used: used, seed: reinforceCount });
    if (!v) return null;
    reinforceCount++;
    return v;
  }

  // ---------- 打开题目 ----------
  // 渲染选择题选项（首次乱序；答错重做时换掉全部错误选项并重新乱序）
  function renderMathOptions(q, isRetry) {
    var ansBox = $("mathAnswerArea");
    ansBox.innerHTML = "";
    var prevText = (q.options || []).map(segText);
    var prevOrder = q._quizPrevOrder || prevText;
    var answerText = String(q.answer);
    var texts;
    if (isRetry && window.QuizOptions) {
      if (!q._quizSeenWrong) q._quizSeenWrong = {};
      for (var si = 0; si < prevOrder.length; si++) {
        if (prevOrder[si] !== answerText) q._quizSeenWrong[prevOrder[si]] = true;
      }
      if (prevOrder.length <= 2) {
        texts = window.QuizOptions.shuffleOrder(prevOrder, prevOrder);
      } else {
        var wrongCount = Math.max(1, prevOrder.length - 1);
        var fresh = window.QuizOptions.freshMath(answerText, prevOrder, q._quizSeenWrong,
          q.topic, q.grade || grade, wrongCount, problemStemText(q));
        texts = window.QuizOptions.build(answerText, fresh, prevOrder);
      }
    } else {
      var baseTexts = prevText.slice();
      if (window.QuizOptions && window.QuizOptions.enrichMath) {
        baseTexts = window.QuizOptions.enrichMath(answerText, baseTexts,
          problemStemText(q), q.topic, q.grade || grade, 5);
      }
      texts = shuffle(baseTexts);
    }
    if (texts.length >= 5) ansBox.classList.add("math-answer-5");
    else ansBox.classList.remove("math-answer-5");
    q.options = texts.map(textToSegs);
    q._quizPrevOrder = texts.slice();
    texts.forEach(function (text, i) {
      var opt = q.options[i];
      var b = document.createElement("button");
      b.className = "math-opt";
      renderSegments(b, opt, false);
      b.addEventListener("click", function () { checkAnswer(segText(opt)); });
      ansBox.appendChild(b);
    });
    if (isRetry && window.QuizOptions) window.QuizOptions.focusFirst(ansBox);
  }

  function openQuestion(q) {
    clearAutoNext();
    if (window.stopSpeaking) window.stopSpeaking();
    $("mathCharModal").classList.add("hidden");
    currentQ = q;
    q._quizSeenWrong = {};
    q._quizPrevOrder = null;
    settled = false;
    // 曾答错过但还没"答对兑换"的题，滑回来时仍要求先答对
    awaitingCorrect = !!missed[q.id];
    $("mathBackBtn").textContent = playlistReturn === "round" ? "‹ 退出闯关"
      : (playlistReturn === "wrong" ? "‹ 返回错题本" : "‹ 返回本章");
    renderSegments($("mathStem"), q.stem, true);
    var t = topicMap[q.topic] || { name: "" };
    var kind = q.type === "image" ? "看图题" : (isJudge(q) ? "判断题" : "选择题");
    $("mathTypeLabel").textContent = t.name + " · " + kind +
      (q.__isVariant ? " · 🔁 同类型巩固" : "") + " · " + (playlistIndex + 1) + "/" + playlist.length;
    // 巩固题：显眼提示"这题答对了才能继续往下做"
    if (q.__isVariant) showReinforceTip(TIP_VARIANT, true);
    else clearReinforceTip();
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

    // 所有题都是选择题（含图片题、判断题），选项乱序显示
    renderMathOptions(q);
    $("mathFeedback").textContent = "";
    $("mathFeedback").className = "math-feedback";
    // 只隐藏解析区并清空文字，不能清空 #mathExplain 本身（会连同 #mathExplainText 一起删掉）
    $("mathExplain").classList.add("hidden");
    $("mathExplainText").innerHTML = "";
    $("mathNextBtn").classList.add("hidden");
    window.scrollTo(0, 0);
    boxScrollTop("app");
  }

  function speakCurrentQuestion() {
    if (!currentQ) return;
    var txt = problemStemText(currentQ);
    if (!txt) return;
    if (window.stopEncouragementAudio) { try { window.stopEncouragementAudio(); } catch (e0) {} }
    speak(txt);
  }

  // ---------- 详细引导式解析（讲方法，不直接给答案；逐字可点）----------
  function textToSegs(text) {
    // 把文字转成逐字 [字,拼音] 结构，拼音从 WORD_PINYIN / WORD_GROUPS 查
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var py = (window.WORD_PINYIN && window.WORD_PINYIN[ch]) || null;
      if (!py && /[\u4e00-\u9fff]/.test(ch)) py = null;
      out.push([ch, py]);
    }
    return out;
  }

  function showDetailedExplain(q) {
    var box = $("mathExplain");
    box.classList.remove("hidden");
    var target = $("mathExplainText");
    target.innerHTML = "";

    // 第一步：读题（用题干）
    var step1 = document.createElement("div");
    step1.className = "ex-step";
    var t1 = document.createElement("b");
    t1.textContent = "① 先读题：";
    step1.appendChild(t1);
    renderSegments(step1, q.stem || [], true);
    target.appendChild(step1);

    // 第二步：找方法（用原解析，它含列式思路）
    var step2 = document.createElement("div");
    step2.className = "ex-step";
    var t2 = document.createElement("b");
    t2.textContent = "② 想一想：";
    step2.appendChild(t2);
    var exp = (q.explain || []).slice();
    // 把解析末尾的"等于X""是X"去掉，避免直接给答案
    exp = trimAnswerFromExplain(exp, q.answer);
    renderSegments(step2, exp, true);
    target.appendChild(step2);

    // 第三步：引导提示
    var step3 = document.createElement("div");
    step3.className = "ex-step";
    var t3 = document.createElement("b");
    t3.textContent = "③ 再试一次：";
    step3.appendChild(t3);
    var hint = document.createElement("span");
    hint.textContent = "按上面的方法算一算，再选一个答案吧！";
    step3.appendChild(hint);
    target.appendChild(step3);
  }

  // 去掉解析里直接暴露答案的片段（如"等于5""是5条"）
  function trimAnswerFromExplain(exp, answer) {
    var text = exp.map(function (x) { return x[0]; }).join('');
    var ansNum = (answer + '').match(/\d+/);
    if (ansNum) {
      // 找到"等于X""是X"等直接答案表述，截断到逗号前
      var idx = text.indexOf('等于' + ansNum[0]);
      if (idx < 0) idx = text.indexOf('是' + ansNum[0]);
      if (idx >= 0) {
        // 把直接答案改成问句，保留列式思路（如"9减4等于几呢"）
        var tail = text.slice(idx);
        tail = tail.replace(new RegExp(ansNum[0], 'g'), '几');
        text = text.slice(0, idx) + tail;
      }
    }
    return textToSegs(text);
  }

  // ---------- 判断对错 ----------
  function checkAnswer(val) {
    if (!currentQ || settled) return;
    settled = true;
    var correct = (val === currentQ.answer);
    var isVariant = !!currentQ.__isVariant;
    // 巩固题是临时生成的（id 不在题库里）：不写章节进度，也不计入随机闯关成绩
    if (!isVariant) { answered[currentQ.id] = correct; saveAnswered(); }
    if (roundInfo && correct && !isVariant) roundInfo.right++;
    var wasMissed = !!missed[currentQ.id];
    var afterWrong = wasMissed;
    var fb = $("mathFeedback");
    if (correct) {
      combo++;
      sessionCorrect++;
      awaitingCorrect = false;
      var extra = "";
      // 关键：这题曾经答错过 → 答对后立刻插入一道"同题型、换名字换数字"的巩固题，
      // 只有巩固题也答对，才会继续到下一类型（巩固题再答错又答对，则继续循环出变体）
      if (wasMissed) {
        var vq = makeReinforce(currentQ);
        if (vq) {
          delete missed[currentQ.id]; // 已兑换，避免返回本题时重复插入
          playlist.splice(playlistIndex + 1, 0, vq);
          extra = " 小朋友，我再给你出一题哦～";
          showReinforceTip(TIP_VARIANT, false);
          // 序列变长了，进度分母同步刷新
          var lab = $("mathTypeLabel");
          lab.textContent = lab.textContent.replace(/\d+\/\d+$/, (playlistIndex + 1) + "/" + playlist.length);
        }
      }
      fb.textContent = (afterWrong ? "✅ 这次答对啦，继续加油！" : "✅ 答对啦！" + (combo >= 2 ? " 连对 " + combo + " 题！" : "")) + extra;
      fb.className = "math-feedback good";
      if (window.playAnswerSound) {
        window.playAnswerSound(true, combo, { voice: false, firstInSession: sessionCorrect === 1, afterWrong: afterWrong });
      }
      if (window.ParentGate && window.ParentGate.onRight) window.ParentGate.onRight();
      var kidRewardShown = false;
      if (!afterWrong && window.maybeKidReward) {
        try { kidRewardShown = window.maybeKidReward(combo, { firstInSession: sessionCorrect === 1 }); } catch (e) {}
      }
      if (!kidRewardShown && window.playCorrectVoice) window.playCorrectVoice(combo, sessionCorrect === 1, null, { afterWrong: afterWrong });
    } else {
      combo = 0;
      var firstWrong = !missed[currentQ.id];
      missed[currentQ.id] = true;
      awaitingCorrect = true; // 答对之前不让滑到下一类型
      // 答错：移除所有指导性提示，只中性提示换组重选，换掉全部错误选项并重新打乱
      clearReinforceTip();
      fb.textContent = "❌ 换一组新选项，再试一次～";
      fb.className = "math-feedback bad";
      var lossRes = null;
      if (firstWrong) {
        try { lossRes = window.notifyFirstWrong ? window.notifyFirstWrong() : null; } catch (eLoss) { lossRes = null; }
      }
      if (window.playAnswerSound) window.playAnswerSound(false, 0, firstWrong ? { firstWrong: true, cardLost: !!(lossRes && lossRes.deducted) } : undefined);
      settled = false; // 允许重新作答
      // 记入全局错题本（巩固题是临时题，不写无效 id）
      if (!isVariant && window.Progress && window.Progress.recordWrongQuestion) {
        window.Progress.recordWrongQuestion("math:" + currentQ.id, "数学", problemStemText(currentQ));
      }
      renderMathOptions(currentQ, true); // 换新干扰项并重新乱序
      $("mathExplain").classList.add("hidden");
      $("mathExplainText").innerHTML = "";
      return; // 不自动跳题、不锁定选项，也不显示任何提示/解析
    }
    // 答对：显示详细解析（逐字可点），随后自动跳下一题
    showDetailedExplain(currentQ);
    // 自动下一题倒计时（点字弹窗打开时暂停，关闭后继续）；按钮只显示“下一题”，不显示倒计时数字
    var nextBtn = $("mathNextBtn");
    var remain = correct ? AUTO_NEXT_SEC.right : AUTO_NEXT_SEC.wrong;
    var isLast = playlistIndex >= playlist.length - 1;
    nextBtn.textContent = isLast
      ? (roundInfo ? "查看成绩 🏆" : (playlistReturn === "wrong" ? "完成重练 ✓" : "完成本章 ✓"))
      : "下一题 ➡";
    nextBtn.classList.remove("hidden");
    clearAutoNext();
    autoTimer = setInterval(function () {
      var modal = $("mathCharModal");
      if (modal && !modal.classList.contains("hidden")) return; // 正在点字查看，暂停计时
      if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) return; // 小朋友奖励弹窗/语音期间暂停
      if (window.ParentGate && window.ParentGate.isBusy && window.ParentGate.isBusy()) return; // 奖励确认弹窗期间暂停
      if (!$("math-screen").classList.contains("active")) { clearAutoNext(); return; }
      remain--;
      if (remain <= 0) { clearAutoNext(); nextQuestion(); }
    }, 1000);
  }

  // 跳到上一题（向下滑）
  function prevQuestion() {
    clearAutoNext();
    if (playlistIndex > 0) {
      playlistIndex--;
      openQuestion(playlist[playlistIndex]);
    }
  }

  // 跳到当前练习序列的下一题；已是最后一题则结算/返回列表
  function nextQuestion() {
    clearAutoNext();
    if (awaitingCorrect) {
      return;
    }
    if (playlistIndex + 1 < playlist.length) {
      playlistIndex++;
      openQuestion(playlist[playlistIndex]);
    } else {
      finishPlaylist();
    }
  }

  function finishPlaylist() {
    clearAutoNext();
    if (window.stopSpeaking) window.stopSpeaking();
    if (roundInfo) { showRoundResult(); return; }
    showListBase();
    if (playlistReturn === "wrong") openWrongView();
    else if (activeTopic) openTopic(activeTopic);
    else renderTopics();
  }

  // ---------- 随机闯关结算 ----------
  function showRoundResult() {
    if (!roundInfo) { backToTopics(); return; }
    showListBase();
    $("mathTopicsView").classList.add("hidden");
    $("mathChapterView").classList.add("hidden");
    $("mathRoundResult").classList.remove("hidden");
    var info = roundInfo;
    var stars = info.right >= info.total ? "⭐⭐⭐" : (info.right >= ROUND_REWARD_RIGHT ? "⭐⭐" : (info.right >= 6 ? "⭐" : "🌱"));
    $("mathRoundTitle").textContent = info.right >= info.total ? "全对啦！太厉害了！" : "数学闯关完成！";
    $("mathRoundStars").textContent = stars;
    var unlocked = info.right >= ROUND_REWARD_RIGHT;
    $("mathRoundText").textContent = "一次答对 " + info.right + " / " + info.total + " 题。" +
      (unlocked ? "太棒了，解锁一份奖励！" : "再认真读题，多练几次就能集齐星星啦！");
    $("mathRewardBtn").classList.toggle("hidden", !unlocked);
    if (!roundCelebrated) {
      roundCelebrated = true;
      if (window.playVictorySound) window.playVictorySound(info.right >= info.total);
    }
    window.scrollTo(0, 0);
  }

  function claimRoundReward() {
    if (!roundInfo || roundInfo.right < ROUND_REWARD_RIGHT) return;
    var reason = "数学闯关一次答对 " + roundInfo.right + "/" + roundInfo.total + " 题，太棒啦！";
    if (window.showRewardForMath) {
      window.showRewardForMath(reason, function () {
        if (window.showMathScreen) window.showMathScreen();
        if (roundInfo) showRoundResult();
        else backToTopics();
      });
    } else {
      alert(reason);
    }
  }

  function startRandomRound() {
    clearAutoNext();
    if (window.stopSpeaking) window.stopSpeaking();
    var pool = questionsByGrade(grade).slice();
    if (!pool.length) return;
    shuffle(pool);
    var qs = pool.slice(0, Math.min(ROUND_SIZE, pool.length));
    roundInfo = { right: 0, total: qs.length, grade: grade };
    roundCelebrated = false;
    beginPlaylist(qs, 0, "round");
  }

  function backFromQuiz() {
    clearAutoNext();
    if (window.stopSpeaking) window.stopSpeaking();
    $("mathCharModal").classList.add("hidden");
    roundInfo = null;
    showListBase();
    if (playlistReturn === "wrong") openWrongView();
    else if (playlistReturn === "chapter" && activeTopic) openTopic(activeTopic);
    else renderTopics();
  }

  // 安卓硬件返回 / 浏览器返回：数学模块内部先逐级返回
  function handleBack() {
    var modal = $("mathCharModal");
    if (modal && !modal.classList.contains("hidden")) { modal.classList.add("hidden"); return true; }
    var scr = $("math-screen");
    if (!scr || !scr.classList.contains("active")) return false;
    if (!$("mathQuizScreen").classList.contains("hidden")) { backFromQuiz(); return true; }
    if (!$("mathRoundResult").classList.contains("hidden")) { backToTopics(); return true; }
    if (!$("mathChapterView").classList.contains("hidden")) { backToTopics(); return true; }
    return false; // 专项列表页：交给主程序回首页
  }

  // 主程序切走屏幕时调用：清理计时器和发音
  function leaveMath() {
    clearAutoNext();
    if (window.stopSpeaking) window.stopSpeaking();
    $("mathCharModal").classList.add("hidden");
  }

  function resetMath() {
    answered = {};
    try { localStorage.removeItem(ANSWER_KEY); } catch (e) {}
    clearAutoNext();
    if (window.stopSpeaking) window.stopSpeaking();
    roundInfo = null;
    combo = 0;
    sessionCorrect = 0;
    playlist = [];
    playlistIndex = 0;
    currentQ = null;
    $("mathCharModal").classList.add("hidden");
    if ($("math-screen").classList.contains("active")) {
      showListBase();
      backToTopics();
    }
  }

  // ---------- 事件 ----------
  function bind() {
    $("navMath").addEventListener("click", function () {
      showMathScreen();
      roundInfo = null;
      showListBase();
      renderTopics();
    });
    $("mathBackBtn").addEventListener("click", backFromQuiz);
    $("mathNextBtn").addEventListener("click", nextQuestion);
    $("mathSpeakBtn").addEventListener("click", speakCurrentQuestion);
    $("mathChapterBack").addEventListener("click", backToTopics);
    $("mathChapterStart").addEventListener("click", function () {
      if (view === "wrong") {
        var wqs = wrongQuestions();
        if (wqs.length) beginPlaylist(wqs, 0, "wrong");
      } else if (view === "chapter" && activeTopic) {
        var qs = questionsByTopic(activeTopic);
        if (!qs.length) return;
        var start = 0;
        for (var i = 0; i < qs.length; i++) {
          if (answered[qs[i].id] === undefined) { start = i; break; }
        }
        beginPlaylist(qs, start, "chapter");
      }
    });
    $("mathWrongBtn").addEventListener("click", function () { openWrongView(); });
    $("mathGradeTabs").querySelectorAll(".term-btn").forEach(function (b) {
      b.addEventListener("click", function () {
        var g = parseInt(b.getAttribute("data-grade"), 10);
        if (g >= 1 && g <= 4) {
          grade = g;
          try { localStorage.setItem(GRADE_KEY, String(grade)); } catch (e) {}
          renderTopics();
        }
      });
    });
    $("mathRandomBtn").addEventListener("click", startRandomRound);
    $("mathRoundAgain").addEventListener("click", function () {
      roundInfo = null;
      startRandomRound();
    });
    $("mathRoundBack").addEventListener("click", backToTopics);
    $("mathRewardBtn").addEventListener("click", claimRoundReward);
    $("mathCloseModal").addEventListener("click", function () { $("mathCharModal").classList.add("hidden"); });
    $("mathCharModal").addEventListener("click", function (e) { if (e.target === this) this.classList.add("hidden"); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (!$("mathCharModal").classList.contains("hidden")) $("mathCharModal").classList.add("hidden");
      }
    });
    // 上下滑动切题：跟手位移 + 松手动画（像滑视频）
    var swipeArea = $("math-screen");
    var sy = null, sx = null, curDy = 0, dragging = false;
    var slideEl = $("mathSlideInner");
    swipeArea.addEventListener("touchstart", function (e) {
      if (!$("math-screen").classList.contains("active")) return;
      if (!$("mathQuizScreen") || $("mathQuizScreen").classList.contains("hidden")) return;
      if (!$("mathCharModal").classList.contains("hidden")) return;
      if (e.touches.length !== 1) return;
      sy = e.touches[0].clientY; sx = e.touches[0].clientX; curDy = 0; dragging = true;
      slideEl.classList.remove("snap-back", "slide-in-from-below", "slide-in-from-above");
      slideEl.classList.add("dragging");
    }, { passive: true });
    swipeArea.addEventListener("touchmove", function (e) {
      if (!dragging || sy === null) return;
      curDy = e.touches[0].clientY - sy;
      var dx = e.touches[0].clientX - sx;
      if (Math.abs(dx) > Math.abs(curDy)) return; // 横向滑动不处理
      // 阻尼：位移越大阻力越大
      var damped = curDy * 0.6;
      slideEl.style.transform = "translateY(" + damped + "px)";
      slideEl.style.opacity = String(Math.max(0.4, 1 - Math.abs(curDy) / 500));
    }, { passive: true });
    swipeArea.addEventListener("touchend", function (e) {
      if (!dragging || sy === null) return;
      dragging = false;
      slideEl.classList.remove("dragging");
      sx = sy = null;
      var THRESH = 70;
      var dir = curDy < -THRESH ? "up" : (curDy > THRESH ? "down" : null);
      if (!dir) {
        // 未达阈值：回弹
        slideEl.classList.add("snap-back");
        slideEl.style.transform = "translateY(0)";
        slideEl.style.opacity = "1";
        return;
      }
      // 滑出动画，动画结束后切题并滑入
      slideEl.classList.add(dir === "up" ? "slide-out-up" : "slide-out-down");
      slideEl.style.transform = "";
      slideEl.style.opacity = "";
      setTimeout(function () {
        var el0 = $("mathSlideInner");
        if (dir === "up") nextQuestion(); else prevQuestion();
        // 新题从反方向滑入
        var el = $("mathSlideInner");
        el.classList.remove("slide-out-up", "slide-out-down");
        el.style.transform = ""; el.style.opacity = "";
        el.classList.add(dir === "up" ? "slide-in-from-below" : "slide-in-from-above");
        setTimeout(function () { el.classList.remove("slide-in-from-below", "slide-in-from-above"); }, 300);
      }, 240);
    }, { passive: true });
  }

  function showMathScreen() {
    // 切换主APP屏幕到数学
    if (window.showMathScreen) window.showMathScreen();
  }

  function init() { bind(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  // 暴露给主APP
  window.MathApp = {
    init: init,
    renderMathList: renderTopics,
    leave: leaveMath,
    reset: resetMath,
    backToTopics: backToTopics,
    handleBack: handleBack,
    next: nextQuestion,
    prev: prevQuestion
  };
})();