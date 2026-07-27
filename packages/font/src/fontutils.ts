// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';

export const FONT_FAMILY = 'fontFamily';
export const FONT_SIZE = 'fontSize';
export const FONT_COLOR = 'fontColor';
export const FONT_BACKGROUND_COLOR = 'fontBackgroundColor';
export const FONT_EMPTY_BLOCK_DATA_ATTRIBUTE = 'fontEmptyBlockData';

export type FontAttributeKey = typeof FONT_FAMILY | typeof FONT_SIZE | typeof FONT_COLOR | typeof FONT_BACKGROUND_COLOR;
export type FontNormalizer = (value: unknown) => string | null;

type UpcastResult = conversion.UpcastResult;

export function addEmptyBlockDataFontAttributes(
	attributes: Record<string, unknown>,
): Record<string, unknown> {
	const names = Object.keys(attributes).filter(name =>
		[FONT_FAMILY, FONT_SIZE, FONT_COLOR, FONT_BACKGROUND_COLOR].includes(
			name as typeof FONT_FAMILY,
		),
	);
	return names.length > 0
		? { ...attributes, [FONT_EMPTY_BLOCK_DATA_ATTRIBUTE]: names.sort().join(' ') }
		: attributes;
}

export function emptyBlockDataPreservesFontAttribute(
	element: model.Element,
	attributeKey: FontAttributeKey,
): boolean {
	const marker = element.getAttribute(FONT_EMPTY_BLOCK_DATA_ATTRIBUTE);
	return typeof marker === 'string' && marker.split(/\s+/).includes(attributeKey);
}

export function clearEmptyBlockDataFontAttribute(
	writer: model.Writer,
	element: model.Element,
	attributeKey: FontAttributeKey,
): void {
	const marker = element.getAttribute(FONT_EMPTY_BLOCK_DATA_ATTRIBUTE);
	if (typeof marker !== 'string') return;
	const remaining = marker.split(/\s+/).filter(name => name && name !== attributeKey);
	if (remaining.length > 0) {
		writer.setAttribute(FONT_EMPTY_BLOCK_DATA_ATTRIBUTE, remaining.join(' '), element);
	} else {
		writer.removeAttribute(FONT_EMPTY_BLOCK_DATA_ATTRIBUTE, element);
	}
}

const FONT_SIZE_KEYWORDS = new Set([
	'xx-small',
	'x-small',
	'small',
	'medium',
	'large',
	'x-large',
	'xx-large',
	'xxx-large',
	'smaller',
	'larger',
]);

/**
 * Conservative font-family sanitizer for CSS style output.
 *
 * Allows comma-separated family names, quotes, spaces, underscores and hyphens;
 * rejects declaration separators and markup-significant characters.
 */
export function normalizeFontFamily(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = normalizeFontFamilyList(value.trim().replace(/\s+/g, ' '));
	if (!trimmed) return null;
	if (trimmed.length > 160) return null;
	if (!/^[\p{L}\p{N}\s_'",.-]+$/u.test(trimmed)) return null;
	if (/[,\s]$/.test(trimmed)) return null;
	return trimmed;
}

function normalizeFontFamilyList(value: string): string {
	const families = value.split(',').map(part => unquoteFontFamilyPart(part.trim()));
	if (families.some(family => !family)) return '';
	return families.some(family => /["']/.test(family)) ? families.join(',') : families.join(', ');
}

function unquoteFontFamilyPart(value: string): string {
	if (value.length < 2) return value;
	const quote = value[0];
	if ((quote !== "'" && quote !== '"') || value[value.length - 1] !== quote) return value;
	if (quote === '"') return value;
	const inner = value.slice(1, -1).trim().replace(/\s+/g, ' ');
	if (!inner || inner.includes("'") || inner.includes('"') || inner.includes(',')) return value;
	return inner;
}

/** Normalize the supported P1-S06 size values: CSS keywords or numeric units. */
export function normalizeFontSize(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().toLowerCase();
	if (!trimmed) return null;
	if (FONT_SIZE_KEYWORDS.has(trimmed)) return trimmed;
	const sizeMatch = trimmed.match(/^(\d+(?:\.\d+)?)(px|pt|em|rem|%)$/);
	if (!sizeMatch) return null;
	const numeric = Number.parseFloat(sizeMatch[1]!);
	if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 200) return null;
	return trimmed;
}

/**
 * CSS color value regex: hex (#rgb, #rrggbb, #rrggbbaa), rgb()/rgba()/hsl()/hsla(), named colors.
 */
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC_COLOR = /^(?:rgb|rgba|hsl|hsla)\([^)]{3,80}\)$/i;
const NAMED_COLORS = new Set([
	'aliceblue',
	'antiquewhite',
	'aqua',
	'aquamarine',
	'azure',
	'beige',
	'bisque',
	'black',
	'blanchedalmond',
	'blue',
	'blueviolet',
	'brown',
	'burlywood',
	'cadetblue',
	'chartreuse',
	'chocolate',
	'coral',
	'cornflowerblue',
	'cornsilk',
	'crimson',
	'cyan',
	'darkblue',
	'darkcyan',
	'darkgoldenrod',
	'darkgray',
	'darkgreen',
	'darkgrey',
	'darkkhaki',
	'darkmagenta',
	'darkolivegreen',
	'darkorange',
	'darkorchid',
	'darkred',
	'darksalmon',
	'darkseagreen',
	'darkslateblue',
	'darkslategray',
	'darkslategrey',
	'darkturquoise',
	'darkviolet',
	'deeppink',
	'deepskyblue',
	'dimgray',
	'dimgrey',
	'dodgerblue',
	'firebrick',
	'floralwhite',
	'forestgreen',
	'fuchsia',
	'gainsboro',
	'ghostwhite',
	'gold',
	'goldenrod',
	'gray',
	'green',
	'greenyellow',
	'grey',
	'honeydew',
	'hotpink',
	'indianred',
	'indigo',
	'ivory',
	'khaki',
	'lavender',
	'lavenderblush',
	'lawngreen',
	'lemonchiffon',
	'lightblue',
	'lightcoral',
	'lightcyan',
	'lightgoldenrodyellow',
	'lightgray',
	'lightgreen',
	'lightgrey',
	'lightpink',
	'lightsalmon',
	'lightseagreen',
	'lightskyblue',
	'lightslategray',
	'lightslategrey',
	'lightsteelblue',
	'lightyellow',
	'lime',
	'limegreen',
	'linen',
	'magenta',
	'maroon',
	'mediumaquamarine',
	'mediumblue',
	'mediumorchid',
	'mediumpurple',
	'mediumseagreen',
	'mediumslateblue',
	'mediumspringgreen',
	'mediumturquoise',
	'mediumvioletred',
	'midnightblue',
	'mintcream',
	'mistyrose',
	'moccasin',
	'navajowhite',
	'navy',
	'oldlace',
	'olive',
	'olivedrab',
	'orange',
	'orangered',
	'orchid',
	'palegoldenrod',
	'palegreen',
	'paleturquoise',
	'palevioletred',
	'papayawhip',
	'peachpuff',
	'peru',
	'pink',
	'plum',
	'powderblue',
	'purple',
	'rebeccapurple',
	'red',
	'rosybrown',
	'royalblue',
	'saddlebrown',
	'salmon',
	'sandybrown',
	'seagreen',
	'seashell',
	'sienna',
	'silver',
	'skyblue',
	'slateblue',
	'slategray',
	'slategrey',
	'snow',
	'springgreen',
	'steelblue',
	'tan',
	'teal',
	'thistle',
	'tomato',
	'turquoise',
	'violet',
	'wheat',
	'white',
	'whitesmoke',
	'yellow',
	'yellowgreen',
	'transparent',
	'currentcolor',
	'inherit',
]);

/** Normalize a CSS color value. Returns canonical form or null if invalid. */
export function normalizeColor(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim().toLowerCase();
	if (!trimmed) return null;
	if (trimmed.length > 80) return null;
	const hex = normalizeHexColor(trimmed);
	if (hex) return hex;
	const rgb = normalizeRgbColor(trimmed);
	if (rgb) return rgb;
	const hsl = normalizeHslColor(trimmed);
	if (hsl) return hsl;
	if (NAMED_COLOR_VALUES[trimmed]) return NAMED_COLOR_VALUES[trimmed];
	if (FUNC_COLOR.test(trimmed)) return trimmed;
	if (NAMED_COLORS.has(trimmed)) return trimmed;
	return null;
}

const NAMED_COLOR_VALUES: Record<string, string> = {
	black: '#000000',
	silver: '#c0c0c0',
	gray: '#808080',
	grey: '#808080',
	white: '#ffffff',
	maroon: '#800000',
	red: '#ff0000',
	purple: '#800080',
	fuchsia: '#ff00ff',
	magenta: '#ff00ff',
	green: '#008000',
	lime: '#00ff00',
	olive: '#808000',
	yellow: '#ffff00',
	navy: '#000080',
	blue: '#0000ff',
	teal: '#008080',
	aqua: '#00ffff',
	cyan: '#00ffff',
	orange: '#ffa500',
	lightgreen: '#90ee90',
};

function normalizeHexColor(value: string): string | null {
	if (!HEX_COLOR.test(value)) return null;
	if (value.length === 4) {
		return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`;
	}
	if (value.length === 5) {
		return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}${value[4]}${value[4]}`;
	}
	return value;
}

function normalizeRgbColor(value: string): string | null {
	const match = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i.exec(value);
	if (!match) return null;
	const channels = [Number(match[1]), Number(match[2]), Number(match[3])];
	if (channels.some(channel => !Number.isInteger(channel) || channel < 0 || channel > 255)) return null;
	const alpha = match[4] === undefined ? 1 : Number(match[4]);
	if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return null;
	return alpha === 1 ? rgbToHex(channels[0]!, channels[1]!, channels[2]!) : value;
}

function normalizeHslColor(value: string): string | null {
	const match = /^hsla?\(\s*(\d{1,3})(?:deg)?\s*,\s*(\d{1,3})%\s*,\s*(\d{1,3})%(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/i.exec(value);
	if (!match) return null;
	const hue = Number(match[1]);
	const saturation = Number(match[2]);
	const lightness = Number(match[3]);
	if (hue < 0 || hue > 360 || saturation < 0 || saturation > 100 || lightness < 0 || lightness > 100) return null;
	const alpha = match[4] === undefined ? 1 : Number(match[4]);
	if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return null;
	if (alpha !== 1) return value;
	const [red, green, blue] = hslToRgb(hue, saturation / 100, lightness / 100);
	return rgbToHex(red, green, blue);
}

function hslToRgb(hue: number, saturation: number, lightness: number): [number, number, number] {
	const normalizedHue = ((hue % 360) + 360) % 360;
	const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
	const x = chroma * (1 - Math.abs(((normalizedHue / 60) % 2) - 1));
	const m = lightness - chroma / 2;
	let red = 0;
	let green = 0;
	let blue = 0;
	if (normalizedHue < 60) [red, green, blue] = [chroma, x, 0];
	else if (normalizedHue < 120) [red, green, blue] = [x, chroma, 0];
	else if (normalizedHue < 180) [red, green, blue] = [0, chroma, x];
	else if (normalizedHue < 240) [red, green, blue] = [0, x, chroma];
	else if (normalizedHue < 300) [red, green, blue] = [x, 0, chroma];
	else [red, green, blue] = [chroma, 0, x];
	return [
		Math.round((red + m) * 255 + 1e-8),
		Math.round((green + m) * 255 + 1e-8),
		Math.round((blue + m) * 255 + 1e-8),
	];
}

function rgbToHex(red: number, green: number, blue: number): string {
	return `#${toHexByte(red)}${toHexByte(green)}${toHexByte(blue)}`;
}

function toHexByte(value: number): string {
	return Math.max(0, Math.min(255, value)).toString(16).padStart(2, '0');
}

export function parseStyleDeclaration(style: string): Map<string, string> {
	const out = new Map<string, string>();
	for (const raw of style.split(';')) {
		const idx = raw.indexOf(':');
		if (idx <= 0) continue;
		const key = raw.slice(0, idx).trim().toLowerCase();
		const value = raw.slice(idx + 1).trim();
		if (!key || !value) continue;
		out.set(key, value);
	}
	return out;
}

export function replaceStyleProperty(style: string, property: string, value: string): string {
	const declarations = parseStyleDeclaration(style);
	declarations.set(property, value);
	return serializeStyleDeclaration(declarations);
}

export function styleHasProperty(style: string | undefined, property: string): boolean {
	if (!style) return false;
	return parseStyleDeclaration(style).has(property);
}

export function serializeStyleDeclaration(declarations: Map<string, string>): string {
	return [...declarations.entries()].map(([key, value]) => `${key}: ${value}`).join('; ');
}

export function textAtCollapsedPosition(position: model.Position | null): model.Text | null {
	if (!position) return null;
	if (position.textNode instanceof model.Text) return position.textNode;
	if (position.nodeBefore instanceof model.Text) return position.nodeBefore;
	if (position.nodeAfter instanceof model.Text) return position.nodeAfter;
	return null;
}

export function isCodeText(text: model.Text): boolean {
	return text.getAttribute('code') === true;
}

export function collapsedSelectionIsInCode(selection: model.Selection): boolean {
	if (!selection.isCollapsed) return false;
	const explicit = selection.getAttribute('code');
	if (explicit !== undefined) return explicit === true;
	const text = textAtCollapsedPosition(selection.getFirstPosition());
	return !!text && isCodeText(text);
}

export function getTextRanges(range: model.Range): Array<{ text: model.Text; range: model.Range }> {
	const ranges: Array<{ text: model.Text; range: model.Range }> = [];
	try {
		for (const step of range.getWalker()) {
			if (step.type === 'text') {
				ranges.push({
					text: step.item.textNode,
					range: new model.Range(step.previousPosition, step.nextPosition),
				});
			}
		}
	} catch {
		const node = range.start.nodeAfter ?? range.start.nodeBefore;
		if (node instanceof model.Text) ranges.push({ text: node, range: model.Range.createOn(node) });
	}
	return ranges;
}

export function getNonCodeTextRanges(selection: model.Selection): model.Range[] {
	const ranges: model.Range[] = [];
	for (const range of selection.getRanges()) {
		for (const entry of getTextRanges(range)) {
			if (!isCodeText(entry.text)) ranges.push(entry.range);
		}
	}
	return ranges;
}

export function selectionHasNonCodeText(selection: model.Selection): boolean {
	for (const range of selection.getRanges()) {
		for (const entry of getTextRanges(range)) {
			if (!isCodeText(entry.text)) return true;
		}
	}
	return false;
}

export function commonAttributeValueOnNonCodeText(selection: model.Selection, attributeName: string): string | null {
	let sawText = false;
	let common: string | null = null;
	for (const range of selection.getRanges()) {
		for (const entry of getTextRanges(range)) {
			if (isCodeText(entry.text)) continue;
			sawText = true;
			const raw = entry.text.getAttribute(attributeName);
			const value = typeof raw === 'string' ? raw : null;
			if (common === null) {
				common = value;
				continue;
			}
			if (common !== value) return null;
		}
	}
	return sawText ? common : null;
}

export function findAttributeAncestorWithStyle(
	node: view.ViewNode,
	styleProperty: string,
): view.AttributeElement | null {
	let parent = node.parent;
	while (parent) {
		if (
			parent instanceof view.AttributeElement &&
			parent.name === 'span' &&
			styleHasProperty(parent.getAttribute('style'), styleProperty)
		) {
			return parent;
		}
		parent = 'parent' in parent ? parent.parent : null;
	}
	return null;
}

export function wrapFontAttribute(
	viewText: view.ViewText,
	writer: view.DowncastWriter,
	styleProperty: string,
	value: string,
	priority: number,
): void {
	const existing = findAttributeAncestorWithStyle(viewText, styleProperty);
	if (existing) {
		writer.updateAttributeElementAttributes(existing, {
			...Object.fromEntries(existing.getAttributes()),
			style: replaceStyleProperty(existing.getAttribute('style') ?? '', styleProperty, value),
		});
		return;
	}

	const target = findStyleWrapTarget(viewText, styleProperty);
	const range = writer.createRange(writer.createPositionBefore(target), writer.createPositionAfter(target));
	writer.wrap(
		range,
		writer.createAttributeElement('span', priority, {
			style: `${styleProperty}: ${value}`,
		}),
	);
}

function findStyleWrapTarget(viewText: view.ViewText, styleProperty: string): view.ViewNode {
	let target: view.ViewNode = viewText;
	let parent = viewText.parent;

	while (parent instanceof view.AttributeElement && parent.parent && !isBaselineShiftContainer(parent)) {
		if (parent.name === 'code') {
			break;
		}
		if (parent.name === 'a') {
			break;
		}
		if (styleProperty === 'font-family' && styleHasProperty(parent.getAttribute('style'), 'font-size')) {
			break;
		}
		target = parent;
		parent = parent.parent;
	}

	return target;
}

function isBaselineShiftContainer(element: view.AttributeElement): boolean {
	return element.name === 'sup' || element.name === 'sub';
}

export function unwrapFontAttribute(viewText: view.ViewText, writer: view.DowncastWriter, styleProperty: string): void {
	const wrapper = findAttributeAncestorWithStyle(viewText, styleProperty);
	if (!wrapper) return;
	const range = writer.createRange(
		writer.createPositionAt(wrapper, 0),
		writer.createPositionAt(wrapper, wrapper.maxOffset),
	);
	writer.unwrap(range, wrapper);
}

export function applySpanStyleAttributesToChildren(
	children: UpcastResult[],
	style: string,
	schema: model.Schema,
): UpcastResult[] {
	const declarations = parseStyleDeclaration(style);
	const attrs: Record<string, unknown> = {};
	const family = normalizeFontFamily(declarations.get('font-family'));
	const size = normalizeFontSize(declarations.get('font-size'));
	if (family && schema.checkAttribute('$text', FONT_FAMILY)) attrs[FONT_FAMILY] = family;
	if (size && schema.checkAttribute('$text', FONT_SIZE)) attrs[FONT_SIZE] = size;

	const color = normalizeColor(declarations.get('color'));
	if (color && schema.checkAttribute('$text', FONT_COLOR)) attrs[FONT_COLOR] = color;

	const bgColor = normalizeColor(declarations.get('background-color'));
	if (bgColor && schema.checkAttribute('$text', FONT_BACKGROUND_COLOR)) attrs[FONT_BACKGROUND_COLOR] = bgColor;

	applyKnownVisualStyleAttrs(declarations, schema, attrs);
	if (Object.keys(attrs).length === 0) return children;
	return applyAttributesToChildren(children, attrs);
}

function applyAttributesToChildren(children: UpcastResult[], attrs: Record<string, unknown>): UpcastResult[] {
	for (let i = 0; i < children.length; i++) {
		const child = children[i]!;
		if ('type' in child && child.type === 'text') {
			const existing = child.attributes ?? {};
			const nextAttrs = existing.code === true ? codeCompatibleAttributes(attrs) : attrs;
			if (Object.keys(nextAttrs).length === 0) continue;
			children[i] = {
				type: 'text',
				data: child.data,
				attributes: { ...nextAttrs, ...existing },
			};
			continue;
		}
		if ('name' in child && child.children) {
			applyAttributesToChildren(child.children, attrs);
		}
	}
	return children;
}

function codeCompatibleAttributes(attrs: Record<string, unknown>): Record<string, unknown> {
	const filtered: Record<string, unknown> = {};
	if (typeof attrs[FONT_COLOR] === 'string') {
		filtered[FONT_COLOR] = attrs[FONT_COLOR];
	}
	return filtered;
}

function applyKnownVisualStyleAttrs(
	declarations: Map<string, string>,
	schema: model.Schema,
	attrs: Record<string, unknown>,
): void {
	const weight = declarations.get('font-weight')?.trim().toLowerCase() ?? '';
	if (schema.checkAttribute('$text', 'bold') && isBoldFontWeight(weight)) attrs.bold = true;

	const fontStyle = declarations.get('font-style')?.trim().toLowerCase() ?? '';
	if (schema.checkAttribute('$text', 'italic') && fontStyle === 'italic') attrs.italic = true;

	const decoration = declarations.get('text-decoration')?.toLowerCase() ?? '';
	if (schema.checkAttribute('$text', 'underline') && /\bunderline\b/.test(decoration)) attrs.underline = true;
	if (schema.checkAttribute('$text', 'strikethrough') && /\b(line-through)\b/.test(decoration)) {
		attrs.strikethrough = true;
	}
}

function isBoldFontWeight(value: string): boolean {
	if (!value) return false;
	if (value === 'bold' || value === 'bolder') return true;
	const numeric = Number.parseInt(value, 10);
	return Number.isFinite(numeric) && numeric >= 600;
}
