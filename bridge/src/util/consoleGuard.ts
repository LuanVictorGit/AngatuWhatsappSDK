/**
 * Dependencies can print straight to the console, past every filter of the loggers (libsignal 6
 * printed whole Signal sessions, private keys included). Importing this module (first, in index.ts)
 * replaces the console: arguments are never written, at any log level. Each known message is
 * reported once by a fixed label, so the event stays visible without its content.
 */
import { childLogger } from './logger.js';

const LABELS: ReadonlyArray<[prefix: string, label: string]> = [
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
