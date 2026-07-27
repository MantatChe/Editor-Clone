// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	FOOTNOTE_ITEM_MODEL,
	FOOTNOTE_REFERENCE_MODEL,
	FOOTNOTE_REF_CLASS,
	FOOTNOTE_SECTION_CLASS,
	FOOTNOTE_SECTION_MODEL,
	INSERT_FOOTNOTE_COMMAND,
	Footnote,
	FootnoteEditing,
	collectFootnoteReferenceOrder,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

class GenericSupUpcastPlugin extends Plugin {
	static override readonly pluginName = 'GenericSupUpcastPlugin';

	override init(): void {
		this.editor.conversion.upcast.onElement(
			'sup',
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				return { name: 'paragraph', children };
			},
			priorities.high,
		);
	}
}

describe('FootnoteEditing', () => {
	it('registers footnote schema elements', async () => {
		const editor = await TestEditor.create({}, [FootnoteEditing]);
		const schema = editor.model.schema;
		expect(schema.isRegistered(FOOTNOTE_REFERENCE_MODEL)).toBe(true);
		expect(schema.isRegistered(FOOTNOTE_SECTION_MODEL)).toBe(true);
		expect(schema.isRegistered(FOOTNOTE_ITEM_MODEL)).toBe(true);
		await editor.destroy();
	});

	it('inserts a reference marker and end-of-document entry', async () => {
		const editor = await TestEditor.create({}, [FootnoteEditing]);
		editor.setData('<p>Intro</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.execute(INSERT_FOOTNOTE_COMMAND);

		const section = root.getChild(root.childCount - 1) as model.Element;
		expect(section.name).toBe(FOOTNOTE_SECTION_MODEL);
		expect((section.getChild(0) as model.Element).name).toBe(FOOTNOTE_ITEM_MODEL);
		expect(collectFootnoteReferenceOrder(root)).toHaveLength(1);
		await editor.destroy();
	});

	it('numbers footnotes by first appearance in document order', async () => {
		const editor = await TestEditor.create({}, [FootnoteEditing]);
		editor.setData(
			'<p>Second<sup class="footnote-ref" data-footnote-id="fn-b">9</sup></p>' +
				'<p>First<sup class="footnote-ref" data-footnote-id="fn-a">8</sup></p>' +
				'<section class="footnotes"><ol>' +
				'<li data-footnote-id="fn-b"><p>B note</p></li>' +
				'<li data-footnote-id="fn-a"><p>A note</p></li>' +
				'</ol></section>',
		);
		const html = editor.getData();
		const secondRef = html.indexOf('data-footnote-id="fn-b"');
		const firstRef = html.indexOf('data-footnote-id="fn-a"');
		expect(secondRef).toBeGreaterThan(-1);
		expect(firstRef).toBeGreaterThan(secondRef);
		expect(html).toMatch(/data-footnote-id="fn-b"[^>]*>1<\//);
		expect(html).toMatch(/data-footnote-id="fn-a"[^>]*>2<\//);
		await editor.destroy();
	});

	it('round-trips footnote HTML with automatic numbering', async () => {
		const editor = await TestEditor.create({}, [FootnoteEditing]);
		editor.setData(
			'<p>Text<sup class="footnote-ref" data-footnote-id="fn-1">1</sup></p>' +
				'<section class="footnotes"><ol><li data-footnote-id="fn-1"><p>Note text</p></li></ol></section>',
		);
		const html = editor.getData();
		expect(html).toContain(FOOTNOTE_REF_CLASS);
		expect(html).toContain('data-footnote-id="fn-1"');
		expect(html).toContain(FOOTNOTE_SECTION_CLASS);
		expect(html).toContain('Note text');
		await editor.destroy();
	});

	it('upcasts footnote references before generic high-priority sup converters', async () => {
		const editor = await TestEditor.create({}, [Paragraph, GenericSupUpcastPlugin, FootnoteEditing]);
		editor.setData(
			'<p>Text<sup class="footnote-ref" data-footnote-id="fn-1">1</sup></p>' +
				'<section class="footnotes"><ol><li data-footnote-id="fn-1"><p>Note text</p></li></ol></section>',
		);
		const root = editor.model.getRoot('main')!;
		expect(collectFootnoteReferenceOrder(root)).toEqual(['fn-1']);
		const html = editor.getData();
		expect(html).toContain('class="footnote-ref"');
		expect(html).toContain('data-editor-clone-footnotes="true"');
		expect(html).toContain('Note text');
		await editor.destroy();
	});

	it('removes orphaned footnote items when the reference is deleted', async () => {
		const editor = await TestEditor.create({}, [FootnoteEditing]);
		editor.setData('<p>Text</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});
		editor.execute(INSERT_FOOTNOTE_COMMAND);
		expect(findFootnoteSection(root)).toBeTruthy();

		const reference = findFootnoteReference(paragraph);
		expect(reference).toBeTruthy();
		editor.model.change(writer => {
			writer.remove(reference!);
		});

		expect(findFootnoteSection(root)).toBeNull();
		await editor.destroy();
	});

	it('registers a toolbar button bound to the command', async () => {
		const editor = await TestEditor.create({}, [Footnote]);
		expect(editor.ui.componentFactory.has(INSERT_FOOTNOTE_COMMAND)).toBe(true);
		const button = editor.ui.componentFactory.create(INSERT_FOOTNOTE_COMMAND);
		button.render();
		expect(button.element?.getAttribute('aria-label')).toBe('Footnote');
		await editor.destroy();
	});
});

function findFootnoteSection(root: model.Element): model.Element | null {
	for (const child of root.getChildren()) {
		if (child instanceof model.Element && child.name === FOOTNOTE_SECTION_MODEL) {
			return child;
		}
	}
	return null;
}

function findFootnoteReference(paragraph: model.Element): model.Element | null {
	for (const child of paragraph.getChildren()) {
		if (child instanceof model.Element && child.name === FOOTNOTE_REFERENCE_MODEL) {
			return child;
		}
	}
	return null;
}
