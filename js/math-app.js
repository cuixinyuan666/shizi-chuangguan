/* =========================================================
   数学应用题模块（一年级上下册）
   选择题 + 填空题（数字键盘）、点字发音+组词、对错反馈
   ========================================================= */
(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var term = "上";
  var currentQ = null;
  var answered = {};
  var rightCount = 0;

  // ---------- 渲染题干（逐字可点）----------
  function renderSegments(container, segments) {
    container.innerHTML = "";
    segments.forEach(function (item) {
      var ch = item[0], py = item[1];
      if (py) {
        var span = document.createElement("span");
        span.className = "m-hz";
        span.textContent = ch;
        span.setAttribute("data-ch", ch);
        span.setAttribute("data-py", py);
        span.addEventListener("click", function () { showCharInfo(ch, py); });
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
    var box = $("mathWord");
    box.innerHTML = "";
    (group + "的" + ch).split('').forEach(function (c) {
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
    // 主字发音
    speak(ch);
    // 点击的汉字加入复习池
    if (window.Progress) window.Progress.recordClick(ch);
  }

  // 查拼音：优先组词拼音库（覆盖全），其次题目/课文数据
  function charPinyin(ch) {
    if (window.WORD_PINYIN && window.WORD_PINYIN[ch]) return window.WORD_PINYIN[ch];
    var srcs = [window.MATH_QUESTIONS, window.LESSONS];
    for (var s = 0; s < srcs.length; s++) {
      var arr = srcs[s];
      if (!arr) continue;
      for (var i = 0; i < arr.length; i++) {
        var q = arr[i];
        var segs = q.stem || q.paras;
        if (!segs) continue;
        for (var j = 0; j < segs.length; j++) {
          var para = segs[j];
          if (!para || !para.length) continue;
          for (var k = 0; k < para.length; k++) {
            if (para[k][0] === ch && para[k][1]) return para[k][1];
          }
        }
      }
    }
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
      card.innerHTML = '<span class="mc-num">' + q.id.split('-')[1].replace('m','') + '</span>' +
        '<span class="mc-text">' + q.stem.map(function (x) { return x[0]; }).join('') + '</span>' +
        '<span class="mc-badge">' + (done ? (done ? '✅' : '❌') : (q.type === 'image' ? '🖼️' : '☑️')) + '</span>';
      card.addEventListener("click", function () { openQuestion(q); });
      box.appendChild(card);
    });
    $("termShangMath").classList.toggle("sel", term === "上");
    $("termXiaMath").classList.toggle("sel", term === "下");
    $("mathProgress").textContent = "已做 " + Object.keys(answered).filter(function(k){return k.indexOf('-'+term+'-m')>=0;}).length + " / " + qs.length + " 题";
  }

  // ---------- 打开题目 ----------
  function openQuestion(q) {
    currentQ = q;
    $("mathQuizScreen").classList.remove("hidden");
    $("mathListScreen").classList.add("hidden");
    renderSegments($("mathStem"), q.stem);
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

    // 所有题都是选择题（含图片题），不再有输入填空
    (q.options || []).forEach(function (opt) {
      var b = document.createElement("button");
      b.className = "math-opt";
      renderSegments(b, opt);
      b.addEventListener("click", function () { checkAnswer(opt.map(function (x) { return x[0]; }).join('')); });
      ansBox.appendChild(b);
    });
    $("mathFeedback").textContent = "";
    $("mathFeedback").className = "math-feedback";
    $("mathExplain").textContent = "";
    $("mathExplain").classList.add("hidden");
    $("mathBackBtn2").classList.add("hidden");
  }

  // ---------- 判断对错 ----------
  function checkAnswer(val) {
    if (!currentQ) return;
    var correct = (val === currentQ.answer);
    answered[currentQ.id] = correct;
    if (correct) {
      rightCount++;
      $("mathFeedback").textContent = "✅ 答对啦！" + currentQ.answer;
      $("mathFeedback").className = "math-feedback good";
    } else {
      $("mathFeedback").textContent = "❌ 答错了，正确答案是 " + currentQ.answer;
      $("mathFeedback").className = "math-feedback bad";
    }
    // 显示解析（逐字可点）+ 返回按钮（不自动跳下一题）
    $("mathExplain").classList.remove("hidden");
    renderSegments($("mathExplainText"), currentQ.explain);
    $("mathBackBtn2").classList.remove("hidden");
    // 选择题/图片题：高亮正确项
    if (currentQ.options) {
      var opts = $("mathAnswerArea").querySelectorAll(".math-opt");
      opts.forEach(function (b) {
        var t = b.textContent;
        if (t === currentQ.answer) b.classList.add("correct");
        else b.classList.add("disabled");
      });
    }
  }

  function backToList() {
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
