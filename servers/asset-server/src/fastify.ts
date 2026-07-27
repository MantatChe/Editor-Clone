// SPDX-License-Identifier: MIT

import fastify, { type FastifyInstance } from 'fastify';
import { AssetServerController, decodeAssetUploadBody } from './controller.js';
import type { AssetFastifyServerOptions, AssetServerControllerLike } from './types.js';

export interface AssetFastifyServer {
	readonly app: FastifyInstance;
	readonly controller: AssetServerControllerLike;
}

export function createAssetFastifyServer(options: AssetFastifyServerOptions = {}): AssetFastifyServer {
	const controller = options.controller ?? new AssetServerController(options);
	const app = fastify({ logger: options.logger ?? false });

	app.get('/assets', async request => {
		const query = request.query as { category?: string; search?: string; limit?: string };
		return {
			assets: controller.listAssets({
				category: query.category,
				search: query.search,
				limit: parseLimit(query.limit),
			}),
		};
	});

	app.get('/categories', async () => ({ categories: controller.listCategories() }));

	app.get('/assets/:assetId', async (request, reply) => {
		const params = request.params as { assetId: string };
		const asset = controller.getAsset(params.assetId);
		if (!asset) return reply.code(404).send({ error: 'asset-not-found' });
		return { asset };
	});

	app.post('/assets', async (request, reply) => {
		try {
			const asset = controller.uploadAsset(decodeAssetUploadBody(request.body));
			return reply.code(201).send({ asset });
		} catch (error) {
			return reply.code(400).send({ error: error instanceof Error ? error.message : 'invalid-asset-upload' });
		}
	});

	app.get('/files/:assetId/:variantName', async (request, reply) => {
		const params = request.params as { assetId: string; variantName: string };
		const file = controller.getFile(params.assetId, params.variantName);
		if (!file) return reply.code(404).send({ error: 'asset-file-not-found' });
		reply.header('content-type', file.mimeType);
		reply.header('cache-control', 'public, max-age=31536000, immutable');
		return Buffer.from(file.bytes);
	});

	return { app, controller };
}

function parseLimit(value: string | undefined): number | undefined {
	if (!value) return undefined;
	const parsed = Number.parseInt(value, 10);
	return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}
