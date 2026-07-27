// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 19005', () => {
	it('relays model data changes through the editor instance for framework bindings', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>before</p>');
		const events: unknown[] = [];
		editor.on('change:data', (_info, payload) => events.push(payload));

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.insertText(' after', paragraph, 'end'));

		expect(events).toHaveLength(1);
		expect(editor.getData()).toBe('<p>before after</p>');
		await editor.destroy();
	});
});
