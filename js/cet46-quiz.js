/* =========================================================
   四六级专用：点词后约 60 秒单词小测
   - 仅在四六级独立模块内生效，儿童模块不加载、不弹题
   - 统计四六级文章中点击并触发发音的单词
   - 看英文选中文释义（四选一）；答错后换掉全部干扰项并重排顺序，可重选
   - 答对标绿，显示音标与中文释义，朗读“单词+中文释义”，点「继续学习」才关闭
   - 遮罩 / 返回键 / Esc 均不可关闭；必须答对
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var INTERVAL_MS = 60 * 1000;
  if (window.CET_QUIZ_INTERVAL_MS && Number(window.CET_QUIZ_INTERVAL_MS) > 0) {
    INTERVAL_MS = Number(window.CET_QUIZ_INTERVAL_MS);
  }

  var candidates = {};
  var isOpen = false;
  var active = null;
  var armed = false;
  var nextDueAt = 0;
  var pollTimer = null;
  var hiddenAt = 0;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function visible(el) {
    return !!(el && el.getClientRects && el.getClientRects().length > 0);
  }
  function inCetModule() {
    if (!document.body.classList.contains("cet46-mode")) return false;
    var s = $("cet46-screen");
    return !!(s && s.classList.contains("active"));
  }
  function anyOtherCetModalOpen() {
    var modals = document.querySelectorAll(".cet-modal");
    for (var i = 0; i < modals.length; i++) {
      var m = modals[i];
      if (m.id === "cetQuizModal") continue;
      if (!m.classList.contains("hidden") && visible(m)) return true;
    }
    return false;
  }
  function canShowNow() {
    if (document.hidden || document.visibilityState === "hidden") return false;
    if (isOpen) return false;
    if (anyOtherCetModalOpen()) return false;
    if (!window.Cet46App || !window.Cet46App.isQuizAllowed) return false;
    return window.Cet46App.isQuizAllowed();
  }

  function pickCandidate() {
    var list = [];
    Object.keys(candidates).forEach(function (k) {
      var c = candidates[k];
      if (c && c.key) list.push(c);
    });
    if (!list.length) return null;
    var fresh = list.filter(function (c) { return c.fresh; });
    if (fresh.length) {
      fresh.sort(function (a, b) {
        var an = a.testCount === 0 ? 0 : 1, bn = b.testCount === 0 ? 0 : 1;
        if (an !== bn) return an - bn;
        return b.lastClick - a.lastClick;
      });
      return fresh[0];
    }
    list.sort(function (a, b) {
      var at = a.testedAt || 0, bt = b.testedAt || 0;
      if (at !== bt) return at - bt;
      if (a.testCount !== b.testCount) return a.testCount - b.testCount;
      return b.lastClick - a.lastClick;
    });
    return list[0];
  }

  // 四六级点词后调用：记录候选并开始约 60 秒倒计时（只在四六级模块内接受）
  function track(word) {
    if (isOpen || !inCetModule()) return;
    var app = window.Cet46App;
    if (!app || !app.lookupWord) return;
    var info = app.lookupWord(word);
    if (!info || !info.zh || !info.zh.length) return;
    var key = info.key || String(word).toLowerCase();
    if (!key) return;
    var now = Date.now();
    var c = candidates[key];
    if (!c) {
      c = candidates[key] = {
        key: key, word: info.w, lastClick: now,
        testedAt: 0, testCount: 0, fresh: true
      };
    } else {
      c.word = info.w;
      c.lastClick = now;
      c.fresh = true;
    }
    if (!armed) {
      armed = true;
      nextDueAt = now + INTERVAL_MS;
    }
  }

  function renderOptions(options) {
    var box = $("cetQuizOptions");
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

  function showQuiz() {
    var cand = pickCandidate();
    if (!cand) { armed = false; return; }
    var app = window.Cet46App;
    var info = app.lookupWord(cand.key);
    var q = info ? app.getQuizOptions(cand.key) : null;
    if (!info || !q) { armed = false; return; }

    armed = false;
    nextDueAt = 0;
    Object.keys(candidates).forEach(function (k) { candidates[k].fresh = false; });
    var now = Date.now();
    cand.testedAt = now;
    cand.testCount++;

    active = {
      key: cand.key,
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

    // 弹窗期间暂停其他朗读 / 播报（含四六级文章整句朗读按钮状态复位）
    if (window.stopReadingIfAny) { try { window.stopReadingIfAny(); } catch (e) {} }
    if (window.Cet46App && window.Cet46App.resetSentenceSpeech) { try { window.Cet46App.resetSentenceSpeech(false); } catch (e) {} }
    if (window.stopSpeaking) { try { window.stopSpeaking(); } catch (e) {} }
    if (window.stopAnnouncer) { try { window.stopAnnouncer(); } catch (e) {} }

    $("cetQuizWord").textContent = info.w;
    $("cetQuizTip").textContent = "选一选正确的中文释义";
    var ans = $("cetQuizAnswer");
    ans.innerHTML = "";
    ans.classList.add("hidden");
    var cont = $("cetQuizContinueBtn");
    cont.classList.add("hidden");
    cont.disabled = true;
    renderOptions(q.options);
    $("cetQuizModal").classList.remove("hidden");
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
    $("cetQuizTip").textContent = "答错啦，换了一组新选项，再选一个试试";
  }

  function continueAfterQuiz() {
    if (!isOpen || !active || !active.answered) return;
    if (window.Cet46App && window.Cet46App.resetSentenceSpeech) { try { window.Cet46App.resetSentenceSpeech(false); } catch (e) {} }
    if (window.stopSpeaking) window.stopSpeaking();
    $("cetQuizModal").classList.add("hidden");
    document.body.classList.remove("cet-quiz-open");
    isOpen = false;
    active = null;
    armed = true;
    nextDueAt = Date.now() + INTERVAL_MS;
  }

  function tick() {
    if (isOpen || !armed) return;
    if (!inCetModule()) return;
    if (Date.now() < nextDueAt) return;
    if (!canShowNow()) return; // 有其他弹窗/切到后台：保持到期状态，条件满足立即补弹
    showQuiz();
  }

  function reset() {
    candidates = {};
    armed = false;
    nextDueAt = 0;
    if (isOpen) {
      var m = $("cetQuizModal");
      if (m) m.classList.add("hidden");
      isOpen = false;
      active = null;
      document.body.classList.remove("cet-quiz-open");
    }
  }

  function bind() {
    var cont = $("cetQuizContinueBtn");
    if (cont) cont.addEventListener("click", continueAfterQuiz);
    var modal = $("cetQuizModal");
    if (modal) {
      // 遮罩上的滚动/点击均不穿透；点击遮罩不关闭
      modal.addEventListener("touchmove", function (e) {
        if (e.target === modal) e.preventDefault();
      }, { passive: false });
      modal.addEventListener("click", function (e) {
        if (e.target === modal) {
          e.preventDefault();
          e.stopPropagation();
        }
      }, true);
    }
    // 弹窗打开期间，点击弹窗卡片外的任何地方都拦截，不能进行其他操作
    document.addEventListener("click", function (e) {
      if (!isOpen) return;
      var card = e.target && e.target.closest ? e.target.closest(".cet-quiz-card") : null;
      if (!card) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    }, true);

    // 安卓返回键强制拦截
    var origBack = window.__appBack;
    window.__appBack = function () {
      if (isOpen) return true;
      return origBack ? origBack.apply(this, arguments) : false;
    };

    // Esc 强制拦截；锁定页面滚动穿透
    document.addEventListener("keydown", function (e) {
      if (isOpen && e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
      }
    }, true);

    // 切到后台暂停计时，回前台补回暂停时长
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") {
        if (!isOpen) hiddenAt = Date.now();
      } else if (hiddenAt) {
        if (armed && !isOpen) nextDueAt += Date.now() - hiddenAt;
        hiddenAt = 0;
      }
    });

    if (!pollTimer) pollTimer = setInterval(tick, 250);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();

  window.Cet46Quiz = {
    track: track,
    isOpen: function () { return isOpen; },
    reset: reset
  };
})();