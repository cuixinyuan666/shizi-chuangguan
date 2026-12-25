/* =========================================================
   四六级专用：可选单词小测（不限时 / 不强制）
   - 仅在四六级独立模块内由词义弹窗「测一测」手动打开
   - 看英文选中文释义（四选一）；答错后换掉全部干扰项并重排顺序
   - 答对标绿，显示音标与中文释义并朗读“单词 + 中文释义”
   - 可点右上角 ✕、继续学习、返回键、Esc 关闭；成人学习无限制
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var isOpen = false;
  var active = null;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function stopOtherSpeech() {
    if (window.stopReadingIfAny) { try { window.stopReadingIfAny(); } catch (e) {} }
    if (window.Cet46App && window.Cet46App.resetSentenceSpeech) { try { window.Cet46App.resetSentenceSpeech(false); } catch (e) {} }
    if (window.stopSpeaking) { try { window.stopSpeaking(); } catch (e) {} }
    if (window.stopAnnouncer) { try { window.stopAnnouncer(); } catch (e) {} }
  }

  function renderOptions(options) {
    var box = $("cetQuizOptions");
    if (!box) return;
    box.innerHTML = "";
    var letters = ["A", "B", "C", "D", "E", "F"];
    options.forEach(function (opt, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "cet-qopt";
      b.setAttribute("data-zh", opt);
      b.innerHTML = '<span class="cet-qopt-letter">' + (letters[i] || i + 1) + '</span><span class="cet-qopt-text">' + esc(opt) + '</span>';
      b.addEventListener("click", function () { chooseOption(opt, b); });
      box.appendChild(b);
    });
  }

  // 手动打开某个单词的小测；不会自动弹出，也不限制打开时间
  function openWord(wordOrKey) {
    if (isOpen) return false;
    var app = window.Cet46App;
    if (!app || !app.lookupWord || !app.getQuizOptions) return false;
    var info = app.lookupWord(wordOrKey);
    if (!info || !info.zh || !info.zh.length) {
      if (app.showToast) app.showToast("暂未收录该词，无法测验");
      return false;
    }
    var key = info.key || String(wordOrKey).toLowerCase();
    var q = app.getQuizOptions(key);
    if (!q) return false;

    active = {
      key: key,
      word: info.w,
      entry: info,
      correct: q.correct,
      options: q.options.slice(),
      prevOrder: q.options.slice(),
      seenWrong: {},
      answered: false,
      recordedWrong: false
    };
    isOpen = true;
    document.body.classList.add("cet-quiz-open");
    stopOtherSpeech();

    $("cetQuizWord").textContent = info.w;
    $("cetQuizTip").textContent = "选一选正确的中文释义";
    var ans = $("cetQuizAnswer");
    if (ans) { ans.innerHTML = ""; ans.classList.add("hidden"); }
    var cont = $("cetQuizContinueBtn");
    if (cont) { cont.classList.add("hidden"); cont.disabled = true; }
    renderOptions(active.options);
    $("cetQuizModal").classList.remove("hidden");
    if (window.QuizOptions) window.QuizOptions.focusFirst($("cetQuizOptions"));
    return true;
  }

  function chooseOption(optZh, btn) {
    if (!isOpen || !active || active.answered) return;
    if (!btn || btn.classList.contains("locked")) return;

    if (optZh === active.correct) {
      active.answered = true;
      btn.classList.add("correct");
      var all = $("cetQuizOptions").querySelectorAll(".cet-qopt");
      for (var i = 0; i < all.length; i++) {
        all[i].classList.add("locked");
        all[i].setAttribute("aria-disabled", "true");
        all[i].disabled = true;
      }
      $("cetQuizTip").textContent = "答对啦！";
      if (window.playAnswerSound) {
        try { window.playAnswerSound(true, 1, { voice: false, firstInSession: false }); } catch (e) {}
      }
      if (window.Cet46App && window.Cet46App.recordQuizResult) {
        window.Cet46App.recordQuizResult(true, active.key);
      }
      var entry = active.entry || {};
      var phon = window.Cet46App && window.Cet46App.formatPhon ? window.Cet46App.formatPhon(entry) : "";
      var zhList = (entry.zh && entry.zh.length) ? entry.zh.join("；") : active.correct;
      var ans = $("cetQuizAnswer");
      ans.innerHTML = '<div class="cet-quiz-ans-word">' + esc(active.word) +
        (phon ? '<span>' + esc(phon) + '</span>' : '') + '</div>' +
        '<div class="cet-quiz-ans-zh">' + esc(zhList) + '</div>';
      ans.classList.remove("hidden");
      var cont = $("cetQuizContinueBtn");
      cont.classList.remove("hidden");
      cont.disabled = false;
      // 答对后朗读“单词 + 中文释义”
      var readZh = (entry.zh && entry.zh[0]) ? entry.zh[0] : active.correct;
      if (window.speakDual) window.speakDual(active.word, readZh);
      else if (window.speakEnglish) window.speakEnglish(active.word);
      return;
    }

    // 答错：不标红、不加删除线；换掉除正确答案外的全部干扰项并重新打乱顺序
    var prev = (active.prevOrder || active.options || []).slice();
    if (!active.seenWrong) active.seenWrong = {};
    for (var pi = 0; pi < prev.length; pi++) {
      if (prev[pi] !== active.correct) active.seenWrong[prev[pi]] = true;
    }
    var nextOpts = [];
    var app = window.Cet46App;
    var nextQ = app && app.getQuizOptions ? app.getQuizOptions(active.key, active.seenWrong) : null;
    if (window.QuizOptions) {
      var freshWrongs = [];
      if (nextQ && nextQ.options) {
        for (var ni = 0; ni < nextQ.options.length; ni++) {
          if (nextQ.options[ni] !== active.correct) freshWrongs.push(nextQ.options[ni]);
        }
      }
      if (!freshWrongs.length) {
        for (var ri = 0; ri < prev.length; ri++) {
          if (prev[ri] !== active.correct && freshWrongs.indexOf(prev[ri]) < 0) freshWrongs.push(prev[ri]);
        }
      }
      nextOpts = window.QuizOptions.build(active.correct, freshWrongs, prev);
    } else {
      nextOpts = nextQ && nextQ.options ? nextQ.options.slice() : prev.slice();
      if (nextOpts.length > 1) nextOpts.push(nextOpts.shift());
    }
    active.options = nextOpts;
    active.prevOrder = nextOpts.slice();
    renderOptions(nextOpts);
    if (window.QuizOptions) window.QuizOptions.focusFirst($("cetQuizOptions"));
    if (!active.recordedWrong) {
      active.recordedWrong = true;
      if (window.playAnswerSound) {
        try { window.playAnswerSound(false, 0, { voice: false }); } catch (e) {}
      }
      if (window.Cet46App && window.Cet46App.recordQuizResult) {
        window.Cet46App.recordQuizResult(false, active.key);
      }
    }
    $("cetQuizTip").textContent = "答错啦，换了一组新选项，再选一个试试（也可以直接关闭）";
  }

  function closeQuiz() {
    if (!isOpen && !active) {
      var m0 = $("cetQuizModal");
      if (m0) m0.classList.add("hidden");
      document.body.classList.remove("cet-quiz-open");
      return;
    }
    isOpen = false;
    active = null;
    if (window.Cet46App && window.Cet46App.resetSentenceSpeech) { try { window.Cet46App.resetSentenceSpeech(false); } catch (e) {} }
    if (window.stopSpeaking) { try { window.stopSpeaking(); } catch (e) {} }
    var m = $("cetQuizModal");
    if (m) m.classList.add("hidden");
    document.body.classList.remove("cet-quiz-open");
  }

  function continueAfterQuiz() {
    closeQuiz();
  }

  function reset() {
    closeQuiz();
  }

  function bind() {
    var cont = $("cetQuizContinueBtn");
    if (cont) cont.addEventListener("click", continueAfterQuiz);
    var closeBtn = $("cetQuizClose");
    if (closeBtn) closeBtn.addEventListener("click", closeQuiz);
    var modal = $("cetQuizModal");
    if (modal) {
      modal.addEventListener("click", function (e) {
        if (e.target === modal) closeQuiz();
      });
    }
    // 安卓返回键：小测打开时关闭小测并保留当前学习页面
    var origBack = window.__appBack;
    window.__appBack = function () {
      if (isOpen) { closeQuiz(); return true; }
      return origBack ? origBack.apply(this, arguments) : false;
    };
    // Esc 关闭可选小测
    document.addEventListener("keydown", function (e) {
      if (isOpen && e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeQuiz();
      }
    }, true);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();

  window.Cet46Quiz = {
    openWord: openWord,
    close: closeQuiz,
    isOpen: function () { return isOpen; },
    reset: reset
  };
})();
