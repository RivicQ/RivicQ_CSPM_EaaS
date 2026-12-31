// Jest's legacy jsdom environment lacks the standard encoding APIs.
import { TextDecoder, TextEncoder } from 'util';
if (!globalThis.TextEncoder) globalThis.TextEncoder = TextEncoder;
if (!globalThis.TextDecoder) globalThis.TextDecoder = TextDecoder;

// jsdom does not provide fetch. Require an explicit mock for network requests.
if (!globalThis.fetch) {
  globalThis.fetch = async () => { throw new Error('Unexpected network request in test'); };
}
