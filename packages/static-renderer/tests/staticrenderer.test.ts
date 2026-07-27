// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { HeadlessEditor } from '@editor-clone/headless-editor';
import { renderEditorHtml, renderHtml } from '../src/index.js';

describe('static renderer', () => {
	it('renders deterministic sanitized HTML from source data without mounting an editable', async () => {
		const first = await renderHtml('<p><strong>Hello</strong> static</p>');
		const second = await renderHtml('<p><strong>Hello</strong> static</p>');

		expect(first).toBe('<p><strong>Hello</strong> static</p>');
		expect(second).toBe(first);
	});

	it('renders an existing headless editor without requiring Classic UI', async () => {
		const editor = await HeadlessEditor.create('<p>Server <strong>side</strong></p>');

		expect(renderEditorHtml(editor)).toBe('<p>Server <strong>side</strong></p>');
		expect('ui' in editor).toBe(false);

		await editor.destroy();
	});

	it('destroys internally-created editors after one-shot rendering', async () => {
		let destroyed = false;
		const html = await renderHtml('<p>cleanup</p>', {
			onEditorCreated(editor) {
				editor.on('destroy', () => {
					destroyed = true;
				});
			},
		});

		expect(html).toBe('<p>cleanup</p>');
		expect(destroyed).toBe(true);
	});
});

describe('static renderer virtual windows', () => {
	it('renders only the requested large-document window with spacers', async () => {
		const html = Array.from({ length: 2_000 }, (_, index) => `<p>Line ${index} ${'字'.repeat(50)}</p>`).join('');
		const { renderVirtualHtml } = await import('../src/index.js');
		const result = await renderVirtualHtml(html, { startBlock: 1_200, blockCount: 25, estimatedBlockHeight: 32 });

		expect(result.totalBlocks).toBe(2_000);
		expect(result.startBlock).toBe(1_200);
		expect(result.renderedBlocks).toBe(25);
		expect(result.beforeSpacerHeight).toBe(38_400);
		expect(result.afterSpacerHeight).toBe(24_800);
		expect(result.html).toContain('data-editor-clone-virtual-document="true"');
		expect(result.html).toContain('Line 1200');
		expect(result.html).toContain('Line 1224');
		expect(result.html).not.toContain('Line 1199');
		expect(result.html).not.toContain('Line 1225');
	});
});
