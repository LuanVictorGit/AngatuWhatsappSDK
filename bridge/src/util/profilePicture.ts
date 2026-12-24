import { S_WHATSAPP_NET, type BinaryNode } from 'baileys';
import { BridgeCommandError, ErrorCode } from '../protocol/errors.js';

const MAX_BYTES = 1024 * 1024;

/**
 * The request that changes a profile picture. The library underneath resizes the image with packages the bridge
 * does not carry, so the picture is sent as it arrives: a square JPEG (640x640 is what WhatsApp shows). The target
 * is left out for the connected account itself.
 */
export function profilePictureRequest(image: Buffer, target?: string): BinaryNode {
    if (image.length < 4 || image.length > MAX_BYTES || image[0] !== 0xff || image[1] !== 0xd8 || image[2] !== 0xff) {
        throw new BridgeCommandError(ErrorCode.INVALID_PAYLOAD, 'the profile picture must be a square JPEG of at most 1 MB');
    }
    return {
        tag: 'iq',
        attrs: { to: S_WHATSAPP_NET, type: 'set', xmlns: 'w:profile:picture', ...(target ? { target } : {}) },
        content: [{ tag: 'picture', attrs: { type: 'image' }, content: image }]
    };
}
