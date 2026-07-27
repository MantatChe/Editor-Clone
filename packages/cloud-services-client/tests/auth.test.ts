// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	CloudServicesClientError,
	JwtTokenManager,
	createAuthenticatedProtocols,
	createAuthenticatedWebSocketUrl,
	type CloudServicesTokenProvider,
} from '../src/index.js';

describe('JwtTokenManager', () => {
	it('caches usable tokens and refreshes before expiry using the provider', async () => {
		let now = 1_000;
		const reasons: string[] = [];
		const provider: CloudServicesTokenProvider = request => {
			reasons.push(`${request.reason}:${request.previousToken?.value ?? 'none'}`);
			return { value: `token-${reasons.length}`, expiresAt: now + 10_000 };
		};
		const manager = new JwtTokenManager({ provider, refreshMarginMs: 1_000, now: () => now });

		await expect(manager.getToken('connect')).resolves.toMatchObject({ value: 'token-1' });
		now = 9_500;
		await expect(manager.getToken('reconnect')).resolves.toMatchObject({ value: 'token-1' });
		now = 10_100;
		await expect(manager.getToken('reconnect')).resolves.toMatchObject({ value: 'token-2' });

		expect(reasons).toEqual(['connect:none', 'reconnect:token-1']);
		expect(manager.getRefreshDelayMs({ value: 'soon', expiresAt: now + 5_000 })).toBe(4_000);
	});

	it('rejects malformed or already-expired provider results', async () => {
		const manager = new JwtTokenManager({ provider: () => ({ value: '', expiresAt: 1 }), now: () => 10 });
		await expect(manager.getToken()).rejects.toMatchObject({ code: 'token-invalid' });

		const expired = new JwtTokenManager({ provider: () => ({ value: 'expired', expiresAt: 9 }), now: () => 10 });
		await expect(expired.getToken()).rejects.toBeInstanceOf(CloudServicesClientError);
		await expect(expired.getToken()).rejects.toMatchObject({ code: 'token-expired' });
	});
});

describe('authenticated WebSocket helpers', () => {
	it('puts browser-compatible JWT auth in a query parameter by default', () => {
		const url = createAuthenticatedWebSocketUrl('wss://example.test/collab?room=a', {
			documentId: 'doc-1',
			token: { value: 'jwt.abc' },
		});
		expect(url).toBe('wss://example.test/collab?room=a&token=jwt.abc');
	});

	it('can put JWT auth in a WebSocket subprotocol when requested', () => {
		const protocols = createAuthenticatedProtocols(
			{ value: 'jwt.abc' },
			{ placement: 'protocol', protocols: ['editor-clone'], protocolPrefix: 'auth.' },
		);
		expect(protocols).toEqual(['editor-clone', 'auth.jwt.abc']);
	});
});
