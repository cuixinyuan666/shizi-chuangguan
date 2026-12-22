/* =========================================================
   全局点字发音小测验
   学习界面点字发音后，约每 60 秒弹出一道“看字选拼音”题；
   必须答对才能关闭，答对后手动点“继续之前的答题”返回。
   ========================================================= */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var INTERVAL_MS = 60 * 1000;
  if (window.CHAR_QUIZ_INTERVAL_MS && Number(window.CHAR_QUIZ_INTERVAL_MS) > 0) {
    INTERVAL_MS = Number(window.CHAR_QUIZ_INTERVAL_MS);
  }

  var candidates = {}; // 字 -> {ch, py, lastClick, testedAt, testCount, fresh}
  var isOpen = false;
  var active = null;   // 当前题：{ch, py, answered, recordedWrong}
  var armed = false;   // 是否已启动下一次倒计时
  var nextDueAt = 0;
  var pollTimer = null;
  var hiddenAt = 0;
  var pyData = null;

  // 只在这些学习界面弹题；首页空闲、设置、奖励视频、小游戏、结算与结果页不打扰
  var ELIGIBLE = {
    "reader-screen": true,
    "quiz-screen": true,
    "review-screen": true,
    "math-screen": true,
    "general-screen": true,
    "mixed-screen": true
  };

  var STRIP_TONE = {
    "ā": "a", "á": "a", "ǎ": "a", "à": "a",
    "ē": "e", "é": "e", "ě": "e", "è": "e",
    "ī": "i", "í": "i", "ǐ": "i", "ì": "i",
    "ō": "o", "ó": "o", "ǒ": "o", "ò": "o",
    "ū": "u", "ú": "u", "ǔ": "u", "ù": "u",
    "ǖ": "ü", "ǘ": "ü", "ǚ": "ü", "ǜ": "ü",
    "ń": "n", "ň": "n", "ǹ": "n", "ḿ": "m"
  };
  var TONE_CHARS = {
    "a": ["ā", "á", "ǎ", "à"],
    "e": ["ē", "é", "ě", "è"],
    "i": ["ī", "í", "ǐ", "ì"],
    "o": ["ō", "ó", "ǒ", "ò"],
    "u": ["ū", "ú", "ǔ", "ù"],
    "ü": ["ǖ", "ǘ", "ǚ", "ǜ"]
  };
  var FALLBACK = [
    "bà", "mā", "yī", "èr", "sān", "wǔ", "liù", "qī", "bā", "jiǔ", "shí",
    "tiān", "shān", "shuǐ", "huǒ", "mù", "rén", "kǒu", "rì", "yuè", "xīng",
    "yún", "fēng", "yǔ", "niǎo", "yú", "chóng", "shū", "huā", "cǎo"
  ];

  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function stripTone(py) {
    var out = "";
    for (var i = 0; i < py.length; i++) out += (STRIP_TONE[py[i]] || py[i]);
    return out;
  }
  function validPy(py) {
    return !!(py && typeof py === "string" && py.trim());
  }
  function isHanzi(ch) {
    return typeof ch === "string" && /^[\u4e00-\u9fff]$/.test(ch);
  }
  function visibleEl(el) {
    return !!(el && el.getClientRects && el.getClientRects().length > 0);
  }

  // 汇总所有可用拼音与“字 -> 拼音”索引（课程 + 数学 + 常识 + 单词表）
  function ensurePyData() {
    if (pyData) return pyData;
    var poolMap = {};
    var charMap = {};
    function addSegs(segs) {
      if (!segs || !segs.length) return;
      for (var i = 0; i < segs.length; i++) {
        var it = segs[i];
        if (!it || typeof it === "string") continue;
        var ch = it[0], py = it[1];
        if (validPy(py)) {
          poolMap[py.trim()] = true;
          if (isHanzi(ch) && !charMap[ch]) charMap[ch] = py.trim();
        }
      }
    }
    if (window.WORD_PINYIN) {
      Object.keys(window.WORD_PINYIN).forEach(function (ch) {
        var py = window.WORD_PINYIN[ch];
        if (validPy(py)) {
          poolMap[py.trim()] = true;
          if (!charMap[ch]) charMap[ch] = py.trim();
        }
      });
    }
    if (window.LESSONS) {
      window.LESSONS.forEach(function (lesson) {
        (lesson.paras || []).forEach(function (para) { addSegs(para); });
      });
    }
    function addQuestions(qs) {
      (qs || []).forEach(function (q) {
        addSegs(q.stem);
        (q.options || []).forEach(function (opt) { addSegs(opt); });
        addSegs(q.explain);
      });
    }
    addQuestions(window.MATH_QUESTIONS);
    addQuestions(window.GENERAL_QUESTIONS);
    pyData = { pool: Object.keys(poolMap), charMap: charMap };
    return pyData;
  }

  function resolvePinyin(ch, py) {
    if (validPy(py)) return py.trim();
    var data = ensurePyData();
    if (data.charMap[ch]) return data.charMap[ch];
    if (window.WORD_PINYIN && validPy(window.WORD_PINYIN[ch])) return window.WORD_PINYIN[ch].trim();
    if (window.charPinyinAny) {
      var p = window.charPinyinAny(ch);
      if (validPy(p)) return p.trim();
    }
    return "";
  }

  // 用同音节、同声母/韵母、同长度常见拼音生成 3 个干扰项
  function buildOptions(correct) {
    correct = correct.trim();
    var data = ensurePyData();
    var all = data.pool;
    var base = stripTone(correct);
    var picks = [];
    function add(p) {
      if (validPy(p) && p !== correct && picks.indexOf(p) < 0) picks.push(p);
    }
    function sameBase(p) { return stripTone(p) === base && p !== correct; }
    function similarEnd(p) {
      var b = stripTone(p);
      return b !== base && b.slice(-2) === base.slice(-2);
    }

    shuffle(all.filter(sameBase)).forEach(function (p) { if (picks.length < 2) add(p); });

    // 同音节不同声调（即使词库没有该声调字，也生成标准声调变体）
    for (var t = 0; t < 4; t++) {
      var idx = -1;
      if (base.indexOf("a") >= 0) idx = base.indexOf("a");
      else if (base.indexOf("o") >= 0) idx = base.indexOf("o");
      else if (base.indexOf("e") >= 0) idx = base.indexOf("e");
      else {
        for (var i = base.length - 1; i >= 0; i--) {
          if ("iuü".indexOf(base[i]) >= 0) { idx = i; break; }
        }
      }
      if (idx >= 0 && TONE_CHARS[base[idx]]) {
        var v = base.slice(0, idx) + TONE_CHARS[base[idx]][t] + base.slice(idx + 1);
        if (picks.length < 2) add(v);
      }
    }

    shuffle(all.filter(similarEnd)).forEach(function (p) { if (picks.length < 3) add(p); });
    shuffle(all).forEach(function (p) { if (picks.length < 3) add(p); });
    for (var f = 0; f < FALLBACK.length && picks.length < 3; f++) add(FALLBACK[f]);
    return shuffle([correct].concat(picks.slice(0, 3)));
  }

  function activeScreenId() {
    var el = document.querySelector(".screen.active");
    return el ? el.id : "";
  }
  function anyModalOpen() {
    var modals = document.querySelectorAll(".modal");
    for (var i = 0; i < modals.length; i++) {
      if (visibleEl(modals[i])) return true;
    }
    return false;
  }
  function resultBusy() {
    return visibleEl($("mathRoundResult")) || visibleEl($("generalRoundResult"));
  }
  function goodFeedbackVisible() {
    var ids = ["quizFeedback", "mathFeedback", "generalFeedback", "mixedFeedback"];
    for (var i = 0; i < ids.length; i++) {
      var el = $(ids[i]);
      if (visibleEl(el) && /\bgood\b/.test(el.className) && (el.textContent || "").trim()) return true;
    }
    return false;
  }
  function canShowNow() {
    if (document.visibilityState === "hidden" || document.hidden) return false;
    if (isOpen || anyModalOpen() || resultBusy() || goodFeedbackVisible()) return false;
    return !!ELIGIBLE[activeScreenId()];
  }

  function pickCandidate() {
    var list = [];
    Object.keys(candidates).forEach(function (k) {
      var c = candidates[k];
      if (c && validPy(c.py)) list.push(c);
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

  // 记录点击并触发朗读的汉字（只有点到中文汉字才进入候选池）
  function track(ch, py) {
    if (!isHanzi(ch) || isOpen) return;
    var resolved = resolvePinyin(ch, py);
    if (!resolved) return;
    var now = Date.now();
    var c = candidates[ch];
    if (!c) {
      c = candidates[ch] = {
        ch: ch, py: resolved, lastClick: now,
        testedAt: 0, testCount: 0, fresh: true
      };
    } else {
      c.py = resolved;
      c.lastClick = now;
      c.fresh = true;
    }
    if (!armed) {
      armed = true;
      nextDueAt = now + INTERVAL_MS;
    }
  }

  function renderOptions(py) {
    var box = $("charQuizOptions");
    box.innerHTML = "";
    buildOptions(py).forEach(function (optPy) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "cq-opt";
      b.textContent = optPy;
      b.setAttribute("data-py", optPy);
      b.addEventListener("click", function () { chooseOption(optPy, b); });
      box.appendChild(b);
    });
  }

  function showQuiz() {
    var cand = pickCandidate();
    if (!cand) { armed = false; return; }
    var now = Date.now();
    var py = resolvePinyin(cand.ch, cand.py) || cand.py;
    if (!validPy(py)) { armed = false; return; }

    armed = false;
    nextDueAt = 0;
    Object.keys(candidates).forEach(function (k) { candidates[k].fresh = false; });
    cand.testedAt = now;
    cand.testCount++;

    active = { ch: cand.ch, py: py, answered: false, recordedWrong: false };
    isOpen = true;

    // 停止原有朗读，避免与测试题展示互相打断
    if (window.stopReadingIfAny) window.stopReadingIfAny();
    if (window.stopSpeaking) window.stopSpeaking();
    if (window.stopAnnouncer) window.stopAnnouncer();

    $("charQuizChar").textContent = cand.ch;
    $("charQuizTip").textContent = "选一选正确的拼音";
    var ans = $("charQuizAnswer");
    ans.textContent = "";
    ans.classList.add("hidden");
    var cont = $("charQuizContinueBtn");
    cont.classList.add("hidden");
    cont.disabled = true;
    renderOptions(py);
    $("charPopQuizModal").classList.remove("hidden");
  }

  function chooseOption(optPy, btn) {
    if (!isOpen || !active || active.answered) return;
    if (btn && btn.classList.contains("locked")) return;

    if (optPy === active.py) {
      active.answered = true;
      if (btn) btn.classList.add("correct");
      var all = $("charQuizOptions").querySelectorAll(".cq-opt");
      for (var i = 0; i < all.length; i++) {
        all[i].classList.add("locked");
        all[i].setAttribute("aria-disabled", "true");
      }
      $("charQuizTip").textContent = "答对啦！";
      if (window.playAnswerSound) window.playAnswerSound(true, 1, { voice: false, firstInSession: false });
      // 最终答对记 1 次正确，但不计入“累计答对 20 字”奖励计数
      if (window.Progress && window.Progress.recordRight) {
        window.Progress.recordRight(active.ch, { noReward: true });
      }
      var phrase = window.charWordPhrase ? window.charWordPhrase(active.ch) : active.ch;
      var ans = $("charQuizAnswer");
      ans.textContent = "✅ 读作 " + active.py + " · " + phrase;
      ans.classList.remove("hidden");
      var cont = $("charQuizContinueBtn");
      cont.classList.remove("hidden");
      cont.disabled = false;
      // 先读单字，再读“组词的X”
      if (window.speakCharWithGroup) window.speakCharWithGroup(active.ch);
      else if (window.speak) window.speak(active.ch);
      return;
    }

    // 答错：保留原题和未选项，不自动重置；直接再选即可
    if (btn) btn.classList.add("wrong", "locked");
    if (!active.recordedWrong) {
      active.recordedWrong = true;
      if (window.Progress) {
        if (window.Progress.recordWrong) window.Progress.recordWrong(active.ch);
        if (window.Progress.recordWrongQuestion) {
          window.Progress.recordWrongQuestion(
            "chinese:" + active.ch, "chinese", active.ch + "（" + active.py + "）"
          );
        }
      }
    }
    if (window.playAnswerSound) window.playAnswerSound(false, 0, { voice: false });
    $("charQuizTip").textContent = "答错啦，再选一个试试～";
  }

  function continueAfterQuiz() {
    if (!isOpen || !active || !active.answered) return;
    if (window.stopSpeaking) window.stopSpeaking();
    $("charPopQuizModal").classList.add("hidden");
    isOpen = false;
    active = null;
    armed = true;
    nextDueAt = Date.now() + INTERVAL_MS;
  }

  function tick() {
    if (isOpen || !armed) return;
    if (Date.now() < nextDueAt) return;
    if (!canShowNow()) return; // 过期但暂时不方便：保持到期状态，回到学习界面立刻补弹
    showQuiz();
  }

  function reset() {
    candidates = {};
    armed = false;
    nextDueAt = 0;
    if (isOpen) {
      $("charPopQuizModal").classList.add("hidden");
      isOpen = false;
      active = null;
    }
  }

  function bind() {
    var cont = $("charQuizContinueBtn");
    if (cont) cont.addEventListener("click", continueAfterQuiz);

    var modal = $("charPopQuizModal");
    if (modal) {
      modal.addEventListener("touchmove", function (e) {
        if (e.target === modal) e.preventDefault();
      }, { passive: false });
    }

    // 答对前拦截安卓返回键；弹窗打开期间任何返回都不关闭
    var origBack = window.__appBack;
    window.__appBack = function () {
      if (isOpen) return true;
      return origBack ? origBack.apply(this, arguments) : false;
    };

    // 阻止 Esc 等键盘事件绕过弹窗
    document.addEventListener("keydown", function (e) {
      if (isOpen && e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);

    // 切到后台时暂停计时，回前台后补回暂停时长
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

  window.CharPopQuiz = {
    track: track,
    isOpen: function () { return isOpen; },
    reset: reset
  };
})();