// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard, applyClipboardCharacterFilter } from '../src/index.js';

class TestEditor extends Editor {
	static async create(config: EditorCreateConfig): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap([Paragraph, Clipboard]);
		return editor;
	}
}

function pasteEvent(html: string, text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => {
				if (type === 'text/html') return html;
				if (type === 'text/plain') return text;
				return '';
			},
		},
	} as unknown as ClipboardEvent;
}

describe('row 29870 / tinymce#10062: pasted character policy', () => {
	let editor: TestEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
	});

	it('supports paste_as_text and compatibility-normalizes mathematical alphabet characters', async () => {
		editor = await TestEditor.create({
			initialData: '<p></p>',
			paste_as_text: true,
			clipboard: {
				characterFilter: true,
			},
		});
		const event = pasteEvent(
			'<p><strong>𝓦𝓮𝓲𝓻𝓭 𝕋𝕖𝕩𝕥</strong></p>',
			'𝓦𝓮𝓲𝓻𝓭 𝕋𝕖𝕩𝕥',
		);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>Weird Text</p>');
	});

	it('removes configured code-point ranges before invoking a custom final transform', async () => {
		editor = await TestEditor.create({
			initialData: '<p></p>',
			clipboard: {
				characterFilter: {
					normalization: 'none',
					blockedRanges: [[0x200b, 0x200f]],
					transform: (value: string) => value.replace('draft', 'approved'),
				},
			},
		});
		const event = pasteEvent('', 'draft\u200b text');

		editor.editing.view.fire('paste', event);

		expect(editor.getData()).toBe('<p>approved text</p>');
	});

	it('filters HTML text nodes without mutating attributes or intentional code samples', () => {
		const filtered = applyClipboardCharacterFilter(
			'<p data-token="𝕋">𝓦<code>𝕋</code></p>',
			'html',
			true,
		);

		expect(filtered).toBe('<p data-token="𝕋">W<code>𝕋</code></p>');
	});
});
