// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import {
	PLACEHOLDER_VIEW_ATTRIBUTE,
	Placeholder,
	PlaceholderEditing,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 29994 / tinymce#10570 dynamic placeholder', () => {
	it('updates the visible placeholder at runtime without recreating the editor', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p></p>', placeholder: 'Initial placeholder' },
			[Paragraph, Placeholder],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewParagraph = editor.editing.mapper.toViewElement(paragraph)!;

		expect(viewParagraph.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Initial placeholder');

		editor.plugins.get(PlaceholderEditing).setPlaceholder('Updated placeholder');

		expect(viewParagraph.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Updated placeholder');
		expect(viewParagraph.getAttribute('aria-placeholder')).toBe('Updated placeholder');
		expect(editor.getData()).toBe('<p></p>');
		await editor.destroy();
	});

	it('can disable and re-enable placeholders dynamically', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p></p>', placeholder: 'Initial placeholder' },
			[Paragraph, Placeholder],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewParagraph = editor.editing.mapper.toViewElement(paragraph)!;
		const editing = editor.plugins.get(PlaceholderEditing);

		editing.setPlaceholder(false);
		expect(viewParagraph.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBeUndefined();

		editing.setPlaceholder({ text: 'Restored', elements: ['paragraph'] });
		expect(viewParagraph.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Restored');
		await editor.destroy();
	});
});
