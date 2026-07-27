// SPDX-License-Identifier: MIT

import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { AiGatewayController } from './controller.js';
import type { AiGatewayControllerLike, AiGatewayControllerOptions } from './types.js';

export interface AiGatewayFastifyServerOptions extends Partial<AiGatewayControllerOptions> {
	readonly controller?: AiGatewayControllerLike;
	readonly logger?: boolean;
	readonly bodyLimit?: number;
}

export interface AiGatewayFastifyServer {
	readonly app: FastifyInstance;
	readonly controller: AiGatewayControllerLike;
}

export function createAiGatewayFastifyServer(options: AiGatewayFastifyServerOptions): AiGatewayFastifyServer {
	const controller = options.controller ?? createController(options);
	const app = fastify({ logger: options.logger ?? false, bodyLimit: options.bodyLimit ?? 4_000_000 });
	const handleChatCompletions = async (request: FastifyRequest, reply: FastifyReply) => {
		try {
			const result = await controller.proxyChatCompletions({
				body: request.body,
				requestHeaders: flattenHeaders(request.headers),
			});
			reply.code(result.status);
			for (const [name, value] of Object.entries(result.headers)) reply.header(name, value);
			return reply.send(Readable.fromWeb(result.body as NodeReadableStream<Uint8Array>));
		} catch (error) {
			return reply
				.code(400)
				.send({ error: error instanceof Error ? error.message : 'invalid-ai-gateway-request' });
		}
	};

	app.get('/healthz', async () => ({ ok: true }));
	app.post('/v1/chat/completions', handleChatCompletions);
	app.post('/ai/chat/completions', handleChatCompletions);
	app.post('/ai/generate', handleChatCompletions);

	return { app, controller };
}

function createController(options: AiGatewayFastifyServerOptions): AiGatewayController {
	if (!options.upstreamUrl) throw new Error('createAiGatewayFastifyServer requires upstreamUrl or controller');
	return new AiGatewayController({
		upstreamUrl: options.upstreamUrl,
		fetch: options.fetch,
		tokenProvider: options.tokenProvider,
		authHeader: options.authHeader,
		headers: options.headers,
		forwardRequestHeaders: options.forwardRequestHeaders,
	});
}

function flattenHeaders(headers: FastifyRequest['headers']): Record<string, string> {
	const flattened: Record<string, string> = {};
	for (const [name, value] of Object.entries(headers)) {
		if (typeof value === 'string') flattened[name.toLowerCase()] = value;
		else if (Array.isArray(value) && typeof value[0] === 'string') flattened[name.toLowerCase()] = value[0];
	}
	return flattened;
}
