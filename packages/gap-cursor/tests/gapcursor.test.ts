// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Enter } from '@editor-clone/enter';
import { model, view } from '@editor-clone/engine';
import { HardBreak } from '@editor-clone/hard-break';
import { Image } from '@editor-clone/image';
import { PageBreak } from '@editor-clone/page-break';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { Undo } from '@editor-clone/undo';
import { GAP_CURSOR_AFTER_ATTRIBUTE, GAP_CURSOR_BEFORE_ATTRIBUTE, GapCursor } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const MEDIA_HTML =
	'<div data-editor-clone-media-embed="true" data-url="https://www.youtube.com/watch?v=dQw4w9WgXcQ"></div>';
const flushCommands = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

function root(editor: TestEditor): model.RootElement {
	return editor.model.getRoot('main')!;
}

function child(editor: TestEditor, index: number): model.Element {
	return root(editor).getChild(index) as model.Element;
}

function setSelectionAt(editor: TestEditor, element: model.Element, offset: number | 'end'): void {
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(element, offset));
	});
}

function setRootSelection(editor: TestEditor, offset: number): void {
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(root(editor), offset));
	});
}

function key(editor: TestEditor, keyName: string): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key: keyName, cancelable: true, bubbles: true });
	editor.editing.view.fire('keydown', event);
	return event;
}

function moveToGapAfterImage(editor: TestEditor): void {
	setSelectionAt(editor, child(editor, 0), 'end');
	key(editor, 'ArrowRight');
	key(editor, 'ArrowRight');
}

function beforeInput(editor: TestEditor, inputType: string, data?: string): InputEvent {
	const event = new InputEvent('beforeinput', { inputType, data, cancelable: true, bubbles: true });
	editor.editing.view.fire('beforeinput', event);
	return event;
}

function viewElement(editor: TestEditor, element: model.Element) {
	return editor.editing.mapper.toViewElement(element)!;
}

describe('GapCursorEditing', () => {
	it('keeps a collapsed root gap selection before and after block objects', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>',
		});
		setRootSelection(editor, 1);

		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(1);
		expect(viewElement(editor, child(editor, 1)).getAttribute(GAP_CURSOR_BEFORE_ATTRIBUTE)).toBe('true');

		setRootSelection(editor, 2);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(2);
		expect(viewElement(editor, child(editor, 1)).getAttribute(GAP_CURSOR_AFTER_ATTRIBUTE)).toBe('true');
		await editor.destroy();
	});

	it('re-applies the visual marker to the current editing view after a forced render', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>',
		});
		setSelectionAt(editor, child(editor, 0), 'end');

		key(editor, 'ArrowRight');
		editor.editing.forceRender();

		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(1);
		expect(viewElement(editor, child(editor, 1)).getAttribute(GAP_CURSOR_BEFORE_ATTRIBUTE)).toBe('true');
		await editor.destroy();
	});

	it('does not touch marker attributes for ordinary text edits outside a gap', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		const plugin = editor.plugins.get('GapCursorEditing') as unknown as {
			_clearVisualMarkerWithWriter: (writer: view.ViewWriter) => void;
		};
		let clears = 0;
		const original = plugin._clearVisualMarkerWithWriter.bind(plugin);
		plugin._clearVisualMarkerWithWriter = (writer: view.ViewWriter) => {
			clears += 1;
			original(writer);
		};

		editor.model.change(writer => writer.insertText('!', {}, child(editor, 0), 'end'));

		expect(clears).toBe(0);
		await editor.destroy();
	});

	it('arrow keys traverse paragraph, table, horizontal-line, image, media, and page-break boundaries', async () => {
		const editor = await TestEditor.create({
			initialData:
				'<p>A</p><table><tr><td><p>T</p></td></tr></table><hr><figure><img src="/x.png" alt="x"></figure>' +
				MEDIA_HTML +
				'<div class="page-break" data-editor-clone-page-break="true"></div><p>Z</p>',
		});
		setSelectionAt(editor, child(editor, 0), 'end');

		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(1);
		expect(viewElement(editor, child(editor, 1)).getAttribute(GAP_CURSOR_BEFORE_ATTRIBUTE)).toBe('true');

		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(2);
		expect(viewElement(editor, child(editor, 1)).getAttribute(GAP_CURSOR_AFTER_ATTRIBUTE)).toBe('true');

		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(3);
		expect(viewElement(editor, child(editor, 2)).getAttribute(GAP_CURSOR_AFTER_ATTRIBUTE)).toBe('true');

		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(4);
		expect(viewElement(editor, child(editor, 3)).getAttribute(GAP_CURSOR_AFTER_ATTRIBUTE)).toBe('true');

		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(5);
		expect(viewElement(editor, child(editor, 4)).getAttribute(GAP_CURSOR_AFTER_ATTRIBUTE)).toBe('true');

		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(6);
		expect(viewElement(editor, child(editor, 5)).getAttribute(GAP_CURSOR_AFTER_ATTRIBUTE)).toBe('true');

		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(child(editor, 6));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);

		expect(key(editor, 'ArrowLeft').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(6);
		expect(viewElement(editor, child(editor, 5)).getAttribute(GAP_CURSOR_AFTER_ATTRIBUTE)).toBe('true');
		await editor.destroy();
	});

	it('moves from a selected object to before/after gap cursor positions', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>',
		});
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(child(editor, 1)));
		});

		expect(key(editor, 'ArrowLeft').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(1);

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(child(editor, 1)));
		});
		expect(key(editor, 'ArrowRight').defaultPrevented).toBe(true);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(2);
		await editor.destroy();
	});

	it('keeps an active gap when the browser echoes a collapsed native caret in the adjacent text block', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>',
		});
		moveToGapAfterImage(editor);
		let selectionChanges = 0;
		let forceRenders = 0;
		const originalForceRender = editor.editing.view.forceRender.bind(editor.editing.view);
		editor.model.selection.on('change:range', () => {
			selectionChanges += 1;
		});
		editor.editing.view.forceRender = () => {
			forceRenders += 1;
			originalForceRender();
		};

		const paragraphAfter = viewElement(editor, child(editor, 2));
		const echoed = new view.ViewSelection();
		echoed._setTo(new view.ViewPosition(paragraphAfter, 0), new view.ViewPosition(paragraphAfter, 0), false);

		const info = editor.editing.view.fire('selectionchange', echoed);

		expect(info.stopped).toBe(true);
		expect(selectionChanges).toBe(0);
		expect(forceRenders).toBe(0);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(2);
		expect(viewElement(editor, child(editor, 1)).getAttribute(GAP_CURSOR_AFTER_ATTRIBUTE)).toBe('true');
		editor.editing.view.forceRender = originalForceRender;
		await editor.destroy();
	});

	it('does not replay exact active gap echoes from the native selection writer', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>',
		});
		moveToGapAfterImage(editor);
		let selectionChanges = 0;
		editor.model.selection.on('change:range', () => {
			selectionChanges += 1;
		});

		const echoed = new view.ViewSelection();
		const viewRoot = editor.editing.view.getRoot('main')!;
		echoed._setTo(new view.ViewPosition(viewRoot, 2), new view.ViewPosition(viewRoot, 2), false);

		const info = editor.editing.view.fire('selectionchange', echoed);

		expect(info.stopped).toBe(true);
		expect(selectionChanges).toBe(0);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(2);
		expect(viewElement(editor, child(editor, 1)).getAttribute(GAP_CURSOR_AFTER_ATTRIBUTE)).toBe('true');
		await editor.destroy();
	});

	it('allows unrelated native root selections to leave an active gap', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>',
		});
		moveToGapAfterImage(editor);

		const clicked = new view.ViewSelection();
		const viewRoot = editor.editing.view.getRoot('main')!;
		clicked._setTo(new view.ViewPosition(viewRoot, 1), new view.ViewPosition(viewRoot, 1), false);

		const info = editor.editing.view.fire('selectionchange', clicked);

		expect(info.stopped).toBe(false);
		await editor.destroy();
	});

	it('typing at a gap inserts a new paragraph at the gap instead of appending to neighbours', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>' },
			[Paragraph, Image, GapCursor, Typing],
		);
		setRootSelection(editor, 1);

		const event = beforeInput(editor, 'insertText', 'x');

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe(
			'<p>A</p><p>x</p><figure class="image"><img src="/x.png" alt="x"></figure><p>B</p>',
		);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(child(editor, 1));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(1);
		await editor.destroy();
	});

	it('printable keydown at a gap inserts before the object before the browser mutates DOM text', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p>A</p><figure><img src="/x.png" alt="x"></figure><p>B</p>' },
			[Paragraph, Image, GapCursor, Typing],
		);
		setRootSelection(editor, 1);

		const event = key(editor, 'x');

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe(
			'<p>A</p><p>x</p><figure class="image"><img src="/x.png" alt="x"></figure><p>B</p>',
		);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(child(editor, 1));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(1);
		await editor.destroy();
	});

	it('Enter at a gap inserts an editable paragraph and remains undoable', async () => {
		const editor = await TestEditor.create(
			{ initialData: '<p>A</p><div class="page-break" data-editor-clone-page-break="true"></div><p>B</p>' },
			[Paragraph, PageBreak, GapCursor, HardBreak, Enter, Undo],
		);
		setRootSelection(editor, 1);

		const event = key(editor, 'Enter');

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe(
			'<p>A</p><p></p><div class="page-break" data-editor-clone-page-break="true"></div><p>B</p>',
		);
		await flushCommands();
		editor.execute('undo');
		expect(editor.getData()).toBe(
			'<p>A</p><div class="page-break" data-editor-clone-page-break="true"></div><p>B</p>',
		);
		await editor.destroy();
	});
});
