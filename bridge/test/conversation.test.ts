import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { test } from 'node:test';
import { limitBytes } from '../src/adapter/BaileysAdapter.js';
import { LidDirectory } from '../src/adapter/LidDirectory.js';
import { toAbstractMessage } from '../src/adapter/MessageMapper.js';
import { RecentMessages } from '../src/adapter/MessageStore.js';
import { audioContent } from '../src/adapter/ContentBuilder.js';
import { dispatch } from '../src/commands/CommandRouter.js';

const message = (content: object) =>
    ({ key: { remoteJid: '5562999990000@s.whatsapp.net', id: 'm1', fromMe: false }, messageTimestamp: 1, message: content }) as never;

test('a message carries the file, place, contact and poll it holds', () => {
    const lids = new LidDirectory();
    const file = toAbstractMessage(message({ documentMessage: { fileName: 'a.pdf', fileLength: 2048, caption: 'veja', mimetype: 'application/pdf' } }), lids, false);
    assert.deepEqual(file.details, { fileName: 'a.pdf', fileSize: 2048 });
    assert.equal(file.text, 'veja');
    const voice = toAbstractMessage(message({ audioMessage: { seconds: 7, ptt: true } }), lids, false);
    assert.deepEqual(voice.details, { seconds: 7, voice: true });
    const place = toAbstractMessage(message({ locationMessage: { degreesLatitude: -16.6, degreesLongitude: -49.2, name: 'Loja' } }), lids, false);
    assert.deepEqual(place.details, { latitude: -16.6, longitude: -49.2, locationName: 'Loja' });
    const card = toAbstractMessage(message({ contactMessage: { displayName: 'Ana', vcard: 'BEGIN:VCARD' } }), lids, false);
    assert.deepEqual(card.details, { contactName: 'Ana', vcard: 'BEGIN:VCARD' });
    const poll = toAbstractMessage(message({ pollCreationMessage: { name: 'Qual?', options: [{ optionName: 'A' }, { optionName: 'B' }], selectableOptionsCount: 1 } }), lids, false);
    assert.deepEqual(poll.details, { pollName: 'Qual?', pollOptions: ['A', 'B'], pollSelectable: 1 });
    const forwarded = toAbstractMessage(message({ extendedTextMessage: { text: 'oi', contextInfo: { isForwarded: true } } }), lids, false);
    assert.deepEqual(forwarded.details, { forwarded: true });
    assert.equal(toAbstractMessage(message({ conversation: 'oi' }), lids, false).details, null);
});

test('a download over the limit stops', async () => {
    const chunks = () => Readable.from([Buffer.alloc(600), Buffer.alloc(600)]);
    await assert.rejects(pipeline(chunks(), limitBytes(1000), async (source) => { for await (const _ of source); }), /larger than/);
    await pipeline(chunks(), limitBytes(1200), async (source) => { for await (const _ of source); });
});

test('an anchored message can be quoted and is never unread', () => {
    const recent = new RecentMessages();
    recent.anchor(message({ conversation: 'antiga' }));
    assert.ok(recent.message('5562999990000@s.whatsapp.net', 'm1'));
    assert.deepEqual(recent.takeUnread('5562999990000@s.whatsapp.net'), []);
});

test('an audio that is not a voice note keeps its own type', () => {
    assert.equal((audioContent({ filePath: '/tmp/a.m4a', mimetype: 'audio/mp4' } as never) as { mimetype: string }).mimetype, 'audio/mp4');
    assert.equal((audioContent({ filePath: '/tmp/a.mp3' } as never) as { mimetype: string }).mimetype, 'audio/mpeg');
    assert.equal((audioContent({ filePath: '/tmp/a.ogg', ptt: true, mimetype: 'audio/mp4' } as never) as { mimetype: string }).mimetype, 'audio/ogg; codecs=opus');
});

test('the type of an audio reaches what is sent', async () => {
    let sent: { mimetype?: string } = {};
    const instances = { get: () => ({ adapter: { send: async (_to: string, content: { mimetype?: string }) => { sent = content; return 'id'; } } }) };
    await dispatch(instances as never, 'send_audio', 'i1', { to: '5562999990000', filePath: '/tmp/a.m4a', mimetype: 'audio/mp4' });
    assert.equal(sent.mimetype, 'audio/mp4');
});
