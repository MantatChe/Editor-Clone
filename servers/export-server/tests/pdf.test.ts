// SPDX-License-Identifier: MIT

import { PDFDocument as PdfLibDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { PDF_MIME_TYPE, PdfExportController, createExportFastifyServer, createPdfDocument } from '../src/index.js';

const tinyPng =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

function pdfText(bytes: Uint8Array): string {
	return Buffer.from(bytes).toString('latin1');
}

function pdfHexText(value: string): string {
	return Buffer.from(value, 'latin1').toString('hex');
}

function countOccurrences(value: string, needle: string): number {
	return value.split(needle).length - 1;
}

describe('PDF export server', () => {
	it('generates a PDF covering bold, italic, lists, tables, images, and page layout options', async () => {
		const bytes = await createPdfDocument({
			title: 'PDF Fidelity',
			creator: 'Tester',
			pageSize: 'LETTER',
			margins: { top: 54, right: 48, bottom: 54, left: 48 },
			header: 'Header',
			footer: 'Footer',
			html: `<h1>Title</h1><p>Hello <strong>bold</strong> and <em>italic</em></p><ul><li>Bullet</li></ul><ol><li>Number</li></ol><table><tr><th>HeadA</th><th>HeadB</th></tr><tr><td>Cell1</td><td>Cell2</td></tr></table><p><img src="${tinyPng}" alt="Dot"></p>`,
		});

		const loaded = await PdfLibDocument.load(bytes);
		const [page] = loaded.getPages();
		const text = pdfText(bytes);

		expect(text.startsWith('%PDF-')).toBe(true);
		expect(Math.round(page!.getWidth())).toBe(612);
		expect(Math.round(page!.getHeight())).toBe(792);
		expect(text).toContain('/Helvetica-Bold');
		expect(text).toContain('/Helvetica-Oblique');
		expect(text).toContain('/Subtype /Image');
		expect(text).toContain(pdfHexText('Header'));
		expect(text).toContain(pdfHexText('ooter'));
		expect(text).toContain(pdfHexText('Bullet'));
		expect(text).toContain(pdfHexText('Number'));
		expect(text).toContain(pdfHexText('HeadA'));
		expect(text).toContain(pdfHexText('Cell2'));
	});

	it('repeats configured letterhead and footer on every exported page (reverse row 29722)', async () => {
		const header = 'Letterhead29722';
		const footer = 'Footer29722';
		const html = Array.from(
			{ length: 180 },
			(_, index) => `<p>Office document paragraph ${index + 1}: ${'content '.repeat(12)}</p>`,
		).join('');
		const bytes = await createPdfDocument({
			pageSize: 'LETTER',
			margins: { top: 54, right: 48, bottom: 54, left: 48 },
			header,
			footer,
			html,
		});

		const loaded = await PdfLibDocument.load(bytes);
		const pageCount = loaded.getPageCount();
		const text = pdfText(bytes);

		expect(pageCount).toBeGreaterThan(2);
		expect(countOccurrences(text, pdfHexText(header))).toBe(pageCount);
		// PDFKit emits the kerned leading "F" separately from the remaining footer text.
		expect(countOccurrences(text, pdfHexText(footer.slice(1)))).toBe(pageCount);
	});

	it('normalizes request bodies and filenames through the controller', async () => {
		const controller = new PdfExportController();
		const result = await controller.exportPdf({ html: '<p>Hi</p>', filename: 'Unsafe:/ name.pdf' });

		expect(result.mimeType).toBe(PDF_MIME_TYPE);
		expect(result.filename).toBe('Unsafe- name.pdf');
		expect(result.bytes.byteLength).toBeGreaterThan(1000);
	});

	it('serves PDF bytes from the fastify endpoint', async () => {
		const { app } = createExportFastifyServer();
		const response = await app.inject({
			method: 'POST',
			url: '/export/pdf',
			payload: { html: '<p>Hello <strong>world</strong></p>', filename: 'hello', pageSize: [300, 400] },
		});

		expect(response.statusCode).toBe(200);
		expect(response.headers['content-type']).toContain(PDF_MIME_TYPE);
		expect(response.headers['content-disposition']).toContain('hello.pdf');
		expect(Buffer.from(response.rawPayload).toString('latin1').startsWith('%PDF-')).toBe(true);
		await app.close();
	});
});
