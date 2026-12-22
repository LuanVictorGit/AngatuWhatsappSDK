package com.angatusistemas.whatsapp.runtime;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/**
 * The installed bridge matches what the jar ships, and a damaged cache folder is repaired.
 *
 * @author Angatu Sistemas
 */
class BridgeInstallerTest {

    private static final List<String> FILES = List.of("bridge.mjs", "wasm/simd.wasm", "wasm/nosimd.wasm");

    @Test
    void installsTheScriptWithItsWasmAndRepairsDamagedFiles(@TempDir Path root) throws IOException {
        Path directory = BridgeInstaller.install(root).getParent();
        assertMatchesTheJar(directory);

        Files.write(directory.resolve("wasm/simd.wasm"), new byte[0]);
        Files.delete(directory.resolve("wasm/nosimd.wasm"));
        BridgeInstaller.install(root);

        assertMatchesTheJar(directory);
    }

    private static void assertMatchesTheJar(Path directory) throws IOException {
        for (String name : FILES) {
            try (InputStream shipped = BridgeInstaller.class.getResourceAsStream("/bridge/" + name)) {
                assertArrayEquals(shipped.readAllBytes(), Files.readAllBytes(directory.resolve(name)), name);
            }
        }
    }
}
