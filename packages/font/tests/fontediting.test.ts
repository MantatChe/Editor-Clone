// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Heading } from '../../heading/src/index.js';
import { insertTextAtSelection } from '../../typing/src/insertutils.js';
import {
	BoldEditing,
	CodeEditing,
	FontEditing,
	FontBackgroundColorEditing,
	FontColorEditing,
	FontFamilyEditing,
	FontSizeEditing,
	ItalicEditing,
	ParagraphEditing,
	StrikethroughEditing,
	TestEditor,
	UnderlineEditing,
} from './_helpers.js';

describe('FontEditing', () => {
	it('extends schema to allow fontFamily and fontSize on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'fontFamily')).toBe(true);
		expect(editor.model.schema.checkAttribute('$text', 'fontSize')).toBe(true);
		await editor.destroy();
	});

	it('upcasts span font family and size styles', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontEditing]);
		editor.setData('<p><span style="font-family: Georgia, serif; font-size: 20px">hi</span></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.getAttribute('fontFamily')).toBe('Georgia, serif');
		expect(text.getAttribute('fontSize')).toBe('20px');
		expect(text.data).toBe('hi');
		await editor.destroy();
	});

	it('row 10805 / reference-editor#10863: setData accepts quoted font-family declarations without malformed attributes', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontEditing]);

		expect(() => editor.setData('<p><span style=\'font-family:"Arial",sans-serif;\'>hi</span></p>')).not.toThrow();

		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.getAttribute('fontFamily')).toBe('"Arial",sans-serif');
		expect(editor.getData()).toBe('<p><span style="font-family: &quot;Arial&quot;,sans-serif">hi</span></p>');
		await editor.destroy();
	});

	it('row 11132 / reference-editor#11314: quoted Courier New upcasts to the configured family name', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontFamilyEditing]);

		editor.setData(
			'<p><span style="font-family:\'Courier New\'" lang="EN-IN">This is simple text with Courier New font family.</span></p>',
		);

		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.getAttribute('fontFamily')).toBe('Courier New');
		expect(editor.getData()).toBe(
			'<p><span style="font-family: Courier New">This is simple text with Courier New font family.</span></p>',
		);
		await editor.destroy();
	});

	it('row 12193 / reference-editor#12774: quoted first font-family in a fallback list matches the configured family', async () => {
		const editor = await TestEditor.create(
			{ font: { family: { options: ['default', 'Lucida, monospace'] } } },
			[ParagraphEditing, FontFamilyEditing],
		);

		for (const style of ["'Lucida', monospace", '&#39;Lucida&#39;, monospace']) {
			editor.setData(`<p><span style="font-family:${style}">Text</span></p>`);
			const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
			expect(text.getAttribute('fontFamily')).toBe('Lucida, monospace');
			expect(editor.getData()).toBe('<p><span style="font-family: Lucida, monospace">Text</span></p>');

			editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
			await new Promise<void>(resolve => queueMicrotask(resolve));
			expect(editor.commands.get('fontFamily')?.value).toBe('Lucida, monospace');
		}

		await editor.destroy();
	});

	it('downcasts font family and size attributes to style spans', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontEditing]);
		editor.setData('<p><span style="font-family: Georgia, serif; font-size: 20px">x</span></p>');
		const output = editor.getData();
		expect(output).toContain('font-family: Georgia, serif');
		expect(output).toContain('font-size: 20px');
		expect(output).toContain('x');
		await editor.destroy();
	});

	it('fontFamily command applies and removes a family on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontFamilyEditing]);
		editor.setData('<p>hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('fontFamily', { value: 'Georgia, serif' });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toContain('font-family: Georgia, serif');
		expect(editor.model.selection.getAttribute('fontFamily')).toBe('Georgia, serif');

		editor.model.change(writer => {
			const text = paragraph.getChild(0) as model.Text;
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('fontFamily', { value: null });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p>hello world</p>');
		await editor.destroy();
	});

	it('row 14932 / reference-editor#17211: applying font to the whole document preserves empty-line typing style', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontEditing]);
		editor.setData('<p>Alpha</p><p></p><p>Omega</p>');
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(root));
		});
		editor.execute('fontFamily', { value: 'Georgia, serif' });
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(root));
		});
		editor.execute('fontSize', { value: '20px' });

		const emptyParagraph = root.getChild(1) as model.Element;
		expect(emptyParagraph.getAttribute('fontFamily')).toBe('Georgia, serif');
		expect(emptyParagraph.getAttribute('fontSize')).toBe('20px');

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(emptyParagraph, 0));
			insertTextAtSelection(writer, editor.model.selection, 'Styled');
		});

		const inserted = emptyParagraph.getChild(0) as model.Text;
		expect(inserted.getAttribute('fontFamily')).toBe('Georgia, serif');
		expect(inserted.getAttribute('fontSize')).toBe('20px');
		await editor.destroy();
	});

	it('fontSize command applies size and keeps bold nested inside the span', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, FontSizeEditing]);
		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('fontSize', { value: '20px' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><span style="font-size: 20px"><strong>x</strong></span></p>');
		await editor.destroy();
	});

	it('reverse row 28273 / tinymce#6284: replacing a loaded font-size updates the existing style span', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontSizeEditing]);
		editor.setData('<p><span style="font-size: 50pt">Large line</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));

		expect(() => editor.execute('fontSize', { value: '25pt' })).not.toThrow();
		await Promise.resolve();

		expect(editor.getData()).toBe('<p><span style="font-size: 25pt">Large line</span></p>');
		expect(editor.getData()).not.toMatch(/line-height/i);
		await editor.destroy();
	});

	it('row 11235 / reference-editor#11444: public fontSize execute uses the provided value on the saved selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontSizeEditing]);
		editor.setData('<p>hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('fontSize', { value: '24px' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><span style="font-size: 24px">hello</span></p>');
		await editor.destroy();
	});

	it('row 14296 / reference-editor#16120: GHS and font color plugins keep a single styled span with custom attributes', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'span', attributes: true, classes: true, styles: true }],
				},
			},
			[ParagraphEditing, GeneralHtmlSupport, FontColorEditing, FontBackgroundColorEditing],
		);

		editor.setData('<p><span custom-attribute="foo" style="background:red; color:green;">test</span></p>');

		const data = editor.getData();
		expect(data.match(/<span/g)).toHaveLength(1);
		expect(data).toContain('custom-attribute="foo"');
		expect(data).toMatch(/style="[^"]*background(?:-color)?:\s*red/i);
		expect(data).toMatch(/style="[^"]*color:\s*green/i);
		await editor.destroy();
	});

	it('fontSize wraps the whole decoration stack so underline/strike inherit font metrics', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			BoldEditing,
			ItalicEditing,
			UnderlineEditing,
			StrikethroughEditing,
			FontSizeEditing,
		]);
		editor.setData('<p><u><s><em><strong>oo</strong></em></s></u></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('fontSize', { value: '28px' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe(
			'<p><span style="font-size: 28px"><s><u><em><strong>oo</strong></em></u></s></span></p>',
		);
		await editor.destroy();
	});

	it('font commands skip inline code in mixed selections', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing, FontEditing]);
		editor.setData('<p><code>x</code> y</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const codeText = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		editor.execute('fontSize', { value: '20px' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(codeText.hasAttribute('fontSize')).toBe(false);
		expect(editor.getData()).toBe('<p><code>x</code><span style="font-size: 20px"> y</span></p>');
		await editor.destroy();
	});

	it('Code command strips font attributes when basic-styles and font are loaded together', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing, FontEditing]);
		editor.setData('<p><span style="font-family: Georgia, serif; font-size: 20px">x</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('code');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const coded = paragraph.getChild(0) as model.Text;
		expect(coded.getAttribute('code')).toBe(true);
		expect(coded.hasAttribute('fontFamily')).toBe(false);
		expect(coded.hasAttribute('fontSize')).toBe(false);
		expect(editor.getData()).toBe('<p><code>x</code></p>');
		await editor.destroy();
	});

	it('combined style span preserves loaded visual style attributes during upcast', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			BoldEditing,
			ItalicEditing,
			UnderlineEditing,
			FontEditing,
		]);
		editor.setData(
			'<p><span style="font-family: Georgia, serif; font-size: 20px; font-weight: 700; font-style: italic; text-decoration: underline">x</span></p>',
		);
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.getAttribute('fontFamily')).toBe('Georgia, serif');
		expect(text.getAttribute('fontSize')).toBe('20px');
		expect(text.getAttribute('bold')).toBe(true);
		expect(text.getAttribute('italic')).toBe(true);
		expect(text.getAttribute('underline')).toBe(true);
		await editor.destroy();
	});

	it('row 8980 / reference-editor#8233: support-all font-size values survive nested inline elements', async () => {
		const editor = await TestEditor.create(
			{ fontSize: { supportAllValues: true, options: [8, 9, 10, 28] } },
			[ParagraphEditing, BoldEditing, ItalicEditing, FontEditing],
		);
		editor.setData(
			'<p style="text-align:center"><span style="font-size:28px">APPROVED</span></p>' +
				'<p style="text-align:center"><span style="color:#27ae60"><em style="font-style: italic;"><strong><span style="font-size:28px">APPROVED</span></strong></em></span></p>',
		);

		const data = editor.getData();
		expect(data.match(/font-size: 28px/g)).toHaveLength(2);
		expect(data).toContain('<em><strong>');
		await editor.destroy();
	});

	it('row 9466 / reference-editor#8921: nested font-family, color, and font-size styles are all retained', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontEditing]);

		editor.setData(
			'<p><span style="font-family: helvetica"><span style="color:#0000ff"><span style="font-size:16px;font-family:arial;color:#000000">aaa</span></span></span></p>',
		);

		const data = editor.getData();
		expect(data).toContain('font-family: arial');
		expect(data).toContain('font-size: 16px');
		expect(data).toContain('color: #000000');
		expect(data).toContain('aaa');
		await editor.destroy();
	});

	it('row 14087 / reference-editor#15757: GHS and font background color preserve styled headings together', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, styles: true, attributes: true, classes: true }],
				},
			},
			[ParagraphEditing, Heading, GeneralHtmlSupport, FontEditing],
		);

		editor.setData('<h2 class="headline" style="background-color:red;color:white">Title</h2>');

		const data = editor.getData();
		expect(data).toContain('<h2');
		expect(data).toContain('class="headline"');
		expect(data).toContain('background-color: red');
		expect(data).toContain('color: white');
		expect(data).toContain('Title');
		await editor.destroy();
	});

	it('row 6221 / reference-editor#2288: removing font color/background clears view styles while preserving bold and italic', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			BoldEditing,
			ItalicEditing,
			FontEditing,
		]);
		editor.setData(
			'<p><span style="color: #ff0000; background-color: #ffff00"><em><strong>Hello world</strong></em></span></p>',
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('fontColor', { value: null });
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(paragraph.getChild(0) as model.Text)));
		editor.execute('fontBackgroundColor', { value: null });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><em><strong>Hello world</strong></em></p>');
		await editor.destroy();
	});

	it('row 11207 / reference-editor#11403: equivalent font color formats normalize to one canonical value', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontEditing]);

		editor.setData(
			'<p><span style="color:hsl(90, 75%, 60%)">one</span> <span style="color:rgb(153, 230, 77)">two</span></p>',
		);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const colors = [...paragraph.getChildren()]
			.filter((child): child is model.Text => child instanceof model.Text)
			.map(child => child.getAttribute('fontColor'))
			.filter(Boolean);

		expect(new Set(colors)).toEqual(new Set(['#99e64d']));
		expect(editor.getData()).toBe('<p><span style="color: #99e64d">one</span> <span style="color: #99e64d">two</span></p>');
		await editor.destroy();
	});
});
