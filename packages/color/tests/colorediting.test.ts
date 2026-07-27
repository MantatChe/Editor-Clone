// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { FontFamilyEditing, FontSizeEditing } from '@editor-clone/font';
import {
	BoldEditing,
	CodeEditing,
	ColorEditing,
	StrikethroughEditing,
	UnderlineEditing,
	FontColorEditing,
	ParagraphEditing,
	TestEditor,
} from './_helpers.js';
import { normalizeCssColor } from '../src/index.js';

describe('ColorEditing', () => {
	it('extends schema to allow fontColor and fontBackgroundColor on $text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ColorEditing]);
		expect(editor.model.schema.checkAttribute('$text', 'fontColor')).toBe(true);
		expect(editor.model.schema.checkAttribute('$text', 'fontBackgroundColor')).toBe(true);
		await editor.destroy();
	});

	it('normalizes supported CSS color formats and rejects unsafe declarations', () => {
		expect(normalizeCssColor('#F00')).toBe('#f00');
		expect(normalizeCssColor('rgb(255, 0, 0)')).toBe('rgb(255, 0, 0)');
		expect(normalizeCssColor('hsl(120, 50%, 50%)')).toBe('hsl(120, 50%, 50%)');
		expect(normalizeCssColor('red')).toBe('red');
		expect(normalizeCssColor('red; font-size: 999px')).toBeNull();
	});

	it('row 14391 / reference-editor#16260: accepts CSS custom properties as theme color values', () => {
		expect(normalizeCssColor('var(--color-danger-transparent-200)')).toBe('var(--color-danger-transparent-200)');
		expect(normalizeCssColor('var(--editor-accent, #F00)')).toBe('var(--editor-accent, #f00)');
		expect(normalizeCssColor('var(--editor-accent, rgb(255, 0, 0))')).toBe(
			'var(--editor-accent, rgb(255, 0, 0))',
		);
		expect(normalizeCssColor('var(color-danger)')).toBeNull();
		expect(normalizeCssColor('var(--editor-accent, url(javascript:alert(1)))')).toBeNull();
	});

	it('row 13029 / reference-editor#14128: rejects invalid or overlong HEX color values', () => {
		expect(normalizeCssColor('#123456')).toBe('#123456');
		expect(normalizeCssColor('#abcdef')).toBe('#abcdef');
		expect(normalizeCssColor('#1234567')).toBeNull();
		expect(normalizeCssColor('#12345g')).toBeNull();
		expect(normalizeCssColor('1234567')).toBeNull();
	});

	it('row 14477 / reference-editor#16411: preserves exact HEX channel values instead of round-tripping through HSL', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorEditing]);
		editor.setData('<p>brand</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
		});

		editor.execute('fontColor', { value: '#006EB7' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.model.selection.getAttribute('fontColor')).toBe('#006eb7');
		expect(editor.getData()).toBe('<p><span style="color: #006eb7">brand</span></p>');

		editor.setData(editor.getData());
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.getAttribute('fontColor')).toBe('#006eb7');
		expect(editor.getData()).toBe('<p><span style="color: #006eb7">brand</span></p>');
		expect(editor.getData()).not.toContain('#006eb8');
		await editor.destroy();
	});

	it('row 15261 / reference-editor#17901: font color hex format normalizes configured HSL defaults to hex', async () => {
		const editor = await TestEditor.create(
			{
				color: {
					fontColor: {
						options: [{ title: 'Brand', model: 'hsl(120, 100%, 50%)' }],
						colorPicker: { format: 'hex' },
					},
				},
			},
			[ParagraphEditing, FontColorEditing],
		);
		editor.setData('<p>brand</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(paragraph)));

		editor.execute('fontColor', { value: 'hsl(120, 100%, 50%)' });

		expect(editor.model.selection.getAttribute('fontColor')).toBe('#00ff00');
		expect(editor.getData()).toBe('<p><span style="color: #00ff00">brand</span></p>');
		await editor.destroy();
	});

	it('upcasts foreground and background colors from span styles', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ColorEditing]);
		editor.setData('<p><span style="color: #ff0000; background-color: yellow">hi</span></p>');
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.getAttribute('fontColor')).toBe('#ff0000');
		expect(text.getAttribute('fontBackgroundColor')).toBe('yellow');
		expect(text.data).toBe('hi');
		await editor.destroy();
	});

	it('combined style span preserves loaded font and bold attributes during upcast', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, FontFamilyEditing, FontSizeEditing, ColorEditing]);
		editor.setData(
			'<p><span style="font-family: Georgia, serif; font-size: 20px; color: #ff0000; font-weight: 700">x</span></p>',
		);
		const text = editor.model.getRoot('main')!.getChild(0)!.getChild(0) as model.Text;
		expect(text.getAttribute('fontFamily')).toBe('Georgia, serif');
		expect(text.getAttribute('fontSize')).toBe('20px');
		expect(text.getAttribute('fontColor')).toBe('#ff0000');
		expect(text.getAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('downcasts foreground and background colors to style spans', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, ColorEditing]);
		editor.setData('<p><span style="color: #ff0000; background-color: #ffff00">x</span></p>');
		expect(editor.getData()).toBe(
			'<p><span style="background-color: #ffff00"><span style="color: #ff0000">x</span></span></p>',
		);
		await editor.destroy();
	});

	it('fontColor command applies and removes a color on range selection', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, FontColorEditing]);
		editor.setData('<p>hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		editor.execute('fontColor', { value: '#ff0000' });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p><span style="color: #ff0000">hello</span></p>');
		expect(editor.model.selection.getAttribute('fontColor')).toBe('#ff0000');

		editor.model.change(writer => {
			const text = paragraph.getChild(0) as model.Text;
			writer.setSelection(writer.createRangeOn(text));
		});
		editor.execute('fontColor', { value: null });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p>hello</p>');
		await editor.destroy();
	});

	it('color commands skip inline code in mixed selections', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing, ColorEditing]);
		editor.setData('<p><code>x</code> y</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const codeText = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		editor.execute('fontBackgroundColor', { value: '#ffff00' });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(codeText.hasAttribute('fontBackgroundColor')).toBe(false);
		expect(editor.getData()).toBe('<p><code>x</code><span style="background-color: #ffff00"> y</span></p>');
		await editor.destroy();
	});

	it('row 10686 / reference-editor#10684: font color stays inside code spans instead of wrapping code', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing, ColorEditing]);
		editor.setData('<p><code>red blue</code></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 3)),
			);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.commands.get('fontColor')?.isEnabled).toBe(true);
		editor.execute('fontColor', { value: '#ff0000' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><code><span style="color: #ff0000">red</span> blue</code></p>');
		await editor.destroy();
	});

	it('keeps underline and strikethrough inside colored spans so decoration inherits color', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			ColorEditing,
			UnderlineEditing,
			StrikethroughEditing,
		]);
		editor.setData('<p><span style="color: #ff0000">abc</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		let text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('underline');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p><span style="color: #ff0000"><u>abc</u></span></p>');

		text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('strikethrough');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p><span style="color: #ff0000"><s><u>abc</u></s></span></p>');
		await editor.destroy();
	});

	it('color commands wrap the whole decoration stack when applied after underline/strikethrough', async () => {
		const editor = await TestEditor.create({}, [
			ParagraphEditing,
			BoldEditing,
			ColorEditing,
			UnderlineEditing,
			StrikethroughEditing,
		]);
		editor.setData('<p><u><s><strong>oo</strong></s></u></p>');
		let paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		let text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('fontColor', { value: '#ff0000' });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p><span style="color: #ff0000"><s><u><strong>oo</strong></u></s></span></p>');

		editor.setData('<p><u><s><strong>oo</strong></s></u></p>');
		paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('fontBackgroundColor', { value: '#ffccff' });
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe(
			'<p><span style="background-color: #ffccff"><s><u><strong>oo</strong></u></s></span></p>',
		);
		await editor.destroy();
	});

	it('row 11674 / reference-editor#12051: font color applies to already-bold selected text', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, ColorEditing]);
		editor.setData('<p><strong>bold</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('fontColor', { value: '#ff0000' });
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.getData()).toBe('<p><span style="color: #ff0000"><strong>bold</strong></span></p>');
		await editor.destroy();
	});

	it('Code command preserves font color but strips background color when loaded together', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CodeEditing, ColorEditing]);
		editor.setData('<p><span style="color: #ff0000; background-color: #ffff00">x</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(text)));
		editor.execute('code');
		await new Promise<void>(resolve => queueMicrotask(resolve));
		const coded = paragraph.getChild(0) as model.Text;
		expect(coded.getAttribute('code')).toBe(true);
		expect(coded.getAttribute('fontColor')).toBe('#ff0000');
		expect(coded.hasAttribute('fontBackgroundColor')).toBe(false);
		expect(editor.getData()).toBe('<p><code><span style="color: #ff0000">x</span></code></p>');
		await editor.destroy();
	});
});
