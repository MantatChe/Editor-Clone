// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { conversion, model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { isUnsafeCssValue, priorities } from '@editor-clone/utils';
import { insertLineBreakIntoCodeBlock } from './codeblocklinebreak.js';
import { HARD_BREAK_ATTRIBUTES, HARD_BREAK_COMMAND, HARD_BREAK_MODEL, HARD_BREAK_VIEW } from './constants.js';
import InsertHardBreakCommand, { insertHardBreakAtSelection } from './inserthardbreakcommand.js';
import { findAncestorByName } from './modelutils.js';

/** Registers hard-break schema, conversion, command, and Shift+Enter handling. */
export default class HardBreakEditing extends Plugin {
	static override readonly pluginName = 'HardBreakEditing';
	static override readonly requires = [ParagraphEditing];

	private _suppressNextBeforeInput = false;

	override init(): void {
		const editor = this.editor;
		editor.model.schema.register(HARD_BREAK_MODEL, {
			inheritTypesFrom: '$inlineObject',
			allowIn: '$block',
			allowAttributes: [HARD_BREAK_ATTRIBUTES],
		});
		editor.model.schema.extend('$block', { allowChildren: HARD_BREAK_MODEL });

		editor.conversion.upcast.onElement(
			HARD_BREAK_VIEW,
			({ element, consumable }) => {
				if (!consumable.consume(element, 'name')) return null;
				const attributes = readHardBreakAttributes(element);
				return Object.keys(attributes).length > 0
					? { name: HARD_BREAK_MODEL, attributes: { [HARD_BREAK_ATTRIBUTES]: attributes } }
					: { name: HARD_BREAK_MODEL };
			},
			priorities.high,
		);

		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');
		editor.addCommand(HARD_BREAK_COMMAND, new InsertHardBreakCommand());
		this._registerInputHandling();
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		this.editor.conversion[pipeline].onInsert(
			HARD_BREAK_MODEL,
			(_info, data, api) => this._insertHardBreak(data, api),
			priorities.high,
		);
	}

	private _insertHardBreak(data: { readonly item: unknown }, api: conversion.DowncastConversionApi): void {
		const item = data.item;
		if (!(item instanceof model.Element) || item.name !== HARD_BREAK_MODEL) return;
		if (!api.consumable.consume(item, 'name')) return;
		const rawAttributes = item.getAttribute(HARD_BREAK_ATTRIBUTES);
		const br = api.writer.createEmptyElement(HARD_BREAK_VIEW);
		if (isPlainStringRecord(rawAttributes)) {
			for (const [key, value] of Object.entries(rawAttributes)) api.writer.setAttribute(br, key, value);
		}
		api.mapper.bindElements(item, br);
	}

	private _registerInputHandling(): void {
		const viewDocument = this.editor.editing.view;

		this.listenTo(
			viewDocument,
			'beforeinput',
			(evt, ...args) => {
				const event = args[0] as InputEvent;
				if (event.defaultPrevented) return;
				if (this._suppressNextBeforeInput && event.inputType === 'insertParagraph') {
					event.preventDefault();
					evt.stop();
					this._suppressNextBeforeInput = false;
					return;
				}
				if (event.inputType !== 'insertLineBreak') return;
				if (event.isComposing || viewDocument.isComposing) return;
				event.preventDefault();
				evt.stop();
				if (this._suppressNextBeforeInput) {
					this._suppressNextBeforeInput = false;
					return;
				}
				this._insertFromCurrentSelection();
			},
			{ priority: priorities.highest },
		);

		this.listenTo(
			viewDocument,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.defaultPrevented) return;
				if (event.key !== 'Enter' || !event.shiftKey) return;
				if (event.isComposing || viewDocument.isComposing) return;
				event.preventDefault();
				evt.stop();
				this._insertFromCurrentSelection();
				this._suppressNextBeforeInput = true;
				queueMicrotask(() => {
					this._suppressNextBeforeInput = false;
				});
			},
			{ priority: priorities.highest },
		);
	}

	private _insertFromCurrentSelection(): void {
		const selection = this.editor.model.selection;
		const position = selection.getFirstPosition();
		const restoreScroll = captureSoftBreakScroll(this.editor);

		this.editor.model.change(writer => {
			if (findAncestorByName(position, 'codeBlock')) {
				insertLineBreakIntoCodeBlock(writer, selection);
				return;
			}
			insertHardBreakAtSelection(writer, selection, this.editor.model.schema);
		});
		this.editor.editing.forceRender();
		restoreScroll?.();
	}
}

function readHardBreakAttributes(element: view.ViewElement): Record<string, string> {
	const attrs: Record<string, string> = {};

	for (const [rawName, rawValue] of element.getAttributes()) {
		const name = rawName.toLowerCase();
		if (!isSafeHardBreakAttributeName(rawName)) continue;
		const value = sanitizeHardBreakAttributeValue(name, rawValue);
		if (!value) continue;
		attrs[rawName] = value;
	}

	return attrs;
}

function isSafeHardBreakAttributeName(name: string): boolean {
	const lower = name.toLowerCase();
	if (lower.startsWith('on')) return false;
	if (!/^[A-Za-z_][A-Za-z0-9_.:-]*$/u.test(name)) return false;
	if (lower === 'class' || lower === 'style') return true;
	if (lower.startsWith('data-') || lower.startsWith('aria-')) return true;
	return ['id', 'title', 'dir', 'lang'].includes(lower);
}

function sanitizeHardBreakAttributeValue(name: string, value: unknown): string | null {
	const text = String(value ?? '').trim();
	if (!text && name !== 'class') return null;
	if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) return null;
	if (name === 'class') {
		const tokens = text
			.split(/\s+/)
			.map(token => token.trim())
			.filter(token => /^[A-Za-z_][A-Za-z0-9_-]{0,127}$/u.test(token));
		return tokens.length > 0 ? [...new Set(tokens)].join(' ') : null;
	}
	if (name === 'style') {
		const style = sanitizeHardBreakStyle(text);
		return style || null;
	}
	return text;
}

function sanitizeHardBreakStyle(style: string): string {
	const declarations: string[] = [];
	for (const part of style.split(';')) {
		const index = part.indexOf(':');
		if (index <= 0) continue;
		const property = part.slice(0, index).trim().toLowerCase();
		const value = part.slice(index + 1).trim();
		if (!property || !value) continue;
		if (!/^(?:--)?[a-z][a-z0-9-]{0,63}$/i.test(property)) continue;
		if (isUnsafeCssValue(value)) continue;
		declarations.push(`${property}:${value}`);
	}
	return declarations.join(';');
}

function isPlainStringRecord(value: unknown): value is Record<string, string> {
	return (
		!!value &&
		typeof value === 'object' &&
		!Array.isArray(value) &&
		Object.values(value).every(item => typeof item === 'string')
	);
}

function captureSoftBreakScroll(editor: Plugin['editor']): (() => void) | null {
	const editable = getEditableElement(editor);
	const win = editable?.ownerDocument.defaultView ?? (typeof window !== 'undefined' ? window : null);
	if (!win) return null;

	const windowX = win.scrollX;
	const windowY = win.scrollY;
	const shouldPinToBottom = selectionIsAtDocumentEnd(editor.model.selection);
	const scrollers = collectScrollableAncestors(editable);
	if (scrollers.length === 0 && windowX === 0 && windowY === 0) return null;

	return () => {
		restoreSoon(() => {
			win.scrollTo(windowX, windowY);
			for (const scroller of scrollers) {
				const maxTop = Math.max(0, scroller.element.scrollHeight - scroller.element.clientHeight);
				scroller.element.scrollLeft = scroller.left;
				scroller.element.scrollTop =
					scroller.wasPinnedToBottom || shouldPinToBottom ? maxTop : Math.max(0, maxTop - scroller.bottomGap);
			}
		});
	};
}

function getEditableElement(editor: Plugin['editor']): HTMLElement | null {
	const editorWithUi = editor as Plugin['editor'] & {
		readonly ui?: { readonly view?: { readonly editableView?: { readonly element?: HTMLElement | null } } };
	};
	return editorWithUi.ui?.view?.editableView?.element ?? editor.editing.view.getDomRoot('main');
}

function collectScrollableAncestors(root: HTMLElement | null): Array<{
	readonly element: HTMLElement;
	readonly left: number;
	readonly bottomGap: number;
	readonly wasPinnedToBottom: boolean;
}> {
	const out: Array<{
		readonly element: HTMLElement;
		readonly left: number;
		readonly bottomGap: number;
		readonly wasPinnedToBottom: boolean;
	}> = [];
	let current = root;
	while (current) {
		if (
			current.scrollTop !== 0 ||
			current.scrollLeft !== 0 ||
			current.scrollHeight > current.clientHeight ||
			current.scrollWidth > current.clientWidth
		) {
			const maxTop = Math.max(0, current.scrollHeight - current.clientHeight);
			const bottomGap = Math.max(0, maxTop - current.scrollTop);
			out.push({
				element: current,
				left: current.scrollLeft,
				bottomGap,
				wasPinnedToBottom: bottomGap <= 2,
			});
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

function selectionIsAtDocumentEnd(selection: model.Selection): boolean {
	if (!selection.isCollapsed) return false;
	const position = selection.getLastPosition();
	const root = position?.root;
	if (!position) return false;
	if (!(root instanceof model.Element)) return false;

	const tail = new model.Range(position, model.Position.fromParentAndOffset(root, root.maxOffset));
	for (const step of tail.getWalker()) {
		if (step.type === 'text' && step.item.data.length > 0) return false;
		if (step.type === 'elementStart') return false;
	}
	return true;
}
