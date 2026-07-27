// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { view } from '@editor-clone/engine';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

describe('P0-S12 regression — selection after bold at inline boundary', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	async function createEditor(): Promise<ClassicEditor> {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			toolbar: { items: ['bold'] },
		});
		editor.setData('<p><strong>hello</strong> world</p>');
		editor.editing.forceRender();
		return editor;
	}

	function plainTextNode(root: HTMLElement): Text {
		const p = root.querySelector('p')!;
		const node = [...p.childNodes].find(n => n.nodeType === 3);
		if (!node) throw new Error('missing plain text node');
		return node as Text;
	}

	it('maps plain-text offset 0 after <strong> to model offset 5', async () => {
		const ed = await createEditor();
		const editable = ed.ui.view.editableView.element!;
		const plain = plainTextNode(editable);

		editable.focus();
		window.getSelection()!.setBaseAndExtent(plain, 0, plain, 0);

		const domConverter = (ed as unknown as { _domConverter: view.DomConverter })._domConverter;
		const viewSel = view.readNativeSelectionToViewSelection(editable, domConverter);
		expect(viewSel!.anchor?.offset).toBe(5);

		const modelPos = ed.editing.mapper.toModelPosition(viewSel!.anchor!);
		expect(modelPos.offset).toBe(5);
	});

	it('preserves DOM caret at plain-text offset 0 after model→view render', async () => {
		const ed = await createEditor();
		const editable = ed.ui.view.editableView.element!;
		const paragraph = ed.model.getRoot('main')!.getChild(0)!;

		editable.focus();
		ed.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 5));
		});
		ed.editing.forceRender();

		const nativeSel = window.getSelection()!;
		// Full forceRender rebuilds DOM nodes, so compare against the current
		// plain text node rather than the pre-render object identity.
		expect(nativeSel.focusNode).toBe(plainTextNode(editable));
		expect(nativeSel.focusOffset).toBe(0);
		expect(nativeSel.isCollapsed).toBe(true);
	});

	it('syncs expanded plain-text selection through the selection bridge', async () => {
		const ed = await createEditor();
		const editable = ed.ui.view.editableView.element!;
		const plain = plainTextNode(editable);

		editable.focus();
		window.getSelection()!.setBaseAndExtent(plain, 0, plain, 6);

		const domConverter = (ed as unknown as { _domConverter: view.DomConverter })._domConverter;
		const viewSel = view.readNativeSelectionToViewSelection(editable, domConverter);
		ed.editing.view.fire('selectionchange', viewSel!);

		expect(ed.model.selection.isCollapsed).toBe(false);
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(5);
		expect(ed.model.selection.getLastPosition()!.offset).toBe(11);
	});

	it('maps native caret at the end of a trailing <strong> through the parent offset', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			toolbar: { items: ['bold'] },
		});
		editor.setData('<p>H<strong> asdd . </strong></p>');
		editor.editing.forceRender();

		const ed = editor;
		const editable = ed.ui.view.editableView.element!;
		const paragraph = ed.model.getRoot('main')!.getChild(0)!;
		editable.focus();
		ed.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		ed.editing.forceRender();
		const strongText = editable.querySelector('strong')!.firstChild as Text;

		// Blink/WebKit can report a parent-end caret as the text endpoint inside
		// the final inline wrapper. That DOM point is equivalent to paragraph
		// offset 9, not model offset 8 inside the wrapper's local coordinate
		// system.
		window.getSelection()!.setBaseAndExtent(strongText, strongText.data.length, strongText, strongText.data.length);

		const domConverter = (ed as unknown as { _domConverter: view.DomConverter })._domConverter;
		const viewSel = view.readNativeSelectionToViewSelection(editable, domConverter);
		expect(viewSel!.anchor?.parent).not.toBe(ed.editing.view.getRoot('main')!.getChild(0));
		expect(viewSel!.anchor?.offset).toBe(strongText.data.length);

		const modelPos = ed.editing.mapper.toModelPosition(viewSel!.anchor!);
		expect(modelPos.offset).toBe(paragraph.maxOffset);

		ed.editing.view.fire('selectionchange', viewSel!);
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(paragraph.maxOffset);

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: 'x',
			targetRange: {
				start: strongText.data.length,
				end: strongText.data.length,
				textNode: strongText,
			},
		});

		expect(ed.getData()).toBe('<p>H<strong> asdd . </strong>x</p>');
	});

	it('preserves a caret inside terminal whitespace when the editable uses pre-wrap', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			toolbar: { items: ['bold'] },
		});
		editor.setData('<p>H<strong> asdd . </strong></p>');
		editor.editing.forceRender();

		const ed = editor;
		const editable = ed.ui.view.editableView.element!;
		const paragraph = ed.model.getRoot('main')!.getChild(0)!;
		const strongText = editable.querySelector('strong')!.firstChild as Text;
		const beforeTrailingSpace = strongText.data.length - 1;

		editable.focus();
		window.getSelection()!.setBaseAndExtent(strongText, beforeTrailingSpace, strongText, beforeTrailingSpace);

		const domConverter = (ed as unknown as { _domConverter: view.DomConverter })._domConverter;
		const viewSel = view.readNativeSelectionToViewSelection(editable, domConverter);

		expect(getComputedStyle(editable).whiteSpace).toBe('pre-wrap');
		expect(viewSel!.anchor?.offset).toBe(beforeTrailingSpace);
		ed.editing.view._setUserInitiatedSelection(true);
		ed.editing.view.fire('selectionchange', viewSel!);
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(paragraph.maxOffset - 1);

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: 'x',
			targetRange: {
				start: beforeTrailingSpace,
				end: beforeTrailingSpace,
				textNode: strongText,
			},
		});

		expect(ed.getData()).toBe('<p>H<strong> asdd .x </strong></p>');
	});

	it('treats a full <strong> element-boundary insert target as a caret at the focus edge', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			toolbar: { items: ['bold'] },
		});
		editor.setData('<p>abc <strong>bold</strong></p>');
		editor.editing.forceRender();

		const ed = editor;
		const editable = ed.ui.view.editableView.element!;
		const paragraph = ed.model.getRoot('main')!.getChild(0)!;

		editable.focus();
		ed.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			writer.setSelectionAttribute('bold', true);
		});
		ed.editing.forceRender();
		const currentStrongBeforeInput = editable.querySelector('strong')!;

		// Blink/WebKit can transiently expose a caret at the end of an inline
		// wrapper as a full element-boundary range. The focus edge is the end,
		// so typing must append to the bold run, not jump to its start.
		window.getSelection()!.setBaseAndExtent(currentStrongBeforeInput, 0, currentStrongBeforeInput, 1);
		ed.editing.view._setUserInitiatedSelection(true);
		document.dispatchEvent(new Event('selectionchange'));

		const event = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'x',
			bubbles: true,
			cancelable: true,
		});
		Object.defineProperty(event, 'getTargetRanges', {
			value: () => [
				{
					collapsed: false,
					startContainer: currentStrongBeforeInput,
					startOffset: 0,
					endContainer: currentStrongBeforeInput,
					endOffset: 1,
				},
			],
		});
		editable.dispatchEvent(event);

		expect(ed.getData()).toBe('<p>abc <strong>boldx</strong></p>');
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(paragraph.maxOffset);
		const currentStrong = editable.querySelector('strong')!;
		expect(window.getSelection()!.focusNode).toBe(currentStrong.firstChild);
		expect(window.getSelection()!.focusOffset).toBe('boldx'.length);
	});

	it('keeps the remaining bold text visible after replacing a bold selection with space then backspacing', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			toolbar: { items: ['bold'] },
		});
		editor.setData('<p>aa <strong>BBBBCCCCDDDD</strong> zz</p>');
		editor.editing.forceRender();

		const ed = editor;
		const editable = ed.ui.view.editableView.element!;
		let strongText = editable.querySelector('strong')!.firstChild as Text;

		editable.focus();
		window.getSelection()!.setBaseAndExtent(strongText, 2, strongText, 10);
		const domConverter = (ed as unknown as { _domConverter: view.DomConverter })._domConverter;
		const selectedView = view.readNativeSelectionToViewSelection(editable, domConverter)!;
		ed.editing.view._setUserInitiatedSelection(true);
		ed.editing.view.selection._setSelection(selectedView);
		ed.editing.view.fire('selectionchange', selectedView);
		expect(ed.model.selection.isCollapsed).toBe(false);

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: ' ',
			targetRange: { start: 2, end: 10, textNode: strongText },
		});

		expect(ed.model.selection.isCollapsed).toBe(true);
		expect(ed.ui.view.editableView.element!.querySelector('p')!.textContent).toBe('aa BB DD zz');

		const viewDoc = ed.editing.view;
		const viewP = viewDoc.getRoot('main')!.getChild(0) as view.ContainerElement;
		const firstStrong = [...viewP.getChildren()].find(
			child => child instanceof view.AttributeElement,
		) as view.AttributeElement;
		const stale = new view.ViewSelection();
		stale._setTo(
			new view.ViewPosition(firstStrong, 0),
			new view.ViewPosition(firstStrong, firstStrong.maxOffset),
			false,
		);
		viewDoc.selection._setSelection(stale);
		viewDoc.fire('selectionchange', stale);

		// The stale expanded DOM selection is an artifact of the just-finished
		// insert. The next Backspace must delete only the inserted space, not
		// the old bold selection or the suffix bold run.
		expect(ed.model.selection.isCollapsed).toBe(true);

		strongText = editable.querySelector('strong')!.firstChild as Text;
		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'deleteContentBackward',
			targetRange: {
				start: strongText.data.length,
				end: strongText.data.length,
				textNode: strongText,
			},
		});

		expect(editable.querySelector('p')!.textContent).toBe('aa BBDD zz');
		expect(ed.getData().replace('</strong><strong>', '')).toBe('<p>aa <strong>BBDD</strong> zz</p>');
		expect(ed.model.selection.isCollapsed).toBe(true);
	});

	it('lets the toolbar turn bold off for typing inside an existing bold run', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			toolbar: { items: ['bold'] },
		});
		editor.setData('<p><strong>ab</strong></p>');
		editor.editing.forceRender();

		const ed = editor;
		const editable = ed.ui.view.editableView.element!;
		const strongText = editable.querySelector('strong')!.firstChild as Text;
		const button = [...ed.ui.view.toolbar!.items].find(
			item => item.element?.textContent?.trim() === 'Bold',
		)!.element!;

		editable.focus();
		window.getSelection()!.setBaseAndExtent(strongText, 1, strongText, 1);
		const domConverter = (ed as unknown as { _domConverter: view.DomConverter })._domConverter;
		const viewSelection = view.readNativeSelectionToViewSelection(editable, domConverter)!;
		ed.editing.view._setUserInitiatedSelection(true);
		ed.editing.view.selection._setSelection(viewSelection);
		ed.editing.view.fire('selectionchange', viewSelection);
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(button.getAttribute('aria-pressed')).toBe('true');

		button.click();
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(button.getAttribute('aria-pressed')).toBe('false');

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: 'Z',
			targetRange: { start: 1, end: 1, textNode: strongText },
		});

		expect(ed.getData()).toBe('<p><strong>a</strong>Z<strong>b</strong></p>');
		expect(ed.model.selection.getAttribute('bold')).toBe(false);
	});
});
