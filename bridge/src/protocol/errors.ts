import type { ErrorPayload } from './messages.js';
import { foreignErrorText, scrubText } from '../util/redact.js';

/** Machine-readable error codes, mirrored one to one by BridgeErrorCode on the Java side. */
export const ErrorCode = {
    INVALID_TOKEN: 'INVALID_TOKEN',
    PROTOCOL_VERSION_MISMATCH: 'PROTOCOL_VERSION_MISMATCH',
    INVALID_MESSAGE: 'INVALID_MESSAGE',
    UNKNOWN_ACTION: 'UNKNOWN_ACTION',
    INSTANCE_NOT_FOUND: 'INSTANCE_NOT_FOUND',
    INSTANCE_ALREADY_EXISTS: 'INSTANCE_ALREADY_EXISTS',
    NOT_CONNECTED: 'NOT_CONNECTED',
    CONNECTION_FAILED: 'CONNECTION_FAILED',
    AUTH_FAILED: 'AUTH_FAILED',
    SEND_FAILED: 'SEND_FAILED',
    TIMEOUT: 'TIMEOUT',
    RATE_LIMITED: 'RATE_LIMITED',
    UNSUPPORTED_FEATURE: 'UNSUPPORTED_FEATURE',
    MEDIA_NOT_FOUND: 'MEDIA_NOT_FOUND',
    MEDIA_TOO_LARGE: 'MEDIA_TOO_LARGE',
    INVALID_PAYLOAD: 'INVALID_PAYLOAD',
    INTERNAL_ERROR: 'INTERNAL_ERROR'
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

export class BridgeCommandError extends Error {
    readonly code: ErrorCodeValue;
    readonly details?: Record<string, unknown>;

    constructor(code: ErrorCodeValue, message: string, details?: Record<string, unknown>) {
        super(message);
        this.name = 'BridgeCommandError';
        this.code = code;
        this.details = details;
    }
}

/** The Java side turns this into an exception that applications log, so identifiers never cross. */
export function toErrorPayload(err: unknown): ErrorPayload {
    if (err instanceof BridgeCommandError) {
        return { code: err.code, message: scrubText(err.message), details: err.details };
    }
    return { code: ErrorCode.INTERNAL_ERROR, message: foreignErrorText(err instanceof Error ? err.message : String(err)) };
}
