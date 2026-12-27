/* =========================================================
   应用内更新（v2.40.0）
   - 手机版 / 电视版：原生桥接检查 GitHub 最新 Release，并在大陆网络受限时自动回退到
     可直连的 update.json 元数据；下载优先走大陆加速镜像线路，多线路自动重试 + 大小/SHA-256 校验
   - 浏览器 / PWA：GitHub API 失败时同样回退元数据镜像，打开下载页优先使用镜像地址
   - 仅在 APK 内启用后台静默检查（12 小时节流），发现新版本时给设置按钮加红点
   ========================================================= */
(function () {
  "use strict";

  var REPO = "cuixinyuan666/shizi-chuangguan";
  var API_URL = "https://api.github.com/repos/" + REPO + "/releases/latest";
  var RELEASE_PAGE = "https://github.com/" + REPO + "/releases/latest";
  var CACHE_KEY = "shizi_update_cache_v1";
  var AUTO_CHECK_INTERVAL = 12 * 60 * 60 * 1000; // 12 小时后台检查一次
  var CACHE_FRESH = 10 * 60 * 1000; // 设置页 10 分钟内不重复自动检查
  var CHECK_TIMEOUT = 32000;
  var META_URLS = [
    "https://cdn.jsdelivr.net/gh/cuixinyuan666/shizi-chuangguan@main/update.json",
    "https://fastly.jsdelivr.net/gh/cuixinyuan666/shizi-chuangguan@main/update.json",
    "https://gcore.jsdelivr.net/gh/cuixinyuan666/shizi-chuangguan@main/update.json",
    "https://cdn.statically.io/gh/cuixinyuan666/shizi-chuangguan/main/update.json",
    "https://raw.githubusercontent.com/cuixinyuan666/shizi-chuangguan/main/update.json"
  ];
  var DEFAULT_MIRRORS = [
    "https://ghproxy.net/",
    "https://gh-proxy.com/",
    "https://gh-proxy.org/",
    "https://hk.gh-proxy.com/",
    "https://ghfast.top/",
    "https://ghproxy.cc/"
  ];
  var DEFAULT_STATUS = "点击「检查更新」获取最新版本；有新版本时可直接在应用内下载安装。";

  var $ = function (id) { return document.getElementById(id); };

  var state = {
    native: false,
    tv: false,
    current: "",
    info: null,
    latest: null,
    asset: null,
    available: false,
    noAsset: false,
    checking: false,
    downloading: false,
    downloaded: false,
    needPermission: false,
    installing: false,
    silent: false,
    lastError: "",
    statusText: "",
    statusKind: "",
    percent: 0,
    indeterminate: false,
    downloadedBytes: 0,
    totalBytes: 0,
    cacheAt: 0,
    mirrors: [],
    downloadUrls: [],
    checkTimer: null,
    checkSeq: 0
  };

  function normalizeVersion(v) {
    v = String(v == null ? "" : v).replace(/^\s+|\s+$/g, "");
    if (v.charAt(0) === "v" || v.charAt(0) === "V") v = v.slice(1);
    var cut = v.indexOf("-");
    if (cut > 0) v = v.slice(0, cut);
    return v;
  }

  function versionParts(v) {
    var m = String(normalizeVersion(v)).match(/\d+/g);
    if (!m) return [0, 0, 0];
    return [parseInt(m[0], 10) || 0, parseInt(m[1], 10) || 0, parseInt(m[2], 10) || 0];
  }

  function compareVersions(a, b) {
    var pa = versionParts(a), pb = versionParts(b);
    for (var i = 0; i < 3; i++) {
      if (pa[i] > pb[i]) return 1;
      if (pa[i] < pb[i]) return -1;
    }
    return 0;
  }

  function isNativeBridge() {
    return !!(window.ShiziAppUpdate && typeof window.ShiziAppUpdate.getAppInfo === "function");
  }

  function readInfo() {
    var nativeOn = isNativeBridge();
    var info = null;
    if (nativeOn) {
      try {
        var raw = window.ShiziAppUpdate.getAppInfo();
        info = typeof raw === "string" ? JSON.parse(raw) : raw;
      } catch (e) {
        info = null;
      }
    }
    var meta = document.querySelector ? document.querySelector('meta[name="app-version"]') : null;
    var webVersion = meta && meta.getAttribute("content") ? meta.getAttribute("content") : "2.49.0";
    var tv = info ? !!info.tv : !!window.__TV_EDITION__;
    var current = info && info.version ? info.version : webVersion;
    return {
      native: nativeOn,
      tv: tv,
      current: normalizeVersion(current),
      versionName: info && info.versionName ? info.versionName : normalizeVersion(current),
      versionCode: info && info.versionCode ? info.versionCode : 0,
      packageName: info && info.packageName ? info.packageName : ""
    };
  }

  function refreshInfo() {
    state.info = readInfo();
    state.native = state.info.native;
    state.tv = state.info.tv;
    state.current = state.info.current;
  }

  function editionLabel() {
    if (state.native) return state.tv ? "电视版" : "手机版";
    return state.tv ? "电视版 · 网页预览" : "网页版";
  }

  function isSettingsOpen() {
    var m = $("settingsModal");
    return !!(m && !m.classList.contains("hidden"));
  }

  function pickAsset(release, tv) {
    var assets = (release && release.assets) || [];
    var suffixes = tv ? ["-tv.apk", "_tv.apk", "tv.apk"] : ["-phone.apk", "_phone.apk", "phone.apk"];
    var i, j, name;
    for (j = 0; j < suffixes.length; j++) {
      for (i = 0; i < assets.length; i++) {
        name = String(assets[i].name || "").toLowerCase();
        if (name.length >= suffixes[j].length && name.slice(-suffixes[j].length) === suffixes[j]) return assets[i];
      }
    }
    var keyword = tv ? "tv" : "phone";
    for (i = 0; i < assets.length; i++) {
      name = String(assets[i].name || "").toLowerCase();
      if (name.slice(-4) === ".apk" && name.indexOf(keyword) >= 0) return assets[i];
    }
    return null;
  }

  function normalizeRelease(raw) {
    raw = raw || {};
    var tag = raw.tag || raw.tag_name || "";
    var assets = [];
    if (raw.assets && raw.assets.length) {
      for (var i = 0; i < raw.assets.length; i++) {
        var a = raw.assets[i] || {};
        assets.push({
          name: String(a.name || ""),
          url: String(a.browser_download_url || a.url || ""),
          size: Number(a.size) || 0,
          sha256: String(a.sha256 || a.sha || "")
        });
      }
    }
    return {
      tag: String(tag),
      version: normalizeVersion(raw.version || tag),
      name: String(raw.name || tag),
      notes: String(raw.notes || raw.body || ""),
      htmlUrl: String(raw.htmlUrl || raw.html_url || ""),
      assets: assets,
      mirrors: sanitizeMirrors(raw.mirrors)
    };
  }

  function sanitizeMirrors(list) {
    var out = [];
    if (!list || !list.length) return out;
    for (var i = 0; i < list.length && out.length < 8; i++) {
      var s = String(list[i] || "").replace(/^\s+|\s+$/g, "");
      if (!/^https:\/\/[^\/\s]+/i.test(s)) continue;
      if (s.charAt(s.length - 1) !== "/") s += "/";
      if (out.indexOf(s) < 0) out.push(s);
    }
    return out;
  }

  // update.json 元数据（大陆可直连的 jsDelivr / Statically 等）→ 标准 release 结构
  function normalizeMeta(raw) {
    raw = raw || {};
    var tag = String(raw.tag || "").replace(/^\s+|\s+$/g, "");
    var version = normalizeVersion(raw.version || tag);
    if (!tag && version) tag = "v" + version;
    if (!version) version = normalizeVersion(tag);
    var assets = [];
    var srcAssets = raw.assets || {};
    function pushAsset(a) {
      if (!a || !a.name) return;
      var url = String(a.url || "");
      if (!url && tag) url = "https://github.com/" + REPO + "/releases/download/" + tag + "/" + a.name;
      assets.push({
        name: String(a.name),
        url: url,
        size: Number(a.size) || 0,
        sha256: String(a.sha256 || a.sha || "")
      });
    }
    if (Object.prototype.toString.call(srcAssets) === "[object Array]") {
      for (var i = 0; i < srcAssets.length; i++) pushAsset(srcAssets[i]);
    } else {
      pushAsset(srcAssets.phone);
      pushAsset(srcAssets.tv);
    }
    return normalizeRelease({
      tag: tag,
      version: version,
      name: raw.name || tag,
      notes: raw.notes || "",
      htmlUrl: raw.htmlUrl || (tag ? "https://github.com/" + REPO + "/releases/tag/" + tag : RELEASE_PAGE),
      assets: assets,
      mirrors: raw.mirrors || DEFAULT_MIRRORS
    });
  }

  // 下载线路：大陆加速镜像在前，GitHub 官方直连放最后兜底
  function buildDownloadUrls(asset, mirrors) {
    var out = [];
    if (!asset || !asset.url) return out;
    var canonical = String(asset.url);
    var ms = sanitizeMirrors(mirrors);
    if (!ms.length) ms = sanitizeMirrors(DEFAULT_MIRRORS);
    for (var i = 0; i < ms.length; i++) {
      var u = ms[i] + canonical;
      if (out.indexOf(u) < 0) out.push(u);
    }
    if (out.indexOf(canonical) < 0) out.push(canonical);
    return out;
  }

  function preferredDownloadUrl() {
    if (state.downloadUrls && state.downloadUrls.length) return state.downloadUrls[0];
    if (state.asset && state.asset.url) {
      var urls = buildDownloadUrls(state.asset, state.mirrors);
      if (urls.length) return urls[0];
    }
    return (state.latest && state.latest.htmlUrl) || RELEASE_PAGE;
  }

  function cleanNotes(text) {
    text = String(text || "").replace(/\r/g, "");
    var lines = text.split("\n"), out = [];
    for (var i = 0; i < lines.length && out.length < 6; i++) {
      var line = lines[i].replace(/^\s+|\s+$/g, "");
      if (!line) continue;
      if (/^[-*_]{3,}$/.test(line)) continue;
      line = line.replace(/^#{1,6}\s*/, "").replace(/^[-*+]\s+/, "• ").replace(/\*\*/g, "").replace(/`/g, "");
      if (!line) continue;
      // 发布说明常以「更新内容 / 更新日志」开头，界面已有标题，避免重复
      if (!out.length && /^(更新内容|更新日志|更新说明|本次更新)[:：]?$/.test(line)) continue;
      if (/^(更新内容|更新日志|更新说明)[:：]/.test(line) && !out.length) line = line.replace(/^(更新内容|更新日志|更新说明)[:：]\s*/, "");
      if (!line) continue;
      out.push(line);
      if (out.join("\n").length > 240) break;
    }
    var result = out.join("\n");
    if (result.length > 260) result = result.slice(0, 260) + "…";
    return result;
  }

  function saveCache(release) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ checkedAt: Date.now(), release: release }));
    } catch (e) {}
  }

  function loadCache() {
    try {
      var raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || !obj.release || !obj.release.version) return null;
      return obj;
    } catch (e) {
      return null;
    }
  }

  function setStatus(text, kind) {
    state.statusText = text || "";
    state.statusKind = kind || "";
  }

  function resetDownloadState() {
    state.downloading = false;
    state.downloaded = false;
    state.needPermission = false;
    state.installing = false;
    state.percent = 0;
    state.indeterminate = false;
    state.downloadedBytes = 0;
    state.totalBytes = 0;
    state.lastError = "";
  }

  /** 根据 release 计算可更新状态与文案（不写缓存） */
  function applyRelease(release) {
    state.latest = release;
    state.available = compareVersions(release.version, state.current) > 0;
    state.asset = null;
    state.noAsset = false;
    state.lastError = "";
    state.mirrors = sanitizeMirrors(release.mirrors && release.mirrors.length ? release.mirrors : DEFAULT_MIRRORS);
    if (state.available) {
      state.asset = pickAsset(release, state.tv);
      if (state.asset) {
        setStatus("发现新版本 v" + release.version + "（当前 v" + state.current + "）", "new");
      } else {
        state.noAsset = true;
        state.available = false;
        setStatus("发现新版本 v" + release.version + "，但未找到适合本设备的" + (state.tv ? "电视版" : "手机版") + "安装包", "new");
      }
    } else {
      setStatus("已是最新版本 v" + state.current, "ok");
    }
  }

  function formatMB(bytes) {
    if (!bytes || bytes <= 0) return "0 MB";
    return (bytes / 1048576).toFixed(1) + " MB";
  }

  // ---------------------------------------------------------------------
  // 渲染设置页更新卡片
  // ---------------------------------------------------------------------
  function render() {
    var curEl = $("updateCurrent");
    if (curEl && state.current) curEl.textContent = "当前版本：v" + state.current + "（" + editionLabel() + "）";

    var hasAsset = !!(state.available && state.asset && state.latest);
    var badge = $("updateBadge");
    if (badge) badge.classList.toggle("hidden", !hasAsset);

    var settingsBtn = $("settingsBtn");
    if (settingsBtn) {
      settingsBtn.classList.toggle("has-update", hasAsset);
      settingsBtn.title = hasAsset ? "设置（发现新版本 v" + state.latest.version + "）" : "设置";
    }

    var status = $("updateStatus");
    if (status) {
      var text = state.checking ? "正在检查更新…" : (state.statusText || DEFAULT_STATUS);
      var kind = state.checking ? "" : (state.statusKind || "");
      status.textContent = text;
      status.className = "field-tip update-status" + (kind ? " " + kind : "");
    }

    var notes = $("updateNotes");
    if (notes) {
      var noteText = hasAsset ? cleanNotes(state.latest.notes) : "";
      if (noteText) {
        notes.textContent = "更新内容：\n" + noteText;
        notes.classList.remove("hidden");
      } else {
        notes.textContent = "";
        notes.classList.add("hidden");
      }
    }

    var wrap = $("updateProgressWrap"), bar = $("updateProgressBar");
    var showBar = state.downloading || state.downloaded || state.needPermission;
    if (wrap) {
      wrap.classList.toggle("hidden", !showBar);
      wrap.classList.toggle("indeterminate", !!(showBar && state.downloading && state.indeterminate));
    }
    if (bar) {
      var w = state.indeterminate && state.downloading ? 35 : Math.max(0, Math.min(100, Number(state.percent) || 0));
      bar.style.width = showBar ? w + "%" : "0%";
    }

    var btn = $("updateBtn");
    if (!btn) return;
    // 注意：不用 disabled 属性，避免电视端按钮变成不可聚焦后焦点跳回弹窗顶部
    btn.disabled = false;
    btn.classList.remove("primary", "is-busy");
    btn.removeAttribute("aria-disabled");
    var bridge = window.ShiziAppUpdate;
    var canNativeDownload = !!(bridge && typeof bridge.downloadAndInstall === "function");
    if (state.checking) {
      btn.classList.add("is-busy");
      btn.textContent = "⏳ 正在检查更新…";
    } else if (state.downloading) {
      btn.classList.add("is-busy");
      btn.textContent = "⏳ 正在下载更新…";
    } else if (hasAsset) {
      btn.classList.add("primary");
      if (canNativeDownload && (state.downloaded || state.needPermission || state.installing)) {
        btn.textContent = state.needPermission ? "📲 继续安装 v" + state.latest.version : "📲 重新安装 v" + state.latest.version;
      } else {
        btn.textContent = (canNativeDownload ? "⬇️ 下载并安装 v" : "⬇️ 前往下载 v") + state.latest.version;
      }
    } else if (state.noAsset) {
      btn.textContent = "🌐 查看发布页";
      if (!state.latest || !state.latest.htmlUrl) btn.setAttribute("aria-disabled", "true");
    } else if (state.lastError) {
      btn.textContent = "🔄 重试检查更新";
    } else if (state.latest) {
      btn.textContent = "🔄 重新检查更新";
    } else {
      btn.textContent = "🔄 检查更新";
    }
  }

  // ---------------------------------------------------------------------
  // 检查更新
  // ---------------------------------------------------------------------
  function clearCheckTimer() {
    if (state.checkTimer) {
      clearTimeout(state.checkTimer);
      state.checkTimer = null;
    }
  }

  function failCheck(message) {
    state.checking = false;
    clearCheckTimer();
    var msg = message || "无法连接更新服务器，请检查网络后重试";
    if (!state.silent || isSettingsOpen()) {
      state.lastError = msg;
      setStatus("检查失败：" + msg, "err");
    }
    state.silent = false;
    render();
  }

  function finishCheck(raw) {
    if (!state.checking) return;
    state.checking = false;
    clearCheckTimer();
    if (!raw || raw.ok === false) {
      failCheck(raw && raw.error ? raw.error : "");
      return;
    }
    var release = normalizeRelease(raw);
    if (!release.version) {
      failCheck("更新服务器返回的版本号无效");
      return;
    }
    resetDownloadState();
    state.silent = false;
    state.cacheAt = Date.now();
    saveCache(release);
    applyRelease(release);
    render();
  }

  function check(manual, silent) {
    if (state.checking || state.downloading) return;
    state.checking = true;
    state.silent = !!silent;
    state.lastError = "";
    state.checkSeq++;
    var seq = state.checkSeq;
    render();

    var bridge = window.ShiziAppUpdate;
    if (bridge && typeof bridge.checkLatest === "function") {
      state.checkTimer = setTimeout(function () {
        if (!state.checking || seq !== state.checkSeq) return;
        failCheck("检查更新超时，请稍后重试");
      }, CHECK_TIMEOUT);
      try {
        bridge.checkLatest();
      } catch (e) {
        failCheck("无法连接更新服务，请稍后重试");
      }
      return;
    }
    webCheck(seq);
  }

  function fetchJsonUrl(url, timeout, accept, cb) {
    var done = false;
    function fin(err, data) {
      if (done) return;
      done = true;
      cb(err, data);
    }
    try {
      var xhr = new XMLHttpRequest();
      xhr.open("GET", url, true);
      xhr.timeout = timeout || 8000;
      if (accept) xhr.setRequestHeader("Accept", accept);
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        if (xhr.status === 200) {
          try { fin(null, JSON.parse(xhr.responseText)); }
          catch (e) { fin("更新服务器返回数据异常"); }
        } else {
          fin("HTTP " + xhr.status);
        }
      };
      xhr.ontimeout = function () { fin("timeout"); };
      xhr.onerror = function () { fin("network"); };
      xhr.send();
    } catch (e) {
      fin("network");
    }
  }

  function webCheck(seq) {
    var done = false;
    function cb(err, data) {
      if (done) return;
      done = true;
      if (seq !== state.checkSeq || !state.checking) return;
      if (err) finishCheck({ ok: false, error: err });
      else finishCheck(data);
    }
    var metaIdx = 0;
    function tryMeta() {
      if (metaIdx >= META_URLS.length) {
        cb("无法连接更新服务器，请检查网络后重试");
        return;
      }
      var url = META_URLS[metaIdx++];
      fetchJsonUrl(url, 6000, "application/json, text/plain, */*", function (err, data) {
        if (!err && data && (data.version || data.tag)) {
          cb(null, normalizeMeta(data));
        } else {
          tryMeta();
        }
      });
    }
    // 先试 GitHub API（成功时信息最全），失败自动回退大陆可直连的元数据镜像
    fetchJsonUrl(API_URL, 7000, "application/vnd.github+json", function (err, data) {
      if (!err && data && (data.tag_name || data.version)) cb(null, data);
      else tryMeta();
    });
  }

  // ---------------------------------------------------------------------
  // 下载与安装
  // ---------------------------------------------------------------------
  function startNativeDownload() {
    var bridge = window.ShiziAppUpdate;
    if (!bridge || (typeof bridge.downloadAndInstall !== "function" && typeof bridge.downloadAndInstallFromSources !== "function") || !state.asset || !state.latest) return;
    resetDownloadState();
    state.downloading = true;
    state.percent = 0;
    state.indeterminate = false;
    state.downloadUrls = buildDownloadUrls(state.asset, state.mirrors);
    setStatus("准备下载 v" + state.latest.version + "…（已启用大陆加速线路，自动切换）", "");
    render();
    try {
      if (typeof bridge.downloadAndInstallFromSources === "function") {
        bridge.downloadAndInstallFromSources(
          state.asset.url,
          state.asset.name || "shizi-update.apk",
          state.latest.version,
          JSON.stringify(state.downloadUrls),
          state.asset.sha256 || "",
          String(state.asset.size || 0)
        );
      } else {
        bridge.downloadAndInstall(state.asset.url, state.asset.name || "shizi-update.apk", state.latest.version);
      }
    } catch (e) {
      onNativeEvent("error", "无法开始下载，请重试");
    }
  }

  function openWebDownload() {
    var url = preferredDownloadUrl();
    try {
      window.open(url, "_blank", "noopener");
      setStatus("已打开下载页面，下载 APK 后安装即可完成更新。", "new");
      render();
    } catch (e) {
      setStatus("无法打开下载页面，请手动访问 " + RELEASE_PAGE, "err");
      render();
    }
  }

  function onUpdateButtonClick() {
    if (state.checking || state.downloading) return;
    var bridge = window.ShiziAppUpdate;
    var canNativeDownload = !!(bridge && typeof bridge.downloadAndInstall === "function");
    if (state.available && state.asset && state.latest) {
      if (canNativeDownload) {
        if ((state.downloaded || state.needPermission || state.installing) && typeof bridge.retryInstall === "function") {
          state.lastError = "";
          setStatus(state.needPermission ? "请先允许「恩维安安」安装未知应用；授权后返回会自动继续安装。" : "正在打开系统安装界面…", "");
          render();
          try { bridge.retryInstall(); } catch (e) { onNativeEvent("error", "无法调起安装，请重试"); }
          return;
        }
        startNativeDownload();
      } else {
        openWebDownload();
      }
      return;
    }
    if (state.noAsset) {
      if (state.latest && state.latest.htmlUrl) {
        try { window.open(state.latest.htmlUrl, "_blank", "noopener"); } catch (e) {}
      }
      return;
    }
    check(true, false);
  }

  function onNativeCheck(jsonStr) {
    var data;
    try {
      data = typeof jsonStr === "string" ? JSON.parse(jsonStr) : jsonStr;
    } catch (e) {
      finishCheck({ ok: false, error: "更新服务器返回数据异常" });
      return;
    }
    finishCheck(data);
  }

  function onNativeProgress(percent, downloaded, total) {
    if (!state.downloading) return;
    var p = Number(percent);
    state.percent = isNaN(p) ? -1 : p;
    state.indeterminate = state.percent < 0;
    state.downloadedBytes = Number(downloaded) || 0;
    state.totalBytes = Number(total) || 0;
    var ver = state.latest ? state.latest.version : "";
    if (state.indeterminate) {
      setStatus("正在下载 v" + ver + "… 已下载 " + formatMB(state.downloadedBytes), "");
    } else {
      var extra = state.totalBytes > 0 ? "（" + formatMB(state.downloadedBytes) + " / " + formatMB(state.totalBytes) + "）" : "";
      setStatus("正在下载 v" + ver + "… " + state.percent + "%" + extra, "");
    }
    render();
  }

  function onNativeEvent(stage, message) {
    if (stage === "source") {
      if (state.downloading) {
        setStatus("正在下载 v" + (state.latest ? state.latest.version : "") + "… " + (message || "正在切换下载线路…"), "");
        render();
      }
      return;
    }
    if (stage === "downloaded") {
      state.downloading = false;
      state.downloaded = true;
      state.needPermission = false;
      state.installing = false;
      state.percent = 100;
      state.indeterminate = false;
      setStatus("下载完成，正在打开系统安装界面…", "ok");
    } else if (stage === "need_permission") {
      state.downloading = false;
      state.downloaded = true;
      state.needPermission = true;
      state.installing = false;
      state.percent = 100;
      state.indeterminate = false;
      setStatus("请允许「恩维安安」安装未知应用；授权后返回应用会自动继续安装。", "new");
    } else if (stage === "installing") {
      state.downloading = false;
      state.downloaded = true;
      state.needPermission = false;
      state.installing = true;
      state.percent = 100;
      state.indeterminate = false;
      setStatus("已打开系统安装界面，请按系统提示完成安装。", "ok");
    } else if (stage === "error") {
      state.downloading = false;
      state.downloaded = false;
      state.needPermission = false;
      state.installing = false;
      state.percent = 0;
      state.indeterminate = false;
      state.downloadUrls = [];
      var msg = message || "请检查网络后重试";
      state.lastError = msg;
      setStatus("更新失败：" + msg, "err");
    } else {
      return;
    }
    render();
  }

  // ---------------------------------------------------------------------
  // 设置页打开 / 初始化
  // ---------------------------------------------------------------------
  function applyCached(cache) {
    if (!cache || !cache.release || !cache.release.version) return false;
    state.cacheAt = Number(cache.checkedAt) || 0;
    applyRelease(normalizeRelease(cache.release));
    return true;
  }

  function onSettingsOpen() {
    refreshInfo();
    if (state.downloading || state.checking) {
      render();
      return;
    }
    if (state.latest) {
      render();
      if (state.available) return;
      if (state.cacheAt && Date.now() - state.cacheAt < CACHE_FRESH) return;
      if (state.native) check(false, false);
      return;
    }
    if (state.native) {
      check(false, false);
      return;
    }
    setStatus("点击「检查更新」获取最新版本；有新版本时可在浏览器中下载安装。", "");
    render();
  }

  function init() {
    refreshInfo();
    var cache = loadCache();
    if (cache) applyCached(cache);
    var btn = $("updateBtn");
    if (btn) btn.addEventListener("click", onUpdateButtonClick);
    render();

    if (state.native) {
      var stale = !state.cacheAt || Date.now() - state.cacheAt > AUTO_CHECK_INTERVAL;
      if (stale) {
        setTimeout(function () {
          if (!state.checking && !state.downloading && !isSettingsOpen()) check(false, true);
        }, 1800);
      }
    }
  }

  // 原生回调可能在页面脚本初始化前挂载，先定义全局入口
  window.__onAppUpdateCheck = onNativeCheck;
  window.__onAppUpdateProgress = onNativeProgress;
  window.__onAppUpdateEvent = onNativeEvent;

  window.AppUpdate = {
    check: function () { check(true, false); },
    onSettingsOpen: onSettingsOpen,
    isNative: isNativeBridge,
    getDebugState: function () {
      return {
        native: state.native,
        tv: state.tv,
        current: state.current,
        latest: state.latest ? state.latest.version : "",
        asset: state.asset ? state.asset.name : "",
        available: state.available,
        noAsset: state.noAsset,
        checking: state.checking,
        downloading: state.downloading,
        downloaded: state.downloaded,
        needPermission: state.needPermission,
        installing: state.installing,
        percent: state.percent,
        statusText: state.statusText,
        statusKind: state.statusKind,
        lastError: state.lastError,
        mirrors: state.mirrors,
        downloadUrls: state.downloadUrls
      };
    }
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();