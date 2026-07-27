// SPDX-License-Identifier: MIT

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BoldEditing, ColorEditing, ParagraphEditing, TestEditor } from './_helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function normalizeHtml(html: string): string {
	return html.replace(/>\s+</g, '><').trim();
}

describe('color fixtures', () => {
	for (const group of ['font-color', 'font-background-color']) {
		const fixturesDir = join(__dirname, 'fixtures', group);
		const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));
		for (const file of files) {
			it(`round-trips ${group}/${file}`, async () => {
				const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
				const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ColorEditing]);
				editor.setData(input);
				expect(normalizeHtml(editor.getData())).toBe(normalizeHtml(input));
				await editor.destroy();
			});
		}
	}
});
