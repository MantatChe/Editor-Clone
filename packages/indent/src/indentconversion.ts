// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';
import type { IndentConfig } from './indentconfig.js';
import { indentCssValue, indentLevelFromCssValue, normalizeIndentLevel } from './indentconfig.js';

export function readIndentFromViewElement(element: view.ViewElement, config: IndentConfig): number | null {
	const style = element.getAttribute('style');
	if (!style) return null;
	for (const declaration of style.split(';')) {
		const [rawKey, rawValue] = declaration.split(':');
		if (!rawKey || rawValue === undefined) continue;
		if (rawKey.trim().toLowerCase() !== 'margin-left') continue;
		const level = indentLevelFromCssValue(rawValue, config);
		return level > 0 ? level : null;
	}
	return null;
}

export function writeIndentToViewElement(
	writer: view.DowncastWriter,
	element: view.ViewElement,
	level: unknown,
	config: IndentConfig,
): void {
	const normalized = normalizeIndentLevel(level, config);
	const style =
		normalized > 0
			? mergeMarginLeftStyle(element.getAttribute('style') ?? '', indentCssValue(normalized, config))
			: removeMarginLeftStyle(element.getAttribute('style') ?? '');
	if (style) writer.setAttribute(element, 'style', style);
	else writer.removeAttribute(element, 'style');
}

function mergeMarginLeftStyle(style: string, marginLeft: string): string {
	const kept = keepNonMarginLeftDeclarations(style);
	kept.push(`margin-left:${marginLeft}`);
	return kept.join(';');
}

function removeMarginLeftStyle(style: string): string {
	return keepNonMarginLeftDeclarations(style).join(';');
}

function keepNonMarginLeftDeclarations(style: string): string[] {
	const kept: string[] = [];
	for (const declaration of style.split(';')) {
		const trimmed = declaration.trim();
		if (!trimmed) continue;
		const [rawKey] = trimmed.split(':');
		if (rawKey?.trim().toLowerCase() === 'margin-left') continue;
		kept.push(trimmed);
	}
	return kept;
}
