package dev.learningthroughlyrics.tv;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

// Called on WebView's request threads. Only these two provider calls can leave
// the app. Never forward the WebView's credentials or follow a redirect.
final class MusicClient {
    private static final int MAX_BYTES = 3 * 1024 * 1024;
    private static volatile long retryLyricsAt;

    static byte[] search(String body) throws IOException {
        if (body == null || body.isEmpty() || body.length() > 2048) throw new IOException();
        return request("https://music.youtube.com/youtubei/v1/search?prettyPrint=false", body);
    }

    static byte[] lyrics(String title, String artist) throws IOException {
        if (System.currentTimeMillis() < retryLyricsAt) throw new IOException();
        return request("https://lrclib.net/api/search?track_name=" + encode(title)
                + "&artist_name=" + encode(artist), null);
    }

    private static String encode(String value) throws IOException {
        if (value == null || value.trim().isEmpty() || value.length() > 250) throw new IOException();
        return URLEncoder.encode(value, "UTF-8");
    }

    private static byte[] request(String url, String body) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(8000);
            connection.setReadTimeout(8000);
            connection.setRequestProperty("User-Agent",
                    "LTL TV (https://github.com/SyedBaqarAbbas/learn-through-lyrics)");
            if (body != null) {
                connection.setRequestMethod("POST");
                connection.setRequestProperty("Content-Type", "application/json");
                connection.setDoOutput(true);
                try (OutputStream out = connection.getOutputStream()) {
                    out.write(body.getBytes(StandardCharsets.UTF_8));
                }
            }
            int status = connection.getResponseCode();
            if (body == null && status == 429) {
                int seconds = connection.getHeaderFieldInt("Retry-After", 60);
                retryLyricsAt = System.currentTimeMillis() + Math.max(1, seconds) * 1000L;
            }
            if (status != 200) throw new IOException();
            try (InputStream in = connection.getInputStream()) {
                return readResponse(in);
            }
        } finally {
            connection.disconnect();
        }
    }

    static byte[] readResponse(InputStream in) throws IOException {
        ByteArrayOutputStream data = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        for (int count; (count = in.read(buffer)) != -1;) {
            if (data.size() + count > MAX_BYTES) throw new IOException();
            data.write(buffer, 0, count);
        }
        return data.toByteArray();
    }
}
