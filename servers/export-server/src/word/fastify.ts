// SPDX-License-Identifier: MIT

import fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { PdfExportController, decodePdfExportBody } from '../pdf/controller.js';
import { PDF_MIME_TYPE, type PdfExportControllerLike } from '../pdf/types.js';
import { WordExportController, decodeWordExportBody } from './controller.js';
import { WORD_DOCX_MIME_TYPE, type WordExportControllerLike } from './types.js';

export interface ExportFastifyServerOptions {
	readonly controller?: WordExportControllerLike;
	readonly wordController?: WordExportControllerLike;
	readonly pdfController?: PdfExportControllerLike;
	readonly logger?: boolean;
}

export interface ExportFastifyServer {
	readonly app: FastifyInstance;
	readonly controller: WordExportControllerLike;
	readonly wordController: WordExportControllerLike;
	readonly pdfController: PdfExportControllerLike;
}

export function createExportFastifyServer(options: ExportFastifyServerOptions = {}): ExportFastifyServer {
	const wordController = options.wordController ?? options.controller ?? new WordExportController();
	const pdfController = options.pdfController ?? new PdfExportController();
	const app = fastify({ logger: options.logger ?? false });

	const handleWordExport = async (request: FastifyRequest, reply: FastifyReply) => {
		try {
			const result = wordController.exportDocx(decodeWordExportBody(request.body));
			reply.header('content-type', WORD_DOCX_MIME_TYPE);
			reply.header('content-disposition', `attachment; filename="${result.filename}"`);
			return Buffer.from(result.bytes);
		} catch (error) {
			return reply.code(400).send({ error: error instanceof Error ? error.message : 'invalid-word-export' });
		}
	};

	const handlePdfExport = async (request: FastifyRequest, reply: FastifyReply) => {
		try {
			const result = await pdfController.exportPdf(decodePdfExportBody(request.body));
			reply.header('content-type', PDF_MIME_TYPE);
			reply.header('content-disposition', `attachment; filename="${result.filename}"`);
			return Buffer.from(result.bytes);
		} catch (error) {
			return reply.code(400).send({ error: error instanceof Error ? error.message : 'invalid-pdf-export' });
		}
	};

	app.post('/word/docx', handleWordExport);
	app.post('/export/word', handleWordExport);
	app.post('/pdf', handlePdfExport);
	app.post('/pdf/document', handlePdfExport);
	app.post('/export/pdf', handlePdfExport);

	return { app, controller: wordController, wordController, pdfController };
}
