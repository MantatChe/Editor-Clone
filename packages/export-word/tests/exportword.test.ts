// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	HttpWordExportClient,
	WORD_EXPORT_MIME_TYPE,
	filenameFromDisposition,
	normalizeWordTableBorders,
	normalizeFilename,
	type WordExportClient,
	type WordExportRequest,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('ExportWord', () => {
	it('exports explicit HTML through a configured client command', async () => {
		const seen: WordExportRequest[] = [];
		const client: WordExportClient = {
			async exportWord(request) {
				seen.push(request);
				return {
					blob: new Blob(['docx'], { type: WORD_EXPORT_MIME_TYPE }),
					filename: 'article.docx',
					mimeType: WORD_EXPORT_MIME_TYPE,
				};
			},
		};
		const editor = await TestEditor.create({ exportWord: { client, title: 'Article', creator: 'Tester' } });

		const result = await editor.execute('exportWord', { html: '<p>Hello</p>', filename: 'article' });

		expect(result).toMatchObject({ filename: 'article.docx', mimeType: WORD_EXPORT_MIME_TYPE });
		expect(seen).toEqual([{ html: '<p>Hello</p>', title: 'Article', creator: 'Tester', filename: 'article.docx' }]);
		await editor.destroy();
	});

	it('inlines configured stylesheets before sending HTML to the export client', async () => {
		const seen: WordExportRequest[] = [];
		const client: WordExportClient = {
			async exportWord(request) {
				seen.push(request);
				return {
					blob: new Blob(['docx'], { type: WORD_EXPORT_MIME_TYPE }),
					filename: 'styled.docx',
					mimeType: WORD_EXPORT_MIME_TYPE,
				};
			},
		};
		const editor = await TestEditor.create({
			exportWord: { client, inlineStyles: { styleSheets: '.lead { color: red; font-weight: 700; }' } },
		});

		await editor.execute('exportWord', { html: '<p class="lead">Styled</p>', filename: 'styled' });

		expect(seen[0]?.html).toBe('<p class="lead" style="color: red; font-weight: 700;">Styled</p>');
		await editor.destroy();
	});

	it('allows a single export call to disable configured inline styles', async () => {
		const seen: WordExportRequest[] = [];
		const client: WordExportClient = {
			async exportWord(request) {
				seen.push(request);
				return {
					blob: new Blob(['docx'], { type: WORD_EXPORT_MIME_TYPE }),
					filename: 'plain.docx',
					mimeType: WORD_EXPORT_MIME_TYPE,
				};
			},
		};
		const editor = await TestEditor.create({
			exportWord: { client, inlineStyles: '.lead { color: red; }' },
		});

		await editor.execute('exportWord', {
			html: '<p class="lead">Plain</p>',
			filename: 'plain',
			inlineStyles: false,
		});

		expect(seen[0]?.html).toBe('<p class="lead">Plain</p>');
		await editor.destroy();
	});

	it('row 10662 / reference-editor#10651: preserves table border styling in exported Word HTML', async () => {
		const seen: WordExportRequest[] = [];
		const client: WordExportClient = {
			async exportWord(request) {
				seen.push(request);
				return {
					blob: new Blob(['docx'], { type: WORD_EXPORT_MIME_TYPE }),
					filename: 'table.docx',
					mimeType: WORD_EXPORT_MIME_TYPE,
				};
			},
		};
		const editor = await TestEditor.create({ exportWord: { client } });

		await editor.execute('exportWord', {
			html:
				'<figure class="table"><table style="border-width: 2px; border-style: solid; border-color: #fff;">' +
				'<tbody><tr><td style="border-color: #fff; border-style: solid; border-width: 2px;">Cell</td>' +
				'<td>Inherited</td></tr></tbody></table></figure>',
			filename: 'table',
		});

		expect(seen[0]?.html).toContain(
			'<table style="border-width: 2px; border-style: solid; border-color: #fff; border: 2px solid #fff; border-collapse: collapse;">',
		);
		expect(seen[0]?.html).toContain(
			'<td style="border-color: #fff; border-style: solid; border-width: 2px; border: 2px solid #fff;">Cell</td>',
		);
		expect(seen[0]?.html).toContain('<td style="border: 2px solid #fff;">Inherited</td>');
		await editor.destroy();
	});

	it('normalizes separated table border declarations without DOM side effects', () => {
		const html =
			'<table style="border-width: 1px; border-style: dotted; border-color: red;"><tr><th>H</th></tr></table>';

		const normalized = normalizeWordTableBorders(html);

		expect(normalized).toContain('border: 1px dotted red;');
		expect(normalized).toContain('border-collapse: collapse;');
		expect(normalized).toContain('<th style="border: 1px dotted red; text-align: left;">H</th>');
	});

	it('row 14404 / reference-editor#16286: adds explicit left alignment for table headers exported to Word', async () => {
		const seen: WordExportRequest[] = [];
		const client: WordExportClient = {
			async exportWord(request) {
				seen.push(request);
				return {
					blob: new Blob(['docx'], { type: WORD_EXPORT_MIME_TYPE }),
					filename: 'headers.docx',
					mimeType: WORD_EXPORT_MIME_TYPE,
				};
			},
		};
		const editor = await TestEditor.create({ exportWord: { client } });

		await editor.execute('exportWord', {
			html: '<table><tr><th><p>Header</p></th><th style="text-align:right"><p>Right</p></th></tr></table>',
			filename: 'headers',
		});

		expect(seen[0]?.html).toContain('<th style="text-align: left;"><p>Header</p></th>');
		expect(seen[0]?.html).toContain('<th style="text-align:right"><p>Right</p></th>');
		await editor.destroy();
	});

	it('posts JSON to the export server and reads the returned docx blob', async () => {
		const fetchMock = vi.fn(
			async () =>
				new Response(new Blob(['docx'], { type: WORD_EXPORT_MIME_TYPE }), {
					status: 200,
					headers: { 'content-disposition': 'attachment; filename="server.docx"' },
				}),
		);
		vi.stubGlobal('fetch', fetchMock);
		const client = new HttpWordExportClient('/word/docx');

		const result = await client.exportWord({ html: '<p>Hello</p>', filename: 'client' });

		expect(result.filename).toBe('server.docx');
		expect(result.blob.type).toBe(WORD_EXPORT_MIME_TYPE);
		expect(fetchMock).toHaveBeenCalledWith(
			'/word/docx',
			expect.objectContaining({ method: 'POST', headers: { 'content-type': 'application/json' } }),
		);
		expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({
			html: '<p>Hello</p>',
			filename: 'client',
		});
	});

	it('normalizes content-disposition and requested filenames', () => {
		expect(filenameFromDisposition("attachment; filename*=UTF-8''encoded%20name.docx")).toBe('encoded name.docx');
		expect(filenameFromDisposition('attachment; filename="unsafe:/name.docx"')).toBe('unsafe-name.docx');
		expect(normalizeFilename('draft')).toBe('draft.docx');
	});

	it('fails fast when neither endpoint nor client is configured', async () => {
		await expect(TestEditor.create()).rejects.toThrow(
			'ExportWord requires exportWord.endpoint or exportWord.client',
		);
	});
});
