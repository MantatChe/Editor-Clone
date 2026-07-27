// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { List } from '../../list/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('reverse row 20067 / reference-editor#20067', () => {
	let editor: ClassicEditor | null = null;
	let host: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		host?.remove();
		host = null;
	});

	it('keeps a definition list nested in the original list item', async () => {
		host = document.createElement('div');
		document.body.append(host);
		editor = await ClassicEditor.create(host, {
			plugins: [Paragraph, List, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: [SOURCE_EDITING_COMMAND] },
			generalHtmlSupport: { allow: [{ name: /^(?:dl|dt|dd)$/u }] },
			initialData:
				'<ol><li><p><strong>Definitions</strong></p><p>For the purposes of these conditions:</p>' +
				'<dl><dt>Title</dt><dd>Definition</dd></dl></li><li>Second item</li></ol>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		const data = editor.getData();
		const list = data.match(/<ol\b[\s\S]*?<\/ol>/g) ?? [];
		expect(list).toHaveLength(1);
		expect(data).toContain('<dl><dt>Title</dt><dd>Definition</dd></dl>');
		expect(data).not.toMatch(/<\/li>\s*<\/ol>\s*<dl>/);
		expect(data).not.toContain('<dt><p>');
		expect(data).not.toContain('<dd><p>');
	});
});
