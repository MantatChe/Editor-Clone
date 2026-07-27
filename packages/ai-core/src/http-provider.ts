// SPDX-License-Identifier: MIT

import { resolveAuthHeaders } from './auth.js';
import { AiAbortError, AiProviderError } from './errors.js';
import type {
	AiGenerateContext,
	AiGenerateOptions,
	AiGenerateOutcome,
	AiProvider,
	AiPrompt,
	AiRateLimiter,
	AuthTokenProvider,
	MaybePromise,
	TextChunk,
} from './types.js';

export interface HttpAiRequestBuildResult {
	readonly body?: BodyInit | object | null;
	readonly headers?: HeadersInit;
	readonly method?: string;
}

export interface HttpStreamingAiProviderConfig {
	readonly endpoint: string | ((context: AiGenerateContext) => MaybePromise<string>);
	readonly method?: string;
	readonly headers?: HeadersInit | ((context: AiGenerateContext) => MaybePromise<HeadersInit>);
	readonly contentType?: string | false;
	readonly getToken?: AuthTokenProvider;
	readonly authHeader?:
		| string
		| ((token: string, context: AiGenerateContext) => MaybePromise<readonly [string, string]>);
	readonly rateLimiter?: AiRateLimiter;
	readonly fetch?: typeof fetch;
	readonly buildBody: (
		context: AiGenerateContext,
	) => MaybePromise<BodyInit | object | null | HttpAiRequestBuildResult>;
	readonly parseResponse: (response: Response, context: AiGenerateContext) => MaybePromise<AsyncIterable<TextChunk>>;
	readonly requestId?: () => string;
}

export class HttpStreamingAiProvider implements AiProvider {
	private readonly _requestId: () => string;

	constructor(private readonly _config: HttpStreamingAiProviderConfig) {
		this._requestId =
			_config.requestId ?? (() => globalThis.crypto?.randomUUID?.() ?? `ai-${Date.now()}-${Math.random()}`);
	}

	async *generate(prompt: AiPrompt, options: AiGenerateOptions = {}): AsyncIterable<TextChunk> {
		const context: AiGenerateContext = {
			prompt,
			options,
			requestId: this._requestId(),
			rateLimitKey: options.rateLimitKey ?? options.model ?? 'default',
		};
		let outcome: AiGenerateOutcome = { chunks: 0, characters: 0, completed: false };
		try {
			throwIfAborted(context);
			await this._config.rateLimiter?.beforeGenerate(context);
			const response = await this._fetch(context);
			if (!response.ok) throw await createHttpError(response);
			const iterable = await this._config.parseResponse(response, context);
			for await (const chunk of iterable) {
				throwIfAborted(context);
				outcome = {
					chunks: outcome.chunks + (chunk.done ? 0 : 1),
					characters: outcome.characters + chunk.text.length,
					completed: chunk.done === true,
				};
				if (!chunk.done) yield chunk;
			}
			outcome = { ...outcome, completed: true };
			await this._config.rateLimiter?.afterGenerate?.(context, outcome);
		} catch (error) {
			await this._config.rateLimiter?.onError?.(context, error);
			throw error;
		}
	}

	private async _fetch(context: AiGenerateContext): Promise<Response> {
		const fetchImpl = this._config.fetch ?? globalThis.fetch;
		if (!fetchImpl) throw new AiProviderError('No fetch implementation is available', { code: 'ai-fetch-missing' });
		const endpoint =
			typeof this._config.endpoint === 'function' ? await this._config.endpoint(context) : this._config.endpoint;
		const built = await this._config.buildBody(context);
		const request = isRequestBuildResult(built) ? built : { body: built };
		const headers = await mergeHeaders(
			this._config.contentType === false
				? {}
				: { 'content-type': this._config.contentType ?? 'application/json' },
			await resolveMaybeHeaders(this._config.headers, context),
			await resolveAuthHeaders(context, this._config.getToken, this._config.authHeader),
			request.headers,
		);
		const body = serializeBody(request.body);
		return fetchImpl(endpoint, {
			method: request.method ?? this._config.method ?? 'POST',
			headers,
			body,
			signal: context.options.signal,
		});
	}
}

function throwIfAborted(context: AiGenerateContext): void {
	if (context.options.signal?.aborted) throw new AiAbortError();
}

function isRequestBuildResult(value: unknown): value is HttpAiRequestBuildResult {
	return typeof value === 'object' && value !== null && ('body' in value || 'headers' in value || 'method' in value);
}

function serializeBody(body: BodyInit | object | null | undefined): BodyInit | null | undefined {
	if (body === undefined || body === null) return body;
	if (typeof body === 'string' || body instanceof Blob || body instanceof FormData || body instanceof URLSearchParams)
		return body;
	if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return body as BodyInit;
	return JSON.stringify(body);
}

async function resolveMaybeHeaders(
	headers: HttpStreamingAiProviderConfig['headers'],
	context: AiGenerateContext,
): Promise<HeadersInit | undefined> {
	return typeof headers === 'function' ? await headers(context) : headers;
}

async function mergeHeaders(...inputs: readonly (HeadersInit | undefined)[]): Promise<Record<string, string>> {
	const headers = new Headers();
	for (const input of inputs) {
		if (!input) continue;
		new Headers(input).forEach((value, key) => headers.set(key, value));
	}
	return Object.fromEntries(headers.entries());
}

async function createHttpError(response: Response): Promise<AiProviderError> {
	let details: unknown;
	try {
		details = await response.text();
	} catch {
		details = undefined;
	}
	return new AiProviderError(`AI provider HTTP ${response.status}`, {
		code: 'ai-http-error',
		status: response.status,
		details,
	});
}
