// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import {
	AiProviderError,
	AiProviderRegistry,
	AiRateLimitError,
	HttpStreamingAiProvider,
	TokenBucketRateLimiter,
	createRateLimitHook,
	extractJsonText,
	normalizePromptMessages,
	promptToText,
	readJsonLinesText,
	readPlainText,
	readSseJsonText,
	staticTokenProvider,
	type AiProvider,
	type TextChunk,
} from '../src/index.js';

async function collect(iterable: AsyncIterable<TextChunk>): Promise<string> {
	let text = '';
	for await (const chunk of iterable) text += chunk.text;
	return text;
}

function textResponse(body: string, contentType = 'text/plain'): Response {
	return new Response(
		new ReadableStream({
			start(controller) {
				controller.enqueue(new TextEncoder().encode(body));
				controller.close();
			},
		}),
		{ headers: { 'content-type': contentType } },
	);
}

describe('prompt helpers and registry', () => {
	it('normalizes prompts and resolves registered providers', async () => {
		const provider: AiProvider = {
			async *generate() {
				yield { text: 'ok' };
			},
		};
		const registry = new AiProviderRegistry();
		registry.register({ id: 'gateway', provider, label: 'Gateway' });

		expect(normalizePromptMessages('Hello')).toEqual([{ role: 'user', content: 'Hello' }]);
		expect(
			promptToText([
				{ role: 'system', content: 'Rules' },
				{ role: 'user', content: 'Hi' },
			]),
		).toBe('system: Rules\nuser: Hi');
		expect(await collect(registry.get().generate('x'))).toBe('ok');
		expect([...registry]).toHaveLength(1);
	});
});

describe('stream parsers', () => {
	it('reads plain text, JSON lines, SSE JSON streams, and configurable JSON paths', async () => {
		expect(await collect(readPlainText(textResponse('plain')))).toBe('plain');
		expect(
			await collect(
				readJsonLinesText(textResponse('{"delta":{"text":"A"}}\n{"delta":{"text":"B"}}\n'), {
					textPaths: ['delta.text'],
				}),
			),
		).toBe('AB');
		expect(
			await collect(
				readSseJsonText(textResponse('data: {"choices":[{"delta":{"content":"A"}}]}\n\ndata: [DONE]\n\n'), {
					textPaths: ['choices.0.delta.content'],
				}),
			),
		).toBe('A');
		expect(
			extractJsonText({ content_block_delta: { delta: { text: 'anthropic-like' } } }, [
				'content_block_delta.delta.text',
			]),
		).toBe('anthropic-like');
	});
});

describe('HttpStreamingAiProvider', () => {
	it('posts configurable requests with token callbacks and parses OpenAI-compatible/local SSE text', async () => {
		const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
			const headers = new Headers(init?.headers);
			expect(headers.get('authorization')).toBe('Bearer token-1');
			expect(headers.get('content-type')).toBe('application/json');
			expect(JSON.parse(String(init?.body))).toEqual({
				model: 'local-model',
				messages: [{ role: 'user', content: 'Draft' }],
				stream: true,
			});
			return textResponse(
				'data: {"choices":[{"delta":{"content":"Hel"}}]}\n\ndata: {"choices":[{"delta":{"content":"lo"}}]}\n\ndata: [DONE]\n\n',
				'text/event-stream',
			);
		});
		const provider = new HttpStreamingAiProvider({
			endpoint: '/gateway/chat',
			fetch: fetchMock as typeof fetch,
			getToken: staticTokenProvider('token-1'),
			buildBody: ({ prompt, options }) => ({
				model: options.model,
				messages: normalizePromptMessages(prompt),
				stream: true,
			}),
			parseResponse: response => readSseJsonText(response, { textPaths: ['choices.0.delta.content'] }),
			requestId: () => 'req-1',
		});

		expect(await collect(provider.generate('Draft', { model: 'local-model' }))).toBe('Hello');
		expect(fetchMock).toHaveBeenCalledWith('/gateway/chat', expect.objectContaining({ method: 'POST' }));
	});

	it('supports message-style gateways through parser/body configuration', async () => {
		const fetchMock = vi.fn(async () =>
			textResponse(
				'data: {"type":"content_block_delta","delta":{"text":"Hi"}}\n\ndata: {"type":"message_stop"}\n\n',
				'text/event-stream',
			),
		);
		const provider = new HttpStreamingAiProvider({
			endpoint: '/gateway/messages',
			fetch: fetchMock as typeof fetch,
			buildBody: ({ prompt }) => ({ messages: normalizePromptMessages(prompt), stream: true }),
			parseResponse: response =>
				readSseJsonText(response, {
					textPaths: ['delta.text'],
					donePaths: ['type'],
					doneValues: ['message_stop'],
				}),
		});

		expect(await collect(provider.generate([{ role: 'user', content: 'Say hi' }]))).toBe('Hi');
	});

	it('runs rate-limit hooks and reports HTTP failures through onError', async () => {
		const events: string[] = [];
		const provider = new HttpStreamingAiProvider({
			endpoint: '/bad',
			fetch: vi.fn(async () => new Response('nope', { status: 429 })) as typeof fetch,
			buildBody: () => ({}),
			parseResponse: response => readPlainText(response),
			rateLimiter: createRateLimitHook({
				beforeGenerate: context => events.push(`before:${context.rateLimitKey}`),
				afterGenerate: (_context, outcome) => events.push(`after:${outcome.characters}`),
				onError: (_context, error) => events.push(error instanceof AiProviderError ? error.code : 'unknown'),
			}),
		});

		await expect(collect(provider.generate('x', { rateLimitKey: 'tenant-a' }))).rejects.toMatchObject({
			code: 'ai-http-error',
			status: 429,
		});
		expect(events).toEqual(['before:tenant-a', 'ai-http-error']);
	});
});

describe('TokenBucketRateLimiter', () => {
	it('enforces per-key token buckets without provider-specific behavior', async () => {
		let now = 1000;
		const limiter = new TokenBucketRateLimiter({ capacity: 1, refillIntervalMs: 50, maxWaitMs: 0, now: () => now });
		const context = {
			prompt: 'x',
			options: {},
			requestId: 'r1',
			rateLimitKey: 'tenant',
		};

		await limiter.beforeGenerate(context);
		await expect(limiter.beforeGenerate(context)).rejects.toBeInstanceOf(AiRateLimitError);
		now += 50;
		await limiter.beforeGenerate(context);
	});
});
