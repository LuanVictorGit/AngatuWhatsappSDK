/**
 * What may leave this process in a log line or an error message. The host application's log is not
 * a safe place for WhatsApp identities, so everything here works by allowlist: a log record keeps
 * only the operational fields named below, errors are reduced to type, codes and stack frames, and
 * whatever free text remains is scrubbed of addresses, numbers and key material. A field nobody
 * listed is dropped, so a new Baileys release cannot start leaking by adding one.
 */

// The lookbehinds anchor each match at the start of a run: without them a long run with no "@" is
// retried from every character, which is quadratic on the only event loop.
const JID = /(?<![\w.+:-])[\w.+:-]*@(?:s\.whatsapp\.net|lid|g\.us|c\.us|broadcast|newsletter|call|hosted\.lid|hosted)(?![\w.])/g;
const EMAIL = /(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const BUFFER = /<Buffer[^>]*>/g;
const HEX_BLOB = /[0-9a-fA-F]{24,}/g;
const BASE64_BLOB = /[A-Za-z0-9+/_-]{24,}={0,2}/g;
const INTERNATIONAL_PHONE = /\+\d[\d\s().-]{6,}\d/g;
const LOCAL_PHONE = /\(\d{2,3}\)\s?\d{4,5}[\s-]?\d{4}|\b\d{2}\s9?\d{4}[\s-]\d{4}\b/g;
const LONG_DIGITS = /\d{7,}/g;

/** A long run is taken for a key only when it mixes cases and digits, which words and paths rarely do. */
function looksRandom(value: string): boolean {
    return /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value);
}

function scrubIdentifiers(text: string): string {
    return text
        .replace(JID, '[jid]')
        .replace(EMAIL, '[email]')
        .replace(INTERNATIONAL_PHONE, '[number]')
        .replace(LOCAL_PHONE, '[number]')
        .replace(LONG_DIGITS, '[number]');
}

export function scrubText(text: string): string {
    const withoutBlobs = text
        .replace(JID, '[jid]')
        .replace(EMAIL, '[email]')
        .replace(BUFFER, '[buffer]')
        .replace(HEX_BLOB, (run) => (/^\d+$/.test(run) ? '[number]' : '[key]'))
        .replace(BASE64_BLOB, (run) => (looksRandom(run) ? '[key]' : run));
    return scrubIdentifiers(withoutBlobs);
}

/**
 * Text written by a library about something that failed. It often quotes the offending input (a
 * JSON parser quotes the document, Baileys appends the payload), and no pattern recognises a
 * person's name, so only the part before the first delimiter survives.
 */
export function foreignErrorText(text: string): string {
    const head = text.split(/[:"'`({[<\r\n]/, 1)[0] ?? '';
    return scrubText(head.trim()).slice(0, 160);
}

interface ReducedError {
    type: string;
    message?: string;
    code?: string | number;
    statusCode?: number;
    stack?: string;
}

function frames(stack: string, message: string): string | undefined {
    const at = message ? stack.indexOf(message) : -1;
    const body = at >= 0 ? stack.slice(at + message.length) : stack;
    const lines = body.split('\n').filter((line) => /^\s+at /.test(line)).slice(0, 12);
    return lines.length > 0 ? lines.map((line) => scrubIdentifiers(line.trimEnd())).join('\n') : undefined;
}

function reduceError(value: object): ReducedError {
    // Only a real error has a class name here; on a plain object `name` may be a person's.
    const isError = value instanceof Error;
    const error = value as {
        name?: unknown;
        message?: unknown;
        code?: unknown;
        stack?: unknown;
        statusCode?: unknown;
        output?: { statusCode?: unknown };
        constructor?: { name?: string };
    };
    const name = isError && typeof error.name === 'string' && error.name !== 'Error' ? error.name : error.constructor?.name;
    const message = typeof error.message === 'string' ? error.message : '';
    const reduced: ReducedError = { type: name && /^[\w.]{1,64}$/.test(name) ? name : 'Error' };
    // Our own refusals are written by this bridge; a parser's message is nothing but its input.
    if (message && reduced.type !== 'SyntaxError') {
        reduced.message = reduced.type === 'BridgeCommandError' ? scrubText(message) : foreignErrorText(message);
    }
    if (typeof error.code === 'number' || (typeof error.code === 'string' && /^[A-Z_\d-]{1,48}$/.test(error.code))) {
        reduced.code = error.code;
    }
    const statusCode = error.output?.statusCode ?? error.statusCode;
    if (typeof statusCode === 'number') {
        reduced.statusCode = statusCode;
    }
    if (typeof error.stack === 'string') {
        reduced.stack = frames(error.stack, message);
    }
    return reduced;
}

const ERROR_KEYS = new Set(['err', 'error', 'e', 'ackErr', 'uploadError']);

const OPERATIONAL_KEYS = new Set([
    'action', 'attempt', 'attempts', 'count', 'delay', 'dropped', 'errorCode', 'event', 'file', 'folder',
    'fragment', 'host', 'idleMs', 'occurrences', 'opName', 'path', 'port', 'previousOwner', 'removed',
    'retryCount', 'retryInMs', 'signal', 'source', 'statusCode'
]);

const VERSION_KEYS = new Set(['version', 'bridgeVersion', 'baileysVersion']);
const VERSION = /^\d+(\.\d+){1,3}(-[\w.]+)?$/;

/** File and folder names are identifiers, not free text: numbers inside them go, the rest stays readable. */
const PATH_KEYS = new Set(['file', 'folder', 'path']);

function errorValue(value: unknown): unknown {
    if (typeof value === 'object' && value !== null) return reduceError(value);
    if (typeof value === 'string') return foreignErrorText(value);
    return typeof value === 'number' || typeof value === 'boolean' ? value : undefined;
}

function redactObject(source: Record<string, unknown>): Record<string, unknown> {
    const kept: Record<string, unknown> = {};
    const omitted: string[] = [];
    let unnamed = 0;
    for (const key of Object.keys(source)) {
        const value = source[key];
        if (value === undefined) continue;
        if (ERROR_KEYS.has(key) || value instanceof Error) {
            kept[key] = errorValue(value);
        } else if (key === 'trace' && typeof value === 'string') {
            kept[key] = frames(value, '');
        } else if (key === 'msg' && typeof value === 'string') {
            kept[key] = scrubText(value);
        } else if (key === 'instanceId' && typeof value === 'string') {
            // Chosen by the host application and needed to tell accounts apart.
            kept[key] = value;
        } else if (VERSION_KEYS.has(key) && typeof value === 'string' && VERSION.test(value)) {
            kept[key] = value;
        } else if (OPERATIONAL_KEYS.has(key) && (typeof value === 'number' || typeof value === 'boolean' || value === null)) {
            kept[key] = value;
        } else if (OPERATIONAL_KEYS.has(key) && typeof value === 'string') {
            kept[key] = PATH_KEYS.has(key) ? scrubIdentifiers(value) : scrubText(value);
        } else if (/^[A-Za-z_]{1,32}$/.test(key)) {
            omitted.push(key);
        } else {
            unnamed++;
        }
    }
    if (unnamed > 0) omitted.push(`+${unnamed}`);
    if (omitted.length > 0) kept.omitted = omitted.join(',');
    return kept;
}

function redactValue(value: unknown): unknown {
    if (typeof value === 'string') return scrubText(value);
    // A phone number can arrive as a number too.
    if (typeof value === 'number') return Number.isInteger(value) && Math.abs(value) >= 1_000_000 ? '[number]' : value;
    return typeof value === 'object' && value !== null ? '[omitted]' : value;
}

/** The arguments of a pino call, safe to write. Never throws: a hostile getter costs the record, not the process. */
export function redactLogArgs(args: unknown[]): unknown[] {
    try {
        const [first, ...rest] = args;
        const head =
            first instanceof Error
                ? { err: reduceError(first) }
                : typeof first === 'object' && first !== null
                  ? redactObject(first as Record<string, unknown>)
                  : redactValue(first);
        return [head, ...rest.map(redactValue)];
    } catch {
        return ['log record dropped: it could not be redacted safely'];
    }
}

/** Child bindings skip pino's log hook, so they are filtered where the child is created. */
export function redactBindings(bindings: Record<string, unknown>): Record<string, unknown> {
    const kept: Record<string, unknown> = {};
    for (const key of ['component', 'class', 'instanceId']) {
        if (typeof bindings[key] === 'string') kept[key] = bindings[key];
    }
    if (typeof bindings.msgId === 'string') kept.msgId = scrubText(bindings.msgId);
    return kept;
}
