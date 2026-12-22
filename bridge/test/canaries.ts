/** Fake secrets and personal data planted by the tests; none of them may ever show up in output. */
export const PHONE = '5511987654321';
export const JID = `${PHONE}@s.whatsapp.net`;
export const GROUP = '120363041234567890@g.us';
export const NAME = 'Mariana Canario';
export const PRIVATE_KEY = Buffer.from('c4a1d2e3f405162738495a6b7c8d9eaf00112233445566778899aabbccddeeff', 'hex');

export const FORBIDDEN: ReadonlyArray<[what: string, value: string]> = [
    ['phone number', PHONE],
    ['group id', '120363041234567890'],
    ['person name', 'Mariana'],
    ['person name', 'Canario'],
    ['key in base64', PRIVATE_KEY.toString('base64').slice(0, 20)],
    ['key in hex', PRIVATE_KEY.toString('hex').slice(0, 20)],
    ['key as a Buffer dump', 'c4 a1 d2 e3'],
    ['key as a byte list', '196,161,210,227'],
    ['private key field', 'privKey']
];
