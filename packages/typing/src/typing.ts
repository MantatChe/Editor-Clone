// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	deleteGraphemeBackward,
	deleteGraphemeForward,
	deleteSelectionContent,
	deleteWordBackward,
} from './deleteutils.js';
import { isTypingInputProbesEnabled, typingInputProbe } from './inputprobe.js';
import {
	collectReplacementAttributes,
	type InsertionAttributeOptions,
	findSelectedObject,
	insertTextWithLineBreaksAtSelection,
} from './insertutils.js';
import InputCommand from './inputcommand.js';

const COMPOSITION_INPUT_TYPES = new Set(['insertCompositionText', 'deleteCompositionText']);

export type TypingInputMode = 'edit' | 'formatOnly';

function isNativeComposingInput(event: InputEvent): boolean {
	return event.isComposing || COMPOSITION_INPUT_TYPES.has(event.inputType);
}

function isMutatingInputType(inputType: string): boolean {
	return (
		inputType.startsWith('insert') ||
		inputType.startsWith('delete') ||
		inputType.startsWith('format') ||
		inputType === 'historyUndo' ||
		inputType === 'historyRedo'
	);
}

function isDirectEditingKey(key: string): boolean {
	return key.length === 1 || key === 'Backspace' || key === 'Delete' || key === 'Enter';
}

/**
 * Translates view input events into model insert/remove operations.
 *
 * Defers mutation while `viewDocument.isComposing`; commits composed text on
 * `compositionend` with inherited selection attributes.
 *
 * @see https://www.w3.org/TR/input-events-2/
 * @see https://w3c.github.io/uievents/#events-compositionevents
 */
export default class Typing extends Plugin {
	static override readonly pluginName = 'Typing';
	static override readonly requires = [ParagraphEditing];

	private _suppressNextInput = false;
	private _suppressNextDeleteBeforeInput: 'backward' | 'forward' | null = null;
	private _compositionStartSelection: string | null = null;
	private _lastCompositionCommit: { readonly data: string; readonly time: number } | null = null;
	private _typingUndoGroupId = 0;
	private _lastTypingSelectionAfter: string | null = null;

	override init(): void {
		const view = this.editor.editing.view;
		this.editor.addCommand('input', new InputCommand());
		this.editor.config.define({
			maxLength: null,
			typing: {
				maxLength: null,
				inputMode: 'edit',
			},
		});

		this.listenTo(view, 'keydown', (evt, ...args) => {
			this._handleKeyDown(evt, args[0] as KeyboardEvent);
		});

		this.listenTo(view, 'beforeinput', (_evt, ...args) => {
			this._handleBeforeInput(args[0] as InputEvent);
		});

		this.listenTo(view, 'input', (_evt, ...args) => {
			this._handleInputFallback(args[0] as InputEvent);
		});

		this.listenTo(view, 'compositionstart', () => {
			this._handleCompositionStart();
		});

		this.listenTo(view, 'compositionend', (_evt, ...args) => {
			this._handleCompositionEnd(args[0] as CompositionEvent);
		});
	}

	private _handleBeforeInput(event: InputEvent): void {
		const view = this.editor.editing.view;
		if (view.isComposing && this._isCompositionDuplicate(event)) return;
		if (event.defaultPrevented) return;
		if (isNativeComposingInput(event)) return;
		if (this._isFormatOnly() && isMutatingInputType(event.inputType)) {
			event.preventDefault();
			this._suppressNextInput = true;
			return;
		}
		if (this.editor.isReadOnly && isMutatingInputType(event.inputType)) {
			event.preventDefault();
			this._suppressNextInput = true;
			return;
		}

		const inputType = event.inputType;
		const data = event.data ?? '';

		if (inputType === 'insertReplacementText') {
			if (!data) return;
			if (isTypingInputProbesEnabled()) {
				typingInputProbe('typing:beforeinput', {
					inputType,
					data: JSON.stringify(data),
					modelOffset: this.editor.model.selection.getFirstPosition()?.offset ?? null,
				});
			}
			event.preventDefault();
			this._suppressNextInput = true;
			this._insertText(data, { inheritTrailing: true });
			return;
		}

		// ClipboardPipeline handles paste; swallow the duplicate beforeinput so
		// the browser does not also drive insertText several times.
		if (inputType === 'insertFromPaste') {
			event.preventDefault();
			this._suppressNextInput = true;
			return;
		}

		if (inputType === 'insertText') {
			if (!data || view.isComposing) return;
			if (this._consumeDuplicateCompositionCommit(data)) {
				event.preventDefault();
				this._suppressNextInput = true;
				return;
			}
			const normalized = this._normalizeAutocorrectOffInsert(event, data);
			if (isTypingInputProbesEnabled()) {
				typingInputProbe('typing:beforeinput', {
					inputType,
					data: JSON.stringify(normalized.data),
					originalData: normalized.data === data ? undefined : JSON.stringify(data),
					modelOffset: this.editor.model.selection.getFirstPosition()?.offset ?? null,
				});
			}
			event.preventDefault();
			this._suppressNextInput = true;
			this._insertText(
				normalized.data,
				{ plainInsert: true },
				{
					collapseSelectionToEnd: normalized.collapseSelectionToEnd,
				},
			);
			return;
		}

		if (inputType === 'insertLineBreak') {
			if (view.isComposing) return;
			event.preventDefault();
			this._suppressNextInput = true;
			return;
		}

		if (
			inputType === 'deleteContentBackward' ||
			inputType === 'deleteWordBackward' ||
			inputType === 'deleteSoftLineBackward'
		) {
			if (this._consumeSuppressedDeleteBeforeInput('backward')) {
				event.preventDefault();
				this._suppressNextInput = true;
				return;
			}
			if (view.isComposing) return;
			event.preventDefault();
			this._suppressNextInput = true;
			const modifierState = event as InputEvent & { readonly ctrlKey?: boolean; readonly metaKey?: boolean };
			const deleteUnit =
				inputType === 'deleteWordBackward' ||
				(inputType === 'deleteContentBackward' && (modifierState.ctrlKey || modifierState.metaKey))
					? 'word'
					: 'grapheme';
			this._deleteBackward(deleteUnit);
			return;
		}

		if (
			inputType === 'deleteContentForward' ||
			inputType === 'deleteWordForward' ||
			inputType === 'deleteSoftLineForward'
		) {
			if (this._consumeSuppressedDeleteBeforeInput('forward')) {
				event.preventDefault();
				this._suppressNextInput = true;
				return;
			}
			if (view.isComposing) return;
			event.preventDefault();
			this._suppressNextInput = true;
			this._deleteForward();
		}
	}

	private _handleKeyDown(evt: { stop(): void }, event: KeyboardEvent): void {
		const view = this.editor.editing.view;
		if (event.defaultPrevented || event.isComposing || view.isComposing) return;
		if (this.editor.isReadOnly) return;
		if (
			this._isFormatOnly() &&
			!event.metaKey &&
			!event.ctrlKey &&
			!event.altKey &&
			isDirectEditingKey(event.key)
		) {
			event.preventDefault();
			evt.stop();
			return;
		}
		if (event.metaKey || event.ctrlKey || event.altKey) return;

		if (event.key === 'Backspace' && this._shouldHandleStructuralBackspaceOnKeydown()) {
			event.preventDefault();
			evt.stop();
			this._scheduleDeleteBeforeInputSuppression('backward');
			this._deleteBackward();
		}
	}

	private _shouldHandleStructuralBackspaceOnKeydown(): boolean {
		const selection = this.editor.model.selection;
		if (!selection.isCollapsed) return false;
		const position = selection.getFirstPosition();
		if (!position || position.offset !== 0) return false;
		if (!(position.parent instanceof model.Element)) return false;

		const block = position.parent;
		const grandparent = block.parent;
		if (!(grandparent instanceof model.Element)) return false;
		const blockIndex = grandparent.getChildIndex(block);
		if (blockIndex === null) return false;
		if (blockIndex === 0) return this._canResetFirstBlockOnBackspace(block, grandparent);
		if (blockIndex < 0) return false;
		const previous = grandparent.getChild(blockIndex - 1);
		if (!(previous instanceof model.Element)) return false;

		return this._canDeleteAcrossBlockBoundaryOnBackspace(previous, block);
	}

	private _canResetFirstBlockOnBackspace(block: model.Element, grandparent: model.Element): boolean {
		const schema = this.editor.model.schema;
		if (
			block.name === 'paragraph' &&
			block.isEmpty &&
			schema.isBlock(grandparent) &&
			grandparent.parent instanceof model.Element &&
			schema.checkChild(grandparent.parent, 'paragraph')
		) {
			return true;
		}
		return (
			block.name !== 'paragraph' &&
			schema.isBlock(block) &&
			schema.checkChild(block, '$text') &&
			schema.checkChild(grandparent, 'paragraph')
		);
	}

	private _canDeleteAcrossBlockBoundaryOnBackspace(previous: model.Element, block: model.Element): boolean {
		const schema = this.editor.model.schema;
		if (schema.isBlock(previous) && schema.isObject(previous) && schema.isSelectable(previous)) return true;
		if (previous.name === block.name) return true;
		return schema.checkChild(previous, '$text') && schema.checkChild(block, '$text');
	}

	private _scheduleDeleteBeforeInputSuppression(direction: 'backward' | 'forward'): void {
		this._suppressNextDeleteBeforeInput = direction;
		const clear = () => {
			if (this._suppressNextDeleteBeforeInput === direction) {
				this._suppressNextDeleteBeforeInput = null;
			}
		};
		if (typeof queueMicrotask === 'function') queueMicrotask(clear);
		else void Promise.resolve().then(clear);
	}

	private _consumeSuppressedDeleteBeforeInput(direction: 'backward' | 'forward'): boolean {
		if (this._suppressNextDeleteBeforeInput !== direction) return false;
		this._suppressNextDeleteBeforeInput = null;
		return true;
	}

	private _handleInputFallback(event: InputEvent): void {
		if (this._suppressNextInput) {
			this._suppressNextInput = false;
			return;
		}
		if (event.defaultPrevented) return;
		if (this._isFormatOnly() && isMutatingInputType(event.inputType)) {
			event.preventDefault();
			return;
		}
		if (this.editor.isReadOnly && isMutatingInputType(event.inputType)) {
			event.preventDefault();
			return;
		}
		const view = this.editor.editing.view;
		if (view.isComposing) return;

		const inputType = event.inputType;
		const data = event.data ?? '';

		if (inputType === 'insertReplacementText' && data) {
			this._insertText(data, { inheritTrailing: true });
			return;
		}

		if (inputType === 'insertText' && data) {
			if (this._consumeDuplicateCompositionCommit(data)) return;
			this._insertText(data, { plainInsert: true });
		}
	}

	private _handleCompositionStart(): void {
		if (this._isFormatOnly()) {
			this._compositionStartSelection = null;
			return;
		}
		this._compositionStartSelection = selectionSignature(this.editor.model.selection);
	}

	private _handleCompositionEnd(event: CompositionEvent): void {
		const data = event.data ?? '';
		if (!data) return;
		if (this._isFormatOnly()) return;
		if (this.editor.isReadOnly) return;
		const startSelection = this._compositionStartSelection;
		this._compositionStartSelection = null;
		if (startSelection && startSelection !== selectionSignature(this.editor.model.selection)) {
			this._lastCompositionCommit = { data, time: Date.now() };
			return;
		}
		this._insertText(data, { inheritTrailing: true }, { forceNewUndoGroup: true });
		this._lastCompositionCommit = { data, time: Date.now() };
	}

	private _isFormatOnly(): boolean {
		return this.editor.config.get('typing.inputMode') === 'formatOnly';
	}

	private _insertText(
		text: string,
		attributeOptions?: InsertionAttributeOptions,
		options: { collapseSelectionToEnd?: boolean; forceNewUndoGroup?: boolean } = {},
	): void {
		if (this._insertTextWillDeleteContent(options) && !this._fireDeleteInputEvent('replace')) return;
		const limitedText = limitTextByMaxLength(this.editor, text, options);
		if (!limitedText) return;
		text = limitedText;

		const selectionBefore = selectionSignature(this.editor.model.selection);
		const undoGroup =
			!options.forceNewUndoGroup && selectionBefore === this._lastTypingSelectionAfter
				? `typing:${this._typingUndoGroupId}`
				: this._nextTypingUndoGroup();
		const replacementAttributesToCarry = this._collectReplacementAttributesToCarry(attributeOptions);
		const shouldProbe = isTypingInputProbesEnabled();
		const modelBefore = shouldProbe
			? options.collapseSelectionToEnd
				? (this.editor.model.selection.getLastPosition()?.offset ?? null)
				: (this.editor.model.selection.getFirstPosition()?.offset ?? null)
			: null;
		const paragraphTextBefore = shouldProbe ? this._probeParagraphText() : null;

		this.editor.model.change(
			writer => {
				if (options.collapseSelectionToEnd && !this.editor.model.selection.isCollapsed) {
					const end = this.editor.model.selection.getLastPosition();
					if (end) writer.setSelection(end);
				}
				insertTextWithLineBreaksAtSelection(
					writer,
					this.editor.model.selection,
					text,
					undefined,
					attributeOptions,
				);
				if (replacementAttributesToCarry) {
					for (const [key, value] of Object.entries(replacementAttributesToCarry)) {
						writer.setSelectionAttribute(key, value);
					}
				}
			},
			{ undoGroup, inputText: text },
		);
		this._lastTypingSelectionAfter = selectionSignature(this.editor.model.selection);
		this.editor.editing.view.scrollToTheSelection();

		if (shouldProbe) {
			typingInputProbe('typing:insertText', {
				text: JSON.stringify(text),
				modelBefore,
				modelAfter: this.editor.model.selection.getFirstPosition()?.offset ?? null,
				paragraphBefore: paragraphTextBefore,
				paragraphAfter: this._probeParagraphText(),
				attributeOptions: attributeOptions ?? null,
			});
		}
	}

	private _collectReplacementAttributesToCarry(
		attributeOptions: InsertionAttributeOptions | undefined,
	): Record<string, unknown> | null {
		if (attributeOptions?.plainInsert !== true) return null;
		const selection = this.editor.model.selection;
		if (selection.isCollapsed) return null;
		const schema = this.editor.model.schema;
		const selectedObject = findSelectedObject(selection, schema);
		if (selectedObject) return null;

		const attrs = collectReplacementAttributes(selection);
		const carry: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(attrs)) {
			if (schema.checkAttribute('$text', key)) {
				carry[key] = value;
			}
		}
		return Object.keys(carry).length > 0 ? carry : null;
	}

	private _probeParagraphText(): string | null {
		const block = this.editor.model.selection.getFirstPosition()?.parent;
		if (!(block && 'maxOffset' in block)) return null;
		let out = '';
		for (const child of block.getChildren()) {
			if ('data' in child && typeof child.data === 'string') {
				out += child.data;
			}
		}
		return out;
	}

	private _deleteBackward(unit: 'grapheme' | 'word' = 'grapheme'): void {
		if (!this._fireDeleteInputEvent('backward')) return;
		this._resetTypingUndoGroup();
		const restoreScroll = this._captureScrollForDelete();
		this.editor.model.change(writer => {
			const selection = this.editor.model.selection;
			const schema = this.editor.model.schema;
			const selectedObject = findSelectedObject(selection, schema);
			if (selectedObject) {
				const insertPosition = writer.createPositionBefore(selectedObject);
				writer.remove(selectedObject);
				writer.setSelection(insertPosition);
				return;
			}
			if (!selection.isCollapsed) {
				deleteSelectionContent(writer, selection, { deleteAdjacentWordSpace: true });
				return;
			}
			if (unit === 'word') deleteWordBackward(writer, selection);
			else deleteGraphemeBackward(writer, selection);
		});
		restoreScroll?.();
	}

	private _normalizeAutocorrectOffInsert(
		event: InputEvent,
		data: string,
	): { data: string; collapseSelectionToEnd: boolean } {
		if (data !== '. ' && data !== '。') {
			return { data, collapseSelectionToEnd: false };
		}
		if (!this._isAutocorrectDisabled(event)) {
			return { data, collapseSelectionToEnd: false };
		}
		const range = this._singleSpaceReplacementRange(event);
		if (!range) {
			return { data, collapseSelectionToEnd: false };
		}

		return { data: ' ', collapseSelectionToEnd: true };
	}

	private _isAutocorrectDisabled(event: InputEvent): boolean {
		const target = event.target;
		if (!(target instanceof HTMLElement)) return false;
		const editable = target.matches('[data-editor-clone-editable="true"]')
			? target
			: target.closest('[data-editor-clone-editable="true"]');
		return editable?.getAttribute('autocorrect') === 'off';
	}

	private _singleSpaceReplacementRange(event: InputEvent): StaticRange | null {
		if (typeof event.getTargetRanges !== 'function') return null;
		const range = event.getTargetRanges()[0];
		if (!range || range.collapsed) return null;
		if (range.startContainer !== range.endContainer) return null;
		if (range.startContainer.nodeType !== 3) return null;
		if (range.endOffset - range.startOffset !== 1) return null;
		const text = range.startContainer as Text;
		return text.data.slice(range.startOffset, range.endOffset) === ' ' ? range : null;
	}

	private _deleteForward(): void {
		if (!this._fireDeleteInputEvent('forward')) return;
		this._resetTypingUndoGroup();
		const restoreScroll = this._captureScrollForDelete();
		this.editor.model.change(writer => {
			const selection = this.editor.model.selection;
			if (!selection.isCollapsed) {
				deleteSelectionContent(writer, selection, { deleteAdjacentWordSpace: true });
				return;
			}
			deleteGraphemeForward(writer, selection);
		});
		restoreScroll?.();
	}

	private _insertTextWillDeleteContent(options: { collapseSelectionToEnd?: boolean }): boolean {
		const selection = this.editor.model.selection;
		if (options.collapseSelectionToEnd && !selection.isCollapsed) return false;
		if (!selection.isCollapsed) return true;
		return Boolean(findSelectedObject(selection, this.editor.model.schema));
	}

	private _fireDeleteInputEvent(direction: 'backward' | 'forward' | 'replace'): boolean {
		const info = this.editor.editing.view.fire('delete', {
			direction,
			selection: this.editor.model.selection,
		});
		return !info.stopped;
	}

	private _captureScrollForDelete(): (() => void) | null {
		const selection = this.editor.model.selection;
		if (selection.isCollapsed && !selectionIsInsideBlock(selection, 'codeBlock')) return null;
		const root = this.editor.editing.view.getDomRoot('main');
		const win = root?.ownerDocument.defaultView ?? (typeof window !== 'undefined' ? window : null);
		if (!win) return null;
		const windowX = win.scrollX;
		const windowY = win.scrollY;
		const scrollers = collectScrollableAncestors(root);
		return () => {
			restoreSoon(() => {
				win.scrollTo(windowX, windowY);
				for (const { element, left, top } of scrollers) {
					element.scrollLeft = left;
					element.scrollTop = top;
				}
			});
		};
	}

	private _nextTypingUndoGroup(): string {
		this._typingUndoGroupId += 1;
		return `typing:${this._typingUndoGroupId}`;
	}

	private _resetTypingUndoGroup(): void {
		this._lastTypingSelectionAfter = null;
	}

	private _isCompositionDuplicate(event: InputEvent): boolean {
		return typeof event.inputType === 'string' && COMPOSITION_INPUT_TYPES.has(event.inputType);
	}

	private _consumeDuplicateCompositionCommit(data: string): boolean {
		const commit = this._lastCompositionCommit;
		if (!commit) return false;
		this._lastCompositionCommit = null;
		return commit.data === data && Date.now() - commit.time <= 250;
	}
}

function collectScrollableAncestors(
	root: HTMLElement | null,
): Array<{ element: HTMLElement; left: number; top: number }> {
	const out: Array<{ element: HTMLElement; left: number; top: number }> = [];
	let current = root;
	while (current) {
		if (
			current.scrollTop !== 0 ||
			current.scrollLeft !== 0 ||
			current.scrollHeight > current.clientHeight ||
			current.scrollWidth > current.clientWidth
		) {
			out.push({ element: current, left: current.scrollLeft, top: current.scrollTop });
		}
		current = current.parentElement;
	}
	return out;
}

function restoreSoon(callback: () => void): void {
	callback();
	if (typeof queueMicrotask === 'function') queueMicrotask(callback);
	else void Promise.resolve().then(callback);
	const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null;
	raf?.(() => callback());
}

function limitTextByMaxLength(
	editor: Plugin['editor'],
	text: string,
	options: { readonly collapseSelectionToEnd?: boolean },
): string {
	const maxLength = readMaxLength(editor.config.get('maxLength') ?? editor.config.get('typing.maxLength'));
	if (maxLength === null) return text;

	const root = editor.model.getRoot('main');
	if (!root) return text;

	const currentLength = countTextInRange(model.Range.createIn(root));
	const selectionLength = options.collapseSelectionToEnd ? 0 : countSelectedText(editor.model.selection);
	const available = maxLength - Math.max(0, currentLength - selectionLength);
	if (available <= 0) return '';
	if (text.length <= available) return text;
	return text.slice(0, available);
}

function readMaxLength(value: unknown): number | null {
	if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.floor(value));
	if (typeof value === 'string' && value.trim() !== '') {
		const parsed = Number.parseInt(value.trim(), 10);
		if (Number.isFinite(parsed)) return Math.max(0, parsed);
	}
	return null;
}

function countSelectedText(selection: model.Selection): number {
	let count = 0;
	for (const range of selection.getRanges()) {
		if (!range.isCollapsed) {
			count += countTextInRange(range);
		}
	}
	return count;
}

function countTextInRange(range: model.Range): number {
	let count = 0;
	for (const step of range.getWalker()) {
		if (step.type === 'text') {
			count += step.item.data.length;
		}
	}
	return count;
}

function selectionIsInsideBlock(selection: model.Selection, blockName: string): boolean {
	let current: unknown = selection.getFirstPosition()?.parent;
	while (current instanceof model.Element) {
		if (current.name === blockName) return true;
		current = current.parent;
	}
	return false;
}

function selectionSignature(selection: model.Selection): string {
	const ranges = [...selection.getRanges()].map(range => ({
		start: positionSignature(range.start),
		end: positionSignature(range.end),
	}));
	const attributes = [...selection.getAttributes()].sort(([left], [right]) => left.localeCompare(right));
	return JSON.stringify({
		ranges,
		isBackward: selection.isBackward,
		attributes,
	});
}

function positionSignature(position: model.Position): { readonly root: string; readonly path: readonly number[] } {
	const root = position.root as model.Position['root'] & { readonly rootName?: string };
	return {
		root: root.rootName ?? '$documentFragment',
		path: position.path,
	};
}
