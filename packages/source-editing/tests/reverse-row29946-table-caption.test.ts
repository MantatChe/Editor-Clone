// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../../table/src/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('reverse row 29946 / tinymce#10348 caption source round-trip', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('preserves a manually entered table caption when switching from source back to visual mode', async () => {
		container = document.createElement('div');
		document.body.append(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Table, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			initialData: '<p>Before</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = editor.ui.view.element?.querySelector<HTMLTextAreaElement>(
			'textarea[data-editor-clone-source-editing="true"]',
		);
		expect(textarea).not.toBeNull();
		textarea!.value =
			'<table><caption>Quarterly results</caption><tr><td><p>Revenue</p></td></tr></table>';
		textarea!.dispatchEvent(new Event('input', { bubbles: true }));
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(editor.getData()).toBe(
			'<table><caption>Quarterly results</caption><tr><td><p>Revenue</p></td></tr></table>',
		);
	});
});
