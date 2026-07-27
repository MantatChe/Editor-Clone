// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('reverse exact repro row 29840: disable HTML auto-format in source mode', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
	});

	async function createEditor(preserveInvalidHtml: boolean): Promise<ClassicEditor> {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, SourceEditing],
			toolbar: { items: [SOURCE_EDITING_COMMAND] },
			initialData: '<p>Start</p>',
			sourceEditing: { preserveInvalidHtml },
		});
		return editor;
	}

	function sourceTextarea(instance: ClassicEditor): HTMLTextAreaElement {
		return instance.ui.view.element!.querySelector<HTMLTextAreaElement>(
			'textarea[data-editor-clone-source-editing="true"]',
		)!;
	}

	it('preserves sanitized but unclosed source exactly across source → WYSIWYG → save', async () => {
		const instance = await createEditor(true);
		const invalidSource = '<p class="open">Unclosed source';

		instance.execute(SOURCE_EDITING_COMMAND);
		const textarea = sourceTextarea(instance);
		textarea.value = invalidSource;
		textarea.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
		instance.execute(SOURCE_EDITING_COMMAND);

		expect(instance.getData()).toBe(invalidSource);
		expect(instance.data.get()).toBe('<p>Unclosed source</p>');

		instance.execute(SOURCE_EDITING_COMMAND);
		expect(sourceTextarea(instance).value).toBe(invalidSource);
		instance.execute(SOURCE_EDITING_COMMAND);
		expect(instance.getData()).toBe(invalidSource);
	});

	it('invalidates the preserved source after a WYSIWYG/model data change', async () => {
		const instance = await createEditor(true);

		instance.execute(SOURCE_EDITING_COMMAND);
		sourceTextarea(instance).value = '<p>Unclosed';
		instance.execute(SOURCE_EDITING_COMMAND);
		expect(instance.getData()).toBe('<p>Unclosed');

		instance.setData('<p>Visual replacement</p>');
		expect(instance.getData()).toBe('<p>Visual replacement</p>');
	});

	it('keeps standards-normalizing behavior as the explicit default', async () => {
		const instance = await createEditor(false);

		instance.execute(SOURCE_EDITING_COMMAND);
		sourceTextarea(instance).value = '<p>Unclosed';
		instance.execute(SOURCE_EDITING_COMMAND);

		expect(instance.getData()).toBe('<p>Unclosed</p>');
	});
});
