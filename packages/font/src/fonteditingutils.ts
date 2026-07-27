// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, type conversion, type view } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import {
	applySpanStyleAttributesToChildren,
	addEmptyBlockDataFontAttributes,
	emptyBlockDataPreservesFontAttribute,
	FONT_BACKGROUND_COLOR,
	FONT_COLOR,
	FONT_EMPTY_BLOCK_DATA_ATTRIBUTE,
	FONT_FAMILY,
	FONT_SIZE,
	normalizeColor,
	normalizeFontFamily,
	normalizeFontSize,
	parseStyleDeclaration,
	unwrapFontAttribute,
	wrapFontAttribute,
	type FontAttributeKey,
	type FontNormalizer,
	replaceStyleProperty,
	serializeStyleDeclaration,
} from './fontutils.js';
import FontCommand from './fontcommand.js';

export interface FontAttributeEditingConfig {
	readonly attributeKey: FontAttributeKey;
	readonly commandName: string;
	readonly styleProperty: 'font-family' | 'font-size' | 'color' | 'background-color';
	readonly priority: number;
	readonly normalize: FontNormalizer;
}

export function initFontAttributeEditing(plugin: Plugin, config: FontAttributeEditingConfig): void {
	const editor = plugin.editor;
	editor.model.schema.extend('$text', { allowAttributes: config.attributeKey });
	editor.model.schema.extend('$block', { allowAttributes: config.attributeKey });
	editor.model.schema.extend('$block', { allowAttributes: FONT_EMPTY_BLOCK_DATA_ATTRIBUTE });
	editor.model.schema.setAttributeProperties(config.attributeKey, { isFormatting: true });
	registerSpanStyleUpcast(plugin);
	registerDowncast(plugin, 'dataDowncast', config);
	registerDowncast(plugin, 'editingDowncast', config);
	editor.addCommand(config.commandName, new FontCommand(config.attributeKey, config.normalize));
}

function registerSpanStyleUpcast(plugin: Plugin): void {
	plugin.editor.conversion.upcast.onElement(
		'span',
		({ element, consumable, children }) => {
			const style = element.getAttribute('style') ?? '';
			if (!style) return null;
			const before = JSON.stringify(children);
			const converted = applySpanStyleAttributesToChildren(children.slice(), style, plugin.editor.model.schema);
			if (JSON.stringify(converted) !== before) {
				consumeFontStyles(element, consumable);
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(converted),
				};
			}

			const blockAttributes = fontStyleAttributesFromStyle(style, plugin.editor.model.schema, '$block');
			if (Object.keys(blockAttributes).length === 0 || !hasOnlyEmptyLineContent(converted)) return null;
			consumeFontStyles(element, consumable);
			return {
				name: 'paragraph',
				attributes: addEmptyBlockDataFontAttributes(blockAttributes),
				children: flattenInlineParagraphWrappers(converted),
			};
		},
		priorities.high,
	);
}

function consumeFontStyles(
	element: view.ViewElement,
	consumable: conversion.ElementConsumable,
): void {
	consumable.consume(element, 'styles:font-family');
	consumable.consume(element, 'styles:font-size');
	consumable.consume(element, 'styles:font-weight');
	consumable.consume(element, 'styles:font-style');
	consumable.consume(element, 'styles:text-decoration');
	consumable.consume(element, 'styles:color');
	consumable.consume(element, 'styles:background-color');
}

function hasOnlyEmptyLineContent(children: readonly conversion.UpcastResult[]): boolean {
	for (const child of children) {
		if ('type' in child && child.type === 'text') {
			if (child.data.trim().length > 0) return false;
			continue;
		}
		if ('name' in child && (child.name === 'hardBreak' || child.name === 'paragraph')) {
			if (!hasOnlyEmptyLineContent(child.children ?? [])) return false;
			continue;
		}
		return false;
	}
	return true;
}

function registerDowncast(
	plugin: Plugin,
	pipeline: 'dataDowncast' | 'editingDowncast',
	config: FontAttributeEditingConfig,
): void {
	plugin.editor.conversion[pipeline].onAttribute(
		config.attributeKey,
		(_info, data, api) => {
			const text = data.item;
			if (data.item instanceof model.Element) {
				if (!api.consumable.consume(data.item, `attribute:${config.attributeKey}`)) return;
				const viewElement = api.mapper.toViewElement(data.item);
				if (!viewElement) return;
				const hasTextContent = elementHasTextContent(data.item);
				// Formatting kept on an empty block is an editing-time typing
				// attribute. It must not leak into serialized data, otherwise an
				// empty paragraph with the default font becomes a styled paragraph
				// after a command round-trip.
				if (
					pipeline === 'dataDowncast' &&
					!hasTextContent &&
					!emptyBlockDataPreservesFontAttribute(data.item, config.attributeKey)
				) return;
				const next = hasTextContent ? null : config.normalize(data.newValue);
				const currentStyle = viewElement.getAttribute('style') ?? '';
				const style =
					next === null
						? removeStyleProperty(currentStyle, config.styleProperty)
						: replaceStyleProperty(currentStyle, config.styleProperty, next);
				if (style) api.writer.setAttribute(viewElement, 'style', style);
				else api.writer.removeAttribute(viewElement, 'style');
				return;
			}
			if (!(text instanceof model.Text)) return;
			if (!api.consumable.consume(text, `attribute:${config.attributeKey}`)) return;

			const viewText = api.mapper.toViewText(text);
			if (!viewText?.parent) return;

			const next = config.normalize(data.newValue);
			if (next === null) {
				unwrapFontAttribute(viewText, api.writer, config.styleProperty);
				return;
			}

			wrapFontAttribute(viewText, api.writer, config.styleProperty, next, config.priority);
		},
		priorities.normal,
	);
	plugin.editor.conversion[pipeline].onAttribute(
		FONT_EMPTY_BLOCK_DATA_ATTRIBUTE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element)) return;
			api.consumable.consume(data.item, `attribute:${FONT_EMPTY_BLOCK_DATA_ATTRIBUTE}`);
		},
		priorities.low,
	);
}

function elementHasTextContent(element: model.Element): boolean {
	for (const child of element.getChildren()) {
		if (child instanceof model.Text && child.data.length > 0) return true;
		if (child instanceof model.Element && elementHasTextContent(child)) return true;
	}
	return false;
}

function fontStyleAttributesFromStyle(
	style: string,
	schema: model.Schema,
	target: '$text' | '$block',
): Record<string, unknown> {
	const declarations = parseStyleDeclaration(style);
	const attrs: Record<string, unknown> = {};
	const family = normalizeFontFamily(declarations.get('font-family'));
	const size = normalizeFontSize(declarations.get('font-size'));
	if (family && schema.checkAttribute(target, FONT_FAMILY)) attrs[FONT_FAMILY] = family;
	if (size && schema.checkAttribute(target, FONT_SIZE)) attrs[FONT_SIZE] = size;

	const color = normalizeColor(declarations.get('color'));
	if (color && schema.checkAttribute(target, FONT_COLOR)) attrs[FONT_COLOR] = color;

	const bgColor = normalizeColor(declarations.get('background-color'));
	if (bgColor && schema.checkAttribute(target, FONT_BACKGROUND_COLOR)) attrs[FONT_BACKGROUND_COLOR] = bgColor;

	return attrs;
}

function removeStyleProperty(style: string, property: string): string {
	const declarations = parseStyleDeclaration(style);
	declarations.delete(property);
	return serializeStyleDeclaration(declarations);
}
