package com.angatusistemas.whatsapp.request;

import java.time.DayOfWeek;
import java.util.List;
import java.util.Objects;

/**
 * Changes to the connected account's WhatsApp Business profile. A field left null is not touched; an empty
 * text clears it. Websites cannot be cleared: send one or two, or leave them null. The account must be a
 * WhatsApp Business account: on a personal one WhatsApp is expected to refuse and the returned future
 * fails. The cover photo ({@code updateCoverPhoto}) is uploaded as given, so send a ready 1920x1080 JPEG.
 *
 * @author Angatu Sistemas
 */
public record UpdateBusinessProfileRequest(String description, String address, String email, List<String> websites,
                                           BusinessHours hours) {

    public UpdateBusinessProfileRequest {
        websites = websites == null ? null : List.copyOf(websites);
        if (websites != null && (websites.isEmpty() || websites.size() > 2)) {
            throw new IllegalArgumentException("WhatsApp accepts one or two websites");
        }
    }

    public static UpdateBusinessProfileRequest empty() {
        return new UpdateBusinessProfileRequest(null, null, null, null, null);
    }

    public UpdateBusinessProfileRequest withDescription(String value) {
        return new UpdateBusinessProfileRequest(value, address, email, websites, hours);
    }

    public UpdateBusinessProfileRequest withAddress(String value) {
        return new UpdateBusinessProfileRequest(description, value, email, websites, hours);
    }

    public UpdateBusinessProfileRequest withEmail(String value) {
        return new UpdateBusinessProfileRequest(description, address, value, websites, hours);
    }

    public UpdateBusinessProfileRequest withWebsites(List<String> value) {
        return new UpdateBusinessProfileRequest(description, address, email, value, hours);
    }

    public UpdateBusinessProfileRequest withHours(BusinessHours value) {
        return new UpdateBusinessProfileRequest(description, address, email, websites, value);
    }

    public boolean isEmpty() {
        return description == null && address == null && email == null && websites == null && hours == null;
    }

    /** IANA time zone plus one entry per day that has hours; a day left out is shown as closed. */
    public record BusinessHours(String timezone, List<Day> days) {

        public BusinessHours {
            Objects.requireNonNull(timezone, "timezone");
            days = List.copyOf(days);
            if (days.isEmpty()) throw new IllegalArgumentException("business hours need at least one day");
        }
    }

    public record Day(DayOfWeek day, Mode mode, int openMinute, int closeMinute) {

        public Day {
            Objects.requireNonNull(day, "day");
            Objects.requireNonNull(mode, "mode");
            if (mode == Mode.SPECIFIC_HOURS && (openMinute < 0 || closeMinute > 24 * 60 || openMinute >= closeMinute)) {
                throw new IllegalArgumentException("opening hours out of range");
            }
        }

        public static Day open(DayOfWeek day, int openMinute, int closeMinute) {
            return new Day(day, Mode.SPECIFIC_HOURS, openMinute, closeMinute);
        }

        public static Day allDay(DayOfWeek day) {
            return new Day(day, Mode.OPEN_24H, 0, 0);
        }

        public static Day appointmentOnly(DayOfWeek day) {
            return new Day(day, Mode.APPOINTMENT_ONLY, 0, 0);
        }
    }

    public enum Mode {
        SPECIFIC_HOURS("specific_hours"),
        OPEN_24H("open_24h"),
        APPOINTMENT_ONLY("appointment_only");

        private final String wireValue;

        Mode(String wireValue) {
            this.wireValue = wireValue;
        }

        public String wireValue() {
            return wireValue;
        }
    }
}
