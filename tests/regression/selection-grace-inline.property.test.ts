// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { view } from '@editor-clone/engine';

const RUNS = Number.parseInt(process.env.EDITOR_INLINE_SELECTION_RUNS ?? (process.env.CI ? '40' : '60'), 10);

type NativeTarget = {
	readonly modelOffset: number;
	readonly pick: (editable: HTMLElement) => { readonly text: Text; readonly offset: number };
};

const H2O_TARGETS: readonly NativeTarget[] = [
	{
		modelOffset: 0,
		pick: editable => {
			const text = editable.querySelector('p')!.firstChild as Text;
			return { text, offset: 0 };
		},
	},
	{
		modelOffset: 1,
		pick: editable => {
			const text = editable.querySelector('p')!.firstChild as Text;
			return { text, offset: 1 };
		},
	},
	{
		modelOffset: 2,
		pick: editable => {
			const inline = editable.querySelector('sup')!;
			const text = inline.firstChild as Text;
			return { text, offset: 1 };
		},
	},
];

describe('P1 inline regression — native selection converges after inline split (property)', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	function syncNativeCollapsed(ed: ClassicEditor, text: Text, offset: number): void {
		const editable = ed.ui.view.editableView.element!;
		editable.focus();
		window.getSelection()!.setBaseAndExtent(text, offset, text, offset);
		const domConverter = (ed as unknown as { _domConverter: view.DomConverter })._domConverter;
		const viewSelection = view.readNativeSelectionToViewSelection(editable, domConverter);
		expect(viewSelection).not.toBeNull();
		ed.editing.view.selection._setSelection(viewSelection!);
		ed.editing.view.fire('selectionchange', viewSelection!);
	}

	it('maps collapsed native targets on H2O after superscript split', async () => {
		await fc.assert(
			fc.asyncProperty(fc.constantFrom(...H2O_TARGETS), async target => {
				container = document.createElement('div');
				document.body.appendChild(container);
				editor = await ClassicEditor.create(container, {
					toolbar: { items: ['superscript'] },
				});
				editor.setData('<p>H2O</p>');
				editor.editing.forceRender();

				const editable = editor.ui.view.editableView.element!;
				const text = editable.querySelector('p')!.firstChild as Text;
				editable.focus();
				window.getSelection()!.setBaseAndExtent(text, 1, text, 2);
				const domConverter = (editor as unknown as { _domConverter: view.DomConverter })._domConverter;
				const viewSelection = view.readNativeSelectionToViewSelection(editable, domConverter);
				expect(viewSelection).not.toBeNull();
				editor.editing.view.selection._setSelection(viewSelection!);
				editor.editing.view.fire('selectionchange', viewSelection!);
				editor.execute('superscript');
				await Promise.resolve();
				expect(editor.getData()).toBe('<p>H<sup>2</sup>O</p>');

				const { text: targetText, offset } = target.pick(editable);
				syncNativeCollapsed(editor, targetText, offset);

				await Promise.resolve();
				expect(editor.model.selection.isCollapsed).toBe(true);
				expect(editor.model.selection.getFirstPosition()!.offset).toBe(target.modelOffset);
			}),
			{ numRuns: RUNS },
		);
	});
});
