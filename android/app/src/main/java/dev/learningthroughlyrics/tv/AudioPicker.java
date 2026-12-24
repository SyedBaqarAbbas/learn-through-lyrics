package dev.learningthroughlyrics.tv;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Process;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.Toast;
import java.util.Arrays;
import java.util.UUID;

final class AudioPicker extends WebChromeClient {
    static final int REQUEST = 1;
    private static final String AUDIO = "audio/*";
    private final Activity activity;
    private final String page;
    private WebView connected;
    private String marker;
    private ValueCallback<Uri[]> pending;

    AudioPicker(Activity activity, String page) {
        this.activity = activity;
        this.page = page;
    }

    void connect(WebView web) {
        if (marker != null || !page.equals(web.getUrl())) return;
        connected = web;
        // WebView doesn't identify the requesting frame. Only the packaged top
        // document can add this private MIME type before a file input opens.
        marker = "application/x-ltl-" + UUID.randomUUID();
        web.evaluateJavascript(String.format("""
            if (location.href === '%s') {
                document.addEventListener('click', ({target}) => {
                    if (target instanceof HTMLInputElement && target.type === 'file' && target.accept === 'audio/*') {
                        target.dataset.ltlPicker = 'open';
                        target.accept = 'audio/*,%s';
                        setTimeout(() => { target.accept = 'audio/*'; }, 0);
                    }
                }, true);
                document.addEventListener('cancel', event => {
                    const input = event.target;
                    if (input.dataset?.ltlPicker === 'cancelled') event.stopImmediatePropagation();
                    else if (input.dataset?.ltlPicker === 'open') input.dataset.ltlPicker = 'cancelled';
                }, true);
                document.addEventListener('change', ({target}) => {
                    if (target.dataset?.ltlPicker === 'open') delete target.dataset.ltlPicker;
                }, true);
            }
            """, page, marker), null);
    }

    void disconnect() {
        connected = null;
        marker = null;
        finish(null);
    }

    static boolean authorized(String marker, String[] types) {
        if (marker == null || types.length != 2) return false;
        return Arrays.asList(types).containsAll(Arrays.asList(AUDIO, marker));
    }

    @Override
    public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
        if (pending != null || !page.equals(view.getUrl()) || params.getMode() != FileChooserParams.MODE_OPEN
                || params.isCaptureEnabled() || !authorized(marker, params.getAcceptTypes())) return false;
        pending = callback;
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(AUDIO).putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        try {
            activity.startActivityForResult(pick, REQUEST);
        } catch (ActivityNotFoundException | SecurityException e) {
            Toast.makeText(activity, "No audio file picker available on this TV.", Toast.LENGTH_LONG).show();
            finish(null);
        }
        return true;
    }

    void result(int code, Intent data) {
        ValueCallback<Uri[]> callback = pending;
        if (callback == null) return;
        if (code != Activity.RESULT_OK || data == null) {
            finish(null);
            return;
        }
        Uri uri = data.getData();
        new Thread(() -> {
            boolean valid = isAudio(uri);
            activity.runOnUiThread(() -> {
                if (callback != pending) return;
                if (!valid) Toast.makeText(activity, "Choose a readable audio file.", Toast.LENGTH_LONG).show();
                finish(valid ? new Uri[]{uri} : null);
            });
        }, "audio-picker").start();
    }

    private boolean isAudio(Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme()) || uri.getAuthority() == null) return false;
        try {
            if (activity.checkUriPermission(uri, Process.myPid(), Process.myUid(),
                    Intent.FLAG_GRANT_READ_URI_PERMISSION) != PackageManager.PERMISSION_GRANTED) return false;
            String type = activity.getContentResolver().getType(uri);
            return type != null && type.startsWith("audio/");
        } catch (RuntimeException e) {
            return false;
        }
    }

    private void finish(Uri[] selection) {
        ValueCallback<Uri[]> callback = pending;
        pending = null;
        if (callback == null) return;
        callback.onReceiveValue(selection);
        // Older TV WebViews don't fire cancel. Deliver it once even if the
        // browser also fires it, so the lesson can resume after the picker.
        if (selection == null && connected != null) {
            connected.evaluateJavascript("""
                document.querySelector('input[data-ltl-picker="open"]')?.dispatchEvent(new Event('cancel'));
                """, null);
        }
    }
}
