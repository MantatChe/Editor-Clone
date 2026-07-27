// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	HttpPdfExportClient,
	PDF_EXPORT_MIME_TYPE,
	filenameFromDisposition,
	normalizeFilename,
	type PdfExportClient,
	type PdfExportRequest,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('ExportPdf', () => {
	it('exports explicit HTML through a configured client command with layout options', async () => {
		const seen: PdfExportRequest[] = [];
		const client: PdfExportClient = {
			async exportPdf(request) {
				seen.push(request);
				return {
					blob: new Blob(['pdf'], { type: PDF_EXPORT_MIME_TYPE }),
					filename: 'article.pdf',
					mimeType: PDF_EXPORT_MIME_TYPE,
				};
			},
		};
		const editor = await TestEditor.create({
			exportPdf: { client, title: 'Article', creator: 'Tester', pageSize: 'LETTER', header: 'Header' },
		});

		const result = await editor.execute('exportPdf', {
			html: '<p>Hello</p>',
			filename: 'article',
			footer: 'Footer',
		});

		expect(result).toMatchObject({ filename: 'article.pdf', mimeType: PDF_EXPORT_MIME_TYPE });
		expect(seen).toEqual([
			{
				html: '<p>Hello</p>',
				title: 'Article',
				creator: 'Tester',
				filename: 'article.pdf',
				pageSize: 'LETTER',
				header: 'Header',
				footer: 'Footer',
			},
		]);
		await editor.destroy();
	});

	it('posts JSON to the export server and reads the returned PDF blob', async () => {
		const fetchMock = vi.fn(
			async () =>
				new Response(new Blob(['pdf'], { type: PDF_EXPORT_MIME_TYPE }), {
					status: 200,
					headers: { 'content-disposition': 'attachment; filename="server.pdf"' },
				}),
		);
		vi.stubGlobal('fetch', fetchMock);
		const client = new HttpPdfExportClient('/export/pdf');

		const result = await client.exportPdf({ html: '<p>Hello</p>', filename: 'client', pageSize: 'A4' });

		expect(result.filename).toBe('server.pdf');
		expect(result.blob.type).toBe(PDF_EXPORT_MIME_TYPE);
		expect(fetchMock).toHaveBeenCalledWith(
			'/export/pdf',
			expect.objectContaining({ method: 'POST', headers: { 'content-type': 'application/json' } }),
		);
		expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({
			html: '<p>Hello</p>',
			filename: 'client',
			pageSize: 'A4',
		});
	});

	it('normalizes content-disposition and requested filenames', () => {
		expect(filenameFromDisposition("attachment; filename*=UTF-8''encoded%20name.pdf")).toBe('encoded name.pdf');
		expect(filenameFromDisposition('attachment; filename="unsafe:/name.pdf"')).toBe('unsafe-name.pdf');
		expect(normalizeFilename('draft')).toBe('draft.pdf');
	});

	it('fails fast when neither endpoint nor client is configured', async () => {
		await expect(TestEditor.create()).rejects.toThrow('ExportPdf requires exportPdf.endpoint or exportPdf.client');
	});
});
