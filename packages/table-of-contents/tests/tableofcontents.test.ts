// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Heading } from '../../heading/src/index.js';
import { Image } from '../../image/dist/index.js';
import { ImageStyle } from '../../image-style/dist/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import {
	MAX_HEADING_LEVEL_ATTRIBUTE,
	TABLE_OF_CONTENTS_COMMAND,
	TABLE_OF_CONTENTS_MODEL,
	TableOfContents,
	TableOfContentsEditing,
	collectTocEntries,
	readMaxHeadingLevel,
} from '../src/index.js';
import { TestEditor, TestHeadings } from './_helpers.js';

describe('TableOfContentsEditing', () => {
	it('registers a block object schema element', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, TableOfContentsEditing]);
		const schema = editor.model.schema;
		expect(schema.isRegistered(TABLE_OF_CONTENTS_MODEL)).toBe(true);
		expect(schema.isBlock(TABLE_OF_CONTENTS_MODEL)).toBe(true);
		expect(schema.isObject(TABLE_OF_CONTENTS_MODEL)).toBe(true);
		await editor.destroy();
	});

	it('inserts a table of contents widget after the current block', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, TableOfContentsEditing]);
		editor.setData('<p>Intro</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.execute(TABLE_OF_CONTENTS_COMMAND);

		expect((root.getChild(1) as model.Element).name).toBe(TABLE_OF_CONTENTS_MODEL);
		expect((root.getChild(2) as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('serializes nested heading levels as nested ordered lists', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, TableOfContentsEditing]);
		editor.setData('<h1>Title</h1><h2>Section</h2><h3>Sub</h3><p>Body</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root.getChild(3) as model.Element, 0));
		});
		editor.execute(TABLE_OF_CONTENTS_COMMAND);

		const html = editor.getData();
		const navMatch = html.match(/<nav class="table-of-contents"[\s\S]*?<\/nav>/);
		expect(navMatch?.[0]).toContain('<ol');
		expect(navMatch?.[0]).toMatch(/<li[^>]*>[\s\S]*<ol[\s\S]*<li[^>]*>[\s\S]*<ol/);
		await editor.destroy();
	});

	it('lists headings up to the configured max level in serialized data', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, TableOfContentsEditing]);
		editor.setData('<h1>Title</h1><h2>Section</h2><h3>Sub</h3><p>Body</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root.getChild(3) as model.Element, 0));
		});
		editor.execute(TABLE_OF_CONTENTS_COMMAND);

		const toc = root.getChild(4) as model.Element;
		expect(toc.name).toBe(TABLE_OF_CONTENTS_MODEL);
		editor.model.change(writer => {
			writer.setAttribute(MAX_HEADING_LEVEL_ATTRIBUTE, 2, toc);
		});

		const html = editor.getData();
		const navMatch = html.match(/<nav class="table-of-contents"[\s\S]*?<\/nav>/);
		expect(navMatch?.[0]).toContain('Title');
		expect(navMatch?.[0]).toContain('Section');
		expect(navMatch?.[0]).not.toContain('Sub');
		await editor.destroy();
	});

	it('collectTocEntries excludes the widget itself and respects max level', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, TableOfContentsEditing]);
		editor.setData('<h1>One</h1><h3>Three</h3>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			const toc = writer.createElement(TABLE_OF_CONTENTS_MODEL, {
				[MAX_HEADING_LEVEL_ATTRIBUTE]: 2,
			});
			writer.insert(toc, root, 'end');
		});
		const toc = [...root.getChildren()].find(
			child => child instanceof model.Element && child.name === TABLE_OF_CONTENTS_MODEL,
		) as model.Element;

		expect(readMaxHeadingLevel(toc)).toBe(2);
		expect(collectTocEntries(editor, toc).map(entry => entry.text)).toEqual(['One']);
		await editor.destroy();
	});

	it('row 12900 / reference-editor#13919: h5 and h6 data with default heading config do not crash table of contents', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, TableOfContentsEditing]);

		expect(() => editor.setData('<h5>Five</h5><h6>Six</h6>')).not.toThrow();
		expect(() => editor.execute(TABLE_OF_CONTENTS_COMMAND)).not.toThrow();
		expect(editor.getData()).toContain('table-of-contents');
		await editor.destroy();
	});

	it('row 12917 / reference-editor#13946: table of contents hides empty headings by default and can opt in', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, TableOfContentsEditing]);
		editor.setData('<h2></h2><h2>Filled</h2>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.insert(
				writer.createElement(TABLE_OF_CONTENTS_MODEL, { [MAX_HEADING_LEVEL_ATTRIBUTE]: 2 }),
				root,
				'end',
			);
		});
		const toc = root.getChild(2) as model.Element;

		expect(collectTocEntries(editor, toc).map(entry => entry.text)).toEqual(['Filled']);
		expect(editor.getData()).not.toContain('Untitled');
		await editor.destroy();

		const configured = await TestEditor.create(
			{ tableOfContents: { showEmptyHeadings: true } },
			[Paragraph, TestHeadings, TableOfContentsEditing],
		);
		configured.setData('<h2></h2><h2>Filled</h2>');
		const configuredRoot = configured.model.getRoot('main')!;
		configured.model.change(writer => {
			writer.setSelection(writer.createPositionAt(configuredRoot.getChild(1) as model.Element, 'end'));
		});
		configured.execute(TABLE_OF_CONTENTS_COMMAND);
		const configuredToc = configuredRoot.getChild(2) as model.Element;

		expect(collectTocEntries(configured, configuredToc).map(entry => entry.text)).toEqual(['', 'Filled']);
		expect(configured.getData()).toContain('Untitled');
		await configured.destroy();
	});

	it('row 14774 / reference-editor#16915: table of contents and image block initialization does not crash', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, Image, ImageStyle, TableOfContentsEditing]);

		expect(() =>
			editor.setData(
				'<h2 style="text-align:center"><img class="image_resized" style="width:20.17%" src="https://example.com/sample.jpg"></h2>',
			),
		).not.toThrow();
		expect(() => editor.execute(TABLE_OF_CONTENTS_COMMAND)).not.toThrow();
		expect(editor.getData()).toContain('table-of-contents');
		expect(editor.getData()).toContain('<h2');
		await editor.destroy();
	});

	it('registers a toolbar button bound to the command', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, TableOfContents]);
		expect(editor.ui.componentFactory.has(TABLE_OF_CONTENTS_COMMAND)).toBe(true);
		const button = editor.ui.componentFactory.create(TABLE_OF_CONTENTS_COMMAND);
		button.render();
		expect(button.element?.getAttribute('aria-label')).toBe('Table of contents');
		await editor.destroy();
	});
});
