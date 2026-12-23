/* =========================================================
   数学「同题型变体」生成引擎
   用途：小朋友某题答错过、后来答对之后，插入一道"相同逻辑、换名字/换场景/换数字"的题，
        答对这道才可以进入下一类型；变体题再答错又答对，则继续出同题型变体，循环巩固。
   题目结构与 MATH_QUESTIONS 完全一致：stem/options/explain 为逐字 [字,拼音] 数组。
   ========================================================= */
(function () {
  "use strict";

  var BANK = window.MATH_QUESTIONS || [];
  var NAMES = ["小明", "小红", "小华", "小丽", "小刚", "小芳", "小亮", "小美", "小军", "小强", "安安", "恩恩"];
  var PRONOUN = {
    "小明": "他", "小华": "他", "小刚": "他", "小亮": "他", "小军": "他", "小强": "他", "安安": "他",
    "小红": "她", "小丽": "她", "小芳": "她", "小美": "她", "恩恩": "她"
  };
  var ANIMALS = ["小猫", "小狗", "小兔", "小猴", "小鸭", "小熊", "小羊", "小猪"];
  var recent = [];      // 最近生成的变体题干，避免连续重复
  var seq = 0;          // 生成序号，保证 id 唯一

  // ---------- 基础工具 ----------
  function stemText(q) { return (q.stem || []).map(function (x) { return x[0]; }).join(""); }
  function optText(o) { return (o || []).map(function (x) { return x[0]; }).join(""); }
  function toSegs(text) {
    var out = [];
    var pyMap = window.WORD_PINYIN || {};
    for (var i = 0; i < String(text).length; i++) {
      var ch = String(text)[i];
      out.push([ch, pyMap[ch] || null]);
    }
    return out;
  }
  function ansNum(q) {
    var m = String(q.answer == null ? "" : q.answer).match(/\d+/);
    return m ? parseInt(m[0], 10) : null;
  }
  function numsIn(t) {
    var m = t.match(/\d+/g) || [];
    return m.map(function (x) { return parseInt(x, 10); });
  }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(arr, k) { return arr[(k % arr.length + arr.length) % arr.length]; }
  function pickOther(arr, cur, k) {
    var a = arr.filter(function (x) { return x !== cur; });
    return a[(k + rnd(a.length)) % a.length];
  }
  function randInt(a, b) { return a + rnd(b - a + 1); }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // 生成 4 个选项：正确答案 + 3 个相邻干扰项；返回 { options, answer }
  function buildNumOptions(ans, unit) {
    var vals = [ans];
    var cand = shuffle([ans - 1, ans + 1, ans - 2, ans + 2, ans + 3, ans - 3]);
    for (var i = 0; i < cand.length && vals.length < 4; i++) {
      if (cand[i] >= 1 && vals.indexOf(cand[i]) < 0) vals.push(cand[i]);
    }
    var extra = ans + 4;
    while (vals.length < 4) { if (vals.indexOf(extra) < 0) vals.push(extra); extra++; }
    return {
      options: shuffle(vals).map(function (v) { return toSegs(v + unit); }),
      answer: ans + unit
    };
  }
  function makeQ(src, key, stem, calc, explain) {
    var o = buildNumOptions(calc.ans, calc.unit);
    seq++;
    return {
      id: "vr-" + key + "-" + seq + "-" + rnd(100000),
      grade: src.grade,
      topic: src.topic,
      type: "choice",
      stem: toSegs(stem),
      options: o.options,
      answer: o.answer,
      explain: toSegs(explain),
      __isVariant: true,
      __pattern: key,
      __fromId: src.id
    };
  }
  function nameAndPron(k) { var n = pick(NAMES, k + rnd(NAMES.length)); return { name: n, pron: PRONOUN[n] || "他" }; }

  // ---------- 题型模板 ----------
  // match 返回参数对象（并用原题答案校验，确保题型判断正确）；gen 生成变体题
  var TEMPLATES = [
    // 「小猫排第2，它前面有几个人」/「小明排第9，他前面有几人」/「考试第12名，前面有几人」
    {
      key: "rank-front",
      match: function (t, q, a) {
        if (!/前面(还有|有)几|前边(还有|有)几/.test(t)) return null;
        if (/从前面数|从前往后数|从左(边)?数|从右(边)?数/.test(t)) return null;
        var m = t.match(/第(\d+)/);
        if (!m) return null;
        var n = parseInt(m[1], 10);
        return (a !== null && a === n - 1) ? { n: n } : null;
      },
      gen: function (p, k, src) {
        var n = randInt(2, 15); if (n === p.n) n = n < 15 ? n + 1 : n - 1;
        var np = nameAndPron(k);
        var animal = pickOther(ANIMALS, "", k + rnd(ANIMALS.length));
        var scenes = [
          { s: "小朋友排队，" + np.name + "排第" + n + "，" + np.pron + "前面有几人？", u: "人" },
          { s: "跑步比赛，" + np.name + "得了第" + n + "名，" + np.pron + "前面有几人？", u: "人" },
          { s: "今天考试，你考了第" + n + "名，你前面还有几个人？", u: "人" },
          { s: "公交车上，" + np.name + "排第" + n + "个，" + np.pron + "前面有几人？", u: "人" },
          { s: "小动物排队，" + animal + "排第" + n + "，它前面有几只小动物？", u: "只" },
          { s: "同学们从1开始报数，报到第" + n + "个是" + np.name + "，" + np.name + "前面有几人？", u: "人" },
          { s: "排队买票，" + np.name + "排在第" + n + "个，" + np.pron + "前面有几个人？", u: "人" },
          { s: "跳绳比赛，" + np.name + "得了第" + n + "名，" + np.pron + "前面有几人？", u: "人" }
        ];
        var sc = pick(scenes, k + rnd(scenes.length));
        return makeQ(src, "rank-front", sc.s, { ans: n - 1, unit: sc.u },
          "想一想：排第几，前面的人数就比名次少1；用名次减去1，再数一数吧。");
      }
    },
    // 「排第5，后面还有4人，这一队一共有几人」
    {
      key: "rank-back-total",
      match: function (t, q, a) {
        var m = t.match(/第(\d+)/), m2 = t.match(/后面(还)?有(\d+)/);
        if (!m || !m2 || !/一共/.test(t)) return null;
        var n = parseInt(m[1], 10), b = parseInt(m2[2], 10);
        return (a !== null && a === n + b) ? { n: n, b: b } : null;
      },
      gen: function (p, k, src) {
        var n = randInt(2, 9), b = randInt(1, 9);
        if (n === p.n && b === p.b) b = b < 9 ? b + 1 : b - 1;
        var np = nameAndPron(k);
        var scenes = [
          "队伍里" + np.name + "排第" + n + "，" + np.pron + "后面还有" + b + "人，这一队一共有几人？",
          "小朋友排队，" + np.name + "排第" + n + "，" + np.pron + "后面有" + b + "人，一共有几人？",
          "排队做操，" + np.name + "排在第" + n + "个，" + np.pron + "后面还有" + b + "个小朋友，一共有几个小朋友？",
          "小动物排成一队，" + pick(ANIMALS, k) + "排第" + n + "，它后面还有" + b + "只，这一队一共有几只？"
        ];
        return makeQ(src, "rank-back-total", pick(scenes, k + rnd(scenes.length)),
          { ans: n + b, unit: "人" }, "想一想：排第几，就把他自己和后面的人合起来，用加法算一算。");
      }
    },
    // 「前面有3人，后面有2人，一共有几人」
    {
      key: "front-back-total",
      match: function (t, q, a) {
        var m = t.match(/前面有(\d+)/), m2 = t.match(/后面有(\d+)/);
        if (!m || !m2 || !/一共/.test(t)) return null;
        var x = parseInt(m[1], 10), y = parseInt(m2[1], 10);
        return (a !== null && a === x + y + 1) ? { x: x, y: y } : null;
      },
      gen: function (p, k, src) {
        var x = randInt(1, 8), y = randInt(1, 8);
        if (x === p.x && y === p.y) x = x < 8 ? x + 1 : x - 1;
        var np = nameAndPron(k);
        var scenes = [
          "排队时，" + np.name + "前面有" + x + "人，后面有" + y + "人，一共有几人？",
          "一队小朋友，" + np.name + "前面有" + x + "人，后面有" + y + "人，这一队一共有几人？",
          "排队领书，" + np.name + "前面有" + x + "个小朋友，后面有" + y + "个小朋友，一共有几个小朋友？"
        ];
        return makeQ(src, "front-back-total", pick(scenes, k + rnd(scenes.length)),
          { ans: x + y + 1, unit: "人" },
          "想一想：前面的人加后面的人，别忘了再把中间这位小朋友自己也算上。");
      }
    },
    // 「小明排第1，小红排第5，他们之间有几人」
    {
      key: "between",
      match: function (t, q, a) {
        if (!/之间/.test(t)) return null;
        var all = t.match(/第(\d+)/g);
        if (!all || all.length < 2) return null;
        var x = parseInt(all[0].replace("第", ""), 10), y = parseInt(all[1].replace("第", ""), 10);
        if (y <= x) return null;
        return (a !== null && a === y - x - 1) ? { x: x, y: y } : null;
      },
      gen: function (p, k, src) {
        var x = randInt(1, 7), y = x + randInt(2, 7);
        if (x === p.x && y === p.y) y++;
        var n1 = pick(NAMES, k), n2 = pickOther(NAMES, n1, k + 3);
        var scenes = [
          "一队小朋友，" + n1 + "排第" + x + "，" + n2 + "排第" + y + "，他们之间有几人？",
          "小动物排成一队，" + pick(ANIMALS, k) + "排第" + x + "，" + pickOther(ANIMALS, "", k + 3) + "排第" + y + "，它们之间有几只？"
        ];
        return makeQ(src, "between", pick(scenes, k + rnd(scenes.length)),
          { ans: y - x - 1, unit: "人" },
          "想一想：两个名次中间的人数，用大的名次减小的名次，再减去1。");
      }
    },
    // 「有9条鱼，捞走4条，还剩几条」等减法应用题
    {
      key: "sub-left",
      match: function (t, q, a) {
        if (!/还剩|剩下|还有几/.test(t) || /又(买|来|放|飞|开|做|添)/.test(t)) return null;
        var ns = numsIn(t);
        if (ns.length < 2) return null;
        return (a !== null && a === ns[0] - ns[1] && a > 0) ? { a: ns[0], b: ns[1] } : null;
      },
      gen: function (p, k, src) {
        var b = randInt(1, 9), a = b + randInt(1, 12);
        if (a === p.a && b === p.b) a++;
        var np = nameAndPron(k);
        var scenes = [
          { s: "鱼缸里有" + a + "条鱼，捞走" + b + "条，还剩几条？", u: "条" },
          { s: "树上有" + a + "只小鸟，飞走了" + b + "只，还剩几只？", u: "只" },
          { s: np.name + "有" + a + "支铅笔，送给同学" + b + "支，自己还剩几支？", u: "支" },
          { s: "停车场有" + a + "辆车，开走" + b + "辆，还剩几辆？", u: "辆" },
          { s: "篮子里有" + a + "个苹果，吃掉" + b + "个，还剩几个？", u: "个" },
          { s: "书架上有" + a + "本书，借走" + b + "本，还剩几本？", u: "本" }
        ];
        var sc = pick(scenes, k + rnd(scenes.length));
        return makeQ(src, "sub-left", sc.s, { ans: a - b, unit: sc.u },
          "想一想：从原来的总数里去掉拿走的部分，用减法算一算。");
      }
    },
    // 「有3只蝴蝶，又飞来4只，一共几只」等加法应用题
    {
      key: "add-total",
      match: function (t, q, a) {
        if (!/一共/.test(t) || /还剩|剩下/.test(t)) return null;
        var ns = numsIn(t);
        if (ns.length !== 2) return null;
        return (a !== null && a === ns[0] + ns[1]) ? { a: ns[0], b: ns[1] } : null;
      },
      gen: function (p, k, src) {
        var a = randInt(2, 20), b = randInt(1, 12);
        if (a === p.a && b === p.b) a++;
        var np = nameAndPron(k);
        var scenes = [
          { s: "花园里有" + a + "只蝴蝶，又飞来" + b + "只，一共几只？", u: "只" },
          { s: "妈妈买了" + a + "个苹果，爸爸又买了" + b + "个，一共有几个？", u: "个" },
          { s: np.name + "上午做" + a + "道题，下午做" + b + "道题，一共做几道？", u: "道" },
          { s: "盒子里有" + a + "块饼干，妈妈又放进去" + b + "块，现在有几块？", u: "块" },
          { s: "池塘里有" + a + "只鸭子，又游来" + b + "只，一共有几只？", u: "只" }
        ];
        var sc = pick(scenes, k + rnd(scenes.length));
        return makeQ(src, "add-total", sc.s, { ans: a + b, unit: sc.u },
          "想一想：把原来的和又来的合在一起，用加法算一算。");
      }
    },
    // 「每盒5支，买3盒，一共几支」等乘法应用题
    {
      key: "mul-total",
      match: function (t, q, a) {
        if (!/每/.test(t)) return null;
        var ns = numsIn(t);
        if (ns.length < 2) return null;
        return (a !== null && a === ns[0] * ns[1]) ? { a: ns[0], b: ns[1] } : null;
      },
      gen: function (p, k, src) {
        var a = randInt(2, 9), b = randInt(2, 9);
        if (a === p.a && b === p.b) a = a < 9 ? a + 1 : a - 1;
        var scenes = [
          { s: "每盒铅笔有" + a + "支，老师买了" + b + "盒，一共有几支铅笔？", u: "支" },
          { s: "教室里有" + b + "排桌子，每排" + a + "张，一共有多少张桌子？", u: "张" },
          { s: "每个袋子装" + a + "个苹果，装了" + b + "袋，一共有几个苹果？", u: "个" },
          { s: "每只小猴分" + a + "个桃子，有" + b + "只小猴，一共需要几个桃子？", u: "个" }
        ];
        var sc = pick(scenes, k + rnd(scenes.length));
        return makeQ(src, "mul-total", sc.s, { ans: a * b, unit: sc.u },
          "想一想：求几个相同加数的和，用乘法算一算。");
      }
    },
    // 「12个桃子平均分给3只小猴，每只分几个」
    {
      key: "div-share",
      match: function (t, q, a) {
        if (!/平均分/.test(t)) return null;
        var ns = numsIn(t);
        if (ns.length < 2 || !ns[1]) return null;
        return (a !== null && ns[0] % ns[1] === 0 && a === ns[0] / ns[1]) ? { a: ns[0], b: ns[1] } : null;
      },
      gen: function (p, k, src) {
        var b = randInt(2, 9), c = randInt(2, 9), a = b * c;
        if (a === p.a && b === p.b) c = c < 9 ? c + 1 : c - 1, a = b * c;
        var scenes = [
          { s: "有" + a + "个桃子，平均分给" + b + "只小猴，每只小猴分几个？", u: "个" },
          { s: "把" + a + "块饼干平均分给" + b + "个小朋友，每人分几块？", u: "块" },
          { s: "有" + a + "支铅笔，平均装进" + b + "个盒子，每盒装几支？", u: "支" }
        ];
        var sc = pick(scenes, k + rnd(scenes.length));
        return makeQ(src, "div-share", sc.s, { ans: c, unit: sc.u },
          "想一想：平均分就是每份一样多，用总数除以份数算一算。");
      }
    },
    // 「计算：12+8-6=？」「口算：30×3=？」
    {
      key: "compute",
      match: function (t, q, a) {
        var m = t.match(/(\d+)\s*([+\-×÷*\/])\s*(\d+)/);
        if (!m || !/计算|口算|等于|=/.test(t)) return null;
        var x = parseInt(m[1], 10), y = parseInt(m[3], 10), op = m[2];
        var v = op === "+" ? x + y : (op === "-" ? x - y : (op === "×" || op === "*" ? x * y : (y ? Math.floor(x / y) : -1)));
        return (a !== null && a === v) ? { x: x, y: y, op: op } : null;
      },
      gen: function (p, k, src) {
        var x, y, ans;
        if (p.op === "+") { x = randInt(3, 60); y = randInt(2, 40); ans = x + y; }
        else if (p.op === "-") { y = randInt(2, 30); x = y + randInt(1, 40); ans = x - y; }
        else if (p.op === "×" || p.op === "*") { x = randInt(2, 30); y = randInt(2, 9); ans = x * y; }
        else { y = randInt(2, 9); ans = randInt(2, 9); x = y * ans; }
        var op = (p.op === "*" ? "×" : (p.op === "/" ? "÷" : p.op));
        return makeQ(src, "compute", "计算：" + x + op + y + "=？", { ans: ans, unit: "" },
          "想一想：先看清运算符号，再按运算顺序算一算。");
      }
    },
    // 「男生22人，女生20人，男生比女生多几人」（比多比少 / 相差）
    {
      key: "compare-more",
      match: function (t, q, a) {
        if (!/比/.test(t) || !/多几|少几|相差|多多少|少多少/.test(t)) return null;
        var ns = numsIn(t);
        if (ns.length !== 2) return null;
        var d = Math.abs(ns[0] - ns[1]);
        return (a !== null && a === d && d > 0) ? { a: ns[0], b: ns[1] } : null;
      },
      gen: function (p, k, src) {
        var b = randInt(3, 40), d = randInt(1, 12), a = b + d;
        if (a === p.a && b === p.b) d++;
        var scenes = [
          "班里有男生" + a + "人，女生" + b + "人，男生比女生多几人？",
          "果园里有苹果树" + a + "棵，梨树" + b + "棵，梨树比苹果树少几棵？",
          npSafe(k) + "有" + a + "张贴纸，" + pickOther(NAMES, npSafe(k), k + 4) + "有" + b + "张，两人相差几张？"
        ];
        return makeQ(src, "compare-more", pick(scenes, k + rnd(scenes.length)),
          { ans: d, unit: "人" }, "想一想：求相差多少，用大的数减小的数。");
      }
    }
  ];
  function npSafe(k) { return pick(NAMES, k); }

  // ---------- 兜底：从题库找「同章节 + 骨架最像」的真实题 ----------
  function skeleton(t) { return t.replace(/\d+/g, "#"); }
  function charSet(t) {
    var s = {};
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (/[\u4e00-\u9fff]/.test(c)) s[c] = 1;
    }
    return s;
  }
  function jaccard(a, b) {
    var ka = Object.keys(a), kb = Object.keys(b), inter = 0;
    ka.forEach(function (k) { if (b[k]) inter++; });
    var uni = ka.length + kb.length - inter;
    return uni ? inter / uni : 0;
  }
  function similar(src, opts) {
    var t = stemText(src), sk = skeleton(t), cs = charSet(t), a = ansNum(src);
    var pool = BANK.filter(function (q) {
      return q.topic === src.topic && q.id !== src.__fromId && q.id !== src.id && stemText(q) !== t;
    });
    if (!pool.length) pool = BANK.filter(function (q) { return q.grade === src.grade && stemText(q) !== t; });
    if (!pool.length) return null;
    var used = (opts && opts.used) || {};
    // 优先排除本次练习已出现 / 最近刚出过的题；若全都排除了就退回原池，保证一定有一道题
    var free = pool.filter(function (q) {
      var qt = stemText(q);
      return !used[qt] && recent.indexOf(qt) < 0;
    });
    if (free.length) pool = free;
    var best = null, bestScore = -Infinity;
    pool.forEach(function (q) {
      var qt = stemText(q), score = 0;
      if (skeleton(qt) === sk) score += 100;
      score += jaccard(cs, charSet(qt)) * 30;
      if (a !== null && ansNum(q) !== a) score += 6;
      if (used[qt] || recent.indexOf(qt) >= 0) score -= 8;
      if (qt.indexOf("图") >= 0 || q.type === "image") score -= 10; // 图片题不好当文字变体
      score += Math.random() * 2;
      if (score > bestScore) { bestScore = score; best = q; }
    });
    if (!best) return null;
    seq++;
    var c = {
      id: "vr-bank-" + best.id + "-" + seq,
      grade: best.grade, topic: best.topic, type: best.type,
      stem: best.stem, options: best.options, answer: best.answer,
      explain: best.explain, image: best.image,
      __isVariant: true, __pattern: "bank", __fromId: src.id
    };
    return c;
  }

  // ---------- 对外接口 ----------
  // opts: { used: {题干文本:true}, seed: 数字 }
  function make(src, opts) {
    if (!src) return null;
    var t = stemText(src), a = ansNum(src), used = (opts && opts.used) || {}, seed = (opts && opts.seed) || 0;
    var q = null;
    for (var i = 0; i < TEMPLATES.length && !q; i++) {
      var T = TEMPLATES[i], p = null;
      try { p = T.match(t, src, a); } catch (e) { p = null; }
      if (!p) continue;
      for (var k = 0; k < 16; k++) {
        var cand = null;
        try { cand = T.gen(p, seed + k, src); } catch (e) { cand = null; }
        if (!cand) continue;
        var ct = stemText(cand);
        if (ct === t || used[ct] || recent.indexOf(ct) >= 0) continue;
        // 生成结果自检：答案必须出现在选项里
        var ok = (cand.options || []).some(function (o) { return optText(o) === cand.answer; });
        if (!ok) continue;
        q = cand;
        break;
      }
    }
    if (!q) q = similar(src, opts);
    if (!q) q = similar(src, {}); // 极端情况下放宽去重，保证巩固题一定出得来
    if (q) {
      recent.push(stemText(q));
      if (recent.length > 40) recent.shift();
    }
    return q;
  }

  window.MathVariants = { make: make, stemText: stemText };
})();
