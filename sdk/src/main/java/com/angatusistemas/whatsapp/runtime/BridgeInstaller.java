package com.angatusistemas.whatsapp.runtime;

import br.com.angatusistemas.lib.console.Console;
import com.angatusistemas.whatsapp.exception.BridgeErrorCode;
import com.angatusistemas.whatsapp.exception.BridgeException;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.stream.Stream;

/**
 * Extracts the bridge shipped inside the jar (the script and the WebAssembly files it loads from
 * beside itself) into the cache directory, under a folder named after the hash of all of them, so a
 * new SDK version never runs an old file. Files are streamed, never loaded whole into the heap.
 *
 * @author Angatu Sistemas
 */
public final class BridgeInstaller {

    private static final String RESOURCE_ROOT = "/bridge/";
    private static final String SCRIPT = "bridge.mjs";
    // The script goes last: once it is in place, what it loads is already there.
    private static final List<String> FILES = List.of("wasm/nosimd.wasm", "wasm/simd.wasm", SCRIPT);
    private static final long STALE_AFTER_MS = 24 * 60 * 60 * 1000L;

    private record Bundled(String name, long size) {
    }

    private record Bundle(String hash, List<Bundled> files) {
    }

    private BridgeInstaller() {
    }

    public static Path install() {
        return install(RuntimeCacheDirectory.bridgeDirectory());
    }

    static Path install(Path root) {
        Bundle bundle = describe();
        Path directory = root.resolve(bundle.hash().substring(0, 32));
        Path script = directory.resolve(SCRIPT);
        boolean extracted = false;
        for (Bundled file : bundle.files()) {
            Path target = directory.resolve(file.name());
            // Size, not presence: a crash can leave a truncated file behind, and it would stay for good.
            if (!isComplete(target, file.size())) {
                extract(file, target);
                extracted = true;
            }
        }
        if (extracted) {
            Console.info("[whatsapp] bridge installed at %s", script);
            removeOldVersions(directory);
        }
        return script;
    }

    private static boolean isComplete(Path target, long size) {
        try {
            return Files.isRegularFile(target) && Files.size(target) == size;
        } catch (IOException e) {
            return false;
        }
    }

    private static void extract(Bundled file, Path target) {
        try (InputStream in = open(file.name())) {
            Files.createDirectories(target.getParent());
            Path temporary = Files.createTempFile(target.getParent(), "bridge", ".tmp");
            try {
                try (OutputStream out = Files.newOutputStream(temporary)) {
                    in.transferTo(out);
                }
                try (FileChannel channel = FileChannel.open(temporary, StandardOpenOption.WRITE)) {
                    channel.force(true);
                }
                Files.move(temporary, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (IOException e) {
                // Another JVM may have installed it first, and Windows refuses to replace a file in use.
                if (!isComplete(target, file.size())) {
                    throw e;
                }
            } finally {
                Files.deleteIfExists(temporary);
            }
        } catch (IOException e) {
            throw new BridgeException(null, BridgeErrorCode.INTERNAL_ERROR, "failed to install the bridge file " + target, e);
        }
    }

    // Every SDK upgrade extracts a new folder; older ones untouched for a day belong to no running bridge.
    private static void removeOldVersions(Path current) {
        long cutoff = System.currentTimeMillis() - STALE_AFTER_MS;
        try (Stream<Path> folders = Files.list(current.getParent())) {
            folders.filter(folder -> !folder.equals(current)).filter(folder -> modifiedBefore(folder, cutoff)).forEach(folder -> {
                try (Stream<Path> files = Files.walk(folder)) {
                    files.sorted(Comparator.reverseOrder()).forEach(path -> path.toFile().delete());
                } catch (IOException e) {
                    Console.debug("[whatsapp] could not remove the old bridge folder %s: %s", folder, e.getMessage());
                }
            });
        } catch (IOException e) {
            Console.debug("[whatsapp] could not list old bridge folders: %s", e.getMessage());
        }
    }

    private static boolean modifiedBefore(Path folder, long cutoff) {
        try {
            return Files.getLastModifiedTime(folder).toMillis() < cutoff;
        } catch (IOException e) {
            return false;
        }
    }

    private static Bundle describe() {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            List<Bundled> files = new ArrayList<>(FILES.size());
            for (String name : FILES) {
                digest.update(name.getBytes(StandardCharsets.UTF_8));
                try (InputStream in = new DigestInputStream(open(name), digest)) {
                    files.add(new Bundled(name, in.transferTo(OutputStream.nullOutputStream())));
                }
            }
            return new Bundle(HexFormat.of().formatHex(digest.digest()), files);
        } catch (IOException | NoSuchAlgorithmException e) {
            throw new BridgeException(null, BridgeErrorCode.INTERNAL_ERROR, "failed to read the bundled bridge", e);
        }
    }

    private static InputStream open(String name) {
        InputStream in = BridgeInstaller.class.getResourceAsStream(RESOURCE_ROOT + name);
        if (in == null) {
            throw new BridgeException(null, BridgeErrorCode.INTERNAL_ERROR,
                    "bridge file missing from the classpath: the sdk jar was built without bridge/" + name);
        }
        return in;
    }
}
