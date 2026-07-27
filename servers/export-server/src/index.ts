// SPDX-License-Identifier: MIT

export { WordExportController, decodeWordExportBody } from './word/controller.js';
export { PdfExportController, decodePdfExportBody } from './pdf/controller.js';
export {
	createExportFastifyServer,
	type ExportFastifyServer,
	type ExportFastifyServerOptions,
} from './word/fastify.js';
export { createWordDocx } from './word/worddocx.js';
export { createPdfDocument } from './pdf/pdfdocument.js';
export { createStoredZip, type ZipEntryInput } from './word/zip.js';
export {
	parseHtmlFragment,
	decodeHtmlEntities,
	type HtmlElement,
	type HtmlNode,
	type HtmlText,
} from './word/htmlparser.js';
export {
	WORD_DOCX_MIME_TYPE,
	type WordExportControllerLike,
	type WordExportInput,
	type WordExportResult,
} from './word/types.js';
export {
	PDF_MIME_TYPE,
	type PdfExportControllerLike,
	type PdfExportInput,
	type PdfExportResult,
	type PdfMargins,
	type PdfPageSize,
	type PdfPageSizeName,
} from './pdf/types.js';
