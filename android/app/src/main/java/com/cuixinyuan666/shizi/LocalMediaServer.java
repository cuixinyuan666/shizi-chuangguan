package com.cuixinyuan666.shizi;

import android.content.res.AssetManager;

import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * 仅监听 127.0.0.1 的极小本地媒体服务。
 * Android 6 及更早系统的 WebView 会把 <video> 的 https://localhost 地址交给原生 MediaPlayer，
 * 原生播放器不经过 WebView 的本地资源拦截，因此无法打开 Capacitor 内置页面里的视频。
 * 这里用真实回环端口提供 assets/public/videos 下的 MP4（支持 Range），只给旧系统兜底。
 */
class LocalMediaServer {
    private final AssetManager assets;
    private ServerSocket server;
    private int port = 0;

    LocalMediaServer(AssetManager assets) {
        this.assets = assets;
    }

    int getPort() {
        return port;
    }

    int start() {
        try {
            ServerSocket ss = new ServerSocket();
            ss.setReuseAddress(true);
            ss.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"), 0));
            server = ss;
            port = ss.getLocalPort();
            Thread accept = new Thread(new Runnable() {
                @Override
                public void run() {
                    acceptLoop();
                }
            }, "shizi-media-accept");
            accept.setDaemon(true);
            accept.start();
            return port;
        } catch (Exception e) {
            port = 0;
            return 0;
        }
    }

    private void acceptLoop() {
        while (server != null && !server.isClosed()) {
            try {
                final Socket socket = server.accept();
                Thread worker = new Thread(new Runnable() {
                    @Override
                    public void run() {
                        handle(socket);
                    }
                }, "shizi-media-worker");
                worker.setDaemon(true);
                worker.start();
            } catch (Exception e) {
                break;
            }
        }
    }

    private static void writeHead(OutputStream out, String status, String contentType, long length,
                                  boolean partial, long start, long end, long total) throws Exception {
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(status).append("\r\n");
        sb.append("Content-Type: ").append(contentType).append("\r\n");
        sb.append("Accept-Ranges: bytes\r\n");
        sb.append("Content-Length: ").append(length).append("\r\n");
        if (partial) {
            sb.append("Content-Range: bytes ").append(start).append("-").append(end).append("/").append(total).append("\r\n");
        }
        sb.append("Access-Control-Allow-Origin: *\r\n");
        sb.append("Cache-Control: no-store\r\n");
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes("US-ASCII"));
    }

    private void handle(Socket socket) {
        InputStream asset = null;
        try {
            socket.setSoTimeout(8000);
            InputStream raw = socket.getInputStream();
            BufferedReader reader = new BufferedReader(new InputStreamReader(raw, "US-ASCII"));
            String requestLine = reader.readLine();
            if (requestLine == null) return;
            Map<String, String> headers = new HashMap<String, String>();
            String line;
            while ((line = reader.readLine()) != null && line.length() > 0) {
                int idx = line.indexOf(':');
                if (idx > 0) {
                    headers.put(line.substring(0, idx).trim().toLowerCase(Locale.US), line.substring(idx + 1).trim());
                }
            }
            String[] parts = requestLine.split(" ");
            if (parts.length < 2) return;
            String method = parts[0];
            String path = parts[1];
            int q = path.indexOf('?');
            if (q >= 0) path = path.substring(0, q);
            if (path.startsWith("/")) path = path.substring(1);
            // 只允许读取 videos/ 下的 mp4，防目录穿越
            if (!path.matches("videos/[A-Za-z0-9_.-]+\\.mp4")) {
                OutputStream out = socket.getOutputStream();
                writeHead(out, "404 Not Found", "text/plain", 0, false, 0, 0, 0);
                out.flush();
                return;
            }
            asset = new BufferedInputStream(assets.open("public/" + path), 16384);
            long total = asset.available();
            if (total <= 0) {
                OutputStream out = socket.getOutputStream();
                writeHead(out, "404 Not Found", "text/plain", 0, false, 0, 0, 0);
                out.flush();
                return;
            }
            long start = 0;
            long end = total - 1;
            boolean partial = false;
            String range = headers.get("range");
            if (range != null && range.startsWith("bytes=")) {
                String spec = range.substring(6).split(",")[0].trim();
                int dash = spec.indexOf('-');
                if (dash >= 0) {
                    String a = spec.substring(0, dash).trim();
                    String b = spec.substring(dash + 1).trim();
                    try {
                        if (a.length() == 0) {
                            long suffix = Long.parseLong(b);
                            start = Math.max(0, total - suffix);
                        } else {
                            start = Long.parseLong(a);
                            if (b.length() > 0) end = Math.min(total - 1, Long.parseLong(b));
                        }
                        partial = true;
                    } catch (NumberFormatException ignored) {
                        start = 0;
                        end = total - 1;
                        partial = false;
                    }
                }
            }
            OutputStream out = socket.getOutputStream();
            if (start < 0 || start >= total || end < start) {
                writeHead(out, "416 Range Not Satisfiable", "video/mp4", 0, false, 0, 0, total);
                out.flush();
                return;
            }
            long length = end - start + 1;
            writeHead(out, partial ? "206 Partial Content" : "200 OK", "video/mp4", length,
                    partial, start, end, total);
            if (!"HEAD".equalsIgnoreCase(method)) {
                long skipped = 0;
                while (skipped < start) {
                    long n = asset.skip(start - skipped);
                    if (n <= 0) break;
                    skipped += n;
                }
                byte[] buf = new byte[16384];
                long remaining = length;
                while (remaining > 0) {
                    int want = (int) Math.min(buf.length, remaining);
                    int read = asset.read(buf, 0, want);
                    if (read < 0) break;
                    out.write(buf, 0, read);
                    remaining -= read;
                }
            }
            out.flush();
        } catch (Exception ignored) {
            // 播放器拖动进度或退出时会主动断开连接，属正常现象
        } finally {
            if (asset != null) {
                try { asset.close(); } catch (Exception ignored) {}
            }
            try { socket.close(); } catch (Exception ignored) {}
        }
    }
}