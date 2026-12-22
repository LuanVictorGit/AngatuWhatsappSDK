/**
 * Runs in a child process: the real console guard and loggers, fed by the real libsignal session
 * record and by records shaped like the ones Baileys writes.
 */
import '../../src/util/consoleGuard.js';
import { createRequire } from 'node:module';
import { binaryNodeToString } from 'baileys';
import { baileysLogger, childLogger } from '../../src/util/logger.js';
import { GROUP, JID, NAME, PHONE, PRIVATE_KEY } from '../canaries.js';

const { SessionRecord } = createRequire(import.meta.url)('libsignal');

const record = new SessionRecord();
const session = SessionRecord.createEntry();
session.indexInfo = { closed: -1, baseKey: PRIVATE_KEY, remoteIdentityKey: PRIVATE_KEY };
session.currentRatchet = { ephemeralKeyPair: { privKey: PRIVATE_KEY, pubKey: PRIVATE_KEY }, rootKey: PRIVATE_KEY };
record.closeSession(session);
record.closeSession(session);
record.openSession(session);
record.openSession(session);
console.error(`Session error:Error: Bad MAC ${JID}`, new Error(NAME).stack);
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
