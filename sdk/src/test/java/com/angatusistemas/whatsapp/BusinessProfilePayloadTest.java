package com.angatusistemas.whatsapp;

import com.angatusistemas.whatsapp.request.UpdateBusinessProfileRequest;
import com.angatusistemas.whatsapp.request.UpdateBusinessProfileRequest.BusinessHours;
import com.angatusistemas.whatsapp.request.UpdateBusinessProfileRequest.Day;
import com.google.gson.JsonObject;
import org.junit.jupiter.api.Test;

import java.time.DayOfWeek;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The wire shape of a business profile change.
 *
 * @author Angatu Sistemas
 */
class BusinessProfilePayloadTest {

    @Test
    void onlyTheChosenFieldsAreSent() {
        JsonObject payload = WhatsAppClient.businessProfilePayload(UpdateBusinessProfileRequest.empty()
                .withDescription("Agenda online").withWebsites(List.of("https://agendaapp.online")));

        assertEquals("Agenda online", payload.get("description").getAsString());
        assertEquals("https://agendaapp.online", payload.getAsJsonArray("websites").get(0).getAsString());
        assertFalse(payload.has("address"));
        assertFalse(payload.has("hours"));
        assertTrue(UpdateBusinessProfileRequest.empty().isEmpty());
    }

    @Test
    void hoursUseThreeLetterDaysAndMinutes() {
        JsonObject payload = WhatsAppClient.businessProfilePayload(UpdateBusinessProfileRequest.empty()
                .withHours(new BusinessHours("America/Sao_Paulo",
                        List.of(Day.open(DayOfWeek.MONDAY, 480, 1080), Day.appointmentOnly(DayOfWeek.SATURDAY)))));

        JsonObject monday = payload.getAsJsonObject("hours").getAsJsonArray("days").get(0).getAsJsonObject();
        assertEquals("mon", monday.get("day").getAsString());
        assertEquals("specific_hours", monday.get("mode").getAsString());
        assertEquals(480, monday.get("openMinute").getAsInt());
        JsonObject saturday = payload.getAsJsonObject("hours").getAsJsonArray("days").get(1).getAsJsonObject();
        assertEquals("sat", saturday.get("day").getAsString());
        assertFalse(saturday.has("openMinute"));
    }

    @Test
    void impossibleValuesAreRefusedBeforeReachingTheBridge() {
        assertThrows(IllegalArgumentException.class, () -> Day.open(DayOfWeek.MONDAY, 600, 600));
        assertThrows(IllegalArgumentException.class,
                () -> UpdateBusinessProfileRequest.empty().withWebsites(List.of("a", "b", "c")));
        assertThrows(IllegalArgumentException.class, () -> UpdateBusinessProfileRequest.empty().withWebsites(List.of()));
    }
}
