// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { priorities } from '@editor-clone/utils';
import { LINK_HREF } from '../constants.js';
import type { LinkDecoratorSet } from '../decorators/linkdecoratorconfig.js';
import LinkEditing from '../linkediting.js';
import {
	collectTextBeforePosition,
	findAutolinkTokenBeforeSpace,
	findAutolinkTokensInText,
	normalizeAllowedLinkProtocols,
	normalizeLinkHref,
} from '../linkutils.js';

interface LastAutolinkConversion {
	readonly parent: model.Element;
	readonly startOffset: number;
	readonly endOffset: number;
	readonly afterSpaceOffset: number;
}

interface ClipboardInputData {
	readonly method: 'html' | 'text';
	readonly content: string;
	preventDefault(): void;
}

/** Converts typed URLs followed by whitespace into links. */
export default class AutoLink extends Plugin {
	static override readonly pluginName = 'AutoLink';
	static override readonly requires = [LinkEditing];

	private _lastConversion: LastAutolinkConversion | null = null;
	private _applying = false;
	private _typingTimer: ReturnType<typeof setTimeout> | null = null;
	private _typingDebounce = 400;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			autolink: {
				autoLinkableUrlProtocols: undefined,
				typingDebounce: 400,
			},
		});
		const decorators = (editor.plugins.get('LinkEditing') as LinkEditing).decorators;
		const allowedProtocols = normalizeAllowedLinkProtocols(
			editor.config.get('link.allowedProtocols'),
			editor.config.get('link.safeUrlProtocols'),
			editor.config.get('autolink.autoLinkableUrlProtocols'),
		);
		this._typingDebounce = readTypingDebounce(editor.config.get('autolink.typingDebounce'));

		this.listenTo(
			editor.editing.view,
			'paste',
			(evt, ...args) => {
				if (editor.plugins.has('ClipboardPipeline')) return;
				const event = args[0] as ClipboardEvent;
				if (editor.editing.view.isComposing) return;
				const selection = editor.model.selection;
				if (selection.isCollapsed) return;
				const html = event.clipboardData?.getData('text/html') ?? '';
				if (html.trim()) return;
				const text = event.clipboardData?.getData('text/plain') ?? '';
				const href = normalizePlainPastedUrl(text, allowedProtocols);
				if (!href) return;

				event.preventDefault();
				evt.stop();
				if (!this._replaceWholeContentSelectionWithPastedUrl(text, href, decorators)) {
					editor.execute('link', { href });
				}
			},
			{ priority: priorities.highest },
		);

		this.listenTo(
			editor.editing.view,
			'clipboardInput',
			(_evt, data) => {
				const input = data as ClipboardInputData;
				if (editor.editing.view.isComposing) return;
				if (input.method !== 'text') return;

				const selection = editor.model.selection;
				if (selection.isCollapsed) return;

				const href = normalizePlainPastedUrl(input.content, allowedProtocols);
				if (!href) return;

				input.preventDefault();
				if (!this._replaceWholeContentSelectionWithPastedUrl(input.content, href, decorators)) {
					editor.execute('link', { href });
				}
			},
			{ priority: priorities.highest },
		);

		this.listenTo(editor.model, 'change:data', (_info, ...args) => {
			const payload = args[0] as model.ChangeDataPayload | undefined;
			this._clearStaleLastConversion(payload);
			if (!shouldCheckAutolink(payload)) {
				if (shouldScheduleIdleAutolink(payload)) {
					this._scheduleIdleAutolink(decorators, allowedProtocols);
				} else if (payload?.operations.length) {
					this._cancelIdleAutolink();
				}
				return;
			}
			this._cancelIdleAutolink();
			if (this._applying) return;
			const selection = editor.model.selection;
			if (!selection.isCollapsed) return;
			const position = selection.getFirstPosition();
			if (!position || !(position.parent instanceof model.Element)) return;
			const parent = position.parent;
			const before = collectTextBeforePosition(position);
			if (before === null) return;
			if (
				shouldBatchAutolink(payload) &&
				shouldUseBatchAutolink(before, allowedProtocols) &&
				this._autolinkPlainTextInParent(parent, decorators, allowedProtocols)
			)
				return;
			const match = findAutolinkTokenBeforeSpace(before, { allowedProtocols });
			if (!match) return;

			const range = new model.Range(
				model.Position.fromParentAndOffset(parent, match.startOffset),
				model.Position.fromParentAndOffset(parent, match.endOffset),
			);
			if (range.isCollapsed) return;
			let alreadyLinked = false;
			for (const step of range.getWalker()) {
				if (step.type === 'text' && step.item.textNode.hasAttribute(LINK_HREF)) {
					alreadyLinked = true;
					break;
				}
			}
			if (alreadyLinked) return;

			this._applying = true;
			editor.model.enqueueChange(writer => {
				writer.setAttribute(LINK_HREF, match.href, range);
				for (const decorator of decorators.manual) {
					if (decorator.defaultValue) writer.setAttribute(decorator.modelAttribute, true, range);
				}
				this._lastConversion = {
					parent,
					startOffset: match.startOffset,
					endOffset: match.endOffset,
					afterSpaceOffset: position.offset,
				};
			});
			queueMicrotask(() => {
				this._applying = false;
			});
		});

		editor.keystrokes.set(
			'Backspace',
			(_event, cancel) => {
				if (!this._lastConversion) return false;
				const selection = editor.model.selection;
				if (!selection.isCollapsed) return false;
				const position = selection.getFirstPosition();
				const last = this._lastConversion;
				if (!position || position.parent !== last.parent || position.offset !== last.afterSpaceOffset) return false;
				this._applying = true;
				editor.model.change(writer => {
					const range = new model.Range(
						model.Position.fromParentAndOffset(last.parent, last.startOffset),
						model.Position.fromParentAndOffset(last.parent, last.endOffset),
					);
					writer.removeAttribute(LINK_HREF, range);
					for (const decorator of decorators.manual) writer.removeAttribute(decorator.modelAttribute, range);
					writer.setSelection(model.Position.fromParentAndOffset(last.parent, last.afterSpaceOffset));
				});
				this._lastConversion = null;
				this._applying = false;
				cancel();
				return true;
			},
			{ priority: priorities.highest },
		);
	}

	override destroy(): void {
		this._cancelIdleAutolink();
		super.destroy();
	}

	private _autolinkPlainTextInParent(
		parent: model.Element,
		decorators: LinkDecoratorSet,
		allowedProtocols: readonly string[],
	): boolean {
		const matches: Array<{ readonly range: model.Range; readonly href: string }> = [];
		for (const child of parent.getChildren()) {
			if (!(child instanceof model.Text) || child.hasAttribute(LINK_HREF)) continue;
			const childStart = child.startOffset ?? 0;
			for (const match of findAutolinkTokensInText(child.data, { allowedProtocols })) {
				matches.push({
					href: match.href,
					range: new model.Range(
						model.Position.fromParentAndOffset(parent, childStart + match.startOffset),
						model.Position.fromParentAndOffset(parent, childStart + match.endOffset),
					),
				});
			}
		}
		if (matches.length === 0) return false;

		this._applying = true;
		this.editor.model.enqueueChange(writer => {
			for (const { range, href } of matches) {
				writer.setAttribute(LINK_HREF, href, range);
				for (const decorator of decorators.manual) {
					if (decorator.defaultValue) writer.setAttribute(decorator.modelAttribute, true, range);
				}
			}
			this._lastConversion = null;
		});
		queueMicrotask(() => {
			this._applying = false;
		});
		return true;
	}

	private _replaceWholeContentSelectionWithPastedUrl(
		text: string,
		href: string,
		decorators: LinkDecoratorSet,
	): boolean {
		const selection = this.editor.model.selection;
		if (!selectionCoversWholeEditableContent(selection)) return false;
		if (selectionContainsLinkedText(selection)) return false;

		this.editor.model.change(writer => {
			const range = selection.getFirstRange();
			if (!range) return;
			const start = range.start;
			const parent = start.parent;
			const attrs = createAutolinkAttributes(href, decorators);

			writer.remove(range);

			if (parent instanceof model.Element && this.editor.model.schema.checkChild(parent, '$text')) {
				const offset = Math.min(start.offset, parent.maxOffset);
				const inserted = writer.insertText(text, attrs, parent, offset);
				writer.setSelection(writer.createPositionAfter(inserted));
				return;
			}

			const root = this.editor.model.getRoot('main');
			if (!root || !this.editor.model.schema.checkChild(root, 'paragraph')) return;
			const paragraph = writer.createElement('paragraph');
			writer.insert(paragraph, root, Math.min(start.path[0] ?? root.maxOffset, root.maxOffset));
			const inserted = writer.insertText(text, attrs, paragraph, 0);
			writer.setSelection(writer.createPositionAfter(inserted));
		});

		return true;
	}

	private _scheduleIdleAutolink(
		decorators: LinkDecoratorSet,
		allowedProtocols: readonly string[],
	): void {
		this._cancelIdleAutolink();
		this._typingTimer = setTimeout(() => {
			this._typingTimer = null;
			if (this._applying || this.editor.editing.view.isComposing) return;
			const selection = this.editor.model.selection;
			if (!selection.isCollapsed) return;
			const position = selection.getFirstPosition();
			if (!position || !(position.parent instanceof model.Element)) return;
			const before = collectTextBeforePosition(position);
			if (before === null) return;
			const match = findTerminalAutolinkToken(before, allowedProtocols);
			if (!match) return;

			const range = new model.Range(
				model.Position.fromParentAndOffset(position.parent, match.startOffset),
				model.Position.fromParentAndOffset(position.parent, match.endOffset),
			);
			if (rangeContainsLinkedText(range)) return;

			this._applying = true;
			this.editor.model.enqueueChange(writer => {
				writer.setAttribute(LINK_HREF, match.href, range);
				for (const decorator of decorators.manual) {
					if (decorator.defaultValue) writer.setAttribute(decorator.modelAttribute, true, range);
				}
				this._lastConversion = {
					parent: position.parent as model.Element,
					startOffset: match.startOffset,
					endOffset: match.endOffset,
					afterSpaceOffset: position.offset,
				};
			});
			queueMicrotask(() => {
				this._applying = false;
			});
		}, this._typingDebounce);
	}

	private _cancelIdleAutolink(): void {
		if (this._typingTimer === null) return;
		clearTimeout(this._typingTimer);
		this._typingTimer = null;
	}

	private _clearStaleLastConversion(payload: model.ChangeDataPayload | undefined): void {
		if (!this._lastConversion || this._applying) return;
		if (payload?.operations.length) {
			this._lastConversion = null;
			return;
		}
		const position = this.editor.model.selection.getFirstPosition();
		const last = this._lastConversion;
		if (!position || position.parent !== last.parent || position.offset !== last.afterSpaceOffset) {
			this._lastConversion = null;
		}
	}

}

function shouldCheckAutolink(payload: model.ChangeDataPayload | undefined): boolean {
	if (payload?.isUndoRedo) return false;
	if (payload?.isDocumentReset) return false;
	if (!payload) return true;
	const text = payload.inputText;
	if (text === null || text === undefined) return payload.operations.some(operationInsertsText);
	return /\s/.test(text);
}

function shouldScheduleIdleAutolink(payload: model.ChangeDataPayload | undefined): boolean {
	if (!payload || payload.isUndoRedo || payload.isDocumentReset) return false;
	return (
		typeof payload.inputText === 'string' &&
		payload.inputText.length > 0 &&
		!/\s/.test(payload.inputText)
	);
}

function readTypingDebounce(value: unknown): number {
	const parsed = Number(value);
	if (!Number.isFinite(parsed) || parsed < 0) return 400;
	return Math.min(5000, Math.round(parsed));
}

function findTerminalAutolinkToken(
	textBeforeCaret: string,
	allowedProtocols: readonly string[],
): { readonly startOffset: number; readonly endOffset: number; readonly href: string } | null {
	const matches = findAutolinkTokensInText(textBeforeCaret, { allowedProtocols });
	for (let index = matches.length - 1; index >= 0; index--) {
		const match = matches[index]!;
		if (/^[.,!?;:)]*$/.test(textBeforeCaret.slice(match.endOffset))) return match;
	}
	return null;
}

function rangeContainsLinkedText(range: model.Range): boolean {
	for (const step of range.getWalker()) {
		if (step.type === 'text' && step.item.textNode.hasAttribute(LINK_HREF)) return true;
	}
	return false;
}

function shouldBatchAutolink(payload: model.ChangeDataPayload | undefined): boolean {
	if (!payload) return true;
	const text = payload.inputText;
	if (typeof text === 'string') return text.length > 1 || /[\r\n]/.test(text);
	return payload.operations.some(operation => {
		const maybeInsert = operation as { readonly type?: string; readonly nodes?: readonly unknown[] };
		return (
			operationInsertsText(operation) &&
			maybeInsert.nodes!.some(node => node instanceof model.Text && node.data.length > 1)
		);
	});
}

function operationInsertsText(operation: unknown): boolean {
	const maybeInsert = operation as { readonly type?: string; readonly nodes?: readonly unknown[] };
	return (
		maybeInsert.type === 'insert' &&
		Array.isArray(maybeInsert.nodes) &&
		maybeInsert.nodes.some(node => node instanceof model.Text && node.data.length > 0)
	);
}

function shouldUseBatchAutolink(textBeforeCaret: string, allowedProtocols: readonly string[]): boolean {
	const matches = findAutolinkTokensInText(textBeforeCaret, { allowedProtocols });
	return matches.length > 1 || (matches.length === 1 && !/\s$/.test(textBeforeCaret));
}

function normalizePlainPastedUrl(text: string, allowedProtocols: readonly string[]): string | null {
	const trimmed = text.trim();
	if (!trimmed || trimmed !== text) return null;
	if (/\s/.test(trimmed)) return null;
	return normalizeLinkHref(trimmed, { autolink: true, allowedProtocols });
}

function createAutolinkAttributes(href: string, decorators: LinkDecoratorSet): Record<string, unknown> {
	const attrs: Record<string, unknown> = { [LINK_HREF]: href };
	for (const decorator of decorators.manual) {
		if (decorator.defaultValue) attrs[decorator.modelAttribute] = true;
	}
	return attrs;
}

function selectionCoversWholeEditableContent(selection: model.Selection): boolean {
	if (selection.isCollapsed) return false;
	const ranges = [...selection.getRanges()].filter(range => !range.isCollapsed);
	if (ranges.length !== 1) return false;

	const range = ranges[0]!;
	const root = range.root;
	if (!(root instanceof model.Element) || root.childCount === 0) return false;

	if (range.start.parent === root && range.start.offset === 0 && range.end.parent === root && range.end.offset === root.maxOffset) {
		return true;
	}

	const first = root.getChild(0);
	const last = root.getChild(root.childCount - 1);
	return (
		first instanceof model.Element &&
		last instanceof model.Element &&
		range.start.parent === first &&
		range.start.offset === 0 &&
		range.end.parent === last &&
		range.end.offset === last.maxOffset
	);
}

function selectionContainsLinkedText(selection: model.Selection): boolean {
	for (const range of selection.getRanges()) {
		for (const step of range.getWalker()) {
			if (step.type === 'text' && step.item.textNode.hasAttribute(LINK_HREF)) {
				return true;
			}
		}
	}
	return false;
}
