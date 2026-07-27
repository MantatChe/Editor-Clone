// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { model } from '@editor-clone/engine';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

type EditorCommandName =
	| 'alignment'
	| 'blockQuote'
	| 'bold'
	| 'bookmark'
	| 'bulletedList'
	| 'cellProperties'
	| 'code'
	| 'codeBlock'
	| 'heading'
	| 'highlight'
	| 'horizontalLine'
	| 'indent'
	| 'insertImage'
	| 'insertTable'
	| 'insertTableColumnRight'
	| 'insertTableRowBelow'
	| 'italic'
	| 'legalList'
	| 'lineHeight'
	| 'link'
	| 'listProperties'
	| 'listStyle'
	| 'mergeTableCells'
	| 'numberedList'
	| 'outdent'
	| 'paragraph'
	| 'redo'
	| 'removeFormat'
	| 'resizeTableColumn'
	| 'selectAll'
	| 'selectTableCells'
	| 'splitTableCell'
	| 'strikethrough'
	| 'style'
	| 'subscript'
	| 'superscript'
	| 'tableProperties'
	| 'todoList'
	| 'toggleTableCaption'
	| 'underline'
	| 'undo'
	| 'unlink';

type Action =
	| { readonly kind: 'setData'; readonly html: string }
	| {
			readonly kind: 'select';
			readonly target: 'firstBlockStart' | 'firstBlockEnd' | 'firstRange' | 'rootAll' | 'tableCell';
	  }
	| {
			readonly kind: 'input';
			readonly inputType: 'insertText' | 'deleteContentBackward' | 'insertParagraph';
			readonly data?: string;
	  }
	| { readonly kind: 'command'; readonly name: EditorCommandName; readonly options?: unknown };

const RUNS = Number.parseInt(process.env.EDITOR_MONKEY_RUNS ?? (process.env.CI ? '300' : '120'), 10);
const MAX_ACTIONS = Number.parseInt(process.env.EDITOR_MONKEY_MAX_ACTIONS ?? '45', 10);
/** Scale Vitest timeout with numRuns (~1.1s/run on CI); 90s covered 80 runs. */
const MONKEY_TIMEOUT_MS = Math.max(90_000, RUNS * 1_500);
const PIXEL =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

const SEED_HTML: readonly string[] = [
	'<p>Hello world.</p>',
	'<p>H<strong>el</strong>lo <em>world</em>.</p>',
	'<p>H<sub>2</sub>O x<sup>2</sup> <u>under</u> <s>strike</s></p>',
	'<p><span style="font-family: Georgia, serif; color: #ff0000">red</span> <mark class="ck-highlight-marker-yellow">yellow</mark></p>',
	'<h2>Title</h2><p>Body</p><blockquote><p>Quote</p></blockquote>',
	'<pre class="language-javascript">const value = 1;</pre><p>after</p>',
	'<ul><li>One</li><li>Two</li></ul><ol start="3" reversed><li>Three</li><li>Four</li></ol>',
	'<ul class="todo-list"><li class="todo-list__item todo-list__item_checked"><label><input type="checkbox" checked>Done</label></li><li class="todo-list__item"><label><input type="checkbox">Open</label></li></ul>',
	'<p><a id="intro"></a><a href="#intro">jump</a> <a href="https://example.com" target="_blank" rel="noopener noreferrer">external</a></p>',
	'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
	`<p>Before</p><figure class="image"><img src="${PIXEL}" alt="pixel"></figure><p>After</p>`,
];

const COMMAND_ACTIONS: readonly Action[] = [
	{ kind: 'command', name: 'bold' },
	{ kind: 'command', name: 'italic' },
	{ kind: 'command', name: 'underline' },
	{ kind: 'command', name: 'strikethrough' },
	{ kind: 'command', name: 'subscript' },
	{ kind: 'command', name: 'superscript' },
	{ kind: 'command', name: 'code' },
	{ kind: 'command', name: 'removeFormat' },
	{ kind: 'command', name: 'paragraph' },
	{ kind: 'command', name: 'heading', options: { value: 'heading2' } },
	{ kind: 'command', name: 'blockQuote' },
	{ kind: 'command', name: 'horizontalLine' },
	{ kind: 'command', name: 'codeBlock', options: { language: 'javascript' } },
	{ kind: 'command', name: 'alignment', options: { value: 'right' } },
	{ kind: 'command', name: 'indent' },
	{ kind: 'command', name: 'outdent' },
	{ kind: 'command', name: 'lineHeight', options: { value: '1.5' } },
	{ kind: 'command', name: 'style', options: { value: 'callout' } },
	{ kind: 'command', name: 'bulletedList' },
	{ kind: 'command', name: 'numberedList' },
	{ kind: 'command', name: 'todoList' },
	{ kind: 'command', name: 'listStyle', options: { value: 'upper-alpha' } },
	{ kind: 'command', name: 'listProperties', options: { start: 3, reversed: true } },
	{ kind: 'command', name: 'legalList', options: { value: true } },
	{ kind: 'command', name: 'insertTable', options: { rows: 2, columns: 2 } },
	{ kind: 'command', name: 'insertTableRowBelow' },
	{ kind: 'command', name: 'insertTableColumnRight' },
	{ kind: 'command', name: 'selectTableCells', options: { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 } },
	{ kind: 'command', name: 'mergeTableCells' },
	{ kind: 'command', name: 'splitTableCell' },
	{ kind: 'command', name: 'tableProperties', options: { width: '100%', alignment: 'center' } },
	{ kind: 'command', name: 'cellProperties', options: { background: '#ffeeaa', header: true } },
	{ kind: 'command', name: 'resizeTableColumn', options: { width: '120px', column: 0 } },
	{ kind: 'command', name: 'toggleTableCaption', options: { text: 'Cap' } },
	{ kind: 'command', name: 'insertImage', options: { src: PIXEL, alt: 'pixel' } },
	{ kind: 'command', name: 'bookmark', options: { id: 'monkey-bookmark' } },
	{ kind: 'command', name: 'link', options: { href: 'https://example.com', decorators: { openInNewTab: true } } },
	{ kind: 'command', name: 'unlink' },
	{ kind: 'command', name: 'selectAll' },
	{ kind: 'command', name: 'undo' },
	{ kind: 'command', name: 'redo' },
];

const actionArbitrary = fc.array(
	fc.oneof(
		fc.constantFrom(...SEED_HTML.map(html => ({ kind: 'setData', html }) satisfies Action)),
		fc.constantFrom<Action>(
			{ kind: 'select', target: 'firstBlockStart' },
			{ kind: 'select', target: 'firstBlockEnd' },
			{ kind: 'select', target: 'firstRange' },
			{ kind: 'select', target: 'rootAll' },
			{ kind: 'select', target: 'tableCell' },
		),
		fc.constantFrom<Action>(
			{ kind: 'input', inputType: 'insertText', data: 'a' },
			{ kind: 'input', inputType: 'insertText', data: ' ' },
			{ kind: 'input', inputType: 'insertText', data: '中文' },
			{ kind: 'input', inputType: 'deleteContentBackward' },
			{ kind: 'input', inputType: 'insertParagraph' },
		),
		fc.constantFrom(...COMMAND_ACTIONS),
	),
	{ minLength: 1, maxLength: MAX_ACTIONS },
);

describe('editor monkey property regression', () => {
	let container: HTMLDivElement | null = null;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	it(
		'keeps data parseable and editor alive under random realistic command/input sequences',
		async () => {
			await fc.assert(
				fc.asyncProperty(actionArbitrary, async actions => {
					container = document.createElement('div');
					document.body.appendChild(container);
					editor = await ClassicEditor.create(container, { initialData: '<p>Hello world.</p>' });

					for (const action of actions) {
						applyAction(editor, action);
						assertEditorInvariants(editor);
					}

					await editor.destroy();
					editor = null;
					container.remove();
					container = null;
				}),
				{
					numRuns: RUNS,
					endOnFailure: true,
					verbose: true,
					...(process.env.EDITOR_MONKEY_SEED
						? {
								seed: Number.parseInt(process.env.EDITOR_MONKEY_SEED, 10),
								...(process.env.EDITOR_MONKEY_PATH ? { path: process.env.EDITOR_MONKEY_PATH } : {}),
							}
						: {}),
				},
			);
		},
		MONKEY_TIMEOUT_MS,
	);

	it('CI counterexample seed 854567743: todo list toggle with CJK text does not break attribute downcast ranges', async () => {
		const actions: Action[] = [
			{ kind: 'select', target: 'firstBlockEnd' },
			{ kind: 'input', inputType: 'insertText', data: '中文' },
			{ kind: 'command', name: 'todoList' },
			{ kind: 'input', inputType: 'insertText', data: ' ' },
			{ kind: 'command', name: 'todoList' },
			{ kind: 'command', name: 'insertTableColumnRight' },
			{ kind: 'select', target: 'firstBlockEnd' },
		];

		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>Hello world.</p>' });

		for (const action of actions) {
			applyAction(editor, action);
			assertEditorInvariants(editor);
		}

		await editor.destroy();
		editor = null;
		container.remove();
		container = null;
	});

	it('CI counterexample seed -845880499: undo after setData does not replay stale attribute paths', async () => {
		const actions: Action[] = [
			{ kind: 'command', name: 'bold' },
			{ kind: 'input', inputType: 'insertParagraph' },
			{
				kind: 'setData',
				html: '<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p>C</p></td><td><p>D</p></td></tr></table>',
			},
			{ kind: 'command', name: 'indent' },
			{ kind: 'command', name: 'superscript' },
			{ kind: 'setData', html: '<p>H<strong>el</strong>lo <em>world</em>.</p>' },
			{ kind: 'command', name: 'undo' },
			{ kind: 'input', inputType: 'insertParagraph' },
		];

		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>Hello world.</p>' });

		for (const action of actions) {
			applyAction(editor, action);
			assertEditorInvariants(editor);
		}

		await editor.destroy();
		editor = null;
		container.remove();
		container = null;
	});

	it('CI counterexample seed -1160884357: undo replays split-at-end merge inverse with howMany=0', async () => {
		const actions: Action[] = [
			{
				kind: 'setData',
				html: '<p><span style="font-family: Georgia, serif; color: #ff0000">red</span> <mark class="ck-highlight-marker-yellow">yellow</mark></p>',
			},
			{ kind: 'select', target: 'tableCell' },
			{ kind: 'select', target: 'tableCell' },
			{ kind: 'select', target: 'firstBlockStart' },
			{ kind: 'command', name: 'code' },
			{ kind: 'input', inputType: 'insertParagraph' },
			{ kind: 'command', name: 'undo' },
		];

		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>Hello world.</p>' });

		for (const action of actions) {
			applyAction(editor, action);
			assertEditorInvariants(editor);
		}

		await editor.destroy();
		editor = null;
		container.remove();
		container = null;
	});
});

function applyAction(editor: ClassicEditor, action: Action): void {
	switch (action.kind) {
		case 'setData':
			editor.setData(action.html);
			selectFirstBlock(editor, 'end');
			break;
		case 'select':
			applySelection(editor, action.target);
			break;
		case 'input':
			applyInput(editor, action.inputType, action.data);
			break;
		case 'command':
			executeIfEnabled(editor, action.name, action.options);
			break;
	}
	editor.editing.forceRender();
}

function applySelection(editor: ClassicEditor, target: Extract<Action, { kind: 'select' }>['target']): void {
	switch (target) {
		case 'firstBlockStart':
			selectFirstBlock(editor, 0);
			break;
		case 'firstBlockEnd':
			selectFirstBlock(editor, 'end');
			break;
		case 'firstRange':
			selectFirstTextRange(editor);
			break;
		case 'rootAll':
			selectRoot(editor);
			break;
		case 'tableCell':
			selectFirstTableCell(editor);
			break;
	}
}

function applyInput(
	editor: ClassicEditor,
	inputType: 'insertText' | 'deleteContentBackward' | 'insertParagraph',
	data?: string,
): void {
	const editable = editor.ui.view.editableView.element!;
	editable.focus();
	if (inputType === 'insertParagraph') {
		selectFirstBlock(editor, 'end');
		dispatchInputEvent(editable, 'beforeinput', { inputType });
		return;
	}

	const textNode = findFirstTextNode(editable);
	if (!textNode) {
		editor.setData('<p></p>');
		editor.editing.forceRender();
		selectFirstBlock(editor, 'end');
		dispatchInputEvent(editable, 'beforeinput', { inputType, data });
		return;
	}

	const offset = textNode.data.length;
	setNativeCaret(textNode, offset);
	selectFirstBlock(editor, 'end');
	dispatchInputEvent(editable, 'beforeinput', {
		inputType,
		data,
		targetRange: { start: offset, end: offset, textNode },
	});
}

function executeIfEnabled(editor: ClassicEditor, name: EditorCommandName, options?: unknown): void {
	refreshCommands(editor);
	const command = editor.commands.get(name);
	if (!command?.isEnabled) return;
	if (options === undefined) editor.execute(name);
	else editor.execute(name, options);
}

function refreshCommands(editor: ClassicEditor): void {
	for (const [, command] of editor.commands) command.refresh();
}

function selectFirstBlock(editor: ClassicEditor, offset: number | 'end'): void {
	const block = findFirstTextBlock(editor);
	if (!block) return;
	editor.model.change(writer => {
		writer.setSelection(
			writer.createPositionAt(block, offset === 'end' ? block.maxOffset : Math.min(offset, block.maxOffset)),
		);
	});
}

function selectFirstTextRange(editor: ClassicEditor): void {
	const block = findFirstTextBlock(editor);
	if (!block) return;
	editor.model.change(writer => {
		const end = Math.min(block.maxOffset, 4);
		writer.setSelection(writer.createRange(writer.createPositionAt(block, 0), writer.createPositionAt(block, end)));
	});
}

function selectRoot(editor: ClassicEditor): void {
	const root = editor.model.getRoot('main');
	if (!root) return;
	editor.model.change(writer => {
		writer.setSelection(writer.createRangeIn(root));
	});
}

function selectFirstTableCell(editor: ClassicEditor): void {
	const table = findFirstElement(editor, element => element.name === 'table');
	if (!table) return;
	const row = table.getChild(0);
	const cell = row instanceof model.Element ? row.getChild(0) : null;
	const firstEditable =
		cell instanceof model.Element ? (findDescendant(cell, element => isTextBlock(element)) ?? cell) : null;
	if (!firstEditable) return;
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(firstEditable, 0));
	});
}

function findFirstTextBlock(editor: ClassicEditor): model.Element | null {
	return findFirstElement(editor, element => isTextBlock(element));
}

function findFirstElement(editor: ClassicEditor, predicate: (element: model.Element) => boolean): model.Element | null {
	const root = editor.model.getRoot('main');
	if (!root) return null;
	return findDescendant(root, predicate);
}

function findDescendant(
	parent: model.Element | model.DocumentFragment,
	predicate: (element: model.Element) => boolean,
): model.Element | null {
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		if (predicate(child)) return child;
		const nested = findDescendant(child, predicate);
		if (nested) return nested;
	}
	return null;
}

function isTextBlock(element: model.Element): boolean {
	return (
		element.name === 'paragraph' ||
		element.name === 'listItem' ||
		element.name === 'codeBlock' ||
		/^heading[1-6]$/.test(element.name)
	);
}

function findFirstTextNode(root: HTMLElement): Text | null {
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
		acceptNode(node) {
			return node.textContent && node.textContent.length > 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
		},
	});
	return walker.nextNode() as Text | null;
}

function setNativeCaret(textNode: Text, offset: number): void {
	const range = document.createRange();
	range.setStart(textNode, Math.min(offset, textNode.data.length));
	range.collapse(true);
	const selection = window.getSelection();
	selection?.removeAllRanges();
	selection?.addRange(range);
}

function assertEditorInvariants(editor: ClassicEditor): void {
	const data = editor.getData();
	expect(data).not.toMatch(/undefined|NaN|\[object Object\]/);
	expect(data).not.toContain('data-editor-clone-upload-status');
	expect(editor.ui.view.editableView.element?.isConnected).toBe(true);

	const parsed = new DOMParser().parseFromString(`<main>${data}</main>`, 'text/html');
	expect(parsed.querySelector('parsererror')?.textContent ?? '').toBe('');
	expect(editor.model.getRoot('main')).not.toBeNull();
	expect(editor.model.selection.getFirstPosition()).not.toBeNull();
}
