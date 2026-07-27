// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { view } from '@editor-clone/engine';

describe('list DOM selection bridge', () => {
	let container: HTMLDivElement | null = null;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it('maps collapsed (ul, n) before a list item to that item text (Linux headless artifact)', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<ul><li>A</li><li>B</li></ul>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const ul = editable.querySelector('ul')!;
		ul.focus();
		window.getSelection()!.setBaseAndExtent(ul, 1, ul, 1);

		const domConverter = (editor as unknown as { _domConverter: view.DomConverter })._domConverter;
		const viewSel = view.readNativeSelectionToViewSelection(editable, domConverter);
		expect(viewSel).not.toBeNull();
		const modelFromView = editor.editing.mapper.toModelPosition(viewSel!.anchor!);
		expect(modelFromView.parent.name).toBe('listItem');
		expect(modelFromView.offset).toBe(0);
		editor.editing.view.fire('selectionchange', viewSel!);

		const position = editor.model.selection.getFirstPosition();
		expect(position?.parent.name).toBe('listItem');
		expect(position?.offset).toBe(0);
	});
});
