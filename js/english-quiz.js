/* 英语测试：看单词选中文 / 看中文选英文，10题选择题 */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var words = [], pool = [], idx = 0, settled = false;

  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  function collectWords() {
    var out = [];
    (window.ENGLISH_ALPHABET || []).forEach(function (a) {
      (a.words || []).forEach(function (w) { if (w.w && w.zh) out.push(w); });
    });
    return out;
  }

  function start() {
    words = collectWords();
    if (words.length < 4) { alert("词库不足，无法测试"); return; }
    // 生成10题：奇偶交替两种题型
    pool = [];
    for (var i = 0; i < 10; i++) {
      var w = words[Math.floor(Math.random() * words.length)];
      var enToZh = (i % 2 === 0);
      var enMode = enToZh ? "zh" : "en";
      var correct = enToZh ? w.zh : w.w;
      var others = shuffle(words.filter(function (x) { return x.zh !== w.zh && x.w !== w.w; })).slice(0, 3);
      var opts = enToZh
        ? shuffle([w.zh].concat(others.map(function (x) { return x.zh; })))
        : shuffle([w.w].concat(others.map(function (x) { return x.w; })));
      if (window.QuizOptions) {
        var freshInit = window.QuizOptions.freshEnglish(correct, enMode, {}, 3);
        opts = window.QuizOptions.build(correct, freshInit, null);
      }
      pool.push({
        q: enToZh ? ('单词 “' + w.w + '” 是什么意思？') : ('“' + w.zh + '” 对应的英文单词是？'),
        options: opts,
        answer: correct,
        enMode: enMode,
        speak: enToZh ? w.w : null,
        explain: w.w + ' = ' + w.zh
      });
    }
    idx = 0;
    $("enQuizArea").classList.remove("hidden");
    $("enQuizStartBtn").classList.add("hidden");
    render();
  }

  function renderEnglishOptions(q, isRetry) {
    var box = $("enQuizOptions");
    box.innerHTML = "";
    var prev = q._quizPrevOrder || (q.options || []).slice();
    var answerText = String(q.answer);
    var opts;
    if (isRetry && window.QuizOptions) {
      if (!q._quizSeenWrong) q._quizSeenWrong = {};
      for (var i = 0; i < prev.length; i++) {
        if (prev[i] !== answerText) q._quizSeenWrong[prev[i]] = true;
      }
      if (prev.length <= 2) {
        opts = window.QuizOptions.shuffleOrder(prev, prev);
      } else {
        var fresh = window.QuizOptions.freshEnglish(answerText, q.enMode || "zh", q._quizSeenWrong, prev.length - 1);
        opts = window.QuizOptions.build(answerText, fresh, prev);
      }
    } else {
      opts = shuffle(prev);
    }
    q.options = opts;
    q._quizPrevOrder = opts.slice();
    opts.forEach(function (o) {
      var b = document.createElement("button");
      b.className = "math-opt"; b.textContent = o;
      b.addEventListener("click", function () { answer(q, b, o); });
      box.appendChild(b);
    });
    if (isRetry && window.QuizOptions) window.QuizOptions.focusFirst(box);
  }

  function render() {
    var q = pool[idx];
    settled = false;
    q._quizSeenWrong = {};
    q._quizPrevOrder = null;
    // 进入新题自动读英文前：先停掉上一题的鼓励播报/小朋友表扬/延迟激励语音，避免叠音
    if (window.stopEncouragementAudio) { try { window.stopEncouragementAudio(); } catch (e0) {} }
    if (window.stopSpeaking) { try { window.stopSpeaking(); } catch (e1) {} }
    $("enQuizProgress").textContent = "第 " + (idx + 1) + " / " + pool.length + " 题";
    $("enQuizFill").style.width = (idx / pool.length * 100) + "%";
    $("enQuizStem").textContent = q.q;
    $("enQuizFeedback").textContent = "";
    $("enQuizFeedback").className = "math-feedback";
    $("enQuizNextBtn").classList.add("hidden");
    renderEnglishOptions(q, false);
    // 自动朗读英文单词
    if (q.speak && window.speakEnglish) window.speakEnglish(q.speak);
  }

  function answer(q, btn, val) {
    if (settled) return;
    settled = true;
    var correct = (val === q.answer);
    if (correct) {
      btn.classList.add("correct");
      var afterWrong = !!q._hadWrong;
      $("enQuizFeedback").textContent = afterWrong ? ("✅ 这次答对啦，继续加油！" + q.explain) : ("✅ 答对啦！" + q.explain);
      $("enQuizFeedback").className = "math-feedback good";
      if (window.Progress && window.Progress.recordRightQuestion) window.Progress.recordRightQuestion("english:" + q.answer, "英语");
      $("enQuizNextBtn").classList.remove("hidden");
      if (window.playAnswerSound) window.playAnswerSound(true, 1, { voice: false, afterWrong: afterWrong });
      if (window.ParentGate && window.ParentGate.onRight) window.ParentGate.onRight();
      var kidRewardShown = false;
      if (!afterWrong && window.maybeKidReward) {
        try { kidRewardShown = window.maybeKidReward(1, { afterWrong: afterWrong }); } catch (e) {}
      }
      if (!kidRewardShown && window.playCorrectVoice) window.playCorrectVoice(1, false, null, { afterWrong: afterWrong });
    } else {
      settled = false;
      var firstWrong = !q._hadWrong;
      if (firstWrong) {
        q._hadWrong = true;
        var lossRes = null;
        try { lossRes = window.notifyFirstWrong ? window.notifyFirstWrong() : null; } catch (eLoss) { lossRes = null; }
        q._cardLost = !!(lossRes && lossRes.deducted);
      }
      $("enQuizFeedback").textContent = "再想想哦～";
      $("enQuizFeedback").className = "math-feedback bad";
      if (window.Progress && window.Progress.recordWrongQuestion) window.Progress.recordWrongQuestion("english:" + q.answer, "英语", q.q);
      if (window.playAnswerSound) window.playAnswerSound(false, 0, firstWrong ? { firstWrong: true, cardLost: !!q._cardLost } : undefined);
      // 换掉全部错误选项并重新乱序重选
      renderEnglishOptions(q, true);
    }
  }

  function next() {
    if (idx + 1 < pool.length) { idx++; render(); }
    else {
      $("enQuizArea").classList.add("hidden");
      $("enQuizStartBtn").classList.remove("hidden");
      alert("英语测试完成！");
    }
  }
  function prev() {
    if (idx > 0) { idx--; render(); }
  }

  function bind() {
    $("enQuizStartBtn").addEventListener("click", start);
    $("enQuizNextBtn").addEventListener("click", next);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
  // 暴露给 TV 遥控器边界切题
  window.EnglishQuiz = { next: next, prev: prev };
})();
