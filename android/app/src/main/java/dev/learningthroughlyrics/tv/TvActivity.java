package dev.learningthroughlyrics.tv;

import android.app.Activity;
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
import java.io.IOException;

public final class TvActivity extends Activity {
    private static final String ORIGIN = "https://dev.learningthroughlyrics.tv";
    private WebView web;
    private WebMessagePort port;
    private Transfer transfer;
    private boolean receiving;
    private boolean foreground;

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
        web.setBackgroundColor(0xff101124);
        WebSettings settings = web.getSettings();
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setTextZoom(100);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (url.equals(ORIGIN + "/tv.html")) connectPage();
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
                if (path != null && (path.equals("/tv.html") || path.matches("/assets/[a-zA-Z0-9_.-]+"))) {
                    String mime = path.endsWith(".js") ? "application/javascript"
                            : path.endsWith(".css") ? "text/css" : "text/html";
                    try {
                        return new WebResourceResponse(mime, "UTF-8", getAssets().open(path.substring(1)));
                    } catch (IOException ignored) {
                        // Unknown paths must never fall through to a public network request.
                    }
                }
                return new WebResourceResponse("text/plain", "UTF-8", null);
            }
        });
        setContentView(web);
        web.requestFocus();
        web.loadUrl(ORIGIN + "/tv.html");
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
        if (port != null) port.close();
        web.destroy();
        super.onDestroy();
    }
}
