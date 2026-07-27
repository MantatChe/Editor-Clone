// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';
import { normalizeListStyle, type ListStyleValue } from './liststyleconfig.js';

const OL_TYPE_MAP: Record<string, ListStyleValue> = {
	'1': 'decimal',
	a: 'lower-latin',
	A: 'upper-latin',
	i: 'lower-roman',
	I: 'upper-roman',
};

export function readListStyleFromViewElement(element: view.ViewElement): ListStyleValue | null {
	const fromStyle = readListStyleFromStyle(element.getAttribute('style'));
	if (fromStyle) return fromStyle;
	const type = element.getAttribute('type');
	if (type && element.name === 'ol') return OL_TYPE_MAP[type] ?? null;
	if (type && element.name === 'ul') return normalizeListStyle(type);
	return null;
}

export function writeListStyleToViewElement(
	writer: view.DowncastWriter,
	element: view.ViewElement,
	value: ListStyleValue | null,
): void {
	const style = value
		? mergeListStyle(element.getAttribute('style') ?? '', value)
		: removeListStyle(element.getAttribute('style') ?? '');
	if (style) writer.setAttribute(element, 'style', style);
	else writer.removeAttribute(element, 'style');
}

function readListStyleFromStyle(style: string | undefined): ListStyleValue | null {
	if (!style) return null;
	for (const declaration of style.split(';')) {
		const [rawKey, rawValue] = declaration.split(':');
		if (!rawKey || rawValue === undefined) continue;
		if (rawKey.trim().toLowerCase() !== 'list-style-type') continue;
		return normalizeListStyle(rawValue);
	}
	return null;
}

function mergeListStyle(style: string, value: ListStyleValue): string {
	const kept = keepNonListStyleDeclarations(style, { removeListStyleImage: true });
	kept.push('list-style-image:none');
	kept.push(`list-style-type:${value}`);
	return kept.join(';');
}

function removeListStyle(style: string): string {
	return keepNonListStyleDeclarations(style, { removeListStyleImage: 'none-only' }).join(';');
}

function keepNonListStyleDeclarations(
	style: string,
	options: { readonly removeListStyleImage?: true | 'none-only' } = {},
): string[] {
	const kept: string[] = [];
	for (const declaration of style.split(';')) {
		const trimmed = declaration.trim();
		if (!trimmed) continue;
		const [rawKey, ...rawValue] = trimmed.split(':');
		const key = rawKey?.trim().toLowerCase();
		if (key === 'list-style-type') continue;
		if (key === 'list-style-image' && shouldRemoveListStyleImage(rawValue.join(':'), options.removeListStyleImage)) {
			continue;
		}
		kept.push(trimmed);
	}
	return kept;
}

function shouldRemoveListStyleImage(value: string, mode?: true | 'none-only'): boolean {
	if (mode === true) return true;
	if (mode === 'none-only') return value.trim().toLowerCase() === 'none';
	return false;
}
