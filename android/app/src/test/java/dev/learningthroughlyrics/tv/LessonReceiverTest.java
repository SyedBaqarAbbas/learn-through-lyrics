package dev.learningthroughlyrics.tv;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.InetAddress;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.junit.Test;
import static org.junit.Assert.*;

public class LessonReceiverTest {
    @Test
    public void acceptsOneBoundedSameOriginUpload() throws Exception {
        CompletableFuture<String> result = new CompletableFuture<>();
        try (LessonReceiver box = new LessonReceiver(InetAddress.getByName("127.0.0.1"), new byte[0])) {
            Thread worker = new Thread(() -> {
                try { box.receive(result::complete); }
                catch (Exception e) { result.completeExceptionally(e); }
            });
            worker.start();
            URI url = URI.create(box.url());
            String origin = "http://" + url.getAuthority();
            String path = url.getPath();
            assertEquals(404, send(url, "GET /", origin, 0));
            assertEquals(200, send(url, "GET " + path, origin, 0));
            assertEquals(404, send(url, "POST " + path, "https://example.org", 2));
            assertEquals(413, send(url, "POST " + path, origin, 3 * 1024 * 1024));
            assertFalse(result.isDone());
            assertEquals(202, send(url, "POST " + path, origin, 2));
            assertEquals("{}", result.get(2, TimeUnit.SECONDS));
            worker.join(1000);
            assertFalse(worker.isAlive());
        }
    }

    private static int send(URI url, String request, String origin, int length) throws Exception {
        try (Socket socket = new Socket(url.getHost(), url.getPort())) {
            socket.setSoTimeout(2000);
            String data = request + " HTTP/1.1\r\nHost: " + url.getAuthority() + "\r\nOrigin: " + origin
                    + "\r\nContent-Type: application/json\r\nContent-Length: " + length + "\r\n\r\n"
                    + (length == 2 ? "{}" : "");
            socket.getOutputStream().write(data.getBytes(StandardCharsets.US_ASCII));
            BufferedReader reader = new BufferedReader(new InputStreamReader(socket.getInputStream()));
            return Integer.parseInt(reader.readLine().split(" ")[1]);
        }
    }
}
