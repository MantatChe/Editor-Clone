// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { MENTION_COMMAND } from '../src/index.js';
import { Paragraph, TestEditor, Typing, MentionEditing } from './_helpers.js';

function dispatchComposition(
	target: { fire(event: string, data: CompositionEvent): void },
	type: 'compositionstart' | 'compositionend',
	data = '',
): void {
		const event = new CompositionEvent(type, { data, bubbles: true, cancelable: true });
		if (event.data !== data) Object.defineProperty(event, 'data', { value: data, configurable: true });
		target.fire(type, event);
}

describe('issue corpus row 8119 / reference-editor#6700', () => {
	it('does not insert the first IME Latin keystroke before the composed text after a mention', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p></p>' },
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.execute(MENTION_COMMAND, { marker: '@', mention: { id: 'tanaka', name: 'Tanaka' } });

		editor.editing.view._setComposing(true);
		dispatchComposition(editor.editing.view, 'compositionstart');
		const composing = new InputEvent('beforeinput', {
			inputType: 'insertCompositionText',
			data: 't',
			bubbles: true,
			cancelable: true,
		});
		editor.editing.view.fire('beforeinput', composing);
		dispatchComposition(editor.editing.view, 'compositionend', '田中');
		editor.editing.view._setComposing(false);

		expect(editor.getData()).toContain('>田中</p>');
		expect(editor.getData()).not.toContain('>t田中</p>');
		await editor.destroy();
	});
});
