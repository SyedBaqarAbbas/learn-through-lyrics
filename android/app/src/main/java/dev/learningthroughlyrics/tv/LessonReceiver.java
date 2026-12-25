package dev.learningthroughlyrics.tv;

import java.io.BufferedInputStream;
import java.io.Closeable;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import java.util.function.Consumer;

/** Short-lived, one-way drop box. No browsing, file paths or stored lessons are exposed. */
final class LessonReceiver implements Closeable {
    private static final int MAX_BODY = 2 * 1024 * 1024;
    private static final int MAX_HEADERS = 8192;
    private final ServerSocket server;
    private final String path = "/" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    private final String host;
    private final byte[] page;
    private volatile Socket client;

    LessonReceiver(InetAddress address, byte[] page) throws IOException {
        this.page = page;
        server = new ServerSocket(0, 3, address);
        host = address.getHostAddress() + ":" + server.getLocalPort();
    }

    String url() { return "http://" + host + path; }

    void receive(Consumer<String> onUpload) throws IOException {
        while (!server.isClosed()) {
            try (Socket socket = server.accept()) {
                client = socket;
                if (server.isClosed()) return;
                socket.setSoTimeout(5000);
                String upload;
                try {
                    upload = readRequest(socket);
                } catch (IOException | NumberFormatException badRequest) {
                    continue;
                }
                if (upload != null) {
                    onUpload.accept(upload);
                    return;
                }
            } finally {
                client = null;
            }
        }
    }

    private String readRequest(Socket socket) throws IOException {
        DataInputStream in = new DataInputStream(new BufferedInputStream(socket.getInputStream()));
        StringBuilder head = new StringBuilder();
        while (true) {
            if (head.length() >= MAX_HEADERS) return null;
            char c = (char) in.readUnsignedByte();
            head.append(c);
            if (c == '\n' && head.length() >= 4 && head.substring(head.length() - 4).equals("\r\n\r\n")) break;
        }
        String[] lines = head.toString().split("\r\n");
        int length = -1;
        boolean local = false, sameOrigin = false, json = false;
        for (String line : lines) {
            String[] pair = line.split(":", 2);
            if (pair.length != 2) continue;
            String value = pair[1].trim();
            if ("Host".equalsIgnoreCase(pair[0])) local = host.equals(value);
            if ("Origin".equalsIgnoreCase(pair[0])) sameOrigin = ("http://" + host).equals(value);
            if ("Content-Type".equalsIgnoreCase(pair[0])) json = value.equals("application/json");
            if ("Content-Length".equalsIgnoreCase(pair[0])) length = Integer.parseInt(value);
        }
        if (local && lines[0].equals("GET " + path + " HTTP/1.1")) {
            respond(socket, "200 OK", page);
        } else if (local && sameOrigin && json && lines[0].equals("POST " + path + " HTTP/1.1")) {
            if (length < 1 || length > MAX_BODY) {
                respond(socket, "413 Payload Too Large", new byte[0]);
                return null;
            }
            byte[] payload = new byte[length];
            in.readFully(payload);
            respond(socket, "202 Accepted", new byte[0]);
            return new String(payload, StandardCharsets.UTF_8);
        } else {
            respond(socket, "404 Not Found", new byte[0]);
        }
        return null;
    }

    private void respond(Socket socket, String status, byte[] data) throws IOException {
        OutputStream out = socket.getOutputStream();
        String header = "HTTP/1.1 " + status + "\r\nContent-Type: text/html; charset=utf-8\r\n"
                + "Cache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nX-Frame-Options: DENY\r\n"
                + "Connection: close\r\nContent-Length: " + data.length + "\r\n\r\n";
        out.write(header.getBytes(StandardCharsets.US_ASCII));
        out.write(data);
        out.flush();
    }

    @Override
    public void close() throws IOException {
        server.close();
        Socket pending = client;
        if (pending != null) pending.close();
    }
}
