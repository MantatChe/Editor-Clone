import { describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../src/index.js';
import { prepareImportedHtml } from '../src/html/prepareimportedhtml.js';
import { TestEditor } from './_helpers.js';

describe('issue corpus row 29978 / tinymce#10485', () => {
	it('converts relative legacy font sizes to the corresponding larger size', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);
		const prepared = prepareImportedHtml(editor, '<p><font size="+1">foo</font></p>');

		expect(prepared).toContain('font-size: large');
		expect(prepared).not.toContain('<font');

		await editor.destroy();
	});

	it('maps negative and absolute legacy sizes without leaving font elements', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard]);
		const prepared = prepareImportedHtml(
			editor,
			'<p><font size="-1">small</font> <font size="5">large</font></p>',
		);

		expect(prepared).toContain('font-size: small');
		expect(prepared).toContain('font-size: large');
		expect(prepared).not.toContain('<font');
		await editor.destroy();
	});
});
