// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import type { conversion } from '@editor-clone/engine';
import { ParagraphEditing, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import IndentCommand from './indentcommand.js';
import {
	DEFAULT_INDENT_MAX,
	DEFAULT_INDENT_MINIMUM_CONTENT_WIDTH,
	DEFAULT_INDENT_OFFSET,
	DEFAULT_INDENT_UNIT,
	INDENT_ATTRIBUTE,
} from './constants.js';
import { getIndentEditableElement, normalizeIndentLevel, readIndentConfig, type IndentConfig } from './indentconfig.js';
import { readIndentFromViewElement, writeIndentToViewElement } from './indentconversion.js';

const INDENTABLE_MODEL_NAMES = [
	'paragraph',
	'heading1',
	'heading2',
	'heading3',
	'heading4',
	'heading5',
	'heading6',
] as const;
const UPCAST_BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;

/** Registers paragraph/heading block indentation schema, conversion, and commands. */
export default class IndentEditing extends Plugin {
	static override readonly pluginName = 'IndentEditing';
	static override readonly requires = [ParagraphEditing];
	private _resizeObserver: ResizeObserver | null = null;
	private readonly _refreshIndentState = (): void => this.editor.commands.get('indent')?.refresh();

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			indent: {
				offset: DEFAULT_INDENT_OFFSET,
				unit: DEFAULT_INDENT_UNIT,
				max: DEFAULT_INDENT_MAX,
				constrainToEditable: true,
				minimumContentWidth: DEFAULT_INDENT_MINIMUM_CONTENT_WIDTH,
				indentOnTab: false,
				tabSpaces: 4,
				tabCharacter: 'space',
			},
		});
		const config = readIndentConfig(editor);

		this._extendIndentableSchema();

		for (const viewName of UPCAST_BLOCKS) {
			editor.conversion.upcast.onElement(
				viewName,
				({ element, children }) => {
					const level = readIndentFromViewElement(element, config);
					if (!level) return null;
					const modelName = modelNameForViewName(viewName);
					if (!editor.model.schema.isRegistered(modelName)) return null;
					if (!editor.model.schema.checkAttribute(modelName, INDENT_ATTRIBUTE)) return null;
					return {
						name: modelName,
						attributes: { [INDENT_ATTRIBUTE]: level },
						children: flattenInlineParagraphWrappers(children),
					};
				},
				priorities.highest,
			);
		}

		registerIndentDowncast(editor.conversion.dataDowncast, config);
		registerIndentDowncast(editor.conversion.editingDowncast, config);

		editor.addCommand('indent', new IndentCommand('increase'));
		editor.addCommand('outdent', new IndentCommand('decrease'));

		// Shift+Tab triggers the outdent command for non-list blocks.
		// The list package handles Tab/Shift+Tab for list items at high priority
		// before keystrokes.press() is invoked, so there is no conflict.
		editor.keystrokes.set(
			'Shift+Tab',
			(_event, cancel) => {
				const command = editor.commands.get('outdent');
				if (!command?.isEnabled) return false;
				editor.execute('outdent');
				cancel();
				return true;
			},
			{ priority: priorities.normal },
		);

		if (config.indentOnTab) {
			editor.keystrokes.set(
				'Tab',
				(_event, cancel) => {
					insertConfiguredTabSpaces(editor, config.tabSpaces, config.tabCharacter);
					cancel();
					return true;
				},
				{ priority: priorities.normal },
			);
		}
	}

	override afterInit(): void {
		this._extendIndentableSchema();
		this.listenTo(this.editor, 'ready', () => this._installEditableResizeRefresh());
		this._installEditableResizeRefresh();
	}

	override destroy(): void {
		this._resizeObserver?.disconnect();
		this._resizeObserver = null;
		globalThis.removeEventListener?.('resize', this._refreshIndentState);
		super.destroy();
	}

	private _extendIndentableSchema(): void {
		const schema = this.editor.model.schema;
		for (const modelName of INDENTABLE_MODEL_NAMES) {
			if (schema.isRegistered(modelName)) {
				schema.extend(modelName, { allowAttributes: INDENT_ATTRIBUTE });
			}
		}
	}

	private _installEditableResizeRefresh(): void {
		const editable = getIndentEditableElement(this.editor);
		if (!editable || this._resizeObserver) return;
		if (typeof ResizeObserver === 'function') {
			this._resizeObserver = new ResizeObserver(this._refreshIndentState);
			this._resizeObserver.observe(editable);
		}
		globalThis.addEventListener?.('resize', this._refreshIndentState);
		this._refreshIndentState();
	}
}

function registerIndentDowncast(dispatcher: conversion.DowncastDispatcher, config: IndentConfig): void {
	dispatcher.onAttribute(
		INDENT_ATTRIBUTE,
		(_info, data, api) => {
			if (data.item instanceof model.Text) {
				api.consumable.consume(data.item, `attribute:${INDENT_ATTRIBUTE}`);
				return;
			}
			if (!(data.item instanceof model.Element)) return;
			if (!api.consumable.consume(data.item, `attribute:${INDENT_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			writeIndentToViewElement(api.writer, viewElement, normalizeIndentLevel(data.newValue, config), config);
		},
		priorities.high,
	);
}

function modelNameForViewName(viewName: string): string {
	return viewName === 'p' ? 'paragraph' : `heading${viewName.slice(1)}`;
}

function insertConfiguredTabSpaces(
	editor: Plugin['editor'],
	tabSpaces: number,
	tabCharacter: IndentConfig['tabCharacter'],
): void {
	const spaces = (tabCharacter === 'nbsp' ? '\u00a0' : ' ').repeat(Math.max(1, tabSpaces));
	editor.model.change(writer => {
		const selection = editor.model.selection;
		const range = selection.getFirstRange();
		if (!range) return;
		const attributes = Object.fromEntries(selection.getAttributes());
		const insertionPosition = range.start;
		if (!range.isCollapsed) writer.remove(range);
		writer.insertText(spaces, attributes, insertionPosition);
		writer.setSelection(insertionPosition.getShiftedBy(spaces.length));
	});
	editor.editing?.forceRender();
}
