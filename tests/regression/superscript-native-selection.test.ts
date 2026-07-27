// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { view } from '@editor-clone/engine';

describe('P1 inline regression — native selection after superscript split', () => {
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
			toolbar: { items: ['bold', 'superscript'] },
		});
		editor.setData('<p>H2O</p>');
		editor.editing.forceRender();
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

	it('maps native selection on H after superscripting 2 through the selection bridge', async () => {
		const ed = await createEditor();
		const editable = ed.ui.view.editableView.element!;

		let text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 1, 2);
		ed.execute('superscript');
		await Promise.resolve();

		expect(ed.getData()).toBe('<p>H<sup>2</sup>O</p>');
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(2);

		text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 0, 1);

		await Promise.resolve();
		await Promise.resolve();

		expect(ed.model.selection.isCollapsed).toBe(false);
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(0);
		expect(ed.model.selection.getLastPosition()!.offset).toBe(1);
	});

	it('lets bold apply to H via native selection after superscripting 2', async () => {
		const ed = await createEditor();
		const editable = ed.ui.view.editableView.element!;

		let text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 1, 2);
		ed.execute('superscript');
		await Promise.resolve();

		text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 0, 1);
		await Promise.resolve();
		await Promise.resolve();

		ed.execute('bold');
		expect(ed.getData()).toBe('<p><strong>H</strong><sup>2</sup>O</p>');
	});

	it('maps collapsed native caret on H after superscripting 2', async () => {
		const ed = await createEditor();
		const editable = ed.ui.view.editableView.element!;

		let text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 1, 2);
		ed.execute('superscript');
		await Promise.resolve();

		text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 0, 0);
		await Promise.resolve();
		await Promise.resolve();

		expect(ed.model.selection.isCollapsed).toBe(true);
		expect(ed.model.selection.getFirstPosition()!.offset).toBe(0);
	});

	it('syncs native selection via SelectionObserver after superscript split', async () => {
		const ed = await createEditor();
		const editable = ed.ui.view.editableView.element!;

		let text = editable.querySelector('p')!.firstChild as Text;
		syncNativeSelection(ed, text, 1, 2);
		ed.execute('superscript');
		await Promise.resolve();

		text = editable.querySelector('p')!.firstChild as Text;
		editable.focus();
		window.getSelection()!.setBaseAndExtent(text, 0, text, 1);
		document.dispatchEvent(new Event('selectionchange'));
		await Promise.resolve();

		expect(ed.model.selection.getFirstPosition()!.offset).toBe(0);
		expect(ed.model.selection.getLastPosition()!.offset).toBe(1);
	});
});
