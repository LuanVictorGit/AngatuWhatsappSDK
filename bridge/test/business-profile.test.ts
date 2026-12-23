import assert from 'node:assert/strict';
import { test } from 'node:test';
import { businessProfileChanges, handlers } from '../src/commands/CommandRouter.js';
import { BridgeCommandError } from '../src/protocol/errors.js';

test('only the fields that were sent reach the profile, empty text included', () => {
    assert.deepEqual(businessProfileChanges({ description: 'Agenda online', email: '', websites: ['https://agendaapp.online'] }), {
        description: 'Agenda online',
        email: '',
        websites: ['https://agendaapp.online']
    });
});

test('opening hours become the shape WhatsApp expects', () => {
    const changes = businessProfileChanges({
        hours: {
            timezone: 'America/Sao_Paulo',
            days: [
                { day: 'mon', mode: 'specific_hours', openMinute: 480, closeMinute: 1080 },
                { day: 'sat', mode: 'appointment_only' }
            ]
        }
    });
    assert.deepEqual(changes.hours, {
        timezone: 'America/Sao_Paulo',
        days: [
            { day: 'mon', mode: 'specific_hours', openTimeInMinutes: '480', closeTimeInMinutes: '1080' },
            { day: 'sat', mode: 'appointment_only' }
        ]
    });
});

test('an empty website list, a broken day and impossible minutes are refused', () => {
    assert.throws(() => businessProfileChanges({ websites: [] }), BridgeCommandError);
    assert.throws(() => businessProfileChanges({ websites: ['a', 'b', 'c'] }), BridgeCommandError);
    assert.throws(() => businessProfileChanges({ hours: null }), BridgeCommandError);
    assert.throws(() => businessProfileChanges({ hours: { timezone: 'x', days: [null] } }), BridgeCommandError);
    const day = { day: 'mon', mode: 'specific_hours' };
    for (const [openMinute, closeMinute] of [[600, 600], [-1, 100], [0, 1441], [1.5, 100]]) {
        assert.throws(() => businessProfileChanges({ hours: { timezone: 'x', days: [{ ...day, openMinute, closeMinute }] } }),
            BridgeCommandError);
    }
});

test('bad input is refused', () => {
    assert.throws(() => businessProfileChanges({ description: 3 }), BridgeCommandError);
    assert.throws(() => businessProfileChanges({ hours: { timezone: 'x', days: [] } }), BridgeCommandError);
    assert.throws(() => businessProfileChanges({ hours: { timezone: 'x', days: [{ day: 'xxx', mode: 'open_24h' }] } }), BridgeCommandError);
});

test('the commands hand the parsed changes to the adapter', async () => {
    const calls: unknown[] = [];
    const instances = {
        get: () => ({
            adapter: {
                updateBusinessProfile: async (changes: unknown) => void calls.push(changes),
                updateCoverPhoto: async (path: string) => void calls.push(path)
            }
        })
    } as never;
    await handlers['update_business_profile']!(instances, 'a', { address: 'Goiânia' });
    await handlers['update_cover_photo']!(instances, 'a', { filePath: '/tmp/cover.png' });
    assert.deepEqual(calls, [{ address: 'Goiânia' }, '/tmp/cover.png']);
    await assert.rejects(handlers['update_business_profile']!(instances, 'a', {}), BridgeCommandError);
});
