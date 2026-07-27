// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Observable } from '@editor-clone/utils';
import { resolveClassicEditableHost, type ClassicEditableHost } from './classiceditablehost.js';
import SourceTextareaView from './sourcetextareaview.js';

/** Swaps the classic editable for a textarea and applies source on exit. */
export default class SourceEditingController extends Observable {
	private _host: ClassicEditableHost | null = null;
	private _textareaView: SourceTextareaView | null = null;
	private _sourceUndoStack: string[] = [];
	private _sourceRedoStack: string[] = [];
	private _sourceInputHandler: (() => void) | null = null;
	private _sourceKeydownHandler: ((event: KeyboardEvent) => void) | null = null;
	private _sourceFocusHandler: (() => void) | null = null;
	private _sourceBlurHandler: ((event: FocusEvent) => void) | null = null;
	private _emittingSourceDataChange = false;
	private _applyingSourceCommit = false;
	private _preservedSourceData: string | null = null;

	constructor(
		private readonly _editor: Editor,
		private readonly _getCustomVoidElements: () => readonly string[] = () => [],
		private readonly _shouldPreserveInvalidHtml: () => boolean = () => false,
	) {
		super();
		this.set('isSourceMode', false);
		this.listenTo(this._editor.model, 'change:data', () => {
			if (this._emittingSourceDataChange) return;
			if (!this._applyingSourceCommit) this.clearPreservedSourceData();
			this._syncTextareaWithModelData();
		});
	}

	bindHost(host: ClassicEditableHost | null): void {
		this._host = host;
	}

	private _ensureHost(): boolean {
		if (!this._host) {
			this.bindHost(resolveClassicEditableHost(this._editor));
		}
		return this._host !== null;
	}

	get hasHost(): boolean {
		return this._ensureHost();
	}

	get isSourceMode(): boolean {
		return Boolean(this.get('isSourceMode'));
	}

	get textareaElement(): HTMLTextAreaElement | null {
		return (this._textareaView?.element as HTMLTextAreaElement | null) ?? null;
	}

	get isApplyingSourceCommit(): boolean {
		return this._applyingSourceCommit;
	}

	getPreservedSourceData(): string | null {
		return this._preservedSourceData;
	}

	clearPreservedSourceData(): void {
		this._preservedSourceData = null;
	}

	getSourceData(): string {
		if (!this.isSourceMode) return this._editor.getData();
		const rawData = this.textareaElement?.value ?? '';
		return sanitizeSourceHtml(rawData, new Set(this._getCustomVoidElements()));
	}

	setSourceData(data: string): void {
		this._syncTextareaWithData(data);
	}

	enter(initialData: string): void {
		if (this.isSourceMode || !this._ensureHost() || !this._host) return;

		const textareaView = new SourceTextareaView();
		textareaView.render();
		const textarea = textareaView.element as HTMLTextAreaElement | null;
		if (!textarea) return;

		const sourceData = formatSourceHtml(initialData);
		const sourceSelection = getSourceSelectionForCurrentModelSelection(this._editor, sourceData);
		textarea.value = sourceData;
		this._resetSourceHistory(sourceData);
		this._bindSourceHistoryHandlers(textarea);
		this._host.editableElement.hidden = true;
		this._host.editableElement.setAttribute('aria-hidden', 'true');
		this._host.mainElement.appendChild(textarea);
		this._host.focusTracker.add(textarea);
		textarea.focus();
		setEditingViewFocused(this._editor, true);
		textarea.setSelectionRange(sourceSelection?.start ?? 0, sourceSelection?.end ?? 0);
		textarea.scrollTop = 0;

		this._textareaView = textareaView;
		this.set('isSourceMode', true);
	}

	exit(): void {
		if (!this.isSourceMode || !this._host || !this._textareaView) return;

		const rawData = (this._textareaView.element as HTMLTextAreaElement | null)?.value ?? '';
		const data = sanitizeSourceHtml(rawData, new Set(this._getCustomVoidElements()));
		this._preservedSourceData = this._shouldPreserveInvalidHtml() ? data : null;
		this._applyingSourceCommit = true;
		try {
			this._editor.setData(data);
		} finally {
			this._applyingSourceCommit = false;
		}

		const textarea = this._textareaView.element;
		if (textarea) {
			this._unbindSourceHistoryHandlers(textarea as HTMLTextAreaElement);
			this._host.focusTracker.remove(textarea);
			textarea.remove();
		}
		this._textareaView.destroy();
		this._textareaView = null;

		this._host.editableElement.hidden = false;
		this._host.editableElement.removeAttribute('aria-hidden');
		// Source editing is a whole-document replacement. Force a root render so
		// positional DOM reuse cannot leave stale editable children behind while
		// the editable was hidden behind the textarea.
		this._editor.editing.forceRender();
		this._host.editableElement.focus();

		this.set('isSourceMode', false);
	}

	toggle(): void {
		if (this.isSourceMode) {
			this.exit();
			return;
		}
		this.enter(this._editor.getData());
	}

	destroy(): void {
		if (this.isSourceMode) {
			const textarea = this._textareaView?.element;
			if (textarea && this._host) {
				this._unbindSourceHistoryHandlers(textarea as HTMLTextAreaElement);
				this._host.focusTracker.remove(textarea);
				textarea.remove();
			}
			this._textareaView?.destroy();
			this._textareaView = null;
			if (this._host) {
				this._host.editableElement.hidden = false;
				this._host.editableElement.removeAttribute('aria-hidden');
			}
			this.set('isSourceMode', false);
		}
		this.clearPreservedSourceData();
		this.stopListening();
	}

	handleSourceHistoryCommand(commandName: string): boolean {
		if (!this.isSourceMode) return false;
		if (commandName === 'undo') {
			this._undoSourceEdit();
			return true;
		}
		if (commandName === 'redo') {
			this._redoSourceEdit();
			return true;
		}
		return false;
	}

	private _syncTextareaWithModelData(): void {
		if (!this.isSourceMode) return;
		this._syncTextareaWithData(this._editor.data.get());
	}

	private _syncTextareaWithData(data: string): void {
		if (!this.isSourceMode) return;
		const textarea = this.textareaElement;
		if (!textarea) return;
		const formatted = formatSourceHtml(data);
		textarea.value = formatted;
		this._resetSourceHistory(formatted);
		textarea.setSelectionRange(0, 0);
		textarea.scrollTop = 0;
	}

	private _bindSourceHistoryHandlers(textarea: HTMLTextAreaElement): void {
		this._unbindSourceHistoryHandlers(textarea);
		this._sourceInputHandler = () => {
			if (this._recordSourceHistorySnapshot()) this._fireSourceDataChange('input');
		};
		this._sourceKeydownHandler = (event: KeyboardEvent) => {
			const key = event.key.toLowerCase();
			if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
			if (key === 'z' && !event.shiftKey) {
				this._recordSourceHistorySnapshot();
				if (this._undoSourceEdit()) event.preventDefault();
				return;
			}
			if (key === 'y' || (key === 'z' && event.shiftKey)) {
				this._recordSourceHistorySnapshot();
				if (this._redoSourceEdit()) event.preventDefault();
			}
		};
		this._sourceFocusHandler = () => {
			setEditingViewFocused(this._editor, true);
		};
		this._sourceBlurHandler = event => {
			const relatedTarget = event.relatedTarget;
			if (relatedTarget instanceof Node && this._host?.mainElement.contains(relatedTarget)) return;
			setEditingViewFocused(this._editor, false);
		};
		textarea.addEventListener('input', this._sourceInputHandler);
		textarea.addEventListener('keydown', this._sourceKeydownHandler);
		textarea.addEventListener('focus', this._sourceFocusHandler);
		textarea.addEventListener('blur', this._sourceBlurHandler);
	}

	private _unbindSourceHistoryHandlers(textarea: HTMLTextAreaElement): void {
		if (this._sourceInputHandler) textarea.removeEventListener('input', this._sourceInputHandler);
		if (this._sourceKeydownHandler) textarea.removeEventListener('keydown', this._sourceKeydownHandler);
		if (this._sourceFocusHandler) textarea.removeEventListener('focus', this._sourceFocusHandler);
		if (this._sourceBlurHandler) textarea.removeEventListener('blur', this._sourceBlurHandler);
		this._sourceInputHandler = null;
		this._sourceKeydownHandler = null;
		this._sourceFocusHandler = null;
		this._sourceBlurHandler = null;
	}

	private _resetSourceHistory(value: string): void {
		this._sourceUndoStack = [value];
		this._sourceRedoStack = [];
	}

	private _recordSourceHistorySnapshot(): boolean {
		const textarea = this.textareaElement;
		if (!textarea) return false;
		const value = textarea.value;
		if (this._sourceUndoStack[this._sourceUndoStack.length - 1] === value) return false;
		this._sourceUndoStack.push(value);
		this._sourceRedoStack = [];
		return true;
	}

	private _undoSourceEdit(): boolean {
		this._recordSourceHistorySnapshot();
		if (this._sourceUndoStack.length <= 1) return false;
		const current = this._sourceUndoStack.pop()!;
		this._sourceRedoStack.push(current);
		this._applySourceHistoryValue(this._sourceUndoStack[this._sourceUndoStack.length - 1]!);
		return true;
	}

	private _redoSourceEdit(): boolean {
		if (this._sourceRedoStack.length === 0) return false;
		const next = this._sourceRedoStack.pop()!;
		this._sourceUndoStack.push(next);
		this._applySourceHistoryValue(next);
		return true;
	}

	private _applySourceHistoryValue(value: string): void {
		const textarea = this.textareaElement;
		if (!textarea) return;
		textarea.value = value;
		const offset = value.length;
		textarea.setSelectionRange(offset, offset);
		this._fireSourceDataChange('history');
	}

	private _fireSourceDataChange(inputType: 'input' | 'history'): void {
		const payload = {
			changes: [],
			operations: [],
			isUndoable: false,
			isUndoRedo: inputType === 'history',
			isDocumentReset: false,
			undoGroup: 'sourceEditing',
			inputText: null,
			inputType: `sourceEditing:${inputType}`,
			inputKey: null,
		} satisfies model.ChangeDataPayload;
		this._emittingSourceDataChange = true;
		try {
			this._editor.model.fire('change:data', payload);
		} finally {
			this._emittingSourceDataChange = false;
		}
	}
}

function setEditingViewFocused(editor: Editor, isFocused: boolean): void {
	const viewDocument = editor.editing.view as unknown as { _setFocused?: (value: boolean) => void };
	viewDocument._setFocused?.(isFocused);
}

/**
 * Strips `<script>` elements and event-handler attributes from raw HTML
 * entered in source mode before it reaches the data pipeline.
 */
function sanitizeSourceHtml(html: string, customVoidElements: ReadonlySet<string> = new Set()): string {
	// Strip <script> blocks and self-closing script tags.
	let sanitized = html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
	sanitized = sanitized.replace(/<script\b[^>]*\/?>/gi, '');
	sanitized = expandSelfClosingNonVoidElements(sanitized, customVoidElements);

	// Strip event-handler attributes (on*="...").
	sanitized = sanitized.replace(/\s+on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
	// Remove indentation whitespace that source mode adds between adjacent
	// block tags so toggling source mode without edits remains a no-op.
	sanitized = sanitized.replace(ADJACENT_SOURCE_BLOCKS, '</$1>');

	return sanitized;
}

const SELF_CLOSING_SOURCE_ELEMENT = /<\s*([a-zA-Z][\w:-]*)(\s+(?:"[^"]*"|'[^']*'|[^'">])*)?\/\s*>/g;
const VOID_SOURCE_ELEMENTS = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'param',
	'source',
	'track',
	'wbr',
]);

function expandSelfClosingNonVoidElements(html: string, customVoidElements: ReadonlySet<string>): string {
	return html.replace(SELF_CLOSING_SOURCE_ELEMENT, (match, tagName: string, attributes = '') => {
		const normalizedName = tagName.toLowerCase();
		if (VOID_SOURCE_ELEMENTS.has(normalizedName) || customVoidElements.has(normalizedName)) return match;
		return `<${tagName}${attributes}></${tagName}>`;
	});
}

const SOURCE_FORMAT_BLOCKS = [
	'address',
	'article',
	'aside',
	'blockquote',
	'details',
	'div',
	'figure',
	'footer',
	'header',
	'li',
	'main',
	'nav',
	'ol',
	'p',
	'pre',
	'section',
	'table',
	'tbody',
	'td',
	'tfoot',
	'th',
	'thead',
	'tr',
	'ul',
].join('|');

const ADJACENT_SOURCE_BLOCKS = new RegExp(`</(${SOURCE_FORMAT_BLOCKS})>\\s*(?=<(${SOURCE_FORMAT_BLOCKS})\\b)`, 'gi');

/** Adds stable line breaks between adjacent block tags before showing source mode. */
export function formatSourceHtml(html: string): string {
	return html.trim().replace(ADJACENT_SOURCE_BLOCKS, '</$1>\n');
}

interface SourceTextareaSelection {
	readonly start: number;
	readonly end: number;
}

function getSourceSelectionForCurrentModelSelection(editor: Editor, sourceData: string): SourceTextareaSelection | null {
	const selection = editor.model.selection;
	if (selection.isCollapsed) {
		if (!editorUiHasFocus(editor)) return null;
		const sourceOffset = getSourceOffsetForCollapsedModelSelection(editor, sourceData);
		return sourceOffset === null ? null : { start: sourceOffset, end: sourceOffset };
	}

	const selectedText = extractModelRangeText(selection.getFirstRange());
	if (!selectedText) return null;

	const start = sourceData.indexOf(selectedText);
	if (start < 0) return null;

	return { start, end: start + selectedText.length };
}

function editorUiHasFocus(editor: Editor): boolean {
	const withUi = editor as Editor & { readonly ui?: { readonly focusTracker?: { readonly isFocused?: boolean } } };
	return withUi.ui?.focusTracker?.isFocused === true;
}

function getSourceOffsetForCollapsedModelSelection(editor: Editor, sourceData: string): number | null {
	const position = editor.model.selection.getFirstPosition();
	if (!position) return null;

	const block = findSelectionBlock(editor, position);
	if (!block) return null;

	const blockStart = model.Position.fromParentAndOffset(block, 0);
	const blockEnd = model.Position.fromParentAndOffset(block, block.maxOffset);
	if (position.isBefore(blockStart) || position.isAfter(blockEnd)) return null;

	const blockText = extractModelRangeText(new model.Range(blockStart, blockEnd));
	if (!blockText) return null;

	const textBeforeSelection = extractModelRangeText(new model.Range(blockStart, position));
	const sourceTextStart = sourceData.indexOf(blockText);
	if (sourceTextStart < 0) return null;

	return sourceTextStart + textBeforeSelection.length;
}

function findSelectionBlock(editor: Editor, position: model.Position): model.Element | null {
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}

	while (current) {
		if (current instanceof model.Element && editor.model.schema.isBlock(current)) return current;
		current = current.parent ?? null;
	}

	return null;
}

function extractModelRangeText(range: model.Range | null): string {
	if (!range || range.isCollapsed) return '';

	const parts: string[] = [];
	for (const item of range.getWalker()) {
		if (item.type === 'text') parts.push(item.item.data);
	}
	return parts.join('');
}
