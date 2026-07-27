// SPDX-License-Identifier: MIT

import { model, view, type conversion } from '@editor-clone/engine';
import { normalizeFontFamily, normalizeFontSize } from '@editor-clone/font';

export const FONT_COLOR = 'fontColor';
export const FONT_BACKGROUND_COLOR = 'fontBackgroundColor';

export type ColorAttributeKey = typeof FONT_COLOR | typeof FONT_BACKGROUND_COLOR;
export type StringAttributeKey = ColorAttributeKey | 'highlight';
export type StringAttributeNormalizer = (value: unknown) => string | null;

type UpcastResult = conversion.UpcastResult;

const NAMED_COLORS = new Set([
	'aliceblue',
	'aqua',
	'black',
	'blue',
	'brown',
	'coral',
	'cyan',
	'fuchsia',
	'gold',
	'gray',
	'green',
	'grey',
	'lime',
	'magenta',
	'maroon',
	'navy',
	'olive',
	'orange',
	'pink',
	'purple',
	'rebeccapurple',
	'red',
	'silver',
	'teal',
	'transparent',
	'white',
	'yellow',
]);

/** Conservative sanitizer for P1-S07 CSS color values. */
export function normalizeCssColor(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = value.trim();
	if (!trimmed || trimmed.length > 160) return null;

	const lower = trimmed.toLowerCase();
	if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(trimmed)) return lower;
	if (NAMED_COLORS.has(lower)) return lower;
	const cssVariable = parseCssCustomPropertyColor(trimmed);
	if (cssVariable) return cssVariable;

	const rgb = parseRgbColor(lower);
	if (rgb) return rgb;
	const hsl = parseHslColor(lower);
	if (hsl) return hsl;
	return null;
}

/** Normalizes a color and, when requested, emits the color-picker's hex format. */
export function normalizeCssColorForFormat(value: unknown, format?: string): string | null {
	const normalized = normalizeCssColor(value);
	if (normalized === null || format !== 'hex') return normalized;
	return cssColorToHex(normalized) ?? normalized;
}

function cssColorToHex(value: string): string | null {
	const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value);
	if (hex) {
		const digits = hex[1]!;
		if (digits.length === 3 || digits.length === 4) {
			return `#${[...digits].map(channel => channel + channel).join('').toLowerCase()}`;
		}
		return `#${digits.toLowerCase()}`;
	}

	const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/.exec(value);
	if (rgb) {
		const channels = rgb.slice(1, 4).map(Number);
		if (channels.every(channel => Number.isInteger(channel) && channel >= 0 && channel <= 255)) {
			return rgbChannelsToHex(channels, rgb[4]);
		}
	}

	const hsl = /^hsla?\(\s*(\d{1,3})(?:deg)?\s*,\s*(\d{1,3})%\s*,\s*(\d{1,3})%(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/.exec(value);
	if (!hsl) return null;
	const hue = Number(hsl[1]);
	const saturation = Number(hsl[2]);
	const lightness = Number(hsl[3]);
	if (hue > 360 || saturation > 100 || lightness > 100) return null;
	const s = saturation / 100;
	const l = lightness / 100;
	const chroma = (1 - Math.abs(2 * l - 1)) * s;
	const h = hue / 60;
	const x = chroma * (1 - Math.abs((h % 2) - 1));
	const [r1, g1, b1] = h < 1 ? [chroma, x, 0] : h < 2 ? [x, chroma, 0] : h < 3 ? [0, chroma, x] : h < 4 ? [0, x, chroma] : h < 5 ? [x, 0, chroma] : [chroma, 0, x];
	const m = l - chroma / 2;
	return rgbChannelsToHex([r1, g1, b1].map(channel => Math.round((channel + m) * 255)), hsl[4]);
}

function rgbChannelsToHex(channels: number[], alpha: string | undefined): string {
	const body = channels.map(channel => channel.toString(16).padStart(2, '0')).join('');
	if (alpha === undefined || alpha === '1') return `#${body}`;
	return `#${body}${Math.round(Number(alpha) * 255).toString(16).padStart(2, '0')}`;
}

function parseCssCustomPropertyColor(value: string, depth = 0): string | null {
	if (depth > 1) return null;
	const match = /^var\(\s*(--[-_a-zA-Z0-9]+)\s*(?:,\s*([\s\S]+?)\s*)?\)$/.exec(value);
	if (!match) return null;
	const name = match[1]!;
	const fallback = match[2];
	if (fallback === undefined) return `var(${name})`;
	if (/[;{}<>]/.test(fallback)) return null;
	const normalizedFallback = fallback.trim().startsWith('var(')
		? parseCssCustomPropertyColor(fallback.trim(), depth + 1)
		: normalizeCssColor(fallback);
	if (!normalizedFallback) return null;
	return `var(${name}, ${normalizedFallback})`;
}

function parseRgbColor(value: string): string | null {
	const match = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/.exec(value);
	if (!match) return null;
	const channels = match.slice(1, 4).map(Number);
	if (channels.some(channel => !Number.isInteger(channel) || channel < 0 || channel > 255)) return null;
	const alpha = match[4];
	if (alpha === undefined) return `rgb(${channels[0]}, ${channels[1]}, ${channels[2]})`;
	const alphaNumber = Number(alpha);
	if (!Number.isFinite(alphaNumber) || alphaNumber < 0 || alphaNumber > 1) return null;
	return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${formatAlpha(alphaNumber)})`;
}

function parseHslColor(value: string): string | null {
	const match = /^hsla?\(\s*(\d{1,3})(?:deg)?\s*,\s*(\d{1,3})%\s*,\s*(\d{1,3})%(?:\s*,\s*(0|1|0?\.\d+))?\s*\)$/.exec(
		value,
	);
	if (!match) return null;
	const hue = Number(match[1]);
	const saturation = Number(match[2]);
	const lightness = Number(match[3]);
	if (!Number.isInteger(hue) || hue < 0 || hue > 360) return null;
	if (!Number.isInteger(saturation) || saturation < 0 || saturation > 100) return null;
	if (!Number.isInteger(lightness) || lightness < 0 || lightness > 100) return null;
	const alpha = match[4];
	if (alpha === undefined) return `hsl(${hue}, ${saturation}%, ${lightness}%)`;
	const alphaNumber = Number(alpha);
	if (!Number.isFinite(alphaNumber) || alphaNumber < 0 || alphaNumber > 1) return null;
	return `hsla(${hue}, ${saturation}%, ${lightness}%, ${formatAlpha(alphaNumber)})`;
}

function formatAlpha(value: number): string {
	return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
}

export function parseStyleDeclaration(style: string): Map<string, string> {
	const out = new Map<string, string>();
	for (const raw of style.split(';')) {
		const idx = raw.indexOf(':');
		if (idx <= 0) continue;
		const key = raw.slice(0, idx).trim().toLowerCase();
		const val = raw.slice(idx + 1).trim();
		if (!key || !val) continue;
		out.set(key, val);
	}
	return out;
}

export function serializeStyleDeclaration(declarations: Map<string, string>): string {
	return [...declarations.entries()].map(([key, value]) => `${key}: ${value}`).join('; ');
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

export function wrapStyleAttribute(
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

	const styledTextRun = findBackgroundColorTextRunStyleAncestor(viewText, styleProperty);
	if (styledTextRun) {
		writer.updateAttributeElementAttributes(styledTextRun, {
			...Object.fromEntries(styledTextRun.getAttributes()),
			style: replaceStyleProperty(styledTextRun.getAttribute('style') ?? '', styleProperty, value),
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

function findBackgroundColorTextRunStyleAncestor(
	viewText: view.ViewText,
	styleProperty: string,
): view.AttributeElement | null {
	if (styleProperty !== 'background-color') return null;
	let parent = viewText.parent;

	while (parent instanceof view.AttributeElement && parent.parent && !isBaselineShiftContainer(parent)) {
		if (parent.name === 'code' || parent.name === 'a') return null;
		if (parent.name === 'span' && canCarryBackgroundColorForOwnTextRun(parent)) return parent;
		parent = parent.parent;
	}

	return null;
}

function canCarryBackgroundColorForOwnTextRun(element: view.AttributeElement): boolean {
	const style = element.getAttribute('style');
	if (!style) return false;
	const declarations = parseStyleDeclaration(style);
	if (declarations.has('background-color') || declarations.has('background')) return false;
	return declarations.has('font-size') || declarations.has('font-family');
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
		if (styleProperty === 'color' && hasBackgroundStyle(parent)) {
			break;
		}
		target = parent;
		parent = parent.parent;
	}

	return target;
}

function hasBackgroundStyle(element: view.AttributeElement): boolean {
	const style = element.getAttribute('style');
	return styleHasProperty(style, 'background-color') || styleHasProperty(style, 'background');
}

function isBaselineShiftContainer(element: view.AttributeElement): boolean {
	return element.name === 'sup' || element.name === 'sub';
}

export function unwrapStyleAttribute(
	viewText: view.ViewText,
	writer: view.DowncastWriter,
	styleProperty: string,
): void {
	const wrapper = findAttributeAncestorWithStyle(viewText, styleProperty);
	if (!wrapper) return;
	const range = writer.createRange(
		writer.createPositionAt(wrapper, 0),
		writer.createPositionAt(wrapper, wrapper.maxOffset),
	);
	writer.unwrap(range, wrapper);
}

export function applyInlineStyleAttributesToChildren(
	children: UpcastResult[],
	style: string,
	schema: model.Schema,
): UpcastResult[] {
	const declarations = parseStyleDeclaration(style);
	const attrs: Record<string, unknown> = {};

	const family = normalizeFontFamily(declarations.get('font-family'));
	const size = normalizeFontSize(declarations.get('font-size'));
	const color = normalizeCssColor(declarations.get('color'));
	const background = normalizeCssColor(declarations.get('background-color') ?? declarations.get('background'));

	if (family && schema.checkAttribute('$text', 'fontFamily')) attrs.fontFamily = family;
	if (size && schema.checkAttribute('$text', 'fontSize')) attrs.fontSize = size;
	if (color && schema.checkAttribute('$text', FONT_COLOR)) attrs[FONT_COLOR] = color;
	if (background && schema.checkAttribute('$text', FONT_BACKGROUND_COLOR)) attrs[FONT_BACKGROUND_COLOR] = background;
	applyKnownVisualStyleAttrs(declarations, schema, attrs);

	if (Object.keys(attrs).length === 0) return children;
	return applyAttributesToChildren(children, attrs);
}

export function applyAttributesToChildren(children: UpcastResult[], attrs: Record<string, unknown>): UpcastResult[] {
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
