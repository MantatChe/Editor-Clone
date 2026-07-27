// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { isUnsafeCssValue } from '@editor-clone/utils';
import { flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import {
	BULLETED_LIST,
	LIST_HTML_STYLE_ATTRIBUTE,
	LIST_INDENT_ATTRIBUTE,
	LIST_ITEM_MODEL,
	LIST_MARGIN_LEFT_ATTRIBUTE,
	LIST_MODEL,
	LIST_STYLE_TYPE_ATTRIBUTE,
	LIST_TYPE_ATTRIBUTE,
	NUMBERED_LIST,
} from './constants.js';
import { listTypeToViewName, normalizeListType, viewNameToListType, type ListType } from './listconfig.js';
import { getListItemIndent, getListItemType, isListItem } from './listutils.js';
import { flattenParagraphWrappers, normalizeListItemChildren } from './multiblock/listitemchildren.js';

export type ListUpcastResult = conversion.UpcastResult;
export type ListUpcastElementResult = conversion.UpcastElementResult;

const FONT_COLOR_ATTRIBUTE = 'fontColor';
const FONT_FAMILY_ATTRIBUTE = 'fontFamily';
const FONT_SIZE_ATTRIBUTE = 'fontSize';
const HTML_CLASSES_ATTRIBUTE = 'htmlClasses';
const HTML_COMMENT_MODEL = 'htmlComment';
const ALIGNMENT_ATTRIBUTE = 'alignment';
const BLOCK_DIRECTION_ATTRIBUTE = 'blockDirection';
const EDITING_NUMBERED_STYLE_BY_INDENT = ['decimal', 'lower-latin', 'lower-roman'] as const;

export function registerListUpcast(editor: import('@editor-clone/core').Editor): void {
	editor.conversion.upcast.onElement('li', ({ element, consumable, children }) => {
		if (!consumable.consume(element, 'name')) return null;
		const dataListType = readQuillDataListType(element.getAttribute('data-list'));
		const alignment = readQuillListItemAlignment(element.getAttribute('class'));
		return {
			name: LIST_ITEM_MODEL,
			attributes: {
				...(dataListType ? { [LIST_TYPE_ATTRIBUTE]: dataListType } : {}),
				...(alignment && editor.model.schema.checkAttribute(LIST_ITEM_MODEL, ALIGNMENT_ATTRIBUTE)
					? { [ALIGNMENT_ATTRIBUTE]: alignment }
					: {}),
			},
			children: normalizeListItemChildren(element, children),
		};
	});

	for (const viewName of ['ul', 'ol'] as const) {
		editor.conversion.upcast.onElement(viewName, ({ element, consumable, children }) => {
			const type = viewNameToListType(viewName) ?? BULLETED_LIST;
			if (!consumable.consume(element, 'name')) return null;
			const styleType = readListStyleType(element);
			const marginLeft = readListMarginLeft(element);
			const htmlClasses = readListHtmlClasses(element);
			const htmlStyle = readListHtmlStyle(element);
			const blockDirection = normalizeBlockDirection(element.getAttribute('dir'));
			if (blockDirection) consumable.consume(element, 'attribute:dir');
			const normalizedChildren = normalizeUpcastListItems(children, type, 0);
			if (blockDirection) applyDirectionToListItems(normalizedChildren, blockDirection);
			return {
				name: LIST_MODEL,
				attributes: {
					[LIST_TYPE_ATTRIBUTE]: type,
					...(blockDirection ? { [BLOCK_DIRECTION_ATTRIBUTE]: blockDirection } : {}),
					...(styleType ? { [LIST_STYLE_TYPE_ATTRIBUTE]: styleType } : {}),
					...(marginLeft ? { [LIST_MARGIN_LEFT_ATTRIBUTE]: marginLeft } : {}),
					...(htmlStyle ? { [LIST_HTML_STYLE_ATTRIBUTE]: htmlStyle } : {}),
					...(htmlClasses && editor.model.schema.checkAttribute(new model.Element(LIST_MODEL), HTML_CLASSES_ATTRIBUTE)
						? { [HTML_CLASSES_ATTRIBUTE]: htmlClasses }
						: {}),
				},
				children: normalizedChildren,
			};
		});
	}
}

export function registerListDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	dispatcher.onInsert(
		LIST_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== LIST_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const viewList = createListView(data.item, api, editing);
			api.mapper.bindElements(data.item, viewList);
			appendListItems(data.item, viewList, api, editing);
		},
		'high',
	);

	dispatcher.onInsert(
		LIST_ITEM_MODEL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== LIST_ITEM_MODEL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const li = createListItemView(data.item, api, editing);
			api.mapper.bindElements(data.item, li);
			api.convertChildren(data.item, li);
			if (!editing) preserveTrailingSpacesInListItem(li, api.writer);
		},
		'high',
	);

	for (const key of [
		LIST_TYPE_ATTRIBUTE,
		LIST_INDENT_ATTRIBUTE,
		LIST_STYLE_TYPE_ATTRIBUTE,
		LIST_MARGIN_LEFT_ATTRIBUTE,
		LIST_HTML_STYLE_ATTRIBUTE,
		HTML_CLASSES_ATTRIBUTE,
		BLOCK_DIRECTION_ATTRIBUTE,
	]) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (data.item instanceof model.Text) {
					api.consumable.consume(data.item, `attribute:${key}`);
					return;
				}
				if (
					data.item instanceof model.Element &&
					(data.item.name === LIST_MODEL || data.item.name === LIST_ITEM_MODEL)
				) {
					if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
					if (key === HTML_CLASSES_ATTRIBUTE && data.item.name === LIST_MODEL) {
						const viewList = api.mapper.toViewElement(data.item);
						if (viewList) writeListClassAttribute(api.writer, viewList, data.item, editing);
					} else if (key === BLOCK_DIRECTION_ATTRIBUTE && data.item.name === LIST_MODEL) {
						const viewList = api.mapper.toViewElement(data.item);
						if (viewList) writeListDirectionAttribute(api.writer, viewList, data.newValue);
					}
				}
			},
			'high',
		);
	}
}

function createListView(
	modelList: model.Element,
	api: conversion.DowncastConversionApi,
	editing: boolean,
): view.ViewElement {
	const type = firstListItemType(modelList) ?? normalizeListType(modelList.getAttribute(LIST_TYPE_ATTRIBUTE));
	const styleType = normalizeListStyleType(modelList.getAttribute(LIST_STYLE_TYPE_ATTRIBUTE));
	const marginLeft = normalizeCssLengthLike(modelList.getAttribute(LIST_MARGIN_LEFT_ATTRIBUTE));
	const htmlStyle = normalizeListHtmlStyle(modelList.getAttribute(LIST_HTML_STYLE_ATTRIBUTE));
	const attrs: Record<string, string> = {};
	const htmlClasses = normalizeClassString(modelList.getAttribute(HTML_CLASSES_ATTRIBUTE));
	const blockDirection = normalizeBlockDirection(modelList.getAttribute(BLOCK_DIRECTION_ATTRIBUTE));
	if (editing || htmlClasses) attrs.class = listClassAttribute(type, htmlClasses, editing);
	if (blockDirection) attrs.dir = blockDirection;
	const styleDeclarations: string[] = [];
	if (htmlStyle) styleDeclarations.push(...htmlStyle.split(';'));
	if (styleType) styleDeclarations.push(`list-style-type: ${styleType}`);
	else if (editing && type === NUMBERED_LIST) {
		const nestingDepth = getModelListNestingDepth(modelList);
		if (nestingDepth > 0) styleDeclarations.push(`list-style-type: ${editingNumberedStyleForIndent(nestingDepth)}`);
	}
	if (marginLeft) styleDeclarations.push(`margin-left:${marginLeft}`);
	if (styleDeclarations.length > 0) attrs.style = styleDeclarations.join(';');
	return api.writer.createContainerElement(listTypeToViewName(type), Object.keys(attrs).length > 0 ? attrs : undefined);
}

function writeListDirectionAttribute(
	writer: view.DowncastWriter,
	viewList: view.ViewElement,
	value: unknown,
): void {
	const direction = normalizeBlockDirection(value);
	if (direction) writer.setAttribute(viewList, 'dir', direction);
	else writer.removeAttribute(viewList, 'dir');
}

function writeListClassAttribute(
	writer: view.DowncastWriter,
	viewList: view.ViewElement,
	modelList: model.Element,
	editing: boolean,
): void {
	const type = firstListItemType(modelList) ?? normalizeListType(modelList.getAttribute(LIST_TYPE_ATTRIBUTE));
	const htmlClasses = normalizeClassString(modelList.getAttribute(HTML_CLASSES_ATTRIBUTE));
	if (editing || htmlClasses) writer.setAttribute(viewList, 'class', listClassAttribute(type, htmlClasses, editing));
	else writer.removeAttribute(viewList, 'class');
}

function listClassAttribute(type: ListType, htmlClasses: string, editing: boolean): string {
	return [editing ? `editor-list editor-list-${type}` : '', htmlClasses].filter(Boolean).join(' ');
}

function createNestedListView(
	type: ListType,
	api: conversion.DowncastConversionApi,
	editing: boolean,
	indent: number,
): view.ViewElement {
	const attrs: Record<string, string> = {};
	if (editing) {
		attrs.class = `editor-list editor-list-${type}`;
		if (type === NUMBERED_LIST) {
			attrs.style = `list-style-type: ${editingNumberedStyleForIndent(indent)}`;
		}
	}
	return api.writer.createContainerElement(listTypeToViewName(type), attrs);
}

function createListItemView(
	item: model.Element,
	api: conversion.DowncastConversionApi,
	editing: boolean,
): view.ViewElement {
	const markerColor = commonTextAttributeInElement(item, FONT_COLOR_ATTRIBUTE);
	const markerFontFamily = commonTextAttributeInElement(item, FONT_FAMILY_ATTRIBUTE);
	const markerFontSize = commonTextAttributeInElement(item, FONT_SIZE_ATTRIBUTE);
	const attrs: Record<string, string> = {};
	const style = listItemMarkerStyle({
		color: markerColor,
		fontFamily: markerFontFamily,
		fontSize: markerFontSize,
	});
	if (editing) attrs.class = 'editor-list-item';
	if (style) attrs.style = style;
	return api.writer.createContainerElement('li', Object.keys(attrs).length > 0 ? attrs : undefined);
}

function listItemMarkerStyle(options: {
	readonly color: string | null;
	readonly fontFamily: string | null;
	readonly fontSize: string | null;
}): string | null {
	const declarations: string[] = [];
	if (options.color) declarations.push(`color: ${options.color}`);
	if (options.fontFamily) declarations.push(`font-family: ${options.fontFamily}`);
	if (options.fontSize) declarations.push(`font-size: ${options.fontSize}`);
	return declarations.length > 0 ? declarations.join(';') : null;
}

function appendListItems(
	modelList: model.Element,
	viewList: view.ViewElement,
	api: conversion.DowncastConversionApi,
	editing: boolean,
): void {
	const rootType = firstListItemType(modelList) ?? normalizeListType(modelList.getAttribute(LIST_TYPE_ATTRIBUTE));
	const stack: StackEntry[] = [{ indent: 0, type: rootType, viewList, lastItem: null }];

	for (const child of modelList.getChildren()) {
		if (!isListItem(child)) {
			const viewChild = api.convertItem(child);
			if (viewChild && !viewChild.parent) {
				while (stack.length > 1) stack.pop();
				api.writer.append(stack[0]!.viewList, viewChild);
			}
			continue;
		}
		let indent = getListItemIndent(child);
		const type = getListItemType(child);
		let top = stack[stack.length - 1]!;
		while (indent < top.indent && stack.length > 1) {
			stack.pop();
			top = stack[stack.length - 1]!;
		}
		if (indent > top.indent) {
			indent = top.lastItem ? Math.min(indent, top.indent + 1) : top.indent;
			while (indent > top.indent && top.lastItem) {
				const nested = createNestedListView(type, api, editing, top.indent + 1);
				api.writer.append(top.lastItem, nested);
				stack.push({ indent: top.indent + 1, type, viewList: nested, lastItem: null });
				top = stack[stack.length - 1]!;
			}
		}

		const li = createListItemView(child, api, editing);
		api.mapper.bindElements(child, li);
		api.convertChildren(child, li);
		api.applyElementAttributes(child, li);
		if (!editing) preserveTrailingSpacesInListItem(li, api.writer);
		api.writer.append(top.viewList, li);
		top.lastItem = li;
	}
}

function editingNumberedStyleForIndent(indent: number): string {
	return EDITING_NUMBERED_STYLE_BY_INDENT[Math.max(0, indent) % EDITING_NUMBERED_STYLE_BY_INDENT.length]!;
}

function getModelListNestingDepth(modelList: model.Element): number {
	let depth = 0;
	let parent = modelList.parent;
	while (parent) {
		if (parent instanceof model.Element && parent.name === LIST_MODEL) depth++;
		parent = parent instanceof model.Element ? parent.parent : null;
	}
	return depth;
}

function firstListItemType(modelList: model.Element): ListType | null {
	for (const child of modelList.getChildren()) {
		if (isListItem(child)) return getListItemType(child);
	}
	return null;
}

export function normalizeUpcastListItems(
	children: readonly ListUpcastResult[],
	fallbackType: ListType,
	indent: number,
): ListUpcastElementResult[] {
	const out: ListUpcastElementResult[] = [];
	for (const child of children) {
		if (isDirectListFormattingWhitespace(child)) continue;
		const normalizedText = normalizeFormattingTextResult(child);
		if (normalizedText === null) continue;
		if ('type' in child) {
			out.push({
				name: LIST_ITEM_MODEL,
				attributes: { [LIST_TYPE_ATTRIBUTE]: fallbackType, [LIST_INDENT_ATTRIBUTE]: indent },
				children: [normalizedText],
			});
			continue;
		}

		if (child.name === HTML_COMMENT_MODEL) {
			out.push(child);
			continue;
		}

		const accidentalListItems = extractAccidentalListItems(child, fallbackType, indent);
		if (accidentalListItems) {
			out.push(...accidentalListItems);
			continue;
		}

		if (child.name === LIST_ITEM_MODEL) {
			out.push({
				name: LIST_ITEM_MODEL,
				attributes: {
					[LIST_TYPE_ATTRIBUTE]: fallbackType,
					[LIST_INDENT_ATTRIBUTE]: indent,
					...(child.attributes ?? {}),
				},
				children: normalizeNestedListItemChildren(child.children ?? [], fallbackType, indent),
			});
			continue;
		}

		if (child.name === LIST_MODEL) {
			const nestedType = normalizeListType(child.attributes?.[LIST_TYPE_ATTRIBUTE]);
			out.push(...normalizeUpcastListItems(child.children ?? [], nestedType, indent + 1));
			continue;
		}

		out.push({
			name: LIST_ITEM_MODEL,
			attributes: { [LIST_TYPE_ATTRIBUTE]: fallbackType, [LIST_INDENT_ATTRIBUTE]: indent },
			children: flattenInlineParagraphWrappers([child]),
		});
	}
	return out;
}

function applyDirectionToListItems(
	children: readonly ListUpcastResult[],
	direction: 'ltr' | 'rtl',
): void {
	for (const child of children) {
		if ('type' in child) continue;
		if (child.name === LIST_ITEM_MODEL) {
			child.attributes = {
				...(child.attributes ?? {}),
				[BLOCK_DIRECTION_ATTRIBUTE]: direction,
			};
		}
		if (child.children) applyDirectionToListItems(child.children, direction);
	}
}

function normalizeBlockDirection(value: unknown): 'ltr' | 'rtl' | null {
	if (typeof value !== 'string') return null;
	const normalized = value.trim().toLowerCase();
	return normalized === 'ltr' || normalized === 'rtl' ? normalized : null;
}

function isDirectListFormattingWhitespace(child: ListUpcastResult): boolean {
	return 'type' in child && child.type === 'text' && /^[\t\n\r ]+$/u.test(child.data);
}

function readQuillDataListType(value: unknown): ListType | null {
	if (typeof value !== 'string') return null;
	const normalized = value.trim().toLowerCase();
	if (normalized === 'bullet') return BULLETED_LIST;
	if (normalized === 'ordered') return NUMBERED_LIST;
	return null;
}

function readQuillListItemAlignment(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	for (const token of value.split(/\s+/u)) {
		const normalized = token.trim().toLowerCase();
		if (normalized === 'ql-align-center') return 'center';
		if (normalized === 'ql-align-right') return 'right';
		if (normalized === 'ql-align-justify') return 'justify';
		if (normalized === 'ql-align-left') return 'left';
	}
	return null;
}

function extractAccidentalListItems(
	child: ListUpcastResult,
	fallbackType: ListType,
	indent: number,
): ListUpcastElementResult[] | null {
	if ('type' in child || child.name === LIST_ITEM_MODEL || child.name === LIST_MODEL || child.name === HTML_COMMENT_MODEL) {
		return null;
	}
	const children = child.children ?? [];
	const out: ListUpcastElementResult[] = [];
	let found = false;
	for (const nested of children) {
		if ('type' in nested) continue;
		if (nested.name === LIST_ITEM_MODEL) {
			found = true;
			out.push(...normalizeUpcastListItems([nested], fallbackType, indent));
			continue;
		}
		if (nested.name === LIST_MODEL) {
			found = true;
			const nestedType = normalizeListType(nested.attributes?.[LIST_TYPE_ATTRIBUTE] ?? fallbackType);
			out.push(...normalizeUpcastListItems(nested.children ?? [], nestedType, indent));
			continue;
		}
		const deeper = extractAccidentalListItems(nested, fallbackType, indent);
		if (deeper) {
			found = true;
			out.push(...deeper);
		}
	}
	return found ? out : null;
}

function normalizeNestedListItemChildren(
	children: readonly ListUpcastResult[],
	fallbackType: ListType,
	indent: number,
): ListUpcastResult[] {
	const hasBlockChildren = children.some(
		child =>
			!('type' in child) &&
			(child.name === LIST_MODEL ||
				child.name === 'paragraph' ||
				child.name.startsWith('heading') ||
				child.name === 'codeBlock' ||
				child.name === 'blockQuote' ||
				child.name === 'image' ||
				child.name === 'imageBlock' ||
				child.name === 'mediaEmbed' ||
				child.name === 'table' ||
				child.name === 'htmlObject'),
	);
	if (!hasBlockChildren) return flattenParagraphWrappers(children);

	const out: ListUpcastResult[] = [];
	for (const child of children) {
		const normalizedText = normalizeFormattingTextResult(child);
		if (normalizedText === null) continue;
		if ('type' in child) {
			out.push(normalizedText);
			continue;
		}
		if (child.name === LIST_MODEL) {
			const nestedType = normalizeListType(child.attributes?.[LIST_TYPE_ATTRIBUTE] ?? fallbackType);
			out.push({
				...child,
				attributes: { ...child.attributes, [LIST_TYPE_ATTRIBUTE]: nestedType },
				// The nested list is kept as a real `list` child of this list item,
				// so its own item indents must be relative to that nested list.
				// Using the parent indent here makes same-level nested siblings
				// downcast as progressively deeper lists (`a` contains `b`).
				children: normalizeUpcastListItems(child.children ?? [], nestedType, 0),
			});
			continue;
		}
		out.push(child);
	}
	return out;
}

function normalizeFormattingTextResult(child: ListUpcastResult): ListUpcastResult | null {
	if (!('type' in child) || child.type !== 'text') return child;
	const data = trimHtmlFormattingWhitespace(child.data);
	if (data.length === 0) return null;
	return data === child.data ? child : { ...child, data };
}

function trimHtmlFormattingWhitespace(data: string): string {
	if (!/[\n\r]/.test(data)) return data;
	return data.replace(/^[\t\n\r ]+/u, '').replace(/[\t\n\r ]+$/u, '');
}

interface StackEntry {
	indent: number;
	type: ListType;
	viewList: view.ViewElement;
	lastItem: view.ViewElement | null;
}

function commonTextAttributeInElement(element: model.Element, key: string): string | null {
	let sawText = false;
	let common: string | null = null;

	const visit = (node: model.Node): boolean => {
		if (node instanceof model.Text) {
			sawText = true;
			const value = safeStyleToken(node.getAttribute(key));
			if (!value) return false;
			if (common === null) {
				common = value;
				return true;
			}
			return common === value;
		}
		if (node instanceof model.Element) {
			if (node.name === LIST_MODEL) return true;
			for (const child of node.getChildren()) {
				if (!visit(child)) return false;
			}
		}
		return true;
	};

	for (const child of element.getChildren()) {
		if (!visit(child)) return null;
	}
	return sawText ? common : null;
}

function safeStyleToken(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > 96 || /[;{}<>]/.test(trimmed)) return null;
	return trimmed;
}

function readListStyleType(element: view.ViewElement): string | null {
	const style = element.getAttribute('style') ?? '';
	const match = style.match(/(?:^|;)\s*list-style-type\s*:\s*([^;]+)/i);
	return normalizeListStyleType(match?.[1]);
}

function readListMarginLeft(element: view.ViewElement): string | null {
	const style = element.getAttribute('style') ?? '';
	const match = style.match(/(?:^|;)\s*margin-left\s*:\s*([^;]+)/i);
	return normalizeCssLengthLike(match?.[1]);
}

function readListHtmlClasses(element: view.ViewElement): string | null {
	return normalizeClassString(element.getAttribute('class')) || null;
}

function readListHtmlStyle(element: view.ViewElement): string | null {
	return normalizeListHtmlStyle(element.getAttribute('style')) || null;
}

function normalizeClassString(value: unknown): string {
	if (typeof value !== 'string') return '';
	const out: string[] = [];
	const seen = new Set<string>();
	for (const token of value.split(/\s+/u)) {
		const cls = token.trim();
		if (!/^[A-Za-z0-9_-][A-Za-z0-9_:-]*$/u.test(cls) || seen.has(cls)) continue;
		seen.add(cls);
		out.push(cls);
	}
	return out.join(' ');
}

function normalizeListStyleType(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > 96 || /[;{}<>]/.test(trimmed)) return null;
	const lower = trimmed.toLowerCase();
	if (/^(disc|circle|square|decimal|decimal-leading-zero|lower-alpha|upper-alpha|lower-latin|upper-latin|lower-roman|upper-roman|none)$/.test(lower)) {
		return lower;
	}
	if (/^[-_a-zA-Z][-_a-zA-Z0-9]*$/.test(trimmed)) return trimmed;
	if (/^(['"])(?!.*\\)[^'"<>;{}]{1,64}\1$/.test(trimmed)) return trimmed;
	return null;
}

function normalizeListHtmlStyle(value: unknown): string {
	if (typeof value !== 'string') return '';
	const declarations: string[] = [];
	const seen = new Set<string>();
	for (const part of value.split(';')) {
		const index = part.indexOf(':');
		if (index <= 0) continue;
		const property = part.slice(0, index).trim().toLowerCase();
		const rawValue = part.slice(index + 1).trim().replace(/\s+/g, ' ');
		if (!isSafeListStyleProperty(property) || !isSafeListStyleValue(rawValue)) continue;
		if (property === 'list-style-type' || property === 'margin-left') continue;
		if (seen.has(property)) continue;
		seen.add(property);
		declarations.push(`${property}:${rawValue}`);
	}
	return declarations.join(';');
}

function isSafeListStyleProperty(property: string): boolean {
	return /^(?:--)?[a-z][a-z0-9-]{0,63}$/i.test(property);
}

function isSafeListStyleValue(value: string): boolean {
	if (!value || value.length > 160 || /[;{}<>]/.test(value)) return false;
	if (isUnsafeCssValue(value)) {
		return false;
	}
	return true;
}

function normalizeCssLengthLike(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().replace(/\s+/g, ' ');
	if (!trimmed || trimmed.length > 96 || /[;{}<>]/.test(trimmed)) return null;
	if (/^0(?:\.0+)?$/u.test(trimmed)) return '0';
	if (/^-?(?:\d+|\d*\.\d+)(?:px|pt|pc|em|rem|ex|ch|cm|mm|in|%|vw|vh|vmin|vmax)$/iu.test(trimmed)) {
		return trimmed;
	}
	if (/^calc\((?:[-+*/()\s\d.]+(?:px|pt|pc|em|rem|ex|ch|cm|mm|in|%|vw|vh|vmin|vmax)?)+\)$/iu.test(trimmed)) {
		return trimmed;
	}
	return null;
}

function preserveTrailingSpacesInListItem(li: view.ViewElement, writer: view.DowncastWriter): void {
	const text = findLastDataText(li);
	if (!text || !/ $/.test(text.data)) return;
	writer.setTextData(text, text.data.replace(/ +$/, spaces => '\u00A0'.repeat(spaces.length)));
}

function findLastDataText(parent: view.ViewElement): view.ViewText | null {
	const children = [...parent.getChildren()];
	for (let i = children.length - 1; i >= 0; i--) {
		const child = children[i]!;
		if (child instanceof view.ViewText) return child;
		if (child instanceof view.ViewElement) {
			if (child.name === 'ul' || child.name === 'ol') continue;
			const nested = findLastDataText(child);
			if (nested) return nested;
		}
	}
	return null;
}
