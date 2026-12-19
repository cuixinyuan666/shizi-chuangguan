// 把网页资源复制到 www/ 目录，供 Capacitor 编译安卓 APP 使用
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const WWW = path.join(ROOT, "www");
const FILES = ["index.html", "manifest.webmanifest", "sw.js"];
const DIRS = ["css", "js", "assets", "games", "videos"];

function cp(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}
function cpDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name);
    const d = path.join(dst, e.name);
    if (e.isDirectory()) cpDir(s, d);
    else cp(s, d);
  }
}

fs.rmSync(WWW, { recursive: true, force: true });
fs.mkdirSync(WWW, { recursive: true });
FILES.forEach((f) => cp(path.join(ROOT, f), path.join(WWW, f)));
DIRS.forEach((d) => cpDir(path.join(ROOT, d), path.join(WWW, d)));
console.log("已生成 www/ 目录，可直接用 Capacitor 编译安卓 APP。");
