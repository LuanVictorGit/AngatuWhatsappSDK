package com.angatusistemas.whatsapp.internal;

import com.angatusistemas.whatsapp.model.Message;
import com.google.gson.JsonParser;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class DecodeDetailsTest {

    @Test
    void theDetailsOfAMessageArriveTyped() {
        Message m = Decode.message("a", JsonParser.parseString("""
                {"messageId":"1","chatId":"c","type":"LOCATION","details":{"latitude":-16.6,"longitude":-49.2,
                "locationName":"Loja","fileName":"a.pdf","fileSize":2048,"voice":true,"pollOptions":["A","B"],"forwarded":true}}
                """).getAsJsonObject());
        assertEquals(-16.6, m.details().latitude());
        assertEquals("Loja", m.details().locationName());
        assertEquals(2048, m.details().fileSize());
        assertTrue(m.details().voice() && m.details().forwarded());
        assertEquals(java.util.List.of("A", "B"), m.details().pollOptions());
    }

    @Test
    void aPlainMessageHasNone() {
        assertNull(Decode.message("a", JsonParser.parseString("{\"messageId\":\"1\",\"chatId\":\"c\"}").getAsJsonObject()).details());
    }
}
