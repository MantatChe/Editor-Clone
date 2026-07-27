// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { TrackChangesEditing } from '@editor-clone/track-changes';
import {
	PAGE_BREAK_CLASS,
	PAGE_BREAK_COMMAND,
	PAGE_BREAK_MODEL,
	PAGE_BREAK_STYLE_ID,
	PageBreak,
	PageBreakEditing,
	installPageBreakStyles,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

class TestTableLikeEditing extends Plugin {
	static override readonly pluginName = 'TestTableLikeEditing';

	override init(): void {
		const schema = this.editor.model.schema;
		schema.register('table', {
			inheritAllFrom: '$blockObject',
			allowChildren: 'tableRow',
		});
		schema.register('tableRow', {
			allowIn: 'table',
			allowChildren: 'tableCell',
			isLimit: true,
		});
		schema.register('tableCell', {
			allowIn: 'tableRow',
			allowChildren: ['$block', '$blockObject'],
			isLimit: true,
			isContent: true,
		});
		schema.extend('$block', { allowIn: 'tableCell' });
		schema.extend('$blockObject', { allowIn: 'tableCell' });
	}
}

describe('installPageBreakStyles', () => {
	it('installs editing styles with a page break label rule', () => {
		installPageBreakStyles();
		const style = document.getElementById(PAGE_BREAK_STYLE_ID);
		expect(style?.textContent).toContain(PAGE_BREAK_CLASS);
		expect(style?.textContent).toContain('Page break');
	});

	it('row 7001 / reference-editor#4688: page break label and widget styles are not selectable', () => {
		installPageBreakStyles();
		const css = document.getElementById(PAGE_BREAK_STYLE_ID)?.textContent ?? '';

		expect(css).toMatch(/\.page-break\.editor-page-break-widget[\s\S]*pointer-events:\s*none/);
		expect(css).toMatch(/\.page-break\.editor-page-break-widget[\s\S]*user-select:\s*none/);
		expect(css).toContain("content: 'Page break'");
	});

	it('row 11609 / reference-editor#11954: page break label is stacked above and masks the dashed line', () => {
		installPageBreakStyles();
		const css = document.getElementById(PAGE_BREAK_STYLE_ID)?.textContent ?? '';

		expect(css).toMatch(/\.page-break\.editor-page-break-widget::before[\s\S]*background:\s*#fafafa/);
		expect(css).toMatch(/\.page-break\.editor-page-break-widget::before[\s\S]*z-index:\s*1/);
		expect(css).toMatch(/\.page-break\.editor-page-break-widget::before[\s\S]*position:\s*relative/);
	});
});

describe('PageBreakEditing', () => {
	it('registers a block object schema element', async () => {
		const editor = await TestEditor.create({}, [PageBreakEditing]);
		const schema = editor.model.schema;
		expect(schema.isRegistered(PAGE_BREAK_MODEL)).toBe(true);
		expect(schema.isBlock(PAGE_BREAK_MODEL)).toBe(true);
		expect(schema.isObject(PAGE_BREAK_MODEL)).toBe(true);
		await editor.destroy();
	});

	it('round-trips <div class="page-break"> as a pageBreak model element', async () => {
		const editor = await TestEditor.create({}, [PageBreakEditing]);
		editor.setData('<p>A</p><div class="page-break"></div><p>B</p>');
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(1) as model.Element).name).toBe(PAGE_BREAK_MODEL);
		expect(editor.getData()).toContain(`class="${PAGE_BREAK_CLASS}"`);
		await editor.destroy();
	});

	it('row 14016 / reference-editor#15651: data output keeps page-break HTML safe without inline styles', async () => {
		const editor = await TestEditor.create({}, [PageBreakEditing]);
		editor.setData('<p>A</p><div style="page-break-after: always"></div><p>B</p>');

		const data = editor.getData();
		expect(data).toContain(`class="${PAGE_BREAK_CLASS}"`);
		expect(data).toContain('data-editor-clone-page-break="true"');
		expect(data).not.toContain('style=');
		expect(data).not.toContain('page-break-after');
		await editor.destroy();
	});

	it('row 9792 / reference-editor#9385: upcasts page-break styles without requiring exact children', async () => {
		const editor = await TestEditor.create({}, [PageBreakEditing]);
		editor.setData('<p>A</p><div style="page-break-after: always"><span style="display:none">x</span></div><p>B</p>');
		const root = editor.model.getRoot('main')!;

		expect((root.getChild(1) as model.Element).name).toBe(PAGE_BREAK_MODEL);
		expect(editor.getData()).toContain(`data-editor-clone-page-break="true"`);
		await editor.destroy();
	});

	it('row 10663 / reference-editor#10652 can hide the editing-only page break preview chrome', async () => {
		const editor = await TestEditor.create({ pageBreak: { showPreview: false } }, [PageBreakEditing]);
		editor.setData('<p>A</p><div class="page-break"></div><p>B</p>');
		editor.editing.forceRender();
		const pageBreak = editor.model.getRoot('main')!.getChild(1) as model.Element;
		const viewElement = editor.editing.conversion.mapper.toViewElement(pageBreak);

		expect(viewElement?.getAttribute('class')).toContain(PAGE_BREAK_CLASS);
		expect(viewElement?.getAttribute('class')).not.toContain('editor-page-break-widget');
		expect(editor.getData()).toContain(`class="${PAGE_BREAK_CLASS}"`);

		await editor.destroy();
	});

	it('inserts a page break after the current block and moves caret to a following paragraph', async () => {
		const editor = await TestEditor.create({}, [PageBreakEditing]);
		editor.setData('<p>A</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.execute(PAGE_BREAK_COMMAND);

		expect((root.getChild(1) as model.Element).name).toBe(PAGE_BREAK_MODEL);
		expect((root.getChild(2) as model.Element).name).toBe('paragraph');
		expect(editor.getData()).toContain(PAGE_BREAK_CLASS);
		await editor.destroy();
	});

	it('row 7450 / reference-editor#6019: page-break insertion is tracked in suggestion mode', async () => {
		const editor = await TestEditor.create(
			{ trackChanges: { enabled: true, currentUser: { id: 'alice', name: 'Alice' } } },
			[PageBreakEditing, TrackChangesEditing],
		);
		editor.setData('<p>A</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(PAGE_BREAK_COMMAND);

		const pageBreak = root.getChild(1) as model.Element;
		const trackChanges = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		expect(pageBreak.name).toBe(PAGE_BREAK_MODEL);
		expect(trackChanges.repository.pendingSuggestions).toHaveLength(1);
		expect(trackChanges.repository.pendingSuggestions[0]?.proposedText).toBe('page break');
		expect([...editor.model.markers.getAll()].some(marker => marker.getRange().start.nodeAfter === pageBreak)).toBe(true);

		await editor.destroy();
	});

	it("row 7682 / reference-editor#6264: page break command is disabled inside table cells", async () => {
		const editor = await TestEditor.create({}, [TestTableLikeEditing, PageBreakEditing]);
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			for (const child of [...root.getChildren()]) writer.remove(child);
			const table = writer.createElement('table');
			const row = writer.createElement('tableRow');
			const cell = writer.createElement('tableCell');
			const paragraph = writer.createElement('paragraph');
			writer.appendText('Cell', paragraph);
			writer.append(paragraph, cell);
			writer.append(cell, row);
			writer.append(row, table);
			writer.append(table, root);
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		const command = editor.commands.get(PAGE_BREAK_COMMAND)!;
		command.refresh();

		expect(command.isEnabled).toBe(false);
		editor.execute(PAGE_BREAK_COMMAND);
		expect([...root.getChildren()].map(child => (child as model.Element).name)).toEqual(['table']);
		await editor.destroy();
	});

	it('registers a toolbar button bound to the command', async () => {
		const editor = await TestEditor.create({}, [PageBreak]);
		expect(editor.ui.componentFactory.has(PAGE_BREAK_COMMAND)).toBe(true);
		const button = editor.ui.componentFactory.create(PAGE_BREAK_COMMAND);
		button.render();
		expect(button.element?.getAttribute('aria-label')).toBe('Page break');
		await editor.destroy();
	});
});
