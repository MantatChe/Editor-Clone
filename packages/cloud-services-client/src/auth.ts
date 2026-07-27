// SPDX-License-Identifier: MIT

import { CloudServicesClientError } from './errors.js';
import type {
	CloudServicesAuthOptions,
	CloudServicesEndpointProvider,
	CloudServicesToken,
	CloudServicesTokenManager,
	CloudServicesTokenManagerOptions,
	CloudServicesTokenProvider,
	CloudServicesTokenReason,
} from './types.js';

const DEFAULT_REFRESH_MARGIN_MS = 60_000;
const DEFAULT_QUERY_PARAM = 'token';
const DEFAULT_PROTOCOL_PREFIX = 'editor-clone.jwt.';

export class JwtTokenManager implements CloudServicesTokenManager {
	private readonly _provider: CloudServicesTokenProvider;
	private readonly _refreshMarginMs: number;
	private readonly _now: () => number;
	private _currentToken: CloudServicesToken | null = null;
	private _refreshPromise: Promise<CloudServicesToken> | null = null;

	constructor(options: CloudServicesTokenManagerOptions) {
		this._provider = options.provider;
		this._refreshMarginMs = options.refreshMarginMs ?? DEFAULT_REFRESH_MARGIN_MS;
		this._now = options.now ?? Date.now;
	}

	get currentToken(): CloudServicesToken | null {
		return this._currentToken ? cloneToken(this._currentToken) : null;
	}

	async getToken(reason: CloudServicesTokenReason = 'connect'): Promise<CloudServicesToken> {
		if (this.isTokenUsable(this._currentToken)) return cloneToken(this._currentToken!);
		return this.refresh(reason);
	}

	async refresh(reason: CloudServicesTokenReason = 'refresh'): Promise<CloudServicesToken> {
		if (this._refreshPromise) return this._refreshPromise;
		this._refreshPromise = Promise.resolve(
			this._provider({ reason, previousToken: this._currentToken ? cloneToken(this._currentToken) : undefined }),
		)
			.then(token => {
				const normalized = assertToken(token, this._now());
				this._currentToken = normalized;
				return cloneToken(normalized);
			})
			.finally(() => {
				this._refreshPromise = null;
			});
		return this._refreshPromise;
	}

	isTokenUsable(token: CloudServicesToken | null): boolean {
		if (!token) return false;
		if (token.expiresAt === undefined) return true;
		return token.expiresAt - this._now() > this._refreshMarginMs;
	}

	getRefreshDelayMs(token: CloudServicesToken | null): number | null {
		if (!token || token.expiresAt === undefined) return null;
		return Math.max(0, token.expiresAt - this._refreshMarginMs - this._now());
	}
}

export function createAuthenticatedWebSocketUrl(
	endpoint: string | URL | CloudServicesEndpointProvider,
	request: {
		readonly documentId: string;
		readonly token: CloudServicesToken;
		readonly auth?: CloudServicesAuthOptions;
	},
): string {
	const raw =
		typeof endpoint === 'function' ? endpoint({ documentId: request.documentId, token: request.token }) : endpoint;
	const url = new URL(String(raw));
	const auth = request.auth ?? {};
	if ((auth.placement ?? 'query') === 'query') {
		url.searchParams.set(auth.queryParam ?? DEFAULT_QUERY_PARAM, request.token.value);
	}
	return url.toString();
}

export function createAuthenticatedProtocols(
	token: CloudServicesToken,
	auth: CloudServicesAuthOptions | undefined,
): readonly string[] | undefined {
	const protocols = [...(auth?.protocols ?? [])];
	if ((auth?.placement ?? 'query') === 'protocol') {
		protocols.push(`${auth?.protocolPrefix ?? DEFAULT_PROTOCOL_PREFIX}${token.value}`);
	}
	return protocols.length > 0 ? protocols : undefined;
}

function assertToken(token: CloudServicesToken, now: number): CloudServicesToken {
	if (typeof token !== 'object' || token === null) {
		throw new CloudServicesClientError('token-invalid', 'Token provider must return an object');
	}
	if (typeof token.value !== 'string' || token.value.length === 0) {
		throw new CloudServicesClientError('token-invalid', 'Token value must be a non-empty string');
	}
	if (token.expiresAt !== undefined && (!Number.isInteger(token.expiresAt) || token.expiresAt <= now)) {
		throw new CloudServicesClientError('token-expired', 'Token provider returned an expired token', {
			expiresAt: token.expiresAt,
			now,
		});
	}
	return cloneToken(token);
}

function cloneToken(token: CloudServicesToken): CloudServicesToken {
	return { ...token };
}
