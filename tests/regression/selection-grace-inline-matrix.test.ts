// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { view } from '@editor-clone/engine';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

describe('P1 inline regression — post-mutation grace {before|after} × {same|different}-leaf matrix', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	async function createEditor(toolbar: readonly string[] | null = ['superscript']): Promise<ClassicEditor> {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor =
			toolbar === null
				? await ClassicEditor.create(container)
				: await ClassicEditor.create(container, { toolbar: { items: [...toolbar] } });
		return editor;
	}

	function insertTrailingSpacesAtParagraphEnd(ed: ClassicEditor, editable: HTMLElement, paragraphEndOffset: number, count: number): void {
		let textNode = editable.querySelector('p')!.firstChild as Text;
		ed.model.change(writer => {
			writer.setSelection(writer.createPositionAt(ed.model.getRoot('main')!.getChild(0)!, paragraphEndOffset));
		});
		ed.editing.forceRender();

		for (let i = 0; i < count; i++) {
			const caret = ed.model.selection.getFirstPosition()!.offset;
			textNode = editable.querySelector('p')!.firstChild as Text;
			dispatchInputEvent(editable, 'beforeinput', {
				inputType: 'insertText',
				data: ' ',
				targetRange: { start: caret, end: caret, textNode },
			});
			dispatchInputEvent(editable, 'input', {
				inputType: 'insertText',
				data: ' ',
			});
		}
	}

	async function createTypingEditor(): Promise<ClassicEditor> {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		return editor;
	}

	function syncNativeSelection(ed: ClassicEditor, text: Text, start: number, end: number): void {
		const editable = ed.ui.view.editableView.element!;
		editable.focus();
		window.getSelection()!.setBaseAndExtent(text, start, text, end);
		const domConverter = (ed as unknown as { _domConverter: view.DomConverter })._domConverter;
		const viewSelection = view.readNativeSelectionToViewSelection(editable, domConverter);
		expect(viewSelection).not.toBeNull();
		ed.editing.view.selection._setSelection(viewSelection!);
		ed.editing.view.fire('selectionchange', viewSelection!);
	}

	it('accepts wholly-before + different-leaf during grace (H after superscript split)', async () => {
		const ed = await createEditor();
		const editable = ed.ui.view.editableView.element!;

		ed.setData('<p>H2O</p>');
		ed.editing.forceRender();

		let text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 1, 2);
		ed.execute('superscript');
		await Promise.resolve();

		expect(ed.model.selection.getFirstPosition()!.offset).toBe(2);

		text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 0, 0);
		await Promise.resolve();

		expect(ed.model.selection.getFirstPosition()!.offset).toBe(0);
	});

	it('accepts wholly-after + different-leaf during grace (O after superscript split)', async () => {
		const ed = await createEditor();
		const editable = ed.ui.view.editableView.element!;

		ed.setData('<p>H2O</p>');
		ed.editing.forceRender();

		let text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 1, 2);
		ed.execute('superscript');
		await Promise.resolve();
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(2);

		text = editable.querySelector('p')!.firstChild as Text;
		editable.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
		syncNativeSelection(ed, text, 1, 1);
		await Promise.resolve();
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(1);

		const viewDoc = ed.editing.view;
		const viewP = viewDoc.getRoot('main')!.getChild(0) as view.ContainerElement;
		const forward = new view.ViewSelection();
		forward._setTo(new view.ViewPosition(viewP, 2), new view.ViewPosition(viewP, 3), false);
		viewDoc.selection._setSelection(forward);
		viewDoc.fire('selectionchange', forward);
		await Promise.resolve();

		expect(ed.model.selection.getFirstPosition()!.offset).toBe(2);
		expect(ed.model.selection.getLastPosition()!.offset).toBe(3);
	});

	it('rejects wholly-before + same-leaf stale artifact during grace', async () => {
		const ed = await createTypingEditor();
		const editable = ed.ui.view.editableView.element!;

		ed.setData('<p>Hello world.</p>');
		ed.editing.forceRender();
		insertTrailingSpacesAtParagraphEnd(ed, editable, 12, 2);

		expect(ed.model.selection.getFirstPosition()!.offset).toBe(14);

		const viewDoc = ed.editing.view;
		const viewP = viewDoc.getRoot('main')!.getChild(0) as view.ContainerElement;
		const stale = new view.ViewSelection();
		stale._setTo(new view.ViewPosition(viewP, 1), new view.ViewPosition(viewP, 1), false);
		viewDoc.fire('selectionchange', stale);

		expect(ed.model.selection.getFirstPosition()!.offset).toBe(14);
	});

	it('rejects wholly-after + same-leaf stale artifact during grace', async () => {
		const ed = await createTypingEditor();
		const editable = ed.ui.view.editableView.element!;

		ed.setData('<p>Hello world.</p>');
		ed.editing.forceRender();
		insertTrailingSpacesAtParagraphEnd(ed, editable, 12, 2);

		expect(ed.model.selection.getFirstPosition()!.offset).toBe(14);

		const viewDoc = ed.editing.view;
		const viewP = viewDoc.getRoot('main')!.getChild(0) as view.ContainerElement;
		const stale = new view.ViewSelection();
		stale._setTo(new view.ViewPosition(viewP, 11), new view.ViewPosition(viewP, 11), false);
		viewDoc.fire('selectionchange', stale);

		expect(ed.model.selection.getFirstPosition()!.offset).toBe(14);
	});

	it('accepts same-leaf keyboard navigation during grace via userInitiatedSelection', async () => {
		const ed = await createTypingEditor();
		const editable = ed.ui.view.editableView.element!;

		ed.setData('<p>Hello world.</p>');
		ed.editing.forceRender();
		insertTrailingSpacesAtParagraphEnd(ed, editable, 12, 2);

		expect(ed.model.selection.getFirstPosition()!.offset).toBe(14);
		const textNode = editable.querySelector('p')!.firstChild as Text;
		editable.focus();

		editable.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
		syncNativeSelection(ed, textNode, 2, 2);
		await Promise.resolve();

		expect(ed.model.selection.isCollapsed).toBe(true);
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(2);
	});
});
