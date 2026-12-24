package com.angatusistemas.whatsapp;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import org.junit.jupiter.api.Test;

/**
 * From which moment messages are delivered: the one the application asks for, never a future one.
 *
 * @author Angatu Sistemas
 */
class AcceptSinceTest {

    @Test
    void thePastIsTakenAndTheFutureIsNot() {
        Instant now = Instant.parse("2026-01-01T12:00:00Z");
        assertEquals(now.getEpochSecond() - 120, WhatsAppClient.acceptSince(now.minusSeconds(120), now));
        assertEquals(now.getEpochSecond(), WhatsAppClient.acceptSince(null, now));
        assertEquals(now.getEpochSecond(), WhatsAppClient.acceptSince(now.plusSeconds(3600), now));
    }
}
