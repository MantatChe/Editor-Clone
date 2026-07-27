// SPDX-License-Identifier: MIT

import { model, view } from '@editor-clone/engine';
import {
	DECIMAL_LIST_STYLE,
	GREEK_NUMERIC_LIST_STYLE,
	LIST_REVERSED_ATTRIBUTE,
	LIST_START_ATTRIBUTE,
	LIST_STYLE_ATTRIBUTE,
	LOWER_LATIN_LIST_STYLE,
	LOWER_ROMAN_LIST_STYLE,
	UPPER_LATIN_LIST_STYLE,
	UPPER_ROMAN_LIST_STYLE,
	formatGreekNumeral,
	normalizeListReversed,
	normalizeListStart,
	normalizeListStyle,
} from '@editor-clone/list-properties';
import {
	LEGAL_LIST_CLASS,
	LEGAL_LIST_DATA_ATTRIBUTE,
	LEGAL_LIST_LEVEL_DATA_ATTRIBUTE,
	LEGAL_LIST_NUMBER_ATTRIBUTE,
} from './constants.js';

/** Annotates a downcast `<ol>` tree with stable legal-style numbers. */
export function writeLegalNumberingToViewList(
	writer: view.DowncastWriter,
	modelList: model.Element,
	viewList: view.ViewElement,
	enabled: boolean,
): void {
	if (!enabled) {
		clearLegalNumbering(writer, viewList, true);
		return;
	}
	const start = normalizeListStart(modelList.getAttribute(LIST_START_ATTRIBUTE));
	const reversed = normalizeListReversed(modelList.getAttribute(LIST_REVERSED_ATTRIBUTE));
	const style = normalizeListStyle(modelList.getAttribute(LIST_STYLE_ATTRIBUTE)) ?? DECIMAL_LIST_STYLE;
	annotateList(writer, viewList, [], { start, reversed, root: true, style });
}

function annotateList(
	writer: view.DowncastWriter,
	list: view.ViewElement,
	parentPath: number[],
	options: { start: number | null; reversed: boolean; root: boolean; style: string },
): void {
	if (list.name !== 'ol') return;
	if (options.root) {
		removeToken(writer, list, 'class', 'editor-legal-list-level');
		writer.removeAttribute(list, LEGAL_LIST_LEVEL_DATA_ATTRIBUTE);
	} else {
		removeToken(writer, list, 'class', LEGAL_LIST_CLASS);
		writer.removeAttribute(list, LEGAL_LIST_DATA_ATTRIBUTE);
		writer.removeAttribute(list, 'start');
		writer.removeAttribute(list, 'reversed');
	}
	addToken(writer, list, 'class', options.root ? LEGAL_LIST_CLASS : 'editor-legal-list-level');
	writer.setAttribute(list, options.root ? LEGAL_LIST_DATA_ATTRIBUTE : LEGAL_LIST_LEVEL_DATA_ATTRIBUTE, 'true');

	const items = getDirectListItems(list);
	let current = options.start ?? (options.reversed ? items.length : 1);
	for (const item of items) {
		const path = [...parentPath, current];
		writer.setAttribute(
			item,
			LEGAL_LIST_NUMBER_ATTRIBUTE,
			path.map(value => formatLegalNumber(value, options.style)).join('.'),
		);
		for (const child of item.getChildren()) {
			if (child instanceof view.ViewElement && child.name === 'ol') {
				annotateList(writer, child, path, {
					start: null,
					reversed: false,
					root: false,
					style: options.style,
				});
			}
		}
		current += options.reversed ? -1 : 1;
	}
}

/**
 * Formats one segment of a hierarchical list marker using the root list style.
 *
 * Unknown/custom counter styles fall back to decimal because their browser-side
 * `@counter-style` definitions are not available to the data downcast.
 */
export function formatLegalNumber(value: number, style: string): string {
	if (!Number.isSafeInteger(value) || value < 1) return String(value);
	switch (style) {
		case LOWER_ROMAN_LIST_STYLE:
			return formatRoman(value).toLowerCase();
		case UPPER_ROMAN_LIST_STYLE:
			return formatRoman(value);
		case LOWER_LATIN_LIST_STYLE:
			return formatLatin(value).toLowerCase();
		case UPPER_LATIN_LIST_STYLE:
			return formatLatin(value);
		case GREEK_NUMERIC_LIST_STYLE:
			return formatGreekNumeral(value) ?? String(value);
		case 'decimal-leading-zero':
			return value < 10 ? `0${value}` : String(value);
		default:
			return String(value);
	}
}

function formatRoman(value: number): string {
	const tokens = [
		[1000, 'M'],
		[900, 'CM'],
		[500, 'D'],
		[400, 'CD'],
		[100, 'C'],
		[90, 'XC'],
		[50, 'L'],
		[40, 'XL'],
		[10, 'X'],
		[9, 'IX'],
		[5, 'V'],
		[4, 'IV'],
		[1, 'I'],
	] as const;
	let remaining = value;
	let output = '';
	for (const [numericValue, token] of tokens) {
		while (remaining >= numericValue) {
			output += token;
			remaining -= numericValue;
		}
	}
	return output;
}

function formatLatin(value: number): string {
	let remaining = value;
	let output = '';
	while (remaining > 0) {
		remaining -= 1;
		output = String.fromCharCode(65 + (remaining % 26)) + output;
		remaining = Math.floor(remaining / 26);
	}
	return output;
}

function clearLegalNumbering(writer: view.DowncastWriter, list: view.ViewElement, root: boolean): void {
	if (list.name === 'ol') {
		removeToken(writer, list, 'class', root ? LEGAL_LIST_CLASS : 'editor-legal-list-level');
		writer.removeAttribute(list, root ? LEGAL_LIST_DATA_ATTRIBUTE : LEGAL_LIST_LEVEL_DATA_ATTRIBUTE);
	}
	for (const child of list.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === 'li') writer.removeAttribute(child, LEGAL_LIST_NUMBER_ATTRIBUTE);
		clearLegalNumbering(writer, child, false);
	}
}

function getDirectListItems(list: view.ViewElement): view.ViewElement[] {
	const items: view.ViewElement[] = [];
	for (const child of list.getChildren()) {
		if (child instanceof view.ViewElement && child.name === 'li') items.push(child);
	}
	return items;
}

function addToken(writer: view.DowncastWriter, element: view.ViewElement, key: string, token: string): void {
	const tokens = new Set((element.getAttribute(key) ?? '').split(/\s+/).filter(Boolean));
	tokens.add(token);
	writer.setAttribute(element, key, [...tokens].join(' '));
}

function removeToken(writer: view.DowncastWriter, element: view.ViewElement, key: string, token: string): void {
	const tokens = (element.getAttribute(key) ?? '')
		.split(/\s+/)
		.filter(Boolean)
		.filter(item => item !== token);
	if (tokens.length > 0) writer.setAttribute(element, key, tokens.join(' '));
	else writer.removeAttribute(element, key);
}
