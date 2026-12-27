/* =========================================================
   识字冒险岛（v2.38.0）
   一年级语文游戏化学习：关卡地图 / 听音找字 / 摘果子填字 / 组词选择
   独立进度：星星、贴纸、错字复习队列；不消耗游戏视频奖励时长
   ========================================================= */
(function () {
  "use strict";

  var KEY = "shizi_adventure_v1";
  var BASE_COUNT = 6;
  var MAX_LEVEL = 30;
  var ISLANDS = [
    {
      id: "island1", icon: "🏝️", name: "启蒙岛", sub: "一年级上册 · 1～10 关", start: 1, end: 10,
      stickers: [
        { id: "s1", icon: "🐣", name: "破壳小鸡", need: 5 },
        { id: "s2", icon: "🐟", name: "泡泡小鱼", need: 12 },
        { id: "s3", icon: "🦋", name: "花间蝴蝶", need: 20 },
        { id: "s4", icon: "🌈", name: "彩虹桥", need: 28 }
      ]
    },
    {
      id: "island2", icon: "🌲", name: "进阶岛", sub: "一年级上册 · 11～20 关", start: 11, end: 20,
      stickers: [
        { id: "s5", icon: "🐿️", name: "松果松鼠", need: 5 },
        { id: "s6", icon: "🚂", name: "森林小火车", need: 12 },
        { id: "s7", icon: "⛺", name: "星光营地", need: 20 },
        { id: "s8", icon: "🎈", name: "热气球", need: 28 }
      ]
    },
    {
      id: "island3", icon: "🚀", name: "探索岛", sub: "一年级下册 · 21～30 关", start: 21, end: 30,
      stickers: [
        { id: "s9", icon: "🐳", name: "蓝鲸朋友", need: 5 },
        { id: "s10", icon: "🛸", name: "小小飞船", need: 12 },
        { id: "s11", icon: "🦕", name: "恐龙伙伴", need: 20 },
        { id: "s12", icon: "👑", name: "闯关小达人", need: 28 }
      ]
    }
  ];
  var SELECTED_LESSON_IDS = [
    "1a-1", "1a-2", "1a-3", "1a-4", "1a-5", "1a-6", "1a-7", "1a-8", "1a-9", "1a-10",
    "1a-11", "1a-12", "1a-13", "1a-14", "1a-15", "1a-16", "1a-17", "1a-18", "1a-19", "1a-20",
    "1b-1", "1b-2", "1b-3", "1b-4", "1b-10", "1b-12", "1b-13", "1b-14", "1b-15", "1b-16"
  ];
  var TEMPLATE_LABEL = {
    listen: "🔊 听音找字",
    pick: "🍎 摘果子填字",
    word: "🧩 组词选择"
  };
  // 冒险岛面向一年级：只保留儿童易理解的双字常用词。
  // 原词库中少量自动拼接词（如“水对”“大尖”）与四字短语不适合作为选项，这里做人工校正。
  var WORD_OVERRIDE = {
    "对": "对面", "尖": "笔尖", "惜": "可惜", "撑": "撑伞", "无": "无人", "李": "李子",
    "汗": "汗水", "泉": "泉水", "淅": "淅沥", "田": "田地", "疑": "怀疑", "眠": "睡眠",
    "短": "长短", "禾": "禾苗", "细": "细心", "艇": "小艇", "莲": "莲花", "采": "采花",
    "锄": "锄头", "霜": "霜降", "儿": "儿童", "四": "四个", "性": "性格", "晴": "晴天",
    "曲": "歌曲", "清": "清早", "相": "相同", "初": "初一", "力": "力气"
  };
  var BAD_WORDS = {
    "水对": 1, "大尖": 1, "大惜": 1, "大撑": 1, "大无": 1, "大李": 1, "小汗": 1, "大泉": 1,
    "大淅": 1, "大田": 1, "大疑": 1, "大眠": 1, "大短": 1, "大禾": 1, "大细": 1, "大艇": 1,
    "大莲": 1, "大采": 1, "大霜": 1, "小金": 1, "锄子": 1
  };
  // 原词库用“大/小 + 字”为许多生字自动补了占位词（如“大柳”“大秀”）。
  // 这里只放行真实常用词，其余占位词一律不进入冒险岛题目。
  var NATURAL_DA_XIAO = {
    "大地": 1, "大坝": 1, "大声": 1, "大小": 1, "大山": 1, "大幅": 1, "大街": 1, "大门": 1,
    "大象": 1, "大陆": 1, "大雁": 1, "大腿": 1, "大院": 1, "大枣": 1, "大舅": 1,
    "小偷": 1, "小刀": 1, "小鸟": 1, "小村": 1, "小杯": 1, "小牛": 1, "小狗": 1, "小猫": 1,
    "小组": 1, "小羊": 1, "小鱼": 1, "小艇": 1
  };
  var SAFE_WORD_LIST = [];

  var $ = function (id) { return document.getElementById(id); };
  var LEVELS = [];
  var ALL_CHARS = {};
  var ALL_CHAR_LIST = [];
  var store = defaultStore();
  var view = {
    mode: "idle", level: null, questions: [], qIndex: 0, current: null,
    currentAnswered: false, currentWrong: 0, baseTotal: BASE_COUNT,
    starWrong: 0, wrongTotal: 0, firstTryBase: 0, combo: 0,
    sessionCorrect: 0, gateCorrect: 0, reinforceCount: {}, speakTimer: null,
    result: null
  };
  var gateFlushTimer = null, pendingGateCorrect = 0;
  var pausedForReward = false;

  function defaultStore() {
    return { levels: {}, stickers: {}, mistakes: {}, lastPlayed: 0 };
  }
  function isHan(ch) { return !!ch && ch.length === 1 && ch >= "\u4e00" && ch <= "\u9fff"; }
  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function repeat(s, n) { var o = ""; for (var i = 0; i < n; i++) o += s; return o; }
  function starsText(n) { return repeat("★", Math.max(0, n || 0)) + repeat("☆", Math.max(0, 3 - (n || 0))); }
  function soundOn() { try { return !window.isSoundOn || window.isSoundOn(); } catch (e) { return true; } }
  function stopSpeakingSafe() { try { if (window.stopSpeaking) window.stopSpeaking(); } catch (e) {} }
  function tapCharSpan(ch) {
    var c = escapeHtml(ch);
    return '<span class="adv-tap-char" data-adv-action="tap-char" data-text="' + c + '">' + c + '</span>';
  }
  function tapTextHTML(text) {
    var s = String(text == null ? "" : text), out = "";
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      out += isHan(ch) ? tapCharSpan(ch) : escapeHtml(ch);
    }
    return out;
  }
  function speakTapChar(ch) {
    if (!ch || !soundOn()) return;
    stopSpeakingSafe();
    if (window.speakCharWithGroup) {
      try { window.speakCharWithGroup(ch); return; } catch (e) {}
    }
    if (window.speak) { try { window.speak(ch); } catch (e) {} }
  }
  function tvRefreshSoon(delay) { try { if (window.__tvRefreshSoon) window.__tvRefreshSoon(delay == null ? 50 : delay); } catch (e) {} }
  function activeScreen() {
    var el = document.querySelector(".screen.active");
    return el ? el.id : "";
  }
  function isNaturalWord(ch, w) {
    if (!w || w.length !== 2 || w.indexOf(ch) < 0 || BAD_WORDS[w]) return false;
    var first = w.charAt(0);
    if ((first === "大" || first === "小") && !NATURAL_DA_XIAO[w]) return false;
    return true;
  }
  function wordForChar(ch) {
    if (WORD_OVERRIDE[ch]) return WORD_OVERRIDE[ch];
    var w = window.WORD_GROUPS && window.WORD_GROUPS[ch];
    return isNaturalWord(ch, w) ? w : "";
  }
  function validWordFor(ch) { return !!wordForChar(ch); }
  function buildSafeWords() {
    var seen = {}, list = [];
    for (var i = 0; i < LEVELS.length; i++) {
      var chars = LEVELS[i].chars || [];
      for (var j = 0; j < chars.length; j++) {
        var ch = chars[j], w = wordForChar(ch);
        if (w && !seen[w]) { seen[w] = 1; list.push(w); }
      }
    }
    var extras = ["大山", "小鸟", "白云", "太阳", "月亮", "花朵", "大树", "河水", "树叶", "春天"];
    for (var k = 0; k < extras.length; k++) {
      if (!seen[extras[k]]) { seen[extras[k]] = 1; list.push(extras[k]); }
    }
    SAFE_WORD_LIST = list;
  }
  function wordTouchesLevel(w, lv) {
    if (!lv || !lv.poolChars) return false;
    for (var i = 0; i < w.length; i++) if (lv.poolChars.indexOf(w.charAt(i)) >= 0) return true;
    return false;
  }
  function collectAllChars() {
    ALL_CHARS = {}; ALL_CHAR_LIST = [];
    var lessons = window.LESSONS || [];
    for (var li = 0; li < lessons.length; li++) {
      var paras = lessons[li].paras || [];
      for (var pi = 0; pi < paras.length; pi++) {
        var para = paras[pi] || [];
        for (var ci = 0; ci < para.length; ci++) {
          var item = para[ci];
          var ch = item && item[0], py = item && item[1];
          if (!isHan(ch) || !py || ALL_CHARS[ch] || !validWordFor(ch)) continue;
          ALL_CHARS[ch] = { ch: ch, py: py, word: wordForChar(ch) };
          ALL_CHAR_LIST.push(ch);
        }
      }
    }
  }
  function buildLevels() {
    LEVELS = [];
    var lessons = window.LESSONS || [];
    var byId = {};
    for (var i = 0; i < lessons.length; i++) byId[lessons[i].id] = lessons[i];
    for (var k = 0; k < SELECTED_LESSON_IDS.length && LEVELS.length < MAX_LEVEL; k++) {
      var lesson = byId[SELECTED_LESSON_IDS[k]];
      if (!lesson) continue;
      var seen = {}, chars = [], poolChars = [];
      var paras = lesson.paras || [];
      for (var pi = 0; pi < paras.length; pi++) {
        var para = paras[pi] || [];
        for (var ci = 0; ci < para.length; ci++) {
          var ch = para[ci] && para[ci][0];
          if (isHan(ch) && !seen[ch] && ALL_CHARS[ch]) {
            seen[ch] = 1;
            if (poolChars.length < 18) poolChars.push(ch);
            if (chars.length < BASE_COUNT) chars.push(ch);
          }
        }
      }
      if (chars.length < BASE_COUNT) {
        for (var gi = 0; gi < ALL_CHAR_LIST.length && chars.length < BASE_COUNT; gi++) {
          var g = ALL_CHAR_LIST[gi];
          if (!seen[g]) { seen[g] = 1; chars.push(g); }
        }
      }
      if (chars.length === 0) continue;
      var num = LEVELS.length + 1;
      var island = null;
      for (var s = 0; s < ISLANDS.length; s++) {
        if (num >= ISLANDS[s].start && num <= ISLANDS[s].end) { island = ISLANDS[s]; break; }
      }
      LEVELS.push({
        num: num, lessonId: lesson.id, title: lesson.title, term: lesson.term,
        type: lesson.type, chars: chars, poolChars: poolChars, island: island
      });
    }
  }
  function normalizeStore(obj) {
    var out = defaultStore();
    if (obj && typeof obj === "object") {
      if (obj.levels && typeof obj.levels === "object") {
        Object.keys(obj.levels).forEach(function (key) {
          var num = parseInt(key, 10), v = obj.levels[key];
          if (!num || num < 1 || num > LEVELS.length || !v || typeof v !== "object") return;
          var stars = Math.max(1, Math.min(3, parseInt(v.stars, 10) || 1));
          out.levels[num] = { done: 1, stars: stars, bestWrong: Math.max(0, parseInt(v.bestWrong, 10) || 0), last: Number(v.last) || 0 };
        });
      }
      if (obj.stickers && typeof obj.stickers === "object") {
        Object.keys(obj.stickers).forEach(function (id) { out.stickers[id] = Number(obj.stickers[id]) || Date.now(); });
      }
      if (obj.mistakes && typeof obj.mistakes === "object") {
        Object.keys(obj.mistakes).forEach(function (ch) {
          var v = obj.mistakes[ch];
          if (!ALL_CHARS[ch] || !v || typeof v !== "object") return;
          out.mistakes[ch] = {
            count: Math.max(1, parseInt(v.count, 10) || 1),
            due: Math.max(1, parseInt(v.due, 10) || 1),
            at: Number(v.at) || Date.now()
          };
        });
      }
      out.lastPlayed = Math.max(0, Math.min(LEVELS.length, parseInt(obj.lastPlayed, 10) || 0));
    }
    return out;
  }
  function loadStore() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) {}
    if (!raw) { store = defaultStore(); return; }
    try { store = normalizeStore(JSON.parse(raw)); } catch (e2) { store = defaultStore(); }
  }
  function saveStore() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {}
  }
  function levelByNum(num) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].num === num) return LEVELS[i];
    return null;
  }
  function levelDone(num) { return !!(store.levels[num] && store.levels[num].done); }
  function levelUnlocked(num) {
    if (num < 1 || num > LEVELS.length) return false;
    if (num === 1) return true;
    return levelDone(num - 1);
  }
  function nextLevelNum() {
    for (var i = 1; i <= LEVELS.length; i++) if (levelUnlocked(i) && !levelDone(i)) return i;
    return LEVELS.length || 1;
  }
  function allDone() {
    if (!LEVELS.length) return false;
    for (var i = 1; i <= LEVELS.length; i++) if (!levelDone(i)) return false;
    return true;
  }
  function totalStars() {
    var n = 0;
    Object.keys(store.levels).forEach(function (k) { n += (store.levels[k] && store.levels[k].stars) || 0; });
    return n;
  }
  function islandStars(island) {
    var n = 0;
    for (var i = island.start; i <= island.end; i++) n += (store.levels[i] && store.levels[i].stars) || 0;
    return n;
  }
  function islandDoneCount(island) {
    var n = 0;
    for (var i = island.start; i <= island.end; i++) if (levelDone(i)) n++;
    return n;
  }
  function stickerCount() { return Object.keys(store.stickers).length; }
  function mistakeCount() { return Object.keys(store.mistakes).length; }
  function updateEntry() {
    var el = $("advEntryStats");
    if (!el) return;
    if (allDone()) el.textContent = "🏆 全部通关 · ⭐ " + totalStars() + "/" + (LEVELS.length * 3) + " · 贴纸 " + stickerCount() + "/12";
    else el.textContent = "已通关 " + Object.keys(store.levels).length + "/" + LEVELS.length + " · ⭐ " + totalStars() + "/" + (LEVELS.length * 3) + " · 贴纸 " + stickerCount() + "/12";
  }
  function syncPageMode() {
    var playing = view.mode === "play" && !pausedForReward;
    document.body.classList.toggle("adventure-playing", playing);
  }
  function clearSpeakTimer() {
    if (view.speakTimer) { clearTimeout(view.speakTimer); view.speakTimer = null; }
  }
  function flushGateCorrect() {
    if (gateFlushTimer) { clearTimeout(gateFlushTimer); gateFlushTimer = null; }
    var n = pendingGateCorrect;
    pendingGateCorrect = 0;
    if (n > 0 && window.Progress && window.Progress.addRewardRight) {
      try { window.Progress.addRewardRight(n); } catch (e) {}
    }
  }
  function scheduleGateFlush() {
    if (gateFlushTimer) clearTimeout(gateFlushTimer);
    gateFlushTimer = setTimeout(function () {
      gateFlushTimer = null;
      var n = pendingGateCorrect;
      pendingGateCorrect = 0;
      if (n > 0 && window.Progress && window.Progress.addRewardRight) {
        try { window.Progress.addRewardRight(n); } catch (e) {}
        if (window.ParentGate && window.ParentGate.refresh) { try { window.ParentGate.refresh(); } catch (e2) {} }
      }
    }, 900);
  }

  // ---------- 题目生成（v2.47：语文混淆项增强）----------
  var VISUAL_GROUPS = [
    ["日", "目", "旦", "白", "旧", "自", "百"],
    ["田", "由", "甲", "申", "电"],
    ["木", "本", "禾", "末", "未", "术", "林", "休", "来", "米"],
    ["人", "入", "八"],
    ["大", "太", "天", "夫", "头"],
    ["买", "卖", "实"],
    ["土", "士", "工", "干", "于"],
    ["千", "午", "牛", "半", "年"],
    ["口", "日", "目", "白", "百", "中", "古", "回"],
    ["石", "右", "左", "后"],
    ["青", "清", "晴", "情", "请", "睛", "精", "静"],
    ["包", "跑", "泡", "抱", "饱", "炮", "袍"],
    ["马", "妈", "码", "吗", "蚂", "鸟", "乌"],
    ["方", "放", "房", "防", "访", "芳", "旁"],
    ["王", "玉", "主", "住", "注", "柱", "往", "汪"],
    ["元", "园", "远", "玩", "完", "院", "原", "圆"],
    ["早", "草", "桌", "卓", "朝"],
    ["看", "着", "春"],
    ["羊", "样", "洋", "阳", "鲜", "美", "半"],
    ["分", "份", "粉", "芬", "纷", "盆"],
    ["采", "彩", "菜", "踩", "番"],
    ["古", "故", "苦", "姑", "估", "枯"],
    ["交", "校", "较", "郊", "饺", "咬"],
    ["每", "海", "梅", "悔", "诲", "敏"],
    ["京", "景", "凉", "惊", "就", "影"],
    ["相", "想", "箱", "厢", "香", "乡"],
    ["见", "现", "观", "觉", "视", "规", "贝"],
    ["平", "苹", "评", "萍", "秤"],
    ["令", "冷", "领", "铃", "邻", "怜"],
    ["成", "城", "诚", "盛"],
    ["比", "批", "披", "皮", "此", "些"],
    ["反", "饭", "板", "返", "版"],
    ["丁", "打", "灯", "订", "厅", "宁"],
    ["白", "百", "柏", "伯", "怕", "拍"],
    ["他", "她", "地", "池", "也"],
    ["下", "上", "卡", "不", "正", "止"],
    ["小", "少", "水", "术", "木", "沙"],
    ["月", "用", "同", "肉", "内", "目", "日"],
    ["云", "去", "会", "公", "虫", "台"],
    ["水", "永", "冰", "求", "汉", "汗"],
    ["火", "灭", "灯", "秋", "炒", "灰"],
    ["山", "出", "仙", "岁", "岩", "岸"],
    ["石", "右", "左", "后", "古", "口"],
    ["门", "问", "间", "闪", "闭", "们"],
    ["子", "了", "字", "仔", "好", "学"],
    ["儿", "几", "元", "兄", "先", "光"],
    ["车", "东", "连", "军", "库", "阵"],
    ["飞", "风", "气", "汽", "几", "凤"],
    ["长", "张", "帐", "账", "弓", "毛"],
    ["手", "毛", "看", "着", "养", "笔"],
    ["果", "课", "颗", "棵", "裸", "页"],
    ["鱼", "渔", "鲜", "羊", "美", "鲁"],
    ["鸟", "乌", "马", "鸡", "鸭", "鹅", "鸣"],
    ["花", "化", "华", "草", "茶", "菜"],
    ["走", "足", "是", "起", "赶", "跑", "跳"],
    ["跑", "跳", "跟", "路", "足", "桃", "逃", "挑"],
    ["星", "生", "青", "晴", "期", "其", "棋", "旗"],
    ["球", "求", "救", "玩", "王", "元"],
    ["完", "元", "园", "玩", "远", "院", "原", "圆"],
    ["金", "全", "会", "合", "今", "含"],
    ["立", "音", "六", "产", "位", "章"],
    ["文", "字", "学", "子", "交", "齐"],
    ["字", "子", "学", "写", "家", "安"],
    ["家", "加", "象", "字", "安", "架"],
    ["象", "像", "橡", "家", "条", "做"],
    ["做", "作", "坐", "座", "昨", "样"],
    ["坐", "座", "做", "作", "从", "广"],
    ["广", "厂", "庆", "床", "店", "庄"],
    ["店", "点", "站", "占", "广", "热"],
    ["术", "木", "本", "禾", "米", "末", "未"]
  ];
  var VISUAL_MAP = null;
  var CHAR_CONFUSION_CANDIDATES = null;
  var FALLBACK_WORDS = ["大山", "小鸟", "白云", "太阳", "月亮", "春天", "花园", "花朵", "大树", "河水", "树叶", "天空", "大海", "田野", "朋友", "老师", "同学", "学校", "教室", "书包", "铅笔", "尺子", "橡皮", "衣服", "鞋子", "帽子", "苹果", "香蕉", "西瓜", "桃子", "小猫", "小狗", "小兔", "小猴", "小鸭", "小鸡", "小鱼", "青蛙", "蝴蝶", "蜜蜂", "蜻蜓", "松鼠", "小鹿", "小象", "老虎", "狮子", "熊猫", "猴子", "兔子", "山羊", "白马", "黄牛", "我们", "你们", "他们", "她们", "什么", "怎么", "那么", "这么"];
  function getVisualMap() {
    if (VISUAL_MAP) return VISUAL_MAP;
    VISUAL_MAP = {};
    for (var i = 0; i < VISUAL_GROUPS.length; i++) {
      var g = VISUAL_GROUPS[i];
      for (var j = 0; j < g.length; j++) {
        var ch = g[j];
        if (!VISUAL_MAP[ch]) VISUAL_MAP[ch] = {};
        for (var k = 0; k < g.length; k++) if (g[k] !== ch) VISUAL_MAP[ch][g[k]] = 1;
      }
    }
    return VISUAL_MAP;
  }
  function getCharPy(ch) {
    if (ALL_CHARS[ch] && ALL_CHARS[ch].py) return ALL_CHARS[ch].py;
    if (window.WORD_PINYIN && window.WORD_PINYIN[ch]) return window.WORD_PINYIN[ch];
    return "";
  }
  function stripTonePy(py) {
    var M = { "ā": "a", "á": "a", "ǎ": "a", "à": "a", "ē": "e", "é": "e", "ě": "e", "è": "e",
      "ī": "i", "í": "i", "ǐ": "i", "ì": "i", "ō": "o", "ó": "o", "ǒ": "o", "ò": "o",
      "ū": "u", "ú": "u", "ǔ": "u", "ù": "u", "ǖ": "ü", "ǘ": "ü", "ǚ": "ü", "ǜ": "ü" };
    var out = "";
    for (var i = 0; i < py.length; i++) out += (M[py.charAt(i)] || py.charAt(i));
    return out;
  }
  function pyParts(py) {
    var base = stripTonePy(String(py || "").toLowerCase());
    var inis = ["zh", "ch", "sh", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "r", "z", "c", "s", "y", "w"];
    var ini = "";
    for (var i = 0; i < inis.length; i++) {
      if (base.indexOf(inis[i]) === 0) { ini = inis[i]; break; }
    }
    var fin = base.slice(ini.length);
    var nearFin = { "an": "ang", "ang": "an", "en": "eng", "eng": "en", "in": "ing", "ing": "in", "un": "ong", "ong": "un", "ie": "ei", "ei": "ie", "ui": "iu", "iu": "ui" };
    return { base: base, ini: ini, fin: fin, nearFin: nearFin[fin] || "" };
  }
  function getConfusionCandidates() {
    if (CHAR_CONFUSION_CANDIDATES) return CHAR_CONFUSION_CANDIDATES;
    var list = [], seen = {};
    function add(c) {
      if (!isHan(c) || seen[c] || !getCharPy(c)) return;
      seen[c] = 1; list.push(c);
    }
    for (var i = 0; i < ALL_CHAR_LIST.length; i++) add(ALL_CHAR_LIST[i]);
    if (window.WORD_PINYIN) {
      var keys = Object.keys(window.WORD_PINYIN);
      for (var j = 0; j < keys.length; j++) add(keys[j]);
    }
    CHAR_CONFUSION_CANDIDATES = list;
    return list;
  }
  var NEAR_INIS = {
    "n": "l", "l": "n", "zh": "z", "z": "zh", "ch": "c", "c": "ch", "sh": "s", "s": "sh",
    "f": "h", "h": "f", "b": "p", "p": "b", "d": "t", "t": "d", "g": "k", "k": "g",
    "j": "q", "q": "j", "r": "l", "m": "n"
  };
  function charConfusionScore(targetCh, candCh, template) {
    var tpy = getCharPy(targetCh), cpy = getCharPy(candCh);
    if (!tpy || !cpy) return 0;
    var score = 0, visual = getVisualMap();
    if (visual[targetCh] && visual[targetCh][candCh]) score = Math.max(score, 92);
    if (cpy === tpy) {
      if (template === "listen") return 0; // 听音找字不能用完全同音同调的字，否则无法分辨
      return 100;
    }
    var tp = pyParts(tpy), cp = pyParts(cpy);
    if (tp.base === cp.base) score = Math.max(score, template === "listen" ? 96 : 86); // 同音节不同声调
    else {
      var nearIni = !!(tp.ini && cp.ini && NEAR_INIS[tp.ini] === cp.ini);
      if (tp.fin && tp.fin === cp.fin) score = Math.max(score, nearIni ? 84 : 46);
      else if (tp.nearFin && tp.nearFin === cp.fin) score = Math.max(score, nearIni ? 74 : 42);
      if (nearIni) score = Math.max(score, 68); // n/l、zh/z、ch/c、sh/s、f/h 等平翘舌/鼻边音混淆
      else if (tp.ini && tp.ini === cp.ini) score = Math.max(score, 50); // 同声母
    }
    return score;
  }
  function wordPool(ch, correct, excludeSeen) {
    var seen = excludeSeen || {};
    var tpy = getCharPy(ch), tp = pyParts(tpy), visual = getVisualMap()[ch] || {};
    var correctOther = correct ? correct.replace(ch, "") : "";
    var buckets = [[], [], [], []], used = {};
    var allWords = SAFE_WORD_LIST.concat(FALLBACK_WORDS);
    for (var i = 0; i < allWords.length; i++) {
      var w = allWords[i];
      if (!w || w === correct || w.indexOf(ch) >= 0 || seen[w] || used[w]) continue;
      used[w] = 1;
      var score = 0;
      for (var j = 0; j < w.length; j++) {
        var c = w.charAt(j);
        if (c === ch) continue;
        var cpy = getCharPy(c);
        if (visual[c]) score = Math.max(score, 96);
        if (cpy) {
          if (cpy === tpy) score = Math.max(score, 90);
          else {
            var cp = pyParts(cpy);
            var nearIniW = !!(tp.ini && cp.ini && NEAR_INIS[tp.ini] === cp.ini);
            if (tp.base && cp.base === tp.base) score = Math.max(score, 78);
            else if (tp.fin && cp.fin === tp.fin) score = Math.max(score, nearIniW ? 68 : 48);
            else if (tp.nearFin && cp.fin === tp.nearFin) score = Math.max(score, nearIniW ? 60 : 44);
            if (nearIniW) score = Math.max(score, 56);
            else if (tp.ini && cp.ini === tp.ini) score = Math.max(score, 42);
          }
        }
        if (correctOther && correctOther.indexOf(c) >= 0) score = Math.max(score, Math.min(70, score + 28));
      }
      if (score >= 90) buckets[0].push(w);
      else if (score >= 70) buckets[1].push(w);
      else if (score >= 45) buckets[2].push(w);
      else buckets[3].push(w);
    }
    var out = [];
    for (var b = 0; b < buckets.length; b++) {
      var arr = shuffle(buckets[b]);
      for (var k = 0; k < arr.length; k++) out.push(arr[k]);
    }
    return out;
  }
  function charPool(ch, template, word, levelNum, exclude) {
    var banned = {}, excludeSeen = exclude || {};
    banned[ch] = 1;
    if (template === "pick" && word) {
      var chars = word.split("");
      for (var i = 0; i < chars.length; i++) banned[chars[i]] = 1;
    }
    Object.keys(excludeSeen).forEach(function (k) { if (excludeSeen[k]) banned[k] = 1; });
    var targetPy = getCharPy(ch);
    var cands = getConfusionCandidates();
    var scored = [], fallback = [];
    for (var ci = 0; ci < cands.length; ci++) {
      var c = cands[ci];
      if (banned[c] || c === ch) continue;
      var cpy = getCharPy(c);
      if (template === "listen" && targetPy && cpy === targetPy) continue;
      var sc = charConfusionScore(ch, c, template) + Math.random() * 0.01;
      if (sc > 1) scored.push({ c: c, s: sc });
      else fallback.push(c);
    }
    scored.sort(function (a, b) { return b.s - a.s; });
    var out = [];
    for (var si = 0; si < scored.length; si++) out.push(scored[si].c);
    fallback = shuffle(fallback);
    for (var fi = 0; fi < fallback.length; fi++) out.push(fallback[fi]);
    return out;
  }
  function makeQuestion(ch, template, kind, levelNum) {
    var info = ALL_CHARS[ch];
    if (!info) return null;
    var options;
    if (template === "word") {
      var ranked = wordPool(ch, info.word);
      var wp = ranked.slice(0, 3);
      for (var fi = 0; fi < FALLBACK_WORDS.length && wp.length < 3; fi++) {
        var fw = FALLBACK_WORDS[fi];
        if (fw !== info.word && fw.indexOf(ch) < 0 && wp.indexOf(fw) < 0) {
          if (wp.length < 3) wp.push(fw);
        }
      }
      options = wp.slice(0, 3).concat([info.word]);
    } else {
      var cp = charPool(ch, template, info.word, levelNum);
      options = cp.slice(0, 3).concat([ch]);
    }
    options = shuffle(options);
    return {
      ch: ch, py: info.py, word: info.word, template: template, kind: kind,
      levelNum: levelNum, options: options, answer: template === "word" ? info.word : ch,
      _wrong: 0, _queued: false
    };
  }
  // 答错重做：除了正确答案外的 3 个干扰项全部换新（优先下一批高混淆项），并重新打乱顺序
  function freshAdventureOptions(q) {
    var seen = q._seenWrong || {};
    var wrongs = [], used = {};
    used[q.answer] = 1;
    function addCandidates(list) {
      for (var i = 0; i < list.length && wrongs.length < 3; i++) {
        var v = list[i];
        if (!v || used[v] || seen[v]) continue;
        used[v] = 1;
        wrongs.push(v);
      }
    }
    if (q.template === "word") {
      addCandidates(wordPool(q.ch, q.word, seen));
      if (wrongs.length < 3) {
        var rest = shuffle(SAFE_WORD_LIST.concat(FALLBACK_WORDS));
        for (var ri = 0; ri < rest.length && wrongs.length < 3; ri++) {
          var rw = rest[ri];
          if (!rw || rw === q.word || rw.indexOf(q.ch) >= 0 || used[rw] || seen[rw]) continue;
          used[rw] = 1; wrongs.push(rw);
        }
      }
    } else {
      addCandidates(charPool(q.ch, q.template, q.word, q.levelNum, seen));
      if (wrongs.length < 3) {
        // 不在已出现错误项里回捞，保证旧干扰项一个都不重复
        var restC = shuffle(getConfusionCandidates());
        var tpy = getCharPy(q.ch);
        for (var rci = 0; rci < restC.length && wrongs.length < 3; rci++) {
          var rc = restC[rci];
          if (rc === q.ch || used[rc] || seen[rc] || rc === q.word) continue;
          if (q.template === "listen" && tpy && getCharPy(rc) === tpy) continue;
          used[rc] = 1; wrongs.push(rc);
        }
      }
    }
    return window.QuizOptions.build(q.answer, wrongs, q.options);
  }

  function renderAdventureOptions(q) {
    var box = $("advOptions");
    if (!box) return;
    box.innerHTML = "";
    for (var i = 0; i < q.options.length; i++) {
      var val = q.options[i];
      var b = document.createElement("button");
      b.type = "button";
      b.className = "adv-opt" + (q.template === "word" ? " adv-opt-word" : "");
      b.setAttribute("data-adv-action", "option");
      b.setAttribute("data-index", String(i));
      b.setAttribute("data-value", val);
      b.textContent = val;
      box.appendChild(b);
    }
  }

  function buildQuestions(level) {
    var base = [], offset = (level.num - 1) % 3;
    var templates = ["listen", "pick", "word"];
    for (var i = 0; i < BASE_COUNT && i < level.chars.length; i++) {
      var q = makeQuestion(level.chars[i], templates[(i + offset) % 3], "base", level.num);
      if (q) base.push(q);
    }
    var baseSet = {};
    for (var b = 0; b < base.length; b++) baseSet[base[b].ch] = 1;
    var due = [];
    Object.keys(store.mistakes).forEach(function (ch) {
      if (baseSet[ch] || !ALL_CHARS[ch]) return;
      var m = store.mistakes[ch];
      if (m && m.due <= level.num) due.push({ ch: ch, due: m.due, at: m.at || 0 });
    });
    due.sort(function (a, b2) { return a.due - b2.due || a.at - b2.at; });
    for (var d = 0; d < due.length && d < 2; d++) {
      var mq = makeQuestion(due[d].ch, templates[(level.num + d + 1) % 3], "review", level.num);
      if (mq) base.push(mq);
    }
    view.baseTotal = BASE_COUNT;
    return base;
  }
  function recordMistake(q, levelNum) {
    if (!store.mistakes[q.ch]) store.mistakes[q.ch] = { count: 0, due: levelNum + 2, at: Date.now() };
    store.mistakes[q.ch].count++;
    store.mistakes[q.ch].due = levelNum + 2;
    store.mistakes[q.ch].at = Date.now();
    saveStore();
  }
  function queueReinforcement(q) {
    if (q._queued) return;
    if (q.kind === "reinforce" && (view.reinforceCount[q.ch] || 0) >= 2) return;
    q._queued = true;
    view.reinforceCount[q.ch] = (view.reinforceCount[q.ch] || 0) + 1;
    var curIdx = ["listen", "pick", "word"].indexOf(q.template);
    var nextTemplate = ["pick", "word", "listen"][curIdx >= 0 ? curIdx : 0];
    var nq = makeQuestion(q.ch, nextTemplate, "reinforce", q.levelNum);
    if (nq) view.questions.push(nq);
  }

  // ---------- 地图 ----------
  function worldMapData() {
    return ISLANDS.map(function (isl) {
      var levels = [];
      for (var n = isl.start; n <= isl.end; n++) {
        var lv = levelByNum(n);
        if (!lv) continue;
        levels.push({
          num: n,
          title: lv.title,
          unlocked: levelUnlocked(n),
          done: levelDone(n),
          stars: store.levels[n] ? store.levels[n].stars : 0
        });
      }
      return {
        id: isl.id, icon: isl.icon, name: isl.name, sub: isl.sub,
        start: isl.start, end: isl.end, stickers: isl.stickers, levels: levels
      };
    });
  }
  function renderMap() {
    clearSpeakTimer();
    pausedForReward = false;
    view.mode = "map";
    syncPageMode();
    var mapEl = $("advMapView"), playEl = $("advPlayView"), resEl = $("advResultView");
    if (!mapEl) return;
    if (playEl) playEl.classList.add("hidden");
    if (resEl) resEl.classList.add("hidden");
    mapEl.classList.remove("hidden");
    var next = nextLevelNum(), done = allDone();
    var nextLv = levelByNum(next);
    var h = window.AdventureMap ? window.AdventureMap.render({
      subject: "chinese",
      actionAttr: "data-adv-action",
      backAction: "back-list",
      backLabel: "返回语文",
      gradeLabel: "一年级",
      totalLevels: LEVELS.length,
      totalStars: totalStars(),
      maxStars: LEVELS.length * 3,
      stickerCount: stickerCount(),
      stickerTotal: 12,
      mistakeCount: mistakeCount(),
      mistakeUnit: "字",
      nextLevel: next,
      nextLevelTitle: nextLv ? nextLv.title : "",
      done: done,
      continueId: "advContinueBtn",
      worlds: worldMapData(),
      isStickerUnlocked: function (id) { return !!store.stickers[id]; }
    }) : "";
    mapEl.innerHTML = h;
    if (window.AdventureMap) window.AdventureMap.afterRender(mapEl, { subject: "chinese" });
    updateEntry();
    tvRefreshSoon(60);
  }

  // ---------- 关卡进行中 ----------
  function startLevel(num) {
    var level = levelByNum(num);
    if (!level || !levelUnlocked(num)) return;
    clearSpeakTimer();
    stopSpeakingSafe();
    pausedForReward = false;
    view.mode = "play";
    syncPageMode();
    flushGateCorrect();
    view.level = level;
    view.questions = buildQuestions(level);
    view.qIndex = 0;
    view.current = null;
    view.currentAnswered = false;
    view.currentWrong = 0;
    view.starWrong = 0;
    view.wrongTotal = 0;
    view.firstTryBase = 0;
    view.combo = 0;
    view.sessionCorrect = 0;
    view.gateCorrect = 0;
    view.reinforceCount = {};
    var mapEl = $("advMapView"), playEl = $("advPlayView"), resEl = $("advResultView");
    if (mapEl) mapEl.classList.add("hidden");
    if (resEl) resEl.classList.add("hidden");
    if (playEl) { playEl.classList.remove("hidden"); playEl.innerHTML = ""; }
    renderQuestion();
  }
  function promptHTML(q) {
    if (q.template === "listen") {
      return '<p class="adv-prompt-label">' + tapTextHTML("听一听") + '</p>' +
        '<button type="button" class="adv-speak-btn" data-adv-action="speak" aria-label="播放读音">🔊</button>' +
        '<p class="adv-prompt-main">' + tapTextHTML("找出你听到的汉字") + '</p>' +
        '<p class="adv-prompt-sub">' + tapTextHTML("没听清？点上面的喇叭再听一次") + '</p>';
    }
    if (q.template === "pick") {
      var chars = q.word.split(""), blanked = "";
      var blankedOnce = false;
      for (var i = 0; i < chars.length; i++) {
        if (!blankedOnce && chars[i] === q.ch) { blanked += '<span class="adv-blank" aria-label="缺字"></span>'; blankedOnce = true; }
        else blanked += tapTextHTML(chars[i]);
      }
      if (!blankedOnce) blanked = '<span class="adv-blank" aria-label="缺字"></span>';
      return '<p class="adv-prompt-label">' + tapTextHTML("摘果子填字") + '</p>' +
        '<div class="adv-word-blank" aria-label="' + escapeHtml(q.word) + '">' + blanked + '</div>' +
        '<p class="adv-prompt-main">' + tapTextHTML("选一个字，把词语补完整") + '</p>' +
        '<button type="button" class="adv-speak-mini" data-adv-action="speak">🔊 听词语</button>';
    }
    return '<p class="adv-prompt-label">' + tapTextHTML("组词选择") + '</p>' +
      '<div class="adv-char-big"><span class="adv-tap-char adv-tap-big" data-adv-action="tap-char" data-text="' + escapeHtml(q.ch) + '">' + escapeHtml(q.ch) + '</span></div>' +
      '<div class="adv-pinyin">' + escapeHtml(q.py) + '</div>' +
      '<p class="adv-prompt-main">' + tapTextHTML("哪个词里有这个字？") + '</p>' +
      '<button type="button" class="adv-speak-mini" data-adv-action="speak">🔊 听这个字</button>';
  }
  function defaultFeedback(q) {
    if (q.template === "listen") return "听清楚了吗？从下面选出你听到的字。";
    if (q.template === "pick") return "看看缺了哪个字，把词语补完整。";
    return "读一读每个词，找出含有「" + q.ch + "」的词语。";
  }
  function questionHint(q) {
    if (q.template === "word") return "小提示：再读一读每个词，找出含有「" + q.ch + "」的词语。";
    if (q.template === "pick") return "小提示：再读一读这个词语，想想缺的是哪个字。";
    return "小提示：再听一遍读音，注意声调和韵母。";
  }
  function successFeedback(q, afterWrong) {
    var lead = afterWrong ? "✅ 这次答对啦，继续加油！" : "✅ 答对啦！";
    if (q.template === "word") return lead + "「" + q.word + "」里有「" + q.ch + "」，读 " + q.py + "。";
    if (q.template === "pick") return lead + "「" + q.word + "」补完整了，" + q.ch + " 读 " + q.py + "。";
    return lead + "「" + q.ch + "」读 " + q.py + "，可以组词「" + q.word + "」。";
  }
  function renderQuestion() {
    var playEl = $("advPlayView");
    if (!playEl || view.mode !== "play") return;
    if (view.qIndex >= view.questions.length) { finishLevel(); return; }
    // 进入新题：先清掉上一题的鼓励语音/小朋友表扬/延迟激励俏皮话，保证自动发音不被叠音
    clearSpeakTimer();
    if (window.stopEncouragementAudio) { try { window.stopEncouragementAudio(); } catch (e0) {} }
    stopSpeakingSafe();
    var q = view.questions[view.qIndex];
    view.current = q;
    q._seenWrong = {};
    view.currentAnswered = false;
    view.currentWrong = 0;
    view.currentCardLost = false;
    var totalQ = view.questions.length;
    var pct = totalQ ? Math.round((view.qIndex / totalQ) * 100) : 0;
    var h = "";
    h += '<div class="adv-head">' +
      '<button type="button" class="back-btn" data-adv-action="back-map">‹ 返回地图</button>' +
      '<span class="adv-head-pill">第 ' + view.level.num + ' 关 · ' + escapeHtml(view.level.title) + '</span></div>';
    h += '<div class="adv-play-progress">' +
      '<div class="adv-progress-text"><span>第 <b>' + (view.qIndex + 1) + '</b> / <b>' + totalQ + '</b> 题</span>' +
      '<span class="adv-kind-tag">' + TEMPLATE_LABEL[q.template] + (q.kind === "review" ? " · 复习" : q.kind === "reinforce" ? " · 加练" : "") + '</span></div>' +
      '<div class="adv-bar"><div class="adv-bar-fill" style="width:' + pct + '%"></div></div></div>';
    h += '<div class="adv-card">' +
      '<div class="adv-prompt" id="advPrompt" data-adv-action="speak">' + promptHTML(q) + '</div>' +
      '<div class="adv-feedback" id="advFeedback" role="status" aria-live="polite">' + escapeHtml(defaultFeedback(q)) + '</div>' +
      '<div class="adv-options" id="advOptions">';
    for (var i = 0; i < q.options.length; i++) {
      var val = q.options[i];
      var optCls = "adv-opt" + (q.template === "word" ? " adv-opt-word" : "");
      h += '<button type="button" class="' + optCls + '" data-adv-action="option" data-index="' + i + '" data-value="' + escapeHtml(val) + '">' + escapeHtml(val) + '</button>';
    }
    h += '</div>' +
      '<button type="button" class="big-btn adv-next-btn hidden" id="advNextBtn" data-adv-action="next">' +
      (view.qIndex === totalQ - 1 ? "查看闯关结果 🏆" : "下一题 ➡") + '</button>' +
    '</div>';
    playEl.innerHTML = h;
    var screen = $("adventure-screen");
    if (screen) { try { screen.scrollTop = 0; } catch (e) {} }
    tvRefreshSoon(55);
    if (soundOn()) {
      clearSpeakTimer();
      var idx = view.qIndex;
      view.speakTimer = setTimeout(function () {
        view.speakTimer = null;
        if (view.mode !== "play" || view.qIndex !== idx || view.currentAnswered) return;
        speakQuestion(q, false);
      }, 360);
    }
  }
  function speakQuestion(q, manual) {
    if (!q) return;
    if (!manual && !soundOn()) return;
    clearSpeakTimer();
    if (window.stopEncouragementAudio) { try { window.stopEncouragementAudio(); } catch (e0) {} }
    stopSpeakingSafe();
    var text = q.template === "pick" ? q.word : q.ch;
    if (window.speak && soundOn()) {
      try { window.speak(text); } catch (e) {}
    }
  }
  function setFeedback(text, cls) {
    var el = $("advFeedback");
    if (!el) return;
    el.textContent = text;
    el.className = "adv-feedback" + (cls ? " " + cls : "");
  }
  function showNextButton() {
    var btn = $("advNextBtn");
    if (!btn) return;
    btn.classList.remove("hidden");
    btn.textContent = view.qIndex === view.questions.length - 1 ? "查看闯关结果 🏆" : "下一题 ➡";
    tvRefreshSoon(50);
  }
  function focusNextSoon(delay) {
    setTimeout(function () {
      if (view.mode !== "play" || !view.currentAnswered) return;
      var btn = $("advNextBtn");
      if (btn && !btn.classList.contains("hidden")) {
        try { if (window.__TV_EDITION__) btn.focus(); } catch (e) {}
      }
      tvRefreshSoon(40);
    }, delay == null ? 80 : delay);
  }
  function onOptionClick(btn) {
    var q = view.current;
    if (!q || view.currentAnswered || btn.disabled) return;
    var val = btn.getAttribute("data-value");
    var opts = $("advOptions") ? $("advOptions").querySelectorAll(".adv-opt") : [];
    if (val === q.answer) {
      view.currentAnswered = true;
      for (var i = 0; i < opts.length; i++) { opts[i].disabled = true; opts[i].classList.remove("wrong"); }
      btn.classList.add("correct");
      q._correct = true;
      view.combo++;
      view.sessionCorrect++;
      view.gateCorrect++;
      // v2.48：每答对一题即时累计奖励进度（原为整关结算才批量累计，导致达标后不能立刻自动弹出奖励选择页/卡片）
      if (window.Progress && window.Progress.addRewardRight) {
        try { window.Progress.addRewardRight(1); } catch (eGate) {}
      }
      if (q.kind === "base" && view.currentWrong === 0) view.firstTryBase++;
      if (q.kind !== "reinforce" && view.currentWrong === 0 && store.mistakes[q.ch]) {
        delete store.mistakes[q.ch];
        saveStore();
      }
      var afterWrong = view.currentWrong > 0;
      setFeedback(successFeedback(q, afterWrong), "ok");
      showNextButton();
      var firstInSession = view.sessionCorrect === 1;
      if (window.playAnswerSound) {
        try { window.playAnswerSound(true, view.combo, { voice: false, firstInSession: firstInSession, afterWrong: afterWrong }); } catch (e3) {}
      }
      var kidShown = false;
      if (!afterWrong && window.maybeKidReward) {
        try { kidShown = window.maybeKidReward(view.combo, { firstInSession: firstInSession }); } catch (e4) { kidShown = false; }
      }
      if (!kidShown && window.playCorrectVoice) {
        try { window.playCorrectVoice(view.combo, firstInSession, null, { afterWrong: afterWrong }); } catch (e5) {}
      }
      if (kidShown && window.KidReward && window.KidReward.whenDone) {
        try { window.KidReward.whenDone(function () { focusNextSoon(100); }); } catch (e6) { focusNextSoon(300); }
      } else {
        focusNextSoon(120);
      }
    } else {
      view.currentWrong++;
      view.wrongTotal++;
      view.combo = 0;
      if (!q._seenWrong) q._seenWrong = {};
      for (var wi = 0; wi < q.options.length; wi++) {
        if (q.options[wi] !== q.answer) q._seenWrong[q.options[wi]] = 1;
      }
      q.options = freshAdventureOptions(q);
      renderAdventureOptions(q);
      if (q.kind !== "reinforce" && view.currentWrong === 1) view.starWrong++;
      recordMistake(q, view.level.num);
      queueReinforcement(q);
      setFeedback("❌ 换一组新选项，再想一想～ " + questionHint(q), "bad");
      var firstWrong = view.currentWrong === 1;
      if (firstWrong) {
        var lossRes = window.notifyFirstWrong ? window.notifyFirstWrong() : null;
        view.currentCardLost = !!(lossRes && lossRes.deducted);
      }
      if (window.playAnswerSound) {
        try { window.playAnswerSound(false, 0, firstWrong ? { firstWrong: true, cardLost: !!view.currentCardLost } : undefined); } catch (e8) {}
      }
      var advBox = $("advOptions");
      if (window.QuizOptions && advBox) window.QuizOptions.focusFirst(advBox);
      tvRefreshSoon(50);
    }
  }
  function nextQuestion() {
    if (view.mode !== "play" || !view.currentAnswered) return;
    clearSpeakTimer();
    stopSpeakingSafe();
    if (view.qIndex + 1 < view.questions.length) {
      view.qIndex++;
      renderQuestion();
    } else {
      finishLevel();
    }
  }
  function finishLevel() {
    clearSpeakTimer();
    stopSpeakingSafe();
    var lv = view.level;
    if (!lv) { renderMap(); return; }
    var stars = view.starWrong === 0 ? 3 : (view.starWrong <= 2 ? 2 : 1);
    var prev = store.levels[lv.num];
    var bestStars = Math.max(stars, prev ? prev.stars : 0);
    store.levels[lv.num] = {
      done: 1, stars: bestStars,
      bestWrong: prev ? Math.min(prev.bestWrong, view.wrongTotal) : view.wrongTotal,
      last: Date.now()
    };
    store.lastPlayed = lv.num;
    var newStickers = [];
    for (var si = 0; si < ISLANDS.length; si++) {
      var isl = ISLANDS[si], isStars = islandStars(isl);
      for (var k = 0; k < isl.stickers.length; k++) {
        var sk = isl.stickers[k];
        if (!store.stickers[sk.id] && isStars >= sk.need) {
          store.stickers[sk.id] = Date.now();
          newStickers.push(sk);
        }
      }
    }
    saveStore();
    view.result = {
      levelNum: lv.num, title: lv.title, stars: stars, bestStars: bestStars,
      firstTryBase: view.firstTryBase, baseTotal: view.baseTotal,
      wrongTotal: view.wrongTotal, correct: view.sessionCorrect,
      newStickers: newStickers
    };
    view.mode = "result";
    syncPageMode();
    renderResult();
    if (window.playVictorySound) { try { window.playVictorySound(stars === 3); } catch (e) {} }
    updateEntry();
  }
  function renderResult() {
    var r = view.result, playEl = $("advPlayView"), resEl = $("advResultView");
    if (!r || !resEl) return;
    if (playEl) playEl.classList.add("hidden");
    resEl.classList.remove("hidden");
    var hasNext = r.levelNum < LEVELS.length;
    var h = "";
    h += '<div class="adv-result-card">' +
      '<div class="adv-result-emoji">' + (r.stars === 3 ? "🏆" : r.stars === 2 ? "🎉" : "🌟") + '</div>' +
      '<h2 class="adv-result-title">' + (r.stars === 3 ? "太厉害了，三颗星！" : "闯关成功！") + '</h2>' +
      '<p class="adv-result-sub">第 ' + r.levelNum + ' 关 · ' + escapeHtml(r.title) + '</p>' +
      '<div class="adv-result-stars" aria-label="获得 ' + r.stars + ' 颗星">' +
        '<span class="lit">' + repeat("★", r.stars) + '</span><span class="dim">' + repeat("☆", 3 - r.stars) + '</span>' +
      '</div>' +
      '<p class="adv-result-summary">本关答对 ' + r.correct + ' 题 · 首答正确 ' + r.firstTryBase + ' / ' + r.baseTotal + ' 题 · 答错 ' + r.wrongTotal + ' 次</p>';
    if (r.newStickers && r.newStickers.length) {
      h += '<div class="adv-result-reward"><b>🎉 解锁新贴纸！</b>';
      for (var i = 0; i < r.newStickers.length; i++) {
        h += '<span class="adv-result-sticker"><i>' + r.newStickers[i].icon + '</i>' + escapeHtml(r.newStickers[i].name) + '</span>';
      }
      h += '</div>';
    } else {
      h += '<div class="adv-result-progress">当前共 ⭐ ' + totalStars() + ' / ' + (LEVELS.length * 3) + ' · 🏅 贴纸 ' + stickerCount() + ' / 12</div>';
    }
    h += '<div class="adv-result-actions">';
    if (hasNext) h += '<button type="button" class="big-btn" id="advNextLevelBtn" data-adv-action="next-level">下一关：第 ' + (r.levelNum + 1) + ' 关 ➡</button>';
    h += '<button type="button" class="big-btn ' + (hasNext ? "ghost" : "") + '" id="advReplayBtn" data-adv-action="replay">🔁 再玩一次</button>' +
      '<button type="button" class="small-btn adv-map-btn" id="advMapBtn" data-adv-action="map">🗺️ 返回地图</button>' +
    '</div></div>';
    resEl.innerHTML = h;
    var screen = $("adventure-screen");
    if (screen) { try { screen.scrollTop = 0; } catch (e) {} }
    tvRefreshSoon(60);
  }

  // ---------- 生命周期与事件 ----------
  function openAdventure() {
    stopSpeakingSafe();
    renderMap();
    if (window.showScreen) window.showScreen("adventure");
    tvRefreshSoon(60);
  }
  function leaveCurrentToMap() {
    clearSpeakTimer();
    stopSpeakingSafe();
    flushGateCorrect();
    pausedForReward = false;
    view.mode = "map";
    syncPageMode();
    renderMap();
  }
  function handleBack() {
    if (view.mode === "play") { leaveCurrentToMap(); return true; }
    if (view.mode === "result") { renderMap(); return true; }
    return false;
  }
  function leave() {
    clearSpeakTimer();
    stopSpeakingSafe();
    flushGateCorrect();
    pausedForReward = false;
    if (view.mode === "play") view.mode = "idle";
    syncPageMode();
  }
  // 奖励选择页最高优先级：关卡进行中被奖励打断时暂停（不丢题、不重置），奖励结束后原题恢复
  function pauseForReward() {
    if (view.mode !== "play") { pausedForReward = false; return false; }
    if (!pausedForReward) {
      pausedForReward = true;
      clearSpeakTimer();
      stopSpeakingSafe();
      flushGateCorrect();
      syncPageMode();
    }
    return true;
  }
  function resumeAfterReward() {
    if (!pausedForReward) { syncPageMode(); return; }
    pausedForReward = false;
    syncPageMode();
    if (view.mode === "play" && view.current && !view.currentAnswered) {
      clearSpeakTimer();
      if (soundOn()) {
        var idx = view.qIndex;
        view.speakTimer = setTimeout(function () {
          view.speakTimer = null;
          if (pausedForReward || view.mode !== "play" || view.qIndex !== idx || view.currentAnswered) return;
          speakQuestion(view.current, false);
        }, 420);
      }
    }
    tvRefreshSoon(60);
  }
  function reset() {
    clearSpeakTimer();
    stopSpeakingSafe();
    if (gateFlushTimer) { clearTimeout(gateFlushTimer); gateFlushTimer = null; }
    pendingGateCorrect = 0;
    store = defaultStore();
    try { localStorage.removeItem(KEY); } catch (e) {}
    pausedForReward = false;
    view.mode = "map"; view.result = null; view.current = null;
    syncPageMode();
    if ($("adventure-screen") && $("adventure-screen").classList.contains("active")) renderMap();
    else updateEntry();
  }
  function onClick(e) {
    var target = e.target;
    while (target && target !== document && !(target.getAttribute && target.getAttribute("data-adv-action"))) target = target.parentNode;
    if (!target || target === document || !target.getAttribute) return;
    if (target.getAttribute("data-adv-open") === "1") { openAdventure(); return; }
    var action = target.getAttribute("data-adv-action");
    if (!action) return;
    if (action === "back-list") {
      flushGateCorrect(); updateEntry();
      if (window.showScreen) window.showScreen("list");
    } else if (action === "back-map") {
      leaveCurrentToMap();
    } else if (action === "continue") {
      startLevel(nextLevelNum());
    } else if (action === "level") {
      var num = parseInt(target.getAttribute("data-level"), 10);
      if (!num) return;
      if (!levelUnlocked(num)) {
        if (window.AdventureMap) window.AdventureMap.lockedFeedback($("advMapView"), target);
        return;
      }
      startLevel(num);
    } else if (action === "tap-char") {
      speakTapChar(target.getAttribute("data-text"));
    } else if (action === "speak") {
      speakQuestion(view.current, true);
    } else if (action === "option") {
      onOptionClick(target);
    } else if (action === "next") {
      nextQuestion();
    } else if (action === "replay") {
      if (view.result) startLevel(view.result.levelNum);
    } else if (action === "next-level") {
      if (view.result) startLevel(view.result.levelNum + 1);
    } else if (action === "map") {
      renderMap();
    }
  }
  function init() {
    collectAllChars();
    buildLevels();
    buildSafeWords();
    loadStore();
    updateEntry();
    var entry = $("advEntry");
    if (entry) entry.addEventListener("click", function (ev) { ev.preventDefault(); openAdventure(); });
    var screen = $("adventure-screen");
    if (screen) screen.addEventListener("click", onClick);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();

  window.AdventureApp = {
    open: openAdventure,
    leave: leave,
    handleBack: handleBack,
    reset: reset,
    updateEntry: updateEntry,
    isPlaying: function () { return view.mode === "play" && !pausedForReward; },
    pauseForReward: pauseForReward,
    resumeAfterReward: resumeAfterReward,
    isPausedForReward: function () { return pausedForReward; },
    getDebugState: function () {
      var q = view.current;
      return {
        mode: view.mode, level: view.level ? view.level.num : 0,
        qIndex: view.qIndex, qTotal: view.questions.length,
        template: q ? q.template : "", kind: q ? q.kind : "",
        ch: q ? q.ch : "", py: q ? q.py : "", word: q ? q.word : "",
        answer: q ? q.answer : "", options: q ? q.options.slice() : [],
        answered: view.currentAnswered, stars: view.result ? view.result.stars : 0,
        resultLevel: view.result ? view.result.levelNum : 0,
        gateCorrect: view.gateCorrect, pendingGateCorrect: pendingGateCorrect,
        levels: LEVELS.map(function (l) { return { num: l.num, title: l.title, chars: l.chars.slice(), lessonId: l.lessonId }; }),
        store: JSON.parse(JSON.stringify(store))
      };
    }
  };
})();
