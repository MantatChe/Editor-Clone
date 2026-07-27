// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { MENTION_ATTRIBUTE, MentionEditing } from '../src/index.js';
import { Paragraph, TestEditor, Typing } from './_helpers.js';

describe('reverse row 20010 / reference-editor#20010', () => {
	it('keeps the model stable when the same mention HTML is upcast repeatedly', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		const html =
			'<p>Hi <span class="mention" data-mention-id="u2" data-mention-name="Bob" data-mention-marker="@">@Bob</span></p>';
		editor.setData(html);
		const first = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChildAtOffset(3) as model.Element;
		const firstValue = first.getAttribute(MENTION_ATTRIBUTE);

		editor.setData(html);
		const second = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChildAtOffset(
			3,
		) as model.Element;
		expect(second.getAttribute(MENTION_ATTRIBUTE)).toEqual(firstValue);
		expect(editor.getData()).toContain('data-mention-id="u2"');
		await editor.destroy();
	});
});
