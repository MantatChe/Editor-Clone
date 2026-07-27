// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Heading } from '@editor-clone/heading';
import { Paragraph } from '@editor-clone/paragraph';
import {
	PLACEHOLDER_EMPTY_ATTRIBUTE,
	PLACEHOLDER_VIEW_ATTRIBUTE,
	Placeholder,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function firstBlock(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

describe('reverse row 22915 / slab/quill#4122 empty heading placeholder', () => {
	it('keeps the default placeholder visible after an empty paragraph is changed to a heading', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p></p>', placeholder: 'Compose module content' },
			[Paragraph, Heading, Placeholder],
		);
		const paragraph = firstBlock(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('heading', { value: 'heading2' });

		const heading = firstBlock(editor);
		const viewHeading = editor.editing.mapper.toViewElement(heading)!;
		expect(heading.name).toBe('heading2');
		expect(editor.getData()).toBe('<h2></h2>');
		expect(viewHeading.getAttribute(PLACEHOLDER_VIEW_ATTRIBUTE)).toBe('Compose module content');
		expect(viewHeading.getAttribute(PLACEHOLDER_EMPTY_ATTRIBUTE)).toBe('true');
		await editor.destroy();
	});
});
