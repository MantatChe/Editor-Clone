// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LINK_TARGET } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 8237 / reference-editor#7242', () => {
	it('preserves a custom target attribute on the first and subsequent anchors', async () => {
		const editor = await TestEditor.create({ link: { decorators: {} } });
		editor.setData(
			'<p><a href="https://one.example" target="_blank">First</a> <a href="https://two.example" target="_blank">Second</a></p>',
		);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const linkedText = [...paragraph.getChildren()].filter(
			(child): child is model.Text => child instanceof model.Text && child.hasAttribute(LINK_TARGET),
		);
		expect(linkedText).toHaveLength(2);
		expect(linkedText.every(text => text.getAttribute(LINK_TARGET) === '_blank')).toBe(true);
		expect(editor.getData()).toContain('target="_blank"');
		await editor.destroy();
	});
});
