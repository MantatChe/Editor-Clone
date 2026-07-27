// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, type conversion } from '@editor-clone/engine';
import { HeadingEditing } from '@editor-clone/heading';
import { ParagraphEditing, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { HTML_CLASSES_ATTRIBUTE } from './constants.js';
import StyleCommand from './stylecommand.js';
import {
	modelNameForViewElementName,
	readStyleBlockClassString,
	viewElementNameForModelBlock,
	writeStyleBlockClassString,
} from './styleblockutils.js';
import { readHtmlClassesFromViewElement, writeHtmlClassesToViewElement } from './styleconversion.js';
import { resolveImportedStyleDefinitions } from './styleimportcss.js';
import { getManagedClasses, readStyleDefinitions, type StyleDefinition } from './styleconfig.js';
import { removeClasses } from './styleutils.js';

const UPCAST_STYLE_BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'table'] as const;
const LIST_MODEL = 'list';
const BLOCK_QUOTE_MODEL = 'blockQuote';

/** Registers shared class schema, named-style conversion, and command. */
export default class StyleEditing extends Plugin {
	static override readonly pluginName = 'StyleEditing';
	static override readonly requires = [ParagraphEditing, HeadingEditing];

	private _unregisterSelectorPostFixer: (() => void) | null = null;

	override async init(): Promise<void> {
		const editor = this.editor;
		editor.config.define({ style: { definitions: readStyleDefinitions(editor) } });
		const imported = await resolveImportedStyleDefinitions(editor, readStyleDefinitions(editor));
		editor.config.set('style.definitions', imported.definitions);
		const definitions = readStyleDefinitions(editor);

		editor.model.schema.extend('$block', { allowAttributes: HTML_CLASSES_ATTRIBUTE });
		editor.model.schema.extend('$blockObject', { allowAttributes: HTML_CLASSES_ATTRIBUTE });
		this._extendStyleableListSchema();
		this._extendStyleableBlockQuoteSchema();
		editor.model.schema.setAttributeProperties(HTML_CLASSES_ATTRIBUTE, { copyOnEnter: false });

		for (const viewName of UPCAST_STYLE_BLOCKS) {
			editor.conversion.upcast.onElement(
				viewName,
				({ element, children }) => {
					const classString = readHtmlClassesFromViewElement(element, definitions);
					if (!classString) return null;
					const modelName = modelNameForViewElementName(viewName);
					if (!modelName || !editor.model.schema.isRegistered(modelName)) return null;
					return {
						name: modelName,
						attributes: { [HTML_CLASSES_ATTRIBUTE]: classString },
						children: flattenInlineParagraphWrappers(children),
					};
				},
				priorities.highest,
			);
		}

		registerStyleDowncast(editor.conversion.dataDowncast);
		registerStyleDowncast(editor.conversion.editingDowncast);

		editor.addCommand('style', new StyleCommand());
		this._registerSelectorPostFixer(definitions);
	}

	override afterInit(): void {
		this._extendStyleableListSchema();
		this._extendStyleableBlockQuoteSchema();
	}

	private _extendStyleableListSchema(): void {
		const schema = this.editor.model.schema;
		if (schema.isRegistered(LIST_MODEL)) schema.extend(LIST_MODEL, { allowAttributes: HTML_CLASSES_ATTRIBUTE });
	}

	private _extendStyleableBlockQuoteSchema(): void {
		const schema = this.editor.model.schema;
		if (schema.isRegistered(BLOCK_QUOTE_MODEL)) {
			schema.extend(BLOCK_QUOTE_MODEL, { allowAttributes: HTML_CLASSES_ATTRIBUTE });
		}
	}

	private _registerSelectorPostFixer(definitions: readonly StyleDefinition[]): void {
		this._unregisterSelectorPostFixer = this.editor.model.registerPostFixer(writer => {
			if (!shouldEnforceStyleSelectors(this.editor.model)) return false;
			const root = this.editor.model.getRoot('main');
			if (!root) return false;
			return removeOutOfSelectorStyleClasses(writer, root, definitions);
		});
	}

	override destroy(): void {
		this._unregisterSelectorPostFixer?.();
		this._unregisterSelectorPostFixer = null;
		super.destroy();
	}
}

function registerStyleDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onAttribute(
		HTML_CLASSES_ATTRIBUTE,
		(_info, data, api) => {
			if (data.item instanceof model.Text) {
				api.consumable.consume(data.item, `attribute:${HTML_CLASSES_ATTRIBUTE}`);
				return;
			}
			if (!(data.item instanceof model.Element)) return;
			if (!api.consumable.consume(data.item, `attribute:${HTML_CLASSES_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			writeHtmlClassesToViewElement(api.writer, viewElement, data.oldValue, data.newValue);
		},
		priorities.high,
	);
}


function shouldEnforceStyleSelectors(document: model.Document): boolean {
	if (document.getActiveChangeOptions()?.isDocumentReset) return true;
	return document.getPendingOperations().some(operation => {
		if (operation.type === 'rename') return true;
		if (operation.type !== 'attribute') return false;
		return (operation as { readonly key?: string }).key === HTML_CLASSES_ATTRIBUTE;
	});
}

function removeOutOfSelectorStyleClasses(
	writer: model.Writer,
	root: model.Element | model.DocumentFragment,
	definitions: readonly StyleDefinition[],
): boolean {
	let changed = false;
	for (const child of root.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		changed = removeOutOfSelectorStyleClassesFromElement(writer, child, definitions) || changed;
		changed = removeOutOfSelectorStyleClasses(writer, child, definitions) || changed;
	}
	return changed;
}

function removeOutOfSelectorStyleClassesFromElement(
	writer: model.Writer,
	element: model.Element,
	definitions: readonly StyleDefinition[],
): boolean {
	const current = readStyleBlockClassString(element);
	if (!current) return false;
	const viewElement = viewElementNameForModelBlock(element);
	const validForElement = new Set(viewElement ? getManagedClasses(definitions, viewElement) : []);
	const invalidManagedClasses = getManagedClasses(definitions).filter(className => !validForElement.has(className));
	if (invalidManagedClasses.length === 0) return false;
	const next = removeClasses(current, invalidManagedClasses);
	if (next === current) return false;
	writeStyleBlockClassString(writer, element, next);
	return true;
}
