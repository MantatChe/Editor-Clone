// SPDX-License-Identifier: MIT

import { view } from '@editor-clone/engine';
import type { AlignmentOutputMode, AlignmentValue } from './alignmentconfig.js';
import { normalizeAlignmentValue } from './alignmentconfig.js';

const ALIGN_CLASS_RE = /^ck-align-(left|right|center|justify)$/;

export function readAlignmentFromViewElement(element: view.ViewElement): AlignmentValue | null {
	const fromStyle = readAlignmentFromStyle(element.getAttribute('style'));
	if (fromStyle) return fromStyle;
	const className = element.getAttribute('class') ?? '';
	for (const token of className.split(/\s+/)) {
		const match = ALIGN_CLASS_RE.exec(token);
		if (match) return normalizeAlignmentValue(match[1]);
	}
	return null;
}

export function writeAlignmentToViewElement(
	writer: view.DowncastWriter,
	element: view.ViewElement,
	alignment: AlignmentValue | null,
	mode: AlignmentOutputMode,
): void {
	if (!alignment) {
		const className = removeAlignmentClass(element.getAttribute('class') ?? '');
		if (className) writer.setAttribute(element, 'class', className);
		else writer.removeAttribute(element, 'class');
		const style = removeListMarkerAlignmentStyle(removeTextAlignStyle(element.getAttribute('style') ?? ''));
		if (style) writer.setAttribute(element, 'style', style);
		else writer.removeAttribute(element, 'style');
		return;
	}
	if (mode === 'class') {
		writer.setAttribute(element, 'class', mergeAlignmentClass(element.getAttribute('class') ?? '', alignment));
		const style = isListItemElement(element)
			? mergeListMarkerAlignmentStyle(removeTextAlignStyle(element.getAttribute('style') ?? ''), alignment)
			: removeTextAlignStyle(element.getAttribute('style') ?? '');
		if (style) writer.setAttribute(element, 'style', style);
		else writer.removeAttribute(element, 'style');
		return;
	}
	const style = isListItemElement(element)
		? mergeTextAlignStyle(mergeListMarkerAlignmentStyle(element.getAttribute('style') ?? '', alignment), alignment)
		: mergeTextAlignStyle(element.getAttribute('style') ?? '', alignment);
	writer.setAttribute(element, 'style', style);
}

function readAlignmentFromStyle(style: string | undefined): AlignmentValue | null {
	if (!style) return null;
	const declarations = style.split(';');
	for (const declaration of declarations) {
		const [rawKey, rawValue] = declaration.split(':');
		if (!rawKey || rawValue === undefined) continue;
		if (rawKey.trim().toLowerCase() !== 'text-align') continue;
		return normalizeAlignmentValue(rawValue);
	}
	return null;
}

function mergeTextAlignStyle(style: string, alignment: AlignmentValue): string {
	const kept: string[] = [];
	for (const declaration of style.split(';')) {
		const trimmed = declaration.trim();
		if (!trimmed) continue;
		const [rawKey] = trimmed.split(':');
		if (rawKey?.trim().toLowerCase() === 'text-align') continue;
		kept.push(trimmed);
	}
	kept.push(`text-align:${alignment}`);
	return kept.join(';');
}

function removeTextAlignStyle(style: string): string {
	const kept: string[] = [];
	for (const declaration of style.split(';')) {
		const trimmed = declaration.trim();
		if (!trimmed) continue;
		const [rawKey] = trimmed.split(':');
		if (rawKey?.trim().toLowerCase() === 'text-align') continue;
		kept.push(trimmed);
	}
	return kept.join(';');
}

function mergeListMarkerAlignmentStyle(style: string, alignment: AlignmentValue): string {
	const kept = removeListMarkerAlignmentStyle(style);
	if (alignment === 'left') return kept;
	return appendStyleDeclaration(kept, 'list-style-position', 'inside');
}

function removeListMarkerAlignmentStyle(style: string): string {
	const kept: string[] = [];
	for (const declaration of style.split(';')) {
		const trimmed = declaration.trim();
		if (!trimmed) continue;
		const [rawKey] = trimmed.split(':');
		if (rawKey?.trim().toLowerCase() === 'list-style-position') continue;
		kept.push(trimmed);
	}
	return kept.join(';');
}

function appendStyleDeclaration(style: string, property: string, value: string): string {
	return [...style.split(';').map(part => part.trim()).filter(Boolean), `${property}: ${value}`].join(';');
}

function isListItemElement(element: view.ViewElement): boolean {
	return element.name === 'li';
}

function mergeAlignmentClass(className: string, alignment: AlignmentValue): string {
	const tokens = removeAlignmentClass(className)
		.split(/\s+/)
		.map(token => token.trim())
		.filter(Boolean);
	tokens.push(`ck-align-${alignment}`);
	return tokens.join(' ');
}

function removeAlignmentClass(className: string): string {
	const tokens = className
		.split(/\s+/)
		.map(token => token.trim())
		.filter(token => token && !ALIGN_CLASS_RE.test(token));
	return tokens.join(' ');
}
