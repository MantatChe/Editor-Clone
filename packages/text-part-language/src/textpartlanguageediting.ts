// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { ParagraphEditing, flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { TEXT_PART_DIRECTION, TEXT_PART_LANGUAGE, TEXT_PART_LANGUAGE_COMMAND } from './constants.js';
import TextPartLanguageCommand from './textpartlanguagecommand.js';
import {
	inferTextPartDirection,
	normalizeTextPartDirection,
	normalizeTextPartLanguage,
	readTextPartLanguageOptions,
} from './textpartlanguageconfig.js';
import {
	applyTextPartLanguageAttributesToChildren,
	findTextPartLanguageAncestor,
	textPartLanguageViewAttributes,
	unwrapTextPartLanguage,
	wrapTextPartLanguage,
} from './textpartlanguageutils.js';

interface TextPartLanguageDowncastData {
	readonly item: unknown;
	readonly key?: string;
	readonly newValue?: unknown;
}

const TEXT_PART_LANGUAGE_ATTR_PRIORITY = 1;

/** Registers text language schema, HTML conversion, and command behavior. */
export default class TextPartLanguageEditing extends Plugin {
	static override readonly pluginName = 'TextPartLanguageEditing';
	static override readonly requires = [ParagraphEditing];

	override init(): void {
		const editor = this.editor;
		editor.config.define({ textPartLanguage: { options: readTextPartLanguageOptions(editor) } });
		editor.model.schema.extend('$text', { allowAttributes: [TEXT_PART_LANGUAGE, TEXT_PART_DIRECTION] });

		this._registerUpcast();
		this._registerDowncast(editor.conversion.dataDowncast);
		this._registerDowncast(editor.conversion.editingDowncast);

		editor.addCommand(TEXT_PART_LANGUAGE_COMMAND, new TextPartLanguageCommand());
	}

	private _registerUpcast(): void {
		this.editor.conversion.upcast.onElement(
			'span',
			({ element, consumable, children }) => {
				const language = normalizeTextPartLanguage(element.getAttribute('lang'));
				if (!language) return null;
				if (!this.editor.model.schema.checkAttribute('$text', TEXT_PART_LANGUAGE)) return null;

				const dir =
					normalizeTextPartDirection(element.getAttribute('dir'), language) ??
					inferTextPartDirection(language);
				consumable.consume(element, 'attribute:lang');
				consumable.consume(element, 'attribute:dir');

				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(
						applyTextPartLanguageAttributesToChildren(children.slice(), {
							[TEXT_PART_LANGUAGE]: language,
							[TEXT_PART_DIRECTION]: dir,
						}),
					),
				};
			},
			priorities.highest,
		);
	}

	private _registerDowncast(dispatcher: conversion.DowncastDispatcher): void {
		const handler = (_info: unknown, data: TextPartLanguageDowncastData, api: conversion.DowncastConversionApi) =>
			this._downcastTextPartLanguage(data, api);
		dispatcher.onAttribute(TEXT_PART_LANGUAGE, handler, priorities.high);
		dispatcher.onAttribute(TEXT_PART_DIRECTION, handler, priorities.high);
	}

	private _downcastTextPartLanguage(data: TextPartLanguageDowncastData, api: conversion.DowncastConversionApi): void {
		const text = data.item;
		if (!(text instanceof model.Text)) return;
		const key = data.key === TEXT_PART_DIRECTION ? TEXT_PART_DIRECTION : TEXT_PART_LANGUAGE;
		if (!api.consumable.consume(text, `attribute:${key}`)) return;

		const viewText = api.mapper.toViewText(text);
		if (!viewText?.parent) return;

		const language = normalizeTextPartLanguage(text.getAttribute(TEXT_PART_LANGUAGE));
		const direction = normalizeTextPartDirection(text.getAttribute(TEXT_PART_DIRECTION), language);
		const attrs = textPartLanguageViewAttributes(language, direction);
		if (!attrs) {
			unwrapTextPartLanguage(viewText, api.writer);
			return;
		}

		const existing = findTextPartLanguageAncestor(viewText);
		if (existing) {
			this._syncViewAttributes(existing, attrs, api.writer);
			return;
		}

		wrapTextPartLanguage(viewText, api.writer, attrs, TEXT_PART_LANGUAGE_ATTR_PRIORITY);
	}

	private _syncViewAttributes(
		element: view.AttributeElement,
		attrs: Record<string, string>,
		writer: view.DowncastWriter,
	): void {
		writer.updateAttributeElementAttributes(element, attrs);
	}
}
