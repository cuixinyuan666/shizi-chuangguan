package com.cuixinyuan666.shizi;

import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.SoundEffectConstants;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private LocalMediaServer mediaServer;
    private AppUpdateBridge appUpdateBridge;

    /** 旧版 WebView 的视频回环地址桥接（仅 Android 6 及以下暴露） */
    public class MediaBridge {
        @JavascriptInterface
        public String videoBaseUrl() {
            if (mediaServer == null || mediaServer.getPort() <= 0) return "";
            return "http://127.0.0.1:" + mediaServer.getPort() + "/";
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            // 应用内更新（手机版 / 电视版）：检查 GitHub Release、下载并调起系统安装
            appUpdateBridge = new AppUpdateBridge(this, webView);
            webView.addJavascriptInterface(appUpdateBridge, "ShiziAppUpdate");
            if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.M) {
                mediaServer = new LocalMediaServer(getAssets());
                if (mediaServer.start() > 0) {
                    webView.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
                    webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
                    webView.addJavascriptInterface(new MediaBridge(), "ShiziMedia");
                }
            }
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        if (appUpdateBridge != null) appUpdateBridge.onHostResume();
    }

    @Override
    public void onDestroy() {
        if (appUpdateBridge != null) appUpdateBridge.onHostDestroy();
        super.onDestroy();
    }

    /** 仅 TV 版：方向键 / OK / 返回键复用电视系统原生按键音效，手机版不启用 */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (isTvEdition() && event != null && event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) {
            int keyCode = event.getKeyCode();
            if (keyCode == KeyEvent.KEYCODE_DPAD_UP || keyCode == KeyEvent.KEYCODE_DPAD_DOWN ||
                    keyCode == KeyEvent.KEYCODE_DPAD_LEFT || keyCode == KeyEvent.KEYCODE_DPAD_RIGHT ||
                    keyCode == KeyEvent.KEYCODE_DPAD_CENTER || keyCode == KeyEvent.KEYCODE_ENTER ||
                    keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER || keyCode == KeyEvent.KEYCODE_BACK) {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null) {
                    try {
                        webView.playSoundEffect(SoundEffectConstants.CLICK);
                    } catch (Throwable ignored) {
                    }
                }
            }
        }
        return super.dispatchKeyEvent(event);
    }

    private boolean isTvEdition() {
        try {
            return getPackageName() != null && getPackageName().endsWith(".tv");
        } catch (Throwable t) {
            return false;
        }
    }

    @Override
    public void onBackPressed() {
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().evaluateJavascript(
                "(function(){try{if(window.__appBack){return String(window.__appBack());}return 'false';}catch(e){return 'false';}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        boolean handled = "true".equals(value) || "\"true\"".equals(value);
                        if (!handled) {
                            MainActivity.super.onBackPressed();
                        }
                    }
                }
            );
            return;
        }
        super.onBackPressed();
    }
}
