// Named import: pino's default export does not resolve to a callable type under NodeNext.
import { pino, type LogFn, type LoggerOptions } from 'pino';
import { foreignErrorText, redactBindings, redactLogArgs } from './redact.js';

/**
 * Structured JSON logging to stdout, one record per line. The Java side reads
 * this stream and re-emits it, so the shape stays pino's default. No transport
 * is configured: pino transports load a worker by dynamic path, which does not
 * survive bundling into a single file.
 */
const level = process.env.ANGATU_BRIDGE_LOG_LEVEL ?? 'info';

const REDACT = {
    paths: ['token', '*.token', 'creds', '*.creds', 'authState', '*.authState'],
    censor: '[redacted]'
};

/** Debug and trace are an explicit opt-in to raw records; every other level is redacted. */
const SHOWS_EVERYTHING = level === 'debug' || level === 'trace';

function createRoot(onLog: (args: unknown[], write: (safe: unknown[]) => void) => void) {
    const options: LoggerOptions = {
        level,
        redact: REDACT,
        timestamp: pino.stdTimeFunctions.isoTime,
        // pino's error serializer rewrites any object with a message, the reduced errors included.
        serializers: { err: (value: unknown) => (value instanceof Error ? pino.stdSerializers.err(value) : value) },
        hooks: {
            logMethod(args: unknown[], method: LogFn) {
                onLog(args, (safe) => method.apply(this, safe as Parameters<LogFn>));
            }
        }
    };
    const root = pino(options);
    if (!SHOWS_EVERYTHING) {
        // Children inherit this override, and with it the filter on their bindings.
        const child = root.child;
        root.child = function (this: typeof root, bindings: Record<string, unknown>, childOptions?: object) {
            return child.call(this, redactBindings(bindings), childOptions);
        } as typeof root.child;
    }
    return root;
}

function safeArgs(args: unknown[]): unknown[] {
    return SHOWS_EVERYTHING ? args : redactLogArgs(args);
}

export const rootLogger = createRoot((args, write) => write(safeArgs(args)));

export function childLogger(bindings: Record<string, unknown>) {
    return rootLogger.child(bindings);
}

export type Logger = ReturnType<typeof childLogger>;

/**
 * Logger for the WebAssembly core: one per process, owned by no account. Its message text is written
 * outside this process's code and can quote what failed to parse, so it is cut like any other
 * foreign error text.
 */
export function coreLogger(): Logger {
    return createRoot((args, write) => {
        write(SHOWS_EVERYTHING ? args : redactLogArgs(args.map((a) => (typeof a === 'string' ? foreignErrorText(a) : a))));
    }).child({ component: 'core' });
}

/**
 * Lines Baileys logs at error level that are the protocol working as designed:
 * a group message from a device we have no Signal session with yet, answered
 * with a retry receipt. In a busy group they bury every useful line, so each
 * one is explained once and its repeats are only counted.
 */
const PROTOCOL_NOISE: ReadonlyArray<{ fragment: string; explanation: string }> = [
    {
        fragment: 'failed to decrypt message',
        explanation:
            'group message we could not decrypt (no Signal session with the sending device yet); ' +
            'Baileys already asked the sender to resend. Normal protocol behaviour. Repeats are counted, ' +
            'not logged (ANGATU_BRIDGE_LOG_LEVEL=debug shows them).'
    },
    {
        fragment: 'sent retry receipt',
        explanation: 'retry receipt sent for a message we could not decrypt. Repeats are counted, not logged.'
    }
];

const noiseCounters = new Map<string, Map<string, number>>();

export function protocolNoise(instanceId: string): Record<string, number> {
    const counters = noiseCounters.get(instanceId);
    return counters ? Object.fromEntries(counters) : {};
}

export function forgetProtocolNoise(instanceId: string): void {
    noiseCounters.delete(instanceId);
}

function countNoise(instanceId: string, fragment: string): number {
    let counters = noiseCounters.get(instanceId);
    if (!counters) {
        counters = new Map();
        noiseCounters.set(instanceId, counters);
    }
    const total = (counters.get(fragment) ?? 0) + 1;
    counters.set(fragment, total);
    return total;
}

/**
 * Logger handed to Baileys for one account. A separate root (not a child)
 * because the noise filter lives in `hooks.logMethod`, which only a root has.
 */
export function baileysLogger(instanceId: string) {
    const explained = new Set<string>();
    return createRoot((args, write) => {
        if (SHOWS_EVERYTHING) {
            write(args);
            return;
        }
        const text = args.find((a) => typeof a === 'string') as string | undefined;
        // The whole message: "sent retry receipt, but failed to save its keys" is a real failure.
        const noise = text ? PROTOCOL_NOISE.find((n) => text === n.fragment) : undefined;
        if (!noise) {
            write(safeArgs(args));
            return;
        }
        const total = countNoise(instanceId, noise.fragment);
        if (!explained.has(noise.fragment)) {
            explained.add(noise.fragment);
            write([noise.explanation]);
        } else if (total % 500 === 0) {
            // An escalation of decrypt failures is the early sign of a degrading Signal session.
            write([
                { occurrences: total, fragment: noise.fragment },
                'protocol noise repeating often - check get_status if the number is unstable'
            ]);
        }
    }).child({ instanceId, component: 'baileys' });
}

/**
 * The port announcement the Java side waits for. It has its own logger so that no log level can
 * silence it: without the line the client never connects.
 */
export function announceReady(fields: Record<string, unknown>): void {
    pino({ level: 'info', timestamp: pino.stdTimeFunctions.isoTime }).info({ component: 'bridge', ...fields }, 'bridge_ready');
}
