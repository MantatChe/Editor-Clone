// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { flattenInlineParagraphWrappers } from '@editor-clone/paragraph';
import { isUnsafeCssValue, priorities } from '@editor-clone/utils';
import {
	TABLE,
	TABLE_ALIGNMENT,
	TABLE_ATTRIBUTES_ATTRIBUTE,
	TABLE_ATTRIBUTES,
	TABLE_BACKGROUND,
	TABLE_BORDER,
	TABLE_CAPTION_SIDE,
	TABLE_CAPTION,
	TABLE_CAPTION_ATTRIBUTE_KEYS,
	TABLE_CAPTION_ATTRIBUTES,
	TABLE_HEIGHT,
	TABLE_ROW_ATTRIBUTES,
	TABLE_ROW_ATTRIBUTE_KEYS,
	TABLE_ROW_TEMPLATE_AFTER,
	TABLE_ROW_TEMPLATE_BEFORE,
	TABLE_ROW_TEMPLATE_WRAPPER,
	TABLE_SECTION_ATTRIBUTES,
	TABLE_SECTION_NAME,
	TABLE_TEXT_ALIGN,
	TABLE_CELL,
	TABLE_CELL_ALIGNMENT,
	TABLE_CELL_ATTRIBUTES,
	TABLE_CELL_ATTRIBUTES_ATTRIBUTE,
	TABLE_CELL_CUSTOM_ATTRIBUTE_KEYS,
	TABLE_CELL_BACKGROUND,
	TABLE_CELL_BORDER,
	TABLE_CELL_COLSPAN,
	TABLE_CELL_HEADER,
	TABLE_CELL_ROWSPAN,
	TABLE_CELL_SELECTED,
	TABLE_CELL_VERTICAL_ALIGNMENT,
	TABLE_CELL_WIDTH,
	TABLE_COLGROUP_ATTRIBUTES,
	TABLE_COLUMN_ATTRIBUTES,
	TABLE_COLUMN_WIDTHS,
	TABLE_EMPTY_SECTIONS,
	TABLE_LAYOUT,
	TABLE_PLAIN_OUTPUT,
	TABLE_ROW,
	TABLE_SECTION,
	TABLE_WIDTH,
	type TableAlignment,
} from './constants.js';
import { readDefaultTableAttributes } from './tableconfig.js';
import {
	mergeClass,
	mergeStyle,
	normalizeBorder,
	normalizeColor,
	normalizeColumnWidths,
	normalizeCssLength,
	normalizePositiveCssLength,
	parseStyle,
	readStyleValue,
} from './styleutils.js';
import { getCaption, locateCell } from './tableutils.js';

const TABLE_TEMPLATE_WRAPPER_RESULT = '$tableTemplateWrapper';
const TABLE_TEMPLATE_WRAPPER_BEFORE = 'templateWrapperBefore';
const TABLE_DIRECT_HTML_ATTRIBUTES = ['class', 'style'] as const;
const TABLE_SOURCE_SECTION_NAME = '$tableSourceSectionName';

interface TableTemplateWrapper {
	readonly name: string;
	readonly attributes: Readonly<Record<string, string>>;
}

interface EmptyTableSection {
	readonly name: 'tbody' | 'thead' | 'tfoot';
	readonly afterRowIndex: number;
	readonly attributes?: Readonly<Record<string, string>>;
}

export function registerTableUpcast(editor: import('@editor-clone/core').Editor): void {
	editor.conversion.upcast.onElement(
		/^(?:ftl-[a-z0-9_-]+|if|list|foreach|for-each)$/i,
		({ element, consumable, children }) => {
			if (!childrenContainTableRows(children)) return null;
			if (!consumable.consume(element, 'name')) return null;
			const wrapper = readTemplateWrapper(element);
			if (!wrapper) return null;
			return {
				name: TABLE_TEMPLATE_WRAPPER_RESULT,
				attributes: {
					[TABLE_TEMPLATE_WRAPPER_BEFORE]: wrapper,
				},
				children,
			};
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'figure',
		({ element, consumable, children }) => {
			const classes = (element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
			if (!classes.includes('table')) return null;
			if (!consumable.consume(element, 'name')) return null;
			consumable.consume(element, 'classes:table');
			const table = children.find(
				(child): child is conversion.UpcastElementResult => !('type' in child) && child.name === TABLE,
			);
			if (!table) return null;
			const figureAttributes = readTableFigureAttributes(element);
			return Object.keys(figureAttributes).length > 0
				? { ...table, attributes: { ...(table.attributes ?? {}), ...figureAttributes } }
				: table;
		},
		priorities.highest,
	);

	for (const sectionName of ['tbody', 'thead', 'tfoot'] as const) {
		editor.conversion.upcast.onElement(
			sectionName,
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				const attributes = readSectionAttributes(sectionName, element);
				return {
					name: TABLE_SECTION,
					attributes: {
						...(attributes ?? {}),
						[TABLE_SOURCE_SECTION_NAME]: sectionName,
					},
					children,
				};
			},
			priorities.highest,
		);
	}

	editor.conversion.upcast.onElement(
		'caption',
		({ element, consumable, children }) => {
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: TABLE_CAPTION,
				attributes: readCaptionAttributes(element),
				children: flattenInlineParagraphWrappers(children),
			};
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'td',
		({ element, consumable, children }) => {
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: TABLE_CELL,
				attributes: readCellAttributes(element, false),
				children: normalizeCellChildren(children, editor.model.schema),
			};
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'th',
		({ element, consumable, children }) => {
			if (!consumable.consume(element, 'name')) return null;
			return {
				name: TABLE_CELL,
				attributes: readCellAttributes(element, true),
				children: normalizeCellChildren(children, editor.model.schema),
			};
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'tr',
		({ element, consumable, children }) => {
			if (!consumable.consume(element, 'name')) return null;
			const cells = children.filter(
				(child): child is conversion.UpcastElementResult => !('type' in child) && child.name === TABLE_CELL,
			);
			return {
				name: TABLE_ROW,
				attributes: readRowAttributes(element),
				children: cells.length > 0 ? cells : [{ name: TABLE_CELL, children: [{ name: 'paragraph' }] }],
			};
		},
		priorities.highest,
	);

	editor.conversion.upcast.onElement(
		'table',
		({ element, consumable, children }) => {
			if (!consumable.consume(element, 'name')) return null;
			const normalized = normalizeTableChildren(children);
			return {
				name: TABLE,
				attributes: {
					...readDefaultTableAttributes(editor.config.get('table.tableProperties.defaultProperties')),
					...readTableAttributes(element),
					...(normalized.attributes ?? {}),
				},
				children:
					normalized.children.length > 0
						? normalized.children
						: [{ name: TABLE_ROW, children: [{ name: TABLE_CELL, children: [{ name: 'paragraph' }] }] }],
			};
		},
		priorities.highest,
	);
}

export function registerTableDowncast(dispatcher: conversion.DowncastDispatcher, editing: boolean): void {
	dispatcher.onInsert(
		TABLE,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== TABLE) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const table = api.writer.createContainerElement('table', tableViewAttributes(data.item, editing));
			api.mapper.bindElements(data.item, table);
			appendColGroup(api.writer, table, data.item);
			convertTableChildren(api, table, data.item, editing);
		},
		priorities.high,
	);

	dispatcher.onInsert(
		TABLE_ROW,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== TABLE_ROW) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const row = api.writer.createContainerElement('tr', rowViewAttributes(data.item, editing));
			api.mapper.bindElements(data.item, row);
			api.convertChildren(data.item, row);
		},
		priorities.high,
	);

	dispatcher.onInsert(
		TABLE_CELL,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== TABLE_CELL) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const cell = api.writer.createContainerElement(
				cellViewName(data.item),
				cellViewAttributes(data.item, editing),
			);
			api.mapper.bindElements(data.item, cell);
			api.convertChildren(data.item, cell);
		},
		priorities.high,
	);

	dispatcher.onInsert(
		TABLE_CAPTION,
		(_info, data, api) => {
			if (!(data.item instanceof model.Element) || data.item.name !== TABLE_CAPTION) return;
			if (!api.consumable.consume(data.item, 'name')) return;
			const caption = api.writer.createContainerElement('caption', captionViewAttributes(data.item, editing));
			api.mapper.bindElements(data.item, caption);
			api.convertChildren(data.item, caption);
			if (editing && data.item.parent instanceof model.Element && data.item.parent.name === TABLE) {
				const table = api.mapper.toViewElement(data.item.parent);
				if (table) syncViewAttributes(api.writer, table, tableViewAttributes(data.item.parent, editing));
			}
		},
		priorities.high,
	);

	for (const key of [...TABLE_ATTRIBUTES, ...TABLE_DIRECT_HTML_ATTRIBUTES]) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (data.item instanceof model.Text) {
					api.consumable.consume(data.item, `attribute:${key}`);
					return;
				}
				if (!(data.item instanceof model.Element) || data.item.name !== TABLE) return;
				if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
				const table = api.mapper.toViewElement(data.item);
				if (!table) return;
				syncViewAttributes(api.writer, table, tableViewAttributes(data.item, editing));
			},
			priorities.high,
		);
	}

	for (const key of TABLE_ROW_ATTRIBUTE_KEYS) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (data.item instanceof model.Text) {
					api.consumable.consume(data.item, `attribute:${key}`);
					return;
				}
				if (!(data.item instanceof model.Element) || data.item.name !== TABLE_ROW) return;
				if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
				const row = api.mapper.toViewElement(data.item);
				if (!row) return;
				syncViewAttributes(api.writer, row, rowViewAttributes(data.item, editing));
			},
			priorities.high,
		);
	}

	for (const key of TABLE_CELL_ATTRIBUTES) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (data.item instanceof model.Text) {
					api.consumable.consume(data.item, `attribute:${key}`);
					return;
				}
				if (!(data.item instanceof model.Element) || data.item.name !== TABLE_CELL) return;
				if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
				const cell = api.mapper.toViewElement(data.item);
				if (!cell) return;
				syncViewAttributes(api.writer, cell, cellViewAttributes(data.item, editing));
			},
			priorities.high,
		);
	}

	for (const key of TABLE_CELL_CUSTOM_ATTRIBUTE_KEYS) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (data.item instanceof model.Text) {
					api.consumable.consume(data.item, `attribute:${key}`);
					return;
				}
				if (!(data.item instanceof model.Element) || data.item.name !== TABLE_CELL) return;
				if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
				const cell = api.mapper.toViewElement(data.item);
				if (!cell) return;
				syncViewAttributes(api.writer, cell, cellViewAttributes(data.item, editing));
			},
			priorities.high,
		);
	}

	for (const key of TABLE_CAPTION_ATTRIBUTE_KEYS) {
		dispatcher.onAttribute(
			key,
			(_info, data, api) => {
				if (data.item instanceof model.Text) {
					api.consumable.consume(data.item, `attribute:${key}`);
					return;
				}
				if (!(data.item instanceof model.Element) || data.item.name !== TABLE_CAPTION) return;
				if (!api.consumable.consume(data.item, `attribute:${key}`)) return;
				const caption = api.mapper.toViewElement(data.item);
				if (!caption) return;
				syncViewAttributes(api.writer, caption, captionViewAttributes(data.item, editing));
			},
			priorities.high,
		);
	}
}

function readCaptionAttributes(element: view.ViewElement): Record<string, unknown> | undefined {
	const attrs: Record<string, string> = {};
	for (const key of element.getAttributeKeys()) {
		if (!isSafeCaptionAttributeName(key)) continue;
		const value = sanitizeCaptionAttributeValue(key, element.getAttribute(key));
		if (value !== null) attrs[key] = value;
	}
	return Object.keys(attrs).length > 0 ? { [TABLE_CAPTION_ATTRIBUTES]: attrs } : undefined;
}

function readSectionAttributes(
	sectionName: 'tbody' | 'thead' | 'tfoot',
	element: view.ViewElement,
): Record<string, unknown> | undefined {
	const attrs = readSafePassthroughAttributes(element);
	if (Object.keys(attrs).length === 0 && sectionName === 'tbody') return undefined;
	const out: Record<string, unknown> = { [TABLE_SECTION_NAME]: sectionName };
	if (Object.keys(attrs).length > 0) out[TABLE_SECTION_ATTRIBUTES] = attrs;
	return out;
}

function readRowAttributes(element: view.ViewElement): Record<string, unknown> | undefined {
	const attrs = readSafePassthroughAttributes(element, { blocked: new Set(['style']) });
	return Object.keys(attrs).length > 0 ? { [TABLE_ROW_ATTRIBUTES]: attrs } : undefined;
}

function readTemplateWrapper(element: view.ViewElement): TableTemplateWrapper | null {
	const name = element.name.toLowerCase();
	if (!isSafeTemplateWrapperName(name)) return null;
	return {
		name,
		attributes: readSafePassthroughAttributes(element),
	};
}

function childrenContainTableRows(children: readonly conversion.UpcastResult[]): boolean {
	for (const child of children) {
		if ('type' in child) continue;
		if (child.name === TABLE_ROW) return true;
		if ((child.name === TABLE_SECTION || child.name === 'paragraph') && childrenContainTableRows(child.children ?? [])) {
			return true;
		}
	}
	return false;
}

function isSafeTemplateWrapperName(name: string): boolean {
	return /^(?:ftl-[a-z0-9_-]+|if|list|foreach|for-each)$/.test(name);
}

function readTableFigureAttributes(element: view.ViewElement): Record<string, unknown> {
	const attrs: Record<string, unknown> = {};
	const style = element.getAttribute('style') ?? '';
	const width = normalizePositiveCssLength(readStyleValue(style, 'width') ?? element.getAttribute('width'));
	if (width) attrs[TABLE_WIDTH] = width;
	const height = normalizeCssLength(readStyleValue(style, 'height') ?? element.getAttribute('height'));
	if (height) attrs[TABLE_HEIGHT] = height;
	const marginLeft = normalizeTableMargin(readStyleValue(style, 'margin-left'));
	const marginRight = normalizeTableMargin(readStyleValue(style, 'margin-right'));
	const htmlAlignment = normalizeTableAlignment(element.getAttribute('align'));
	if (htmlAlignment) attrs[TABLE_ALIGNMENT] = htmlAlignment;
	else if (marginLeft === 'auto' && marginRight === 'auto') attrs[TABLE_ALIGNMENT] = 'center';
	else if (marginLeft === 'auto') attrs[TABLE_ALIGNMENT] = 'right';
	else if (marginRight === 'auto' && (marginLeft === 'zero' || marginLeft === null)) attrs[TABLE_ALIGNMENT] = 'left';
	return attrs;
}

function readTableAttributes(element: view.ViewElement): Record<string, unknown> {
	const attrs: Record<string, unknown> = {};
	const style = element.getAttribute('style') ?? '';
	const width = normalizePositiveCssLength(readStyleValue(style, 'width') ?? element.getAttribute('width'));
	const height = normalizeCssLength(readStyleValue(style, 'height') ?? element.getAttribute('height'));
	const border = readBorderShorthand(style, element.getAttribute('border'));
	const background = normalizeColor(readStyleValue(style, 'background-color'));
	const textAlign = normalizeTextAlign(readStyleValue(style, 'text-align') ?? element.getAttribute('align'));
	const captionSide = readStyleValue(style, 'caption-side');
	const colgroup = findColGroup(element);
	const columnWidths = readColGroupWidths(element);
	const colgroupAttributes = colgroup ? readSafePassthroughAttributes(colgroup, { allowed: new Set(['span']) }) : {};
	const columnAttributes = colgroup ? readColumnAttributes(colgroup) : null;
	const passthroughAttrs = readSafePassthroughAttributes(element, {
		blocked: new Set(['style', 'width', 'height', 'border', 'align', 'role', 'aria-label']),
	});
	const paddingStyle = readTablePaddingStyle(style);
	if (Object.keys(paddingStyle).length > 0) {
		passthroughAttrs.style = mergeStyle(passthroughAttrs.style, paddingStyle);
	}
	if (width) attrs[TABLE_WIDTH] = width;
	if (height) attrs[TABLE_HEIGHT] = height;
	if (border) attrs[TABLE_BORDER] = border;
	if (background) attrs[TABLE_BACKGROUND] = background;
	if (textAlign) attrs[TABLE_TEXT_ALIGN] = textAlign;
	if (captionSide === 'bottom') attrs[TABLE_CAPTION_SIDE] = 'bottom';
	if (columnWidths) attrs[TABLE_COLUMN_WIDTHS] = columnWidths;
	if (Object.keys(colgroupAttributes).length > 0) attrs[TABLE_COLGROUP_ATTRIBUTES] = colgroupAttributes;
	if (columnAttributes && columnAttributes.length > 0) {
		attrs[TABLE_COLUMN_ATTRIBUTES] = columnAttributes;
	}
	const marginLeft = normalizeTableMargin(readStyleValue(style, 'margin-left'));
	const marginRight = normalizeTableMargin(readStyleValue(style, 'margin-right'));
	const htmlAlignment = normalizeTableAlignment(element.getAttribute('align'));
	if (htmlAlignment) attrs[TABLE_ALIGNMENT] = htmlAlignment;
	else if (marginLeft === 'auto' && marginRight === 'auto') attrs[TABLE_ALIGNMENT] = 'center';
	else if (marginLeft === 'auto') attrs[TABLE_ALIGNMENT] = 'right';
	else if (marginRight === 'auto' && (marginLeft === 'zero' || marginLeft === null)) attrs[TABLE_ALIGNMENT] = 'left';
	const className = element.getAttribute('class') ?? '';
	const role = element.getAttribute('role');
	if (role === 'presentation' || className.split(/\s+/).includes('editor-layout-table')) attrs[TABLE_LAYOUT] = 'layout';
	if (className.split(/\s+/).includes('editor-table-plain-output')) attrs[TABLE_PLAIN_OUTPUT] = true;
	if (Object.keys(passthroughAttrs).length > 0) attrs[TABLE_ATTRIBUTES_ATTRIBUTE] = passthroughAttrs;
	return attrs;
}

function readTablePaddingStyle(style: string): Record<string, string> {
	const out: Record<string, string> = {};
	const padding = normalizeCssLengthList(readStyleValue(style, 'padding'));
	if (padding) out.padding = padding;
	for (const side of ['top', 'right', 'bottom', 'left'] as const) {
		const value = normalizeCssLength(readStyleValue(style, `padding-${side}`));
		if (value) out[`padding-${side}`] = value;
	}
	return out;
}

function normalizeCssLengthList(value: unknown): string | null {
	if (value === null || value === undefined || value === false) return null;
	const parts = String(value).trim().split(/\s+/).filter(Boolean);
	if (parts.length === 0 || parts.length > 4) return null;
	const normalized = parts.map(part => normalizeCssLength(part));
	if (normalized.some(part => !part)) return null;
	return normalized.join(' ');
}

function readCellAttributes(element: view.ViewElement, header: boolean): Record<string, unknown> {
	const attrs: Record<string, unknown> = {};
	const style = element.getAttribute('style') ?? '';
	const colspan = numericAttribute(element.getAttribute('colspan'));
	const rowspan = numericAttribute(element.getAttribute('rowspan'));
	const width = normalizeCssLength(readStyleValue(style, 'width') ?? element.getAttribute('width'));
	const height = normalizeCssLength(readStyleValue(style, 'height') ?? element.getAttribute('height'));
	const background = normalizeColor(readStyleValue(style, 'background-color'));
	const border = readBorderShorthand(style, element.getAttribute('border'));
	const alignment = readCellAlignment(element, style);
	const verticalAlignment = normalizeVerticalAlign(
		readStyleValue(style, 'vertical-align') ?? element.getAttribute('valign'),
	);
	const passthroughAttrs = readSafePassthroughAttributes(element, {
		blocked: new Set(['style', 'colspan', 'rowspan', 'width', 'border', 'align', 'valign', 'scope']),
		allowed: new Set(['background']),
	});
	if (!border && !isNestedTableCell(element)) {
		const borderLonghandStyle = readCellBorderLonghandStyle(style);
		if (Object.keys(borderLonghandStyle).length > 0) {
			passthroughAttrs.style = mergeStyle(passthroughAttrs.style, borderLonghandStyle);
		}
	}
	if (height) passthroughAttrs.style = mergeStyle(passthroughAttrs.style, { height });
	if (colspan && colspan > 1) attrs[TABLE_CELL_COLSPAN] = colspan;
	if (rowspan && rowspan > 1) attrs[TABLE_CELL_ROWSPAN] = rowspan;
	if (width) attrs[TABLE_CELL_WIDTH] = width;
	if (background) attrs[TABLE_CELL_BACKGROUND] = background;
	if (border) attrs[TABLE_CELL_BORDER] = border;
	if (alignment) attrs[TABLE_CELL_ALIGNMENT] = alignment;
	if (verticalAlignment) attrs[TABLE_CELL_VERTICAL_ALIGNMENT] = verticalAlignment;
	if (Object.keys(passthroughAttrs).length > 0) attrs[TABLE_CELL_ATTRIBUTES_ATTRIBUTE] = passthroughAttrs;
	if (header) attrs[TABLE_CELL_HEADER] = true;
	return attrs;
}

function isNestedTableCell(element: view.ViewElement): boolean {
	let parent = element.parent;
	while (parent instanceof view.ViewElement) {
		if (parent.name === 'td' || parent.name === 'th') return true;
		parent = parent.parent;
	}
	return false;
}

function readCellAlignment(
	element: view.ViewElement,
	cellStyle: string,
): 'left' | 'center' | 'right' | 'justify' | null {
	const direct = normalizeTextAlign(readStyleValue(cellStyle, 'text-align') ?? element.getAttribute('align'));
	if (direct) return direct;

	const paragraph = findSingleParagraphChild(element);
	if (!paragraph) return null;
	return normalizeTextAlign(
		readStyleValue(paragraph.getAttribute('style'), 'text-align') ?? paragraph.getAttribute('align'),
	);
}

function readCellBorderLonghandStyle(style: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const side of ['top', 'right', 'bottom', 'left'] as const) {
		const border = normalizeBorder(readStyleValue(style, `border-${side}`));
		if (border) out[`border-${side}`] = border;
	}
	return out;
}

function findSingleParagraphChild(element: view.ViewElement): view.ViewElement | null {
	let paragraph: view.ViewElement | null = null;
	for (const child of element.getChildren()) {
		if (child instanceof view.ViewText && child.data.trim() === '') continue;
		if (!(child instanceof view.ViewElement) || child.name !== 'p') return null;
		if (paragraph) return null;
		paragraph = child;
	}
	return paragraph;
}

function readBorderShorthand(style: string, legacyBorderAttribute: string | undefined): string | null {
	const direct = normalizeBorder(readStyleValue(style, 'border'));
	if (direct) return direct;

	const identicalSideShorthand = readIdenticalBorderLonghand(style, [
		'border-top',
		'border-right',
		'border-bottom',
		'border-left',
	]);
	if (identicalSideShorthand) return normalizeBorder(identicalSideShorthand);

	const width = normalizeBorderWidthForShorthand(
		readStyleValue(style, 'border-width') ??
			readIdenticalBorderLonghand(style, [
				'border-top-width',
				'border-right-width',
				'border-bottom-width',
				'border-left-width',
			]),
	);
	const borderStyle =
		readStyleValue(style, 'border-style') ??
		readIdenticalBorderLonghand(style, [
			'border-top-style',
			'border-right-style',
			'border-bottom-style',
			'border-left-style',
		]);
	const color =
		readStyleValue(style, 'border-color') ??
		readIdenticalBorderLonghand(style, [
			'border-top-color',
			'border-right-color',
			'border-bottom-color',
			'border-left-color',
		]);
	if (!width && !borderStyle && !color) return normalizeLegacyBorderAttribute(legacyBorderAttribute);
	return normalizeBorder([width, borderStyle, color].filter(Boolean).join(' '));
}

function normalizeBorderWidthForShorthand(value: string | null | undefined): string | null {
	if (!value) return null;
	const raw = value.trim();
	const parts = raw.split(/\s+/).filter(Boolean);
	if (parts.length === 0 || parts.length > 4) return raw;

	const normalized = parts.map(part => normalizeCssLength(part) ?? normalizeBorderWidthKeyword(part));
	if (normalized.some(part => !part)) return raw;
	if (normalized.every(part => part === normalized[0])) return normalized[0]!;
	return normalized.join(' ');
}

function normalizeBorderWidthKeyword(value: string): string | null {
	const normalized = value.toLowerCase();
	return normalized === 'thin' || normalized === 'medium' || normalized === 'thick' ? normalized : null;
}

function normalizeLegacyBorderAttribute(value: string | undefined): string | null {
	const normalized = normalizeBorder(value);
	if (!normalized) return null;
	if (normalized === '0') return 'none';
	const positiveNumber = normalized.match(/^\d+(?:\.\d+)?$/);
	if (!positiveNumber) return normalized;
	const width = Number(positiveNumber[0]);
	return width > 0 ? `${positiveNumber[0]}px solid` : null;
}

function readIdenticalBorderLonghand(style: string, keys: readonly string[]): string | null {
	const values = keys.map(key => readStyleValue(style, key)?.trim()).filter(Boolean);
	if (values.length !== keys.length) return null;
	return values.every(value => value === values[0]) ? values[0]! : null;
}

function numericAttribute(value: string | undefined): number | null {
	if (!value || !/^\d+$/.test(value)) return null;
	const n = Number(value);
	return n > 0 ? n : null;
}

interface NormalizedTableChildren {
	readonly children: conversion.UpcastElementResult[];
	readonly attributes?: Record<string, unknown>;
}

function normalizeTableChildren(children: readonly conversion.UpcastResult[]): NormalizedTableChildren {
	const out: conversion.UpcastElementResult[] = [];
	const emptySections: EmptyTableSection[] = [];
	let pendingTemplateBefore = '';
	for (const child of children) {
		if ('type' in child) {
			const templateText = normalizeTableTemplateText(child.data);
			if (!templateText) continue;
			const previousRow = lastRow(out);
			if (isClosingTableTemplateText(templateText) && previousRow) {
				appendRowTemplateAttribute(previousRow, TABLE_ROW_TEMPLATE_AFTER, templateText);
			} else {
				pendingTemplateBefore += templateText;
			}
			continue;
		}
		if (child.name === TABLE_CAPTION || child.name === TABLE_ROW) {
			out.push(applyPendingTemplateBefore(child, pendingTemplateBefore));
			pendingTemplateBefore = '';
			continue;
		}
		if (child.name === TABLE_SECTION) {
			const nested = normalizeTableChildren(child.children ?? []);
			if (nested.children.length === 0) {
				const emptySection = readEmptyTableSection(child.attributes, out.length);
				if (emptySection) emptySections.push(emptySection);
				continue;
			}
			emptySections.push(...readEmptyTableSections(nested.attributes, out.length));
			out.push(...nested.children.map(nestedChild => applySectionAttributesToRow(nestedChild, child.attributes)));
			continue;
		}
		if (child.name === TABLE_TEMPLATE_WRAPPER_RESULT) {
			const nested = normalizeTableChildren(child.children ?? []);
			emptySections.push(...readEmptyTableSections(nested.attributes, out.length));
			const wrapper = normalizeTableTemplateWrapper(child.attributes?.[TABLE_TEMPLATE_WRAPPER_BEFORE]);
			const wrapperRows = wrapper
				? nested.children.map(nestedChild => applyTemplateWrapperToRow(nestedChild, wrapper))
				: nested.children;
			out.push(...wrapperRows);
			continue;
		}
		if (child.name === 'paragraph') {
			const nested = normalizeTableChildren(child.children ?? []);
			emptySections.push(...readEmptyTableSections(nested.attributes, out.length));
			out.push(...nested.children);
		}
	}
	return {
		children: out,
		attributes: emptySections.length > 0 ? { [TABLE_EMPTY_SECTIONS]: emptySections } : undefined,
	};
}

function readEmptyTableSection(
	attributes: Readonly<Record<string, unknown>> | undefined,
	afterRowIndex: number,
): EmptyTableSection | null {
	const name = normalizeSectionName(attributes?.[TABLE_SOURCE_SECTION_NAME] ?? attributes?.[TABLE_SECTION_NAME]);
	if (!name) return null;
	const sectionAttributes = normalizeSectionAttributes(attributes?.[TABLE_SECTION_ATTRIBUTES]);
	return {
		name,
		afterRowIndex,
		...(sectionAttributes ? { attributes: sectionAttributes } : {}),
	};
}

function readEmptyTableSections(
	attributes: Readonly<Record<string, unknown>> | undefined,
	rowOffset: number,
): EmptyTableSection[] {
	const raw = attributes?.[TABLE_EMPTY_SECTIONS];
	if (!Array.isArray(raw)) return [];
	return raw.flatMap(item => {
		if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
		const record = item as Record<string, unknown>;
		const name = normalizeSectionName(record.name);
		if (!name) return [];
		const rawAfterRowIndex = record.afterRowIndex;
		const afterRowIndex = typeof rawAfterRowIndex === 'number' && Number.isInteger(rawAfterRowIndex)
			? Math.max(0, rawAfterRowIndex + rowOffset)
			: rowOffset;
		const attributes = normalizeSectionAttributes(record.attributes);
		return [{ name, afterRowIndex, ...(attributes ? { attributes } : {}) }];
	});
}

function normalizeSectionAttributes(value: unknown): Record<string, string> | null {
	if (!isPlainRecord(value)) return null;
	const attrs: Record<string, string> = {};
	for (const [key, rawValue] of Object.entries(value)) {
		if (!isSafePassthroughAttributeName(key)) continue;
		const sanitized = sanitizeCaptionAttributeValue(key, rawValue);
		if (sanitized !== null) attrs[key] = sanitized;
	}
	return Object.keys(attrs).length > 0 ? attrs : null;
}

function applyPendingTemplateBefore(
	child: conversion.UpcastElementResult,
	templateBefore: string,
): conversion.UpcastElementResult {
	if (!templateBefore || child.name !== TABLE_ROW) return child;
	return {
		...child,
		attributes: {
			...(child.attributes ?? {}),
			[TABLE_ROW_TEMPLATE_BEFORE]: `${String(child.attributes?.[TABLE_ROW_TEMPLATE_BEFORE] ?? '')}${templateBefore}`,
		},
	};
}

function applyTemplateWrapperToRow(
	child: conversion.UpcastElementResult,
	wrapper: TableTemplateWrapper,
): conversion.UpcastElementResult {
	if (child.name !== TABLE_ROW) return child;
	return {
		...child,
		attributes: {
			...(child.attributes ?? {}),
			[TABLE_ROW_TEMPLATE_WRAPPER]: wrapper,
		},
	};
}

function appendRowTemplateAttribute(
	row: conversion.UpcastElementResult,
	attribute: typeof TABLE_ROW_TEMPLATE_BEFORE | typeof TABLE_ROW_TEMPLATE_AFTER,
	value: string,
): void {
	row.attributes = {
		...(row.attributes ?? {}),
		[attribute]: `${String(row.attributes?.[attribute] ?? '')}${value}`,
	};
}

function lastRow(children: readonly conversion.UpcastElementResult[]): conversion.UpcastElementResult | null {
	for (let index = children.length - 1; index >= 0; index--) {
		const child = children[index]!;
		if (child.name === TABLE_ROW) return child;
	}
	return null;
}

function normalizeTableTemplateText(value: string): string | null {
	const text = value.trim();
	if (!text) return null;
	if (!/^\{\{[#/^!]?[^\u0000-\u001f<>]*\}\}$/.test(text)) return null;
	return text;
}

function normalizeTableTemplateWrapper(value: unknown): TableTemplateWrapper | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const record = value as Record<string, unknown>;
	const name = typeof record.name === 'string' ? record.name.toLowerCase() : '';
	if (!isSafeTemplateWrapperName(name)) return null;
	const rawAttributes = record.attributes;
	const attributes: Record<string, string> = {};
	if (rawAttributes && typeof rawAttributes === 'object' && !Array.isArray(rawAttributes)) {
		for (const [key, rawValue] of Object.entries(rawAttributes as Record<string, unknown>)) {
			if (!isSafePassthroughAttributeName(key)) continue;
			const value = sanitizeCaptionAttributeValue(key, rawValue);
			if (value !== null) attributes[key] = value;
		}
	}
	return { name, attributes };
}

function isClosingTableTemplateText(value: string): boolean {
	return /^\{\{\//.test(value);
}

function applySectionAttributesToRow(
	child: conversion.UpcastElementResult,
	sectionAttributes: Readonly<Record<string, unknown>> | undefined,
): conversion.UpcastElementResult {
	if (child.name !== TABLE_ROW || !sectionAttributes) return child;
	const sourceSectionName = sectionAttributes[TABLE_SOURCE_SECTION_NAME];
	const { [TABLE_SOURCE_SECTION_NAME]: _sourceSectionName, ...publicSectionAttributes } = sectionAttributes;
	const children = sourceSectionName === 'thead'
		? (child.children ?? []).map(sectionCell => {
			if ('type' in sectionCell || sectionCell.name !== TABLE_CELL) return sectionCell;
			return {
				...sectionCell,
				attributes: {
					...(sectionCell.attributes ?? {}),
					[TABLE_CELL_HEADER]: true,
				},
			};
		})
		: child.children;
	return {
		...child,
		attributes: {
			...(child.attributes ?? {}),
			...publicSectionAttributes,
		},
		...(children ? { children } : {}),
	};
}

function normalizeCellChildren(
	children: readonly conversion.UpcastResult[],
	schema: model.Schema,
): conversion.UpcastElementResult[] {
	const meaningful = children.filter(child => !('type' in child && child.data.trim() === ''));
	if (meaningful.length === 0) return [{ name: 'paragraph' }];
	const out: conversion.UpcastElementResult[] = [];
	let inlineBuffer: conversion.UpcastResult[] = [];
	const flushInline = () => {
		if (inlineBuffer.length === 0) return;
		out.push({ name: 'paragraph', children: flattenInlineParagraphWrappers(inlineBuffer) });
		inlineBuffer = [];
	};
	for (const child of meaningful) {
		if ('type' in child) {
			inlineBuffer.push(child);
			continue;
		}
		if (isKnownBlockResult(child, schema)) {
			flushInline();
			out.push(child);
		} else {
			inlineBuffer.push(child);
		}
	}
	flushInline();
	return out.length > 0 ? out : [{ name: 'paragraph' }];
}

function isKnownBlockResult(child: conversion.UpcastElementResult, schema: model.Schema): boolean {
	if (schema.isBlock(child.name)) return true;
	return (
		child.name === 'paragraph' ||
		child.name.startsWith('heading') ||
		child.name === 'codeBlock' ||
		child.name === 'blockQuote' ||
		child.name === 'list' ||
		child.name === TABLE
	);
}

function tableViewAttributes(table: model.Element, editing: boolean): Record<string, string> | undefined {
	const rawAttrs = table.getAttribute(TABLE_ATTRIBUTES_ATTRIBUTE);
	const attrs: Record<string, string> = isPlainRecord(rawAttrs) ? { ...rawAttrs } : {};
	const directStyle = table.getAttribute('style');
	const directClass = table.getAttribute('class');
	const directStyleEntries = typeof directStyle === 'string' ? Object.fromEntries(parseStyle(directStyle)) : null;
	if (typeof directClass === 'string') {
		attrs.class = mergeClass(attrs.class, directClass.split(/\s+/).filter(Boolean));
	}
	const width = normalizeCssLength(table.getAttribute(TABLE_WIDTH));
	const height = normalizeCssLength(table.getAttribute(TABLE_HEIGHT));
	const alignment = table.getAttribute(TABLE_ALIGNMENT);
	const layout = table.getAttribute(TABLE_LAYOUT) === 'layout';
	const plain = table.getAttribute(TABLE_PLAIN_OUTPUT) === true;
	const effectiveAlignment = alignment ?? (plain ? 'center' : null);
	const border = normalizeBorder(table.getAttribute(TABLE_BORDER));
	const background = normalizeColor(table.getAttribute(TABLE_BACKGROUND));
	const textAlign = normalizeTextAlign(table.getAttribute(TABLE_TEXT_ALIGN));
	const captionSide = table.getAttribute(TABLE_CAPTION_SIDE) === 'bottom' ? 'bottom' : null;
	const columnWidths = normalizeColumnWidths(table.getAttribute(TABLE_COLUMN_WIDTHS));
	const hasExplicitColumnWidths = Boolean(columnWidths?.some(Boolean));
	const style = mergeStyle(attrs.style, {
		'border-collapse': editing ? 'separate' : null,
		'border-spacing': editing ? '0' : null,
		// Let the browser recalculate content-driven columns when no explicit
		// col widths exist. This keeps an image resize inside a table cell from
		// being trapped by the editor's fixed editing layout. Once a column has
		// an explicit width, fixed layout preserves that user decision.
		'table-layout': editing ? (hasExplicitColumnWidths ? 'fixed' : 'auto') : null,
		'min-width': editing ? '8rem' : null,
		margin: editing ? '0.5rem 0' : null,
		width,
		height,
		border,
		outline: editing ? editingTableOutline(border) : null,
		'outline-offset': editing && border ? '-1px' : null,
		'background-color': background,
		'text-align': textAlign,
		'caption-side': captionSide,
		'margin-left':
			effectiveAlignment === 'center' || effectiveAlignment === 'right'
				? 'auto'
				: effectiveAlignment === 'left'
					? '0'
					: null,
		'margin-right':
			effectiveAlignment === 'center' || effectiveAlignment === 'left'
				? 'auto'
				: effectiveAlignment === 'right'
					? '0'
					: null,
	});
	if (style) attrs.style = style;
	else delete attrs.style;
	if (directStyleEntries) attrs.style = mergeStyle(attrs.style, directStyleEntries);
	const className = mergeClass(attrs.class, [
		editing ? 'editor-table' : '',
		layout ? 'editor-layout-table' : '',
		plain ? 'editor-table-plain-output' : '',
	]);
	if (className) attrs.class = className;
	else delete attrs.class;
	if (layout) attrs.role = 'presentation';
	if (plain && !attrs['aria-label']) attrs['aria-label'] = 'Plain output table';
	if (editing) {
		const caption = getCaption(table);
		if (caption && !attrs['aria-describedby']) {
			attrs['aria-describedby'] = tableCaptionAccessibilityId(caption);
		}
	}
	return Object.keys(attrs).length > 0 ? attrs : undefined;
}

function editingTableOutline(border: string | null): string | null {
	if (!border) return null;
	return border === 'none' ? '1px solid transparent' : border;
}

function rowViewAttributes(row: model.Element, editing: boolean): Record<string, string> | undefined {
	const raw = row.getAttribute(TABLE_ROW_ATTRIBUTES);
	const attrs: Record<string, string> = isPlainRecord(raw) ? { ...raw } : {};
	if (editing) attrs.class = mergeClass(attrs.class, ['editor-table-row']);
	return Object.keys(attrs).length > 0 ? attrs : undefined;
}

function cellViewName(cell: model.Element): string {
	return shouldRenderCellAsHeader(cell) ? 'th' : 'td';
}

function cellViewAttributes(cell: model.Element, editing: boolean): Record<string, string> | undefined {
	const rawAttrs = cell.getAttribute(TABLE_CELL_ATTRIBUTES_ATTRIBUTE);
	const attrs: Record<string, string> = isPlainRecord(rawAttrs) ? { ...rawAttrs } : {};
	const colspan = numericAttribute(String(cell.getAttribute(TABLE_CELL_COLSPAN) ?? ''));
	const rowspan = numericAttribute(String(cell.getAttribute(TABLE_CELL_ROWSPAN) ?? ''));
	const suppressWholeTableSpan = !editing && isOnlyCellInTable(cell);
	const width = normalizeCssLength(cell.getAttribute(TABLE_CELL_WIDTH));
	const background = normalizeColor(cell.getAttribute(TABLE_CELL_BACKGROUND));
	const border = normalizeBorder(cell.getAttribute(TABLE_CELL_BORDER));
	const inheritedHeaderAlignment = editing && shouldRenderCellAsHeader(cell) ? inheritedTableTextAlign(cell) : null;
	const alignment = normalizeTextAlign(cell.getAttribute(TABLE_CELL_ALIGNMENT)) ?? inheritedHeaderAlignment;
	const verticalAlignment = normalizeVerticalAlign(cell.getAttribute(TABLE_CELL_VERTICAL_ALIGNMENT));
	const selected = cell.getAttribute(TABLE_CELL_SELECTED) === true;
	const preserveHtmlAlignment = Boolean(alignment && containsNestedTable(cell));
	const style = mergeStyle(attrs.style, {
		border: border ?? (editing ? '1px solid #b8c2cc' : null),
		width,
		'background-color': background,
		'text-align': preserveHtmlAlignment ? null : alignment,
		'vertical-align': verticalAlignment ?? (editing ? 'top' : null),
		'min-width': editing ? '3rem' : null,
		padding: editing ? '0.25rem 0.4rem' : null,
		outline: editing && selected ? '1px solid #4d90fe' : null,
		'outline-offset': editing && selected ? '-1px' : null,
	});
	if (preserveHtmlAlignment) attrs.align = alignment!;
	if (!suppressWholeTableSpan && colspan && colspan > 1) attrs.colspan = String(colspan);
	if (!suppressWholeTableSpan && rowspan && rowspan > 1) attrs.rowspan = String(rowspan);
	if (style) attrs.style = style;
	if (shouldRenderCellAsHeader(cell)) attrs.scope = cellHeaderScope(cell);
	if (editing && !attrs['aria-label']) attrs['aria-label'] = tableCellAccessibilityLabel(cell);
	const className = mergeClass(attrs.class, [
		editing ? 'editor-table-cell' : '',
		editing && selected ? 'editor-table-cell-selected' : '',
	]);
	if (className) attrs.class = className;
	return Object.keys(attrs).length > 0 ? attrs : undefined;
}

function containsNestedTable(element: model.Element): boolean {
	for (let index = 0; index < element.childCount; index++) {
		const child = element.getChild(index);
		if (child instanceof model.Element && child.name === TABLE) return true;
	}
	return false;
}

function isOnlyCellInTable(cell: model.Element): boolean {
	const row = cell.parent;
	if (!(row instanceof model.Element) || row.name !== TABLE_ROW) return false;
	const table = row.parent;
	if (!(table instanceof model.Element) || table.name !== TABLE) return false;
	let cellCount = 0;
	for (const tableChild of table.getChildren()) {
		if (!(tableChild instanceof model.Element) || tableChild.name !== TABLE_ROW) continue;
		for (const rowChild of tableChild.getChildren()) {
			if (!(rowChild instanceof model.Element) || rowChild.name !== TABLE_CELL) continue;
			cellCount++;
			if (rowChild !== cell || cellCount > 1) return false;
		}
	}
	return cellCount === 1;
}

function isEmptyTableRow(row: model.Element): boolean {
	for (const child of row.getChildren()) {
		if (child instanceof model.Element && child.name === TABLE_CELL) return false;
	}
	return true;
}

function inheritedTableTextAlign(cell: model.Element): 'left' | 'center' | 'right' | 'justify' | null {
	const row = cell.parent;
	if (!(row instanceof model.Element) || row.name !== TABLE_ROW) return null;
	const table = row.parent;
	if (!(table instanceof model.Element) || table.name !== TABLE) return null;
	return normalizeTextAlign(table.getAttribute(TABLE_TEXT_ALIGN));
}

function captionViewAttributes(caption: model.Element, editing: boolean): Record<string, string> | undefined {
	const raw = caption.getAttribute(TABLE_CAPTION_ATTRIBUTES);
	const attrs: Record<string, string> = isPlainRecord(raw) ? { ...raw } : {};
	if (editing) {
		attrs.class = mergeClass(attrs.class, ['editor-table-caption']);
		if (!attrs.id) attrs.id = tableCaptionAccessibilityId(caption);
		if (!attrs['aria-label']) attrs['aria-label'] = 'Table caption';
		if (!attrs.tabindex) attrs.tabindex = '0';
	}
	return Object.keys(attrs).length > 0 ? attrs : undefined;
}

function tableCaptionAccessibilityId(caption: model.Element): string {
	const raw = caption.getAttribute(TABLE_CAPTION_ATTRIBUTES);
	if (isPlainRecord(raw) && isValidHtmlId(raw.id)) return raw.id;
	const path = caption.getPath().join('-') || 'root';
	return `editor-table-caption-${path}`;
}

function isValidHtmlId(value: unknown): value is string {
	return typeof value === 'string' && /^[A-Za-z][\w:.-]*$/.test(value);
}

function tableCellAccessibilityLabel(cell: model.Element): string {
	const position = tableCellPhysicalPosition(cell);
	const kind = shouldRenderCellAsHeader(cell) ? 'Table header cell' : 'Table cell';
	if (!position) return kind;
	return `${kind}, row ${position.rowIndex + 1} column ${position.columnIndex + 1}`;
}

function isPlainRecord(value: unknown): value is Record<string, string> {
	return (
		!!value &&
		typeof value === 'object' &&
		!Array.isArray(value) &&
		Object.values(value).every(item => typeof item === 'string')
	);
}

function shouldRenderCellAsHeader(cell: model.Element): boolean {
	if (cell.getAttribute(TABLE_CELL_HEADER) !== true) return false;
	return !isEmptyUpperLeftCornerWithBothHeaderAxes(cell);
}

function cellHeaderScope(cell: model.Element): 'row' | 'col' {
	const position = tableCellPhysicalPosition(cell);
	if (position && position.rowIndex > 0 && position.columnIndex === 0) return 'row';
	return 'col';
}

function isEmptyUpperLeftCornerWithBothHeaderAxes(cell: model.Element): boolean {
	const position = tableCellPhysicalPosition(cell);
	if (!position || position.rowIndex !== 0 || position.columnIndex !== 0) return false;
	if (!isCellVisiblyEmpty(cell)) return false;

	const firstRow = position.rows[0];
	if (!firstRow) return false;
	const firstRowHasHeaderAfterCorner = getPhysicalCells(firstRow)
		.slice(1)
		.some(candidate => candidate.getAttribute(TABLE_CELL_HEADER) === true);
	const firstColumnHasHeaderAfterCorner = position.rows
		.slice(1)
		.some(row => getPhysicalCells(row)[0]?.getAttribute(TABLE_CELL_HEADER) === true);

	return firstRowHasHeaderAfterCorner && firstColumnHasHeaderAfterCorner;
}

function tableCellPhysicalPosition(
	cell: model.Element,
): { readonly rows: model.Element[]; readonly rowIndex: number; readonly columnIndex: number } | null {
	const row = cell.parent;
	if (!(row instanceof model.Element) || row.name !== TABLE_ROW) return null;
	const table = row.parent;
	if (!(table instanceof model.Element) || table.name !== TABLE) return null;
	const rows = getPhysicalRows(table);
	const rowIndex = rows.indexOf(row);
	if (rowIndex < 0) return null;
	const columnIndex = locateCell(table, cell)?.columnIndex ?? getPhysicalCells(row).indexOf(cell);
	if (columnIndex < 0) return null;
	return { rows, rowIndex, columnIndex };
}

function getPhysicalRows(table: model.Element): model.Element[] {
	return [...table.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === TABLE_ROW,
	);
}

function getPhysicalCells(row: model.Element): model.Element[] {
	return [...row.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === TABLE_CELL,
	);
}

function isCellVisiblyEmpty(cell: model.Element): boolean {
	for (const child of cell.getChildren()) {
		if (child instanceof model.Text && child.data.length > 0) return false;
		if (child instanceof model.Element && !isElementVisiblyEmpty(child)) return false;
	}
	return true;
}

function isElementVisiblyEmpty(element: model.Element): boolean {
	for (const child of element.getChildren()) {
		if (child instanceof model.Text && child.data.length > 0) return false;
		if (child instanceof model.Element && !isElementVisiblyEmpty(child)) return false;
	}
	return true;
}

function normalizeTextAlign(value: unknown): 'left' | 'center' | 'right' | 'justify' | null {
	if (value === null || value === undefined || value === false) return null;
	const text = String(value).trim().toLowerCase();
	return text === 'left' || text === 'center' || text === 'right' || text === 'justify' ? text : null;
}

function normalizeVerticalAlign(value: unknown): 'top' | 'middle' | 'bottom' | null {
	if (value === null || value === undefined || value === false) return null;
	const text = String(value).trim().toLowerCase();
	return text === 'top' || text === 'middle' || text === 'bottom' ? text : null;
}

function readSafePassthroughAttributes(
	element: view.ViewElement,
	options: { readonly blocked?: ReadonlySet<string>; readonly allowed?: ReadonlySet<string> } = {},
): Record<string, string> {
	const attrs: Record<string, string> = {};
	const blocked = options.blocked ?? new Set<string>();
	const allowed = options.allowed ?? new Set<string>();
	for (const key of element.getAttributeKeys()) {
		const lower = key.toLowerCase();
		if (blocked.has(lower)) continue;
		if (!isSafePassthroughAttributeName(key) && !allowed.has(lower)) continue;
		const value = sanitizeCaptionAttributeValue(key, element.getAttribute(key));
		if (value !== null) attrs[key] = value;
	}
	return attrs;
}

function isSafePassthroughAttributeName(name: string): boolean {
	const lower = name.toLowerCase();
	if (lower.startsWith('on')) return false;
	if (lower === 'style') return true;
	if (lower.startsWith('data-') || lower.startsWith('aria-')) return true;
	return ['id', 'class', 'title', 'dir', 'lang', 'align', 'valign'].includes(lower);
}

function isSafeCaptionAttributeName(name: string): boolean {
	const lower = name.toLowerCase();
	if (lower.startsWith('on')) return false;
	if (lower === 'style') return true;
	if (lower.startsWith('data-') || lower.startsWith('aria-')) return true;
	return ['id', 'class', 'title', 'dir', 'lang'].includes(lower);
}

function sanitizeCaptionAttributeValue(name: string, value: unknown): string | null {
	if (value === undefined || value === null || value === false) return null;
	const text = String(value).trim();
	const lower = name.toLowerCase();
	if (!text && lower !== 'class') return null;
	if (lower === 'style') {
		if (isUnsafeCssValue(text)) return null;
	}
	if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(text)) return null;
	if (lower === 'background' && !isSafeLegacyBackgroundAttributeValue(text)) return null;
	return text;
}

function isSafeLegacyBackgroundAttributeValue(value: string): boolean {
	const compact = value.replace(/\s+/g, '');
	if (/^(?:javascript|vbscript|data):/i.test(compact)) return false;
	const scheme = /^[a-z][a-z0-9+.-]*:/i.exec(value);
	return !scheme || /^https?:$/i.test(scheme[0]);
}

function convertTableChildren(
	api: conversion.DowncastConversionApi,
	tableView: view.ViewElement,
	tableModel: model.Element,
	editing: boolean,
): void {
	const tableSectionName = normalizeSectionName(tableModel.getAttribute(TABLE_SECTION_NAME));
	if (editing) {
		api.convertChildren(tableModel, tableView);
		return;
	}

	let sectionView: view.ViewElement | null = null;
	let openSectionName: 'tbody' | 'thead' | 'tfoot' | null = null;
	let openSectionAttributesSignature: string | null = null;
	const openWrapperState: TemplateWrapperDowncastState = { parent: null, view: null, signature: null };
	const emptySections = normalizeEmptyTableSections(tableModel.getAttribute(TABLE_EMPTY_SECTIONS));
	let convertedRowCount = 0;
	let appendedEmptySectionCount = 0;
	const appendDueEmptySections = (afterRowIndex: number): void => {
		while (
			appendedEmptySectionCount < emptySections.length &&
			emptySections[appendedEmptySectionCount]!.afterRowIndex <= afterRowIndex
		) {
			const emptySection = emptySections[appendedEmptySectionCount]!;
			api.writer.append(
				tableView,
				api.writer.createContainerElement(emptySection.name, emptySection.attributes),
			);
			appendedEmptySectionCount++;
			sectionView = null;
			openSectionName = null;
			openSectionAttributesSignature = null;
			openWrapperState.view = null;
		}
	};
	appendDueEmptySections(0);
	for (const child of tableModel.getChildren()) {
		const viewChild = api.convertItem(child);
		if (!viewChild) continue;
		if (child instanceof model.Element && child.name === TABLE_ROW) {
			appendDueEmptySections(convertedRowCount);
			if (!editing && isEmptyTableRow(child)) {
				convertedRowCount++;
				continue;
			}
			if (!(viewChild instanceof view.ViewElement)) continue;
			const sectionName = normalizeSectionName(child.getAttribute(TABLE_SECTION_NAME)) ?? tableSectionName;
			const templateBefore = sanitizeTableTemplateOutput(child.getAttribute(TABLE_ROW_TEMPLATE_BEFORE));
			const templateAfter = sanitizeTableTemplateOutput(child.getAttribute(TABLE_ROW_TEMPLATE_AFTER));
			const templateWrapper = normalizeTableTemplateWrapper(child.getAttribute(TABLE_ROW_TEMPLATE_WRAPPER));
			if (!sectionName) {
				sectionView = null;
				openSectionName = null;
				openSectionAttributesSignature = null;
				if (templateBefore) {
					api.writer.append(tableView, api.writer.createText(templateBefore));
					openWrapperState.view = null;
				}
				appendTemplateWrappedRow(api.writer, tableView, viewChild, templateWrapper, openWrapperState);
				if (templateAfter) {
					api.writer.append(tableView, api.writer.createText(templateAfter));
					openWrapperState.view = null;
				}
				convertedRowCount++;
				continue;
			}
			const sectionAttributes = sectionViewAttributes(child) ?? sectionViewAttributes(tableModel);
			const sectionAttributesSignature = serializeSectionAttributes(sectionAttributes);
			if (
				!sectionView ||
				openSectionName !== sectionName ||
				openSectionAttributesSignature !== sectionAttributesSignature
			) {
				sectionView = api.writer.createContainerElement(sectionName, sectionAttributes);
				api.writer.append(tableView, sectionView);
				openSectionName = sectionName;
				openSectionAttributesSignature = sectionAttributesSignature;
				openWrapperState.view = null;
			}
			if (templateBefore) {
				api.writer.append(sectionView, api.writer.createText(templateBefore));
				openWrapperState.view = null;
			}
			appendTemplateWrappedRow(api.writer, sectionView, viewChild, templateWrapper, openWrapperState);
			if (templateAfter) {
				api.writer.append(sectionView, api.writer.createText(templateAfter));
				openWrapperState.view = null;
			}
			convertedRowCount++;
			continue;
		}
		sectionView = null;
		openSectionName = null;
		openSectionAttributesSignature = null;
		openWrapperState.view = null;
		if (!viewChild.parent) api.writer.append(tableView, viewChild);
	}
	appendDueEmptySections(convertedRowCount);
}

interface TemplateWrapperDowncastState {
	parent: view.ViewElement | null;
	view: view.ViewElement | null;
	signature: string | null;
}

function appendTemplateWrappedRow(
	writer: conversion.DowncastConversionApi['writer'],
	parent: view.ViewElement,
	row: view.ViewElement,
	wrapper: TableTemplateWrapper | null,
	state: TemplateWrapperDowncastState,
): void {
	if (!wrapper) {
		state.parent = null;
		state.view = null;
		state.signature = null;
		if (!row.parent) writer.append(parent, row);
		return;
	}

	const signature = serializeTemplateWrapper(wrapper);
	if (!state.view || state.parent !== parent || state.signature !== signature) {
		state.parent = parent;
		state.view = writer.createContainerElement(wrapper.name, wrapper.attributes);
		state.signature = signature;
		writer.append(parent, state.view);
	}
	if (!row.parent) writer.append(state.view, row);
}

function serializeTemplateWrapper(wrapper: TableTemplateWrapper): string {
	return `${wrapper.name}:${JSON.stringify(Object.entries(wrapper.attributes).sort(([a], [b]) => a.localeCompare(b)))}`;
}

function sanitizeTableTemplateOutput(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const markers = value
		.split(/(?=\{\{)/)
		.map(part => normalizeTableTemplateText(part))
		.filter((part): part is string => Boolean(part));
	return markers.length > 0 ? markers.join('') : null;
}

function normalizeSectionName(value: unknown): 'tbody' | 'thead' | 'tfoot' | null {
	return value === 'tbody' || value === 'thead' || value === 'tfoot' ? value : null;
}

function normalizeEmptyTableSections(value: unknown): EmptyTableSection[] {
	if (!Array.isArray(value)) return [];
	return value
		.flatMap(item => {
			if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
			const record = item as Record<string, unknown>;
			const name = normalizeSectionName(record.name);
			if (!name) return [];
			const rawAfterRowIndex = record.afterRowIndex;
			const afterRowIndex = typeof rawAfterRowIndex === 'number' && Number.isInteger(rawAfterRowIndex)
				? Math.max(0, rawAfterRowIndex)
				: 0;
			const attributes = normalizeSectionAttributes(record.attributes);
			return [{ name, afterRowIndex, ...(attributes ? { attributes } : {}) }];
		})
		.sort((a, b) => a.afterRowIndex - b.afterRowIndex);
}

function normalizeTableAlignment(value: unknown): TableAlignment | null {
	return value === 'left' || value === 'center' || value === 'right' ? value : null;
}

function normalizeTableMargin(value: unknown): 'auto' | 'zero' | null {
	if (typeof value !== 'string') return null;
	const text = value.trim().toLowerCase();
	if (text === 'auto') return 'auto';
	if (/^(?:0|0(?:\.0+)?(?:px|pt|pc|mm|cm|in|em|rem|%)?)$/.test(text)) return 'zero';
	return null;
}

function sectionViewAttributes(table: model.Element): Record<string, string> | undefined {
	const raw = table.getAttribute(TABLE_SECTION_ATTRIBUTES);
	const attrs: Record<string, string> = isPlainRecord(raw) ? { ...raw } : {};
	return Object.keys(attrs).length > 0 ? attrs : undefined;
}

function serializeSectionAttributes(attrs: Record<string, string> | undefined): string {
	if (!attrs) return '';
	return Object.keys(attrs)
		.sort()
		.map(key => `${key}\u0000${attrs[key]}`)
		.join('\u0001');
}

function appendColGroup(writer: view.DowncastWriter, tableView: view.ViewElement, tableModel: model.Element): void {
	const widths = normalizeColumnWidths(tableModel.getAttribute(TABLE_COLUMN_WIDTHS));
	const colgroupAttributes = asPlainAttributeRecord(tableModel.getAttribute(TABLE_COLGROUP_ATTRIBUTES));
	const columnAttributes = asAttributeRecordArray(tableModel.getAttribute(TABLE_COLUMN_ATTRIBUTES));
	const columnCount = Math.max(widths?.length ?? 0, columnAttributes.length);
	if (!widths && Object.keys(colgroupAttributes).length === 0 && columnCount === 0) return;
	const colgroup = writer.createContainerElement('colgroup', colgroupAttributes);
	for (let i = 0; i < columnCount; i++) {
		const attrs: Record<string, string> = { ...(columnAttributes[i] ?? {}) };
		const width = widths?.[i] ?? '';
		if (width) attrs.style = mergeStyle(attrs.style, { width });
		const col = writer.createEmptyElement('col');
		for (const [key, value] of Object.entries(attrs)) writer.setAttribute(col, key, value);
		writer.append(colgroup, col);
	}
	writer.append(tableView, colgroup);
}

function readColGroupWidths(table: view.ViewElement): string[] | null {
	const colgroup = findColGroup(table);
	if (!colgroup) return null;
	const widths: string[] = [];
	for (const col of colgroup.getChildren()) {
		if (!(col instanceof view.ViewElement) || col.name !== 'col') continue;
		const width = normalizeCssLength(readStyleValue(col.getAttribute('style'), 'width') ?? col.getAttribute('width')) ?? '';
		for (let i = 0; i < readColumnSpan(col); i++) widths.push(width);
	}
	return widths.some(Boolean) ? widths : null;
}

function findColGroup(table: view.ViewElement): view.ViewElement | null {
	for (const child of table.getChildren()) {
		if (!(child instanceof view.ViewElement) || child.name !== 'colgroup') continue;
		return child;
	}
	return null;
}

function readColumnAttributes(colgroup: view.ViewElement): Record<string, string>[] {
	const columns: Record<string, string>[] = [];
	for (const child of colgroup.getChildren()) {
		if (!(child instanceof view.ViewElement) || child.name !== 'col') continue;
		const attrs = readSafePassthroughAttributes(child, {
			blocked: new Set(['width', 'span']),
		});
		for (let i = 0; i < readColumnSpan(child); i++) columns.push({ ...attrs });
	}
	return columns;
}

function readColumnSpan(column: view.ViewElement): number {
	const raw = column.getAttribute('span');
	if (!raw || !/^\d+$/.test(raw)) return 1;
	const span = Number(raw);
	return Number.isInteger(span) && span > 0 ? Math.min(span, 100) : 1;
}

function asPlainAttributeRecord(value: unknown): Record<string, string> {
	return isPlainRecord(value) ? { ...value } : {};
}

function asAttributeRecordArray(value: unknown): Record<string, string>[] {
	if (!Array.isArray(value)) return [];
	return value.map(item => asPlainAttributeRecord(item));
}

function syncViewAttributes(
	writer: view.DowncastWriter,
	element: view.ViewElement,
	attrs: Record<string, string> | undefined,
): void {
	const next = attrs ?? {};
	for (const [key, value] of Object.entries(next)) writer.setAttribute(element, key, value);
	for (const key of [...element.getAttributeKeys()]) {
		if (!(key in next)) writer.removeAttribute(element, key);
	}
}
