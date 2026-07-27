// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../../clipboard/src/index.js';
import { GeneralHtmlSupport } from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, GeneralHtmlSupport, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function htmlPaste(html: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('reverse row 29748 / tinymce#9727 configurable content filtering', () => {
	it('removes protected newline matches from initial data and HTML paste', async () => {
		const editor = await TestEditor.create({
			protect: [/\n/g],
			initialData: '<p>Initial one\nInitial two</p>',
		});
		try {
			expect(editor.getData()).toBe('<p>Initial oneInitial two</p>');

			editor.editing.view.fire('paste', htmlPaste('<p>Paste one\nPaste two</p>'));
			expect(editor.getData()).toBe('<p>Initial oneInitial twoPaste one Paste two</p>');
		} finally {
			await editor.destroy();
		}
	});

	it('supports explicit remove/replace rules without changing trusted GHS protect semantics', async () => {
		const editor = await TestEditor.create({
			generalHtmlSupport: {
				protect: [/<\?server[\s\S]*?\?>/g],
				contentFilter: {
					remove: [/\r?\n/g],
					replace: [{ pattern: /\{\{secret\}\}/g, replacement: '[redacted]' }],
				},
			},
			initialData: '<p>A\n{{secret}}B</p><?server keep("\n") ?>',
		});
		try {
			expect(editor.getData()).toBe('<p>A[redacted]B</p><?server keep("") ?>');
		} finally {
			await editor.destroy();
		}
	});
});
