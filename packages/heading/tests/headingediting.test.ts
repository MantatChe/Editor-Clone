// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { List } from '../../list/dist/index.js';
import { Heading, TestEditor } from './_helpers.js';

describe('HeadingEditing', () => {
	it('registers configurable heading schema elements', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isRegistered('heading2')).toBe(true);
		expect(editor.model.schema.isRegistered('heading3')).toBe(true);
		expect(editor.model.schema.isRegistered('heading4')).toBe(true);
		expect(editor.model.schema.isBlock('heading2')).toBe(true);
		await editor.destroy();
	});

	it('round-trips h1-h6 tags through canonical model names', async () => {
		const editor = await TestEditor.create({
			heading: {
				options: [
					{ model: 'heading1', view: 'h1', title: 'Heading 1' },
					{ model: 'heading2', view: 'h2', title: 'Heading 2' },
					{ model: 'heading3', view: 'h3', title: 'Heading 3' },
					{ model: 'heading4', view: 'h4', title: 'Heading 4' },
					{ model: 'heading5', view: 'h5', title: 'Heading 5' },
					{ model: 'heading6', view: 'h6', title: 'Heading 6' },
				],
			},
		});
		editor.setData('<h1>A</h1><h2>B</h2><h3>C</h3><h4>D</h4><h5>E</h5><h6>F</h6>');
		const root = editor.model.getRoot('main')!;
		expect([...root.getChildren()].map(child => (child as model.Element).name)).toEqual([
			'heading1',
			'heading2',
			'heading3',
			'heading4',
			'heading5',
			'heading6',
		]);
		expect(editor.getData()).toBe('<h1>A</h1><h2>B</h2><h3>C</h3><h4>D</h4><h5>E</h5><h6>F</h6>');
		await editor.destroy();
	});

	it('converts the selected paragraph block to a heading and back', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p><p>World</p>');
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(first, 2));
		});

		editor.execute('heading', { value: 'heading2' });
		expect((root.getChild(0) as model.Element).name).toBe('heading2');
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		expect(editor.getData()).toBe('<h2>Hello</h2><p>World</p>');

		editor.execute('heading', { value: 'paragraph' });
		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect(editor.getData()).toBe('<p>Hello</p><p>World</p>');
		await editor.destroy();
	});

	it('row 13734 / reference-editor#15206: paragraph-only headings are disabled inside plain list items', async () => {
		const editor = await TestEditor.create({}, [List, Heading]);
		editor.setData('<ul><li>Item</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editor.commands.get('heading')?.isEnabled).toBe(false);
		editor.execute('heading', { value: 'heading2' });
		expect(editor.getData()).toBe('<ul><li>Item</li></ul>');
		await editor.destroy();
	});

	it('row 12285 / reference-editor#12922: trailing spaces in headings do not serialize as nbsp', async () => {
		const editor = await TestEditor.create({
			heading: {
				options: [
					{ model: 'paragraph', view: 'p', title: 'Paragraph' },
					{ model: 'heading2', view: 'h2', title: 'Heading 2' },
				],
			},
		});
		editor.setData('<p>Headline </p>');
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));

		editor.execute('heading', { value: 'heading2' });

		expect(editor.getData()).toBe('<h2>Headline </h2>');
		expect(editor.getData()).not.toContain('&nbsp;');
		await editor.destroy();
	});


	it('row 7802 / reference-editor#6387: custom paragraph heading class survives setData/getData', async () => {
		const editor = await TestEditor.create({
			heading: {
				options: [
					{ model: 'paragraph', view: 'p', title: 'Paragraph' },
					{ model: 'summary', view: { name: 'p', classes: '-summary' }, title: 'Intro tekst' },
				],
			},
		});

		editor.setData('<p class="-summary">test summary</p>');
		expect(editor.getData()).toBe('<p class="-summary">test summary</p>');

		editor.setData(editor.getData());
		expect(editor.getData()).toBe('<p class="-summary">test summary</p>');
		await editor.destroy();
	});

	it('rows 14109/14113 / reference-editor#15785/#15790: custom heading models accept object views and upcastAlso', async () => {
		const editor = await TestEditor.create({
			heading: {
				options: [
					{ model: 'paragraph', view: 'p', title: 'Paragraph' },
					{
						model: 'headingFancy',
						view: { name: 'h2', classes: 'fancy-heading' },
						title: 'Fancy heading',
						upcastAlso: [{ name: 'h3', classes: ['legacy-fancy'] }],
					},
				],
			},
		});

		editor.setData('<h3 class="legacy-fancy">Legacy</h3>');
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(0) as model.Element).name).toBe('headingFancy');
		expect(editor.getData()).toBe('<h2 class="fancy-heading">Legacy</h2>');

		editor.setData('<p>Plain</p>');
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute('heading', { value: 'headingFancy' });

		expect((root.getChild(0) as model.Element).name).toBe('headingFancy');
		expect(editor.getData()).toBe('<h2 class="fancy-heading">Plain</h2>');
		await editor.destroy();
	});

	it('row 15407 / reference-editor#18182: custom heading options expose converterPriority for TypeScript and conversion helpers', async () => {
		const editor = await TestEditor.create({
			heading: {
				options: [
					{ model: 'paragraph', view: 'p', title: 'Paragraph' },
					{
						model: 'heading3',
						view: { name: 'h3', classes: ['partner-heading'] },
						title: 'Partner heading',
						converterPriority: 'low',
					},
				],
			},
		});

		const option = editor.config.get('heading.options')?.[1];
		expect(option?.converterPriority).toBe('low');

		editor.conversion.upcast.onElement(
			'h3',
			({ element, consumable, children }) => {
				if (!(element.getAttribute('class') ?? '').split(/\s+/).includes('partner-heading')) return null;
				if (!consumable.consume(element, 'name')) return null;
				return { name: 'paragraph', children };
			},
			'normal',
		);
		editor.setData('<h3 class="partner-heading">Partner</h3>');
		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).name).toBe('paragraph');
		expect(editor.getData()).toBe('<p>Partner</p>');
		await editor.destroy();
	});

	it('does not convert the following paragraph when a triple-click-like selection ends at its start', async () => {
		const editor = await TestEditor.create({
			heading: {
				options: [
					{ model: 'paragraph', view: 'p', title: 'Paragraph' },
					{ model: 'heading1', view: 'h1', title: 'Heading 1' },
					{ model: 'heading2', view: 'h2', title: 'Heading 2' },
				],
			},
		});
		editor.setData('<h2>Triple click heading</h2><p>Paragraph after heading</p>');
		const root = editor.model.getRoot('main')!;
		const heading = root.getChild(0) as model.Element;
		const followingParagraph = root.getChild(1) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(heading, 0), writer.createPositionAt(followingParagraph, 0)),
			);
		});

		editor.execute('heading', { value: 'heading1' });

		expect((root.getChild(0) as model.Element).name).toBe('heading1');
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		expect(editor.getData()).toBe('<h1>Triple click heading</h1><p>Paragraph after heading</p>');
		await editor.destroy();
	});

	it('converts only the nested text block, not a block container ancestor', async () => {
		const editor = await TestEditor.create();
		const schema = editor.model.schema;
		schema.register('quoteContainer', {
			allowIn: '$root',
			allowChildren: ['paragraph', 'heading2'],
			isBlock: true,
		});

		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			const quote = writer.createElement('quoteContainer');
			const first = writer.createElement('paragraph');
			const second = writer.createElement('paragraph');
			writer.appendText('One', first);
			writer.appendText('Two', second);
			writer.append(first, quote);
			writer.append(second, quote);
			writer.insert(quote, root, 0);
			writer.setSelection(writer.createPositionAt(second, 'end'));
		});

		editor.execute('heading', { value: 'heading2' });

		const root = editor.model.getRoot('main')!;
		const quote = root.getChild(0) as model.Element;
		expect(quote.name).toBe('quoteContainer');
		expect((quote.getChild(0) as model.Element).name).toBe('paragraph');
		expect((quote.getChild(1) as model.Element).name).toBe('heading2');
		await editor.destroy();
	});

	it('registers a compact heading dropdown bound to command value', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('heading')).toBe(true);
		const dropdown = editor.ui.componentFactory.create('heading');
		dropdown.render();
		expect(dropdown.element?.querySelector('select[aria-label="Text style"]')).toBeTruthy();
		await editor.destroy();
	});
});
