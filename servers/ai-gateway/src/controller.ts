// SPDX-License-Identifier: MIT

import type {
	AiGatewayControllerLike,
	AiGatewayControllerOptions,
	AiGatewayProxyInput,
	AiGatewayProxyResult,
	AiGatewayTokenContext,
	MaybePromise,
} from './types.js';

const DEFAULT_ACCEPT = 'text/event-stream, application/json;q=0.9';
const OPENAI_COMPATIBLE_CHAT_PATH = '/v1/chat/completions';
const HOP_BY_HOP_HEADERS = new Set([
	'connection',
	'content-length',
	'keep-alive',
	'proxy-authenticate',
	'proxy-authorization',
	'te',
	'trailer',
	'transfer-encoding',
	'upgrade',
]);

export class AiGatewayController implements AiGatewayControllerLike {
	constructor(private readonly _options: AiGatewayControllerOptions) {}

	async proxyChatCompletions(input: AiGatewayProxyInput): Promise<AiGatewayProxyResult> {
		const body = normalizeBody(input.body);
		const context: AiGatewayTokenContext = {
			body,
			requestHeaders: normalizeRequestHeaders(input.requestHeaders),
		};
		const upstreamUrl = await resolveUpstreamUrl(this._options.upstreamUrl, context);
		const headers = await buildUpstreamHeaders(this._options, context);
		const fetchImpl = this._options.fetch ?? globalThis.fetch;
		if (!fetchImpl) throw new Error('AI gateway requires a fetch implementation');
		const response = await fetchImpl(upstreamUrl, {
			method: 'POST',
			headers,
			body: JSON.stringify(body),
			signal: input.signal,
		});
		return {
			status: response.status,
			headers: filterResponseHeaders(response.headers),
			body: response.body ?? emptyReadableStream(),
		};
	}
}

export function createOpenAiCompatibleChatUrl(baseUrl: string): string {
	const normalized = normalizeHttpUrl(baseUrl);
	if (normalized.pathname.replace(/\/+$/u, '') === OPENAI_COMPATIBLE_CHAT_PATH) return normalized.toString();
	const pathname = normalized.pathname.replace(/\/+$/u, '');
	normalized.pathname = `${pathname}${OPENAI_COMPATIBLE_CHAT_PATH}`.replace(/\/+/gu, '/');
	return normalized.toString();
}

function normalizeBody(body: unknown): Record<string, unknown> {
	if (typeof body !== 'object' || body === null || Array.isArray(body)) {
		throw new Error('AI gateway request body must be a JSON object');
	}
	return body as Record<string, unknown>;
}

function normalizeRequestHeaders(
	headers: Readonly<Record<string, string | undefined>> | undefined,
): Record<string, string> {
	const normalized: Record<string, string> = {};
	for (const [name, value] of Object.entries(headers ?? {})) {
		if (value !== undefined) normalized[name.toLowerCase()] = value;
	}
	return normalized;
}

async function resolveUpstreamUrl(
	upstreamUrl: string | ((context: AiGatewayTokenContext) => MaybePromise<string>),
	context: AiGatewayTokenContext,
): Promise<string> {
	const resolved = typeof upstreamUrl === 'function' ? await upstreamUrl(context) : upstreamUrl;
	return normalizeHttpUrl(resolved).toString();
}

function normalizeHttpUrl(value: string): URL {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error('AI gateway upstreamUrl must be an absolute URL');
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error('AI gateway upstreamUrl must use http or https');
	}
	if (url.username || url.password) throw new Error('AI gateway upstreamUrl must not include credentials');
	return url;
}

async function buildUpstreamHeaders(
	options: AiGatewayControllerOptions,
	context: AiGatewayTokenContext,
): Promise<Record<string, string>> {
	const headers = new Headers({
		accept: DEFAULT_ACCEPT,
		'content-type': 'application/json',
	});
	for (const name of options.forwardRequestHeaders ?? []) {
		const value = context.requestHeaders[name.toLowerCase()];
		if (value) headers.set(name, value);
	}
	const extraHeaders = typeof options.headers === 'function' ? await options.headers(context) : options.headers;
	if (extraHeaders) new Headers(extraHeaders).forEach((value, name) => headers.set(name, value));
	const token = await options.tokenProvider?.(context);
	if (token) {
		const [name, value] = await resolveAuthHeader(token, options.authHeader ?? 'authorization', context);
		headers.set(name, value);
	}
	return Object.fromEntries(headers.entries());
}

async function resolveAuthHeader(
	token: string,
	authHeader: string | ((token: string, context: AiGatewayTokenContext) => MaybePromise<readonly [string, string]>),
	context: AiGatewayTokenContext,
): Promise<readonly [string, string]> {
	if (typeof authHeader === 'function') return authHeader(token, context);
	return [authHeader, token.startsWith('Bearer ') ? token : `Bearer ${token}`];
}

function filterResponseHeaders(headers: Headers): Record<string, string> {
	const filtered: Record<string, string> = {};
	headers.forEach((value, name) => {
		if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase())) filtered[name] = value;
	});
	return filtered;
}

function emptyReadableStream(): ReadableStream<Uint8Array> {
	return new ReadableStream<Uint8Array>({
		start(controller) {
			controller.close();
		},
	});
}
