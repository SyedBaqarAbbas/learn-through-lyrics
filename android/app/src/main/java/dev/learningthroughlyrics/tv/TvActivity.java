package dev.learningthroughlyrics.tv;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class TvActivity extends Activity {
    private static final String ORIGIN = "https://dev.learningthroughlyrics.tv";
    private static final String PAGE = ORIGIN + "/tv.html";
    private WebView web;
    private AudioPicker audioPicker;
    private WebMessagePort port;
    private Transfer transfer;
    private boolean receiving;
    private boolean foreground;

    private static WebResourceResponse musicResponse(Uri uri) {
        byte[] data;
        try {
            data = "/music/search".equals(uri.getPath())
                    ? MusicClient.search(uri.getQueryParameter("body"))
                    : MusicClient.lyrics(uri.getQueryParameter("track_name"), uri.getQueryParameter("artist_name"));
        } catch (IOException e) {
            data = null;
        }
        return new WebResourceResponse("application/json", "UTF-8", data == null ? 502 : 200,
                data == null ? "Unavailable" : "OK", Collections.singletonMap("Cache-Control", "no-store"),
                data == null ? null : new ByteArrayInputStream(data));
    }

    private void updateReceiver() {
        if (transfer != null) {
            transfer.stop();
            transfer = null;
        }
        if (!receiving || !foreground) return;
        Transfer session = new Transfer();
        transfer = session;
        session.start(getApplicationContext(), data -> runOnUiThread(() -> {
            if (transfer == session) port.postMessage(new WebMessage(data));
        }));
    }

    private void connectPage() {
        if (port != null) port.close();
        WebMessagePort[] channel = web.createWebMessageChannel();
        port = channel[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override
            public void onMessage(WebMessagePort from, WebMessage message) {
                if (from != port) return;
                receiving = "start".equals(message.getData());
                updateReceiver();
            }
        });
        web.postWebMessage(new WebMessage("ltl", new WebMessagePort[]{channel[1]}), Uri.parse(ORIGIN));
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xff0b0b0d);
        WebSettings settings = web.getSettings();
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setTextZoom(100);
        audioPicker = new AudioPicker(this, PAGE);
        web.setWebChromeClient(audioPicker);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                audioPicker.disconnect();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (PAGE.equals(url)) {
                    audioPicker.connect(view);
                    connectPage();
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                // Keep the top frame on the packaged app. YouTube plays in its own iframe.
                return request.isForMainFrame() || !"https".equals(request.getUrl().getScheme());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!ORIGIN.equals(uri.getScheme() + "://" + uri.getAuthority())) return null;
                String path = uri.getPath();
                // The custom header requires a preflight from a foreign iframe.
                if (("/music/search".equals(path) || "/music/lyrics".equals(path))
                        && "GET".equals(request.getMethod())
                        && request.getRequestHeaders().entrySet().stream().anyMatch(header ->
                            "X-LTL".equalsIgnoreCase(header.getKey()) && "tv".equals(header.getValue()))) {
                    return musicResponse(uri);
                }
                if (path != null && (path.equals("/tv.html") || path.matches("/assets/[a-zA-Z0-9_.-]+"))) {
                    String mime = path.endsWith(".woff2") ? "font/woff2"
                            : path.endsWith(".webp") ? "image/webp"
                            : path.endsWith(".js") ? "application/javascript"
                            : path.endsWith(".css") ? "text/css" : "text/html";
                    try {
                        boolean binary = mime.startsWith("image/") || mime.startsWith("font/");
                        return new WebResourceResponse(mime, binary ? null : "UTF-8", getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {
                        // Unknown paths must never fall through to a public network request.
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }
        });
        setContentView(web);
        web.requestFocus();
        web.loadUrl(PAGE);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == AudioPicker.REQUEST) audioPicker.result(resultCode, data);
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.tvBack && window.tvBack()", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    private void media(String action) {
        web.evaluateJavascript("window.tvMedia?.('" + action + "')", null);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        String action = switch (event.getKeyCode()) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> "toggle";
            case KeyEvent.KEYCODE_MEDIA_PLAY -> "play";
            case KeyEvent.KEYCODE_MEDIA_PAUSE, KeyEvent.KEYCODE_MEDIA_STOP -> "pause";
            case KeyEvent.KEYCODE_MEDIA_REWIND, KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "previous";
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD, KeyEvent.KEYCODE_MEDIA_NEXT -> "next";
            default -> null;
        };
        if (action == null) return super.dispatchKeyEvent(event);
        if (event.getAction() == KeyEvent.ACTION_DOWN && event.getRepeatCount() == 0) media(action);
        return true;
    }

    @Override
    protected void onPause() {
        foreground = false;
        updateReceiver();
        media("pause");
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        foreground = true;
        updateReceiver();
    }

    @Override
    protected void onDestroy() {
        setContentView(new android.view.View(this));
        audioPicker.disconnect();
        if (port != null) port.close();
        web.destroy();
        super.onDestroy();
    }
}
