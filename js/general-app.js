/* =========================================================
   常识 · 认识世界模块（科学 / 社会 / 方位 / 自然 / 时间 / 安全）
   6 个章节 72 道选择题 / 知识小卡片 / 随机挑战 12 题 / 点字发音+组词 / 读题 / 自动下一题
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var ANSWER_KEY = "shizi_general_answered_v1";
  var AUTO_NEXT_SEC = { right: 2, wrong: 4 };
  var ROUND_SIZE = 12;
  var ROUND_REWARD_RIGHT = 9;

  var QUESTIONS = window.GENERAL_QUESTIONS || [];
  var TOPICS = window.GENERAL_TOPICS || [];
  var topicMap = {};
  TOPICS.forEach(function (t) { topicMap[t.id] = t; });

  var answered = {};
  var view = "topics";
  var activeTopic = null;
  var playlist = [];
  var playlistIndex = 0;
  var playlistReturn = "topics";
  var currentQ = null;
  var settled = false;
  var autoTimer = null;
  var roundInfo = null;
  var combo = 0;
  var sessionCorrect = 0;
  var roundCelebrated = false;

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

  function questionsByTopic(tid) {
    return QUESTIONS.filter(function (q) { return q.topic === tid; });
  }
  function segText(segments) {
    return (segments || []).map(function (x) { return x[0]; }).join("");
  }
  function problemStemText(q) { return segText(q.stem); }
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
  function stopSpeech() {
    if (window.stopSpeaking) window.stopSpeaking();
  }

  // ---------- 渲染题干（逐字可点）----------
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

  function charPinyin(ch) {
    if (window.WORD_PINYIN && window.WORD_PINYIN[ch]) return window.WORD_PINYIN[ch];
    if (window.charPinyinAny) return window.charPinyinAny(ch) || "";
    return "";
  }

  function sayChinese(text) {
    if (window.speak) window.speak(text);
    else if (window.speechSynthesis) {
      try {
        var u = new SpeechSynthesisUtterance(text); u.lang = "zh-CN";
        window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
      } catch (e) {}
    }
  }

  // ---------- 点字弹窗：拼音 + 组词 + 发音 ----------
  function speakGeneralChar(ch) {
    if (window.isSoundOn && !window.isSoundOn()) {
      $("generalTip").textContent = "🔇 声音已关闭，点右上角喇叭打开声音";
      return;
    }
    $("generalTip").textContent = "🔊 正在发音…";
    function onAllFail() {
      if ($("generalChar").textContent === ch) $("generalTip").textContent = "发音加载失败，请检查网络";
    }
    function onFinish() {
      if ($("generalChar").textContent === ch) $("generalTip").textContent = "";
    }
    if (window.speakCharWithGroup) window.speakCharWithGroup(ch, onAllFail, onFinish);
    else { sayChinese(ch); $("generalTip").textContent = ""; }
  }
  function closeCharModal() {
    var modal = $("generalCharModal");
    if (modal && !modal.classList.contains("hidden")) {
      modal.classList.add("hidden");
      stopSpeech();
    }
  }
  function showCharInfo(ch, py) {
    $("generalChar").textContent = ch;
    $("generalPinyin").textContent = py || "";
    var phrase = window.charWordPhrase ? window.charWordPhrase(ch)
      : (((window.WORD_GROUPS && window.WORD_GROUPS[ch]) || "这个" + ch) + "的" + ch);
    var box = $("generalWord");
    box.innerHTML = "";
    phrase.split("").forEach(function (c) {
      if (!c.trim()) return;
      var span = document.createElement("span");
      span.className = "mw-char";
      span.textContent = c;
      span.addEventListener("click", function () {
        $("generalChar").textContent = c;
        $("generalPinyin").textContent = charPinyin(c) || "";
        speakGeneralChar(c);
        if (window.Progress) window.Progress.recordClick(c);
      });
      box.appendChild(span);
    });
    $("generalCharModal").classList.remove("hidden");
    speakGeneralChar(ch);
    if (window.Progress) window.Progress.recordClick(ch);
  }

  // ---------- 列表界面 ----------
  function showListBase() {
    $("generalListScreen").classList.remove("hidden");
    $("generalQuizScreen").classList.add("hidden");
    $("generalRoundResult").classList.add("hidden");
  }
  function showQuizBase() {
    $("generalListScreen").classList.add("hidden");
    $("generalRoundResult").classList.add("hidden");
    $("generalQuizScreen").classList.remove("hidden");
  }
  function boxScrollTop(id) {
    var el = $(id);
    if (el) el.scrollTop = 0;
  }

  function renderTopics() {
    view = "topics";
    activeTopic = null;
    $("general-screen").classList.remove("tv-chapter-open");
    $("generalTopicsView").classList.remove("hidden");
    $("generalChapterView").classList.add("hidden");
    var done = 0, right = 0, wrong = 0;
    QUESTIONS.forEach(function (q) {
      if (answered[q.id] !== undefined) {
        done++;
        if (answered[q.id]) right++; else wrong++;
      }
    });
    $("generalProgress").textContent = "共 " + TOPICS.length + " 个章节 · " + QUESTIONS.length + " 道题 · 已做 " + done +
      " 题" + (done ? " · 答对 " + right + " 题" : "") + (wrong ? " · 错题 " + wrong + " 道" : "");
    var box = $("generalTopics");
    box.innerHTML = "";
    TOPICS.forEach(function (t) {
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
      card.className = "topic-card gen-topic-card";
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
    boxScrollTop("generalTopics");
  }

  function renderQuestionCards(qs) {
    var box = $("generalList");
    box.innerHTML = "";
    if (!qs.length) {
      box.innerHTML = '<p class="math-empty">🎉 这里暂时没有题目，去别的章节看看吧！</p>';
      return;
    }
    qs.forEach(function (q, idx) {
      var card = document.createElement("button");
      card.className = "math-card gen-question-card";
      var done = answered[q.id];
      var badge = done === undefined ? "☑️" : (done ? "✅" : "❌");
      card.innerHTML = '<span class="mc-num">' + (idx + 1) + '</span>' +
        '<span class="mc-text">' + escapeHtml(problemStemText(q)) + '</span>' +
        '<span class="mc-badge">' + badge + '</span>';
      card.addEventListener("click", function () { beginPlaylist(qs, idx, "chapter"); });
      box.appendChild(card);
    });
  }

  function openTopic(tid) {
    var t = topicMap[tid];
    if (!t) { renderTopics(); return; }
    clearAutoNext();
    stopSpeech();
    view = "chapter";
    activeTopic = tid;
    $("general-screen").classList.add("tv-chapter-open");
    $("generalTopicsView").classList.add("hidden");
    $("generalChapterView").classList.remove("hidden");
    $("generalListScreen").classList.remove("hidden");
    $("generalQuizScreen").classList.add("hidden");
    $("generalRoundResult").classList.add("hidden");
    var qs = questionsByTopic(tid);
    var done = 0, wrong = 0;
    qs.forEach(function (q) { if (answered[q.id] !== undefined) { done++; if (answered[q.id] === false) wrong++; } });
    $("generalChapterTitle").textContent = t.icon + " " + t.name;
    $("generalChapterDesc").textContent = t.desc + " · 共 " + qs.length + " 题 · 已做 " + done + " 题" +
      (wrong ? " · 错题 " + wrong + " 道" : "");
    var factsBox = $("generalFacts");
    factsBox.innerHTML = '<b class="gen-facts-title">🌟 先记一记（点句子可以听）</b>';
    (t.facts || []).forEach(function (fact) {
      var item = document.createElement("button");
      item.type = "button";
      item.className = "gen-fact";
      item.textContent = fact;
      item.addEventListener("click", function () { sayChinese(fact); });
      factsBox.appendChild(item);
    });
    var startBtn = $("generalChapterStart");
    startBtn.classList.remove("hidden");
    startBtn.textContent = done > 0 ? "▶ 继续练习本章" : "▶ 开始练习本章";
    renderQuestionCards(qs);
    boxScrollTop("generalList");
    boxScrollTop("generalFacts");
  }

  function backToTopics() {
    clearAutoNext();
    stopSpeech();
    $("generalCharModal").classList.add("hidden");
    roundInfo = null;
    showListBase();
    renderTopics();
  }

  // ---------- 练习会话 ----------
  function beginPlaylist(qs, startIdx, returnTo) {
    if (!qs || !qs.length) return;
    if (returnTo !== "round") roundInfo = null;
    playlist = qs.slice();
    for (var qi = 0; qi < playlist.length; qi++) { playlist[qi]._hadWrong = false; playlist[qi]._cardLost = false; }
    playlistIndex = Math.max(0, Math.min(startIdx || 0, playlist.length - 1));
    playlistReturn = returnTo;
    combo = 0;
    sessionCorrect = 0;
    showQuizBase();
    openQuestion(playlist[playlistIndex]);
  }

  function openQuestion(q) {
    clearAutoNext();
    stopSpeech();
    $("generalCharModal").classList.add("hidden");
    currentQ = q;
    q._quizSeenWrong = {};
    q._quizPrevOrder = null;
    settled = false;
    $("generalBackBtn").textContent = playlistReturn === "round" ? "‹ 退出闯关" : "‹ 返回本章";
    renderSegments($("generalStem"), q.stem, true);
    var t = topicMap[q.topic] || { name: "" };
    var kind = (q.options || []).length === 2 ? "判断题" : "选择题";
    $("generalTypeLabel").textContent = t.name + " · " + kind + " · " + (playlistIndex + 1) + "/" + playlist.length;
    renderGeneralOptions(q);
    $("generalFeedback").textContent = "";
    $("generalFeedback").className = "math-feedback";
    $("generalExplain").classList.add("hidden");
    $("generalExplainText").innerHTML = "";
    $("generalNextBtn").classList.add("hidden");
    boxScrollTop("app");
    if (window.scrollTo) window.scrollTo(0, 0);
  }

  function speakCurrentQuestion() {
    if (!currentQ) return;
    var txt = problemStemText(currentQ);
    if (!txt) return;
    if (window.stopEncouragementAudio) { try { window.stopEncouragementAudio(); } catch (e0) {} }
    sayChinese(txt);
  }

  // 详细引导式解析（讲方法，不直接给答案；逐字可点）
  function showGeneralExplain(q) {
    var box = $("generalExplain");
    box.classList.remove("hidden");
    var target = $("generalExplainText");
    target.innerHTML = "";
    var step1 = document.createElement("div");
    step1.className = "ex-step";
    var t1 = document.createElement("b"); t1.textContent = "① 先读题：";
    step1.appendChild(t1); renderSegments(step1, q.stem || [], true); target.appendChild(step1);
    var step2 = document.createElement("div");
    step2.className = "ex-step";
    var t2 = document.createElement("b"); t2.textContent = "② 想一想：";
    step2.appendChild(t2);
    var exp = (q.explain || []).slice();
    var text = exp.map(function (x) { return x[0]; }).join('');
    var ansNum = ((q.answer || '') + '').match(/\d+/);
    if (ansNum) {
      var idx = text.indexOf('等于' + ansNum[0]);
      if (idx < 0) idx = text.indexOf('是' + ansNum[0]);
      if (idx >= 0) {
        var tail = text.slice(idx).replace(new RegExp(ansNum[0], 'g'), '几');
        text = text.slice(0, idx) + tail;
      }
    }
    renderSegments(step2, textToSegs(text), true); target.appendChild(step2);
    var step3 = document.createElement("div");
    step3.className = "ex-step";
    var t3 = document.createElement("b"); t3.textContent = "③ 再试一次：";
    step3.appendChild(t3);
    var hint = document.createElement("span"); hint.textContent = "按上面的方法想一想，再选一个答案吧！";
    step3.appendChild(hint); target.appendChild(step3);
  }

  function textToSegs(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      out.push([ch, (window.WORD_PINYIN && window.WORD_PINYIN[ch]) || null]);
    }
    return out;
  }

  // 渲染选项（首次乱序；答错重做时换掉全部错误选项并重新乱序）
  function renderGeneralOptions(q, isRetry) {
    var ansBox = $("generalAnswerArea");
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
        var wrongCount = prevOrder.length - 1;
        var fresh = window.QuizOptions.freshGeneral(answerText, prevOrder, q._quizSeenWrong,
          q.topic, 0, wrongCount, problemStemText(q));
        texts = window.QuizOptions.build(answerText, fresh, prevOrder);
      }
    } else {
      texts = shuffle(prevText);
    }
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

  function checkAnswer(val) {
    if (!currentQ || settled) return;
    settled = true;
    var correct = (val === currentQ.answer);
    answered[currentQ.id] = correct;
    saveAnswered();
    if (roundInfo && correct) roundInfo.right++;
    var fb = $("generalFeedback");
    if (correct) {
      combo++;
      sessionCorrect++;
      var afterWrong = !!currentQ._hadWrong;
      fb.textContent = (afterWrong ? "✅ 这次答对啦，继续加油！" : "✅ 答对啦！" + (combo >= 2 ? " 连对 " + combo + " 题！" : ""));
      fb.className = "math-feedback good";
      if (window.playAnswerSound) window.playAnswerSound(true, combo, { voice: false, firstInSession: sessionCorrect === 1, afterWrong: afterWrong });
      if (window.ParentGate && window.ParentGate.onRight) window.ParentGate.onRight();
      var kidRewardShown = false;
      if (!afterWrong && window.maybeKidReward) {
        try { kidRewardShown = window.maybeKidReward(combo, { firstInSession: sessionCorrect === 1 }); } catch (e) {}
      }
      if (!kidRewardShown && window.playCorrectVoice) window.playCorrectVoice(combo, sessionCorrect === 1, null, { afterWrong: afterWrong });
    } else {
      combo = 0;
      var firstWrong = !currentQ._hadWrong;
      if (firstWrong) {
        currentQ._hadWrong = true;
        var lossRes = null;
        try { lossRes = window.notifyFirstWrong ? window.notifyFirstWrong() : null; } catch (eLoss) { lossRes = null; }
        currentQ._cardLost = !!(lossRes && lossRes.deducted);
      }
      fb.textContent = "再想想哦～";
      fb.className = "math-feedback bad";
      if (window.playAnswerSound) window.playAnswerSound(false, 0, firstWrong ? { firstWrong: true, cardLost: !!currentQ._cardLost } : undefined);
      settled = false; // 允许重选
      if (window.Progress && window.Progress.recordWrongQuestion) {
        window.Progress.recordWrongQuestion("general:" + currentQ.id, "常识", problemStemText(currentQ));
      }
      renderGeneralOptions(currentQ, true); // 换新干扰项并重新乱序重选
      showGeneralExplain(currentQ);   // 详细引导解析（不给答案）
      return;
    }
    showGeneralExplain(currentQ);
    var nextBtn = $("generalNextBtn");
    var remain = correct ? AUTO_NEXT_SEC.right : AUTO_NEXT_SEC.wrong;
    var isLast = playlistIndex >= playlist.length - 1;
    nextBtn.textContent = isLast ? (roundInfo ? "查看成绩 🏆" : "完成本章 ✓") : "下一题 ➡";
    nextBtn.classList.remove("hidden");
    clearAutoNext();
    autoTimer = setInterval(function () {
      var modal = $("generalCharModal");
      if (modal && !modal.classList.contains("hidden")) return; // 点字查看时暂停自动跳题
      if (window.KidReward && window.KidReward.isBusy && window.KidReward.isBusy()) return; // 小朋友奖励弹窗/语音期间暂停
      if (window.ParentGate && window.ParentGate.isBusy && window.ParentGate.isBusy()) return; // 奖励确认弹窗期间暂停
      if (!$("general-screen").classList.contains("active")) { clearAutoNext(); return; }
      remain--;
      if (remain <= 0) { clearAutoNext(); nextQuestion(); }
    }, 1000);
  }

  function prevQuestion() {
    clearAutoNext();
    if (playlistIndex > 0) { playlistIndex--; openQuestion(playlist[playlistIndex]); }
  }

  function nextQuestion() {
    clearAutoNext();
    if (playlistIndex + 1 < playlist.length) {
      playlistIndex++;
      openQuestion(playlist[playlistIndex]);
    } else {
      finishPlaylist();
    }
  }

  function finishPlaylist() {
    clearAutoNext();
    stopSpeech();
    if (roundInfo) { showRoundResult(); return; }
    showListBase();
    if (activeTopic) openTopic(activeTopic);
    else renderTopics();
  }

  function showRoundResult() {
    if (!roundInfo) { backToTopics(); return; }
    showListBase();
    $("generalTopicsView").classList.add("hidden");
    $("generalChapterView").classList.add("hidden");
    $("generalRoundResult").classList.remove("hidden");
    var info = roundInfo;
    var stars = info.right >= info.total ? "⭐⭐⭐" : (info.right >= ROUND_REWARD_RIGHT ? "⭐⭐" : (info.right >= 6 ? "⭐" : "🌱"));
    $("generalRoundTitle").textContent = info.right >= info.total ? "全对啦！常识小达人！" : "常识闯关完成！";
    $("generalRoundStars").textContent = stars;
    var unlocked = info.right >= ROUND_REWARD_RIGHT;
    $("generalRoundText").textContent = "一次答对 " + info.right + " / " + info.total + " 题。" +
      (unlocked ? "太棒了，解锁一份奖励！" : "多看看知识小卡片，下次一定能答得更棒！");
    $("generalRewardBtn").classList.toggle("hidden", !unlocked);
    if (!roundCelebrated) {
      roundCelebrated = true;
      if (window.playVictorySound) window.playVictorySound(info.right >= info.total);
    }
    if (window.scrollTo) window.scrollTo(0, 0);
  }

  function claimRoundReward() {
    if (!roundInfo || roundInfo.right < ROUND_REWARD_RIGHT) return;
    var reason = "常识闯关一次答对 " + roundInfo.right + "/" + roundInfo.total + " 题，太棒啦！";
    if (window.showRewardForMath) {
      window.showRewardForMath(reason, function () {
        if (window.showGeneralScreen) window.showGeneralScreen();
        if (roundInfo) showRoundResult();
        else backToTopics();
      });
    } else {
      alert(reason);
    }
  }

  function startRandomRound() {
    clearAutoNext();
    stopSpeech();
    var pool = QUESTIONS.slice();
    if (!pool.length) return;
    shuffle(pool);
    var qs = pool.slice(0, Math.min(ROUND_SIZE, pool.length));
    roundInfo = { right: 0, total: qs.length };
    roundCelebrated = false;
    beginPlaylist(qs, 0, "round");
  }

  function backFromQuiz() {
    clearAutoNext();
    stopSpeech();
    $("generalCharModal").classList.add("hidden");
    roundInfo = null;
    showListBase();
    if (playlistReturn === "chapter" && activeTopic) openTopic(activeTopic);
    else renderTopics();
  }

  function handleBack() {
    if ($("generalCharModal") && !$("generalCharModal").classList.contains("hidden")) { closeCharModal(); return true; }
    var scr = $("general-screen");
    if (!scr || !scr.classList.contains("active")) return false;
    if (!$("generalQuizScreen").classList.contains("hidden")) { backFromQuiz(); return true; }
    if (!$("generalRoundResult").classList.contains("hidden")) { backToTopics(); return true; }
    if (!$("generalChapterView").classList.contains("hidden")) { backToTopics(); return true; }
    return false;
  }

  function leave() {
    clearAutoNext();
    stopSpeech();
    var modal = $("generalCharModal");
    if (modal) modal.classList.add("hidden");
  }

  function reset() {
    answered = {};
    try { localStorage.removeItem(ANSWER_KEY); } catch (e) {}
    clearAutoNext();
    stopSpeech();
    roundInfo = null;
    combo = 0;
    sessionCorrect = 0;
    playlist = [];
    playlistIndex = 0;
    currentQ = null;
    var modal = $("generalCharModal");
    if (modal) modal.classList.add("hidden");
    if ($("general-screen") && $("general-screen").classList.contains("active")) {
      showListBase();
      backToTopics();
    }
  }

  function openModule() {
    if (window.stopSpeaking) window.stopSpeaking();
    if (window.showGeneralScreen) window.showGeneralScreen();
    roundInfo = null;
    showListBase();
    renderTopics();
  }

  function bind() {
    var nav = $("navGeneral");
    if (nav) nav.addEventListener("click", openModule);
    var homeBtn = $("homeGoGeneral");
    if (homeBtn) homeBtn.addEventListener("click", openModule);
    $("generalBackBtn").addEventListener("click", backFromQuiz);
    $("generalNextBtn").addEventListener("click", nextQuestion);
    $("generalSpeakBtn").addEventListener("click", speakCurrentQuestion);
    $("generalChapterBack").addEventListener("click", backToTopics);
    $("generalChapterStart").addEventListener("click", function () {
      if (view === "chapter" && activeTopic) {
        var qs = questionsByTopic(activeTopic);
        if (!qs.length) return;
        var start = 0;
        for (var i = 0; i < qs.length; i++) {
          if (answered[qs[i].id] === undefined) { start = i; break; }
        }
        beginPlaylist(qs, start, "chapter");
      }
    });
    $("generalRandomBtn").addEventListener("click", startRandomRound);
    $("generalRoundAgain").addEventListener("click", function () {
      roundInfo = null;
      startRandomRound();
    });
    $("generalRoundBack").addEventListener("click", backToTopics);
    $("generalRewardBtn").addEventListener("click", claimRoundReward);
    $("generalCloseModal").addEventListener("click", closeCharModal);
    $("generalCharModal").addEventListener("click", function (e) { if (e.target === this) closeCharModal(); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && $("generalCharModal") && !$("generalCharModal").classList.contains("hidden")) closeCharModal();
    });
    // 上下滑动切题（跟手 + 动画）
    var sw = $("general-screen");
    var sy = null, sx = null, gdy = 0, gdrag = false;
    var gSlide = $("generalSlideInner");
    sw.addEventListener("touchstart", function (e) {
      if (!$("general-screen").classList.contains("active")) return;
      if (!$("generalQuizScreen") || $("generalQuizScreen").classList.contains("hidden")) return;
      if (!$("generalCharModal").classList.contains("hidden")) return;
      if (e.touches.length !== 1) return;
      sy = e.touches[0].clientY; sx = e.touches[0].clientX; gdy = 0; gdrag = true;
      gSlide.classList.remove("snap-back", "slide-in-from-below", "slide-in-from-above");
      gSlide.classList.add("dragging");
    }, { passive: true });
    sw.addEventListener("touchmove", function (e) {
      if (!gdrag || sy === null) return;
      gdy = e.touches[0].clientY - sy;
      var dx = e.touches[0].clientX - sx;
      if (Math.abs(dx) > Math.abs(gdy)) return;
      gSlide.style.transform = "translateY(" + (gdy * 0.6) + "px)";
      gSlide.style.opacity = String(Math.max(0.4, 1 - Math.abs(gdy) / 500));
    }, { passive: true });
    sw.addEventListener("touchend", function (e) {
      if (!gdrag || sy === null) return;
      gdrag = false; gSlide.classList.remove("dragging"); sx = sy = null;
      var dir = gdy < -70 ? "up" : (gdy > 70 ? "down" : null);
      if (!dir) {
        gSlide.classList.add("snap-back");
        gSlide.style.transform = "translateY(0)"; gSlide.style.opacity = "1";
        return;
      }
      gSlide.classList.add(dir === "up" ? "slide-out-up" : "slide-out-down");
      gSlide.style.transform = ""; gSlide.style.opacity = "";
      setTimeout(function () {
        var el0 = $("generalSlideInner");
        if (dir === "up") nextQuestion(); else prevQuestion();
        var el = $("generalSlideInner");
        el.classList.remove("slide-out-up", "slide-out-down");
        el.style.transform = ""; el.style.opacity = "";
        el.classList.add(dir === "up" ? "slide-in-from-below" : "slide-in-from-above");
        setTimeout(function () { el.classList.remove("slide-in-from-below", "slide-in-from-above"); }, 300);
      }, 240);
    }, { passive: true });
  }

  function init() { bind(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.GeneralApp = {
    open: openModule,
    leave: leave,
    reset: reset,
    handleBack: handleBack,
    backToTopics: backToTopics,
    next: nextQuestion,
    prev: prevQuestion
  };
})();
