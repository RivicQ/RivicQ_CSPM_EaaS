// Jest's legacy jsdom environment lacks the standard encoding APIs.
import { TextDecoder, TextEncoder } from 'util';
if (!globalThis.TextEncoder) globalThis.TextEncoder = TextEncoder;
if (!globalThis.TextDecoder) globalThis.TextDecoder = TextDecoder;
