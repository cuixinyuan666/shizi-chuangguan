/* =========================================================
   错题本 + 四科综合测验
   主攻错题本错题与常点字，混合语文/数学/英语/常识
   ========================================================= */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var pool = [];      // 综合测验题目
  var idx = 0;
  var settled = false;
  var answered = {};

  function segText(segs) { return (segs || []).map(function (x) { return x[0]; }).join(''); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // 把纯文字转成逐字 [字,拼音]（拼音查 WORD_PINYIN）
  function textToSegs(text) {
    var out = [];
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      out.push([ch, (window.WORD_PINYIN && window.WORD_PINYIN[ch]) || null]);
    }
    return out;
  }

  // ---------- 错题本列表 ----------
  function renderWrongBook() {
    var list = window.Progress.getWrongBook();
    var box = $("wrongBookList");
    var sum = $("wrongBookSummary");
    if (!list.length) {
      sum.textContent = "太棒了，现在没有错题！";
      box.innerHTML = '<p class="empty-tip">做错的题会自动收进这里，并记录错了几次。</p>';
      return;
    }
    sum.textContent = "共 " + list.length + " 道错题，按错误次数排序（错得越多越靠前）";
    box.innerHTML = "";
    list.forEach(function (it) {
      var row = document.createElement("div");
      row.className = "wrong-row";
      var subjName = { chinese: "语文", math: "数学", english: "英语", general: "常识" }[it.subject] || it.subject;
      row.innerHTML = '<span class="wr-subj">' + subjName + '</span>' +
        '<span class="wr-stem">' + it.stem + '</span>' +
        '<span class="wr-times">错 <b>' + it.wrongTimes + '</b> 次</span>' +
        '<button class="wr-del" title="移除">✕</button>';
      row.querySelector(".wr-del").addEventListener("click", function () {
        window.Progress.clearWrongQuestion(it.key);
        renderWrongBook();
      });
      box.appendChild(row);
    });
  }

  // ---------- 组装综合测验题 ----------
  function buildPool() {
    var out = [];
    var wrong = window.Progress.getWrongBook();
    var wrongKeys = {};
    wrong.forEach(function (w) { wrongKeys[w.key] = true; });

    // 1) 错题优先：尽量还原成选择题
    wrong.forEach(function (w) {
      var q = reconstructQuestion(w);
      if (q) out.push(q);
    });

    // 2) 常点字 / 复习池里的字 → 语文选拼音
    var rp = window.Progress.reviewPool(30);
    rp.forEach(function (it) {
      var py = charPinyinAny(it.ch);
      if (!py) return;
      var opts = buildPinyinOptions(py);
      out.push({
        subject: "语文",
        stem: textToSegs('“' + it.ch + '”的正确读音是？'),
        options: opts.map(function (o) { return textToSegs(o); }),
        answer: py,
        key: "chinese:" + it.ch,
        retryKind: "pinyin",
        explain: textToSegs('“' + it.ch + '”读作 ' + py + '。')
      });
    });

    // 3) 数学题随机抽 6 道
    if (window.MATH_QUESTIONS) {
      shuffle(window.MATH_QUESTIONS).slice(0, 6).forEach(function (q) {
        out.push({ subject: "数学", stem: q.stem, options: q.options, answer: q.answer,
                   key: "math:" + q.id, topic: q.topic, grade: q.grade, retryKind: "math", explain: q.explain });
      });
    }
    // 4) 常识题随机抽 4 道
    if (window.GENERAL_QUESTIONS) {
      shuffle(window.GENERAL_QUESTIONS).slice(0, 4).forEach(function (q) {
        out.push({ subject: "常识", stem: q.stem, options: q.options, answer: q.answer,
                   key: "general:" + q.id, topic: q.topic, grade: 0, retryKind: "general", explain: q.explain });
      });
    }
    // 5) 英语单词 → 选中文
    if (window.ENGLISH_ALPHABET) {
      var words = [];
      window.ENGLISH_ALPHABET.forEach(function (a) {
        (a.words || []).forEach(function (w) { words.push(w); });
      });
      shuffle(words).slice(0, 4).forEach(function (w) {
        var others = shuffle(words.filter(function (x) { return x.zh !== w.zh; })).slice(0, 3);
        var opts = shuffle([w.zh].concat(others.map(function (x) { return x.zh; })));
        if (window.QuizOptions) {
          opts = window.QuizOptions.build(w.zh, window.QuizOptions.freshEnglish(w.zh, "zh", {}, 3), null);
        }
        out.push({
          subject: "英语",
          stem: textToSegs('单词 "' + w.w + '" 是什么意思？'),
          options: opts.map(function (o) { return textToSegs(o); }),
          answer: w.zh,
          key: "english:" + w.w,
          retryKind: "english",
          explain: textToSegs(w.w + ' 的意思是' + w.zh + '。')
        });
      });
    }
    return shuffle(out).slice(0, 10); // 综合测验取10题
  }

  // 从错题记录还原题目（能还原就还原，不能就用文字题）
  function reconstructQuestion(w) {
    var py = charPinyinAny(w.stem.replace(/[^\u4e00-\u9fff]/g, '').slice(0, 1));
    if (w.subject === "chinese" && py) {
      var ch = w.stem.replace(/[^\u4e00-\u9fff]/g, '').slice(0, 1);
      var opts = buildPinyinOptions(py);
      return { subject: "语文", stem: textToSegs('“' + ch + '”的正确读音是？'),
               options: opts.map(function (o) { return textToSegs(o); }), answer: py, key: w.key,
               retryKind: "pinyin", explain: textToSegs('“' + ch + '”读作 ' + py + '。') };
    }
    // 数学/常识：从题库按id找
    var src = null;
    if (w.subject === "math" && window.MATH_QUESTIONS) src = window.MATH_QUESTIONS;
    if (w.subject === "general" && window.GENERAL_QUESTIONS) src = window.GENERAL_QUESTIONS;
    if (src) {
      var id = w.key.split(':')[1];
      var q = src.find(function (x) { return x.id === id; });
      if (q) return { subject: w.subject === "math" ? "数学" : "常识", stem: q.stem,
                      options: q.options, answer: q.answer, key: w.key,
                      topic: q.topic, grade: q.grade || 0, retryKind: w.subject === "math" ? "math" : "general", explain: q.explain };
    }
    return null;
  }

  function charPinyinAny(ch) {
    if (window.WORD_PINYIN && window.WORD_PINYIN[ch]) return window.WORD_PINYIN[ch];
    if (window.MATH_QUESTIONS) {
      for (var i = 0; i < window.MATH_QUESTIONS.length; i++) {
        var segs = window.MATH_QUESTIONS[i].stem || [];
        for (var j = 0; j < segs.length; j++) if (segs[j][0] === ch && segs[j][1]) return segs[j][1];
      }
    }
    return "";
  }

  function buildPinyinOptions(correct, exclude, prevOrder) {
    if (window.QuizOptions) {
      var fresh = window.QuizOptions.freshPinyin(correct, exclude || {}, 3);
      return window.QuizOptions.build(correct, fresh, prevOrder || null);
    }
    var base = correct.replace(/[āáǎà]/g,'a').replace(/[ēéěè]/g,'e').replace(/[īíǐì]/g,'i')
                      .replace(/[ōóǒò]/g,'o').replace(/[ūúǔù]/g,'u').replace(/[ǖǘǚǜ]/g,'ü');
    var others = [];
    var tones = ['','ā','á','ǎ','à'];
    for (var t = 0; t < tones.length; t++) {
      var cand = base.replace(/a/g, tones[t] || 'a');
      if (cand !== correct && others.indexOf(cand) < 0 && base.indexOf('a') >= 0) others.push(cand);
    }
    var fallbacks = ['bà','mā','yī','èr','sān','wǔ','liù','qī','bā','jiǔ','shí'];
    for (var i = 0; i < fallbacks.length && others.length < 3; i++) {
      if (fallbacks[i] !== correct && others.indexOf(fallbacks[i]) < 0) others.push(fallbacks[i]);
    }
    return shuffle([correct].concat(others.slice(0, 3)));
  }

  // ---------- 渲染题目 ----------
  function renderSegments(container, segs, interactive) {
    container.innerHTML = "";
    (segs || []).forEach(function (it) {
      var ch = it[0], py = it[1];
      if (py && interactive) {
        var span = document.createElement("span");
        span.className = "m-hz"; span.textContent = ch;
        span.addEventListener("click", function () {
          if (window.speak) window.speak(ch);
        });
        container.appendChild(span);
      } else container.appendChild(document.createTextNode(ch));
    });
  }

  function renderMixedOptions(q, isRetry) {
    var box = $("mixedOptions");
    box.innerHTML = "";
    var prevOrder = q._quizPrevOrder || (q.options || []).map(segText);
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
        var wrongs = [];
        if (q.retryKind === "pinyin") {
          wrongs = window.QuizOptions.freshPinyin(answerText, q._quizSeenWrong, wrongCount);
        } else if (q.retryKind === "math") {
          wrongs = window.QuizOptions.freshMath(answerText, prevOrder, q._quizSeenWrong,
            q.topic, q.grade, wrongCount, segText(q.stem));
        } else if (q.retryKind === "general") {
          wrongs = window.QuizOptions.freshGeneral(answerText, prevOrder, q._quizSeenWrong,
            q.topic, 0, wrongCount, segText(q.stem));
        } else if (q.retryKind === "english") {
          wrongs = window.QuizOptions.freshEnglish(answerText, "zh", q._quizSeenWrong, wrongCount);
        }
        if (!wrongs.length) {
          wrongs = shuffle(prevOrder.filter(function (x) { return x !== answerText; }));
        }
        texts = window.QuizOptions.build(answerText, wrongs, prevOrder);
      }
    } else {
      var baseMixed = prevOrder.slice();
      if (q.retryKind === "math" && window.QuizOptions && window.QuizOptions.enrichMath) {
        baseMixed = window.QuizOptions.enrichMath(answerText, baseMixed, segText(q.stem), q.topic, q.grade, 5);
      }
      texts = shuffle(baseMixed);
    }
    q.options = texts.map(textToSegs);
    q._quizPrevOrder = texts.slice();
    texts.forEach(function (text, i) {
      var opt = q.options[i];
      var b = document.createElement("button");
      b.className = "math-opt";
      renderSegments(b, opt, false);
      b.addEventListener("click", function () { answer(q, b, segText(opt)); });
      box.appendChild(b);
    });
    if (isRetry && window.QuizOptions) window.QuizOptions.focusFirst(box);
  }

  function renderQuestion() {
    var q = pool[idx];
    settled = false;
    q._quizSeenWrong = {};
    q._quizPrevOrder = null;
    $("mixedProgress").textContent = "第 " + (idx + 1) + " / " + pool.length + " 题";
    $("mixedFill").style.width = (idx / pool.length * 100) + "%";
    $("mixedSubject").textContent = q.subject;
    renderSegments($("mixedStem"), q.stem, true);
    renderMixedOptions(q, false);
    $("mixedFeedback").textContent = "";
    $("mixedFeedback").className = "math-feedback";
    $("mixedExplain").classList.add("hidden");
    $("mixedNextBtn").classList.add("hidden");
  }

  function answer(q, btn, val) {
    if (settled) return;
    settled = true;
    var correct = (val === q.answer);
    answered[q.key] = correct;
    if (correct) {
      btn.classList.add("correct");
      var afterWrong = !!q._hadWrong;
      $("mixedFeedback").textContent = afterWrong ? "✅ 这次答对啦，继续加油！" : "✅ 答对啦！";
      $("mixedFeedback").className = "math-feedback good";
      if (window.Progress.clearWrongQuestion) window.Progress.clearWrongQuestion(q.key);
      $("mixedExplain").classList.remove("hidden");
      renderSegments($("mixedExplainText"), q.explain, true);
      $("mixedNextBtn").classList.remove("hidden");
      if (window.playAnswerSound) window.playAnswerSound(true, 1, { voice: false, afterWrong: afterWrong });
      if (window.ParentGate && window.ParentGate.onRight) window.ParentGate.onRight();
      var kidRewardShown = false;
      if (!afterWrong && window.maybeKidReward) {
        try { kidRewardShown = window.maybeKidReward(1, { afterWrong: afterWrong }); } catch (e) {}
      }
      if (!kidRewardShown && window.playCorrectVoice) window.playCorrectVoice(1, false, null, { afterWrong: afterWrong });
    } else {
      // 答错：不给提示、乱序重选、记错题本
      settled = false;
      var firstWrong = !q._hadWrong;
      if (firstWrong) {
        q._hadWrong = true;
        var lossRes = null;
        try { lossRes = window.notifyFirstWrong ? window.notifyFirstWrong() : null; } catch (eLoss) { lossRes = null; }
        q._cardLost = !!(lossRes && lossRes.deducted);
      }
      if (window.Progress.recordWrongQuestion) window.Progress.recordWrongQuestion(q.key, subjectCode(q.subject), segText(q.stem));
      $("mixedFeedback").textContent = "再想想哦～";
      $("mixedFeedback").className = "math-feedback bad";
      if (window.playAnswerSound) window.playAnswerSound(false, 0, firstWrong ? { firstWrong: true, cardLost: !!q._cardLost } : undefined);
      renderMixedOptions(q, true);
    }
  }

  function subjectCode(name) { return { "语文":"chinese", "数学":"math", "英语":"english", "常识":"general" }[name] || "general"; }

  function next() {
    if (idx + 1 < pool.length) { idx++; renderQuestion(); }
    else finish();
  }
  function prev() {
    if (idx > 0) { idx--; renderQuestion(); }
  }
  function finish() {
    var right = 0;
    Object.keys(answered).forEach(function (k) { if (answered[k]) right++; });
    $("mixedResultText").textContent = "综合测验完成！答对 " + right + " / " + pool.length + " 题";
    if (window.showScreen) window.showScreen("mixed-result");
  }

  function startMixed() {
    pool = buildPool();
    if (!pool.length) { alert("还没有足够的题目，先去学习吧！"); return; }
    idx = 0; answered = {};
    if (window.showScreen) window.showScreen("mixed");
    renderQuestion();
  }

  // ---------- 事件 ----------
  function bind() {
    $("homeWrongBookBtn").addEventListener("click", function () {
      renderWrongBook();
      if (window.showScreen) window.showScreen("wrongBook");
    });
    $("homeMixedBtn").addEventListener("click", function () { startMixed(); });
    $("wrongBookBack").addEventListener("click", function () {
      if (window.showScreen) window.showScreen("home");
    });
    $("mixedBack").addEventListener("click", function () {
      if (window.showScreen) window.showScreen("home");
    });
    $("mixedNextBtn").addEventListener("click", next);
    $("mixedResultBack").addEventListener("click", function () {
      if (window.showScreen) window.showScreen("home");
    });
  }

  function init() { bind(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.MixedApp = { startMixed: startMixed, renderWrongBook: renderWrongBook, next: next, prev: prev };
})();
