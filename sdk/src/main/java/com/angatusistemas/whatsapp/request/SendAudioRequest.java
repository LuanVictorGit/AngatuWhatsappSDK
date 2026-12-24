package com.angatusistemas.whatsapp.request;

import java.nio.file.Path;
import java.util.Objects;

/**
 * An audio file; voiceNote sends it as a voice note (OGG/Opus expected), preceded by
 * "recording audio..." instead of "typing...".
 *
 * @author Angatu Sistemas
 */
public record SendAudioRequest(String to, Path file, boolean voiceNote, String quotedMessageId, String mimetype) {

    public SendAudioRequest {
        Objects.requireNonNull(to, "to");
        Objects.requireNonNull(file, "file");
    }

    public SendAudioRequest(String to, Path file, boolean voiceNote, String quotedMessageId) {
        this(to, file, voiceNote, quotedMessageId, null);
    }

    public static SendAudioRequest of(String to, Path file) {
        return new SendAudioRequest(to, file, false, null);
    }

    public static SendAudioRequest voiceNote(String to, Path file) {
        return new SendAudioRequest(to, file, true, null);
    }

    public SendAudioRequest quoting(String messageId) {
        return new SendAudioRequest(to, file, voiceNote, messageId, mimetype);
    }

    /** For a file that is not a voice note and not MP3, such as {@code audio/mp4}. */
    public SendAudioRequest withMimetype(String type) {
        return new SendAudioRequest(to, file, voiceNote, quotedMessageId, type);
    }
}
