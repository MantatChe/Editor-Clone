// SPDX-License-Identifier: MIT

import { ClassicEditor, DEVELOPER_EDITOR_CONFIG } from '@editor-clone/classic-editor';
import { model } from '@editor-clone/engine';
import { Comments } from '@editor-clone/comments';
import { TrackChanges } from '@editor-clone/track-changes';
import {
	assertJsonDocument,
	parseJsonDocument,
	snapshotToJsonDocument,
	stringifyJsonDocument,
} from '@editor-clone/json-data';
import { PLAYGROUND_PLUGINS } from '../P0-S12/playground-plugins.js';
import { PLAYGROUND_TOOLBAR_ITEMS } from '../P0-S12/playground-toolbar.js';

export type MonkeySelectionTarget =
	| 'firstBlockStart'
	| 'firstBlockEnd'
	| 'firstRange'
	| 'rootAll'
	| 'tableCell'
	| 'firstImage'
	| 'firstMedia';

export interface MonkeyDiagnostics {
	readonly dataLength: number;
	readonly jsonLength: number;
	readonly rootChildren: number;
	readonly selectionParent: string;
	readonly selectionOffset: number;
}

export interface MonkeyApi {
	reset(html?: string): MonkeyDiagnostics;
	select(target: MonkeySelectionTarget): MonkeyDiagnostics;
	execute(commandName: string, payload?: unknown): Promise<{ executed: boolean; value: unknown }>;
	paste(html: string, plainText?: string): MonkeyDiagnostics;
	drop(html: string, plainText?: string): MonkeyDiagnostics;
	setComposing(value: boolean): MonkeyDiagnostics;
	assertInvariants(): MonkeyDiagnostics;
}

type MonkeyWindow = Window & {
	editor?: ClassicEditor;
	__editorMonkey?: MonkeyApi;
	__editorCloneEditorCreateError?: { readonly message?: string; readonly stack?: string };
};

const source = document.querySelector('#editor');
const status = document.querySelector('#monkey-status');
const commentsContainer = document.querySelector('#comments-sidebar');
const trackChangesContainer = document.querySelector('#track-changes-sidebar');

if (!source) throw new Error('Missing #editor element');
if (!(commentsContainer instanceof HTMLElement)) throw new Error('Missing #comments-sidebar element');
if (!(trackChangesContainer instanceof HTMLElement)) throw new Error('Missing #track-changes-sidebar element');

function setStatus(value: string): void {
	if (status) status.textContent = value;
}

function invariant(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

ClassicEditor.create(source as HTMLElement, {
	...DEVELOPER_EDITOR_CONFIG,
	mediaEmbed: {
		previewInEditing: false,
	},
	comments: {
		container: commentsContainer,
		currentUser: { id: 'monkey-commenter', name: 'Monkey Reviewer', color: '#c2410c' },
	},
	trackChanges: {
		container: trackChangesContainer,
		currentUser: { id: 'monkey-suggester', name: 'Monkey Suggester', color: '#2563eb' },
	},
	plugins: [...PLAYGROUND_PLUGINS, Comments, TrackChanges],
	toolbar: {
		items: [...PLAYGROUND_TOOLBAR_ITEMS],
		lazy: false,
	},
})
	.then(editor => {
		const api = createMonkeyApi(editor);
		const win = window as MonkeyWindow;
		Object.defineProperty(win, 'editor', { value: editor, configurable: true, writable: true });
		Object.defineProperty(win, '__editorMonkey', { value: api, configurable: true, writable: true });
		setStatus('ready');
	})
	.catch(error => {
		const initError = error instanceof Error ? error : new Error(String(error));
		Object.defineProperty(window as MonkeyWindow, '__editorCloneEditorCreateError', {
			value: { message: initError.message, stack: initError.stack },
			configurable: true,
			writable: true,
		});
		setStatus('failed');
		console.error('Editor Clone P22 monkey harness failed to initialize', initError);
	});

function createMonkeyApi(editor: ClassicEditor): MonkeyApi {
	return {
		reset(html = '<p>Monkey seed</p>') {
			editor.setData(html);
			selectFirstBlock(editor, 'end');
			editor.editing.forceRender();
			return assertEditorInvariants(editor);
		},
		select(target) {
			applySelection(editor, target);
			editor.editing.forceRender();
			return assertEditorInvariants(editor);
		},
		async execute(commandName, payload) {
			if (editor.editing.view.isComposing) {
				return { executed: false, value: null };
			}
			const command = editor.commands.get(commandName);
			command?.refresh();
			if (!command?.isEnabled) {
				return { executed: false, value: command?.value ?? null };
			}
			const value = payload === undefined ? editor.execute(commandName) : editor.execute(commandName, payload);
			if (value instanceof Promise) await value;
			editor.editing.forceRender();
			assertEditorInvariants(editor);
			return { executed: true, value: command.value ?? null };
		},
		paste(html, plainText = html.replace(/<[^>]*>/g, '')) {
			dispatchClipboardLikeEvent(editor, 'paste', html, plainText);
			return assertEditorInvariants(editor);
		},
		drop(html, plainText = html.replace(/<[^>]*>/g, '')) {
			dispatchClipboardLikeEvent(editor, 'drop', html, plainText);
			return assertEditorInvariants(editor);
		},
		setComposing(value) {
			(editor.editing.view as { _setComposing?: (value: boolean) => void })._setComposing?.(value);
			editor.editing.forceRender();
			return assertEditorInvariants(editor);
		},
		assertInvariants() {
			return assertEditorInvariants(editor);
		},
	};
}

function dispatchClipboardLikeEvent(
	editor: ClassicEditor,
	type: 'paste' | 'drop',
	html: string,
	plainText: string,
): void {
	const editable = editor.ui.view.editableView.element;
	invariant(editable, 'Editable element missing');
	editable.focus();
	const transfer = new DataTransfer();
	transfer.setData('text/html', html);
	transfer.setData('text/plain', plainText);
	const event =
		type === 'paste'
			? new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true })
			: new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true });
	editable.dispatchEvent(event);
	editor.editing.forceRender();
}

function applySelection(editor: ClassicEditor, target: MonkeySelectionTarget): void {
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
		case 'firstImage':
			selectFirstNamedElement(editor, 'imageBlock');
			break;
		case 'firstMedia':
			selectFirstNamedElement(editor, 'mediaEmbed');
			break;
	}
}

function selectFirstBlock(editor: ClassicEditor, offset: number | 'end'): void {
	const block = findFirstTextBlock(editor);
	if (!block) return;
	editor.ui.view.editableView.element?.focus();
	editor.model.change(writer => {
		writer.setSelection(
			writer.createPositionAt(block, offset === 'end' ? block.maxOffset : Math.min(offset, block.maxOffset)),
		);
	});
}

function selectFirstTextRange(editor: ClassicEditor): void {
	const block = findFirstTextBlock(editor);
	if (!block) return;
	editor.ui.view.editableView.element?.focus();
	editor.model.change(writer => {
		writer.setSelection(
			writer.createRange(
				writer.createPositionAt(block, 0),
				writer.createPositionAt(block, Math.min(4, block.maxOffset)),
			),
		);
	});
}

function selectRoot(editor: ClassicEditor): void {
	const root = editor.model.getRoot('main');
	if (!root) return;
	editor.ui.view.editableView.element?.focus();
	editor.model.change(writer => {
		writer.setSelection(writer.createRangeIn(root));
	});
}

function selectFirstTableCell(editor: ClassicEditor): void {
	const table = findFirstElement(editor, element => element.name === 'table');
	if (!table) return;
	const row = table.getChild(0);
	const cell = row instanceof model.Element ? row.getChild(0) : null;
	const firstEditable = cell instanceof model.Element ? (findDescendant(cell, isTextBlock) ?? cell) : null;
	if (!firstEditable) return;
	editor.ui.view.editableView.element?.focus();
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(firstEditable, 0));
	});
}

function selectFirstNamedElement(editor: ClassicEditor, name: string): void {
	const element = findFirstElement(editor, candidate => candidate.name === name);
	if (!element) return;
	editor.ui.view.editableView.element?.focus();
	editor.model.change(writer => {
		writer.setSelection(writer.createRangeOn(element));
	});
}

function findFirstTextBlock(editor: ClassicEditor): model.Element | null {
	return findFirstElement(editor, isTextBlock);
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
		element.name === 'detailsSummary' ||
		element.name === 'admonitionTitle' ||
		/^heading[1-6]$/.test(element.name)
	);
}

function assertEditorInvariants(editor: ClassicEditor): MonkeyDiagnostics {
	const data = editor.getData();
	invariant(!/(?:undefined|NaN|\[object Object\])/.test(data), `Invalid serialized token in data: ${data}`);
	invariant(!data.includes('data-editor-clone-upload-status'), `Transient upload state leaked to data: ${data}`);

	const parsed = new DOMParser().parseFromString(`<main>${data}</main>`, 'text/html');
	invariant(!parsed.querySelector('parsererror'), `Serialized HTML did not parse cleanly: ${data}`);

	const root = editor.model.getRoot('main');
	invariant(root, 'Main model root missing');
	const position = editor.model.selection.getFirstPosition();
	invariant(position, 'Selection has no first position');
	invariant(position.parent, 'Selection parent cannot be resolved');

	const snapshot = editor.model.toSnapshot();
	const json = snapshotToJsonDocument(snapshot);
	const jsonText = stringifyJsonDocument(json);
	assertJsonDocument(parseJsonDocument(jsonText));
	invariant(Object.prototype.hasOwnProperty.call(json.roots, 'main'), 'JSON document missing main root');
	invariant(Number.isFinite(json.version), 'JSON document version is not finite');

	return {
		dataLength: data.length,
		jsonLength: jsonText.length,
		rootChildren: Array.from(root.getChildren()).length,
		selectionParent: position.parent instanceof model.Element ? position.parent.name : '$root',
		selectionOffset: position.offset,
	};
}
