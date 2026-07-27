// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { HeadingUI } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('Heading UI', () => {
	it('row 5680 labels the paragraph/heading dropdown as text style instead of only Heading', async () => {
		const editor = await TestEditor.create({}, [HeadingUI]);
		const dropdown = editor.ui.componentFactory.create('heading');
		dropdown.render();

		const select = dropdown.element?.querySelector<HTMLSelectElement>('select');
		expect(select?.getAttribute('aria-label')).toBe('Text style');
		expect(select?.getAttribute('aria-label')).not.toBe('Heading');
		await editor.destroy();
	});

	it('keeps the dropdown value synchronized with the selected block type', async () => {
		const editor = await TestEditor.create({}, [HeadingUI]);
		editor.setData('<h2>Title</h2><p>Body</p>');
		const root = editor.model.getRoot('main')!;
		const heading = root.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(heading, 0)));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const dropdown = editor.ui.componentFactory.create('heading');
		dropdown.render();
		expect(dropdown.element?.querySelector<HTMLSelectElement>('select')?.value).toBe('heading2');
		await editor.destroy();
	});
});
