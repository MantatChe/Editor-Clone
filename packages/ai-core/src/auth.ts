// SPDX-License-Identifier: MIT

import type { AiGenerateContext, AuthTokenProvider, MaybePromise } from './types.js';

export function staticTokenProvider(token: string | null | undefined): AuthTokenProvider {
	return () => token;
}

export function headerTokenProvider(headerName: string, tokenProvider: AuthTokenProvider): AuthTokenProvider {
	return async context => {
		const token = await tokenProvider(context);
		return token ? `${headerName}:${token}` : token;
	};
}

export async function resolveAuthHeaders(
	context: AiGenerateContext,
	getToken?: AuthTokenProvider,
	authHeader:
		| string
		| ((token: string, context: AiGenerateContext) => MaybePromise<readonly [string, string]>) = 'authorization',
): Promise<Record<string, string>> {
	if (!getToken) return {};
	const token = await getToken(context);
	if (!token) return {};
	if (token.includes(':') && typeof authHeader === 'string') {
		const separator = token.indexOf(':');
		return { [token.slice(0, separator)]: token.slice(separator + 1) };
	}
	if (typeof authHeader === 'function') {
		const [name, value] = await authHeader(token, context);
		return { [name]: value };
	}
	return { [authHeader]: `Bearer ${token}` };
}
