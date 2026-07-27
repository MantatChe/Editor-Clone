// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import {
	DOCUMENT_OUTLINE_COMMAND,
	DOCUMENT_OUTLINE_ICON,
	DOCUMENT_OUTLINE_PANEL_CLASS,
	DOCUMENT_OUTLINE_STYLE_ID,
	DocumentOutline,
	DocumentOutlineEditing,
	collectOutlineEntries,
	installDocumentOutlineStyles,
	scrollModelElementIntoView,
} from '../src/index.js';
import { TestEditor, TestHeadings } from './_helpers.js';

describe('installDocumentOutlineStyles', () => {
	it('installs the stylesheet with an id', () => {
		installDocumentOutlineStyles();
		const style = document.getElementById(DOCUMENT_OUTLINE_STYLE_ID);
		expect(style).toBeTruthy();
		expect(style?.textContent).toContain(DOCUMENT_OUTLINE_PANEL_CLASS);
	});
});

describe('collectOutlineEntries', () => {
	it('returns empty array for a paragraph-only document', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutlineEditing]);
		editor.setData('<p>Just a paragraph</p>');
		const root = editor.model.getRoot('main')!;
		const entries = collectOutlineEntries(root);
		expect(entries).toHaveLength(0);
		await editor.destroy();
	});

	it('collects headings in document order with correct levels', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutlineEditing]);
		editor.setData('<h1>Title</h1><h2>Section</h2><p>body</p><h3>Sub</h3>');
		const root = editor.model.getRoot('main')!;
		const entries = collectOutlineEntries(root);
		expect(entries).toHaveLength(3);
		expect(entries[0].level).toBe(1);
		expect(entries[0].text).toBe('Title');
		expect(entries[1].level).toBe(2);
		expect(entries[1].text).toBe('Section');
		expect(entries[2].level).toBe(3);
		expect(entries[2].text).toBe('Sub');
		await editor.destroy();
	});

	it('extracts text from inline-formatted headings', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutlineEditing]);
		editor.setData('<h2>Bold <strong>heading</strong> text</h2>');
		const root = editor.model.getRoot('main')!;
		const entries = collectOutlineEntries(root);
		expect(entries).toHaveLength(1);
		expect(entries[0].text).toBe('Bold heading text');
		await editor.destroy();
	});

	it('row 12917 / reference-editor#13946: skips empty headings by default and can opt in', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutlineEditing]);
		editor.setData('<h2></h2><h3>Visible</h3>');
		const root = editor.model.getRoot('main')!;

		expect(collectOutlineEntries(root).map(entry => entry.text)).toEqual(['Visible']);
		expect(collectOutlineEntries(root, { includeEmptyHeadings: true }).map(entry => entry.text)).toEqual([
			'',
			'Visible',
		]);
		await editor.destroy();
	});
});

describe('DocumentOutlineEditing', () => {
	it('registers the toggle command', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutlineEditing]);
		const command = editor.commands.get(DOCUMENT_OUTLINE_COMMAND);
		expect(command).toBeTruthy();
		expect(command?.value).toBe(false);
		await editor.destroy();
	});

	it('controller collects entries reactively on data change', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutlineEditing]);
		const editing = editor.plugins.get(DocumentOutlineEditing) as DocumentOutlineEditing;
		expect(editing.controller.entries).toHaveLength(0);

		editor.setData('<h1>One</h1><h2>Two</h2>');
		expect(editing.controller.entries).toHaveLength(2);

		editor.setData('<h1>One</h1>');
		expect(editing.controller.entries).toHaveLength(1);
		await editor.destroy();
	});

	it('row 12917 / reference-editor#13946: controller does not list empty headings unless configured', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutlineEditing]);
		const editing = editor.plugins.get(DocumentOutlineEditing) as DocumentOutlineEditing;

		editor.setData('<h2></h2><h2>Filled</h2>');
		expect(editing.controller.entries.map(entry => entry.text)).toEqual(['Filled']);
		await editor.destroy();

		const configured = await TestEditor.create(
			{ documentOutline: { showEmptyHeadings: true } },
			[Paragraph, TestHeadings, DocumentOutlineEditing],
		);
		const configuredEditing = configured.plugins.get(DocumentOutlineEditing) as DocumentOutlineEditing;
		configured.setData('<h2></h2><h2>Filled</h2>');
		expect(configuredEditing.controller.entries.map(entry => entry.text)).toEqual(['', 'Filled']);
		await configured.destroy();
	});

	it('notifies onUpdate subscribers when headings change', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutlineEditing]);
		const editing = editor.plugins.get(DocumentOutlineEditing) as DocumentOutlineEditing;
		let callCount = 0;
		const unsubscribe = editing.controller.onUpdate(() => {
			callCount++;
		});

		editor.setData('<h1>One</h1>');
		expect(callCount).toBeGreaterThan(0);

		unsubscribe();
		await editor.destroy();
	});
});

describe('scrollModelElementIntoView', () => {
	it('places the caret at the start of the target heading', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutlineEditing]);
		editor.setData('<h1>Title</h1><p>Body</p>');
		const root = editor.model.getRoot('main')!;
		const heading = root.getChild(0) as model.Element;
		const paragraph = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});

		scrollModelElementIntoView(editor, heading);

		const selection = editor.model.selection;
		expect(selection.getFirstPosition()?.parent).toBe(heading);
		expect(selection.getFirstPosition()?.offset).toBe(0);
		await editor.destroy();
	});
});

describe('DocumentOutlineUI', () => {
	it('row 13159 / reference-editor#14337: exposes the toolbar icon from the package entry point', () => {
		expect(DOCUMENT_OUTLINE_ICON).toContain('<svg');
		expect(DOCUMENT_OUTLINE_ICON).toContain('viewBox="0 0 20 20"');
	});

	it('registers a toolbar toggle component', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutline]);
		const item = editor.ui.componentFactory.create(DOCUMENT_OUTLINE_COMMAND);
		expect(item).toBeTruthy();
		await editor.destroy();
	});

	it('toggles the command value on execute', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TestHeadings, DocumentOutline]);
		const command = editor.commands.get(DOCUMENT_OUTLINE_COMMAND);
		expect(command?.value).toBe(false);

		editor.execute(DOCUMENT_OUTLINE_COMMAND);
		expect(command?.value).toBe(true);

		editor.execute(DOCUMENT_OUTLINE_COMMAND);
		expect(command?.value).toBe(false);
		await editor.destroy();
	});
});
