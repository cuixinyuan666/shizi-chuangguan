package com.cuixinyuan666.shizi;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 应用内更新桥接（手机版 / 电视版通用）：
 * - 检查 GitHub 最新 Release（大陆可直连的镜像元数据 update.json 兜底，API 与 releases/latest 重定向也会尝试）
 * - 应用内 HTTPS 下载对应版本 APK：优先使用大陆可用镜像线路，逐条自动重试切换，最后回退 GitHub 官方线路
 * - 下载完成后校验文件大小与 SHA-256，防镜像返回错误页面或半截文件
 * - 通过 FileProvider 调起系统安装界面；Android 8+ 引导授权「安装未知应用」
 *
 * 仅暴露给本地 assets 页面；下载地址严格限制在本仓库 Release 资源及其白名单镜像前缀。
 */
public class AppUpdateBridge {
    private static final String REPO = "cuixinyuan666/shizi-chuangguan";
    private static final String API_URL = "https://api.github.com/repos/" + REPO + "/releases/latest";
    private static final String LATEST_PAGE_URL = "https://github.com/" + REPO + "/releases/latest";
    private static final String ASSET_PREFIX = "/" + REPO + "/releases/download/";
    private static final int MAX_REDIRECTS = 7;
    private static final long CHECK_DEADLINE_MS = 24000;

    // 大陆可访问的更新元数据地址（jsDelivr / Statically / raw GitHub）
    private static final String[] META_URLS = {
            "https://cdn.jsdelivr.net/gh/" + REPO + "@main/update.json",
            "https://fastly.jsdelivr.net/gh/" + REPO + "@main/update.json",
            "https://gcore.jsdelivr.net/gh/" + REPO + "@main/update.json",
            "https://cdn.statically.io/gh/" + REPO + "/main/update.json",
            "https://raw.githubusercontent.com/" + REPO + "/main/update.json"
    };

    // GitHub Release 大文件加速镜像前缀（大陆网络免 VPN 可用；镜像不可用时自动切换）
    private static final String[] DEFAULT_MIRROR_PREFIXES = {
            "https://ghproxy.net/",
            "https://gh-proxy.com/",
            "https://gh-proxy.org/",
            "https://hk.gh-proxy.com/",
            "https://ghfast.top/",
            "https://ghproxy.cc/"
    };
    private static final Set<String> MIRROR_HOSTS = new HashSet<String>(Arrays.asList(
            "ghproxy.net", "gh-proxy.com", "gh-proxy.org", "hk.gh-proxy.com",
            "ghfast.top", "ghproxy.cc", "mirror.ghproxy.com", "gh.llkk.cc", "github.moeyy.xyz"
    ));

    private final Activity activity;
    private final WebView webView;
    private final Object lock = new Object();

    private volatile boolean destroyed = false;
    private volatile boolean checking = false;
    private volatile boolean downloading = false;
    private volatile String lastApkPath = null;
    private volatile String pendingPermissionPath = null;

    public AppUpdateBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
    }

    public void onHostResume() {
        if (destroyed) return;
        final String pending = pendingPermissionPath;
        if (pending == null) return;
        if (!hasInstallPermission()) return; // 用户还没授权，等待再次点击「继续安装」
        File apk = new File(pending);
        if (!apk.exists() || apk.length() <= 0) {
            pendingPermissionPath = null;
            emitEvent("error", "安装包不存在，请重新下载");
            return;
        }
        pendingPermissionPath = null;
        lastApkPath = apk.getAbsolutePath();
        installApk(apk);
    }

    public void onHostDestroy() {
        destroyed = true;
    }

    /** 返回当前安装包版本信息（同步给网页读取）。 */
    @JavascriptInterface
    public String getAppInfo() {
        JSONObject out = new JSONObject();
        try {
            PackageInfo info = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
            String versionName = info.versionName == null ? "" : info.versionName;
            long versionCode = Build.VERSION.SDK_INT >= 28 ? info.getLongVersionCode() : (long) info.versionCode;
            String baseVersion = versionName.endsWith("-tv")
                    ? versionName.substring(0, versionName.length() - 3) : versionName;
            out.put("versionName", versionName);
            out.put("version", baseVersion);
            out.put("versionCode", versionCode);
            out.put("packageName", activity.getPackageName());
            out.put("tv", isTvEdition());
            out.put("platform", "android");
        } catch (Throwable t) {
            try {
                out.put("versionName", "");
                out.put("version", "");
                out.put("versionCode", 0);
                out.put("packageName", activity.getPackageName());
                out.put("tv", isTvEdition());
                out.put("platform", "android");
            } catch (Throwable ignored) {
            }
        }
        return out.toString();
    }

    /** 异步检查最新版本，完成后调用 window.__onAppUpdateCheck(jsonString)。 */
    @JavascriptInterface
    public void checkLatest() {
        if (destroyed) return;
        synchronized (lock) {
            if (checking) return;
            checking = true;
        }
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                JSONObject result;
                try {
                    result = fetchLatestRelease();
                } catch (Exception e) {
                    result = new JSONObject();
                    try {
                        result.put("ok", false);
                        result.put("error", "无法连接更新服务器，请检查网络后重试");
                        result.put("detail", e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage());
                    } catch (Throwable ignored) {
                    }
                } finally {
                    checking = false;
                }
                emitCheckResult(result.toString());
            }
        }, "app-update-check");
        t.start();
    }

    /**
     * 兼容旧入口：仅传入 GitHub 官方地址，由原生自动补充默认大陆加速镜像。
     */
    @JavascriptInterface
    public void downloadAndInstall(final String url, final String fileName, final String version) {
        downloadAndInstallFromSources(url, fileName, version, null, "", "0");
    }

    /**
     * 下载并调起安装（支持大陆免 VPN 多线路下载）。
     *
     * @param url        GitHub Release 的 APK 官方下载地址（必须为本仓库 releases/download 下的 https 地址）
     * @param fileName   安装包文件名（仅保留安全字符，必须以 .apk 结尾）
     * @param version    目标版本号（仅用于文案/校验，可空）
     * @param urlsJson   候选下载地址 JSON 数组（镜像前缀 + 官方地址，全部需要白名单校验）
     * @param sha256     期望的 APK SHA-256（可空；非空时下载完成后必须匹配）
     * @param expectedSizeStr 期望的 APK 字节数（可空/0 时不校验）
     */
    @JavascriptInterface
    public void downloadAndInstallFromSources(final String url, final String fileName, final String version,
                                              final String urlsJson, final String sha256, final String expectedSizeStr) {
        if (destroyed) return;
        if (url == null || !isAllowedAssetUrl(url)) {
            emitEvent("error", "下载地址无效，仅支持从本应用 GitHub Release 更新");
            return;
        }
        final List<String> sources = buildDownloadSources(url, urlsJson);
        final long expectedSize = parseLongSafe(expectedSizeStr, 0);
        final String expectedSha = normalizeSha(sha256);
        synchronized (lock) {
            if (downloading) {
                emitEvent("error", "正在下载更新，请稍候");
                return;
            }
            downloading = true;
        }
        lastApkPath = null;
        pendingPermissionPath = null;
        final String safeName = sanitizeApkName(fileName);
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                File part = null;
                File target = null;
                Exception lastError = null;
                try {
                    File dir = new File(activity.getCacheDir(), "updates");
                    if (!dir.exists() && !dir.mkdirs()) throw new IOException("无法创建更新缓存目录");
                    cleanOldUpdateFiles(dir);
                    target = new File(dir, safeName);
                    part = new File(dir, safeName + ".part");

                    for (int i = 0; i < sources.size(); i++) {
                        if (destroyed) return;
                        String source = sources.get(i);
                        boolean mirrorSource = !isAllowedAssetUrl(source);
                        try {
                            if (part.exists()) part.delete();
                            emitEvent("source", "正在连接下载线路 " + (i + 1) + " / " + sources.size() + "…");
                            emitProgress(0, 0, expectedSize);
                            long total = downloadFromSource(source, part, expectedSize, expectedSha, mirrorSource);
                            if (!part.exists() || part.length() <= 0) throw new IOException("下载的安装包为空");
                            if (target.exists()) target.delete();
                            if (!part.renameTo(target)) throw new IOException("保存安装包失败");
                            part = null;
                            lastApkPath = target.getAbsolutePath();
                            synchronized (lock) { downloading = false; }
                            long doneSize = target.length();
                            emitProgress(100, doneSize, total > 0 ? total : doneSize);
                            emitEvent("downloaded", "");
                            installApk(target);
                            return;
                        } catch (Exception e) {
                            lastError = e;
                            if (part != null && part.exists()) part.delete();
                        }
                    }
                    throw lastError != null ? lastError : new IOException("没有可用的下载线路");
                } catch (Exception e) {
                    if (part != null && part.exists()) part.delete();
                    if (target != null && target.exists()) target.delete();
                    synchronized (lock) { downloading = false; }
                    lastApkPath = null;
                    emitEvent("error", friendlyAllSourcesError(e));
                } finally {
                    synchronized (lock) { downloading = false; }
                }
            }
        }, "app-update-download");
        t.start();
    }

    private long downloadFromSource(String sourceUrl, File part, long expectedSize, String expectedSha,
                                    boolean allowAnyRedirectHost) throws Exception {
        HttpURLConnection conn = null;
        InputStream in = null;
        FileOutputStream out = null;
        try {
            conn = openFollowing(sourceUrl, true, allowAnyRedirectHost);
            long total = expectedSize > 0 ? expectedSize : parseContentLength(conn);
            in = conn.getInputStream();
            out = new FileOutputStream(part);
            byte[] buffer = new byte[65536];
            long downloaded = 0;
            int read;
            long lastEmitAt = 0;
            int lastPercent = -2;
            while ((read = in.read(buffer)) != -1) {
                if (destroyed) throw new IOException("已取消下载");
                out.write(buffer, 0, read);
                downloaded += read;
                long now = System.currentTimeMillis();
                int percent = total > 0 ? (int) Math.min(100, downloaded * 100 / total) : -1;
                if (expectedSize > 0 && downloaded > expectedSize) {
                    throw new IOException("安装包大小校验失败");
                }
                if (percent != lastPercent || now - lastEmitAt > 400) {
                    emitProgress(percent, downloaded, total);
                    lastPercent = percent;
                    lastEmitAt = now;
                }
            }
            out.flush();
            out.close();
            out = null;
            in.close();
            in = null;
            conn.disconnect();
            conn = null;

            if (part.length() <= 0) throw new IOException("下载的安装包为空");
            if (expectedSize > 0 && part.length() != expectedSize) {
                throw new IOException("文件下载不完整");
            }
            if (!expectedSha.isEmpty()) {
                String actual = sha256OfFile(part);
                if (!expectedSha.equalsIgnoreCase(actual)) {
                    throw new IOException("安装包校验失败");
                }
            }
            return total > 0 ? total : part.length();
        } finally {
            try { if (out != null) out.close(); } catch (Throwable ignored) {}
            try { if (in != null) in.close(); } catch (Throwable ignored) {}
            try { if (conn != null) conn.disconnect(); } catch (Throwable ignored) {}
        }
    }

    /** 重新调起已下载 APK 的安装（用于授权返回后手动继续安装、取消安装后重装）。 */
    @JavascriptInterface
    public void retryInstall() {
        if (destroyed) return;
        String path = lastApkPath != null ? lastApkPath : pendingPermissionPath;
        if (path == null) {
            emitEvent("error", "还没有下载好的安装包，请重新下载");
            return;
        }
        File apk = new File(path);
        if (!apk.exists() || apk.length() <= 0) {
            lastApkPath = null;
            pendingPermissionPath = null;
            emitEvent("error", "安装包已失效，请重新下载");
            return;
        }
        lastApkPath = apk.getAbsolutePath();
        installApk(apk);
    }

    // ---------------------------------------------------------------------
    // 检查最新版本
    // ---------------------------------------------------------------------
    private JSONObject fetchLatestRelease() {
        long deadline = SystemClock.elapsedRealtime() + CHECK_DEADLINE_MS;
        String apiError = "";
        try {
            JSONObject release = fetchReleaseFromApi(5000, 6000);
            return toCheckResult(release, "api");
        } catch (Exception e) {
            apiError = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
        }
        // 大陆网络优先走可直连的镜像元数据（jsDelivr / Statically），通常 1 秒内返回
        try {
            JSONObject release = fetchReleaseFromMeta(deadline);
            if (release != null) return release;
        } catch (Exception metaErr) {
            apiError = apiError + " / meta: " + (metaErr.getMessage() == null ? metaErr.getClass().getSimpleName() : metaErr.getMessage());
        }
        // 最后再尝试 GitHub releases/latest 重定向
        if (SystemClock.elapsedRealtime() < deadline - 1500) {
            try {
                long left = Math.max(1500, deadline - SystemClock.elapsedRealtime());
                JSONObject release = fetchReleaseFromRedirect((int) Math.min(5000, left), (int) Math.min(6000, left));
                return toCheckResult(release, "redirect");
            } catch (Exception e2) {
                apiError = apiError + " / " + (e2.getMessage() == null ? e2.getClass().getSimpleName() : e2.getMessage());
            }
        }
        JSONObject err = new JSONObject();
        try {
            err.put("ok", false);
            err.put("error", "无法连接更新服务器，请检查网络后重试");
            err.put("detail", apiError);
        } catch (Throwable ignored) {
        }
        return err;
    }

    private JSONObject fetchReleaseFromApi(int connectMs, int readMs) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL u = new URL(API_URL);
            conn = (HttpURLConnection) u.openConnection();
            conn.setConnectTimeout(connectMs);
            conn.setReadTimeout(readMs);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "EnweiAnan-App-Updater");
            conn.setRequestProperty("Accept", "application/vnd.github+json");
            int code = conn.getResponseCode();
            if (code != 200) {
                throw new IOException("HTTP " + code);
            }
            String text = readText(conn.getInputStream(), 512 * 1024);
            return new JSONObject(text);
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /**
     * 从大陆可访问的静态元数据 update.json 获取最新版本、更新日志、APK 大小与 SHA-256。
     * 元数据里的 APK 地址固定拼成 GitHub Release 官方地址，再交由下载阶段走镜像多线路。
     */
    private JSONObject fetchReleaseFromMeta(long deadline) throws Exception {
        Exception lastErr = null;
        for (String metaUrl : META_URLS) {
            if (destroyed) return null;
            long left = deadline - SystemClock.elapsedRealtime();
            if (left < 1200) break;
            HttpURLConnection conn = null;
            try {
                URL u = new URL(metaUrl);
                conn = (HttpURLConnection) u.openConnection();
                conn.setConnectTimeout((int) Math.min(4000, left));
                conn.setReadTimeout((int) Math.min(5000, left));
                conn.setRequestMethod("GET");
                conn.setRequestProperty("User-Agent", "EnweiAnan-App-Updater");
                conn.setRequestProperty("Accept", "application/json, text/plain, */*");
                conn.setRequestProperty("Accept-Encoding", "identity");
                conn.setRequestProperty("Cache-Control", "no-cache");
                int code = conn.getResponseCode();
                if (code != 200) throw new IOException("HTTP " + code);
                String text = readText(conn.getInputStream(), 128 * 1024);
                JSONObject meta = new JSONObject(text);
                JSONObject release = convertMetaToRelease(meta);
                if (release != null) return release;
                lastErr = new IOException("元数据格式无效");
            } catch (Exception e) {
                lastErr = e;
            } finally {
                if (conn != null) conn.disconnect();
            }
        }
        if (lastErr != null) throw lastErr;
        return null;
    }

    private JSONObject convertMetaToRelease(JSONObject meta) throws Exception {
        if (meta == null) return null;
        String tag = meta.optString("tag", "");
        String version = meta.optString("version", normalizeVersion(tag));
        if (version == null) version = "";
        version = version.trim();
        if (tag == null || tag.trim().isEmpty()) {
            if (version.isEmpty()) return null;
            tag = "v" + version;
        }
        if (version.isEmpty()) version = normalizeVersion(tag);

        JSONArray assetsOut = new JSONArray();
        Object rawAssets = meta.opt("assets");
        if (rawAssets instanceof JSONObject) {
            JSONObject obj = (JSONObject) rawAssets;
            String[] keys = {"phone", "tv"};
            for (String key : keys) {
                JSONObject a = obj.optJSONObject(key);
                if (a == null) continue;
                String name = a.optString("name", "");
                if (name.isEmpty()) continue;
                String url = a.optString("url", "");
                if (url.isEmpty()) {
                    url = "https://github.com/" + REPO + "/releases/download/" + tag + "/" + name;
                }
                if (!isAllowedAssetUrl(url)) continue;
                JSONObject item = new JSONObject();
                item.put("name", name);
                item.put("url", url);
                item.put("size", a.optLong("size", 0));
                item.put("sha256", normalizeSha(a.optString("sha256", a.optString("sha", ""))));
                assetsOut.put(item);
            }
        } else if (rawAssets instanceof JSONArray) {
            JSONArray arr = (JSONArray) rawAssets;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject a = arr.optJSONObject(i);
                if (a == null) continue;
                String name = a.optString("name", "");
                if (name.isEmpty()) continue;
                String url = a.optString("url", "");
                if (url.isEmpty()) url = "https://github.com/" + REPO + "/releases/download/" + tag + "/" + name;
                if (!isAllowedAssetUrl(url)) continue;
                JSONObject item = new JSONObject();
                item.put("name", name);
                item.put("url", url);
                item.put("size", a.optLong("size", 0));
                item.put("sha256", normalizeSha(a.optString("sha256", a.optString("sha", ""))));
                assetsOut.put(item);
            }
        }
        if (assetsOut.length() == 0) return null;

        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("source", "meta-cdn");
        out.put("tag", tag);
        out.put("version", normalizeVersion(version));
        String name = meta.optString("name", tag);
        out.put("name", name);
        String notes = meta.optString("notes", "");
        if (notes.length() > 4000) notes = notes.substring(0, 4000);
        out.put("notes", notes);
        String htmlUrl = meta.optString("htmlUrl", "");
        if (htmlUrl.isEmpty()) htmlUrl = "https://github.com/" + REPO + "/releases/tag/" + tag;
        out.put("htmlUrl", htmlUrl);
        JSONArray mirrors = meta.optJSONArray("mirrors");
        if (mirrors != null) out.put("mirrors", mirrors);
        out.put("assets", assetsOut);
        return out;
    }

    /**
     * API 被限流（403）或暂时不可用时，从 https://github.com/{repo}/releases/latest
     * 的 302 跳转地址中解析 tag，再按既有发布命名拼出手机版 / 电视版 APK 地址。
     */
    private JSONObject fetchReleaseFromRedirect(int connectMs, int readMs) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL latest = new URL(LATEST_PAGE_URL);
            conn = (HttpURLConnection) latest.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(connectMs);
            conn.setReadTimeout(readMs);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "EnweiAnan-App-Updater");
            conn.setRequestProperty("Accept", "text/html,application/xhtml+xml");
            int code = conn.getResponseCode();
            String location = conn.getHeaderField("Location");
            if (code / 100 != 3 || location == null || location.trim().isEmpty()) {
                throw new IOException("HTTP " + code + "，未找到最新 Release 跳转");
            }
            String resolved = new URL(latest, location).toString();
            String marker = "/releases/tag/";
            int idx = resolved.indexOf(marker);
            if (idx < 0) throw new IOException("无法解析 Release 版本号");
            String tag = resolved.substring(idx + marker.length());
            int cut = tag.indexOf('?');
            if (cut >= 0) tag = tag.substring(0, cut);
            cut = tag.indexOf('#');
            if (cut >= 0) tag = tag.substring(0, cut);
            if (tag.endsWith("/")) tag = tag.substring(0, tag.length() - 1);
            tag = Uri.decode(tag);
            if (tag.isEmpty()) throw new IOException("无法解析 Release 版本号");

            String baseAsset = "https://github.com/" + REPO + "/releases/download/" + tag + "/shizi-chuangguan-" + tag;
            JSONArray assets = new JSONArray();
            JSONObject phone = new JSONObject();
            phone.put("name", "shizi-chuangguan-" + tag + "-phone.apk");
            phone.put("url", baseAsset + "-phone.apk");
            phone.put("size", 0);
            phone.put("sha256", "");
            assets.put(phone);
            JSONObject tv = new JSONObject();
            tv.put("name", "shizi-chuangguan-" + tag + "-tv.apk");
            tv.put("url", baseAsset + "-tv.apk");
            tv.put("size", 0);
            tv.put("sha256", "");
            assets.put(tv);

            JSONObject out = new JSONObject();
            out.put("tag", tag);
            out.put("version", normalizeVersion(tag));
            out.put("name", tag);
            out.put("notes", "");
            out.put("htmlUrl", "https://github.com/" + REPO + "/releases/tag/" + tag);
            out.put("assets", assets);
            return out;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private JSONObject toCheckResult(JSONObject release, String source) throws Exception {
        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("source", source);
        String tag = release.optString("tag_name", release.optString("tag", ""));
        String version = release.optString("version", normalizeVersion(tag));
        out.put("tag", tag);
        out.put("version", version);
        out.put("name", release.optString("name", tag));
        String notes = release.optString("body", release.optString("notes", ""));
        if (notes.length() > 4000) notes = notes.substring(0, 4000);
        out.put("notes", notes);
        out.put("htmlUrl", release.optString("html_url", release.optString("htmlUrl", "")));
        if (release.has("mirrors")) out.put("mirrors", release.optJSONArray("mirrors"));
        JSONArray assetsIn = release.optJSONArray("assets");
        JSONArray assetsOut = new JSONArray();
        if (assetsIn != null) {
            for (int i = 0; i < assetsIn.length(); i++) {
                JSONObject a = assetsIn.optJSONObject(i);
                if (a == null) continue;
                JSONObject item = new JSONObject();
                item.put("name", a.optString("name", ""));
                item.put("url", a.optString("browser_download_url", a.optString("url", "")));
                item.put("size", a.optLong("size", 0));
                String digest = a.optString("digest", a.optString("sha256", ""));
                item.put("sha256", normalizeSha(digest));
                assetsOut.put(item);
            }
        }
        out.put("assets", assetsOut);
        return out;
    }

    private static String normalizeVersion(String tag) {
        String v = tag == null ? "" : tag.trim();
        if (v.startsWith("v") || v.startsWith("V")) v = v.substring(1);
        int dash = v.indexOf('-');
        if (dash > 0) v = v.substring(0, dash);
        return v;
    }

    // ---------------------------------------------------------------------
    // 下载 / 安装
    // ---------------------------------------------------------------------
    private List<String> buildDownloadSources(String canonicalUrl, String urlsJson) {
        List<String> out = new ArrayList<String>();
        Set<String> seen = new HashSet<String>();
        if (urlsJson != null && !urlsJson.trim().isEmpty()) {
            try {
                JSONArray arr = new JSONArray(urlsJson);
                for (int i = 0; i < arr.length(); i++) {
                    String s = arr.optString(i, "").trim();
                    if (isAllowedCandidate(s, canonicalUrl) && seen.add(s)) out.add(s);
                }
            } catch (Throwable ignored) {
            }
        }
        // 即使前端未传镜像，也补充原生内置的大陆加速镜像，最后才回退官方直连
        for (String prefix : DEFAULT_MIRROR_PREFIXES) {
            String s = prefix + canonicalUrl;
            if (isAllowedCandidate(s, canonicalUrl) && seen.add(s)) out.add(s);
        }
        if (seen.add(canonicalUrl)) out.add(canonicalUrl);
        return out;
    }

    private HttpURLConnection openFollowing(String startUrl, boolean asset, boolean allowAnyHttpsHost) throws IOException {
        String current = startUrl;
        for (int i = 0; i < MAX_REDIRECTS; i++) {
            URL u = new URL(current);
            if (!"https".equalsIgnoreCase(u.getProtocol())) {
                throw new IOException("下载地址必须使用 HTTPS");
            }
            if (!allowAnyHttpsHost && !isAllowedHost(u.getHost())) {
                throw new IOException("下载地址不在允许的域名内");
            }
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(7000);
            c.setReadTimeout(22000);
            c.setRequestProperty("User-Agent", "EnweiAnan-App-Updater");
            c.setRequestProperty("Accept", asset ? "application/octet-stream, */*" : "application/vnd.github+json");
            c.setRequestProperty("Accept-Encoding", "identity");
            int code = c.getResponseCode();
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                String loc = c.getHeaderField("Location");
                c.disconnect();
                if (loc == null || loc.trim().isEmpty()) throw new IOException("下载重定向缺少地址");
                current = new URL(u, loc).toString();
                continue;
            }
            if (code != 200) {
                c.disconnect();
                throw new IOException("HTTP " + code);
            }
            return c;
        }
        throw new IOException("下载重定向次数过多");
    }

    private void installApk(final File apk) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (destroyed || activity.isFinishing()) return;
                if (!apk.exists() || apk.length() <= 0) {
                    emitEvent("error", "安装包不存在，请重新下载");
                    return;
                }
                if (!hasInstallPermission()) {
                    pendingPermissionPath = apk.getAbsolutePath();
                    emitEvent("need_permission", "请允许安装未知应用");
                    openInstallPermissionSettings();
                    return;
                }
                launchInstaller(apk);
            }
        });
    }

    private void launchInstaller(File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(activity, activity.getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
            activity.startActivity(intent);
            emitEvent("installing", "");
        } catch (Throwable t) {
            emitEvent("error", "无法打开系统安装界面：" + (t.getMessage() == null ? "当前设备不支持应用内安装" : t.getMessage()));
        }
    }

    private boolean hasInstallPermission() {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                return activity.getPackageManager().canRequestPackageInstalls();
            } catch (Throwable t) {
                return false;
            }
        }
        try {
            return Settings.Secure.getInt(activity.getContentResolver(), Settings.Secure.INSTALL_NON_MARKET_APPS) == 1;
        } catch (Throwable t) {
            return true; // 读不到时直接交给系统安装器判断
        }
    }

    private void openInstallPermissionSettings() {
        Intent intent = null;
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
                return;
            }
        } catch (Throwable ignored) {
            intent = null;
        }
        try {
            intent = new Intent(Settings.ACTION_SECURITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
        } catch (Throwable t) {
            emitEvent("error", "请在系统设置中允许「恩维安安」安装未知应用后重试");
        }
    }

    private static boolean isAllowedHost(String host) {
        if (host == null) return false;
        String h = host.toLowerCase(Locale.US);
        return "github.com".equals(h) || "githubusercontent.com".equals(h) || h.endsWith(".githubusercontent.com");
    }

    private static boolean isAllowedAssetUrl(String url) {
        try {
            Uri u = Uri.parse(url);
            if (!"https".equalsIgnoreCase(u.getScheme())) return false;
            if (!"github.com".equalsIgnoreCase(u.getHost())) return false;
            String path = u.getPath();
            return path != null && path.startsWith(ASSET_PREFIX);
        } catch (Throwable t) {
            return false;
        }
    }

    /** 允许官方 Release 地址，或白名单镜像前缀 + 官方地址，例如 https://ghproxy.net/https://github.com/... */
    private static boolean isAllowedCandidate(String candidate, String canonicalUrl) {
        if (candidate == null || candidate.isEmpty() || canonicalUrl == null) return false;
        if (isAllowedAssetUrl(candidate) && candidate.equals(canonicalUrl)) return true;
        try {
            Uri u = Uri.parse(candidate);
            if (!"https".equalsIgnoreCase(u.getScheme())) return false;
            String host = u.getHost();
            if (host == null) return false;
            host = host.toLowerCase(Locale.US);
            if (!MIRROR_HOSTS.contains(host)) return false;
            return candidate.equals("https://" + host + "/" + canonicalUrl);
        } catch (Throwable t) {
            return false;
        }
    }

    private static String sanitizeApkName(String name) {
        String n = name == null ? "" : name.trim();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < n.length() && sb.length() < 100; i++) {
            char c = n.charAt(i);
            if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '.' || c == '_' || c == '-') {
                sb.append(c);
            }
        }
        String safe = sb.toString();
        if (!safe.toLowerCase(Locale.US).endsWith(".apk")) safe = "shizi-update.apk";
        return safe;
    }

    private static void cleanOldUpdateFiles(File dir) {
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            try {
                if (f.isFile()) f.delete();
            } catch (Throwable ignored) {
            }
        }
    }

    private static long parseContentLength(HttpURLConnection conn) {
        try {
            String raw = conn.getHeaderField("Content-Length");
            if (raw != null && !raw.trim().isEmpty()) {
                long v = Long.parseLong(raw.trim());
                if (v > 0) return v;
            }
        } catch (Throwable ignored) {
        }
        try {
            return (long) conn.getContentLength();
        } catch (Throwable ignored) {
            return -1;
        }
    }

    private static long parseLongSafe(String raw, long fallback) {
        try {
            if (raw == null || raw.trim().isEmpty()) return fallback;
            long v = Long.parseLong(raw.trim());
            return v > 0 ? v : fallback;
        } catch (Throwable t) {
            return fallback;
        }
    }

    private static String normalizeSha(String raw) {
        String s = raw == null ? "" : raw.trim().toLowerCase(Locale.US);
        if (s.startsWith("sha256:")) s = s.substring(7);
        if (s.length() == 64 && s.matches("[0-9a-f]{64}")) return s;
        return "";
    }

    private static String sha256OfFile(File file) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new FileInputStream(file);
        try {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) != -1) md.update(buf, 0, n);
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
        byte[] digest = md.digest();
        StringBuilder sb = new StringBuilder(digest.length * 2);
        for (byte b : digest) sb.append(String.format(Locale.US, "%02x", b & 0xff));
        return sb.toString();
    }

    private static String readText(InputStream in, int maxBytes) throws IOException {
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int total = 0;
        int n;
        try {
            while ((n = in.read(buf)) != -1) {
                total += n;
                if (total > maxBytes) throw new IOException("响应内容过大");
                bos.write(buf, 0, n);
            }
        } finally {
            try { in.close(); } catch (Throwable ignored) {}
        }
        return new String(bos.toByteArray(), "UTF-8");
    }

    private static String friendlyError(Throwable e) {
        String m = e == null || e.getMessage() == null ? "" : e.getMessage();
        if (e instanceof UnknownHostException || e instanceof ConnectException || e instanceof SocketTimeoutException
                || m.contains("timed out") || m.contains("Unable to resolve host") || m.contains("Failed to connect")) {
            return "网络连接失败，请检查网络后重试";
        }
        if (m.contains("HTTP 404")) return "安装包不存在（404），可能尚未上传完成";
        if (m.contains("HTTP 403")) return "更新服务器访问受限（403），请稍后再试";
        if (m.contains("校验失败")) return "下载的安装包校验失败，请重试";
        if (m.contains("文件下载不完整")) return "下载中断，安装包不完整，请重试";
        if (m.contains("重定向")) return "下载地址异常，请稍后重试";
        if (m.isEmpty()) return "更新失败，请检查网络后重试";
        return "更新失败，请检查网络后重试（" + (m.length() > 60 ? m.substring(0, 60) : m) + "）";
    }

    private static String friendlyAllSourcesError(Throwable e) {
        String m = e == null || e.getMessage() == null ? "" : e.getMessage();
        String base = friendlyError(e);
        if (base.startsWith("网络连接失败")) return "所有下载线路均连接失败，请检查网络后重试";
        return "所有下载线路均下载失败：" + base;
    }

    // ---------------------------------------------------------------------
    // 回传网页
    // ---------------------------------------------------------------------
    private void emitCheckResult(final String json) {
        postToWeb("(function(){try{if(window.__onAppUpdateCheck){window.__onAppUpdateCheck("
                + JSONObject.quote(json) + ");}}catch(e){}})()");
    }

    private void emitProgress(final int percent, final long downloaded, final long total) {
        postToWeb("(function(){try{if(window.__onAppUpdateProgress){window.__onAppUpdateProgress("
                + percent + "," + downloaded + "," + total + ");}}catch(e){}})()");
    }

    private void emitEvent(final String stage, final String message) {
        String safe = message == null ? "" : message;
        postToWeb("(function(){try{if(window.__onAppUpdateEvent){window.__onAppUpdateEvent("
                + JSONObject.quote(stage) + "," + JSONObject.quote(safe) + ");}}catch(e){}})()");
    }

    private void postToWeb(final String js) {
        if (destroyed || webView == null) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (destroyed) return;
                try {
                    webView.evaluateJavascript(js, null);
                } catch (Throwable ignored) {
                }
            }
        });
    }

    private boolean isTvEdition() {
        try {
            return activity.getPackageName() != null && activity.getPackageName().endsWith(".tv");
        } catch (Throwable t) {
            return false;
        }
    }
}