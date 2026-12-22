package com.cuixinyuan666.shizi;

import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebSettings;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private LocalMediaServer mediaServer;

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
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.M && getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            mediaServer = new LocalMediaServer(getAssets());
            if (mediaServer.start() > 0) {
                webView.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
                webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
                webView.addJavascriptInterface(new MediaBridge(), "ShiziMedia");
            }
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
