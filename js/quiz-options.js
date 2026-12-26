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
      var isCountUnit = /^(个|天|小时|分钟|秒|个月|人|支|本|只|条|颗|张|道|岁|时|时半|大格|小格|圈|段|°|朵|页|棵|辆|件|块|盘|次|倍)$/.test(suffix);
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

  function stemAllowedNumbers(stem) {
    var st0 = trim(stem);
    if (/在[^。？?！!]*中间|在[^。？?！!]*之间|其中/.test(st0)) return null;
    var m = st0.match(/在([^。？?！!]+?)中/);
    if (!m) return null;
    var arr = m[1].match(/\d+(?:\.\d+)?/g);
    if (!arr || arr.length < 2) return null;
    var nums = [];
    for (var i = 0; i < arr.length; i++) nums.push(Number(arr[i]));
    return nums;
  }

  function getStemConstraint(stem, correct) {
    var s = trim(stem);
    var ansNum = parseNumberText(correct);
    if (ansNum == null) return null;
    var preds = [];
    function addPred(fn) { preds.push(fn); }
    var eq = function (a, b) { return Math.abs(a - b) < 1e-6; };
    var m;
    if (/双数|偶数/.test(s)) {
      addPred(function (v) { return Math.abs(v % 2) > 1e-9; });
    }
    if (/单数|奇数/.test(s)) {
      addPred(function (v) { return Math.abs(v % 2) < 1e-9; });
    }
    m = s.match(/最接近(\d+(?:\.\d+)?)/);
    if (m) {
      var base = Number(m[1]), d0 = Math.abs(ansNum - base);
      addPred(function (v) { return Math.abs(v - base) > d0 + 1e-9; });
    }
    m = s.match(/比(\d+(?:\.\d+)?)大[，,\s]*比(\d+(?:\.\d+)?)小/);
    if (m) {
      var lo = Number(m[1]), hi = Number(m[2]);
      addPred(function (v) { return !(v > lo && v < hi); });
    } else {
      m = s.match(/比(\d+(?:\.\d+)?)大/);
      if (m) {
        var lower = Number(m[1]);
        addPred(function (v) { return v > lower + 1e-9; });
      }
      m = s.match(/比(\d+(?:\.\d+)?)小/);
      if (m) {
        var upper = Number(m[1]);
        addPred(function (v) { return v < upper - 1e-9; });
      }
    }
    if (/哪个数最小|最小的数/.test(s)) {
      addPred(function (v) { return v > ansNum + 1e-9; });
    }
    if (/哪个数最大|最大的数/.test(s)) {
      addPred(function (v) { return v < ansNum - 1e-9; });
    }
    var allowed = stemAllowedNumbers(s);
    if (allowed && allowed.length >= 2) {
      addPred(function (v) {
        for (var i = 0; i < allowed.length; i++) if (eq(v, allowed[i])) return true;
        return false;
      });
    }
    m = s.match(/不超过(\d+(?:\.\d+)?)/);
    if (m) {
      var maxCap = Number(m[1]);
      addPred(function (v) { return v <= maxCap + 1e-9; });
    }
    m = s.match(/(?:^|[^\d])(\d+(?:\.\d+)?)\s*(?:以内|以下)/);
    if (m) {
      var upperCap = Number(m[1]);
      addPred(function (v) { return v <= upperCap + 1e-9; });
    }
    // “最大的三位数/最小的四位数”等按位数限定范围（求差题除外）
    var dm = s.match(/(?:最大|最小)的([一二两三四五六七八九])位数/);
    if (dm && !/多多少|少多少|相差|比.*多|比.*少/.test(s)) {
      var digitMap = { "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 };
      var digits = digitMap[dm[1]];
      if (digits >= 2) {
        var low = 1, i;
        for (i = 1; i < digits; i++) low *= 10;
        var high = low * 10 - 1;
        addPred(function (v) { return v >= low - 1e-9 && v <= high + 1e-9; });
      }
    }
    if (/加起来等于(\d+)/.test(s) && /\d+\s*和\s*\d+/.test(trim(correct))) {
      var target = Number(s.match(/加起来等于(\d+)/)[1]);
      addPred(function (v) { return v !== target; });
    }
    if (!preds.length) return null;
    return function (v) {
      for (var i = 0; i < preds.length; i++) if (!preds[i](v)) return false;
      return true;
    };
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
    } else if (/哪条最长|哪条最短/.test(s)) {
      out = ["绿绳", "白绳", "紫绳", "黑绳", "一样长"];
    } else if (/哪根针|哪个针|什么针/.test(s) || (/时针|分针/.test(s) && /^(时针|分针|秒针)$/.test(trim(correct)))) {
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
    } else if (/哪条最长|哪条最短/.test(s)) {
      out = ["绿绳", "白绳", "紫绳", "黑绳", "一样长", "蓝绳", "黄绳"];
    } else if (/哪根针|哪个针|什么针/.test(s) || (/时针|分针/.test(s) && /^(时针|分针|秒针)$/.test(c))) {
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

  // ---------- v2.47：数学高混淆干扰项 ----------
  // 目标：除“相邻数”外，优先加入“错误运算/运算顺序错误/漏一步/看错单位”这类
  // 真正容易让孩子选错的干扰项，例如 2+6=8 时混入 6-2=4。
  function nearNum(a, b) { return Math.abs(a - b) < 1e-6; }

  function cleanNumStr(v, dec) {
    dec = Math.max(0, Math.min(4, dec == null ? 0 : dec));
    if (Math.abs(v) < 1e-9) v = 0;
    var str = Number(v).toFixed(dec);
    if (str.indexOf(".") >= 0) str = str.replace(/0+$/, "").replace(/\.$/, "");
    if (str === "-0") str = "0";
    return str;
  }

  function decimalPlacesOfNumStr(s) {
    var m = String(s == null ? "" : s).match(/^\d+(?:\.(\d+))?/);
    return m && m[1] ? m[1].length : 0;
  }

  function parseSimpleNumberStyle(correct) {
    var c = trim(correct);
    if (!c) return null;
    var m = c.match(/^(第?)(\d+(?:\.\d+)?)(.*)$/);
    if (!m) return null;
    // 排除 3/5、6×6、6……8、6和8 等非单一数值答案
    if (/^[\/×xX]|……/.test(m[3] || "")) return null;
    if (/^\s*和\s*\d/.test(m[3] || "")) return null;
    var val = Number(m[2]);
    if (isNaN(val)) return null;
    return {
      text: c,
      prefix: m[1] || "",
      numStr: m[2],
      suffix: m[3] || "",
      val: val,
      dec: decimalPlacesOfNumStr(m[2])
    };
  }

  function formatStyledValue(style, v, decOverride) {
    if (!style || !isFinite(v)) return "";
    if (style.prefix === "第" && v < 1 - 1e-9) return "";
    if (v < -1e-9) return "";
    var d = decOverride == null ? style.dec : decOverride;
    if (v > 0 && v < 1 && d === 0) d = 2;
    var num = cleanNumStr(v, d);
    if (v > 1e-9 && Number(num) === 0) return "";
    if (v < 1 - 1e-9 && /^(个|只|本|支|条|颗|张|人|朵|页|棵|辆|件|块|盘|次|小时|分钟|秒|天|个月|岁|道|大格|小格|圈|段|时|时半)$/.test(style.suffix)) return "";
    var t = style.prefix + num + style.suffix;
    return t === style.text ? "" : t;
  }

  function tokenizeMathExpr(expr) {
    var s = String(expr || "").replace(/（/g, "(").replace(/）/g, ")")
      .replace(/[＋]/g, "+").replace(/[－−]/g, "-");
    var tokens = [], i = 0;
    while (i < s.length) {
      var ch = s.charAt(i);
      if (/\s/.test(ch)) { i++; continue; }
      if (/\d/.test(ch)) {
        var rest = s.slice(i);
        var m = rest.match(/^\d+(?:\.\d+)?/);
        if (!m) return null;
        tokens.push({ t: "num", v: Number(m[0]) });
        i += m[0].length;
        continue;
      }
      if (ch === "+" || ch === "-" || ch === "×" || ch === "÷") {
        tokens.push({ t: "op", v: ch });
        i++;
        continue;
      }
      if (ch === "(") { tokens.push({ t: "lp" }); i++; continue; }
      if (ch === ")") { tokens.push({ t: "rp" }); i++; continue; }
      return null;
    }
    return tokens.length ? tokens : null;
  }

  function parseMathTokens(tokens) {
    if (!tokens || !tokens.length) return null;
    var pos = 0;
    function parseExpr() {
      var node = parseTerm();
      if (!node) return null;
      while (pos < tokens.length && tokens[pos].t === "op" && (tokens[pos].v === "+" || tokens[pos].v === "-")) {
        var op = tokens[pos++].v;
        var rhs = parseTerm();
        if (!rhs) return null;
        var val = op === "+" ? node.val + rhs.val : node.val - rhs.val;
        node = { op: op, left: node, right: rhs, val: val };
      }
      return node;
    }
    function parseTerm() {
      var node = parseFactor();
      if (!node) return null;
      while (pos < tokens.length && tokens[pos].t === "op" && (tokens[pos].v === "×" || tokens[pos].v === "÷")) {
        var op = tokens[pos++].v;
        var rhs = parseFactor();
        if (!rhs) return null;
        if (op === "÷" && Math.abs(rhs.val) < 1e-12) return null;
        var val = op === "×" ? node.val * rhs.val : node.val / rhs.val;
        node = { op: op, left: node, right: rhs, val: val };
      }
      return node;
    }
    function parseFactor() {
      var tk = tokens[pos];
      if (!tk) return null;
      if (tk.t === "num") { pos++; return { val: tk.v }; }
      if (tk.t === "lp") {
        pos++;
        var n = parseExpr();
        if (!n) return null;
        if (!tokens[pos] || tokens[pos].t !== "rp") return null;
        pos++;
        return n;
      }
      return null;
    }
    var root = parseExpr();
    if (!root || pos !== tokens.length) return null;
    return root;
  }

  function evalMathLeftToRight(tokens) {
    var nums = [], ops = [];
    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      if (tk.t === "num") nums.push(tk.v);
      else if (tk.t === "op") ops.push(tk.v);
      else if (tk.t === "lp" || tk.t === "rp") continue;
    }
    if (nums.length < 2 || nums.length !== ops.length + 1) return null;
    var v = nums[0];
    for (var j = 0; j < ops.length; j++) {
      var b = nums[j + 1];
      if (ops[j] === "+") v += b;
      else if (ops[j] === "-") v -= b;
      else if (ops[j] === "×") v *= b;
      else if (ops[j] === "÷") { if (Math.abs(b) < 1e-12) return null; v /= b; }
    }
    return v;
  }

  function evalMathWithoutParens(tokens) {
    var stripped = [];
    for (var i = 0; i < tokens.length; i++) {
      if (tokens[i].t !== "lp" && tokens[i].t !== "rp") stripped.push(tokens[i]);
    }
    var root = parseMathTokens(stripped);
    return root ? root.val : null;
  }

  function operatorSwapValues(tokens, origVal) {
    var out = [];
    var allInt = true;
    for (var n = 0; n < tokens.length; n++) {
      if (tokens[n].t === "num" && Math.abs(tokens[n].v - Math.round(tokens[n].v)) > 1e-9) allInt = false;
    }
    var origInt = Math.abs(origVal - Math.round(origVal)) < 1e-9;
    for (var i = 0; i < tokens.length; i++) {
      if (tokens[i].t !== "op") continue;
      var op = tokens[i].v;
      var swap = op === "+" ? "-" : op === "-" ? "+" : op === "×" ? "÷" : "×";
      var copy = tokens.slice();
      copy[i] = { t: "op", v: swap };
      var root = parseMathTokens(copy);
      if (!root || !isFinite(root.val)) continue;
      if (allInt && origInt && Math.abs(root.val - Math.round(root.val)) > 1e-6) continue;
      out.push({ v: root.val, idx: i });
    }
    return out;
  }

  function collectAstSubValues(node, out) {
    if (!node || !node.op) return;
    if (node.left && node.left.op) { out.push(node.left.val); collectAstSubValues(node.left, out); }
    if (node.right && node.right.op) { out.push(node.right.val); collectAstSubValues(node.right, out); }
  }

  function adjacentPairValues(tokens) {
    var out = [];
    for (var i = 0; i + 2 < tokens.length; i++) {
      var a = tokens[i], op = tokens[i + 1], b = tokens[i + 2];
      if (a.t !== "num" || op.t !== "op" || b.t !== "num") continue;
      var v = null;
      if (op.v === "+") v = a.v + b.v;
      else if (op.v === "-") v = a.v - b.v;
      else if (op.v === "×") v = a.v * b.v;
      else if (op.v === "÷" && Math.abs(b.v) > 1e-12) v = a.v / b.v;
      if (v != null && isFinite(v)) out.push(v);
    }
    return out;
  }

  function binaryConfusions(a, op, b, val, step, allowProduct) {
    var list = [];
    function push(v) {
      if (!isFinite(v) || v < -1e-9) return;
      if (nearNum(v, val)) return;
      for (var i = 0; i < list.length; i++) if (nearNum(list[i], v)) return;
      list.push(v);
    }
    step = step || 1;
    if (op === "+") {
      push(b - a);
      if (allowProduct && Math.abs(a) <= 20 && Math.abs(b) <= 20) push(a * b);
      push(val + step); push(val - step);
      push(val + 2 * step); push(val - 2 * step);
      push(a + (b + step)); push((a + step) + b);
      push(a + (b - step)); push((a - step) + b);
    } else if (op === "-") {
      push(a + b);
      push(val + step); push(val - step);
      if (allowProduct && Math.abs(a) <= 20 && Math.abs(b) <= 20) push(a * b);
      push(val + 2 * step); push(val - 2 * step);
      push(a - (b + step)); push(a - (b - step));
      push((a + step) - b); push((a - step) - b);
    } else if (op === "×") {
      push(val + a); push(val - a);
      push(val + b); push(val - b);
      push(val + step); push(val - step);
      push(a * (b + step)); push(a * (b - step));
      push((a + step) * b); push((a - step) * b);
      push(a + b);
    } else if (op === "÷") {
      push(val + step); push(val - step);
      push(val + b); push(val - b);
      push(a - b); push(a + b);
      push(val + 2 * step); push(val - 2 * step);
    }
    return list;
  }

  function findMathExpressions(stem) {
    var s = String(stem || "");
    s = s.replace(/（/g, "(").replace(/）/g, ")")
      .replace(/[【\[]/g, "(").replace(/[】\]]/g, ")")
      .replace(/＋/g, "+").replace(/[－−]/g, "-");
    // 中文运算词：只在“数字 + 运算符 + 数字”之间替换，避免误伤普通词语
    s = s.replace(/(\d+(?:\.\d+)?)\s*(加上|加|减去|减|乘以|乘|除以)\s*(?=\d)/g, function (_, num, word) {
      var op = word === "加上" || word === "加" ? "+" :
        word === "减去" || word === "减" ? "-" :
        word === "乘以" || word === "乘以" || word === "乘" ? "×" : "÷";
      return num + op;
    });
    s = s.replace(/(\d|\))\s*[*xX]\s*(?=[\d(])/g, "$1×");
    var exprs = [], seen = {}, i = 0;
    while (i < s.length) {
      var ch = s.charAt(i);
      var startable = /[0-9(]/.test(ch);
      if (!startable) { i++; continue; }
      var start = i, depth = 0, end = -1, j = i;
      for (; j < s.length; j++) {
        var c = s.charAt(j);
        if (/[0-9.+\-×÷()\s]/.test(c)) {
          if (c === "(") depth++;
          else if (c === ")") {
            if (depth <= 0) break;
            depth--;
          }
          end = j + 1;
        } else {
          break;
        }
      }
      var raw = s.slice(start, end).replace(/[\s+\-×÷]+$/g, "");
      // 去掉最外层未配平的括号
      while (raw.charAt(0) === "(" && raw.charAt(raw.length - 1) === ")") {
        var d = 0, balancedOuter = true;
        for (var k = 0; k < raw.length; k++) {
          if (raw.charAt(k) === "(") d++;
          else if (raw.charAt(k) === ")") {
            d--;
            if (d === 0 && k < raw.length - 1) { balancedOuter = false; break; }
          }
        }
        if (!balancedOuter) break;
        raw = raw.slice(1, -1);
      }
      if (raw && /[+\-×÷]/.test(raw) && !seen[raw]) {
        var toks = tokenizeMathExpr(raw);
        var root = parseMathTokens(toks);
        if (root && root.op) {
          seen[raw] = 1;
          exprs.push({ text: raw, tokens: toks, root: root, value: root.val });
        }
      }
      i = j > i ? j : i + 1;
    }
    return exprs;
  }

  function expressionConfusions(exprObj, style, step, maxDec) {
    var tokens = exprObj.tokens, root = exprObj.root, val = exprObj.value;
    var out = [], seen = {};
    var limit = Math.max(Math.abs(val) * 8 + 50, 200);
    function push(v) {
      if (!isFinite(v) || v < -1e-9) return;
      if (nearNum(v, val)) return;
      if (Math.abs(v) > limit) return;
      for (var i = 0; i < out.length; i++) if (nearNum(out[i], v)) return;
      out.push(v);
    }
    var hasParens = false;
    for (var t = 0; t < tokens.length; t++) if (tokens[t].t === "lp") hasParens = true;
    if (hasParens) {
      var wo = evalMathWithoutParens(tokens);
      if (wo != null) push(wo);
    }
    var swaps = operatorSwapValues(tokens, val);
    swaps.sort(function (x, y) { return Math.abs(x.v - val) - Math.abs(y.v - val); });
    for (var si = 0; si < swaps.length; si++) push(swaps[si].v);
    var opCount = 0;
    for (var ti = 0; ti < tokens.length; ti++) if (tokens[ti].t === "op") opCount++;
    var simple = opCount === 1;
    var bc = binaryConfusions(root.left.val, root.op, root.right.val, val, step, simple);
    for (var bi = 0; bi < bc.length; bi++) push(bc[bi]);
    var subs = [];
    collectAstSubValues(root, subs);
    var pairs = adjacentPairValues(tokens);
    for (var pi = 0; pi < pairs.length; pi++) subs.push(pairs[pi]);
    for (var ui = 0; ui < subs.length; ui++) push(subs[ui]);
    // 纯“从左到右忽略优先级”的经典错误放在最前面（如 36+48÷6 → 14）；
    // 带括号的题以“去掉括号”为首选，不再前置“连括号一起无视”的怪异结果。
    if (!hasParens) {
      var ltr = evalMathLeftToRight(tokens);
      if (ltr != null && !nearNum(ltr, val) && Math.abs(ltr - val) > 1e-6) {
        if (isFinite(ltr) && ltr >= -1e-9 && Math.abs(ltr) <= limit) {
          var filtered = [ltr];
          for (var oi = 0; oi < out.length; oi++) if (!nearNum(out[oi], ltr)) filtered.push(out[oi]);
          out = filtered;
        }
      }
    }
    return out;
  }

  function extractNumbersFromStem(stem) {
    var s = String(stem || "").replace(/(?:24|12)\s*时计时法/g, " ")
      .replace(/下午|晚上|上午|中午|凌晨|早上/g, " ");
    var re = /\d+(?:\.\d+)?/g, m, nums = [], seen = {};
    while ((m = re.exec(s))) {
      var idx = m.index;
      if (idx > 0 && s.charAt(idx - 1) === "第" && (s.match(/\d+(?:\.\d+)?/g) || []).length > 1) continue;
      var v = Number(m[0]);
      if (isNaN(v)) continue;
      var key = String(v);
      if (seen[key]) continue;
      seen[key] = 1;
      nums.push({ v: v, raw: m[0] });
      if (nums.length >= 4) break;
    }
    return nums;
  }

  function cleanPairValues(a, b, val, mode) {
    var out = [];
    function push(v) {
      if (!isFinite(v) || v < -1e-9) return;
      if (nearNum(v, val)) return;
      if (v > Math.max(Math.abs(val) * 8 + 50, 200)) return;
      for (var i = 0; i < out.length; i++) if (nearNum(out[i], v)) return;
      out.push(v);
    }
    if (a < 0) a = 0; if (b < 0) b = 0;
    var hi = Math.max(a, b), lo = Math.min(a, b);
    var diff = Math.abs(a - b), sum = a + b;
    var quot = null;
    if (lo > 0 && hi % lo === 0) quot = hi / lo;
    var prod = a * b;
    var allowProd = mode === "rate"
      ? (prod <= Math.max(Math.abs(val) * 8 + 50, 200))
      : (mode === "normal" && a <= 9 && b <= 9 && prod <= Math.max(Math.abs(val) * 3, 60));
    var list = [];
    if (mode === "remain") {
      list.push(diff, sum, quot);
    } else if (mode === "rate") {
      list.push(quot, diff, sum, prod);
    } else {
      list.push(sum, diff, quot, allowProd ? prod : null);
    }
    for (var i = 0; i < list.length; i++) if (list[i] != null) push(list[i]);
    return out;
  }

  function mathConfusionCandidates(stem, correct, topic, grade) {
    var s = trim(stem), c = trim(correct);
    var out = [], used = {};
    function addRaw(t) {
      t = trim(t);
      if (!t || t === c || used[t]) return;
      used[t] = 1;
      out.push(t);
    }
    if (!c || !s || c === "对" || c === "错" || /^[<>=+]$/.test(c)) return [];
    if (/得数最大|结果最大|积最大|和最大|得数最小|结果最小|积最小|和最小/.test(s)) return [];
    if (stemAllowedNumbers(s)) return [];
    var isFractionCompare = /\d+\/\d+/.test(c) && /哪个大|哪个分数更大|哪个分数更|比一比/.test(s);
    if (isFractionCompare) return [];

    // 1) 真分数/假分数（非比较题）：交换分子分母 / 分子分母相邻变动
    var fm = c.match(/^(\d+)\/(\d+)$/);
    if (fm) {
      var fn = parseInt(fm[1], 10), fd = parseInt(fm[2], 10);
      var fracCands = [];
      if (fn > 0 && fd > 0) {
        if (fd !== fn) fracCands.push(fd + "/" + fn);
        fracCands.push(fn + "/" + (fd + 1));
        if (fd > 1) fracCands.push(fn + "/" + (fd - 1));
        fracCands.push((fn + 1) + "/" + fd);
        if (fn > 1) fracCands.push((fn - 1) + "/" + fd);
        if (fd > fn) fracCands.push((fd - fn) + "/" + fd);
      }
      fracCands.forEach(addRaw);
      return out;
    }
    // 中文分数：五分之三 → 三分之五 / 五分之二 ...
    var cnNums = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
    var cfm = c.match(/^([一二三四五六七八九十]+)分之([一二三四五六七八九十]+)$/);
    if (cfm) {
      var ci = cnNums.indexOf(cfm[1]), ni = cnNums.indexOf(cfm[2]);
      var unitFrac = /几分之一/.test(s);
      var partWhole = /几分之一|几分之几/.test(s);
      var fracList = [];
      if (ci > 0 && ni > 0) {
        if (ci !== ni) fracList.push([ni, ci]);
        if (ci < 10) fracList.push([ci + 1, ni]);
        if (ci > 1) fracList.push([ci - 1, ni]);
        if (ni < 10) fracList.push([ci, ni + 1]);
        if (ni > 1) fracList.push([ci, ni - 1]);
        if (ci > ni) fracList.push([ci, ci - ni]);
      }
      if (unitFrac) {
        for (var fdi = 2; fdi <= 10; fdi++) {
          if (fdi !== ci) fracList.push([fdi, 1]);
        }
      }
      for (var fi = 0; fi < fracList.length; fi++) {
        var fden = fracList[fi][0], fnum = fracList[fi][1];
        if (unitFrac && fnum !== 1) continue;
        if (partWhole && fnum >= fden) continue;
        addRaw(cnNums[fden] + "分之" + cnNums[fnum]);
      }
      return out;
    }

    // 2) 带余数除法、两个数和、算式型答案交给原有逻辑处理
    if (/^\d+……\d+$/.test(c)) return [];
    if (/^\d+(?:\.\d+)?\s*和\s*\d+(?:\.\d+)?$/.test(c)) return [];
    if (/^\d+×\d+$/.test(c)) return [];

    // 2.5) 大数的计数单位（十万/一亿等）：换成相邻数量级，避免用“万位/亿位”之类词性不符的选项
    var scaleWords = ["万", "亿", "一万", "十万", "百万", "千万", "一百万", "一千万", "一亿", "十亿", "一百亿", "一千亿"];
    var scaleVals = [10000, 100000000, 10000, 100000, 1000000, 10000000, 1000000, 10000000, 100000000, 1000000000, 10000000000, 100000000000];
    var scaleIdx = scaleWords.indexOf(c);
    if (scaleIdx >= 0) {
      var scList = [];
      for (var sci = 0; sci < scaleWords.length; sci++) {
        if (sci === scaleIdx) continue;
        scList.push({ w: scaleWords[sci], d: Math.abs(sci - scaleIdx) });
      }
      scList.sort(function (x, y) { return x.d - y.d; });
      for (var scj = 0; scj < scList.length; scj++) addRaw(scList[scj].w);
      return out;
    }

    // 3) 复合单位：1元5角、1小时30分、1个顶点、2条边 等
    var cm = c.match(/^(\d+(?:\.\d+)?)([^\d]+)(\d+(?:\.\d+)?)([^\d]+)$/);
    if (cm) {
      var ca = Number(cm[1]), cb = Number(cm[3]);
      var cda = decimalPlacesOfNumStr(cm[1]), cdb = decimalPlacesOfNumStr(cm[3]);
      var cstepA = 1 / Math.pow(10, cda), cstepB = 1 / Math.pow(10, cdb);
      var cvals = [];
      // 优先改动后一个单位（如 1元5角 → 1元4角/1元6角）
      if (cb + cstepB >= 0) cvals.push({ b: cb + cstepB });
      if (cb - cstepB >= 0) cvals.push({ b: cb - cstepB });
      if (ca + cstepA >= 1) cvals.push({ a: ca + cstepA });
      if (ca - cstepA >= 1) cvals.push({ a: ca - cstepA });
      if (cb + 2 * cstepB >= 0) cvals.push({ b: cb + 2 * cstepB });
      if (cb - 2 * cstepB >= 0) cvals.push({ b: cb - 2 * cstepB });
      // 时间复合单位：1小时30分 → 2小时 / 1小时 等，避免生成 1小时29分 这类无意义选项
      if (/小时/.test(cm[2]) && /分/.test(cm[4]) && /多长时间|经过|放映|几小时|几分钟|结束|开始/.test(s)) {
        if (ca + 1 >= 1) addRaw(cleanNumStr(ca + 1, cda) + "小时");
        if (ca - 1 >= 1) addRaw(cleanNumStr(ca - 1, cda) + "小时");
        addRaw(cleanNumStr(ca, cda) + "小时");
        return out;
      }
      for (var cvi = 0; cvi < cvals.length; cvi++) {
        var va = cvals[cvi].a == null ? ca : cvals[cvi].a;
        var vb = cvals[cvi].b == null ? cb : cvals[cvi].b;
        addRaw(cleanNumStr(va, cda) + cm[2] + cleanNumStr(vb, cdb) + cm[4]);
      }
      return out;
    }

    var style = parseSimpleNumberStyle(c);
    if (!style) return [];

    // 4) 角的度数：使用常见角度作为干扰项，而非无意义的 ±1°
    if (style.suffix === "°") {
      var angles = [30, 45, 60, 90, 120, 180, 270, 360, 15, 75, 105, 150];
      angles.sort(function (x, y) { return Math.abs(x - style.val) - Math.abs(y - style.val); });
      for (var ai = 0; ai < angles.length; ai++) {
        if (!nearNum(angles[ai], style.val)) addRaw(angles[ai] + "°");
      }
      return out;
    }

    var isEstimate = /估算|大约/.test(s);

    // 5) 算式题：按错误运算/错误运算顺序/漏一步生成
    var exprs = findMathExpressions(s);
    var matchedExpr = null;
    for (var ei = 0; ei < exprs.length; ei++) {
      if (nearNum(exprs[ei].value, style.val)) { matchedExpr = exprs[ei]; break; }
    }
    if (matchedExpr && !isEstimate) {
      var maxDec = style.dec;
      for (var ti = 0; ti < matchedExpr.tokens.length; ti++) {
        if (matchedExpr.tokens[ti].t === "num" && matchedExpr.tokens[ti].v % 1 !== 0) {
          maxDec = Math.max(maxDec, 2);
        }
      }
      var step = 1 / Math.pow(10, maxDec);
      var vals = expressionConfusions(matchedExpr, style, step, maxDec);
      for (var vi = 0; vi < vals.length; vi++) {
        var txt = formatStyledValue(style, vals[vi], maxDec);
        if (txt) addRaw(txt);
        if (out.length >= 8) break;
      }
      return out;
    }

    // 6) 估算题：按估算步长给近似值干扰项
    if (isEstimate) {
      var estStep = style.val >= 1000 ? 500 : style.val >= 200 ? 100 : style.val >= 50 ? 20 : 10;
      [style.val - estStep, style.val + estStep, style.val - estStep / 2, style.val + estStep / 2].forEach(function (v) {
        var txt = formatStyledValue(style, v, style.dec);
        if (txt) addRaw(txt);
      });
      if (out.length) return out;
    }

    // 7) 单位换算常见错误（×10 / ×100 / ×1000 / ÷10 / ×60 / ×24 等）
    function addStyledVals(vals, dec) {
      for (var i = 0; i < vals.length; i++) {
        var txt = formatStyledValue(style, vals[i], dec == null ? style.dec : dec);
        if (txt) addRaw(txt);
      }
    }
    if (/\d+(?:\.\d+)?\s*天/.test(s) && /小时/.test(style.suffix)) {
      addStyledVals([style.val - 24, style.val + 24, style.val * 2, style.val / 24]);
      if (out.length) return out;
    }
    if (/\d+(?:\.\d+)?\s*米/.test(s) && style.suffix === "厘米" && !/分米|毫米|千米/.test(s)) {
      addStyledVals([style.val / 10, style.val * 10, style.val / 100, style.val + 10, style.val - 10]);
      if (out.length) return out;
    }
    if (/\d+(?:\.\d+)?\s*千克/.test(s) && style.suffix === "克" && !/吨/.test(s)) {
      addStyledVals([style.val / 10, style.val * 10, style.val / 100, style.val + 100, style.val - 100]);
      if (out.length) return out;
    }

    // 8) 长方形/正方形：面积、周长、半周长等互混
    var rect = s.match(/长(?:是|为)?\s*(\d+(?:\.\d+)?)\s*[^。？?]{0,8}?宽(?:是|为)?\s*(\d+(?:\.\d+)?)/);
    if (!rect) rect = s.match(/宽(?:是|为)?\s*(\d+(?:\.\d+)?)\s*[^。？?]{0,8}?长(?:是|为)?\s*(\d+(?:\.\d+)?)/);
    if (rect && /长方形|面积|周长/.test(s)) {
      var ra = Number(rect[1]), rb = Number(rect[2]);
      if (ra > 0 && rb > 0) {
        var rArea = ra * rb, rPeri = 2 * (ra + rb);
        var rvals = [];
        if (nearNum(style.val, rArea)) {
          rvals = [rPeri, ra + rb, ra * 2 + rb, ra + rb * 2, rArea * 2, rArea + ra, rArea - ra];
        } else if (nearNum(style.val, rPeri)) {
          rvals = [rArea, ra + rb, ra * 2 + rb, ra + rb * 2, rPeri + 2, rPeri - 2];
        } else {
          rvals = [rArea, rPeri, ra + rb, ra * 2 + rb, ra + rb * 2];
        }
        addStyledVals(rvals);
        if (out.length) return out;
      }
    }
    var square = s.match(/正方形[^。？?]{0,12}?边长(?:是|为)?\s*(\d+(?:\.\d+)?)/);
    if (square && /面积|周长/.test(s)) {
      var sa = Number(square[1]);
      if (sa > 0) {
        var sArea = sa * sa, sPeri = 4 * sa;
        var svals = nearNum(style.val, sArea)
          ? [sPeri, sa * 2, sArea * 2, sArea + sa, sArea - sa, sa + 4]
          : [sArea, sa * 2, sArea * 2, sArea + sa, sArea - sa, sa + 4];
        addStyledVals(svals);
        if (out.length) return out;
      }
    }

    // 9) 平均数：忘记除以份数，先给“总和”这个高混淆项
    var wnums = extractNumbersFromStem(s);
    var wdec = style.dec;
    for (var wi = 0; wi < wnums.length; wi++) wdec = Math.max(wdec, decimalPlacesOfNumStr(wnums[wi].raw));
    var wvals = wnums.map(function (x) { return x.v; });
    if (/平均/.test(s) && wvals.length >= 2) {
      var sumAll = 0;
      for (var si2 = 0; si2 < wvals.length; si2++) sumAll += wvals[si2];
      addStyledVals([sumAll], wdec);
    }

    // 9.2) 钟面时间：只在 1~12 时附近取整点/半时，不拿分针数字乱组合
    if ((style.suffix === "时半" || (style.suffix === "时" && /钟面|时针|分针/.test(s))) && /几时|钟面|时针|分针/.test(s)) {
      var hvals = [style.val + 1, style.val - 1, style.val + 2, style.val - 2, style.val + 3, style.val - 3];
      for (var hvi = 0; hvi < hvals.length; hvi++) {
        var hv = hvals[hvi];
        if (hv >= 1 && hv <= 12) addRaw(hv + style.suffix);
      }
      if (out.length) return out;
    }

    // 9.3) 小数点移动：给移动方向/位数错误的数值（如 0.25 右移一位 → 0.0025/25）
    if (/小数点/.test(s) && /向右|向左/.test(s) && style.dec >= 0) {
      var dm = s.match(/(\d+(?:\.\d+)?)\s*的小数点/);
      if (dm) {
        var dorig = Number(dm[1]);
        if (isFinite(dorig) && dorig > 0) {
          var shiftKs = [-2, 2, -1, 1];
          for (var ski = 0; ski < shiftKs.length; ski++) {
            var sv = dorig * Math.pow(10, shiftKs[ski]);
            if (!isFinite(sv) || sv <= 0) continue;
            if (nearNum(sv, Number(style.numStr))) continue;
            var decNeeded = 0;
            while (decNeeded < 6 && Math.abs(Math.round(sv * Math.pow(10, decNeeded)) - sv * Math.pow(10, decNeeded)) > 1e-6) decNeeded++;
            var sdec = Math.max(style.dec, decNeeded);
            if (sv < 1 && sdec < 4) sdec = 4;
            var sfmt = (Math.round(sv * Math.pow(10, sdec)) / Math.pow(10, sdec)).toFixed(sdec).replace(/0+$/, "").replace(/\.$/, "");
            if (sfmt && Number(sfmt) > 0 && sfmt !== style.numStr) addRaw(sfmt + style.suffix);
          }
          if (out.length) return out;
        }
      }
    }

    // 9.5) 数位组成/写作：优先交换数字位置（如 527 → 257/572/275/752），避免拿单个数字当选项
    if (/由.*组成|写作(?:什么|是)?|这个数写作/.test(s) && style.dec === 0 && !style.suffix && style.numStr.length >= 3 && style.numStr.length <= 8) {
      var digs = style.numStr.split(""), perm = [];
      function addPerm(arr) {
        var t = arr.join("");
        if (t.charAt(0) === "0" || t === style.numStr) return;
        if (perm.indexOf(t) < 0) perm.push(t);
      }
      for (var di = 0; di + 1 < digs.length; di++) {
        var sw = digs.slice(); var tmp = sw[di]; sw[di] = sw[di + 1]; sw[di + 1] = tmp; addPerm(sw);
      }
      if (digs.length >= 3) {
        addPerm(digs.slice(1).concat([digs[0]]));
        addPerm([digs[digs.length - 1]].concat(digs.slice(0, digs.length - 1)));
        var sw2 = digs.slice(); var t0 = sw2[0]; sw2[0] = sw2[sw2.length - 1]; sw2[sw2.length - 1] = t0; addPerm(sw2);
        var sw3 = digs.slice(); var t1 = sw3[0]; sw3[0] = sw3[1]; sw3[1] = sw3[2]; sw3[2] = t1; addPerm(sw3);
      }
      for (var pmi = 0; pmi < perm.length; pmi++) addRaw(perm[pmi]);
      if (out.length) return out;
    }
    // 看图硬币题：不要拿面额和枚数硬凑成“7元”之类不同量纲的选项
    if (/硬币/.test(s)) return out;

    // 9.8) 时间经过（8时到11时 → 几小时）：只给小时差附近合理值，不算 8+11=19小时
    if (style.suffix === "小时" && /时.*(?:到|放学|结束|开始|经过)|从.*时/.test(s) && wvals.length === 2) {
      var hourDiff = Math.abs(wvals[0] - wvals[1]);
      if (nearNum(hourDiff, style.val)) {
        addStyledVals([style.val + 1, style.val - 1, style.val + 2, style.val - 2, Math.max(1, 12 - style.val)]);
        if (out.length) return out;
      }
    }

    // 10) 应用题数字组合：相邻两步/错误运算/漏一步
    var mode = /还剩|剩下|剩余|拿走|拿去|用去|用了|卖出|卖去|吃掉|吃了|借走|飞走|游走|下车|离开|剪去|剪掉|去掉|取出|找回/.test(s)
      ? "remain" : (/平均|每|照这样|单价|速度|买|卖|箱|盒|支|页|件|千克/.test(s) ? "rate" : "normal");
    if (wvals.length >= 2) {
      for (var i = 0; i < wvals.length && out.length < 10; i++) {
        for (var j = i + 1; j < wvals.length && out.length < 10; j++) {
          var pvals = cleanPairValues(wvals[i], wvals[j], style.val, mode);
          for (var pi = 0; pi < pvals.length; pi++) {
            var ptxt = formatStyledValue(style, pvals[pi], wdec);
            if (ptxt) addRaw(ptxt);
          }
        }
      }
      if (wvals.length >= 3) {
        var a3 = wvals[0], b3 = wvals[1], c3 = wvals[2];
        var triples = mode === "remain"
          ? [b3 + c3, a3 - (b3 + c3), a3 - b3 + c3, a3 + b3 - c3, a3 + b3 + c3]
          : [a3 + b3 + c3, a3 - b3 + c3, a3 + b3 - c3, a3 - (b3 + c3)];
        for (var t3 = 0; t3 < triples.length && out.length < 12; t3++) {
          var ttxt = formatStyledValue(style, triples[t3], wdec);
          if (ttxt) addRaw(ttxt);
        }
      }
    }
    return out;
  }

  function intToChinese(n) {
    n = Math.floor(Number(n));
    if (!isFinite(n) || n < 0 || n > 999999999) return "";
    if (n === 0) return "零";
    var cdig = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
    var cunit = ["", "十", "百", "千"];
    function sec4(x) {
      var str = "", zero = false;
      for (var pos = 3; pos >= 0; pos--) {
        var d = Math.floor(x / Math.pow(10, pos)) % 10;
        if (d === 0) { if (str) zero = true; }
        else {
          if (zero) { str += "零"; zero = false; }
          if (!(pos === 1 && d === 1 && str === "")) str += cdig[d];
          str += cunit[pos];
        }
      }
      return str;
    }
    var yi = Math.floor(n / 100000000), wan = Math.floor((n % 100000000) / 10000), ge = n % 10000;
    var res = "";
    if (yi) res += sec4(yi) + "亿";
    if (wan) {
      if (res && wan < 1000) res += "零";
      res += sec4(wan) + "万";
    } else if (res && ge) res += "零";
    if (ge) {
      if (res && ge < 1000) res += "零";
      res += sec4(ge);
    }
    return res;
  }

  function numberReadingCandidates(stem, correct) {
    var s = trim(stem), c = trim(correct), out = [];
    if (!/读作|读一读|怎么读/.test(s)) return out;
    var toks = s.match(/\d{2,8}/g) || [];
    for (var ti = 0; ti < toks.length; ti++) {
      var raw = toks[ti], n = Number(raw);
      if (!isFinite(n) || n < 10) continue;
      var vals = [];
      function pushVal(v) {
        if (!isFinite(v) || v <= 0 || v === n) return;
        if (vals.indexOf(v) < 0) vals.push(v);
      }
      var ds = raw.split("");
      // 1) 相邻数字互换/循环移位（读数位写乱）
      for (var di = 0; di + 1 < ds.length; di++) {
        var sw = ds.slice(); var t = sw[di]; sw[di] = sw[di + 1]; sw[di + 1] = t;
        if (sw[0] !== "0") pushVal(Number(sw.join("")));
      }
      if (ds.length >= 3) {
        var rot1 = ds.slice(1).concat([ds[0]]);
        if (rot1[0] !== "0") pushVal(Number(rot1.join("")));
        var rot2 = [ds[ds.length - 1]].concat(ds.slice(0, ds.length - 1));
        if (rot2[0] !== "0") pushVal(Number(rot2.join("")));
      }
      // 2) 添/去一个 0：百位、十位、个位混淆
      pushVal(n * 10);
      if (n % 10 === 0) pushVal(n / 10);
      if (raw.length <= 4) {
        pushVal(n - 10); pushVal(n + 10);
        pushVal(n - 100); pushVal(n + 100);
      }
      pushVal(n - 1); pushVal(n + 1);
      for (var vi = 0; vi < vals.length; vi++) {
        var word = intToChinese(vals[vi]);
        if (!word || word === c || out.indexOf(word) >= 0) continue;
        if (Math.abs(word.length - c.length) > 2) continue;
        out.push(word);
      }
    }
    return out;
  }

  function mathTextConfusionCandidates(stem, correct, topic) {
    var s = trim(stem), c = trim(correct), out = [], used = {};
    used[c] = 1;
    function addList(list) {
      for (var i = 0; i < list.length; i++) {
        var t = list[i];
        if (!t || used[t]) continue;
        used[t] = 1;
        out.push(t);
      }
    }
    if (!c || /\d/.test(c)) return [];
    if (/角$/.test(c) && /角/.test(s)) {
      addList(["锐角", "直角", "钝角", "平角", "周角", "优角", "劣角", "零角", "负角"]);
    }
    if (/(面|边)$/.test(c) && /(左|右|前|后|上|下)(面|边)/.test(s)) {
      addList(["前面", "后面", "左边", "右边", "上面", "下面", "中间"]);
    }
    if (/位$/.test(c) && /什么位|哪位|数位|第几位/.test(s)) {
      var pvList = ["个位", "十位", "百位", "千位", "万位", "十万位", "百万位", "千万位", "亿位", "十亿位", "百亿位", "千亿位"];
      var pvIdx = pvList.indexOf(c);
      if (pvIdx < 0) pvIdx = 0;
      var pvOrder = [];
      for (var pvi = 0; pvi < pvList.length; pvi++) {
        if (s.indexOf(pvList[pvi]) >= 0) continue;
        pvOrder.push({ t: pvList[pvi], d: Math.abs(pvi - pvIdx) });
      }
      pvOrder.sort(function (a, b) { return a.d - b.d; });
      for (var pvj = 0; pvj < pvOrder.length; pvj++) addList([pvOrder[pvj].t]);
    }
    if (/^(时针|分针|秒针)$/.test(c)) {
      addList(["时针", "分针", "秒针", "数字", "表盘"]);
    }
    if (/绳子/.test(s) && /哪条最长|哪条最短/.test(s)) {
      addList(["红绳", "黄绳", "蓝绳", "绿绳", "白绳", "紫绳", "黑绳", "一样长"]);
    }
    if (/圆形|球/.test(s)) {
      addList(["圆形", "皮球", "三角形", "正方形", "长方形", "铅笔", "橡皮", "尺子", "书包", "椅子"]);
    }
    if (/^[○△□☆◇▽]$/.test(c)) {
      addList(["○", "△", "□", "☆", "◇", "▽", "◯", "▲", "●", "■", "★"]);
    }
    if (/谁|哪只|哪位/.test(s) && /^[\u4e00-\u9fff]{2,3}$/.test(c) && !/一样|不能|无法|不知|谁/.test(c)) {
      addList(["小丽", "小芳", "小亮", "小美", "小军", "小强", "安安", "恩恩", "小华", "小刚", "小明", "小红", "小鹿", "小兔", "小猴", "小狗"]);
    }
    if (/（\s*）|\(\s*\)/.test(s) || /大约|约是|长约|高约|重约/.test(s)) {
      addList(["毫米", "厘米", "分米", "米", "千米", "克", "千克", "吨", "元", "角", "分", "时", "分钟", "秒", "天", "月", "年", "平方米", "平方分米", "平方厘米", "公顷", "平方千米"]);
    }
    if (/图形|形状/.test(s)) {
      addList(["三角形", "正方形", "长方形", "圆形", "平行四边形", "梯形", "五边形", "六边形", "线段", "角"]);
    }
    if (/现象|平移|旋转/.test(s)) {
      addList(["平移", "旋转", "对称", "放大", "缩小", "翻转", "平移现象", "旋转现象"]);
    }
    if (/读作|怎么读|读一读/.test(s)) {
      var readCands = numberReadingCandidates(s, c);
      for (var rci = 0; rci < readCands.length; rci++) addList([readCands[rci]]);
    }
    return out;
  }

  function acceptMathCandidate(t, correct, constraint, isSumPair, sumTarget, isFractionCompare, allowed) {
    t = trim(t);
    if (!t || t === trim(correct)) return false;
    var c = trim(correct);
    if (/^[<>=+]$/.test(c)) return /^[<>=+]$/.test(t);
    if (t === "对" || t === "错") return false;
    if (isFractionCompare && !(/^\d+\/\d+$/.test(t) || t === "一样大" || t === "无法比较" || t === "不能比较")) return false;
    if (/^\d+(?:\.\d+)?小时\d+(?:\.\d+)?分$/.test(c) && /^\d+(?:\.\d+)?小时$/.test(t)) {
      if (constraint) {
        var th = parseNumberText(t);
        if (th == null || !constraint(th)) return false;
      }
      return true;
    }
    var cn = (c.match(/\d+(?:\.\d+)?/g) || []).length;
    var tn = (t.match(/\d+(?:\.\d+)?/g) || []).length;
    if (cn > 0 && tn !== cn) return false;
    if (cn === 0 && /^\d/.test(t)) return false;
    if (tn > 0) {
      var n = parseNumberText(t.replace(/^第/, ""));
      if (n == null) return false;
      if (constraint && !constraint(n)) return false;
      if (isSumPair && pairSum(c) != null) {
        var s = pairSum(t);
        if (s != null && nearNum(s, sumTarget)) return false;
      }
      if (allowed && allowed.length >= 2) {
        var okAllowed = false;
        for (var i = 0; i < allowed.length; i++) if (nearNum(n, allowed[i])) { okAllowed = true; break; }
        if (!okAllowed) return false;
      }
    }
    return true;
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

    var cHasDigit = /\d/.test(c);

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
    var allowedNums = stemAllowedNumbers(stemText);

    // v2.47：先补充高混淆干扰项（错误运算/运算顺序错/漏一步等）
    if (!exprCand.length && !isSymbol && !isFractionCompare) {
      var confList = mathConfusionCandidates(stemText, c, topic, grade);
      if (!cHasDigit) {
        var tcList = mathTextConfusionCandidates(stemText, c, topic);
        for (var tci = 0; tci < tcList.length; tci++) confList.push(tcList[tci]);
      }
      for (var ci = 0; ci < confList.length && out.length < count; ci++) {
        if (acceptMathCandidate(confList[ci], c, constraint, isSumPair, sumTarget, isFractionCompare, allowedNums)) {
          addCandidate(out, seenSet, confList[ci]);
        }
      }
    }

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

    // 2) 同主题题库选项池（纯文字答案不走题库池，避免拉入“翻转/越短”等跨类词）
    if (out.length < count && cHasDigit) {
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

    // 3) 专门兜底池（仅数字题使用；纯文字题走类别候选 + 通用补位）
    if (out.length < count && cHasDigit) {
      fallbackMathText(stemText, c, topic).forEach(function (t) {
        if (out.length >= count) return;
        if (!acceptMathCandidate(t, c, constraint, isSumPair, sumTarget, isFractionCompare, allowedNums)) return;
        addCandidate(out, seenSet, t);
      });
    }

    // 4) 仍不足：允许扩大题库池（去掉形状限制）补足，但仍需保持题型/量纲一致；纯文字答案不扩题库池
    if (out.length < count && cHasDigit) {
      var poolAll = buildPool(window.MATH_QUESTIONS, mathPoolCache, topic, grade);
      var relaxed = pickFromPool(poolAll, c, seenSet, topic, grade, count - out.length, function (t) {
        if (!acceptMathCandidate(t, c, constraint, isSumPair, sumTarget, isFractionCompare, allowedNums)) return false;
        return true;
      }, stemText);
      relaxed.forEach(function (t) { if (out.length < count) addCandidate(out, seenSet, t); });
    }

    // 5) 最后兜底：绝不重复本轮已出现过的错误项；数字受限题用“无法比较/不能确定”等补位，文字题用通用说法补位
    if (out.length < count && allowedNums && allowedNums.length >= 2) {
      ["无法比较", "不能确定", "以上都不对", "无法判断"].forEach(function (t) {
        if (out.length < count) addCandidate(out, seenSet, t);
      });
    }
    if (out.length < count && !cHasDigit) {
      ["无法确定", "以上都不对", "不一定", "不能确定"].forEach(function (t) {
        if (out.length < count) addCandidate(out, seenSet, t);
      });
    }
    return out.slice(0, count);
  };

  // 首轮选项增强：在保留原题好干扰项的基础上，追加 1 个高混淆干扰项（默认 5 项）
  QO.enrichMath = function (correct, options, stem, topic, grade, target) {
    target = target || 5;
    var c = trim(correct);
    var list = [], seen = {};
    (options || []).forEach(function (o) {
      var t = trim(o);
      if (!t || seen[t]) return;
      seen[t] = 1;
      list.push(t);
    });
    if (!c) return list;
    if (!seen[c]) { list.unshift(c); seen[c] = 1; }
    // 判断题、符号题、对/错题保持原样；选项已足够也不动
    if (list.length <= 2 || list.length >= target) return list;
    if (c === "对" || c === "错" || /^[<>=+]$/.test(c)) return list;
    var stemText = trim(stem || "");
    if (/\d+\/\d+/.test(c) && /哪个大|哪个分数更大|哪个分数更|比一比/.test(stemText)) return list;
    var allowedNums = stemAllowedNumbers(stemText);
    if (allowedNums && allowedNums.length >= 2) return list;
    var constr = getStemConstraint(stemText, c);
    var isSumPair = /加起来等于(\d+)/.test(stemText) && pairSum(c) != null;
    var sumTarget = isSumPair ? Number(stemText.match(/加起来等于(\d+)/)[1]) : null;
    var isFractionCompare = /\d+\/\d+/.test(c) && /哪个大|哪个分数更大|哪个分数更|比一比/.test(stemText);
    var isExprCompare = /得数最大|结果最大|积最大|和最大|得数最小|结果最小|积最小|和最小/.test(stemText);
    var cands = [];
    if (isExprCompare) {
      cands = expressionCandidates(stemText, c, seenMap(list));
    } else if (!isFractionCompare) {
      cands = mathConfusionCandidates(stemText, c, topic, grade);
      if (!/\d/.test(c)) {
        var textCands = mathTextConfusionCandidates(stemText, c, topic);
        for (var tci = 0; tci < textCands.length; tci++) cands.push(textCands[tci]);
      }
    }
    for (var i = 0; i < cands.length && list.length < target; i++) {
      var t = trim(cands[i]);
      if (!t || seen[t] || t === c) continue;
      if (isExprCompare) {
        if (/^[<>=+]/.test(t) || t === "对" || t === "错") continue;
      } else if (!acceptMathCandidate(t, c, constr, isSumPair, sumTarget, isFractionCompare, allowedNums)) {
        continue;
      }
      seen[t] = 1;
      list.push(t);
    }
    // 看图硬币题、纯文字且没有同类高混淆候选的题：宁可保持 4 项，也不塞无关选项
    if (/硬币/.test(stemText)) return list;
    if (!/\d/.test(c) && cands.length === 0) return list;
    // 仍不足：数字答案走同一套题库池/变体兜底（现有选项视为已用，不会重复）
    if (list.length < target && /\d/.test(c)) {
      var more = QO.freshMath(c, list, seenMap(list), topic, grade, target - list.length, stemText);
      for (var j = 0; j < more.length && list.length < target; j++) {
        var m = trim(more[j]);
        if (!m || seen[m]) continue;
        if (!isExprCompare) {
          var candOk = acceptMathCandidate(m, c, constr, isSumPair, sumTarget, isFractionCompare, allowedNums);
          if (!candOk && /^\d+(?:\.\d+)?小时$/.test(m) && /^\d+(?:\.\d+)?小时\d+(?:\.\d+)?分$/.test(c)) {
            if (!constr) candOk = true;
            else {
              var tmN = parseNumberText(m);
              candOk = tmN != null && constr(tmN);
            }
          }
          if (!candOk) continue;
        }
        seen[m] = 1;
        list.push(m);
      }
    }
    return list;
  };

  QO.mathConfusionCandidates = function (stem, correct, topic, grade) {
    return mathConfusionCandidates(stem, correct, topic, grade);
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

  function pinyinParts(py) {
    var base = stripTone(trim(py).toLowerCase());
    var inis = ["zh", "ch", "sh", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "r", "z", "c", "s", "y", "w"];
    var ini = "";
    for (var i = 0; i < inis.length; i++) {
      if (base.indexOf(inis[i]) === 0) { ini = inis[i]; break; }
    }
    var fin = base.slice(ini.length);
    // 前后鼻音/复韵母近音归并，作为次级混淆
    var nearFin = { "an": "ang", "ang": "an", "en": "eng", "eng": "en", "in": "ing", "ing": "in", "un": "ong", "ong": "un", "ie": "ei", "ei": "ie", "ui": "iu", "iu": "ui" };
    return { base: base, ini: ini, fin: fin, nearFin: nearFin[fin] || "" };
  }

  QO.freshPinyin = function (correctPy, seen, count) {
    count = count || 3;
    var c = trim(correctPy);
    var seenSet = seenMap(seen);
    seenSet[c] = 1;
    var all = pinyinIndexList();
    var cp = pinyinParts(c);
    var sameBase = [], nearFinal = [], sameFinal = [], sameInitial = [], rest = [];
    all.forEach(function (p) {
      if (!p || p === c || seenSet[p]) return;
      var pp = pinyinParts(p);
      if (pp.base === cp.base) sameBase.push(p);
      else if (pp.fin === cp.fin) sameFinal.push(p);
      else if (cp.nearFin && pp.fin === cp.nearFin) nearFinal.push(p);
      else if (cp.ini && pp.ini === cp.ini) sameInitial.push(p);
      else rest.push(p);
    });
    sameBase = shuffle(sameBase);
    sameFinal = shuffle(sameFinal);
    nearFinal = shuffle(nearFinal);
    sameInitial = shuffle(sameInitial);
    rest = shuffle(rest);
    var out = [];
    // 第一层：同音节不同声调（如 qīng/qíng/qǐng/qìng）——最像、最容易听错
    sameBase.forEach(function (p) { if (out.length < count) addCandidate(out, seenSet, p); });
    // 第二层：同韵母/近韵母（an/ang、in/ing 等）
    nearFinal.forEach(function (p) { if (out.length < count) addCandidate(out, seenSet, p); });
    sameFinal.forEach(function (p) { if (out.length < count) addCandidate(out, seenSet, p); });
    // 第三层：同声母
    sameInitial.forEach(function (p) { if (out.length < count) addCandidate(out, seenSet, p); });
    rest.forEach(function (p) { if (out.length < count) addCandidate(out, seenSet, p); });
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
