// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	applyDocumentTitleToHtml,
	extractDocumentTitleFromHtml,
	isFullPageTitleData,
	normalizeDocumentTitle,
} from '../src/index.js';

describe('document title utilities', () => {
	it('normalizes and decodes title text', () => {
		expect(normalizeDocumentTitle('  Hello\n world  ')).toBe('Hello world');
		expect(
			extractDocumentTitleFromHtml('<!doctype html><html><head><title>Alpha &amp; Beta</title></head></html>'),
		).toBe('Alpha & Beta');
	});

	it('replaces, inserts, and removes full-page title tags', () => {
		expect(
			applyDocumentTitleToHtml('<html><head><title>Old</title></head><body><p>x</p></body></html>', 'New'),
		).toContain('<title>New</title>');
		expect(applyDocumentTitleToHtml('<html><head></head><body><p>x</p></body></html>', 'A < B')).toContain(
			'<title>A &lt; B</title>',
		);
		expect(
			applyDocumentTitleToHtml('<html><head><title>Old</title></head><body><p>x</p></body></html>', null),
		).not.toContain('<title>');
	});

	it('does not inject title metadata into editable fragments', () => {
		expect(isFullPageTitleData('<p>Fragment</p>')).toBe(false);
		expect(applyDocumentTitleToHtml('<p>Fragment</p>', 'Title')).toBe('<p>Fragment</p>');
	});
});
