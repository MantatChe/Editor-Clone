// SPDX-License-Identifier: MIT

const UID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const UID_LENGTH = 11;
const RANDOM_CHUNK_SIZE = 32;
const MAX_UNBIASED_BYTE = Math.floor(256 / UID_ALPHABET.length) * UID_ALPHABET.length;
let fallbackCounter = 0;

export function uid(): string {
	let out = '';
	const bytes = new Uint8Array(RANDOM_CHUNK_SIZE);
	while (out.length < UID_LENGTH) {
		fillRandomBytes(bytes);
		for (const byte of bytes) {
			if (byte >= MAX_UNBIASED_BYTE) continue;
			out += UID_ALPHABET[byte % UID_ALPHABET.length];
			if (out.length === UID_LENGTH) break;
		}
	}
	return out;
}

function fillRandomBytes(bytes: Uint8Array): void {
	if (globalThis.crypto?.getRandomValues) {
		globalThis.crypto.getRandomValues(bytes);
		return;
	}
	fillFallbackBytes(bytes);
}

function fillFallbackBytes(bytes: Uint8Array): void {
	const seed = `${Date.now()}:${fallbackCounter++}:${globalThis.performance?.now?.() ?? 0}`;
	let state = 0x811c9dc5;
	for (let i = 0; i < seed.length; i++) {
		state ^= seed.charCodeAt(i);
		state = Math.imul(state, 0x01000193) >>> 0;
	}
	for (let i = 0; i < bytes.length; i++) {
		state ^= state << 13;
		state ^= state >>> 17;
		state ^= state << 5;
		bytes[i] = state & 0xff;
	}
}
