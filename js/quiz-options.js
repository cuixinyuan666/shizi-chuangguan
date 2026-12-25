/* =========================================================
   答题选项强化工具（v2.43.0）
   目标：任一测试题答错后，重做时除正确答案外全部换新干扰项并重新打乱顺序，
        同时对“最接近/最大/最小/双数/范围/得数最大”等题型做约束校验，
        避免换出来的干扰项意外变成第二个正确答案。
   兼容 ES5 / Android 6 WebView。
   ========================================================= */
(function () {
  "use strict";

  var QO = {};
  var mathPoolCache = { src: null, list: [] };
  var generalPoolCache = { src: null, list: [] };
  var pinyinCache = { src: null, list: [] };

  function shuffle(arr) {
    var a = (arr || []).slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function textOf(x) {
    if (x == null) return "";
    if (typeof x === "string") return x;
    if (Array.isArray(x)) {
      var out = [];
      for (var i = 0; i < x.length; i++) {
        var seg = x[i];
        if (Array.isArray(seg)) out.push(seg[0] == null ? "" : String(seg[0]));
        else if (seg != null) out.push(String(seg));
      }
      return out.join("");
    }
    return String(x);
  }

  function trim(x) { return textOf(x).replace(/^\s+|\s+$/g, ""); }

  function seenMap(seen) {
    var map = {};
    if (!seen) return map;
    if (Array.isArray(seen)) {
      for (var i = 0; i < seen.length; i++) map[trim(seen[i])] = 1;
    } else if (typeof seen === "object") {
      Object.keys(seen).forEach(function (k) { if (seen[k]) map[trim(k)] = 1; });
    }
    return map;
  }

  function addSeen(map, list) {
    (list || []).forEach(function (x) { var t = trim(x); if (t) map[t] = 1; });
  }

  function addCandidate(out, seenSet, x) {
    var t = trim(x);
    if (!t || seenSet[t]) return;
    seenSet[t] = 1;
    out.push(t);
  }

  function sameOrder(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }

  // 打乱并保证与上一轮顺序不同
  function shuffleOrder(list, prevOrder) {
    var a = shuffle(list);
    if (a.length > 1 && prevOrder && sameOrder(a, prevOrder)) {
      var first = a.shift();
      a.push(first);
    }
    return a;
  }

  // 组一轮新选项：正确答案 + 全新错误选项，顺序打乱且尽量不让正确项停在原位
  function build(correct, wrongs, prevOrder) {
    var c = trim(correct);
    var clean = [], used = {};
    used[c] = 1;
    (wrongs || []).forEach(function (w) {
      var t = trim(w);
      if (!t || used[t]) return;
      used[t] = 1; clean.push(t);
    });
    var a = shuffle([c].concat(clean));
    if (a.length > 1 && prevOrder && prevOrder.length === a.length) {
      if (sameOrder(a, prevOrder)) {
        var first = a.shift(); a.push(first);
      }
      var oldIdx = prevOrder.indexOf(c);
      if (oldIdx >= 0 && a.indexOf(c) === oldIdx) {
        var j = oldIdx;
        for (var k = 0; k < a.length; k++) {
          var cand = (oldIdx + 1 + k) % a.length;
          if (cand !== oldIdx) { j = cand; break; }
        }
        if (j !== oldIdx) {
          var tmp = a[oldIdx]; a[oldIdx] = a[j]; a[j] = tmp;
        }
      }
    }
    return a;
  }

  function parseNumberText(s) {
    s = trim(s);
    var m = s.match(/^-?\d+(?:\.\d+)?/);
    if (!m) return null;
    var n = Number(m[0]);
    return isNaN(n) ? null : n;
  }

  function decimalsOf(numStr) {
    var idx = String(numStr).indexOf(".");
    return idx < 0 ? 0 : String(numStr).length - idx - 1;
  }

  function fmtNum(v, decimals) {
    var s = Number(v).toFixed(decimals);
    return s;
  }

  function addNumericVariants(out, seenSet, correct, constraint) {
    var s = trim(correct);
    var m;
    var isPairText = false;

    // 如：7……10（商和余数）
    m = s.match(/^(\d+)……(\d+)$/);
    if (m) {
      var qq = parseInt(m[1], 10), rr = parseInt(m[2], 10);
      var qDeltas = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
      var rDeltas = [1, -1, 2, -2, 3, -3, 5, -5, 10, -10];
      qDeltas.forEach(function (d) {
        if (qq + d >= 0) addCandidate(out, seenSet, (qq + d) + "……" + rr);
      });
      rDeltas.forEach(function (d) {
        if (rr + d >= 0) addCandidate(out, seenSet, qq + "……" + (rr + d));
      });
    }

    // 如：4和5、6和8、398和400
    m = s.match(/^(\d+(?:\.\d+)?)([^\d]*)和(\d+(?:\.\d+)?)([^\d]*)$/);
    if (m) {
      isPairText = true;
      var a = Number(m[1]), b = Number(m[3]);
      var decA = decimalsOf(m[1]), decB = decimalsOf(m[3]);
      var deltas2 = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 8, -8, 10, -10];
      deltas2.forEach(function (d) {
        if (a + d >= 0 && a + d !== b) addCandidate(out, seenSet, fmtNum(a + d, decA) + m[2] + "和" + fmtNum(b, decB) + m[4]);
        if (b + d >= 0 && a !== b + d) addCandidate(out, seenSet, fmtNum(a, decA) + m[2] + "和" + fmtNum(b + d, decB) + m[4]);
      });
    }

    // 如：1元5角、1小时30分、1个顶点、2条边
    m = s.match(/^(\d+(?:\.\d+)?)([^\d]+)(\d+(?:\.\d+)?)([^\d]+)$/);
    if (m) {
      var a2 = Number(m[1]), b2 = Number(m[3]);
      var decA2 = decimalsOf(m[1]), decB2 = decimalsOf(m[3]);
      var deltas3 = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
      deltas3.forEach(function (d) {
        if (a2 + d >= 1) addCandidate(out, seenSet, fmtNum(a2 + d, decA2) + m[2] + fmtNum(b2, decB2) + m[4]);
        if (b2 + d >= 0) addCandidate(out, seenSet, fmtNum(a2, decA2) + m[2] + fmtNum(b2 + d, decB2) + m[4]);
      });
    }

    // 如：5×6
    m = s.match(/^(\d+)×(\d+)$/);
    if (m) {
      var x = parseInt(m[1], 10), y = parseInt(m[2], 10);
      var multEdits = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]];
      multEdits.forEach(function (e) {
        var nx = x + e[0], ny = y + e[1];
        if (nx >= 1 && ny >= 1) addCandidate(out, seenSet, nx + "×" + ny);
      });
    }

    // 如：5、9道、第4个、0.8、100℃、90°、7时半
    m = s.match(/^(第?)(\d+(?:\.\d+)?)(.*)$/);
    if (m && !isPairText) {
      var prefix = m[1], numStr = m[2], suffix = m[3];
      var val = Number(numStr), dec = decimalsOf(numStr);
      var isCountUnit = /^(个|天|小时|分钟|秒|个月|人|支|本|只|条|颗|张|道|岁)$/.test(suffix);
      var minVal = (prefix === "第" || (val > 0 && isCountUnit)) ? 1 : 0;
      var deltas = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8, 9, -9, 10, -10,
        11, -11, 12, -12, 15, -15, 20, -20, 25, -25, 30, -30, 40, -40, 50, -50];
      deltas.forEach(function (d) {
        // 小数题：步长按原题小数位（0.9 → 0.8 / 0.7…；0.8 → 0.9 / 0.7…）
        var step = dec === 0 ? 1 : 1 / Math.pow(10, dec);
        var nv = val + d * step;
        if (nv < minVal) return;
        var ns = fmtNum(nv, dec);
        if (ns === numStr) return;
        if (constraint && !constraint(Number(ns))) return;
        addCandidate(out, seenSet, prefix + ns + suffix);
      });
    }
  }

  function getStemConstraint(stem, correct) {
    var s = trim(stem);
    var ansNum = parseNumberText(correct);
    if (ansNum == null) return null;
    var m;
    if (/双数|偶数/.test(s)) {
      return function (v) { return Math.abs(v % 2) > 1e-9; };
    }
    if (/单数|奇数/.test(s)) {
      return function (v) { return Math.abs(v % 2) < 1e-9; };
    }
    m = s.match(/最接近(\d+(?:\.\d+)?)/);
    if (m) {
      var base = Number(m[1]), d0 = Math.abs(ansNum - base);
      return function (v) { return Math.abs(v - base) > d0 + 1e-9; };
    }
    m = s.match(/比(\d+(?:\.\d+)?)大[，,\s]*比(\d+(?:\.\d+)?)小/);
    if (m) {
      var lo = Number(m[1]), hi = Number(m[2]);
      return function (v) { return !(v > lo && v < hi); };
    }
    if (/哪个数最小|最小的数/.test(s)) {
      return function (v) { return v > ansNum + 1e-9; };
    }
    if (/哪个数最大|最大的数/.test(s)) {
      return function (v) { return v < ansNum - 1e-9; };
    }
    if (/加起来等于(\d+)/.test(s) && /\d+\s*和\s*\d+/.test(trim(correct))) {
      var target = Number(s.match(/加起来等于(\d+)/)[1]);
      return function (v) { return v !== target; };
    }
    return null;
  }

  function pairSum(text) {
    var m = trim(text).match(/^(\d+(?:\.\d+)?)\s*和\s*(\d+(?:\.\d+)?)$/);
    return m ? Number(m[1]) + Number(m[2]) : null;
  }

  function evalExpr(text) {
    var s = trim(text);
    var m = s.match(/^(\d+(?:\.\d+)?)([×xX*+\-÷/])(\d+(?:\.\d+)?)$/);
    if (!m) return parseNumberText(s);
    var a = Number(m[1]), b = Number(m[3]), op = m[2];
    if (op === "×" || op === "x" || op === "X" || op === "*") return a * b;
    if (op === "+") return a + b;
    if (op === "-") return a - b;
    if (op === "÷" || op === "/") return b ? a / b : null;
    return null;
  }

  function expressionCandidates(stem, correct, seenSet) {
    var s = trim(stem);
    var isMax = /得数最大|结果最大|积最大|和最大/.test(s);
    var isMin = /得数最小|结果最小|积最小|和最小/.test(s);
    if (!isMax && !isMin) return [];
    var target = evalExpr(correct);
    if (target == null) return [];
    var m = trim(correct).match(/^(\d+)×(\d+)$/);
    if (!m) return [];
    var out = [];
    var usedVals = {};
    var seenVals = {};
    Object.keys(seenSet).forEach(function (k) {
      var val = evalExpr(k);
      if (val != null) seenVals[Math.round(val * 1000) / 1000] = 1;
    });
    for (var a = 2; a <= 9; a++) {
      for (var b2 = 2; b2 <= 9; b2++) {
        var v = a * b2;
        if (a === parseInt(m[1], 10) && b2 === parseInt(m[2], 10)) continue;
        if (isMax && !(v < target)) continue;
        if (isMin && !(v > target)) continue;
        var vk = Math.round(v * 1000) / 1000;
        if (seenVals[vk] || usedVals[vk]) continue;
        var expr = a + "×" + b2;
        if (!seenSet[expr]) { usedVals[vk] = 1; out.push({ t: expr, d: Math.abs(v - target), r: Math.random() }); }
      }
    }
    out.sort(function (x, y) { return x.d - y.d || x.r - y.r; });
    return out.map(function (x) { return x.t; });
  }

  function buildPool(src, cache, topic, grade) {
    if (cache.src === src) return cache.list;
    var list = [];
    (src || []).forEach(function (q) {
      if (!q) return;
      var topicId = q.topic || "";
      var g = Number(q.grade) || 0;
      (q.options || []).forEach(function (o) { list.push({ text: trim(o), topic: topicId, grade: g }); });
      if (q.answer != null) list.push({ text: trim(q.answer), topic: topicId, grade: g });
    });
    cache.src = src;
    cache.list = list;
    return list;
  }

  function pickFromPool(pool, correct, seenSet, topic, grade, count, filterFn, stem) {
    var correctText = trim(correct);
    var buckets = [[], [], [], []];
    var used = {};
    used[correctText] = 1;
    for (var i = 0; i < pool.length; i++) {
      var item = pool[i];
      var t = item.text;
      if (!t || used[t] || seenSet[t]) continue;
      if (filterFn && !filterFn(t, item)) continue;
      var pr = (item.topic === topic && item.grade === Number(grade)) ? 0 :
        (item.topic === topic ? 1 : (item.grade === Number(grade) ? 2 : 3));
      used[t] = 1;
      buckets[pr].push(t);
    }
    var out = [];
    for (var b = 0; b < buckets.length && out.length < count; b++) {
      var arr = shuffle(buckets[b]);
      // 同一优先级里，优先选长度更接近答案的文本
      arr.sort(function (x, y) {
        return Math.abs(x.length - correctText.length) - Math.abs(y.length - correctText.length);
      });
      // 轻微随机：同长度段内打乱，避免每次都取同一个
      if (arr.length > 1) {
        var jitter = shuffle(arr);
        arr = jitter.sort(function (x, y) {
          var dx = Math.abs(x.length - correctText.length);
          var dy = Math.abs(y.length - correctText.length);
          if (dx !== dy) return dx - dy;
          return 0;
        });
      }
      for (var k = 0; k < arr.length && out.length < count; k++) out.push(arr[k]);
    }
    return out;
  }

  function fallbackMathText(stem, correct, topic) {
    var s = trim(stem);
    var out = [];
    if (/圆形|球/.test(s)) {
      out = ["三角形", "正方形", "长方形", "铅笔", "橡皮", "尺子", "书包", "椅子"];
    } else if (/哪条最长|哪条最短|绳子/.test(s)) {
      out = ["绿绳", "白绳", "紫绳", "黑绳", "一样长"];
    } else if (/时针|分针|哪根针/.test(s)) {
      out = ["秒针", "数字", "一样长", "无法比较", "表盘"];
    } else if (topic === "g1-order") {
      out = ["前面", "后面", "左边", "右边", "上面", "下面", "中间"];
    } else if (/钱|元|角/.test(s) || topic === "g1-money") {
      out = ["1元", "2元", "5角", "1元5角", "2元5角", "3元", "4元"];
    } else if (topic === "g2-geometry") {
      out = ["锐角", "钝角", "直角", "平角", "三角形", "长方形", "正方形", "平行四边形"];
    } else if (/分数/.test(s) || topic === "g3-fraction") {
      out = ["二分之一", "三分之一", "四分之一", "五分之一", "六分之一", "八分之一"];
    }
    if (!out.length) out = ["无法确定", "以上都不对", "不一定"];
    return out.filter(function (x) { return trim(x) !== trim(correct); });
  }

  function collectFallbackCandidates(stem, correct, pool, seenSet, topic, grade, filterFn, fallbacks) {
    var out = [];
    var forced = fallbackMathText(stem, correct, topic);
    forced.forEach(function (t) {
      if (!seenSet[t] && trim(t) !== trim(correct)) addCandidate(out, seenSet, t);
    });
    var p = pickFromPool(pool, correct, seenSet, topic, grade, 6, filterFn, stem);
    p.forEach(function (t) { addCandidate(out, seenSet, t); });
    return out;
  }

  function shapeFilterForMath(correct, stem) {
    var c = trim(correct);
    var isSymbol = /^[<>=+]$/.test(c);
    var cHasDigit = /\d/.test(c);
    return function (t) {
      if (isSymbol) return /^[<>=+]$/.test(t);
      if (/^[<>=+]$/.test(t)) return false;
      if (t === "对" || t === "错") return false;
      var tHasDigit = /\d/.test(t);
      if (cHasDigit) {
        // 带数字的答案：优先同结构（数字组数一致）
        if (tHasDigit) {
          var cn = (c.match(/\d+/g) || []).length;
          var tn = (t.match(/\d+/g) || []).length;
          if (cn === tn && Math.abs(t.length - c.length) <= 6) return true;
        }
        return false;
      } else {
        // 纯文字答案：排除纯数字/单位串
        if (/^\d/.test(t)) return false;
        if (t.length > 10 || Math.abs(t.length - c.length) > 5) return false;
        return true;
      }
    };
  }

  function attachConstraint(predicate, fn) {
    if (!predicate) return fn;
    return function (t) {
      if (!fn(t)) return false;
      var n = parseNumberText(t);
      if (n == null) return false;
      return predicate(n);
    };
  }

  function mathPriorityFallback(stem, correct, topic) {
    var s = trim(stem);
    var c = trim(correct);
    var out = [];
    if (/哪个是圆形|圆形的是/.test(s)) {
      out = ["三角形", "正方形", "长方形", "铅笔", "橡皮", "尺子", "书包", "椅子", "书本", "课桌"];
    } else if (/哪条最长|哪条最短|绳子/.test(s)) {
      out = ["绿绳", "白绳", "紫绳", "黑绳", "一样长", "蓝绳", "黄绳"];
    } else if (/时针|分针|哪根针/.test(s)) {
      out = ["秒针", "数字", "一样长", "无法比较", "表盘", "表带"];
    } else if (/图形排队|排.*第.*是什么/.test(s) && /^[○△□☆◇▽]$/.test(c)) {
      out = ["○", "△", "□", "☆", "◇", "▽", "◯", "▲", "●", "■", "★"];
    } else if (topic === "g1-order" && /^(左|右|前|后|上|下)面$/.test(c)) {
      out = ["前面", "后面", "左边", "右边", "上面", "下面", "中间"];
    } else if (/谁|哪只|哪位/.test(s) && /^[\u4e00-\u9fff]{2,3}$/.test(c) && !/一样|不能|无法|不知/.test(c)) {
      out = ["小丽", "小芳", "小亮", "小美", "小军", "小强", "安安", "恩恩", "小华", "小刚", "小明", "小红", "小鹿", "小兔", "小猴", "小狗"];
    }
    return out.filter(function (x) { return trim(x) !== c; });
  }

  function sortByNumberDistance(list, correct) {
    var s = trim(correct);
    var pair = s.match(/^(\d+(?:\.\d+)?)\s*和\s*(\d+(?:\.\d+)?)$/);
    if (pair) {
      var p1 = Number(pair[1]), p2 = Number(pair[2]);
      return list.map(function (t) {
        var m = trim(t).match(/^(\d+(?:\.\d+)?)\s*和\s*(\d+(?:\.\d+)?)$/);
        var d = m ? Math.abs(Number(m[1]) - p1) + Math.abs(Number(m[2]) - p2) : 999;
        return { t: t, d: d, r: Math.random() };
      }).sort(function (a, b) { return a.d - b.d || a.r - b.r; }).map(function (x) { return x.t; });
    }
    var base = parseNumberText(correct);
    if (base == null) return shuffle(list);
    return list.map(function (t) {
      var n = parseNumberText(t);
      return { t: t, d: n == null ? 999 : Math.abs(n - base), r: Math.random() };
    }).sort(function (a, b) { return a.d - b.d || a.r - b.r; }).map(function (x) { return x.t; });
  }

  QO.freshMath = function (correct, currentOptions, seen, topic, grade, count, stem) {
    count = count || 3;
    var c = trim(correct);
    var seenSet = seenMap(seen);
    addSeen(seenSet, currentOptions);
    addSeen(seenSet, [c]);
    var out = [];
    var stemText = trim(stem || "");
    var isSymbol = /^[<>=+]$/.test(c);

    if (isSymbol) {
      // 比较符号题只有 < = > + 等有限符号，尽量从同主题取新鲜选项；不足时由下方回退
      var symPool = buildPool(window.MATH_QUESTIONS, mathPoolCache, topic, grade);
      pickFromPool(symPool, c, seenSet, topic, grade, count, function (t) { return /^[<>=+]$/.test(t); }).forEach(function (t) { addCandidate(out, seenSet, t); });
    }

    // 得数最大/最小 → 生成算式干扰项
    var exprCand = expressionCandidates(stemText, c, seenSet);
    if (exprCand.length) {
      exprCand.forEach(function (t) { if (out.length < count) addCandidate(out, seenSet, t); });
    }

    // 先放入类别明确的兜底干扰项（圆形/绳子/时针分针/方向/人物名）
    if (!exprCand.length && !isSymbol) {
      var priorityCand = mathPriorityFallback(stemText, c, topic);
      if (priorityCand.length && !/判断题/.test(stemText)) {
        shuffle(priorityCand).forEach(function (t) { if (out.length < count) addCandidate(out, seenSet, t); });
      }
    }

    var constraint = getStemConstraint(stemText, c);
    var isSumPair = /加起来等于(\d+)/.test(stemText) && pairSum(c) != null;
    var sumTarget = isSumPair ? Number(stemText.match(/加起来等于(\d+)/)[1]) : null;

    var isFractionCompare = /\d+\/\d+/.test(c) && /哪个大|哪个分数更大|哪个分数更|比一比/.test(stemText);

    // 约束题型里，对数字型干扰项做严格校验
    function numFilter(text) {
      var n = parseNumberText(text);
      if (n == null) return false;
      if (constraint && !constraint(n)) return false;
      if (isSumPair) {
        var s = pairSum(text);
        if (s != null && s === sumTarget) return false;
      }
      return true;
    }

    // 1) 数字/算式变体（优先保证相邻且符合约束）
    var variants = [];
    var varSeen = seenMap(seenSet);
    if (!isFractionCompare) addNumericVariants(variants, varSeen, c, constraint);
    if (isSumPair) {
      variants = variants.filter(function (t) {
        var s = pairSum(t);
        return s == null || s !== sumTarget;
      });
    }
    // 表达式变体已经单独生成；普通数字按离正确答案由近到远优先（避免换出 55 这类跨度过大的数）
    sortByNumberDistance(variants, c).forEach(function (t) {
      if (out.length < count) addCandidate(out, seenSet, t);
    });

    // 2) 同主题题库选项池
    if (out.length < count) {
      var pool = buildPool(window.MATH_QUESTIONS, mathPoolCache, topic, grade);
      var shapeFilter = shapeFilterForMath(c, stemText);
      if (isFractionCompare) {
        shapeFilter = function (t) { return /^\d+\/\d+$/.test(t) || t === "一样大" || t === "无法比较" || t === "不能比较"; };
      } else if (/圆形/.test(stemText) && c === "皮球") {
        shapeFilter = function (t) { return t.length <= 4 && !/^\d/.test(t) && !/圆|球/.test(t); };
      }
      var p = pickFromPool(pool, c, seenSet, topic, grade, count - out.length, shapeFilter, stemText);
      p.forEach(function (t) {
        if (isSumPair) {
          var s = pairSum(t);
          if (s == null || s === sumTarget) return;
        }
        if (constraint) {
          var n = parseNumberText(t);
          if (n == null || !constraint(n)) return;
        }
        addCandidate(out, seenSet, t);
      });
    }

    // 3) 专门兜底池（数字约束题只接受符合约束的候选）
    if (out.length < count) {
      fallbackMathText(stemText, c, topic).forEach(function (t) {
        if (constraint) {
          var fn = parseNumberText(t);
          if (fn == null || !constraint(fn)) return;
        }
        if (out.length < count) addCandidate(out, seenSet, t);
      });
    }

    // 4) 仍不足：允许扩大题库池（去掉形状限制）补足
    if (out.length < count) {
      var poolAll = buildPool(window.MATH_QUESTIONS, mathPoolCache, topic, grade);
      var relaxed = pickFromPool(poolAll, c, seenSet, topic, grade, count - out.length, function (t) {
        if (constraint) {
          var n = parseNumberText(t);
          if (n == null || !constraint(n)) return false;
        }
        if (isSumPair) {
          var sp = pairSum(t);
          if (sp == null || sp === sumTarget) return false;
        }
        return true;
      }, stemText);
      relaxed.forEach(function (t) { if (out.length < count) addCandidate(out, seenSet, t); });
    }

    // 5) 最后兜底：复用当前错误项（仅极少数受限题型会走到这里）
    if (out.length < count) {
      shuffle(currentOptions || []).forEach(function (t) {
        t = trim(t);
        if (out.length < count && t && t !== c && out.indexOf(t) < 0) out.push(t);
      });
    }
    return out.slice(0, count);
  };

  function generalKeywordFallback(stem, correct) {
    var s = trim(stem);
    var c = trim(correct);
    var lists = [];
    if (/星期/.test(s) && /几|哪/.test(s) && !/\d/.test(c)) lists.push(["星期一", "星期二", "星期三", "星期四", "星期五", "星期六", "星期日"]);
    if (/哪个月|第一个月|月份/.test(s)) lists.push(["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"]);
    if (/方向|面向|升起|落下|右手|左手|指南针|北斗/.test(s)) {
      lists.push(["东方", "南方", "西方", "北方", "东", "南", "西", "北", "东南", "西北", "东北", "西南", "前面", "后面", "上面", "下面"]);
    }
    if (/针|钟表/.test(s)) lists.push(["时针", "分针", "秒针", "指南针", "表针", "数字", "刻度", "表带"]);
    if (/季节/.test(s)) lists.push(["春天", "夏天", "秋天", "冬天"]);
    if (/国旗/.test(s)) lists.push(["五星红旗", "太阳旗", "枫叶旗", "太极旗", "三色旗", "米字旗", "星条旗", "彩虹旗"]);
    if (/国歌/.test(s)) lists.push(["义勇军进行曲", "歌唱祖国", "让我们荡起双桨", "我和我的祖国", "黄河大合唱", "东方红", "团结就是力量"]);
    if (/首都|哪座城市/.test(s)) lists.push(["北京", "上海", "广州", "西安", "深圳", "成都", "杭州", "南京", "武汉"]);
    if (/是.*节日|什么节日/.test(s)) {
      if (/节$/.test(c)) lists.push(["元旦", "春节", "元宵节", "清明节", "劳动节", "儿童节", "端午节", "中秋节", "国庆节", "重阳节"]);
      else lists.push(["正月初一", "正月十五", "二月初二", "五月初五", "七月初七", "八月十五", "九月初九", "腊月三十"]);
    }
    if (/熊猫/.test(s)) lists.push(["竹子", "松果", "青草", "麦苗", "树叶", "肉", "鱼"]);
    else if (/吃什么|美食|节日.*吃/.test(s)) lists.push(["月饼", "粽子", "饺子", "汤圆", "春卷", "年糕", "青团", "腊八粥", "竹子", "肉", "鱼", "树叶"]);
    if (/医生|职业|是谁|做什么的/.test(s)) lists.push(["医生", "护士", "教师", "警察", "消防员", "邮递员", "厨师", "司机", "工程师"]);
    if (/报警|急救|电话/.test(s)) lists.push(["110", "119", "120", "114", "122", "12315", "121", "12345"]);
    if (/绕着谁转|哪颗星|月亮|地球|北极星/.test(s)) lists.push(["太阳", "月亮", "地球", "火星", "金星", "木星", "土星", "北极星"]);
    if (/昆虫/.test(s)) lists.push(["蚂蚁", "蜘蛛", "蚯蚓", "蜗牛", "老鼠", "青蛙", "壁虎", "螃蟹", "蜈蚣"]);
    else if (/长颈鹿|特点/.test(s)) lists.push(["脖子很长", "会飞", "生活在水里", "有八条腿", "有长鼻子", "会吐丝", "有翅膀", "会喷墨"]);
    else if (/动物/.test(s)) lists.push(["鱼", "猫", "鸟", "兔子", "蚂蚁", "蜘蛛", "蚯蚓", "蜗牛", "老虎", "大象", "松鼠", "青蛙", "螃蟹"]);
    if (/山峰|最高.*峰/.test(s)) lists.push(["珠穆朗玛峰", "泰山", "黄山", "华山", "峨眉山", "富士山"]);
    if (/河流|最长.*河/.test(s)) lists.push(["长江", "黄河", "珠江", "淮河", "黑龙江", "雅鲁藏布江"]);
    if (/生活在哪|住在哪/.test(s)) lists.push(["南极", "北极", "沙漠", "草原", "森林", "海洋", "热带雨林", "高山"]);
    var out = [];
    lists.forEach(function (arr) {
      arr.forEach(function (t) { if (trim(t) !== c && out.indexOf(t) < 0) out.push(t); });
    });
    return out;
  }

  QO.freshGeneral = function (correct, currentOptions, seen, topic, grade, count, stem) {
    count = count || 3;
    var c = trim(correct);
    var seenSet = seenMap(seen);
    addSeen(seenSet, currentOptions);
    addSeen(seenSet, [c]);
    var out = [];
    var stemText = trim(stem || "");
    var isJudge = (c === "对" || c === "错");
    if (isJudge) {
      // 判断题只有对/错，无法换第三个错误项
      return [];
    }
    var isPhoneQ = /报警|急救|电话/.test(stemText) && /^\d+$/.test(c);
    if (isPhoneQ) {
      shuffle(["110", "119", "120", "114", "122", "12315", "121", "12345", "96110"]).forEach(function (t) {
        if (out.length < count && t !== c) addCandidate(out, seenSet, t);
      });
    }
    if (!isPhoneQ) {
      var variants = [];
      var varSeen = seenMap(seenSet);
      addNumericVariants(variants, varSeen, c, null);
      sortByNumberDistance(variants, c).forEach(function (t) { if (out.length < count) addCandidate(out, seenSet, t); });
    }
    if (out.length < count) {
      var forced = shuffle(generalKeywordFallback(stemText, c));
      forced.forEach(function (t) { if (out.length < count) addCandidate(out, seenSet, t); });
    }
    if (out.length < count) {
      var pool = buildPool(window.GENERAL_QUESTIONS, generalPoolCache, topic, grade);
      var shapeFilter = function (t) {
        if (t === "对" || t === "错") return false;
        var cHasDigit = /\d/.test(c);
        if (cHasDigit) {
          if (/\d/.test(t)) {
            var cn = (c.match(/\d+/g) || []).length;
            var tn = (t.match(/\d+/g) || []).length;
            if (cn === tn && Math.abs(t.length - c.length) <= 6) return true;
          }
          return false;
        }
        if (/^\d/.test(t)) return false;
        if (t.length > 12 || Math.abs(t.length - c.length) > 6) return false;
        return true;
      };
      pickFromPool(pool, c, seenSet, topic, grade, count - out.length, shapeFilter, stemText).forEach(function (t) {
        if (out.length < count) addCandidate(out, seenSet, t);
      });
    }
    if (out.length < count) {
      var poolAll = buildPool(window.GENERAL_QUESTIONS, generalPoolCache, topic, grade);
      pickFromPool(poolAll, c, seenSet, topic, grade, count - out.length, null, stemText).forEach(function (t) {
        if (out.length < count) addCandidate(out, seenSet, t);
      });
    }
    if (out.length < count) {
      shuffle(currentOptions || []).forEach(function (t) {
        t = trim(t);
        if (out.length < count && t && t !== c && out.indexOf(t) < 0) out.push(t);
      });
    }
    return out.slice(0, count);
  };

  function pinyinIndexList() {
    var src = window.LESSONS || [];
    if (pinyinCache.src === src) return pinyinCache.list;
    var seen = {}, list = [];
    src.forEach(function (lesson) {
      (lesson.paras || []).forEach(function (para) {
        (para || []).forEach(function (item) {
          if (item && item[1] && !seen[item[1]]) { seen[item[1]] = 1; list.push(item[1]); }
        });
      });
    });
    pinyinCache.src = src;
    pinyinCache.list = list;
    return list;
  }

  function stripTone(py) {
    var M = { "ā": "a", "á": "a", "ǎ": "a", "à": "a", "ē": "e", "é": "e", "ě": "e", "è": "e",
      "ī": "i", "í": "i", "ǐ": "i", "ì": "i", "ō": "o", "ó": "o", "ǒ": "o", "ò": "o",
      "ū": "u", "ú": "u", "ǔ": "u", "ù": "u", "ǖ": "ü", "ǘ": "ü", "ǚ": "ü", "ǜ": "ü" };
    var s = "";
    for (var i = 0; i < py.length; i++) s += (M[py[i]] || py[i]);
    return s;
  }

  QO.pinyinList = pinyinIndexList;

  QO.freshPinyin = function (correctPy, seen, count) {
    count = count || 3;
    var c = trim(correctPy);
    var seenSet = seenMap(seen);
    seenSet[c] = 1;
    var all = pinyinIndexList();
    var base = stripTone(c);
    var sameBase = [], diffBase = [];
    all.forEach(function (p) {
      if (!p || p === c || seenSet[p]) return;
      if (stripTone(p) === base) sameBase.push(p);
      else diffBase.push(p);
    });
    sameBase = shuffle(sameBase);
    diffBase = shuffle(diffBase);
    var out = [];
    sameBase.forEach(function (p) { if (out.length < 2) addCandidate(out, seenSet, p); });
    diffBase.forEach(function (p) { if (out.length < count) addCandidate(out, seenSet, p); });
    sameBase.forEach(function (p) { if (out.length < count) addCandidate(out, seenSet, p); });
    // 极端兜底：保底拼音池
    ["bà", "mā", "yī", "èr", "sān", "wǔ", "liù", "qī", "bā", "jiǔ", "shí"].forEach(function (p) {
      if (out.length < count) addCandidate(out, seenSet, p);
    });
    return out.slice(0, count);
  };

  function englishWords() {
    var out = [], seen = {};
    (window.ENGLISH_ALPHABET || []).forEach(function (g) {
      (g.words || []).forEach(function (w) {
        if (!w || !w.w || !w.zh) return;
        var key = w.w + "|" + w.zh;
        if (seen[key]) return;
        seen[key] = 1;
        out.push(w);
      });
    });
    return out;
  }

  QO.englishWords = englishWords;

  QO.freshEnglish = function (correct, mode, seen, count) {
    count = count || 3;
    var c = trim(correct);
    var seenSet = seenMap(seen);
    seenSet[c] = 1;
    var pool = [], used = {};
    englishWords().forEach(function (w) {
      var v = mode === "en" ? w.w : w.zh;
      v = trim(v);
      if (!v || seenSet[v] || used[v]) return;
      used[v] = 1;
      pool.push(v);
    });
    return shuffle(pool).slice(0, count);
  };

  QO.focusFirst = function (container) {
    try {
      if (!container) return;
      var isTv = !!(window.__TV_EDITION__ || (document.body && document.body.classList && document.body.classList.contains("tv-mode")));
      if (!isTv) return;
      var first = container.querySelector ? container.querySelector("button:not([disabled])") : null;
      if (first && first.focus) first.focus();
      if (window.__tvRefreshSoon) window.__tvRefreshSoon(60);
    } catch (e) {}
  };

  QO.textOf = textOf;
  QO.trim = trim;
  QO.shuffle = shuffle;
  QO.shuffleOrder = shuffleOrder;
  QO.build = build;
  QO.stripTone = stripTone;

  window.QuizOptions = QO;
})();
