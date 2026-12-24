import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { SessionLock, holdsSessions } from '../src/instance/SessionLock.js';
import { BridgeCommandError } from '../src/protocol/errors.js';
import { profilePictureRequest } from '../src/util/profilePicture.js';

const quiet = { warn: () => undefined } as never;

test('a lock left by an earlier process with the same pid is taken over', () => {
    const directory = mkdtempSync(join(tmpdir(), 'angatu-lock-'));
    try {
        writeFileSync(join(directory, '.lock'), JSON.stringify({ pid: process.pid, boot: 'before-the-restart', instanceId: 'a' }));
        const lock = SessionLock.acquire(directory, 'a', quiet);
        assert.notEqual(JSON.parse(readFileSync(join(directory, '.lock'), 'utf8')).boot, 'before-the-restart');
        assert.throws(() => SessionLock.acquire(directory, 'b', quiet), BridgeCommandError);
        lock.release();
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
});

test('a pid that now belongs to another program does not hold a session', () => {
    assert.equal(holdsSessions('java -jar app.jar'), false);
    assert.equal(holdsSessions('/usr/bin/node --max-old-space-size=256 /data/whatsapp/bridge.mjs'), true);
    assert.equal(holdsSessions('node --import tsx src/index.ts bridge/src/index.ts'), true);
    assert.equal(holdsSessions(null), true);
});

test('the profile picture goes as the JPEG it is, and nothing else is accepted', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00]);
    const own = profilePictureRequest(jpeg);
    assert.equal(own.attrs.xmlns, 'w:profile:picture');
    assert.equal(own.attrs.target, undefined);
    assert.equal((own.content as { content: Buffer }[])[0]!.content, jpeg);
    assert.equal(profilePictureRequest(jpeg, '12036@g.us').attrs.target, '12036@g.us');
    assert.throws(() => profilePictureRequest(Buffer.from('\x89PNG....')), BridgeCommandError);
    assert.throws(() => profilePictureRequest(Buffer.alloc(2 * 1024 * 1024, 0xff)), BridgeCommandError);
});
