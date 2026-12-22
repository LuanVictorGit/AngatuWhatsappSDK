/**
 * Dependencies print straight to the console, and libsignal prints whole Signal sessions, private
 * keys included. Importing this module (first, in index.ts) replaces the console: arguments are
 * never written, at any log level. Each known message is reported once by a fixed label, so the
 * event stays visible without its content.
 */
import { childLogger } from './logger.js';

const LABELS: ReadonlyArray<[prefix: string, label: string]> = [
    ['Closing session', 'signal session closed'],
    ['Opening session', 'signal session opened'],
    ['Removing old closed session', 'old signal session removed'],
    ['Session already closed', 'signal session already closed'],
    ['Session already open', 'signal session already open'],
    ['Closing open session in favor', 'open signal session replaced by an incoming one'],
    ['Decrypted message with closed session', 'message decrypted with a closed signal session'],
    ['Failed to decrypt message with any known session', 'no known signal session decrypts a message'],
    ['Session error', 'signal session error'],
    ['V1 session storage migration error', 'signal session migration failed'],
    ['Migrating session to', 'signal session migrated'],
    ['WARNING: Expected pubkey of length 33', 'unexpected public key length'],
    ['Unhandled bucket type', 'unhandled signal queue bucket'],
    ['Error parsing group metadata', 'group metadata could not be parsed'],
    ['Error deleting temp file', 'temporary file could not be deleted']
];

const METHODS = [
    'log', 'info', 'warn', 'error', 'debug', 'trace', 'dir', 'dirxml', 'table', 'group', 'groupCollapsed',
    'count', 'countReset', 'timeLog', 'timeEnd', 'assert'
] as const;

const logger = childLogger({ component: 'dependency' });
const reported = new Set<string>();

function report(method: string, first: unknown): void {
    const known = typeof first === 'string' ? LABELS.find(([prefix]) => first.startsWith(prefix)) : undefined;
    const label = known ? known[1] : 'unrecognised dependency output';
    if (reported.has(label)) {
        logger.debug({ source: method }, label);
        return;
    }
    reported.add(label);
    logger.info({ source: method }, `${label} (console output withheld, repeats are not logged)`);
}

for (const method of METHODS) {
    console[method] =
        method === 'assert'
            ? (condition?: unknown, ...data: unknown[]) => {
                  if (!condition) report(method, data[0]);
              }
            : (...data: unknown[]) => report(method, data[0]);
}
