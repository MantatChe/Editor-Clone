// SPDX-License-Identifier: MIT

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ParagraphEditing, TestEditor } from './_helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixturesDir = join(__dirname, 'fixtures');

function normalizeHtml(html: string): string {
	return html.replace(/>\s+</g, '><').trim();
}

const FALLBACK_TO_PARAGRAPH = new Set([
	'06-div-fallback.html',
	'07-section-fallback.html',
	'08-article-fallback.html',
	'09-aside-fallback.html',
	'10-header-fallback.html',
]);

describe('paragraph fixtures', () => {
	const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));

	for (const file of files) {
		it(`round-trips ${file}`, async () => {
			const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
			const editor = await TestEditor.create({}, [ParagraphEditing]);
			editor.setData(input);
			const output = normalizeHtml(editor.getData());

			if (FALLBACK_TO_PARAGRAPH.has(file)) {
				const text = input.replace(/<[^>]+>/g, '').trim();
				expect(output).toBe(`<p>${text}</p>`);
			} else {
				expect(output).toBe(normalizeHtml(input));
			}

			await editor.destroy();
		});
	}
});
