// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { AiGatewayController, createAiGatewayFastifyServer, createOpenAiCompatibleChatUrl } from '../src/index.js';

async function readStream(stream: ReadableStream<Uint8Array>): Promise<string> {
	const reader = stream.getReader();
	const decoder = new TextDecoder();
	let text = '';
	while (true) {
		const { value, done } = await reader.read();
		if (done) break;
		text += decoder.decode(value, { stream: true });
	}
	return text + decoder.decode();
}

function textResponse(body: string, init: ResponseInit = {}): Response {
	return new Response(
		new ReadableStream({
			start(controller) {
				controller.enqueue(new TextEncoder().encode(body));
				controller.close();
			},
		}),
		init,
	);
}

describe('AiGatewayController', () => {
	it('proxies OpenAI-compatible chat requests with integrator-owned auth and safe headers', async () => {
		const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
			expect(String(input)).toBe('https://llm.example/v1/chat/completions');
			expect(init?.method).toBe('POST');
			const headers = new Headers(init?.headers);
			expect(headers.get('authorization')).toBe('Bearer secret-token');
			expect(headers.get('x-request-id')).toBe('req-1');
			expect(headers.get('x-tenant')).toBe('tenant-a');
			expect(headers.get('accept')).toContain('text/event-stream');
			expect(JSON.parse(String(init?.body))).toEqual({
				model: 'local-model',
				messages: [{ role: 'user', content: 'hello' }],
				stream: true,
			});
			return textResponse('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\n\n', {
				status: 200,
				headers: {
					'content-type': 'text/event-stream',
					'content-length': '999',
					connection: 'close',
				},
			});
		});
		const controller = new AiGatewayController({
			upstreamUrl: 'https://llm.example/v1/chat/completions',
			fetch: fetchMock as typeof fetch,
			tokenProvider: () => 'secret-token',
			headers: { 'x-tenant': 'tenant-a' },
			forwardRequestHeaders: ['x-request-id'],
		});

		const result = await controller.proxyChatCompletions({
			body: { model: 'local-model', messages: [{ role: 'user', content: 'hello' }], stream: true },
			requestHeaders: { authorization: 'user-session', 'x-request-id': 'req-1' },
		});

		expect(result.status).toBe(200);
		expect(result.headers['content-type']).toBe('text/event-stream');
		expect(result.headers['content-length']).toBeUndefined();
		expect(result.headers.connection).toBeUndefined();
		expect(await readStream(result.body)).toContain('data: [DONE]');
	});

	it('normalizes compatible chat URLs and rejects unsafe upstream URLs', async () => {
		expect(createOpenAiCompatibleChatUrl('https://example.test/api')).toBe(
			'https://example.test/api/v1/chat/completions',
		);
		expect(createOpenAiCompatibleChatUrl('https://example.test/v1/chat/completions')).toBe(
			'https://example.test/v1/chat/completions',
		);
		const controller = new AiGatewayController({
			upstreamUrl: 'file:///tmp/model',
			fetch: vi.fn() as typeof fetch,
		});
		await expect(controller.proxyChatCompletions({ body: {} })).rejects.toThrow(/http or https/u);
	});
});

describe('createAiGatewayFastifyServer', () => {
	it('exposes health and chat proxy routes', async () => {
		const fetchMock = vi.fn(async () => textResponse('{"id":"chatcmpl-local"}', { status: 200 }));
		const { app } = createAiGatewayFastifyServer({
			upstreamUrl: 'http://127.0.0.1:8080/v1/chat/completions',
			fetch: fetchMock as typeof fetch,
		});

		const health = await app.inject({ method: 'GET', url: '/healthz' });
		expect(health.statusCode).toBe(200);
		expect(health.json()).toEqual({ ok: true });

		const chat = await app.inject({
			method: 'POST',
			url: '/ai/generate',
			payload: { model: 'local', messages: [{ role: 'user', content: 'hello' }] },
		});
		expect(chat.statusCode).toBe(200);
		expect(chat.body).toBe('{"id":"chatcmpl-local"}');
		expect(fetchMock).toHaveBeenCalledTimes(1);
		await app.close();
	});
});
