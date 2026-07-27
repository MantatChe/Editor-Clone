// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';
import { normalizeLineHeightStyleValue } from './lineheightconfig.js';

export function readLineHeightFromViewElement(element: view.ViewElement): string | null {
	const style = element.getAttribute('style');
	if (!style) return null;
	for (const declaration of style.split(';')) {
		const [rawKey, rawValue] = declaration.split(':');
		if (!rawKey || rawValue === undefined) continue;
		if (rawKey.trim().toLowerCase() !== 'line-height') continue;
		return normalizeLineHeightStyleValue(rawValue);
	}
	return null;
}

export function writeLineHeightToViewElement(
	writer: view.DowncastWriter,
	element: view.ViewElement,
	value: string | null,
): void {
	const style = value
		? mergeLineHeightStyle(element.getAttribute('style') ?? '', value)
		: removeLineHeightStyle(element.getAttribute('style') ?? '');
	if (style) writer.setAttribute(element, 'style', style);
	else writer.removeAttribute(element, 'style');
}

function mergeLineHeightStyle(style: string, lineHeight: string): string {
	const kept = keepNonLineHeightDeclarations(style);
	kept.push(`line-height:${lineHeight}`);
	return kept.join(';');
}

function removeLineHeightStyle(style: string): string {
	return keepNonLineHeightDeclarations(style).join(';');
}

function keepNonLineHeightDeclarations(style: string): string[] {
	const kept: string[] = [];
	for (const declaration of style.split(';')) {
		const trimmed = declaration.trim();
		if (!trimmed) continue;
		const [rawKey] = trimmed.split(':');
		if (rawKey?.trim().toLowerCase() === 'line-height') continue;
		kept.push(trimmed);
	}
	return kept;
}
