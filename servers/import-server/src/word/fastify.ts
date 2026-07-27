// SPDX-License-Identifier: MIT

import fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { WordImportController, decodeWordImportBody } from './controller.js';
import { WORD_IMPORT_MIME_TYPE, type WordImportControllerLike } from './types.js';

export interface ImportFastifyServerOptions {
	readonly controller?: WordImportControllerLike;
	readonly logger?: boolean;
	readonly bodyLimit?: number;
}

export interface ImportFastifyServer {
	readonly app: FastifyInstance;
	readonly controller: WordImportControllerLike;
}

export function createImportFastifyServer(options: ImportFastifyServerOptions = {}): ImportFastifyServer {
	const controller = options.controller ?? new WordImportController();
	const app = fastify({ logger: options.logger ?? false, bodyLimit: options.bodyLimit ?? 70_000_000 });

	app.addContentTypeParser(WORD_IMPORT_MIME_TYPE, { parseAs: 'buffer' }, (_request, body, done) => {
		done(null, body);
	});
	app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_request, body, done) => {
		done(null, body);
	});

	const handleWordImport = async (request: FastifyRequest, reply: FastifyReply) => {
		try {
			const result = await controller.importDocx(
				decodeWordImportBody(request.body, filenameFromHeaders(request)),
			);
			return reply.send(result);
		} catch (error) {
			return reply.code(400).send({ error: error instanceof Error ? error.message : 'invalid-word-import' });
		}
	};

	app.post('/word/html', handleWordImport);
	app.post('/import/word', handleWordImport);
	app.post('/import/word/html', handleWordImport);

	return { app, controller };
}

function filenameFromHeaders(request: FastifyRequest): string | undefined {
	const explicit = headerText(request.headers['x-filename']);
	if (explicit) return explicit;
	const disposition = headerText(request.headers['content-disposition']);
	if (!disposition) return undefined;
	const utf8 = /filename\*=UTF-8''([^;]+)/iu.exec(disposition);
	if (utf8?.[1]) return decodeURIComponent(utf8[1]);
	const ascii = /filename="?([^";]+)"?/iu.exec(disposition);
	return ascii?.[1];
}

function headerText(value: string | string[] | undefined): string | undefined {
	if (Array.isArray(value)) return value[0];
	return value;
}
