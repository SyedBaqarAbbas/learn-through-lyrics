package dev.learningthroughlyrics.tv;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import org.junit.Test;
import static org.junit.Assert.*;

public class MusicClientTest {
    @Test
    public void rejectsIncompleteOrOversizedRequestsBeforeConnecting() {
        assertThrows(IOException.class, () -> MusicClient.search(null));
        assertThrows(IOException.class, () -> MusicClient.search("x".repeat(2049)));
        assertThrows(IOException.class, () -> MusicClient.lyrics("Title", " "));
        assertThrows(IOException.class, () -> MusicClient.lyrics("x".repeat(251), "Artist"));
    }

    @Test
    public void preservesUtf8AndRejectsOversizedResponses() throws IOException {
        byte[] json = "[{\"title\":\"موسیقی\"}]".getBytes(StandardCharsets.UTF_8);
        assertArrayEquals(json, MusicClient.readResponse(new ByteArrayInputStream(json)));
        byte[] oversized = new byte[3 * 1024 * 1024 + 1];
        assertThrows(IOException.class, () -> MusicClient.readResponse(new ByteArrayInputStream(oversized)));
    }
}
