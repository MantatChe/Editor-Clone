// SPDX-License-Identifier: MIT

import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
	BoldEditing,
	CodeEditing,
	ItalicEditing,
	ParagraphEditing,
	StrikethroughEditing,
	SubscriptEditing,
	SuperscriptEditing,
	TestEditor,
	UnderlineEditing,
} from './_helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

function normalizeHtml(html: string): string {
	return html.replace(/>\s+</g, '><').trim();
}

/** Nested `<strong>` collapses to a single wrapper on export. */
const COLLAPSES_NESTED_STRONG = new Set(['06-nested-strong.html']);

/** Fixtures using `<b>` or style spans normalize to `<strong>` on export. */
const NORMALIZES_TO_STRONG = new Set([
	'02-b-tag.html',
	'03-style-bold.html',
	'04-style-700.html',
	'08-style-600.html',
	'11-b-and-strong.html',
	'12-style-bolder.html',
]);

/** Nested `<em>` collapses to a single wrapper on export. */
const COLLAPSES_NESTED_EM = new Set(['06-nested-em.html']);

/** Fixtures using `<i>` or style spans normalize to `<em>` on export. */
const NORMALIZES_TO_EM = new Set(['02-i-tag.html', '03-style-italic.html', '10-i-and-em.html']);

/** Mixed bold/italic fixtures normalize to canonical italic-outside nesting. */
const NORMALIZES_TO_EM_STRONG = new Set(['04-mixed-bold-inner.html', '05-mixed-bold-outer.html']);

/** Nested `<u>` collapses to a single wrapper on export. */
const COLLAPSES_NESTED_U = new Set(['04-nested-u.html']);

/** Fixtures using text-decoration spans normalize to `<u>` on export. */
const NORMALIZES_TO_U = new Set(['02-style-underline.html', '03-style-underline-solid.html']);

/** Nested `<s>` collapses to a single wrapper on export. */
const COLLAPSES_NESTED_S = new Set(['04-nested-s.html']);

/** Fixtures using legacy tags or text-decoration spans normalize to `<s>` on export. */
const NORMALIZES_TO_S = new Set([
	'02-style-line-through.html',
	'03-style-line-through-solid.html',
	'09-strike-tag.html',
	'10-del-tag.html',
]);

/** Nested `<code>` collapses to a single wrapper on export. */
const COLLAPSES_NESTED_CODE = new Set(['04-nested-code.html']);

/** Code fixtures containing visual inline wrappers normalize to plain `<code>`. */
const NORMALIZES_TO_CODE = new Set([
	'03-code-with-bold-inner.html',
	'08-bold-code-outer.html',
	'09-code-with-all-visual-styles.html',
]);

/** Nested `<sub>` collapses to a single wrapper on export. */
const COLLAPSES_NESTED_SUB = new Set(['02-nested-sub.html']);

/** Nested `<sup>` collapses to a single wrapper on export. */
const COLLAPSES_NESTED_SUP = new Set(['02-nested-sup.html']);

describe('bold fixtures', () => {
	const fixturesDir = join(__dirname, 'fixtures', 'bold');
	const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));

	for (const file of files) {
		it(`round-trips ${file}`, async () => {
			const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
			const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
			editor.setData(input);
			const output = normalizeHtml(editor.getData());

			if (COLLAPSES_NESTED_STRONG.has(file)) {
				expect(output).toBe('<p><strong>x</strong></p>');
			} else if (NORMALIZES_TO_STRONG.has(file)) {
				expect(output).toContain('<strong>');
				expect(output).not.toContain('<b>');
				expect(output).not.toContain('font-weight');
			} else {
				expect(output).toBe(normalizeHtml(input));
			}

			await editor.destroy();
		});
	}
});

describe('italic fixtures', () => {
	const fixturesDir = join(__dirname, 'fixtures', 'italic');
	const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));

	for (const file of files) {
		it(`round-trips ${file}`, async () => {
			const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
			const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ItalicEditing]);
			editor.setData(input);
			const output = normalizeHtml(editor.getData());

			if (COLLAPSES_NESTED_EM.has(file)) {
				expect(output).toBe('<p><em>x</em></p>');
			} else if (NORMALIZES_TO_EM_STRONG.has(file)) {
				expect(output).toBe('<p><em><strong>x</strong></em></p>');
			} else if (NORMALIZES_TO_EM.has(file)) {
				expect(output).toContain('<em>');
				expect(output).not.toContain('<i>');
				expect(output).not.toContain('font-style');
			} else {
				expect(output).toBe(normalizeHtml(input));
			}

			await editor.destroy();
		});
	}
});

describe('underline fixtures', () => {
	const fixturesDir = join(__dirname, 'fixtures', 'underline');
	const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));

	for (const file of files) {
		it(`round-trips ${file}`, async () => {
			const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
			const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, UnderlineEditing]);
			editor.setData(input);
			const output = normalizeHtml(editor.getData());

			if (COLLAPSES_NESTED_U.has(file)) {
				expect(output).toBe('<p><u>x</u></p>');
			} else if (NORMALIZES_TO_U.has(file)) {
				expect(output).toContain('<u>');
				expect(output).not.toContain('text-decoration');
			} else {
				expect(output).toBe(normalizeHtml(input));
			}

			await editor.destroy();
		});
	}
});

describe('strikethrough fixtures', () => {
	const fixturesDir = join(__dirname, 'fixtures', 'strikethrough');
	const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));

	for (const file of files) {
		it(`round-trips ${file}`, async () => {
			const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
			const editor = await TestEditor.create({}, [
				ParagraphEditing,
				BoldEditing,
				UnderlineEditing,
				StrikethroughEditing,
			]);
			editor.setData(input);
			const output = normalizeHtml(editor.getData());

			if (COLLAPSES_NESTED_S.has(file)) {
				expect(output).toBe('<p><s>x</s></p>');
			} else if (NORMALIZES_TO_S.has(file)) {
				expect(output).toContain('<s>');
				expect(output).not.toContain('<strike>');
				expect(output).not.toContain('<del>');
				expect(output).not.toContain('text-decoration');
			} else {
				expect(output).toBe(normalizeHtml(input));
			}

			await editor.destroy();
		});
	}
});

describe('code fixtures', () => {
	const fixturesDir = join(__dirname, 'fixtures', 'code');
	const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));

	for (const file of files) {
		it(`round-trips ${file}`, async () => {
			const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
			const editor = await TestEditor.create({}, [
				ParagraphEditing,
				BoldEditing,
				ItalicEditing,
				UnderlineEditing,
				StrikethroughEditing,
				CodeEditing,
			]);
			editor.setData(input);
			const output = normalizeHtml(editor.getData());

			if (COLLAPSES_NESTED_CODE.has(file)) {
				expect(output).toBe('<p><code>x</code></p>');
			} else if (NORMALIZES_TO_CODE.has(file)) {
				expect(output).toContain('<code>');
				expect(output).not.toContain('<strong>');
				expect(output).not.toContain('<em>');
				expect(output).not.toContain('<u>');
				expect(output).not.toContain('<s>');
			} else {
				expect(output).toBe(normalizeHtml(input));
			}

			await editor.destroy();
		});
	}
});

describe('subscript fixtures', () => {
	const fixturesDir = join(__dirname, 'fixtures', 'subscript');
	const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));

	for (const file of files) {
		it(`round-trips ${file}`, async () => {
			const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
			const editor = await TestEditor.create({}, [
				ParagraphEditing,
				BoldEditing,
				SubscriptEditing,
				SuperscriptEditing,
			]);
			editor.setData(input);
			const output = normalizeHtml(editor.getData());

			if (COLLAPSES_NESTED_SUB.has(file)) {
				expect(output).toBe('<p><sub>x</sub></p>');
			} else {
				expect(output).toBe(normalizeHtml(input));
			}

			await editor.destroy();
		});
	}
});

describe('superscript fixtures', () => {
	const fixturesDir = join(__dirname, 'fixtures', 'superscript');
	const files = readdirSync(fixturesDir).filter(name => name.endsWith('.html'));

	for (const file of files) {
		it(`round-trips ${file}`, async () => {
			const input = readFileSync(join(fixturesDir, file), 'utf8').trim();
			const editor = await TestEditor.create({}, [
				ParagraphEditing,
				BoldEditing,
				SubscriptEditing,
				SuperscriptEditing,
			]);
			editor.setData(input);
			const output = normalizeHtml(editor.getData());

			if (COLLAPSES_NESTED_SUP.has(file)) {
				expect(output).toBe('<p><sup>x</sup></p>');
			} else {
				expect(output).toBe(normalizeHtml(input));
			}

			await editor.destroy();
		});
	}
});
