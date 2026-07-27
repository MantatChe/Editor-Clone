// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createWordDocx } from '@editor-clone/export-server';
import {
	WORD_IMPORT_MIME_TYPE,
	WordImportController,
	createImportFastifyServer,
	decodeWordImportBody,
} from '../src/index.js';

const FIXTURE_DIR = resolve(import.meta.dirname, '../../../tests/fixtures/word/lists/mso-list-decimal');
const tinyPng =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/azX7ZkAAAAASUVORK5CYII=';

function readFixture(name: string): string {
	return readFileSync(resolve(FIXTURE_DIR, name), 'utf8').trim();
}

function makeDocx(html = readFixture('expected-output.html')): Uint8Array {
	return createWordDocx({
		title: 'Import fidelity',
		html,
	});
}

function base64(bytes: Uint8Array): string {
	return Buffer.from(bytes).toString('base64');
}

describe('Word import server', () => {
	it('converts docx bytes back to semantic HTML for the Paste from Office corpus', async () => {
		const controller = new WordImportController();
		const result = await controller.importDocx({ bytes: makeDocx(), filename: 'mso-list-decimal.docx' });

		expect(result.filename).toBe('mso-list-decimal.docx');
		expect(result.mimeType).toBe('text/html');
		expect(result.html).toMatch(/<ol[\s>]/iu);
		expect(result.html).toContain('First item');
		expect(result.html).toContain('Second item');
		expect(result.html).not.toMatch(/mso-list|MsoListParagraph/iu);
	});

	it('preserves rich document features through Word export/import round-trip', async () => {
		const controller = new WordImportController();
		const bytes = makeDocx(
			`<h1>Title</h1><p>Hello <strong>bold</strong> and <em>italic</em></p>${readFixture(
				'expected-output.html',
			)}<table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table><p><img src="${tinyPng}" alt="Dot"></p>`,
		);
		const result = await controller.importDocx({ bytes });

		expect(result.html).toMatch(/<h1[\s>]/iu);
		expect(result.html).toContain('<strong>bold</strong>');
		expect(result.html).toContain('<em>italic</em>');
		expect(result.html).toMatch(/<ol[\s>]/iu);
		expect(result.html).toMatch(/<table[\s>]/iu);
		expect(result.html).toContain('<img');
		expect(result.html).toContain('Dot');
	});

	it('decodes JSON request bodies and rejects non-docx payloads', () => {
		const bytes = makeDocx();
		expect(decodeWordImportBody({ dataBase64: base64(bytes), filename: 'safe:/name.docx' })).toMatchObject({
			filename: 'safe-name.docx',
		});
		expect(() => decodeWordImportBody({ dataBase64: base64(new Uint8Array([1, 2, 3, 4])) })).toThrow(
			/\.docx zip package/u,
		);
	});

	it('serves imported HTML from JSON and raw Fastify endpoints', async () => {
		const bytes = makeDocx();
		const { app } = createImportFastifyServer();

		try {
			const jsonResponse = await app.inject({
				method: 'POST',
				url: '/import/word',
				payload: { dataBase64: base64(bytes), filename: 'fixture.docx' },
			});
			expect(jsonResponse.statusCode).toBe(200);
			expect(jsonResponse.json()).toMatchObject({ filename: 'fixture.docx', mimeType: 'text/html' });
			expect(jsonResponse.json().html).toContain('First item');

			const rawResponse = await app.inject({
				method: 'POST',
				url: '/word/html',
				headers: { 'content-type': WORD_IMPORT_MIME_TYPE, 'x-filename': 'raw.docx' },
				payload: Buffer.from(bytes),
			});
			expect(rawResponse.statusCode).toBe(200);
			expect(rawResponse.json()).toMatchObject({ filename: 'raw.docx', mimeType: 'text/html' });
			expect(rawResponse.json().html).toContain('Second item');
		} finally {
			await app.close();
		}
	});
});
