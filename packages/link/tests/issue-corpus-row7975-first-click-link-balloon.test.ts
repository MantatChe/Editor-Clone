// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { LinkEditing, LinkUI } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus global row 7975 / reference-editor#6559', () => {
	it('opens the link balloon on the first direct click after editor load', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, LinkUI]);
		editor.setData('<p><a href="https://example.com">first link</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		const target = document.createElement('a');
		target.href = 'https://example.com';
		target.setAttribute('href', 'https://example.com');
		const event = new MouseEvent('click', { bubbles: true, cancelable: true });
		Object.defineProperty(event, 'target', { value: target });
		editor.editing.view.fire('click', event);

		expect(event.defaultPrevented).toBe(true);
		expect((editor.plugins.get('LinkUI') as LinkUI).formView.isOpen()).toBe(true);
		await editor.destroy();
	});
});
