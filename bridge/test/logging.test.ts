import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { toJid } from '../src/adapter/BaileysAdapter.js';
import { BridgeCommandError, ErrorCode, toErrorPayload } from '../src/protocol/errors.js';
import { foreignErrorText, redactLogArgs, scrubText } from '../src/util/redact.js';
import { FORBIDDEN, JID, NAME, PHONE, PRIVATE_KEY } from './canaries.js';

const BUNDLE = fileURLToPath(new URL('../../sdk/src/main/resources/bridge/bridge.mjs', import.meta.url));

function run(args: string[], env: Record<string, string>): string {
    const result = spawnSync(process.execPath, args, {
        cwd: fileURLToPath(new URL('..', import.meta.url)),
        env: { ...process.env, ANGATU_BRIDGE_LOG_LEVEL: 'info', ...env },
        encoding: 'utf8',
        timeout: 60_000
    });
    assert.equal(result.status, 0, `child failed: ${result.error ?? ''}${result.stderr}`);
    return result.stdout + result.stderr;
}

function assertClean(output: string): void {
    for (const [what, value] of FORBIDDEN) {
        const at = output.indexOf(value);
        assert.equal(at, -1, `${what} reached the output: ${output.slice(Math.max(0, at - 200), at + 100)}`);
    }
}

test('Signal operations and Baileys records reach the output without keys, numbers or names', () => {
    const output = run(['--import', 'tsx', 'test/fixtures/dependencies.ts'], {});
    assertClean(output);
    for (const expected of [
        'group metadata could not be parsed',
        'temporary file could not be deleted',
        'unrecognised dependency output',
        'signal operation failed',
        // libsignal's warning about the damaged row, and a core message that quotes what it was reading.
        'stored session is unreadable, treating it as absent',
        '"component":"core","omitted":"target","msg":"invalid value"',
        'sent retry receipt, but failed to save its keys',
        'retry receipt sent for a message we could not decrypt',
        'error in handling message',
        '"statusCode":401',
        '"message":"not-authorized"',
        '"omitted":"node"',
        'session-[number].0.json',
        '"attempt":2',
        'log record dropped'
    ]) {
        assert.ok(output.includes(expected), `missing ${expected} in:\n${output}`);
    }
    assert.equal(output.split('group metadata could not be parsed (console output withheld').length, 2, 'reported more than once');
});

test('debug is an explicit opt-in to raw records, but the console never prints its arguments', () => {
    const output = run(['--import', 'tsx', 'test/fixtures/dependencies.ts'], { ANGATU_BRIDGE_LOG_LEVEL: 'debug' });
    assert.ok(output.includes(NAME), 'debug records are raw');
    assert.ok(!output.includes('privKey'), 'console arguments must never be printed');
});

for (const level of ['info', 'warn']) {
    test(`the shipped bundle announces its port and leaks nothing at level ${level}`, () => {
        const output = run(['--import', './test/fixtures/preload.mjs', BUNDLE], {
            ANGATU_BRIDGE_LOG_LEVEL: level,
            ANGATU_BRIDGE_TOKEN: 'test-token-0123456789-0123456789-0123456789',
            CANARY_PHONE: PHONE,
            CANARY_NAME: NAME,
            CANARY_KEY: PRIVATE_KEY.toString('hex')
        });
        assertClean(output);
        assert.match(output, /"port":\d+.*"msg":"bridge_ready"/);
        assert.equal(output.split('unhandled rejection (process kept alive)').length, 3, output);
        assert.ok(output.includes('uncaught exception (process kept alive)'), output);
        assert.equal(output.includes('group metadata could not be parsed'), level === 'info', output);
    });
}

test('a long run with no address in it is scrubbed without stalling the event loop', () => {
    const started = performance.now();
    scrubText('a'.repeat(100_000));
    assert.ok(performance.now() - started < 1_000, 'scrubbing is quadratic');
});

test('neither a plain object nor a bare number identifies anyone', () => {
    const output = JSON.stringify(
        redactLogArgs([{ err: { message: 'x', name: 'Mariana' } }, 'n %d', Number(PHONE)])
    );
    assert.ok(!output.includes('Mariana') && !output.includes(PHONE), output);
});

test('the refusal of an address does not repeat what it refuses', () => {
    assert.throws(() => toJid(NAME), (err: Error) => !err.message.includes('Mariana'));
});

test('error text crossing to Java carries no identifiers', () => {
    const own = toErrorPayload(new BridgeCommandError(ErrorCode.MEDIA_NOT_FOUND, `no recent message in ${JID} to anchor 'pin'`));
    assert.equal(own.code, ErrorCode.MEDIA_NOT_FOUND);
    assert.equal(own.message, "no recent message in [jid] to anchor 'pin'");
    assert.equal(toErrorPayload(new Error(`upload failed: {"url":"${NAME}"}`)).message, 'upload failed');
    assert.equal(toErrorPayload(`No sender key for ${JID}`).message, 'No sender key for [jid]');
});

test('the scrubber removes what identifies and keeps what diagnoses', () => {
    assert.equal(scrubText(`from ${JID}`), 'from [jid]');
    assert.equal(scrubText(`${PHONE}:12@lid left`), '[jid] left');
    assert.equal(scrubText('call +55 (11) 98765-4321 now'), 'call [number] now');
    assert.equal(scrubText('call (11) 98765-4321 now'), 'call [number] now');
    assert.equal(scrubText(`key ${PRIVATE_KEY.toString('base64')}`), 'key [key]');
    assert.equal(scrubText('synced regular_high to v12 after 3 retries'), 'synced regular_high to v12 after 3 retries');
    assert.equal(foreignErrorText('Connection Closed'), 'Connection Closed');
    assert.deepEqual(redactLogArgs([{ version: '2.3000.1019707846' }, 'resolved']), [
        { version: '2.3000.1019707846' },
        'resolved'
    ]);
});
