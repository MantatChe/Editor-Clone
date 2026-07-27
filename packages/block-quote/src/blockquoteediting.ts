// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, type conversion } from '@editor-clone/engine';
import { ParagraphEditing, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import BlockQuoteCommand, { findEnclosingBlockQuote } from './blockquotecommand.js';
import { BLOCK_QUOTE_MODEL, BLOCK_QUOTE_VIEW } from './constants.js';

/** Registers block quote schema, conversion, command, and empty-quote Enter exit. */
export default class BlockQuoteEditing extends Plugin {
	static override readonly pluginName = 'BlockQuoteEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;
		editor.config.define({
			blockQuote: {
				element: BLOCK_QUOTE_VIEW,
			},
		});
		const viewElementName = readBlockQuoteViewElementName(editor.config.get('blockQuote'));
		schema.register(BLOCK_QUOTE_MODEL, {
			allowIn: ['$root', BLOCK_QUOTE_MODEL],
			allowChildren: '$block',
			isBlock: true,
		});

		editor.conversion.upcast.onElement(
			viewElementName,
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				return {
					name: BLOCK_QUOTE_MODEL,
					children: normalizeQuoteChildren(children, schema),
				};
			},
			priorities.high,
		);

		editor.conversion.for('dataDowncast').elementToElement({
			model: BLOCK_QUOTE_MODEL,
			view: viewElementName,
		});
		editor.conversion.for('editingDowncast').elementToElement({
			model: BLOCK_QUOTE_MODEL,
			view: (_modelElement, { writer }) =>
				writer.createContainerElement(viewElementName, {
					class: 'editor-block-quote',
					'aria-label': 'Block quote',
				}),
		});

		editor.addCommand('blockQuote', new BlockQuoteCommand());
		this._registerEmptyEnterExit();
	}

	override afterInit(): void {
		const schema = this.editor.model.schema;
		if (schema.isRegistered('listItem')) {
			schema.extend(BLOCK_QUOTE_MODEL, { allowIn: 'listItem' });
		}
	}

	private _registerEmptyEnterExit(): void {
		const view = this.editor.editing.view;
		this.listenTo(
			view,
			'beforeinput',
			(evt, ...args) => {
				const event = args[0] as InputEvent;
				if (event.inputType !== 'insertParagraph') return;
				if (this._exitEmptyQuote()) {
					event.preventDefault();
					evt.stop();
				}
			},
			{ priority: priorities.high },
		);

		this.listenTo(
			view,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.key !== 'Enter' || event.isComposing || view.isComposing) return;
				if (this._exitEmptyQuote()) {
					event.preventDefault();
					evt.stop();
				}
			},
			{ priority: priorities.high },
		);
	}

	private _exitEmptyQuote(): boolean {
		const editor = this.editor;
		const position = editor.model.selection.getFirstPosition();
		if (!position || !editor.model.selection.isCollapsed) return false;
		const paragraph = position.parent;
		if (!(paragraph instanceof model.Element) || paragraph.name !== 'paragraph' || !paragraph.isEmpty) return false;
		const quote = findEnclosingBlockQuote(position);
		if (!quote || paragraph.parent !== quote) return false;

		editor.model.change(writer => {
			const quoteParent = quote.parent;
			if (!quoteParent) return;
			const exitOffset = (quote.startOffset ?? 0) + 1;
			writer.remove(paragraph);
			const exitParagraph = writer.createElement('paragraph');
			writer.insert(exitParagraph, quoteParent, exitOffset);
			if (quote.childCount === 0) writer.remove(quote);
			writer.setSelection(writer.createPositionAt(exitParagraph, 0));
		});
		return true;
	}
}

type UpcastResult = conversion.UpcastResult;

function readBlockQuoteViewElementName(rawConfig: unknown): string {
	const value =
		rawConfig && typeof rawConfig === 'object'
			? (rawConfig as { readonly element?: unknown }).element
			: undefined;
	if (typeof value !== 'string') return BLOCK_QUOTE_VIEW;
	const normalized = value.trim().toLowerCase();
	if (!/^[a-z][a-z0-9-]*$/u.test(normalized)) return BLOCK_QUOTE_VIEW;
	if (VOID_BLOCK_QUOTE_VIEW_ELEMENTS.has(normalized)) return BLOCK_QUOTE_VIEW;
	return normalized;
}

const VOID_BLOCK_QUOTE_VIEW_ELEMENTS = new Set([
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

function normalizeQuoteChildren(children: UpcastResult[], schema: model.Schema): UpcastResult[] {
	const normalized: UpcastResult[] = [];
	let inlineBuffer: UpcastResult[] = [];
	const flushInline = () => {
		if (inlineBuffer.length === 0) return;
		normalized.push({ name: 'paragraph', children: flattenInlineParagraphWrappers(inlineBuffer) });
		inlineBuffer = [];
	};

	for (const child of children) {
		if ('name' in child && schema.isBlock(child.name)) {
			flushInline();
			normalized.push(child);
			continue;
		}
		inlineBuffer.push(child);
	}
	flushInline();
	return normalized;
}
