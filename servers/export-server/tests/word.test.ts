// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { WordExportController, WORD_DOCX_MIME_TYPE, createExportFastifyServer, createWordDocx } from '../src/index.js';

const tinyPng =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMB/azX7ZkAAAAASUVORK5CYII=';

function readStoredZip(bytes: Uint8Array): Map<string, Uint8Array> {
	const data = Buffer.from(bytes);
	const entries = new Map<string, Uint8Array>();
	let offset = 0;
	while (offset + 30 <= data.length && data.readUInt32LE(offset) === 0x04034b50) {
		const method = data.readUInt16LE(offset + 8);
		const size = data.readUInt32LE(offset + 18);
		const nameLength = data.readUInt16LE(offset + 26);
		const extraLength = data.readUInt16LE(offset + 28);
		const name = data.subarray(offset + 30, offset + 30 + nameLength).toString('utf8');
		const start = offset + 30 + nameLength + extraLength;
		if (method !== 0) throw new Error(`Unsupported zip method ${method}`);
		entries.set(name, data.subarray(start, start + size));
		offset = start + size;
	}
	return entries;
}

function text(entries: Map<string, Uint8Array>, path: string): string {
	const entry = entries.get(path);
	if (!entry) throw new Error(`Missing ${path}`);
	return Buffer.from(entry).toString('utf8');
}

describe('Word export server', () => {
	it('generates a docx package covering bold, italic, lists, tables, and images', () => {
		const bytes = createWordDocx({
			title: 'Fidelity',
			html: `<h1>Title</h1><p>Hello <strong>bold</strong> and <em>italic</em></p><ul><li>Bullet</li></ul><ol><li>Number</li></ol><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table><p><img src="${tinyPng}" alt="Dot"></p>`,
		});

		const entries = readStoredZip(bytes);
		const documentXml = text(entries, 'word/document.xml');
		const numberingXml = text(entries, 'word/numbering.xml');
		const relsXml = text(entries, 'word/_rels/document.xml.rels');

		expect(text(entries, '[Content_Types].xml')).toContain('word/document.xml');
		expect(documentXml).toContain('<w:b/>');
		expect(documentXml).toContain('<w:i/>');
		expect(documentXml).toContain('<w:numPr>');
		expect(documentXml).toContain('<w:tbl>');
		expect(documentXml).toContain('<a:blip r:embed="rId');
		expect(numberingXml).toContain('w:numFmt w:val="bullet"');
		expect(numberingXml).toContain('w:numFmt w:val="decimal"');
		expect(relsXml).toContain('relationships/image');
		expect(entries.has('word/media/image1.png')).toBe(true);
	});

	it('normalizes request bodies and filenames through the controller', () => {
		const controller = new WordExportController();
		const result = controller.exportDocx({ html: '<p>Hi</p>', filename: 'Unsafe:/ name.docx' });

		expect(result.mimeType).toBe(WORD_DOCX_MIME_TYPE);
		expect(result.filename).toBe('Unsafe- name.docx');
		expect(result.bytes.byteLength).toBeGreaterThan(1000);
	});

	it('serves docx bytes from the fastify endpoint', async () => {
		const { app } = createExportFastifyServer();
		const response = await app.inject({
			method: 'POST',
			url: '/word/docx',
			payload: { html: '<p>Hello <strong>world</strong></p>', filename: 'hello' },
		});

		expect(response.statusCode).toBe(200);
		expect(response.headers['content-type']).toContain(WORD_DOCX_MIME_TYPE);
		expect(response.headers['content-disposition']).toContain('hello.docx');
		expect(Buffer.from(response.rawPayload).readUInt32LE(0)).toBe(0x04034b50);
		await app.close();
	});
});
