// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

export interface FindOptions {
	readonly query: string;
	readonly matchCase?: boolean;
	readonly wholeWord?: boolean;
	readonly useRegex?: boolean;
}

export interface FindMatch {
	readonly range: model.Range;
}

interface CharPosition {
	readonly start: model.Position;
	readonly end: model.Position;
}

interface TextIndex {
	readonly chars: readonly CharPosition[];
	readonly text: string;
}

const PRESERVED_HTML_OBJECT_MODEL = 'htmlObject';
const PRESERVED_HTML_CONTENT_ATTRIBUTE = 'htmlContent';

function escapeRegex(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildSearchPattern(options: FindOptions): RegExp | null {
	const query = options.query;
	if (!query) return null;

	const flags = `g${options.matchCase ? '' : 'i'}${options.wholeWord && !options.useRegex ? 'u' : ''}`;

	if (options.useRegex) {
		try {
			return new RegExp(query, flags);
		} catch {
			return null;
		}
	}

	let source = escapeRegex(query);
	if (options.wholeWord) {
		source = `${needsLeadingWordBoundary(query) ? '(?<![\\p{L}\\p{N}_])' : ''}${source}${needsTrailingWordBoundary(query) ? '(?![\\p{L}\\p{N}_])' : ''}`;
	}
	return new RegExp(source, flags);
}

function needsLeadingWordBoundary(query: string): boolean {
	const first = query[0];
	return first !== undefined && isUnicodeWordCharacter(first);
}

function needsTrailingWordBoundary(query: string): boolean {
	const last = query.at(-1);
	return last !== undefined && isUnicodeWordCharacter(last);
}

function isUnicodeWordCharacter(character: string): boolean {
	return /[\p{L}\p{N}_]/u.test(character);
}

function buildTextIndex(root: model.Element): TextIndex {
	const chars: CharPosition[] = [];
	let text = '';
	const schema = root.document?.schema ?? null;

	if (!schema) {
		for (const step of model.Range.createIn(root).getWalker({ singleCharacters: true })) {
			if (step.type !== 'text') continue;
			chars.push({ start: step.previousPosition, end: step.nextPosition });
			text += step.item.data;
		}
		return { chars, text };
	}

	const appendText = (node: model.Text) => {
		const parent = node.parent;
		if (!parent) return;
		const startOffset = node.startOffset ?? 0;
		for (let i = 0; i < node.data.length; i++) {
			chars.push({
				start: model.Position.fromParentAndOffset(parent, startOffset + i),
				end: model.Position.fromParentAndOffset(parent, startOffset + i + 1),
			});
			text += node.data[i]!;
		}
	};

	const appendInlinePlaceholder = (node: model.Element) => {
		const parent = node.parent;
		if (!parent) return;
		const startOffset = node.startOffset ?? 0;
		chars.push({
			start: model.Position.fromParentAndOffset(parent, startOffset),
			end: model.Position.fromParentAndOffset(parent, startOffset + node.offsetSize),
		});
		text += '\n';
	};

	const visit = (element: model.Element) => {
		for (const child of element.getChildren()) {
			if (child instanceof model.Text) {
				appendText(child);
				continue;
			}
			if (!(child instanceof model.Element)) continue;
			if (schema.isInline(child) && schema.isObject(child)) {
				appendInlinePlaceholder(child);
				continue;
			}
			visit(child);
		}
	};

	visit(root);
	return { chars, text };
}

function rangeFromCharSpan(chars: readonly CharPosition[], startIndex: number, length: number): model.Range | null {
	if (length <= 0 || startIndex < 0 || startIndex + length > chars.length) return null;
	return new model.Range(chars[startIndex]!.start, chars[startIndex + length - 1]!.end);
}

/** Scan editable text nodes in `root`; ignores attribute values. */
export function findTextMatches(root: model.Element, options: FindOptions): FindMatch[] {
	const pattern = buildSearchPattern(options);
	if (!pattern) return [];

	const { chars, text } = buildTextIndex(root);
	if (!text) return [];

	const matches: FindMatch[] = [];
	for (const match of text.matchAll(pattern)) {
		const startIndex = match.index ?? -1;
		if (startIndex < 0) continue;
		const range = rangeFromCharSpan(chars, startIndex, match[0].length);
		if (range) matches.push({ range });
	}

	return matches;
}

export function replaceRangeText(writer: model.Writer, range: model.Range, replacement: string): void {
	writer.remove(range);
	writer.insertText(replacement, range.start);
}

export function hasPreservedHtmlTextMatches(root: model.Element, options: FindOptions): boolean {
	for (const element of getPreservedHtmlObjects(root)) {
		const html = element.getAttribute(PRESERVED_HTML_CONTENT_ATTRIBUTE);
		if (typeof html !== 'string') continue;
		if (serializedHtmlTextHasMatch(html, options)) return true;
	}
	return false;
}

export function replacePreservedHtmlText(
	writer: model.Writer,
	root: model.Element,
	options: FindOptions,
	replacement: string,
): number {
	let changed = 0;
	for (const element of getPreservedHtmlObjects(root)) {
		const html = element.getAttribute(PRESERVED_HTML_CONTENT_ATTRIBUTE);
		if (typeof html !== 'string') continue;
		const next = replaceSerializedHtmlText(html, options, replacement);
		if (next === null || next === html) continue;
		writer.setAttribute(PRESERVED_HTML_CONTENT_ATTRIBUTE, next, element);
		changed++;
	}
	return changed;
}

function getPreservedHtmlObjects(root: model.Element): model.Element[] {
	const out: model.Element[] = [];
	const visit = (element: model.Element) => {
		for (const child of element.getChildren()) {
			if (!(child instanceof model.Element)) continue;
			if (
				child.name === PRESERVED_HTML_OBJECT_MODEL &&
				typeof child.getAttribute(PRESERVED_HTML_CONTENT_ATTRIBUTE) === 'string'
			) {
				out.push(child);
				continue;
			}
			visit(child);
		}
	};
	visit(root);
	return out;
}

function serializedHtmlTextHasMatch(html: string, options: FindOptions): boolean {
	const pattern = buildSearchPattern(options);
	if (!pattern) return false;
	let matched = false;
	walkSerializedHtmlText(html, text => {
		pattern.lastIndex = 0;
		if (pattern.test(text)) matched = true;
		return text;
	});
	return matched;
}

function replaceSerializedHtmlText(html: string, options: FindOptions, replacement: string): string | null {
	const pattern = buildSearchPattern(options);
	if (!pattern) return null;
	let changed = false;
	return walkSerializedHtmlText(html, text => {
		pattern.lastIndex = 0;
		const next = text.replace(pattern, () => replacement);
		if (next !== text) changed = true;
		return next;
	}, () => changed);
}

function walkSerializedHtmlText(
	html: string,
	replaceText: (text: string) => string,
	shouldReturn: () => boolean = () => true,
): string | null {
	if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
	const template = document.createElement('template');
	template.innerHTML = html;

	const visit = (node: Node): void => {
		if (node.nodeType === 3) {
			node.textContent = replaceText(node.textContent ?? '');
			return;
		}
		if (node.nodeType !== 1 && node.nodeType !== 11) return;
		if (node.nodeType === 1 && /^(script|style|textarea)$/i.test((node as Element).tagName)) return;
		for (const child of [...node.childNodes]) visit(child);
	};

	visit(template.content);
	return shouldReturn() ? template.innerHTML : null;
}
