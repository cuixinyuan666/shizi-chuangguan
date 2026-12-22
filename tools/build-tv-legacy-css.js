/*
 * 为旧版 Android TV WebView（如 Android 6.0 乐视电视的 Chromium 55）生成
 * 兼容样式 css/tv-legacy.css。
 *
 * Chromium 55 不支持：CSS Grid、clamp()/min()/max()、Flex gap、inset、aspect-ratio、dvh。
 * 处理方式：按 1280×720（1080p 电视 dpr=1.5 时的逻辑视口）把现代 CSS 函数求值为 px；
 * Grid 改成 flex-wrap 等分列；Flex gap 改成子元素 margin；统一加 body.tv-mode 前缀，
 * 并包在 @supports not (display: grid) 中，手机版与支持 Grid 的现代电视版完全不受影响。
 *
 * 运行：node tools/build-tv-legacy-css.js
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const VPW = 1280;
const VPH = 720;
const TV_VARS = {
  "--tv-pad": "clamp(18px, 2.4vw, 48px)",
  "--tv-gap": "clamp(10px, 1.25vw, 26px)"
};

function fmt(n) {
  if (Math.abs(n) < 0.005) return "0px";
  return (Math.round(n * 100) / 100) + "px";
}
function toPx(expr) {
  let s = String(expr).trim();
  if (!s) return null;
  let mm = /^calc\(([\s\S]*)\)$/.exec(s);
  if (mm) s = mm[1].trim();
  s = s.replace(/(\d*\.?\d+)(px|vw|vh)/g, function (_, num, unit) {
    const v = parseFloat(num);
    if (unit === "px") return String(v);
    if (unit === "vw") return String(v * VPW / 100);
    return String(v * VPH / 100);
  });
  if (/[a-zA-Z%]/.test(s)) return null;
  if (!/^[\d\s+\-*/().]+$/.test(s)) return null;
  try {
    const val = Function('"use strict";return (' + s + ");")();
    return typeof val === "number" && isFinite(val) ? val : null;
  } catch (e) { return null; }
}
function splitTop(str, sep) {
  const out = [];
  let depth = 0, cur = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (depth === 0 && (sep === "," ? ch === "," : /\s/.test(ch))) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
// 递归求值 clamp()/min()/max()，calc() 保持原样（Chrome 55 支持 calc）
function resolveFuncs(str) {
  let out = "";
  let i = 0;
  while (i < str.length) {
    const rest = str.slice(i);
    const m = /^(clamp|min|max)\(/.exec(rest);
    if (m) {
      const name = m[1];
      let depth = 0, j = i + name.length;
      for (; j < str.length; j++) {
        if (str[j] === "(") depth++;
        else if (str[j] === ")") { depth--; if (depth === 0) break; }
      }
      if (j < str.length) {
        const inner = str.slice(i + name.length + 1, j);
        const args = splitTop(inner, ",").map(resolveFuncs);
        const nums = args.map(toPx);
        if (nums.every(function (n) { return n !== null; })) {
          let v;
          if (name === "clamp" && nums.length === 3) v = Math.max(nums[0], Math.min(nums[1], nums[2]));
          else if (name === "min") v = Math.min.apply(null, nums);
          else v = Math.max.apply(null, nums);
          out += fmt(v);
        } else {
          out += name + "(" + args.join(", ") + ")";
        }
        i = j + 1;
        continue;
      }
    }
    out += str[i];
    i++;
  }
  return out;
}
function applyVars(value) {
  let v = value;
  Object.keys(TV_VARS).forEach(function (k) {
    const px = toPx(resolveFuncs(TV_VARS[k]));
    v = v.split("var(" + k + ")").join(fmt(px));
  });
  return v.replace(/(\d)dvh\b/g, "$1vh").replace(/\bdvh\b/g, "vh");
}
function cleanValue(value) {
  return resolveFuncs(applyVars(value.trim()));
}

function parseDecls(text) {
  const out = [];
  splitTopSemi(text).forEach(function (part) {
    const idx = part.indexOf(":");
    if (idx < 0) return;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (!prop || !val) return;
    out.push({ prop, val });
  });
  return out;
}
function splitTopSemi(str) {
  const out = [];
  let depth = 0, cur = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (depth === 0 && ch === ";") { if (cur.trim()) out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// 解析 CSS 为树：[{type:'rule', selector, decls}] 或 {type:'at', pre, children}
function parseCSS(css) {
  // 去掉注释，但保留字符串里的内容（本工程 CSS 无 URL 注释冲突）
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let i = 0;
  function parseBlock(stopAtBrace) {
    const nodes = [];
    let pre = "";
    while (i < css.length) {
      const ch = css[i];
      if (ch === "{") {
        i++;
        const start = i;
        let depth = 1;
        while (i < css.length && depth > 0) {
          if (css[i] === "{") depth++;
          else if (css[i] === "}") depth--;
          i++;
        }
        const body = css.slice(start, i - 1);
        const head = pre.trim();
        pre = "";
        if (!head) continue;
        if (/^@(media|supports)/i.test(head)) {
          const saved = i;
          const sub = parseInner(body);
          nodes.push({ type: "at", pre: head, children: sub });
        } else if (/^@(keyframes|-webkit-keyframes|font-face)/i.test(head)) {
          // 忽略
        } else {
          nodes.push({ type: "rule", selector: head, decls: parseDecls(body) });
        }
      } else if (ch === "}" && stopAtBrace) {
        i++;
        return nodes;
      } else {
        pre += ch;
        i++;
      }
    }
    return nodes;
  }
  function parseInner(text) {
    // 单独解析 @media 内部规则（支持嵌套一层）
    const savedCSS = css, savedI = i;
    // 这里用简易方式：直接对 body 字符串临时替换全局变量后解析
    const subNodes = parseCSSFragment(text);
    return subNodes;
  }
  return parseBlock(false);
}
// 独立解析一段 CSS（给 @media 内层使用）
function parseCSSFragment(text) {
  const saved = parseCSSTextForFragment(text);
  return saved;
}
function parseCSSTextForFragment(text) {
  text = text.trim();
  const nodes = [];
  let i = 0, pre = "";
  while (i < text.length) {
    const ch = text[i];
    if (ch === "{") {
      i++;
      const start = i;
      let depth = 1;
      while (i < text.length && depth > 0) {
        if (text[i] === "{") depth++;
        else if (text[i] === "}") depth--;
        i++;
      }
      const body = text.slice(start, i - 1);
      const head = pre.trim();
      pre = "";
      if (!head) continue;
      if (/^@(media|supports)/i.test(head)) {
        nodes.push({ type: "at", pre: head, children: parseCSSTextForFragment(body) });
      } else if (!/^@(keyframes|-webkit-keyframes|font-face)/i.test(head)) {
        nodes.push({ type: "rule", selector: head, decls: parseDecls(body) });
      }
    } else {
      pre += ch;
      i++;
    }
  }
  return nodes;
}

function isSkippableBaseSelector(part) {
  const p = part.trim();
  if (!p) return true;
  if (p === "*" || p === "html" || p === "body") return true;
  if (/^:root\b/.test(p)) return true;
  if (/^body\[/.test(p)) return true;
  if (/^body\.(?!cet46-mode)/.test(p)) return true;
  if (/^(html|body)\b/.test(p) && !/^body\.cet46-mode/.test(p)) {
    // html, body 或 body 单独选择器：跳过
    if (/^(html|body)(\s|,|$)/.test(p)) return true;
  }
  return false;
}
function prefixBaseSelector(sel) {
  const parts = splitSelectorList(sel);
  const out = [];
  parts.forEach(function (raw) {
    const p = raw.trim();
    if (isSkippableBaseSelector(p)) return;
    if (/^body\.cet46-mode\b/.test(p)) out.push(p.replace(/^body\.cet46-mode\b/, "body.tv-mode.cet46-mode"));
    else out.push("body.tv-mode " + p);
  });
  return out;
}
function splitSelectorList(sel) {
  const out = [];
  let depth = 0, cur = "";
  for (let i = 0; i < sel.length; i++) {
    const ch = sel[i];
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    if (depth === 0 && ch === ",") { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function normalizeSelectors(rule, source) {
  if (source === "tv") return splitSelectorList(rule.selector).map(function (s) { return s.trim(); }).filter(Boolean);
  return prefixBaseSelector(rule.selector);
}

function countCols(tpl) {
  if (!tpl) return 0;
  const t = tpl.trim();
  let m = /^repeat\(\s*(\d+)\s*,/.exec(t);
  if (m) return parseInt(m[1], 10);
  return splitTop(t, " ").filter(function (x) { return x; }).length;
}
function gapPx(val) {
  if (!val) return 0;
  const first = splitTop(val, " ")[0];
  const n = toPx(first);
  return n === null ? 0 : n;
}

function generate() {
  const baseNodes = parseCSS(fs.readFileSync(path.join(ROOT, "css/style.css"), "utf8"));
  const tvNodes = parseCSS(fs.readFileSync(path.join(ROOT, "css/tv.css"), "utf8"));
  const flexMap = {};
  const gridMap = {};
  const out = [];
  const warnings = [];

  function lookupFlex(sel) {
    if (flexMap[sel]) return flexMap[sel];
    let best = null, bestLen = -1;
    Object.keys(flexMap).forEach(function (k) {
      if (!k.startsWith("body.tv-mode")) return;
      const suffix = k.slice("body.tv-mode ".length);
      if (suffix && (sel === k || sel.endsWith(" " + suffix))) {
        if (suffix.length > bestLen) { best = flexMap[k]; bestLen = suffix.length; }
      }
    });
    return best;
  }
  function emitNormalDecls(decls) {
    const lines = [];
    for (const d of decls) {
      if (d.prop === "display" && d.val.trim() === "grid") continue;
      if (d.prop.startsWith("grid-")) continue;
      if (d.prop === "gap" || d.prop === "row-gap" || d.prop === "column-gap") continue;
      if (d.prop === "aspect-ratio") continue;
      if (d.prop === "inset") {
        const v = cleanValue(d.val);
        lines.push("  top: " + v + "; right: " + v + "; bottom: " + v + "; left: " + v + ";");
        continue;
      }
      let val = cleanValue(d.val);
      if (/\b(clamp|min|max)\(/.test(val)) {
        if (val.includes("%")) continue; // min(540px, 100%) 等百分比混合，旧版保持原值忽略即可
        warnings.push("unresolved function in " + d.prop + ": " + d.val + " => " + val);
        continue;
      }
      lines.push("  " + d.prop + ": " + val + ";");
    }
    return lines;
  }

  function processRule(rule, source, mediaPrefix) {
    const sels = normalizeSelectors(rule, source);
    if (!sels.length) return;
    const declMap = {};
    rule.decls.forEach(function (d) { declMap[d.prop] = d.val; });
    const hasGridDisplay = /(^|;)\s*display:\s*grid/.test("") || (declMap.display && declMap.display.trim() === "grid");
    const hasGridTpl = !!declMap["grid-template-columns"];
    const hasGap = declMap.gap !== undefined;
    const flexDisplay = declMap.display && /^(inline-)?flex$/.test(declMap.display.trim());

    sels.forEach(function (sel) {
      let isGrid = false;
      if (sel === "body.tv-mode #home-screen.active" || sel === "body.tv-mode #home-screen.active ") {
        // 首页双栏用 float 手工布局，见文件末尾
        return;
      }
      if (hasGridDisplay || hasGridTpl) {
        isGrid = true;
        const prev = gridMap[sel] || { cols: 2, gap: 0 };
        const cols = hasGridTpl ? countCols(declMap["grid-template-columns"]) || prev.cols : prev.cols;
        const gap = hasGap ? gapPx(cleanValue(declMap.gap)) : prev.gap;
        gridMap[sel] = { cols, gap };
        delete flexMap[sel];
        emitGrid(sel, cols, gap, mediaPrefix);
      } else if (hasGap && gridMap[sel]) {
        isGrid = true;
        const prev = gridMap[sel];
        const gap = gapPx(cleanValue(declMap.gap));
        gridMap[sel] = { cols: prev.cols, gap };
        emitGrid(sel, prev.cols, gap, mediaPrefix);
      }

      if (flexDisplay || declMap["flex-direction"] || declMap["flex-wrap"]) {
        const prev = flexDisplay ? { dir: "row", wrap: false } : (flexMap[sel] || lookupFlex(sel) || { dir: "row", wrap: false });
        const dir = declMap["flex-direction"] ? (declMap["flex-direction"].trim().startsWith("column") ? "column" : "row") : prev.dir;
        const wrap = declMap["flex-wrap"] ? (declMap["flex-wrap"].indexOf("wrap") >= 0) : prev.wrap;
        flexMap[sel] = { dir, wrap };
      }
      if (hasGap && !isGrid) {
        const info = flexMap[sel] || lookupFlex(sel);
        if (!info) {
          warnings.push("gap without flex info: " + sel);
        } else {
          const g = gapPx(cleanValue(declMap.gap));
          if (g > 0) {
            const gp = fmt(g);
            if (info.dir === "column") {
              out.push(mediaPrefix + sel + " > * + * { margin-top: " + gp + "; }");
            } else if (info.wrap) {
              out.push(mediaPrefix + sel + " > * { margin-right: " + gp + "; margin-bottom: " + gp + "; }");
              out.push(mediaPrefix + sel + " > *:last-child { margin-right: 0; }");
            } else {
              out.push(mediaPrefix + sel + " > * + * { margin-left: " + gp + "; }");
            }
          }
        }
      }

      const lines = emitNormalDecls(rule.decls);
      if (lines.length) out.push(mediaPrefix + sel + " {\n" + lines.join("\n") + "\n}");
    });
  }

  function emitGrid(sel, cols, gap, mediaPrefix) {
    if (cols < 1) cols = 1;
    const g = gap || 0;
    out.push(mediaPrefix + sel + " {\n  display: flex; flex-direction: row; flex-wrap: wrap; align-items: stretch; align-content: flex-start;\n}");
    if (cols === 1) {
      out.push(mediaPrefix + sel + " > * { flex: 0 0 100%; width: 100%; max-width: 100%; min-width: 0; margin-left: 0; margin-right: 0; margin-bottom: " + fmt(g) + "; }");
      return;
    }
    const basis = "calc((100% - " + fmt((cols - 1) * g) + ") / " + cols + ")";
    out.push(mediaPrefix + sel + " > * { flex: 0 0 " + basis + "; width: " + basis + "; max-width: none; min-width: 0; margin-left: 0; margin-top: 0; margin-right: " + fmt(g) + "; margin-bottom: " + fmt(g) + "; }");
    out.push(mediaPrefix + sel + " > *:nth-child(" + cols + "n) { margin-right: 0; }");
  }

  function processNodes(nodes, source, mediaPrefix) {
    nodes.forEach(function (node) {
      if (node.type === "rule") processRule(node, source, mediaPrefix);
      else if (node.type === "at") {
        // 仅处理会命中的媒体查询；小屏宽度查询在电视上不会生效，也一并输出
        out.push(mediaPrefix + node.pre + " {");
        processNodes(node.children, source, mediaPrefix + "  ");
        out.push(mediaPrefix + "}");
      }
    });
  }

  processNodes(baseNodes, "base", "");
  processNodes(tvNodes, "tv", "");

  // ---------- 手工补充：首页 float 双栏、游戏中心网格、隐藏调试入口等 ----------
  const manual = `
/* 首页：float 实现左主卡 + 右三块 + 底部四六级通栏 */
body.tv-mode #home-screen.active {
  display: block;
  overflow-y: auto;
  padding-top: 14px;
  padding-bottom: 18px;
}
body.tv-mode #home-screen.active .home-card {
  float: left;
  width: 52%;
  margin: 0 2% 0 0;
  padding: 18px 22px;
  min-height: 0;
  justify-content: flex-start;
}
body.tv-mode #home-screen.active .review-card {
  width: 46%;
  margin: 0 0 12px 54%;
  padding: 14px 18px;
}
body.tv-mode #home-screen.active .home-tools {
  width: 46%;
  margin: 0 0 12px 54%;
}
body.tv-mode #home-screen.active #tvHomeTips {
  width: 46%;
  margin: 0 0 12px 54%;
  padding: 12px 16px;
}
body.tv-mode #home-screen.active #homeGoCet46 {
  clear: both;
  width: 100%;
  margin: 12px 0 0;
  padding: 10px 18px;
}
body.tv-mode #home-screen.active::after { content: ""; display: block; clear: both; }
body.tv-mode .debug-entry { display: none !important; }

/* 游戏中心：提示条通栏，其余 3 列 */
body.tv-mode .game-list > .game-count-tip {
  flex: 0 0 100%;
  width: 100%;
  margin: 0 0 10px;
}
body.tv-mode .game-list > .game-card {
  flex: 0 0 calc((100% - 32px) / 3);
  width: calc((100% - 32px) / 3);
  margin: 0 16px 16px 0;
}
body.tv-mode .game-list > .game-card:nth-child(3n + 1) { margin-right: 0; }

/* 选项、题目等文本不被 grid 转 flex 后压缩 */
body.tv-mode .home-subjects > *,
body.tv-mode .home-tools > *,
body.tv-mode .lesson-grid > *,
body.tv-mode .options-grid > *,
body.tv-mode .math-topics > *,
body.tv-mode .math-list > *,
body.tv-mode .math-answer-area > *,
body.tv-mode .english-list > *,
body.tv-mode .en-letter-grid > *,
body.tv-mode .en-word-grid > *,
body.tv-mode .cet-article-list > *,
body.tv-mode .cet-dashboard > *,
body.tv-mode .cet-rate-row > *,
body.tv-mode .cet-profile-grid > *,
body.tv-mode .cet-daily-opts > *,
body.tv-mode .cet-new-options > *,
body.tv-mode .cet-quiz-options > * { min-width: 0; }

/* 视频弹窗：旧 WebView 无 aspect-ratio，直接按 9:16 给固定宽 */
body.tv-mode .reward-video {
  height: 84vh;
  width: 47.25vh;
  max-height: calc(100vh - 72px);
  max-width: 42vw;
}
/* 电视版 16:9 横屏联网视频（兔小贝等）：旧 WebView 无 aspect-ratio/min()，直接按 16:9 给固定宽 */
body.tv-mode #rewardVideoWrap.landscape-video .video-stage {
  padding: 52px 0 30px;
  box-sizing: border-box;
}
body.tv-mode #rewardVideoWrap.landscape-video .reward-video {
  height: 78vh;
  width: 138.67vh;
  max-height: calc(100vh - 100px);
  max-width: 88vw;
}
body.tv-mode #rewardVideoWrap.landscape-video .tv-video-side { opacity: 0; visibility: hidden; }

/* 常识章节：先记一记完整显示，不被固定高度的章节页压缩裁切 */
body.tv-mode .gen-facts {
  flex: 0 0 auto;
  flex-shrink: 0;
  max-height: 140px;
}

/* 英语课程等卡片图标裁剪，防止多人物 ZWJ emoji 溢出覆盖标题 */
body.tv-mode .tc-icon,
body.tv-mode .en-lesson-card .tc-icon {
  overflow: hidden;
  white-space: nowrap;
  max-width: 56px;
  max-height: 56px;
  line-height: 1;
}

/* 设置弹窗家长控制：数字输入框替换为遥控器 +/- 步进按钮 */
body.tv-mode .tv-number-input { display: none !important; }
body.tv-mode .tv-stepper { display: inline-flex; align-items: center; gap: 8px; vertical-align: middle; }
body.tv-mode .tv-step-btn {
  min-width: 44px; min-height: 44px; padding: 0 10px;
  border: 2px solid #cfe3ff; border-radius: 10px;
  background: #fff; color: #2568a8;
  font-size: 26px; font-weight: 900; line-height: 1;
}
body.tv-mode .tv-step-btn:focus { outline: 4px solid #ffb020; outline-offset: 2px; border-color: #4fa3e8; }
body.tv-mode .tv-step-btn[disabled] { opacity: .35; }
body.tv-mode .tv-step-val { min-width: 86px; text-align: center; font-weight: 900; font-size: 18px; }

/* v2.24 电视版清爽首页：隐藏旧首页卡片，改用 #tvHome 大功能块 + 底部工具栏 */
body.tv-mode #home-screen.active {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: auto;
  min-height: 0;
  overflow: hidden;
  padding: 12px 4vw 16px;
}
body.tv-mode #home-screen.active > .home-card,
body.tv-mode #home-screen.active > .review-card,
body.tv-mode #home-screen.active > .home-tools,
body.tv-mode #home-screen.active > #homeGoCet46,
body.tv-mode #home-screen.active > #tvHomeTips { display: none !important; }
body.tv-mode #home-screen.active::after { display: none; }
body.tv-mode #home-screen.active #tvHome {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  gap: 14px;
}
body.tv-mode #home-screen.active .tv-home-head { flex: 0 0 auto; }
body.tv-mode #home-screen.active .tv-home-grid {
  flex: 1 1 auto;
  min-height: 0;
  align-content: stretch;
}
body.tv-mode #home-screen.active .tv-home-grid > .tv-tile { min-height: 108px; }
body.tv-mode #home-screen.active .tv-home-util { flex: 0 0 auto; }
`;
  const header = "/* 自动生成：node tools/build-tv-legacy-css.js —— 请勿手工编辑，改 css/style.css 或 css/tv.css 后重新生成 */\n";
  return header + "@supports not (display: grid) {\n" + out.join("\n") + "\n" + manual + "\n}\n__WARNINGS__\n" + JSON.stringify(warnings, null, 2);
}

const result = generate();
const parts = result.split("__WARNINGS__");
const cssOut = parts[0];
const warnings = JSON.parse(parts[1]);
fs.writeFileSync(path.join(ROOT, "css/tv-legacy.css"), cssOut);
console.log("生成 css/tv-legacy.css，共 " + cssOut.split("\n").length + " 行");
if (warnings.length) {
  console.log("警告 " + warnings.length + " 条：");
  [...new Set(warnings)].slice(0, 40).forEach(function (w) { console.log(" - " + w); });
}