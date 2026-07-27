// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { SOURCE_EDITING_COMMAND, SourceEditing } from '../src/index.js';

describe('reverse row 20055 / reference-editor#20055', () => {
	let editor: ClassicEditor | null = null;
	let host: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		host?.remove();
		host = null;
	});

	it('keeps dt/dd text unwrapped when source mode is toggled', async () => {
		host = document.createElement('div');
		document.body.append(host);
		editor = await ClassicEditor.create(host, {
			plugins: [Paragraph, GeneralHtmlSupport, SourceEditing],
			toolbar: { items: [SOURCE_EDITING_COMMAND] },
			generalHtmlSupport: { allow: [{ name: /^(dl|dt|dd)$/u }] },
			initialData: '<p>Cryptids of Cornwall:</p><dl><dt>Beast of Bodmin</dt><dd>A large feline.</dd></dl>',
		});

		editor.execute(SOURCE_EDITING_COMMAND);
		editor.execute(SOURCE_EDITING_COMMAND);

		const data = editor.getData();
		expect(data).toContain('<dt>Beast of Bodmin</dt>');
		expect(data).toContain('<dd>A large feline.</dd>');
		expect(data).not.toContain('<dt><p>');
		expect(data).not.toContain('<dd><p>');
	});
});
