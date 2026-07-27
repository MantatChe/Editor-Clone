// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { LIST_MODEL } from '@editor-clone/list';
import { LIST_REVERSED_ATTRIBUTE, LIST_START_ATTRIBUTE } from '@editor-clone/list-properties';
import { LIST_LEGAL_STYLE_ATTRIBUTE } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('MultiLevelListEditing', () => {
	it('extends lists with the legal-style attribute', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.checkAttribute(new model.Element(LIST_MODEL), LIST_LEGAL_STYLE_ATTRIBUTE)).toBe(
			true,
		);
		await editor.destroy();
	});

	it('toggles legal-style numbering on nested numbered lists', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>A<ol><li>B<ol><li>C</li></ol></li></ol></li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('legalList')?.refresh();

		editor.execute('legalList');

		expect(list.getAttribute(LIST_LEGAL_STYLE_ATTRIBUTE)).toBe(true);
		expect(editor.getData()).toBe(
			'<ol class="legal-list" data-editor-clone-legal-list="true"><li data-editor-clone-list-number="1"><p>A</p><ol class="editor-legal-list-level" data-editor-clone-legal-list-level="true"><li data-editor-clone-list-number="1.1"><p>B</p><ol class="editor-legal-list-level" data-editor-clone-legal-list-level="true"><li data-editor-clone-list-number="1.1.1">C</li></ol></li></ol></li></ol>',
		);

		editor.execute('legalList');
		expect(list.hasAttribute(LIST_LEGAL_STYLE_ATTRIBUTE)).toBe(false);
		expect(editor.getData()).toBe('<ol><li><p>A</p><ol><li><p>B</p><ol><li>C</li></ol></li></ol></li></ol>');
		await editor.destroy();
	});

	it('row 15070 / reference-editor#17488: changing a legal-style list back to a regular numbered list restores markers', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>A<ol><li>B</li></ol></li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		editor.execute('legalList');
		expect(editor.getData()).toContain('data-editor-clone-legal-list="true"');

		editor.execute('numberedList');

		expect(list.hasAttribute(LIST_LEGAL_STYLE_ATTRIBUTE)).toBe(false);
		expect(editor.getData()).toBe('<ol><li><p>A</p><ol><li>B</li></ol></li></ol>');
		await editor.destroy();
	});

	it('honors root start and reversed properties in legal numbering', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol start="5" reversed="reversed"><li>Five</li><li>Four<ol><li>Nested</li></ol></li></ol>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('legalList')?.refresh();

		editor.execute('legalList');

		expect(editor.getData()).toBe(
			'<ol class="legal-list" data-editor-clone-legal-list="true" start="5" reversed="reversed"><li data-editor-clone-list-number="5">Five</li><li data-editor-clone-list-number="4"><p>Four</p><ol class="editor-legal-list-level" data-editor-clone-legal-list-level="true"><li data-editor-clone-list-number="4.1">Nested</li></ol></li></ol>',
		);

		editor.model.change(writer => {
			writer.setAttribute(LIST_START_ATTRIBUTE, 7, list);
			writer.removeAttribute(LIST_REVERSED_ATTRIBUTE, list);
		});

		expect(editor.getData()).toBe(
			'<ol class="legal-list" data-editor-clone-legal-list="true" start="7"><li data-editor-clone-list-number="7">Five</li><li data-editor-clone-list-number="8"><p>Four</p><ol class="editor-legal-list-level" data-editor-clone-legal-list-level="true"><li data-editor-clone-list-number="8.1">Nested</li></ol></li></ol>',
		);
		await editor.destroy();
	});

	it('row 15096 / reference-editor#17558: legal list start works when preceded by a separate bulleted list', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>Bullet</li></ul><p></p><ol><li>Legal</li></ol>');
		const legalList = editor.model.getRoot('main')!.getChild(2) as model.Element;
		const item = legalList.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));

		editor.execute('legalList');
		editor.execute('listProperties', { start: 2 });

		expect(legalList.getAttribute(LIST_START_ATTRIBUTE)).toBe(2);
		expect(editor.getData()).toBe(
			'<ul><li>Bullet</li></ul><p></p><ol class="legal-list" data-editor-clone-legal-list="true" start="2"><li data-editor-clone-list-number="2">Legal</li></ol>',
		);
		await editor.destroy();
	});

	it('upcasts legal-list data and preserves existing list properties', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ol start="2" class="legal-list" data-editor-clone-legal-list="true"><li>A<ol><li>B</li></ol></li></ol>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(list.getAttribute(LIST_LEGAL_STYLE_ATTRIBUTE)).toBe(true);
		expect(list.getAttribute('listStart')).toBe(2);
		expect(editor.getData()).toBe(
			'<ol class="legal-list" data-editor-clone-legal-list="true" start="2"><li data-editor-clone-list-number="2"><p>A</p><ol class="editor-legal-list-level" data-editor-clone-legal-list-level="true"><li data-editor-clone-list-number="2.1">B</li></ol></li></ol>',
		);
		await editor.destroy();
	});

	it('does not enable legal-style numbering for bulleted lists', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>A</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 0)));
		editor.commands.get('legalList')?.refresh();
		expect(editor.commands.get('legalList')?.isEnabled).toBe(false);
		editor.execute('legalList');
		expect(list.hasAttribute(LIST_LEGAL_STYLE_ATTRIBUTE)).toBe(false);
		await editor.destroy();
	});

	it('registers the legal-style toolbar button', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('legalList')).toBe(true);
		const button = editor.ui.componentFactory.create('legalList');
		button.render();
		expect(button.element?.getAttribute('aria-label')).toBe('Legal-style list');
		await editor.destroy();
	});
});
