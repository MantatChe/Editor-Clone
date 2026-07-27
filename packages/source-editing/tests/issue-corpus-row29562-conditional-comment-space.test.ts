import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('issue corpus row 29562 / tinymce#9250', () => {
	let container: HTMLDivElement | null = null;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		container?.remove();
		editor = null;
		container = null;
	});

	it('preserves conditional IE comments without inserting a space after the opener', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, SourceEditing],
			toolbar: { items: ['sourceEditing'] },
			initialData: '<p>Before</p>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		const textarea = editor.ui.view.element?.querySelector<HTMLTextAreaElement>(
			'textarea[data-editor-clone-source-editing="true"]',
		)!;
		textarea.value = '<!--[if mso | IE]><![endif]-->';
		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		expect(textarea.value).toBe('<!--[if mso | IE]><![endif]-->');
	});
});
