package com.angatusistemas.whatsapp.bridge;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

/**
 * Reading the bridge output must not stop the application's virtual threads. A blocked pipe read
 * holds its carrier: with two processors the spare carrier the scheduler creates is retired after
 * 30 s of idleness and never replaced, so nothing virtual runs until the bridge prints something.
 * The probe needs a JVM of its own, with two processors, a child that prints nothing and more than
 * 30 s of silence.
 *
 * @author Angatu Sistemas
 */
class BridgeProcessThreadsTest {

    private static final int STARVED = 3;

    @Test
    void virtualThreadsKeepRunningWhileTheBridgeIsSilent() throws IOException, InterruptedException {
        Process jvm = java(Probe.class, "-XX:ActiveProcessorCount=2").redirectErrorStream(true).start();
        try {
            assertTrue(jvm.waitFor(90, TimeUnit.SECONDS), "the probe did not finish");
            assertEquals(0, jvm.exitValue(), new String(jvm.getInputStream().readAllBytes(), StandardCharsets.UTF_8));
        } finally {
            jvm.destroyForcibly();
        }
    }

    private static ProcessBuilder java(Class<?> main, String... options) {
        ProcessBuilder builder = new ProcessBuilder(Path.of(System.getProperty("java.home"), "bin", "java").toString());
        builder.command().addAll(List.of(options));
        builder.command().addAll(List.of("-cp", System.getProperty("java.class.path"), main.getName()));
        return builder;
    }

    static final class Probe {

        public static void main(String[] args) throws IOException, InterruptedException {
            Process silent = java(Silent.class).start();
            new BridgeProcess(silent, "probe");
            Thread.sleep(Duration.ofSeconds(40));
            boolean ran = Thread.ofVirtual().start(() -> { }).join(Duration.ofSeconds(10));
            silent.descendants().forEach(ProcessHandle::destroyForcibly);
            silent.destroyForcibly();
            System.exit(ran ? 0 : STARVED);
        }
    }

    static final class Silent {

        public static void main(String[] args) throws InterruptedException {
            Thread.sleep(Duration.ofMinutes(2));
        }
    }
}
