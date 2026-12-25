package com.cuixinyuan666.shizi;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.util.Locale;

/**
 * 应用内更新桥接（手机版 / 电视版通用）：
 * - 检查 GitHub 最新 Release（API 失败时回退到 releases/latest 重定向解析版本号）
 * - 应用内 HTTPS 下载对应版本 APK（手机版只选 -phone.apk，电视版只选 -tv.apk）
 * - 通过 FileProvider 调起系统安装界面；Android 8+ 引导授权「安装未知应用」
 *
 * 仅暴露给本地 assets 页面；下载地址严格限制在本仓库 GitHub Release 域名与资源域名。
 */
public class AppUpdateBridge {
    private static final String REPO = "cuixinyuan666/shizi-chuangguan";
    private static final String API_URL = "https://api.github.com/repos/" + REPO + "/releases/latest";
    private static final String LATEST_PAGE_URL = "https://github.com/" + REPO + "/releases/latest";
    private static final String ASSET_PREFIX = "/" + REPO + "/releases/download/";
    private static final int MAX_REDIRECTS = 7;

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

    /** 异步检查 GitHub 最新版本，完成后调用 window.__onAppUpdateCheck(jsonString)。 */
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
     * 下载并调起安装。
     *
     * @param url       GitHub Release 的 APK 下载地址（必须为本仓库 releases/download 下的 https 地址）
     * @param fileName  安装包文件名（仅保留安全字符，必须以 .apk 结尾）
     * @param version   目标版本号（仅用于文案/校验，可空）
     */
    @JavascriptInterface
    public void downloadAndInstall(final String url, final String fileName, final String version) {
        if (destroyed) return;
        if (url == null || !isAllowedAssetUrl(url)) {
            emitEvent("error", "下载地址无效，仅支持从本应用 GitHub Release 更新");
            return;
        }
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
                HttpURLConnection conn = null;
                InputStream in = null;
                FileOutputStream out = null;
                try {
                    File dir = new File(activity.getCacheDir(), "updates");
                    if (!dir.exists() && !dir.mkdirs()) throw new IOException("无法创建更新缓存目录");
                    cleanOldUpdateFiles(dir);
                    target = new File(dir, safeName);
                    part = new File(dir, safeName + ".part");
                    if (part.exists()) part.delete();

                    conn = openFollowing(url, true);
                    long total = parseContentLength(conn);
                    in = conn.getInputStream();
                    out = new FileOutputStream(part);
                    byte[] buffer = new byte[65536];
                    long downloaded = 0;
                    int read;
                    long lastEmitAt = 0;
                    int lastPercent = -2;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        downloaded += read;
                        long now = System.currentTimeMillis();
                        int percent = total > 0 ? (int) Math.min(100, downloaded * 100 / total) : -1;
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

                    if (total > 0 && part.length() != total) {
                        throw new IOException("文件下载不完整");
                    }
                    if (part.length() <= 0) throw new IOException("下载的安装包为空");
                    if (target.exists()) target.delete();
                    if (!part.renameTo(target)) throw new IOException("保存安装包失败");
                    part = null;

                    lastApkPath = target.getAbsolutePath();
                    synchronized (lock) { downloading = false; }
                    emitProgress(100, total > 0 ? total : target.length(), total > 0 ? total : target.length());
                    emitEvent("downloaded", "");
                    installApk(target);
                } catch (Exception e) {
                    if (part != null && part.exists()) part.delete();
                    if (target != null && target.exists()) target.delete();
                    synchronized (lock) { downloading = false; }
                    lastApkPath = null;
                    emitEvent("error", friendlyError(e));
                } finally {
                    synchronized (lock) { downloading = false; }
                    try { if (out != null) out.close(); } catch (Throwable ignored) {}
                    try { if (in != null) in.close(); } catch (Throwable ignored) {}
                    try { if (conn != null) conn.disconnect(); } catch (Throwable ignored) {}
                }
            }
        }, "app-update-download");
        t.start();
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
        String apiError = "";
        try {
            JSONObject release = fetchReleaseFromApi();
            return toCheckResult(release, "api");
        } catch (Exception e) {
            apiError = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
        }
        try {
            JSONObject release = fetchReleaseFromRedirect();
            return toCheckResult(release, "redirect");
        } catch (Exception e2) {
            String detail = apiError + " / " + (e2.getMessage() == null ? e2.getClass().getSimpleName() : e2.getMessage());
            JSONObject err = new JSONObject();
            try {
                err.put("ok", false);
                err.put("error", "无法连接更新服务器，请检查网络后重试");
                err.put("detail", detail);
            } catch (Throwable ignored) {
            }
            return err;
        }
    }

    private JSONObject fetchReleaseFromApi() throws Exception {
        HttpURLConnection conn = null;
        try {
            URL u = new URL(API_URL);
            conn = (HttpURLConnection) u.openConnection();
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(15000);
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
     * API 被限流（403）或暂时不可用时，从 https://github.com/{repo}/releases/latest
     * 的 302 跳转地址中解析 tag，再按既有发布命名拼出手机版 / 电视版 APK 地址。
     */
    private JSONObject fetchReleaseFromRedirect() throws Exception {
        HttpURLConnection conn = null;
        try {
            URL latest = new URL(LATEST_PAGE_URL);
            conn = (HttpURLConnection) latest.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(15000);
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
            assets.put(phone);
            JSONObject tv = new JSONObject();
            tv.put("name", "shizi-chuangguan-" + tag + "-tv.apk");
            tv.put("url", baseAsset + "-tv.apk");
            tv.put("size", 0);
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
    private HttpURLConnection openFollowing(String startUrl, boolean asset) throws IOException {
        String current = startUrl;
        for (int i = 0; i < MAX_REDIRECTS; i++) {
            URL u = new URL(current);
            if (!"https".equalsIgnoreCase(u.getProtocol()) || !isAllowedHost(u.getHost())) {
                throw new IOException("下载地址不在允许的域名内");
            }
            HttpURLConnection c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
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
        if (m.contains("文件下载不完整")) return "下载中断，安装包不完整，请重试";
        if (m.contains("重定向")) return "下载地址异常，请稍后重试";
        if (m.isEmpty()) return "更新失败，请检查网络后重试";
        return "更新失败，请检查网络后重试（" + (m.length() > 60 ? m.substring(0, 60) : m) + "）";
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