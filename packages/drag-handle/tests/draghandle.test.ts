// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { SELECT_BLOCK_COMMAND, getSelectedRootBlocks } from '@editor-clone/block-selection';
import {
	DEFAULT_DRAG_HANDLE_ICON,
	DEFAULT_DRAG_HANDLE_LABEL,
	DRAG_HANDLE_STYLE_ID,
	DRAG_HANDLE_ATTRIBUTE,
	DRAG_HANDLE_ICON_ATTRIBUTE,
	DRAG_HANDLE_LABEL_ATTRIBUTE,
	readDragHandleConfig,
	rootBlockModelNames,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

const MEDIA_HTML =
	'<div data-editor-clone-media-embed="true" data-url="https://www.youtube.com/watch?v=dQw4w9WgXcQ"></div>';

function root(editor: TestEditor): model.RootElement {
	return editor.model.getRoot('main')!;
}

function child(editor: TestEditor, index: number): model.Element {
	return root(editor).getChild(index) as model.Element;
}

function viewElement(editor: TestEditor, element: model.Element) {
	return editor.editing.mapper.toViewElement(element)!;
}

describe('DragHandleEditing', () => {
	it('marks root-level selectable blocks with editing-only handle attributes', async () => {
		const editor = await TestEditor.create({
			initialData:
				'<p>A</p><h2>H</h2><ul><li>item</li></ul><table><tr><td><p>T</p></td></tr></table>' +
				'<figure><img src="/x.png" alt="x"></figure>' +
				MEDIA_HTML +
				'<pre><code>c</code></pre>',
		});

		for (let index = 0; index < root(editor).childCount; index++) {
			const view = viewElement(editor, child(editor, index));
			expect(view.getAttribute(DRAG_HANDLE_ATTRIBUTE)).toBe('true');
			expect(view.getAttribute(DRAG_HANDLE_ICON_ATTRIBUTE)).toBe(DEFAULT_DRAG_HANDLE_ICON);
			expect(view.getAttribute(DRAG_HANDLE_LABEL_ATTRIBUTE)).toBe(DEFAULT_DRAG_HANDLE_LABEL);
		}
		expect(editor.getData()).not.toContain(DRAG_HANDLE_ATTRIBUTE);
		await editor.destroy();
	});

	it('keeps handle attributes after a full editing view render', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure>' });

		editor.editing.forceRender();

		expect(viewElement(editor, child(editor, 0)).getAttribute(DRAG_HANDLE_ATTRIBUTE)).toBe('true');
		expect(viewElement(editor, child(editor, 1)).getAttribute(DRAG_HANDLE_ATTRIBUTE)).toBe('true');
		await editor.destroy();
	});

	it('row 10709 / reference-editor#10724: hides widget selection handles in read-only mode', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure>' });

		expect(viewElement(editor, child(editor, 0)).getAttribute(DRAG_HANDLE_ATTRIBUTE)).toBe('true');
		editor.isReadOnly = true;
		await Promise.resolve();

		expect(viewElement(editor, child(editor, 0)).getAttribute(DRAG_HANDLE_ATTRIBUTE)).toBeUndefined();
		expect(viewElement(editor, child(editor, 1)).getAttribute(DRAG_HANDLE_ATTRIBUTE)).toBeUndefined();
		expect(viewElement(editor, child(editor, 0)).getAttribute('class') ?? '').not.toContain('editor-block-handle');
		expect(viewElement(editor, child(editor, 1)).getAttribute('class') ?? '').not.toContain('editor-block-handle');

		editor.isReadOnly = false;
		await Promise.resolve();
		expect(viewElement(editor, child(editor, 0)).getAttribute(DRAG_HANDLE_ATTRIBUTE)).toBe('true');
		await editor.destroy();
	});

	it('row 14080 / reference-editor#15748: dragHandle.enabled=false leaves widgets undecorated and non-draggable', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure>' + MEDIA_HTML,
			dragHandle: { enabled: false },
		});

		expect(readDragHandleConfig({ enabled: false })).toBe(false);
		for (let index = 0; index < root(editor).childCount; index++) {
			const view = viewElement(editor, child(editor, index));
			expect(view.getAttribute(DRAG_HANDLE_ATTRIBUTE)).toBeUndefined();
			expect(view.getAttribute(DRAG_HANDLE_ICON_ATTRIBUTE)).toBeUndefined();
			expect(view.getAttribute(DRAG_HANDLE_LABEL_ATTRIBUTE)).toBeUndefined();
			expect(view.getAttribute('class') ?? '').not.toContain('editor-block-handle');
		}
		expect(editor.getData()).not.toContain(DRAG_HANDLE_ATTRIBUTE);
		await editor.destroy();
	});

	it('row 15511 / reference-editor#18380: drag drop feedback z-index follows the editor z-index token', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		const style = document.getElementById(DRAG_HANDLE_STYLE_ID);

		expect(style?.textContent).toContain('z-index: var(--ck-z-default, 4)');
		await editor.destroy();
	});

	it('row 13369 / reference-editor#14646: drag handle icon and tooltip label are configurable', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p>',
			dragHandle: { icon: '☰', label: 'Move block' },
		});

		const view = viewElement(editor, child(editor, 0));
		expect(readDragHandleConfig({ icon: '☰', label: 'Move block' })).toMatchObject({
			icon: '☰',
			label: 'Move block',
		});
		expect(view.getAttribute(DRAG_HANDLE_ICON_ATTRIBUTE)).toBe('☰');
		expect(view.getAttribute(DRAG_HANDLE_LABEL_ATTRIBUTE)).toBe('Move block');
		await editor.destroy();
	});

	it('rows 13412/13427 / reference-editor#14712/#14735: drag-handle movement keeps the selected block group as the toolbar target', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p><p>C</p>' });
		const first = child(editor, 0);
		const second = child(editor, 1);
		const plugin = editor.plugins.get('DragHandleEditing') as unknown as {
			_moveBlockSelectionToIndex(block: model.Element, targetIndex: number): void;
		};
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionBefore(first), writer.createPositionAfter(second)));
		});

		plugin._moveBlockSelectionToIndex(first, root(editor).maxOffset);

		expect(editor.getData()).toBe('<p>C</p><p>A</p><p>B</p>');
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema).map(block => block.getChild(0)))
			.toEqual([child(editor, 1).getChild(0), child(editor, 2).getChild(0)]);
		await editor.destroy();
	});

	it('does not rescan root handles for plain text changes', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		const plugin = editor.plugins.get('DragHandleEditing') as unknown as {
			_refreshHandles: () => void;
		};
		let refreshes = 0;
		const original = plugin._refreshHandles.bind(plugin);
		plugin._refreshHandles = () => {
			refreshes += 1;
			original();
		};

		editor.model.change(writer => {
			writer.insertText('!', {}, child(editor, 0), 'end');
		});

		expect(refreshes).toBe(0);
		expect(viewElement(editor, child(editor, 0)).getAttribute(DRAG_HANDLE_ATTRIBUTE)).toBe('true');
		await editor.destroy();
	});

	it('provides a command-backed selection integration for handle clicks', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });

		editor.execute(SELECT_BLOCK_COMMAND, { index: 1 });

		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema)).toEqual([child(editor, 1)]);
		expect(viewElement(editor, child(editor, 1)).getAttribute('data-editor-clone-block-selected')).toBe('true');
		await editor.destroy();
	});

	it('normalizes config and discovers generic root block model names', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><h2>H</h2>' });

		expect(readDragHandleConfig({ gutterPx: 12, insidePx: 6, verticalTolerancePx: 3 })).toMatchObject({
			gutterPx: 12,
			insidePx: 6,
			verticalTolerancePx: 3,
		});
		expect(rootBlockModelNames(editor.model.schema)).toEqual(
			expect.arrayContaining(['paragraph', 'heading2', 'table', 'image', 'mediaEmbed', 'codeBlock']),
		);
		await editor.destroy();
	});
});
