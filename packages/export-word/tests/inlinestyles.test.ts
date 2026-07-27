// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { inlineStyles, parseCssRules, parseStyleAttribute } from '../src/index.js';

describe('inlineStyles', () => {
	it('inlines embedded and external stylesheet rules into matching elements', () => {
		const html = `
<style>
.article p, .lead { color: #123456; margin: 0; }
.article strong { font-weight: 700; }
</style>
<div class="article"><p class="lead">Hello <strong>world</strong></p></div>`;

		const result = inlineStyles(html, { styleSheets: '.article { font-family: Arial; }' });

		expect(result).not.toContain('<style>');
		expect(result).toContain('<div class="article" style="font-family: Arial;">');
		expect(result).toContain('<p class="lead" style="color: #123456; margin: 0;">');
		expect(result).toContain('<strong style="font-weight: 700;">world</strong>');
	});

	it('respects cascade order, selector specificity, important declarations, and existing inline styles', () => {
		const result = inlineStyles('<p id="intro" class="lead" style="color: green; line-height: 1.2;">Hello</p>', {
			styleSheets: [
				'p { color: red; font-size: 12px; }',
				'.lead { font-size: 14px; line-height: 1.5 !important; }',
				'#intro { color: blue !important; }',
			],
		});

		expect(result).toBe(
			'<p id="intro" class="lead" style="color: blue !important; line-height: 1.5 !important; font-size: 14px;">Hello</p>',
		);
	});

	it('can replace existing inline styles and flatten conditional at-rules when requested', () => {
		const result = inlineStyles('<p class="lead" style="color: green;">Hello</p>', {
			preserveExistingInlineStyles: false,
			inlineConditionalRules: true,
			styleSheets: '@media screen { .lead { color: purple; } }',
		});

		expect(result).toBe('<p class="lead" style="color: purple;">Hello</p>');
	});

	it('serializes full HTML documents without losing document structure', () => {
		const result = inlineStyles(
			'<!doctype html><html><head><style>p{color:red}</style></head><body><p>x</p></body></html>',
		);

		expect(result).toMatch(/^<!DOCTYPE html><html>/u);
		expect(result).toContain('<head></head>');
		expect(result).toContain('<body><p style="color: red;">x</p></body>');
	});

	it('parses declarations without splitting URLs or selector lists at nested separators', () => {
		expect(parseStyleAttribute('background: url("a;b:c.png"); color: red !important;')).toEqual([
			{ property: 'background', value: 'url("a;b:c.png")', important: false },
			{ property: 'color', value: 'red', important: true },
		]);
		expect(parseCssRules('a[href="x,y"], .button { color: red; }', { inlineConditionalRules: false })).toEqual([
			{
				selector: 'a[href="x,y"]',
				declarations: [{ property: 'color', value: 'red', important: false }],
				order: 0,
			},
			{ selector: '.button', declarations: [{ property: 'color', value: 'red', important: false }], order: 1 },
		]);
	});
});
