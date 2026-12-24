package com.angatusistemas.whatsapp.bridge;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.angatusistemas.whatsapp.internal.Jids;
import org.junit.jupiter.api.Test;

/**
 * Which bridge output reaches the application log: structured records, which the bridge already
 * redacted, and what Node writes about its own crash. Also that the SDK's own refusals do not
 * repeat the number they refuse.
 *
 * @author Angatu Sistemas
 */
class BridgeProcessOutputTest {

    @Test
    void onlyStructuredRecordsAreLogRecords() {
        assertTrue(BridgeProcess.logRecord("{\"level\":30,\"time\":\"2026-01-01T00:00:00.000Z\",\"msg\":\"ok\"}").isPresent());
        assertTrue(BridgeProcess.logRecord("Closing session: SessionEntry {").isEmpty());
        assertTrue(BridgeProcess.logRecord("    privKey: <Buffer c4 a1 d2 e3>,").isEmpty());
        assertTrue(BridgeProcess.logRecord("{ privKey: 'c4a1' }").isEmpty());
        assertTrue(BridgeProcess.logRecord("5511987654321").isEmpty());
        assertTrue(BridgeProcess.logRecord("}").isEmpty());
    }

    @Test
    void errorOutputPassesOnlyWhenItIsAboutTheCrashOrNoAccountExistsYet() {
        assertTrue(BridgeProcess.isSafeErrorOutput("Error: listen EADDRINUSE", false));
        assertTrue(BridgeProcess.isSafeErrorOutput("FATAL ERROR: Reached heap limit", true));
        assertTrue(BridgeProcess.isSafeErrorOutput("    at Object.<anonymous> (bridge.mjs:1:1)", true));
        assertTrue(BridgeProcess.isSafeErrorOutput("Node.js v24.0.0", true));
        assertFalse(BridgeProcess.isSafeErrorOutput("  participant_pn: '5511987654321@s.whatsapp.net',", true));
    }

    @Test
    void theBridgeGetsNoSecretOfTheApplication() {
        for (String needed : new String[]{"PATH", "Path", "HOME", "TZ", "LC_ALL", "SystemRoot", "ANGATU_WA_VERSION_OFF",
                "ANGATU_BRIDGE_IDLE_MS"}) {
            assertTrue(BridgeProcess.isInherited(needed), needed);
        }
        for (String secret : new String[]{"ANGATU_CRM_TOKEN", "DEBUG", "NODE_DEBUG", "NODE_OPTIONS", "DATABASE_URL",
                "ANGATU_DB_PATH"}) {
            assertFalse(BridgeProcess.isInherited(secret), secret);
        }
    }

    @Test
    void refusingANumberDoesNotRepeatIt() {
        IllegalArgumentException refusal = assertThrows(IllegalArgumentException.class, () -> Jids.of("551198"));
        assertFalse(refusal.getMessage().contains("551198"));
    }
}
