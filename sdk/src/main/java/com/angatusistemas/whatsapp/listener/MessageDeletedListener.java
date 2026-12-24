package com.angatusistemas.whatsapp.listener;

/**
 * Receives messages revoked for everyone.
 *
 * @author Angatu Sistemas
 */
@FunctionalInterface
public interface MessageDeletedListener {

    void onMessageDeleted(String chatId, String messageId);

    // by: "me" for this account, otherwise the jid of whoever deleted it. Override it to judge who may.
    default void onMessageDeleted(String chatId, String messageId, String by) {
        onMessageDeleted(chatId, messageId);
    }
}
