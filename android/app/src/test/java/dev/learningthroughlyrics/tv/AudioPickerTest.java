package dev.learningthroughlyrics.tv;

import org.junit.Test;
import static org.junit.Assert.*;

public class AudioPickerTest {
    private static final String MARKER = "application/x-ltl-test";

    @Test
    public void acceptsOnlyAnAudioRequestMarkedByTheCurrentDocument() {
        String[] request = {"audio/*", MARKER};
        assertTrue(AudioPicker.authorized(MARKER, request));
        assertFalse(AudioPicker.authorized(null, request));
        assertFalse(AudioPicker.authorized("application/x-ltl-next", request));
    }

    @Test
    public void rejectsUnmarkedOrBroaderFileChoosers() {
        assertFalse(AudioPicker.authorized(MARKER, new String[0]));
        assertFalse(AudioPicker.authorized(MARKER, new String[]{"audio/*"}));
        assertFalse(AudioPicker.authorized(MARKER, new String[]{"*/*", MARKER}));
        assertFalse(AudioPicker.authorized(MARKER, new String[]{"audio/*", MARKER, "image/*"}));
    }
}
