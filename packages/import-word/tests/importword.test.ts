// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import {
	HTML_IMPORT_MIME_TYPE,
	HttpWordImportClient,
	ImportWord,
	bytesToBase64,
	type WordImportClient,
	type WordImportRequest,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('ImportWord', () => {
	it('imports a file through a configured client command and applies returned HTML', async () => {
		const seen: WordImportRequest[] = [];
		const client: WordImportClient = {
			async importWord(request) {
				seen.push(request);
				return {
					html: '<p>Imported</p>',
					filename: 'article.docx',
					mimeType: HTML_IMPORT_MIME_TYPE,
					messages: [],
				};
			},
		};
		const editor = await TestEditor.create({
			importWord: { client, styleMap: ['p[style-name=Title] => h1:fresh'], ignoreEmptyParagraphs: true },
		});
		const file = new Uint8Array([80, 75, 3, 4]);
		const setData = vi.spyOn(editor, 'setData');

		const result = await editor.execute('importWord', { file, filename: 'article.docx' });

		expect(result).toMatchObject({ filename: 'article.docx', mimeType: HTML_IMPORT_MIME_TYPE });
		expect(setData).toHaveBeenCalledWith('<p>Imported</p>');
		expect(seen).toEqual([
			{
				file,
				filename: 'article.docx',
				styleMap: ['p[style-name=Title] => h1:fresh'],
				includeDefaultStyleMap: undefined,
				includeEmbeddedStyleMap: undefined,
				ignoreEmptyParagraphs: true,
			},
		]);
		await editor.destroy();
	});

	it('row 13686 / reference-editor#15125: importing a second Word file replaces the previous document instead of appending', async () => {
		const client: WordImportClient = {
			importWord: vi
				.fn()
				.mockResolvedValueOnce({ html: '<p>First file</p>', mimeType: HTML_IMPORT_MIME_TYPE, messages: [] })
				.mockResolvedValueOnce({ html: '<p>Second file</p>', mimeType: HTML_IMPORT_MIME_TYPE, messages: [] }),
		};
		const editor = await TestEditor.create({ importWord: { client } }, [Paragraph, ImportWord]);

		await editor.execute('importWord', { file: new Uint8Array([80, 75, 1]), filename: 'first.docx' });
		await editor.execute('importWord', { file: new Uint8Array([80, 75, 2]), filename: 'second.docx' });

		expect(editor.getData()).toBe('<p>Second file</p>');
		expect(editor.getData()).not.toContain('First file');
		await editor.destroy();
	});

	it('can import without applying the returned HTML', async () => {
		const client: WordImportClient = {
			async importWord() {
				return { html: '<p>Imported</p>', mimeType: HTML_IMPORT_MIME_TYPE, messages: [] };
			},
		};
		const editor = await TestEditor.create({ importWord: { client } });
		const setData = vi.spyOn(editor, 'setData');

		await editor.execute('importWord', { file: new Uint8Array([80, 75, 3, 4]), apply: false });

		expect(setData).not.toHaveBeenCalled();
		await editor.destroy();
	});

	it('posts base64 JSON to the import server and reads HTML responses', async () => {
		const fetchMock = vi.fn(async () =>
			Response.json({
				html: '<p>Server</p>',
				filename: 'server.docx',
				messages: [{ type: 'warning', message: 'minor' }],
			}),
		);
		vi.stubGlobal('fetch', fetchMock);
		const client = new HttpWordImportClient('/import/word');
		const file = new Uint8Array([80, 75, 3, 4, 1, 2]);

		const result = await client.importWord({ file, filename: 'client.docx', includeDefaultStyleMap: false });

		expect(result).toEqual({
			html: '<p>Server</p>',
			filename: 'server.docx',
			mimeType: HTML_IMPORT_MIME_TYPE,
			messages: [{ type: 'warning', message: 'minor' }],
		});
		expect(fetchMock).toHaveBeenCalledWith(
			'/import/word',
			expect.objectContaining({ method: 'POST', headers: { 'content-type': 'application/json' } }),
		);
		expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({
			dataBase64: bytesToBase64(file),
			filename: 'client.docx',
			options: { includeDefaultStyleMap: false },
		});
	});

	it('fails fast when configuration or execute options are incomplete', async () => {
		await expect(TestEditor.create()).rejects.toThrow(
			'ImportWord requires importWord.endpoint or importWord.client',
		);
		const client: WordImportClient = {
			async importWord() {
				return { html: '<p></p>', mimeType: HTML_IMPORT_MIME_TYPE, messages: [] };
			},
		};
		const editor = await TestEditor.create({ importWord: { client } });
		await expect(editor.execute('importWord')).rejects.toThrow('ImportWordCommand requires a file option');
		await editor.destroy();
	});
});
