import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { useDurableAuthState } from '../src/adapter/AuthState.js';
import { childLogger } from '../src/util/logger.js';
import { TtlCache } from '../src/util/TtlCache.js';

test('message secrets stay in memory and no id can leave the session directory', async () => {
    const root = await mkdtemp(join(tmpdir(), 'auth-state-'));
    const folder = join(root, 'session');
    try {
        const secrets = new TtlCache(60_000, 10);
        const { state } = await useDurableAuthState(folder, childLogger({ component: 'test' }), secrets);
        const record = { secret: Buffer.alloc(32, 7) };

        await state.keys.set({
            'message-secret': { 'chat_sender_3EB0': record },
            'sender-key': { '..\\..\\outside::1.0': Buffer.from('k'), '../../outside::2.0': Buffer.from('k') }
        });

        assert.deepEqual(await state.keys.get('message-secret', ['chat_sender_3EB0']), { chat_sender_3EB0: record });
        assert.deepEqual(await readdir(root), ['session']);
        assert.deepEqual((await readdir(folder)).sort(), [
            'sender-key-..__..__outside--1.0.json',
            'sender-key-..__..__outside--2.0.json'
        ]);
        // A later socket of the same account reads it back from the cache it was given.
        const reopened = await useDurableAuthState(folder, childLogger({ component: 'test' }), secrets);
        assert.deepEqual(await reopened.state.keys.get('message-secret', ['chat_sender_3EB0']), { chat_sender_3EB0: record });
    } finally {
        await rm(root, { recursive: true, force: true });
    }
});
