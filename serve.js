// 本地静态服务器（用于预览 / PWA 测试）
// 支持 Range（视频拖动/续播）、常见静态资源 MIME 与基础缓存头
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PORT = process.env.PORT || 8080;
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".map": "application/json; charset=utf-8"
};

function send(res, code, body) {
  res.writeHead(code, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(body);
}

http.createServer((req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(req.url.split("?")[0]);
  } catch (e) {
    send(res, 400, "bad request");
    return;
  }
  if (urlPath === "/") urlPath = "/index.html";
  const filePath = path.resolve(ROOT, "." + path.sep + urlPath.replace(/^\/+/, ""));
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) { send(res, 403, "forbidden"); return; }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) { send(res, 404, "not found"); return; }
    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Accept-Ranges": "bytes",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
    };

    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (m) {
        let start = m[1] === "" ? null : parseInt(m[1], 10);
        let end = m[2] === "" ? null : parseInt(m[2], 10);
        if (start === null && end === null) { send(res, 416, "range not satisfiable"); return; }
        if (start === null) { start = Math.max(0, stat.size - end); end = stat.size - 1; }
        else if (end === null || end >= stat.size) { end = stat.size - 1; }
        if (start > end || start >= stat.size) {
          res.writeHead(416, { "Content-Range": "bytes */" + stat.size });
          res.end();
          return;
        }
        headers["Content-Range"] = "bytes " + start + "-" + end + "/" + stat.size;
        headers["Content-Length"] = end - start + 1;
        res.writeHead(206, headers);
        if (req.method === "HEAD") { res.end(); return; }
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }

    headers["Content-Length"] = stat.size;
    res.writeHead(200, headers);
    if (req.method === "HEAD") { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  });
}).listen(PORT, () => {
  console.log("识字闯关预览： http://localhost:" + PORT);
});