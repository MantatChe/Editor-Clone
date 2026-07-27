// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { List } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 28883 / tinymce#7489', () => {
	it('does not turn preceding nested div wrappers into a list item', async () => {
		const editor = await TestEditor.create(
			{ generalHtmlSupport: { allow: [{ name: 'div', attributes: true, classes: true, styles: true }] } },
			[Paragraph, List, GeneralHtmlSupport],
		);
		editor.setData('<div><div>something</div></div><ol><li>Outer</li></ol>');
		const data = editor.getData();
		expect(data).toContain('<div><div>something</div></div>');
		expect(data).toContain('<ol><li>Outer</li></ol>');
		expect(data).not.toContain('<li><div>');
		await editor.destroy();
	});
});
