// SPDX-License-Identifier: MIT

/**
 * AI provider abstraction. Implementations stream completion tokens back
 * to the caller through an `AsyncIterable<string>`.
 *
 * Built-in adapters: {@link OpenAIProvider}, {@link AnthropicProvider},
 * {@link CustomProvider}.
 */
export interface AIProvider {
	/**
	 * Stream a completion for the given prompt.
	 *
	 * @param prompt   The rendered prompt string (system + user text merged).
	 * @param context  Surrounding document context (e.g. preceding paragraphs).
	 * @param options  Generation options forwarded to the upstream API.
	 * @returns An async iterable that yields string chunks as they arrive.
	 */
	complete(
		prompt: string,
		context: string,
		options?: AIProviderOptions,
	): AsyncIterable<string>;
}

export interface AIProviderOptions {
	maxTokens?: number;
	temperature?: number;
	stop?: string[];
	/** AbortSignal for cooperative cancellation. */
	signal?: AbortSignal;
}

// ---------------------------------------------------------------------------
// OpenAI-compatible adapter
// ---------------------------------------------------------------------------

export interface OpenAIProviderConfig {
	apiKey: string;
	model?: string;
	baseUrl?: string;
	defaultTemperature?: number;
}

/**
 * Streams completions from an OpenAI-compatible `/v1/chat/completions` endpoint
 * using `stream: true` and Server-Sent Events.
 */
export class OpenAIProvider implements AIProvider {
	private readonly _apiKey: string;
	private readonly _model: string;
	private readonly _baseUrl: string;
	private readonly _defaultTemperature: number;

	constructor(config: OpenAIProviderConfig) {
		this._apiKey = config.apiKey;
		this._model = config.model ?? 'gpt-4o';
		this._baseUrl = (config.baseUrl ?? 'https://api.openai.com').replace(/\/+$/, '');
		this._defaultTemperature = config.defaultTemperature ?? 0.7;
	}

	async *complete(
		prompt: string,
		context: string,
		options?: AIProviderOptions,
	): AsyncGenerator<string> {
		const url = `${this._baseUrl}/v1/chat/completions`;
		const body = {
			model: this._model,
			stream: true,
			max_tokens: options?.maxTokens ?? 1024,
			temperature: options?.temperature ?? this._defaultTemperature,
			...(options?.stop ? { stop: options.stop } : {}),
			messages: [
				{ role: 'system' as const, content: context },
				{ role: 'user' as const, content: prompt },
			],
		};

		const response = await fetch(url, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				Authorization: `Bearer ${this._apiKey}`,
			},
			body: JSON.stringify(body),
			signal: options?.signal,
		});

		if (!response.ok) {
			const text = await response.text().catch(() => '');
			throw new Error(`OpenAI API error ${response.status}: ${text}`);
		}

		yield* parseSSEStream(response, extractOpenAIContent);
	}
}

// ---------------------------------------------------------------------------
// Anthropic adapter
// ---------------------------------------------------------------------------

export interface AnthropicProviderConfig {
	apiKey: string;
	model?: string;
	baseUrl?: string;
	defaultTemperature?: number;
}

/**
 * Streams completions from Anthropic's `/v1/messages` endpoint
 * using `stream: true` and Server-Sent Events.
 */
export class AnthropicProvider implements AIProvider {
	private readonly _apiKey: string;
	private readonly _model: string;
	private readonly _baseUrl: string;
	private readonly _defaultTemperature: number;

	constructor(config: AnthropicProviderConfig) {
		this._apiKey = config.apiKey;
		this._model = config.model ?? 'claude-sonnet-4-20250514';
		this._baseUrl = (config.baseUrl ?? 'https://api.anthropic.com').replace(/\/+$/, '');
		this._defaultTemperature = config.defaultTemperature ?? 0.7;
	}

	async *complete(
		prompt: string,
		context: string,
		options?: AIProviderOptions,
	): AsyncGenerator<string> {
		const url = `${this._baseUrl}/v1/messages`;
		const body = {
			model: this._model,
			stream: true,
			max_tokens: options?.maxTokens ?? 1024,
			temperature: options?.temperature ?? this._defaultTemperature,
			...(options?.stop ? { stop_sequences: options.stop } : {}),
			system: context,
			messages: [
				{ role: 'user' as const, content: prompt },
			],
		};

		const response = await fetch(url, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
				'x-api-key': this._apiKey,
				'anthropic-version': '2023-06-01',
			},
			body: JSON.stringify(body),
			signal: options?.signal,
		});

		if (!response.ok) {
			const text = await response.text().catch(() => '');
			throw new Error(`Anthropic API error ${response.status}: ${text}`);
		}

		yield* parseSSEStream(response, extractAnthropicContent);
	}
}

// ---------------------------------------------------------------------------
// Custom (user-provided) adapter
// ---------------------------------------------------------------------------

export type CustomCompleteFunction = (
	prompt: string,
	context: string,
	options?: AIProviderOptions,
) => AsyncIterable<string>;

/**
 * Wraps a user-supplied async-iterable generator function as an {@link AIProvider}.
 */
export class CustomProvider implements AIProvider {
	private readonly _fn: CustomCompleteFunction;

	constructor(fn: CustomCompleteFunction) {
		this._fn = fn;
	}

	complete(
		prompt: string,
		context: string,
		options?: AIProviderOptions,
	): AsyncIterable<string> {
		return this._fn(prompt, context, options);
	}
}

// ---------------------------------------------------------------------------
// SSE parsing helpers
// ---------------------------------------------------------------------------

type ContentExtractor = (parsed: unknown) => string | null;

/**
 * Generic SSE stream reader. Reads `data:` lines from a streaming HTTP
 * response and yields extracted text chunks via `extractor`.
 */
async function* parseSSEStream(
	response: Response,
	extractor: ContentExtractor,
): AsyncGenerator<string> {
	const body = response.body;
	if (!body) return;

	const reader = body.getReader();
	const decoder = new TextDecoder();
	let buffer = '';

	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;

			buffer += decoder.decode(value, { stream: true });
			const lines = buffer.split('\n');
			// Keep incomplete last line in buffer.
			buffer = lines.pop() ?? '';

			for (const line of lines) {
				const trimmed = line.trim();
				if (trimmed === '' || trimmed.startsWith(':')) continue;
				if (trimmed === 'data: [DONE]') return;

				if (trimmed.startsWith('data: ')) {
					const jsonStr = trimmed.slice(6);
					try {
						const parsed: unknown = JSON.parse(jsonStr);
						const content = extractor(parsed);
						if (content) yield content;
					} catch {
						// Skip malformed JSON lines.
					}
				}
			}
		}
	} finally {
		reader.releaseLock();
	}
}

function extractOpenAIContent(parsed: unknown): string | null {
	const obj = parsed as Record<string, unknown> | null;
	if (!obj) return null;
	const choices = obj['choices'] as Array<Record<string, unknown>> | undefined;
	if (!choices || choices.length === 0) return null;
	const delta = choices[0]!['delta'] as Record<string, unknown> | undefined;
	if (!delta) return null;
	const content = delta['content'];
	return typeof content === 'string' ? content : null;
}

function extractAnthropicContent(parsed: unknown): string | null {
	const obj = parsed as Record<string, unknown> | null;
	if (!obj) return null;
	const type = obj['type'];
	if (type !== 'content_block_delta') return null;
	const delta = obj['delta'] as Record<string, unknown> | undefined;
	if (!delta) return null;
	const text = delta['text'];
	return typeof text === 'string' ? text : null;
}
