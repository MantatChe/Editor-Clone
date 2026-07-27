// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { BoldEditing } from '../../basic-styles/src/index.js';
import { HeadingEditing } from '../../heading/src/index.js';
import { ParagraphEditing, TestEditor } from './_helpers.js';

class CustomParagraphUpcast extends Plugin {
	static override readonly pluginName = 'CustomParagraphUpcast';

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register('customParagraph', { inheritAllFrom: '$block' });
		editor.conversion.for('upcast').elementToElement({
			view: 'p',
			model: 'customParagraph',
			converterPriority: 'high',
		});
		editor.conversion.for('dataDowncast').elementToElement({
			model: 'customParagraph',
			view: 'div',
		});
		editor.conversion.for('editingDowncast').elementToElement({
			model: 'customParagraph',
			view: 'div',
		});
	}
}

class CustomAttributedParagraphUpcast extends Plugin {
	static override readonly pluginName = 'CustomAttributedParagraphUpcast';

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register('attributedParagraph', { inheritAllFrom: '$block' });
		editor.conversion.for('upcast').elementToElement({
			view: { name: 'p', attributes: ['data-kind'] } as never,
			model: 'attributedParagraph',
			converterPriority: 'high',
		});
		editor.conversion.for('dataDowncast').elementToElement({
			model: 'attributedParagraph',
			view: 'section',
		});
		editor.conversion.for('editingDowncast').elementToElement({
			model: 'attributedParagraph',
			view: 'section',
		});
	}
}

class SimpleInlineBox extends Plugin {
	static override readonly pluginName = 'SimpleInlineBox';

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register('simpleBox', { inheritAllFrom: '$inlineObject' });
		editor.conversion.upcast.onElement('section', ({ element, consumable }) => {
			if (
				!String(element.getAttribute('class') ?? '')
					.split(/\s+/u)
					.includes('simple-box')
			)
				return null;
			if (!consumable.consume(element, 'name')) return null;
			return { name: 'simpleBox' };
		});
		editor.conversion.for('dataDowncast').elementToElement({
			model: 'simpleBox',
			view: (_element, { writer }) => writer.createContainerElement('section', { class: 'simple-box' }),
		});
		editor.conversion.for('editingDowncast').elementToElement({
			model: 'simpleBox',
			view: (_element, { writer }) => writer.createContainerElement('section', { class: 'simple-box' }),
		});
	}
}

class LocalHeadingEditing extends HeadingEditing {
	static override readonly pluginName = 'HeadingEditing';
	static override readonly requires = [];
}

class LocalBoldEditing extends BoldEditing {
	static override readonly pluginName = 'BoldEditing';
	static override readonly requires = [];
}

describe('ParagraphEditing', () => {
	it('registers paragraph schema', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		expect(editor.model.schema.isRegistered('paragraph')).toBe(true);
		expect(editor.model.schema.isBlock('paragraph')).toBe(true);
		await editor.destroy();
	});

	it('round-trips <p> through setData/getData', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		editor.setData('<p>hello</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		expect(paragraph.name).toBe('paragraph');
		expect((paragraph.getChild(0) as model.Text).data).toBe('hello');
		expect(editor.getData()).toBe('<p>hello</p>');
		await editor.destroy();
	});

	it('row 9615 / reference-editor#9124: a saved singular non-breaking-space paragraph reloads as intentional content', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);

		editor.setData('<p>A</p><p>&nbsp;</p><p>B</p>');

		expect(editor.getData()).toBe('<p>A</p><p>&nbsp;</p><p>B</p>');
		await editor.destroy();
	});

	it('reverse row 28801 / tinymce#7264: empty p-br-p lines do not serialize as nested paragraphs', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);

		editor.setData('<p>one</p><p><br></p><p>two</p>');

		expect(editor.getData()).toBe('<p>one</p><p></p><p>two</p>');
		expect(editor.model.getRoot('main')!.childCount).toBe(3);
		await editor.destroy();
	});

	it('row 14948 / reference-editor#17243: pasted root br before heading does not create an extra empty block filler', async () => {
		const editor = await TestEditor.create(
			{
				heading: {
					options: [
						{ model: 'paragraph', view: 'p', title: 'Paragraph' },
						{ model: 'heading1', view: 'h1', title: 'Heading 1' },
					],
				},
			},
			[ParagraphEditing, LocalHeadingEditing],
		);

		editor.setData('<p>Hello!</p><br><h1>Heading</h1>');

		expect(editor.getData()).toBe('<p>Hello!</p><h1>Heading</h1>');
		expect(editor.model.getRoot('main')!.childCount).toBe(2);
		await editor.destroy();
	});

	it('row 7188 / reference-editor#5722: high-priority custom paragraph upcast overrides the native p converter', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CustomParagraphUpcast]);
		editor.setData('<p>hello</p>');
		const root = editor.model.getRoot('main')!;
		const custom = root.getChild(0) as model.Element;

		expect(custom.name).toBe('customParagraph');
		expect(editor.getData()).toBe('<div>hello</div>');
		await editor.destroy();
	});

	it('row 11277 / reference-editor#11509: custom upcast matcher can target p elements by attribute', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, CustomAttributedParagraphUpcast]);

		editor.setData('<p data-kind="special">hello</p><p>plain</p>');

		const root = editor.model.getRoot('main')!;
		expect((root.getChild(0) as model.Element).name).toBe('attributedParagraph');
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		expect(editor.getData()).toBe('<section>hello</section><p>plain</p>');
		await editor.destroy();
	});


	it('row 12227 / reference-editor#12826: setData preserves literal tab characters in paragraphs', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		editor.setData('<p>	test</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect((paragraph.getChild(0) as model.Text).data).toBe('	test');
		expect(editor.getData()).toBe('<p>	test</p>');
		await editor.destroy();
	});

	it('ensures always one paragraph after setData("")', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		editor.setData('<p>x</p>');
		editor.setData('');
		const root = editor.model.getRoot('main')!;
		expect(root.childCount).toBe(1);
		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect((root.getChild(0) as model.Element).isEmpty).toBe(true);
		await editor.destroy();
	});

	it('upcasts unknown block div with text into paragraph', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		editor.setData('<div>fallback</div>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(paragraph.name).toBe('paragraph');
		expect((paragraph.getChild(0) as model.Text).data).toBe('fallback');
		await editor.destroy();
	});

	it('flattens unknown inline wrappers instead of creating schema-invalid model elements', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		editor.setData('<p><span data-unknown="1">hello</span></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(paragraph.name).toBe('paragraph');
		expect(paragraph.childCount).toBe(1);
		expect(paragraph.getChild(0)).toBeInstanceOf(model.Text);
		expect(editor.getData()).toBe('<p>hello</p>');
		await editor.destroy();
	});

	it('row 13071 / reference-editor#14196: top-level span with bold text does not leak bold into following content', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, LocalHeadingEditing, LocalBoldEditing]);

		editor.setData(
			'<html><body><span><strong>Bold Text</strong> Normal Text </span><h2>H2 Title </h2></body></html>',
		);

		expect(editor.getData()).toBe('<p><strong>Bold Text</strong> Normal Text </p><h2>H2 Title </h2>');
		expect(editor.getData()).not.toContain('<p><p>');
		expect(editor.getData()).not.toContain('<h2><strong>');
		await editor.destroy();
	});

	it('wraps unknown top-level inline HTML in a paragraph instead of preserving the tag name', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		editor.setData('<custom-inline>hello</custom-inline>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(paragraph.name).toBe('paragraph');
		expect((paragraph.getChild(0) as model.Text).data).toBe('hello');
		expect(editor.getData()).toBe('<p>hello</p>');
		await editor.destroy();
	});

	it('row 10697 / reference-editor#10707: setData keeps inline widget in the source paragraph', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, SimpleInlineBox]);

		editor.setData('<p>Lorem ipsum&nbsp;<section class="simple-box"></section></p>');

		expect(editor.getData()).toBe('<p>Lorem ipsum&nbsp;<section class="simple-box"></section></p>');
		expect(editor.model.getRoot('main')!.childCount).toBe(1);
		await editor.destroy();
	});

	it('paragraph command inserts a new paragraph', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		editor.setData('<p>a</p>');
		editor.execute('paragraph');
		expect(editor.model.getRoot('main')!.childCount).toBe(2);
		await editor.destroy();
	});

	it('preserves non-collapsed root selections for select-all flows', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		editor.setData('<p>a</p><p>b</p>');
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(root));
		});

		expect(editor.model.selection.isCollapsed).toBe(false);
		expect(editor.model.selection.containsEntireContent(root)).toBe(true);
		expect(editor.model.selection.getFirstRange()!.start.parent).toBe(root);
		expect(editor.model.selection.getFirstRange()!.end.parent).toBe(root);

		await editor.destroy();
	});

	it('still clamps collapsed root carets into an adjacent paragraph', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing]);
		editor.setData('<p>a</p><p>b</p>');
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root, 0));
		});

		expect(editor.model.selection.isCollapsed).toBe(true);
		expect(editor.model.selection.getFirstPosition()!.parent).toBe(first);
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(0);

		await editor.destroy();
	});
});
