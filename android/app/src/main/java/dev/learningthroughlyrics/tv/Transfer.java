package dev.learningthroughlyrics.tv;

import android.content.Context;
import android.graphics.Bitmap;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.util.Base64;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.util.function.Consumer;

final class Transfer {
    private volatile LessonReceiver receiver;
    private volatile boolean stopped;

    void start(Context context, Consumer<String> notify) {
        new Thread(() -> {
            try (LessonReceiver session = new LessonReceiver(localAddress(context), senderPage(context))) {
                receiver = session;
                if (stopped) return;
                String url = session.url();
                notify.accept(new JSONObject().put("url", url).put("qr", qrImage(url)).toString());
                session.receive(data -> notify.accept("{\"upload\":" + JSONObject.quote(data) + "}"));
            } catch (Exception e) {
                if (!stopped) notify.accept("{\"error\":true}");
            }
        }, "lesson-transfer").start();
    }

    void stop() {
        stopped = true;
        LessonReceiver current = receiver;
        if (current != null) {
            try { current.close(); } catch (IOException ignored) { }
        }
    }

    private InetAddress localAddress(Context context) throws IOException {
        ConnectivityManager manager = context.getSystemService(ConnectivityManager.class);
        LinkProperties link = manager.getLinkProperties(manager.getActiveNetwork());
        if (link == null) throw new IOException("No network");
        return link.getLinkAddresses().stream().map(a -> a.getAddress())
                .filter(ip -> ip instanceof Inet4Address && ip.isSiteLocalAddress())
                .findFirst().orElseThrow(() -> new IOException("No local IPv4 address"));
    }

    private byte[] senderPage(Context context) throws IOException {
        try (InputStream input = context.getAssets().open("send.html")) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int n;
            while ((n = input.read(buffer)) != -1) out.write(buffer, 0, n);
            return out.toByteArray();
        }
    }

    private String qrImage(String url) throws Exception {
        int size = 384;
        BitMatrix qr = new QRCodeWriter().encode(url, BarcodeFormat.QR_CODE, size, size);
        int[] pixels = new int[size * size];
        for (int y = 0; y < size; y++) {
            for (int x = 0; x < size; x++) pixels[y * size + x] = qr.get(x, y) ? 0xff101124 : 0xffffffff;
        }
        Bitmap bitmap = Bitmap.createBitmap(pixels, size, size, Bitmap.Config.ARGB_8888);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        bitmap.recycle();
        return "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
    }
}
