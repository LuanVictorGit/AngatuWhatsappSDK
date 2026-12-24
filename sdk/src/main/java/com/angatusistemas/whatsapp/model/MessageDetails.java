package com.angatusistemas.whatsapp.model;

import java.util.List;

/**
 * What a kind of message carries beyond its text: the file of a media message, a place, a contact card, a
 * poll. Absent values are null, zero or empty.
 *
 * @author Angatu Sistemas
 */
public record MessageDetails(
        String fileName,
        long fileSize,
        int seconds,
        boolean voice,
        Double latitude,
        Double longitude,
        String locationName,
        String address,
        String contactName,
        String vcard,
        String pollName,
        List<String> pollOptions,
        int pollSelectable,
        boolean forwarded) {
}
