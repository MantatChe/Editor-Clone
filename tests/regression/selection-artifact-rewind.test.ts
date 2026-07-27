// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { debug, model, view } from '@editor-clone/engine';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';
import {
	dispatchInsertParagraph,
	dispatchStaleInsertAtTextEnd,
	dispatchStaleSuffixInsert,
	getAdmonitionBodyTextNode,
	getDetailsBodyTextNode,
	insertAdmonitionWithBodyCaret,
	insertDetailsWithBodyCaret,
	paragraphChildOrder,
	rootChildOrder,
	seedNativeCaretInPrefixText,
	seedViewCaretAfterInlineMath,
	setupBlockMathSuffixScenario,
	setupInlineMathSuffixScenario,
} from './_helpers.js';

describe('P0-S12 regression — stale DOM selection must not rewind model caret', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});

	it('keeps the caret after trailing spaces when a stale view selection arrives', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>Hello world.</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		let textNode = editable.querySelector('p')!.firstChild as Text;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 12));
		});
		editor.editing.forceRender();

		for (let i = 0; i < 2; i++) {
			const caret = editor.model.selection.getFirstPosition()!.offset;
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

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(14);
		expect(editor.getData()).toBe('<p>Hello world.  </p>');

		const viewDoc = editor.editing.view;
		const viewP = viewDoc.getRoot('main')!.getChild(0) as view.ContainerElement;
		const stale = new view.ViewSelection();
		stale._setTo(new view.ViewPosition(viewP, 11), new view.ViewPosition(viewP, 11), false);
		viewDoc.fire('selectionchange', stale);

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(14);
	});

	it('rolls back the view/native selection after rejecting a stale artifact rewind', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>Hello world.</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		let textNode = editable.querySelector('p')!.firstChild as Text;

		editable.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 12));
		});
		editor.editing.forceRender();

		for (let i = 0; i < 2; i++) {
			const caret = editor.model.selection.getFirstPosition()!.offset;
			textNode = editable.querySelector('p')!.firstChild as Text;
			dispatchInputEvent(editable, 'beforeinput', {
				inputType: 'insertText',
				data: ' ',
				targetRange: { start: caret, end: caret, textNode },
			});
		}

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(14);
		textNode = editable.querySelector('p')!.firstChild as Text;

		const viewDoc = editor.editing.view;
		const viewP = viewDoc.getRoot('main')!.getChild(0) as view.ContainerElement;
		const stale = new view.ViewSelection();
		stale._setTo(new view.ViewPosition(viewP, 1), new view.ViewPosition(viewP, 1), false);

		// SelectionObserver/InputObserver update the view selection before
		// firing the delegated `selectionchange`; model-side skip guards must
		// therefore also put the view/native caret back on the accepted model
		// position. Otherwise the next beforeinput starts from the rejected
		// offset and inserts into the middle of the word.
		viewDoc.selection._setSelection(stale);
		viewDoc.fire('selectionchange', stale);

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(14);
		expect(viewDoc.selection.focus!.offset).toBe(14);
		expect(window.getSelection()!.focusNode).toBe(textNode);
		expect(window.getSelection()!.focusOffset).toBe(14);

		textNode = editable.querySelector('p')!.firstChild as Text;
		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: 'x',
			targetRange: { start: 14, end: 14, textNode },
		});

		expect(editor.getData()).toBe('<p>Hello world.  x</p>');
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(15);
	});

	it('types into the new paragraph after Enter when getTargetRanges still points at the previous block', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>Hello world.</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;

		editable.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		editor.editing.forceRender();

		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertParagraph',
		});
		editor.editing.forceRender();

		const paragraphs = editable.querySelectorAll('p');
		expect(paragraphs).toHaveLength(2);
		expect(editor.getData()).toBe('<p>Hello world.</p><p></p>');

		const nativeSel = window.getSelection()!;
		nativeSel.removeAllRanges();
		const liveRange = document.createRange();
		liveRange.setStart(editable, 1);
		liveRange.collapse(true);
		nativeSel.addRange(liveRange);

		const staleText = paragraphs[0]!.firstChild as Text;
		dispatchInputEvent(editable, 'beforeinput', {
			inputType: 'insertText',
			data: 'd',
			targetRange: { start: 0, end: 0, textNode: staleText },
		});
		dispatchInputEvent(editable, 'input', {
			inputType: 'insertText',
			data: 'd',
		});

		expect(editor.getData()).toBe('<p>Hello world.</p><p>d</p>');
		expect(editor.model.selection.getFirstPosition()!.parent.index).toBe(1);
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(1);
	});

	it('does not classify pointer-down caret moves before mouseup as artifact rewinds', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>Hello world.</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		const p = editable.querySelector('p')!;
		let textNode = p.firstChild as Text;

		editable.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		editor.editing.forceRender();
		await Promise.resolve();
		expect(editor.model.selection.getFirstPosition()!.offset).toBe(12);

		textNode = editable.querySelector('p')!.firstChild as Text;
		editable.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		expect(editor.editing.view.userInitiatedSelection).toBe(true);
		window.getSelection()!.setBaseAndExtent(textNode, 4, textNode, 4);
		document.dispatchEvent(new Event('selectionchange'));
		await Promise.resolve();

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(4);
		expect(editor.editing.view.selection.focus!.offset).toBe(4);

		window.getSelection()!.setBaseAndExtent(textNode, 6, textNode, 6);
		document.dispatchEvent(new Event('selectionchange'));
		await Promise.resolve();

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(6);
		expect(editor.editing.view.selection.focus!.offset).toBe(6);

		p.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
	});

	it('ignores selectionchange microtasks that fired during renderer output', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>Hello world.</p>');
		editor.editing.forceRender();

		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 12));
		});
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const textNode = editable.querySelector('p')!.firstChild as Text;
		const nativeSel = window.getSelection()!;
		nativeSel.setBaseAndExtent(textNode, 8, textNode, 8);

		const viewDoc = editor.editing.view;
		viewDoc._setRendererOutput(true);
		document.dispatchEvent(new Event('selectionchange'));
		viewDoc._setRendererOutput(false);

		await Promise.resolve();

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(12);
	});

	it('does not apply a stale backward selection after user intent was consumed by skip-equal', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>Hello world.</p>');
		editor.editing.forceRender();

		const paragraph = editor.model.getRoot('main')!.getChild(0)!;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 12));
		});
		editor.editing.forceRender();

		const viewDoc = editor.editing.view;
		const viewP = viewDoc.getRoot('main')!.getChild(0) as view.ContainerElement;

		viewDoc._setUserInitiatedSelection(true);
		const noop = new view.ViewSelection();
		noop._setTo(new view.ViewPosition(viewP, 12), new view.ViewPosition(viewP, 12), false);
		viewDoc.fire('selectionchange', noop);

		const stale = new view.ViewSelection();
		stale._setTo(new view.ViewPosition(viewP, 8), new view.ViewPosition(viewP, 8), false);
		viewDoc.fire('selectionchange', stale);

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(12);
	});

	it('applies a backward DOM selection after a user-initiated pointer sync', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p>Hello world.</p>');
		editor.editing.forceRender();

		const paragraph = editor.model.getRoot('main')!.getChild(0)!;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 12));
		});
		editor.editing.forceRender();

		const viewDoc = editor.editing.view;
		const viewP = viewDoc.getRoot('main')!.getChild(0) as view.ContainerElement;
		viewDoc._setUserInitiatedSelection(true);

		const clicked = new view.ViewSelection();
		clicked._setTo(new view.ViewPosition(viewP, 7), new view.ViewPosition(viewP, 7), false);
		viewDoc.fire('selectionchange', clicked);

		expect(editor.model.selection.getFirstPosition()!.offset).toBe(7);
	});

	it('does not echo-render DOM-origin expanded selections back into the native selection', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		editor.setData('<p><strong>H    edawd</strong>law wdd</p>');
		editor.editing.forceRender();

		const editable = editor.ui.view.editableView.element!;
		const strongText = editable.querySelector('strong')!.firstChild as Text;
		editable.focus();
		window.getSelection()!.setBaseAndExtent(strongText, 6, strongText, 9);

		const domConverter = (editor as unknown as { _domConverter: view.DomConverter })._domConverter;
		const viewSelection = view.readNativeSelectionToViewSelection(editable, domConverter)!;
		const viewDoc = editor.editing.view;

		debug.enableInputProbes(false);
		debug.clearInputProbes();
		try {
			viewDoc.selection._setSelection(viewSelection);
			viewDoc.fire('selectionchange', viewSelection);

			const range = editor.model.selection.getFirstRange()!;
			expect(range.start.offset).toBe(6);
			expect(range.end.offset).toBe(9);
			expect(editor.model.selection.isCollapsed).toBe(false);

			const writes = debug
				.getInputProbeBuffer()
				.filter(
					entry =>
						entry.tag === 'renderer:selection' && (entry.data as { action?: unknown }).action === 'write',
				);
			expect(writes).toHaveLength(0);
		} finally {
			debug.disableInputProbes(false);
			debug.clearInputProbes();
		}
	});

	const MATH_SUFFIX_ORDER = ['Prefix ', 'math', 'suffix'] as const;

	it.each([
		{
			label: 'stale insertText target',
			prepare: async () => {},
		},
		{
			label: 'engine view caret after widget',
			prepare: async ({ editor }: { editor: ClassicEditor }) => {
				seedViewCaretAfterInlineMath(editor);
			},
		},
		{
			label: 'native selectionchange in prefix text',
			prepare: async ({ prefixDom }: { prefixDom: Text }) => {
				seedNativeCaretInPrefixText(prefixDom);
				await Promise.resolve();
			},
		},
	])('types suffix after inline math when $label', async ({ prepare }) => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		const { paragraph, editable, prefixDom } = await setupInlineMathSuffixScenario(editor);
		await prepare({ editor, prefixDom });
		dispatchStaleSuffixInsert(editable, prefixDom);
		expect(paragraphChildOrder(paragraph)).toEqual([...MATH_SUFFIX_ORDER]);
	});

	it('types into the new details paragraph when Enter stale target still points at Body text', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		const { editable } = insertDetailsWithBodyCaret(editor);
		dispatchInsertParagraph(editable);
		editor.editing.forceRender();

		dispatchStaleInsertAtTextEnd(editable, getDetailsBodyTextNode(editable), 'Next');
		expect(editor.getData()).toMatch(/<details>[\s\S]*<p>Body<\/p><p>Next<\/p>[\s\S]*<\/details>/);
	});

	it('types into the new admonition paragraph when Enter stale target still points at Body text', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		const { editable } = insertAdmonitionWithBodyCaret(editor);
		dispatchInsertParagraph(editable);
		editor.editing.forceRender();

		dispatchStaleInsertAtTextEnd(editable, getAdmonitionBodyTextNode(editable), 'More');
		expect(editor.getData()).toMatch(/<aside[\s\S]*<p>Body<\/p><p>More<\/p>[\s\S]*<\/aside>/);
	});

	it('types suffix after block math into the following paragraph', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		const { editable, suffixParagraph } = await setupBlockMathSuffixScenario(editor);
		dispatchInputEvent(editable, 'beforeinput', { inputType: 'insertText', data: 'suffix' });
		expect(rootChildOrder(editor)).toEqual(['paragraph', 'math', 'paragraph']);
		expect(paragraphChildOrder(suffixParagraph)).toEqual(['suffix']);
	});

	it('types suffix after block math when stale insertText target stays in prefix text', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		const { editable, suffixParagraph } = await setupBlockMathSuffixScenario(editor);
		const prefixDom = editable.querySelector('p')!.firstChild as Text;
		dispatchStaleSuffixInsert(editable, prefixDom);
		expect(rootChildOrder(editor)).toEqual(['paragraph', 'math', 'paragraph']);
		expect(paragraphChildOrder(suffixParagraph)).toEqual(['suffix']);
	});
});
