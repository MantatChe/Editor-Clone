// SPDX-License-Identifier: MIT

import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { CollaborationServerController } from './controller.js';
import type {
	CollaborationFastifyServer,
	CollaborationFastifyServerOptions,
	CollaborationServerSocketLike,
} from './types.js';

export async function createCollaborationFastifyServer(
	options: CollaborationFastifyServerOptions = {},
): Promise<CollaborationFastifyServer> {
	const app = Fastify({ logger: false });
	const controller = options.controller ?? new CollaborationServerController(options);
	const websocketPath = options.path ?? '/collaboration/:documentId';
	const healthPath = options.healthPath ?? '/healthz';

	await app.register(websocket);

	app.get(healthPath, async () => ({ ok: true, documents: controller.documentIds }));
	app.get<{ Params: { documentId: string } }>(
		websocketPath,
		{ websocket: true },
		(socket: unknown, request: FastifyRequest<{ Params: { documentId: string } }>) => {
			void controller.acceptSocket(request.params.documentId, socket as CollaborationServerSocketLike);
		},
	);
	app.addHook('onClose', async () => {
		await controller.close();
	});

	return { app: app as FastifyInstance, controller };
}
