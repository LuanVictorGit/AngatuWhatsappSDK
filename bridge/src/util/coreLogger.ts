/**
 * The WebAssembly core keeps one logger per process, and Baileys hands it the logger of whichever
 * account opens first, which would then sign every account's lines. Importing this module (in
 * index.ts, before any socket) gives it its own, so Baileys leaves it alone.
 */
import { setLogger } from 'baileys-core';
import { coreLogger } from './logger.js';

setLogger(coreLogger() as unknown as Parameters<typeof setLogger>[0]);
