// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
	P20_KEYBOARD_MATRIX,
	auditEditorAccessibility,
	formatKeyboardMatrixMarkdown,
	keyboardMatrixForSurface,
} from '../src/index.js';

describe('P20-S06 accessibility audit', () => {
	it('accepts labelled controls with toolbar roving tabindex', () => {
		document.body.innerHTML = `
			<div role="toolbar" aria-label="Editor toolbar" aria-orientation="horizontal">
				<button type="button" aria-label="Bold" tabindex="0">B</button>
				<select aria-label="Heading" tabindex="-1"><option>Paragraph</option></select>
				<button type="button" aria-label="Italic" tabindex="-1">I</button>
			</div>
		`;

		const result = auditEditorAccessibility(document.body);
		expect(result.issues).toEqual([]);
		expect(result.ok).toBe(true);
	});

	it('reports unnamed controls and missing toolbar roving state', () => {
		document.body.innerHTML = `
			<div role="toolbar" aria-label="Broken toolbar" aria-orientation="horizontal">
				<button type="button"></button>
				<button type="button" aria-label="Second"></button>
			</div>
		`;

		const result = auditEditorAccessibility(document.body);
		expect(result.ok).toBe(false);
		expect(result.issues.map(issue => issue.code)).toEqual(
			expect.arrayContaining([
				'control-name-missing',
				'toolbar-roving-active-count',
				'toolbar-roving-tabindex-missing',
			]),
		);
	});
});

describe('P20-S06 keyboard matrix', () => {
	it('documents all P20 command surfaces', () => {
		const surfaces = new Set(P20_KEYBOARD_MATRIX.map(entry => entry.surface));

		expect(surfaces).toEqual(
			new Set([
				'editor-toolbar',
				'floating-toolbar',
				'block-toolbar',
				'contextual-toolbar',
				'command-palette',
				'dialogs-and-forms',
				'editable-content',
			]),
		);
		expect(keyboardMatrixForSurface('command-palette')[0]?.shortcut).toContain('Ctrl+K');
	});

	it('row 14367 / reference-editor#16223: documents Tab and Shift+Tab navigation outside editor dialogs', () => {
		const dialogs = keyboardMatrixForSurface('dialogs-and-forms')[0]!;

		expect(dialogs.shortcut).toContain('Tab');
		expect(dialogs.shortcut).toContain('Shift+Tab');
		expect(`${dialogs.action} ${dialogs.expectedFocus} ${dialogs.exit}`).toContain('element outside the editor');
	});

	it('formats the matrix as a stable markdown table', () => {
		const markdown = formatKeyboardMatrixMarkdown(keyboardMatrixForSurface('floating-toolbar'));

		expect(markdown).toContain('| Phase | Slice | Surface | Shortcut | Expected focus | Exit |');
		expect(markdown).toContain('Alt+F10');
		expect(markdown).toContain('floating-toolbar');
	});
});
