// SPDX-License-Identifier: MIT

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { HorizontalLineEditing, TestEditor } from './_helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function normalizeHtml(html: string): string {
	return html.replace(/>\s+</g, '><').trim();
}

describe('horizontal line fixtures', () => {
	const fixturesDir = join(__dirname, 'fixtures', 'horizontal-lines');
	const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));

	for (const file of files) {
		it(`round-trips ${file}`, async () => {
			const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
			const editor = await TestEditor.create({}, [ParagraphEditing, HorizontalLineEditing]);
			editor.setData(input);
			expect(normalizeHtml(editor.getData())).toBe(normalizeHtml(input));
			await editor.destroy();
		});
	}
});
