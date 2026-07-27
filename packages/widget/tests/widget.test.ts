// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Editor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import {
	EDITOR_WIDGET_ATTRIBUTE,
	EDITOR_WIDGET_EDITABLE_ATTRIBUTE,
	EDITOR_WIDGET_EDITABLE_CLASS,
	EDITOR_WIDGET_FAKE_SELECTION_CLASS,
	EDITOR_WIDGET_HANDLE_CLASS,
	INSERT_PARAGRAPH_BEFORE_WIDGET_COMMAND,
	INSERT_PARAGRAPH_AFTER_WIDGET_COMMAND,
	Widget,
	WidgetToolbarRepository,
	applyWidgetResize,
	beginWidgetResize,
	createWidgetSelectionHandle,
	createWidgetTypeAroundButton,
	getSelectedWidgetElement,
	isWidgetEditableViewElement,
	isWidgetViewElement,
	setWidgetFakeSelection,
	toInlineWidget,
	toWidget,
	toWidgetEditable,
	updateWidgetResize,
} from '../src/index.js';

class WidgetTestEditor extends Editor {
	static async create(): Promise<WidgetTestEditor> {
		const editor = new WidgetTestEditor({ plugins: [Widget] });
		editor.model.schema.register('paragraph', { inheritAllFrom: '$block' });
		editor.model.schema.register('imageBlock', { inheritAllFrom: '$blockObject' });
		editor.model.schema.register('list', { allowIn: '$root', allowChildren: 'listItem', isBlock: true });
		editor.model.schema.register('listItem', { allowIn: 'list', allowChildren: '$text', isBlock: true });
		editor.model.schema.register('outerWidget', { inheritAllFrom: '$blockObject', allowChildren: 'innerWidget' });
		editor.model.schema.register('innerWidget', {
			allowIn: 'outerWidget',
			isObject: true,
			isContent: true,
			isSelectable: true,
		});
		editor.conversion.for('upcast').elementToElement({ view: 'p', model: 'paragraph' });
		editor.conversion.for('dataDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		editor.conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		await editor._bootstrap();
		return editor;
	}
}

describe('widget helpers and plugins', () => {
	it('marks editing-view elements as block, inline, selected, and type-around widgets', () => {
		const writer = new view.DowncastWriter(null);
		const figure = writer.createContainerElement('figure', { class: 'image' });

		toWidget(writer, figure, { label: 'Image widget', className: 'editor-image', inline: false });

		expect(figure.getAttribute('class')).toBe('image editor-widget editor-image');
		expect(figure.getAttribute(EDITOR_WIDGET_ATTRIBUTE)).toBe('true');
		expect(figure.getAttribute('contenteditable')).toBe('false');
		expect(figure.getAttribute('role')).toBe('group');
		expect(figure.getAttribute('aria-label')).toBe('Image widget');
		expect(isWidgetViewElement(figure)).toBe(true);

		toInlineWidget(writer, figure, { label: 'Inline image' });
		expect(figure.getAttribute('role')).toBe('img');
		expect(figure.getAttribute('class')).toContain('editor-widget_inline');
		expect(figure.getAttribute('style')).toContain('display:inline-block');
		expect(figure.getAttribute('style')).toContain('vertical-align:middle');

		const handle = createWidgetSelectionHandle(writer, 'Select image');
		expect(handle.name).toBe('span');
		expect(handle.getAttribute('class')).toBe(EDITOR_WIDGET_HANDLE_CLASS);
		expect(handle.getAttribute('aria-hidden')).toBe('true');

		const before = createWidgetTypeAroundButton(writer, 'before');
		expect(before.getAttribute('data-editor-clone-widget-type-around')).toBe('before');
	});

	it('row 13200 / reference-editor#14388: inline widgets with raw SVG content keep an after-widget caret box', () => {
		const writer = new view.DowncastWriter(null);
		const wrapper = writer.createContainerElement('span', { style: 'color:red' });
		const rawIcon = new view.RawElement(null, 'i');
		writer.setAttribute(rawIcon, 'id', 'foo-1234');
		writer.append(wrapper, rawIcon);

		toInlineWidget(writer, wrapper, { label: 'SVG inline widget' });

		expect(wrapper.getAttribute('role')).toBe('img');
		expect(wrapper.getAttribute('contenteditable')).toBe('false');
		expect(wrapper.getAttribute('style')).toContain('color:red');
		expect(wrapper.getAttribute('style')).toContain('display:inline-block');
		expect(wrapper.getAttribute('style')).toContain('vertical-align:middle');
		expect(wrapper.getAttribute('style')).toContain('line-height:0');
	});

	it('row 11598 / reference-editor#11936: type-around buttons expose screen-reader labels and button role', () => {
		const writer = new view.DowncastWriter(null);
		const before = createWidgetTypeAroundButton(writer, 'before');
		const after = createWidgetTypeAroundButton(writer, 'after');

		expect(before.getAttribute('role')).toBe('button');
		expect(before.getAttribute('aria-label')).toBe('Insert paragraph before widget');
		expect(after.getAttribute('role')).toBe('button');
		expect(after.getAttribute('aria-label')).toBe('Insert paragraph after widget');
	});

	it('row 11614 / reference-editor#11959: widgets announce the keyboard shortcut for their contextual toolbar', () => {
		const writer = new view.DowncastWriter(null);
		const figure = writer.createContainerElement('figure', { class: 'image' });

		toWidget(writer, figure, { label: 'Image widget' });

		expect(figure.getAttribute('aria-label')).toBe('Image widget');
		expect(figure.getAttribute('aria-keyshortcuts')).toBe('Alt+F10');
		expect(figure.getAttribute('aria-description')).toContain('Alt+F10');
		expect(figure.getAttribute('aria-description')).toContain('toolbar');
	});

	it('adds fake-selection class without copying it to data downcast callers', () => {
		const writer = new view.DowncastWriter(null);
		const figure = writer.createContainerElement('figure');
		toWidget(writer, figure);
		setWidgetFakeSelection(writer, figure, true, 'Selected image');
		expect(figure.getAttribute('class')).toContain(EDITOR_WIDGET_FAKE_SELECTION_CLASS);
	});

	it('row 10736 / reference-editor#10760: nested widget editable remains editable inside a non-editable widget', () => {
		const writer = new view.DowncastWriter(null);
		const figure = writer.createContainerElement('figure');
		const caption = writer.createEditableElement('figcaption');
		writer.append(figure, caption);

		toWidget(writer, figure, { label: 'Published custom widget' });
		toWidgetEditable(writer, caption, { label: 'Widget caption', className: 'custom-caption' });

		expect(figure.getAttribute('contenteditable')).toBe('false');
		expect(caption.getAttribute('contenteditable')).toBe('true');
		expect(caption.getAttribute('role')).toBe('textbox');
		expect(caption.getAttribute(EDITOR_WIDGET_EDITABLE_ATTRIBUTE)).toBe('true');
		expect(caption.getAttribute('class')).toContain(EDITOR_WIDGET_EDITABLE_CLASS);
		expect(caption.getAttribute('class')).toContain('custom-caption');
		expect(isWidgetEditableViewElement(caption)).toBe(true);
	});

	it('type-around command inserts a paragraph after a selected block widget', async () => {
		const editor = await WidgetTestEditor.create();
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.append(writer.createElement('imageBlock'), root);
			const image = root.getChild(0) as model.Element;
			writer.setSelection(model.Range.createOn(image));
		});

		const inserted = editor.execute(INSERT_PARAGRAPH_AFTER_WIDGET_COMMAND) as model.Element | null;

		expect(inserted?.name).toBe('paragraph');
		expect(editor.model.getRoot('main')!.childCount).toBe(2);
		expect((editor.model.selection.getFirstPosition()?.parent as model.Element).name).toBe('paragraph');
		await editor.destroy();
	});

	it('row 7841 / reference-editor#6424: type-around can insert content before a selected widget', async () => {
		const editor = await WidgetTestEditor.create();
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.append(writer.createElement('imageBlock'), root);
			const image = root.getChild(0) as model.Element;
			writer.setSelection(model.Range.createOn(image));
		});

		const inserted = editor.execute(INSERT_PARAGRAPH_BEFORE_WIDGET_COMMAND) as model.Element | null;
		const root = editor.model.getRoot('main')!;
		expect(inserted?.name).toBe('paragraph');
		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect((root.getChild(1) as model.Element).name).toBe('imageBlock');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(0));
		await editor.destroy();
	});

	it('row 14937 / reference-editor#17224: type-around before a widget after a list inserts a paragraph outside the list', async () => {
		const editor = await WidgetTestEditor.create();
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			const list = writer.createElement('list');
			const item = writer.createElement('listItem');
			writer.insertText('Item', {}, item, 0);
			writer.append(item, list);
			writer.append(list, root);
			writer.append(writer.createElement('imageBlock'), root);
			const image = root.getChild(1) as model.Element;
			writer.setSelection(model.Range.createOn(image));
		});

		const inserted = editor.execute(INSERT_PARAGRAPH_BEFORE_WIDGET_COMMAND) as model.Element | null;
		const root = editor.model.getRoot('main')!;

		expect(inserted?.name).toBe('paragraph');
		expect((root.getChild(0) as model.Element).name).toBe('list');
		expect((root.getChild(1) as model.Element).name).toBe('paragraph');
		expect((root.getChild(2) as model.Element).name).toBe('imageBlock');
		expect(((root.getChild(0) as model.Element).getChild(0) as model.Element).name).toBe('listItem');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(1));
		await editor.destroy();
	});

	it('WidgetKeystrokes deletes selected widgets and selects adjacent widgets with arrow keys', async () => {
		const editor = await WidgetTestEditor.create();
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.append(writer.createElement('imageBlock'), root);
			writer.append(writer.createElement('imageBlock'), root);
			writer.setSelection(writer.createPositionAt(root, 0));
		});

		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'ArrowRight' }));
		expect(getSelectedWidgetElement(editor.model.selection, editor.model.schema)?.name).toBe('imageBlock');
		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Delete' }));
		expect(editor.model.getRoot('main')!.childCount).toBe(1);
		await editor.destroy();
	});

	it('row 15024 / reference-editor#17387: Shift+arrow extends a boundary selection across an image', async () => {
		const editor = await WidgetTestEditor.create();
		let paragraph: model.Element | null = null;
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			paragraph = writer.createElement('paragraph');
			writer.insertText('text', {}, paragraph, 0);
			writer.append(paragraph, root);
			writer.append(writer.createElement('imageBlock'), root);
			// Caret at the end of the paragraph, then extend right over the image.
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		const event = new KeyboardEvent('keydown', {
			key: 'ArrowRight',
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		});
		editor.editing.view.fire('keydown', event);

		const range = editor.model.selection.getFirstRange()!;
		expect(range.isCollapsed).toBe(false);
		expect(range.start.parent).toBe(paragraph);
		expect(range.start.offset).toBe(4);
		expect(range.end.parent).toBe(editor.model.getRoot('main'));
		expect(range.end.offset).toBe(2);
		await editor.destroy();
	});

	it('row 15146 / reference-editor#17658: Shift+Left immediately after an image selects the image', async () => {
		const editor = await WidgetTestEditor.create();
		let paragraph: model.Element | null = null;
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.append(writer.createElement('imageBlock'), root);
			paragraph = writer.createElement('paragraph');
			writer.insertText('after', {}, paragraph, 0);
			writer.append(paragraph, root);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});

		const event = new KeyboardEvent('keydown', {
			key: 'ArrowLeft',
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		});
		editor.editing.view.fire('keydown', event);

		const range = editor.model.selection.getFirstRange()!;
		expect(range.isCollapsed).toBe(false);
		expect(range.start.parent).toBe(editor.model.getRoot('main'));
		expect(range.start.offset).toBe(0);
		expect(range.end.parent).toBe(paragraph);
		expect(range.end.offset).toBe(0);
		await editor.destroy();
	});

	it('row 10742 / reference-editor#10772: deleting a selected nested widget is handled once and does not remove the parent widget', async () => {
		const editor = await WidgetTestEditor.create();
		let lowerPriorityDeleteCalls = 0;
		editor.editing.view.on(
			'keydown',
			() => {
				lowerPriorityDeleteCalls++;
			},
			{ priority: 'low' },
		);
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			const outer = writer.createElement('outerWidget');
			const inner = writer.createElement('innerWidget');
			writer.append(outer, root);
			writer.append(inner, outer);
			writer.setSelection(model.Range.createOn(inner));
		});
		const outer = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inner = outer.getChild(0) as model.Element;

		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Delete' }));

		expect(editor.model.getRoot('main')!.getChild(0)).toBe(outer);
		expect(outer.childCount).toBe(0);
		expect(inner.parent).not.toBe(outer);
		expect(lowerPriorityDeleteCalls).toBe(0);
		await editor.destroy();
	});

	it('WidgetToolbarRepository matches selected widget definitions', async () => {
		const editor = await WidgetTestEditor.create();
		const repo = editor.plugins.get(WidgetToolbarRepository) as WidgetToolbarRepository;
		repo.register('image', { modelNames: ['imageBlock'], items: [], label: 'Image tools' });
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.append(writer.createElement('imageBlock'), root);
			writer.setSelection(model.Range.createOn(root.getChild(0)!));
		});

		expect(repo.refresh()).toMatchObject({ toolbar: 'image' });
		repo.unregister('image');
		expect(repo.refresh()).toBeNull();
		await editor.destroy();
	});

	it('row 12198 / reference-editor#12782: WidgetToolbarRepository stays closed in read-only mode', async () => {
		const editor = await WidgetTestEditor.create();
		const repo = editor.plugins.get(WidgetToolbarRepository) as WidgetToolbarRepository;
		repo.register('image', { modelNames: ['imageBlock'], items: [], label: 'Image tools' });
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.append(writer.createElement('imageBlock'), root);
			writer.setSelection(model.Range.createOn(root.getChild(0)!));
		});

		expect(repo.refresh()).toMatchObject({ toolbar: 'image' });

		editor.enableReadOnlyMode('row-12198');

		expect(repo.currentTarget).toBeNull();
		expect(repo.refresh()).toBeNull();

		editor.disableReadOnlyMode('row-12198');
		expect(repo.refresh()).toMatchObject({ toolbar: 'image' });
		await editor.destroy();
	});

	it('WidgetResize computes and applies pointer deltas', () => {
		const element = document.createElement('div');
		Object.defineProperty(element, 'offsetWidth', { value: 100 });
		Object.defineProperty(element, 'offsetHeight', { value: 50 });
		element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 50);
		const session = beginWidgetResize(element, { clientX: 10, clientY: 10 } as PointerEvent);
		const result = updateWidgetResize(session, { clientX: 25, clientY: 35 } as PointerEvent);
		expect(result).toEqual({ width: 115, height: 75 });
		applyWidgetResize(element, result);
		expect(element.style.width).toBe('115px');
		expect(element.style.height).toBe('75px');
	});
});
