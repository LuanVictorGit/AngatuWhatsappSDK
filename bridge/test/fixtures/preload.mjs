/**
 * Loaded before the shipped bundle: misbehaves like a dependency would, both while the bridge is
 * still starting and after it is ready.
 */
const phone = process.env.CANARY_PHONE;
const name = process.env.CANARY_NAME;
const key = Buffer.from(process.env.CANARY_KEY, 'hex');

function failure() {
    return Object.assign(new Error(`query failed: ${name} ${phone}@s.whatsapp.net`), {
        data: { notify: name, participant_pn: `${phone}@s.whatsapp.net`, privKey: key }
    });
}

const on = process.on;
process.on = function (event, listener) {
    const result = on.call(this, event, listener);
    if (event === 'uncaughtException') {
        process.nextTick(() => void Promise.reject(failure()));
    }
    return result;
};

setTimeout(() => {
    console.error('Error parsing group metadata:', { privKey: key, notify: name });
    console.log(name, phone, key);
    void Promise.reject(failure());
    setTimeout(() => {
        throw failure();
    }, 50);
}, 800);
setTimeout(() => process.exit(0), 1600);
