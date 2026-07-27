// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import type { conversion } from '@editor-clone/engine';
import { ParagraphEditing, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import LineHeightCommand from './lineheightcommand.js';
import { DEFAULT_LINE_HEIGHT_VALUE, LINE_HEIGHT_ATTRIBUTE } from './constants.js';
import { normalizeLineHeightStyleValue, readLineHeightOptions } from './lineheightconfig.js';
import { readLineHeightFromViewElement, writeLineHeightToViewElement } from './lineheightconversion.js';

const UPCAST_BLOCKS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;
const CODE_BLOCK_MODEL = 'codeBlock';
const CODE_BLOCK_VIEW_CODE = 'code';
const DEFAULT_CODE_BLOCK_LANGUAGE = 'plain';

/** Registers block line-height schema, conversion, and command. */
export default class LineHeightEditing extends Plugin {
	static override readonly pluginName = 'LineHeightEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.config.define({ lineHeight: { options: readLineHeightOptions(editor) } });
		editor.model.schema.extend('$block', { allowAttributes: LINE_HEIGHT_ATTRIBUTE });

		for (const viewName of UPCAST_BLOCKS) {
			editor.conversion.upcast.onElement(
				viewName,
				({ element, children }) => {
					const lineHeight = readLineHeightFromViewElement(element);
					if (!lineHeight) return null;
					const modelName = modelNameForViewName(viewName);
					if (!editor.model.schema.isRegistered(modelName)) return null;
					return {
						name: modelName,
						attributes: { [LINE_HEIGHT_ATTRIBUTE]: lineHeight },
						children: flattenInlineParagraphWrappers(children),
					};
				},
				priorities.highest,
			);
		}

		registerLineHeightDowncast(editor.conversion.dataDowncast);
		registerLineHeightDowncast(editor.conversion.editingDowncast);

		editor.addCommand('lineHeight', new LineHeightCommand());
	}

	override afterInit(): void {
		this._registerCodeBlockLineHeightUpcast();
	}

	private _registerCodeBlockLineHeightUpcast(): void {
		const editor = this.editor;
		if (!editor.model.schema.isRegistered(CODE_BLOCK_MODEL)) return;
		editor.conversion.upcast.onElement(
			'pre',
			({ element, consumable }) => {
				const lineHeight = readLineHeightFromViewElement(element);
				if (!lineHeight) return null;
				if (!editor.model.schema.checkAttribute(CODE_BLOCK_MODEL, LINE_HEIGHT_ATTRIBUTE)) return null;
				if (!consumable.consume(element, 'name')) return null;
				const code = findDescendantElement(element, CODE_BLOCK_VIEW_CODE);
				const language = readLanguageFromCodeElement(code);
				return {
					name: CODE_BLOCK_MODEL,
					attributes: { [LINE_HEIGHT_ATTRIBUTE]: lineHeight, language },
					children: [{ type: 'text' as const, data: collectViewText(code ?? element) }],
				};
			},
			priorities.highest,
		);
	}
}

function registerLineHeightDowncast(dispatcher: conversion.DowncastDispatcher): void {
	dispatcher.onAttribute(
		LINE_HEIGHT_ATTRIBUTE,
		(_info, data, api) => {
			if (data.item instanceof model.Text) {
				api.consumable.consume(data.item, `attribute:${LINE_HEIGHT_ATTRIBUTE}`);
				return;
			}
			if (!(data.item instanceof model.Element)) return;
			if (!api.consumable.consume(data.item, `attribute:${LINE_HEIGHT_ATTRIBUTE}`)) return;
			const viewElement = api.mapper.toViewElement(data.item);
			if (!viewElement) return;
			const value =
				data.newValue === DEFAULT_LINE_HEIGHT_VALUE ? null : normalizeLineHeightStyleValue(data.newValue);
			writeLineHeightToViewElement(api.writer, viewElement, value);
		},
		priorities.high,
	);
}

function modelNameForViewName(viewName: string): string {
	if (viewName === 'p') return 'paragraph';
	return `heading${viewName.slice(1)}`;
}

function findDescendantElement(element: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === name) return child;
		const nested = findDescendantElement(child, name);
		if (nested) return nested;
	}
	return null;
}

function readLanguageFromCodeElement(code: view.ViewElement | null): string {
	const className = code?.getAttribute('class') ?? '';
	const match = /(?:^|\s)language-([A-Za-z0-9_-]+)/.exec(className);
	return match?.[1] ?? DEFAULT_CODE_BLOCK_LANGUAGE;
}

function collectViewText(root: view.ViewElement): string {
	let out = '';
	for (const child of root.getChildren()) {
		if (child instanceof view.ViewText) out += child.data;
		else if (child instanceof view.ViewElement) out += collectViewText(child);
	}
	return out;
}
