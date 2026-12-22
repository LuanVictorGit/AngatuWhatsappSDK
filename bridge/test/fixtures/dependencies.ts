/**
 * Runs in a child process: the real console guard and loggers, fed by the real Signal repository of
 * Baileys over its WebAssembly core and by records shaped like the ones Baileys writes.
 */
import '../../src/util/consoleGuard.js';
import '../../src/util/coreLogger.js';
import { addTransactionCapability, binaryNodeToString, DEFAULT_CONNECTION_CONFIG, initAuthCreds } from 'baileys';
import { logMessage } from 'baileys-core';
import { baileysLogger, childLogger } from '../../src/util/logger.js';
import { GROUP, JID, NAME, PHONE, PRIVATE_KEY } from '../canaries.js';

const rows = new Map<string, unknown>();
const signalLog = baileysLogger('signal') as never;
const keys = addTransactionCapability(
    {
        get: async (type, ids) => Object.fromEntries(ids.map((id) => [id, rows.get(`${type}-${id}`)])) as never,
        set: async (data) => {
            for (const [type, group] of Object.entries(data)) {
                for (const [id, value] of Object.entries(group as object)) rows.set(`${type}-${id}`, value);
            }
        }
    },
    signalLog,
    { maxCommitRetries: 1, delayBetweenTriesMs: 1 }
);
const signal = DEFAULT_CONNECTION_CONFIG.makeSignalRepository({ creds: initAuthCreds(), keys }, signalLog);
// A damaged session row, then a message nobody can decrypt: what the core says about each, and what it throws.
rows.set(`session-${PHONE}.0`, { _sessions: { [NAME]: { currentRatchet: PRIVATE_KEY } } });
for (const attempt of [
    () => signal.encryptMessage({ jid: JID, data: Buffer.from(NAME) }),
    () => signal.decryptMessage({ jid: JID, type: 'msg', ciphertext: PRIVATE_KEY }),
    () => signal.decryptGroupMessage({ group: GROUP, authorJid: JID, msg: PRIVATE_KEY })
]) {
    await attempt().then(
        () => assertUnreachable(),
        (err) => childLogger({ component: 'signal' }).warn({ err }, 'signal operation failed')
    );
}
logMessage('warn', `invalid value: "${NAME}" ${JID} ${PRIVATE_KEY.toString('hex')}`);

function assertUnreachable(): never {
    throw new Error('the signal operation was expected to fail');
}

console.error('Error parsing group metadata:', new Error(NAME).stack);
console.error('Error parsing group metadata:', NAME);
console.log('Error deleting temp file ', JID);
console.info('Closing session:', { privKey: PRIVATE_KEY, notify: NAME });
console.log(NAME, PHONE, PRIVATE_KEY);
console.assert(false, NAME);
console.dir({ privKey: PRIVATE_KEY });

const node = binaryNodeToString({
    tag: 'message',
    attrs: { from: GROUP, participant: JID, participant_pn: JID, notify: NAME, id: '3EB0C1' },
    content: [{ tag: 'body', attrs: {}, content: NAME }]
});
const baileys = baileysLogger('reader').child({ class: 'baileys', chat: JID });
const boom = Object.assign(new Error(`not-authorized: ${NAME} ${JID}`), {
    data: { notify: NAME, participant_pn: JID },
    output: { statusCode: 401 }
});

baileys.error({ error: boom, node }, 'error in handling message');
baileys.error({ err: boom, msgId: '3EB0C1' }, 'sent retry receipt, but failed to save its keys');
baileys.error({ node }, 'sent retry receipt');
baileys.error({ err: boom, key: { remoteJid: GROUP, participant: JID }, msgAttrs: { notify: NAME } }, 'failed to send retry');
baileys.error(boom);
baileys.warn({ ackErr: `rejected: ${NAME}`, trace: `Error: ${NAME}\n    at upload (bridge.mjs:1:1)` }, 'ack error');
baileys.warn(`Invalid or empty LID user for PN ${JID}: lidUser = "${PHONE}"`);
baileys.info({ jid: JID, [JID]: 1 }, 'sent %s to %o', PHONE, { name: NAME });
baileys.info({ err: new SyntaxError(`Unexpected token 'M', "${NAME} ${PHONE}" is not valid JSON`) }, 'bad file');
childLogger({ component: 'auth' }).error({ file: `session-${PHONE}.0.json`, err: boom }, 'unreadable auth file');
childLogger({ component: 'other', phone: PHONE }).info({ attempt: 2, delay: 1000, reason: `closed by ${NAME}: ${JID}` }, 'reconnect');
// A hostile getter costs a redacted record; raw records at debug would throw inside pino itself.
if (process.env.ANGATU_BRIDGE_LOG_LEVEL !== 'debug') {
    childLogger({ component: 'other' }).error({
        err: {
            get message(): string {
                throw new Error(PHONE);
            }
        }
    });
}
