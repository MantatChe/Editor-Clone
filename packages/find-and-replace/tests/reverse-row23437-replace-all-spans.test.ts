// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { FindAndReplaceEditing } from '../src/index.js';
import { TestEditor } from './_helpers.js';

async function flush(): Promise<void> {
	await new Promise<void>(resolve => queueMicrotask(resolve));
}

describe('reverse row 23437 / tinymce#653', () => {
	it('replaceAll preserves span wrappers/classes while replacing text inside them', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'span', classes: true, attributes: true, styles: true }],
				},
			},
			[Paragraph, GeneralHtmlSupport, FindAndReplaceEditing],
		);
		editor.setData(
			'<p>fds<span class="blob">aasdfasdf</span>fdsa</p>' +
				'<p>fdsaasfdsa</p>' +
				'<p>fdsa<span class="blub">asdfasdf</span>asdf</p>' +
				'<p>fdsablobfdsa</p>',
		);

		editor.execute('find', { query: 'asdf', matchCase: true });
		editor.execute('replaceAll', { query: 'asdf', matchCase: true, replacement: '!' });
		await flush();

		const data = editor.getData();
		expect(data).toContain('<span class="blob">a!!</span>');
		expect(data).toContain('<span class="blub">!!</span>!');
		expect(data).toContain('<p>fdsaasfdsa</p>');
		expect(data).toContain('<p>fdsablobfdsa</p>');
		expect(data).not.toContain('<p>fds!</p>');
		await editor.destroy();
	});
});
