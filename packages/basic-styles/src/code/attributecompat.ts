// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

export const CODE_ATTRIBUTE = 'code';

export const CODE_EXCLUSIVE_ATTRIBUTES = [
	'bold',
	'italic',
	'underline',
	'strikethrough',
	'subscript',
	'superscript',
	'fontFamily',
	'fontSize',
	'fontBackgroundColor',
	'highlight',
] as const;

export type CodeExclusiveAttribute = (typeof CODE_EXCLUSIVE_ATTRIBUTES)[number];

export function isCodeText(text: model.Text): boolean {
	return text.getAttribute(CODE_ATTRIBUTE) === true;
}

export function textAtCollapsedPosition(position: model.Position | null): model.Text | null {
	if (!position) return null;
	if (position.textNode instanceof model.Text) return position.textNode;
	if (position.nodeBefore instanceof model.Text) return position.nodeBefore;
	if (position.nodeAfter instanceof model.Text) return position.nodeAfter;
	return null;
}

/**
 * Reads a boolean mark at a collapsed caret without losing the active side of
 * an inline boundary. An explicit pending value wins; otherwise either
 * adjacent text run may make the mark active.
 */
export function collapsedSelectionHasAttribute(selection: model.Selection, attributeName: string): boolean {
	const explicit = selection.getAttribute(attributeName);
	if (explicit !== undefined) return explicit === true;
	const position = selection.getFirstPosition();
	if (!position) return false;
	if (position.textNode instanceof model.Text) {
		return position.textNode.getAttribute(attributeName) === true;
	}
	return (
		(position.nodeBefore instanceof model.Text && position.nodeBefore.getAttribute(attributeName) === true) ||
		(position.nodeAfter instanceof model.Text && position.nodeAfter.getAttribute(attributeName) === true)
	);
}

export function collapsedSelectionIsInCode(selection: model.Selection): boolean {
	if (!selection.isCollapsed) return false;
	const explicit = selection.getAttribute(CODE_ATTRIBUTE);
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

export function getNonCodeTextRangesWithoutTrailingWhitespace(selection: model.Selection): model.Range[] {
	return trimTrailingWhitespaceRanges(
		[...selection.getRanges()].flatMap(range => getTextRanges(range).filter(entry => !isCodeText(entry.text))),
	);
}

export function selectionHasNonCodeText(selection: model.Selection): boolean {
	for (const range of selection.getRanges()) {
		for (const entry of getTextRanges(range)) {
			if (!isCodeText(entry.text)) return true;
		}
	}
	return false;
}

export function selectionHasAttributeOnAllNonCodeText(selection: model.Selection, attributeName: string): boolean {
	let sawText = false;
	for (const range of selection.getRanges()) {
		for (const entry of getTextRanges(range)) {
			if (isCodeText(entry.text)) continue;
			sawText = true;
			if (!entry.text.hasAttribute(attributeName)) return false;
		}
	}
	return sawText;
}

export function selectionHasAttributeOnAllNonCodeTextWithoutTrailingWhitespace(
	selection: model.Selection,
	attributeName: string,
): boolean {
	let sawText = false;
	for (const entry of trimTrailingWhitespaceRanges(
		[...selection.getRanges()].flatMap(range => getTextRanges(range).filter(entry => !isCodeText(entry.text))),
	)) {
		sawText = true;
		for (const textEntry of getTextRanges(entry)) {
			if (!textEntry.text.hasAttribute(attributeName)) return false;
		}
	}
	return sawText;
}

export function removeExclusiveCodeAttributesFromSelection(writer: model.Writer): void {
	for (const attributeName of CODE_EXCLUSIVE_ATTRIBUTES) {
		writer.removeSelectionAttribute(attributeName);
	}
}

function trimTrailingWhitespaceRanges(entries: Array<{ text: model.Text; range: model.Range }>): model.Range[] {
	if (!entries.some(entry => /\S/u.test(selectedText(entry)))) {
		return entries.map(entry => entry.range);
	}

	const out: model.Range[] = [];
	let trimming = true;

	for (let i = entries.length - 1; i >= 0; i--) {
		const entry = entries[i]!;
		let range = entry.range;
		if (trimming) {
			const selected = selectedText(entry);
			const trailingWhitespace = selected.match(/\s+$/u)?.[0] ?? '';
			if (!trailingWhitespace) {
				trimming = false;
			} else if (trailingWhitespace.includes('\u00a0')) {
				trimming = false;
			} else if (trailingWhitespace.length === selected.length) {
				continue;
			} else {
				range = new model.Range(range.start, range.end.getShiftedBy(-trailingWhitespace.length));
				trimming = false;
			}
		}
		out.unshift(range);
	}

	return out;
}

function selectedText(entry: { text: model.Text; range: model.Range }): string {
	const textStart = entry.text.startOffset ?? 0;
	const start = Math.max(0, entry.range.start.offset - textStart);
	const end = Math.max(start, entry.range.end.offset - textStart);
	return entry.text.data.slice(start, end);
}
