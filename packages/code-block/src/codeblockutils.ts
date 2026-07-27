// SPDX-License-Identifier: MIT

import { model, view } from '@editor-clone/engine';
import { CODE_BLOCK_INDENT, CODE_BLOCK_MODEL } from './constants.js';

export function findCodeBlockAtPosition(position: model.Position | null | undefined): model.Element | null {
	if (!position) return null;
	let current: model.Element | model.DocumentFragment | null;
	try {
		current = position.parent;
	} catch {
		return null;
	}
	while (current) {
		if (current instanceof model.Element && current.name === CODE_BLOCK_MODEL) return current;
		current = current.parent ?? null;
	}
	return null;
}

export function collectModelText(element: model.Element): string {
	let out = '';
	for (const child of element.getChildren()) {
		if (child instanceof model.Text) out += child.data;
	}
	return out;
}

export function collectViewText(node: view.ViewElement | view.ViewText): string {
	if (node instanceof view.ViewText) return node.data;
	let out = '';
	for (const child of node.getChildren()) {
		if (child instanceof view.ViewText) out += child.data;
		else if (child instanceof view.ViewElement) out += serializeViewElementAsLiteralText(child);
	}
	return out;
}

const VOID_HTML_ELEMENTS = new Set([
	'area',
	'base',
	'br',
	'col',
	'embed',
	'hr',
	'img',
	'input',
	'link',
	'meta',
	'param',
	'source',
	'track',
	'wbr',
]);

function serializeViewElementAsLiteralText(element: view.ViewElement): string {
	const attrs = [...element.getAttributeKeys()]
		.map(key => {
			const value = element.getAttribute(key);
			return value === undefined || value === null
				? ''
				: ` ${key}="${escapeLiteralAttribute(String(value))}"`;
		})
		.join('');
	const children = collectViewText(element);
	if (VOID_HTML_ELEMENTS.has(element.name.toLowerCase())) return `<${element.name}${attrs}>`;
	return `<${element.name}${attrs}>${children}</${element.name}>`;
}

function escapeLiteralAttribute(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/"/g, '&quot;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

export function findDescendantElement(element: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of element.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === name) return child;
		const found = findDescendantElement(child, name);
		if (found) return found;
	}
	return null;
}

export function replaceCodeBlockText(
	writer: model.Writer,
	block: model.Element,
	text: string,
	selectionOffset: number,
): void {
	if (block.maxOffset > 0) {
		writer.remove(writer.createRangeIn(block));
	}
	if (text.length > 0) {
		writer.insertText(text, {}, block, 0);
	}
	writer.setSelection(writer.createPositionAt(block, clamp(selectionOffset, 0, text.length)));
}

export interface CodeBlockSelectionOffsets {
	readonly block: model.Element;
	readonly start: number;
	readonly end: number;
}

export function getCodeBlockSelectionOffsets(selection: model.Selection): CodeBlockSelectionOffsets | null {
	const first = selection.getFirstPosition();
	const last = selection.getLastPosition() ?? first;
	if (!first || !last) return null;
	const startBlock = findCodeBlockAtPosition(first);
	const endBlock = findCodeBlockAtPosition(last);
	if (!startBlock || startBlock !== endBlock) return null;
	const start = Math.min(first.offset, last.offset);
	const end = Math.max(first.offset, last.offset);
	return {
		block: startBlock,
		start: clamp(start, 0, startBlock.maxOffset),
		end: clamp(end, 0, startBlock.maxOffset),
	};
}

export function insertTextIntoCodeBlock(
	writer: model.Writer,
	selection: model.Selection,
	insertedText: string,
): boolean {
	const offsets = getCodeBlockSelectionOffsets(selection);
	if (!offsets) return false;
	const text = collectModelText(offsets.block);
	const next = text.slice(0, offsets.start) + insertedText + text.slice(offsets.end);
	replaceCodeBlockText(writer, offsets.block, next, offsets.start + insertedText.length);
	return true;
}

export function indentCodeBlockSelection(writer: model.Writer, selection: model.Selection): boolean {
	const offsets = getCodeBlockSelectionOffsets(selection);
	if (!offsets) return false;
	const text = collectModelText(offsets.block);

	if (offsets.start === offsets.end) {
		const next = text.slice(0, offsets.start) + CODE_BLOCK_INDENT + text.slice(offsets.end);
		replaceCodeBlockText(writer, offsets.block, next, offsets.start + CODE_BLOCK_INDENT.length);
		return true;
	}

	const range = affectedLineRange(text, offsets.start, offsets.end);
	let next = '';
	let cursor = 0;
	let startShift = 0;
	let endShift = 0;
	for (const lineStart of range.lineStarts) {
		next += text.slice(cursor, lineStart) + CODE_BLOCK_INDENT;
		cursor = lineStart;
		if (lineStart <= offsets.start) startShift += CODE_BLOCK_INDENT.length;
		if (lineStart < offsets.end) endShift += CODE_BLOCK_INDENT.length;
	}
	next += text.slice(cursor);
	replaceCodeBlockText(writer, offsets.block, next, offsets.end + endShift);
	if (!selection.isCollapsed) {
		writer.setSelection(
			writer.createRange(
				writer.createPositionAt(offsets.block, offsets.start + startShift),
				writer.createPositionAt(offsets.block, offsets.end + endShift),
			),
		);
	}
	return true;
}

export function dedentCodeBlockSelection(writer: model.Writer, selection: model.Selection): boolean {
	const offsets = getCodeBlockSelectionOffsets(selection);
	if (!offsets) return false;
	const text = collectModelText(offsets.block);
	const range = affectedLineRange(text, offsets.start, offsets.end);
	const removals: Array<{ start: number; end: number }> = [];

	for (const lineStart of range.lineStarts) {
		const removalEnd = dedentEnd(text, lineStart);
		if (removalEnd > lineStart) removals.push({ start: lineStart, end: removalEnd });
	}

	if (removals.length === 0) return true;

	let next = '';
	let cursor = 0;
	let start = offsets.start;
	let end = offsets.end;
	for (const removal of removals) {
		next += text.slice(cursor, removal.start);
		cursor = removal.end;
		const removed = removal.end - removal.start;
		start = adjustOffsetForRemoval(start, removal.start, removal.end, removed);
		end = adjustOffsetForRemoval(end, removal.start, removal.end, removed);
	}
	next += text.slice(cursor);

	replaceCodeBlockText(writer, offsets.block, next, selection.isCollapsed ? start : end);
	if (!selection.isCollapsed) {
		writer.setSelection(
			writer.createRange(
				writer.createPositionAt(offsets.block, start),
				writer.createPositionAt(offsets.block, end),
			),
		);
	}
	return true;
}

export function codeBlockTextFromBlock(block: model.Element): string {
	let out = '';
	for (const step of model.Range.createIn(block).getWalker()) {
		if (step.type === 'text') {
			out += step.item.data;
		}
	}
	return out;
}

function affectedLineRange(text: string, start: number, end: number): { lineStarts: number[] } {
	const firstLineStart = lineStartAt(text, start);
	const effectiveEnd = end > start && end <= text.length && text[end - 1] === '\n' ? end - 1 : end;
	const lastLineStart = lineStartAt(text, Math.max(firstLineStart, effectiveEnd));
	const lineStarts: number[] = [];
	let pos = firstLineStart;
	while (pos <= lastLineStart) {
		lineStarts.push(pos);
		const nextBreak = text.indexOf('\n', pos);
		if (nextBreak === -1) break;
		pos = nextBreak + 1;
	}
	return { lineStarts };
}

function lineStartAt(text: string, offset: number): number {
	const before = text.lastIndexOf('\n', Math.max(0, offset - 1));
	return before === -1 ? 0 : before + 1;
}

function dedentEnd(text: string, lineStart: number): number {
	if (text[lineStart] === '\t') return lineStart + 1;
	let count = 0;
	while (count < CODE_BLOCK_INDENT.length && text[lineStart + count] === ' ') count += 1;
	return lineStart + count;
}

function adjustOffsetForRemoval(offset: number, start: number, end: number, removed: number): number {
	if (offset <= start) return offset;
	if (offset <= end) return start;
	return offset - removed;
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}
