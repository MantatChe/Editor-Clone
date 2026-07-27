// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import { deleteSelectionContent } from './deleteutils.js';

const BOUNDARY_SPLICE_TEXT_LENGTH_THRESHOLD = 128;

/**
 * Collect inline attributes for the next insertion from the current selection.
 *
 * Collapsed selections inherit pending selection attributes (e.g. bold).
 * Range selections clear non-collapsed content first, then inherit from the
 * insertion position.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 */
/** Last collapsed position inside a block's text content, if any. */
export function findLastTextPosition(block: model.Element): model.Position | null {
	const start = model.Position.fromParentAndOffset(block, 0);
	const end = model.Position.fromParentAndOffset(block, block.maxOffset);
	const range = new model.Range(start, end);
	let last: model.Position | null = null;
	for (const step of range.getWalker()) {
		if (step.type === 'text') {
			last = step.nextPosition;
		}
	}
	return last;
}

export interface InsertionAttributeOptions {
	/** IME commit / replacement: inherit inline attrs from the run before the caret. */
	readonly inheritTrailing?: boolean;
	/** Plain `insertText`: only explicit selection attributes, never adjacent runs. */
	readonly plainInsert?: boolean;
	/** When set, suppresses inheriting a terminal formatted run for whitespace-only inserts. */
	readonly insertText?: string;
}

export function getInsertionAttributes(
	selection: model.Selection,
	options: InsertionAttributeOptions = {},
	schema?: model.Schema,
): Record<string, unknown> {
	const attrs: Record<string, unknown> = {};
	if (selection.isCollapsed) {
		for (const [key, value] of selection.getAttributes()) {
			attrs[key] = value;
		}
	}

	const position = selection.getFirstPosition();
	if (!position) return attrs;
	collectEmptyBlockFormattingAttributes(position, attrs, schema);
	if (Object.keys(attrs).length > 0 && !options.plainInsert) return attrs;

	if (options.plainInsert) {
		// Pending selection attributes (toolbar Bold) take precedence. When the
		// caret sits inside a formatted run, keep typing in that run's style.
		if (position?.textNode instanceof model.Text) {
			const textStart = position.textNode.startOffset ?? 0;
			const atTextEnd = position.offset - textStart === position.textNode.data.length;
			if (atTextEnd && hasTrailingCollapsibleWhitespace(position.textNode.data)) {
				return attrs;
			}
			for (const [key, value] of position.textNode.getAttributes()) {
				if (!(key in attrs)) {
					attrs[key] = value;
				}
			}
			return attrs;
		}
		// Junction caret between a formatted text run and a plain suffix (e.g.
		// continuing a bold replacement before trailing punctuation). Do not
		// inherit when the caret sits after the last text node in the block.
		if (position?.nodeBefore instanceof model.Text && position.nodeAfter instanceof model.Text) {
			collectBoundaryFormattingAttributes(position.nodeBefore, attrs, schema);
		}
		// Caret at the end of a block after a formatted text run (view maps the
		// end of `<strong>bold</strong>` to the paragraph offset after the run).
		if (
			!isCollapsibleWhitespaceOnly(options.insertText) &&
			position?.nodeBefore instanceof model.Text &&
			!(position.nodeAfter instanceof model.Text) &&
			shouldContinueTerminalFormattedRun(position, position.nodeBefore)
		) {
			collectBoundaryFormattingAttributes(position.nodeBefore, attrs, schema);
		}
		// Caret after a formatted inline wrapper (e.g. `<strong>bold</strong>|`)
		// should continue the run unless its last character is collapsible space.
		if (
			!isCollapsibleWhitespaceOnly(options.insertText) &&
			position &&
			!position.textNode &&
			position.nodeBefore instanceof model.Element
		) {
			const lastText = findLastTextInElement(position.nodeBefore);
			const afterElement = (position.nodeBefore.startOffset ?? 0) + position.nodeBefore.offsetSize;
			if (
				lastText &&
				afterElement === position.offset &&
				shouldContinueTerminalFormattedRun(position, lastText)
			) {
				collectBoundaryFormattingAttributes(lastText, attrs, schema);
			}
		}
		// Paragraph-boundary caret immediately before preserved trailing
		// whitespace in a formatted run (pre-wrap maps here, not into $text).
		if (position && !position.textNode && position.parent instanceof model.Element) {
			for (const child of position.parent.getChildren()) {
				if (!(child instanceof model.Text)) continue;
				const start = child.startOffset ?? 0;
				if (
					position.offset === start + child.data.length - 1 &&
					hasTrailingCollapsibleWhitespace(child.data)
				) {
					collectBoundaryFormattingAttributes(child, attrs, schema);
					return attrs;
				}
			}
		}
		return attrs;
	}

	if (position.textNode instanceof model.Text) {
		for (const [key, value] of position.textNode.getAttributes()) {
			attrs[key] = value;
		}
		return attrs;
	}

	if (options.inheritTrailing && position.nodeBefore instanceof model.Text) {
		for (const [key, value] of position.nodeBefore.getAttributes()) {
			attrs[key] = value;
		}
	}

	return attrs;
}

function collectEmptyBlockFormattingAttributes(
	position: model.Position,
	attrs: Record<string, unknown>,
	schema: model.Schema | undefined,
): void {
	if (!schema) return;
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return;
	if (!schema.isBlock(parent) || parent.maxOffset !== 0) return;
	for (const [key, value] of parent.getAttributes()) {
		if (key in attrs) continue;
		if (!schema.isFormattingAttribute(key)) continue;
		if (!schema.checkAttribute('$text', key)) continue;
		attrs[key] = value;
	}
}

/** Inline attrs from a non-collapsed selection (used before range delete + insertText). */
export function collectReplacementAttributes(selection: model.Selection): Record<string, unknown> {
	let attrs: Record<string, unknown> | null = null;
	let sawText = false;

	for (const range of selection.getRanges()) {
		for (const step of range.getWalker()) {
			if (step.type !== 'text') continue;
			const textNode =
				'textNode' in step.item && step.item.textNode instanceof model.Text
					? step.item.textNode
					: step.item instanceof model.Text
						? step.item
						: null;
			if (!textNode) continue;
			sawText = true;
			const textAttrs = Object.fromEntries(textNode.getAttributes());
			if (attrs === null) {
				attrs = { ...textAttrs };
				continue;
			}
			for (const [key, value] of Object.entries(attrs)) {
				if (textAttrs[key] !== value) {
					delete attrs[key];
				}
			}
		}
	}

	return sawText && attrs ? attrs : {};
}

function collectReplacementBlockFormattingAttributes(
	selection: model.Selection,
	schema: model.Schema,
): Record<string, unknown> {
	let attrs: Record<string, unknown> | null = null;
	let sawBlock = false;

	for (const range of selection.getRanges()) {
		for (const block of getFullySelectedBlocks(range, schema)) {
			sawBlock = true;

			const blockAttrs: Record<string, unknown> = {};
			for (const [key, value] of block.getAttributes()) {
				if (!schema.isFormattingAttribute(key)) continue;
				if (!schema.checkAttribute('$text', key)) continue;
				blockAttrs[key] = value;
			}

			if (attrs === null) {
				attrs = { ...blockAttrs };
				continue;
			}

			for (const [key, value] of Object.entries(attrs)) {
				if (blockAttrs[key] !== value) {
					delete attrs[key];
				}
			}
		}
	}

	return sawBlock && attrs ? attrs : {};
}

function getFullySelectedBlocks(range: model.Range, schema: model.Schema): model.Element[] {
	const directBlock = getSingleFullySelectedBlock(range, schema);
	if (directBlock) return [directBlock];

	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();
	for (const step of range.getWalker()) {
		if (step.type !== 'elementStart') continue;
		const block = step.item;
		if (!schema.isBlock(block)) continue;
		if (seen.has(block)) continue;
		if (!range.containsRange(model.Range.createIn(block))) continue;
		seen.add(block);
		blocks.push(block);
	}
	return blocks;
}

function getSingleFullySelectedBlock(range: model.Range, schema: model.Schema): model.Element | null {
	const startParent = range.start.parent;
	const endParent = range.end.parent;
	if (!(startParent instanceof model.Element) || startParent !== endParent) return null;
	if (!schema.isBlock(startParent)) return null;
	if (range.start.offset !== 0 || range.end.offset !== startParent.maxOffset) return null;
	return startParent;
}

/**
 * Insert text at the model selection, replacing any non-collapsed range.
 *
 * If the selection happens to land somewhere that cannot legally hold `$text`
 * (notably a `RootElement` after a corrupted backspace), the insertion is
 * redirected into an adjacent paragraph — or a brand-new one — so the schema
 * invariant `$root → $block` is preserved.
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-p-element
 */
export function insertTextAtSelection(
	writer: model.Writer,
	selection: model.Selection,
	text: string,
	attributes?: Record<string, unknown>,
	attributeOptions?: InsertionAttributeOptions,
): void {
	if (!text) return;

	const schema = writer.model.schema;

	if (tryFastPlainCollapsedInsert(writer, selection, schema, text, attributes, attributeOptions)) {
		return;
	}

	const selectedElement = findSelectedObject(selection, schema);
	const replacingRange = !selection.isCollapsed || selectedElement !== null;
	const replacementAttrs = replacingRange ? collectReplacementAttributes(selection) : null;
	const replacementBlockAttrs = replacingRange
		? collectReplacementBlockFormattingAttributes(selection, schema)
		: null;
	const replacingSelectedObject = selectedElement instanceof model.Element && schema.isObject(selectedElement);
	let attrs = attributes;
	if (attrs === undefined) {
		const insertionAttrs = replacingSelectedObject
			? {}
			: getInsertionAttributes(selection, {
					...attributeOptions,
					insertText: text,
				}, schema);
		const mergeableReplacementAttrs =
			attributeOptions?.plainInsert === true && replacementAttrs
				? {
						...filterPlainReplacementAttributes(replacementAttrs, schema),
						...(replacementBlockAttrs ?? {}),
					}
				: {
						...(replacementBlockAttrs ?? {}),
						...(replacementAttrs ?? {}),
					};
		if (
			replacingRange &&
			mergeableReplacementAttrs &&
			Object.keys(mergeableReplacementAttrs).length > 0
		) {
			attrs = { ...mergeableReplacementAttrs, ...insertionAttrs };
		} else {
			attrs = insertionAttrs;
		}
	}

	if (selectedElement instanceof model.Element) {
		const insertPosition = writer.createPositionBefore(selectedElement);
		const parent = insertPosition.parent;
		const offset = insertPosition.offset;
		writer.remove(selectedElement);

		if (schema.isBlock(selectedElement) && schema.isObject(selectedElement)) {
			const paragraph = writer.createElement('paragraph');
			writer.insert(paragraph, parent, offset);
			writer.insertText(text, attrs, paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, text.length));
			return;
		}

		writer.setSelection(insertPosition);
	} else if (!selection.isCollapsed) {
		deleteSelectionContent(writer, selection);
	}

	let position = selection.getFirstPosition();
	if (!position) return;

	const parent = position.parent;

	// Caret after an inline object (math, image, …) must create/extend a
	// sibling text run — never splice into the preceding text run.
	if (position.nodeBefore instanceof model.Element && schema.isObject(position.nodeBefore)) {
		const inserted = writer.insertText(text, attrs, parent, position.offset);
		const endOffset = (inserted.startOffset ?? 0) + inserted.data.length;
		writer.setSelection(writer.createPositionAt(parent, endOffset));
		return;
	}

	// DOM→model drift can report a caret past the real paragraph end (common
	// after paste/undo while the view still shows a longer string).  Clamping
	// keeps paste/extend on the last Text run instead of inserting siblings.
	if (parent instanceof model.Element && position.offset > parent.maxOffset) {
		position = writer.createPositionAt(parent, parent.maxOffset);
		writer.setSelection(position);
	}

	if (parent instanceof model.RootElement || !schema.checkChild(parent, '$text')) {
		const block = resolveTextBlock(writer, parent, position.offset);
		const insertOffset = block.preferEnd ? block.element.maxOffset : 0;
		writer.insertText(text, attrs, block.element, insertOffset);
		writer.setSelection(writer.createPositionAt(block.element, insertOffset + text.length));
		return;
	}

	// Interior caret: splice into the containing Text run.  Inserting at the
	// parent offset here would create a sibling and fragment the tree (one
	// Text node per keystroke).
	const interiorText = position.textNode;
	if (interiorText instanceof model.Text) {
		const insertAt = position.offset - (interiorText.startOffset ?? 0);
		if (_attrsMatch(interiorText, attrs)) {
			_insertExtendText(writer, parent, interiorText, insertAt, text);
		} else {
			const endOffset = _splitInsertInTextNode(writer, parent, interiorText, insertAt, text, attrs);
			writer.setSelection(writer.createPositionAt(parent, endOffset));
		}
		return;
	}

	// Boundary caret: extend an adjacent Text node with matching attributes.
	const extendTarget = findExtendableText(position, attrs, schema);
	if (extendTarget) {
		_insertExtendText(writer, parent, extendTarget.textNode, extendTarget.insertAt, text);
		return;
	}

	// Boundary fallback: splice into the located Text run instead of inserting a
	// sibling at the parent offset.  When attrs differ, try extending a
	// preceding run with matching attrs (continuing bold) before splitting.
	const located = _locateTextAtPosition(position, schema);
	if (located) {
		const { textNode, insertAt } = located;
		if (_attrsMatch(textNode, attrs)) {
			_insertExtendText(writer, parent, textNode, insertAt, text);
			return;
		}
		const preceding = _findPrecedingTextWithAttrs(position, attrs);
		if (preceding) {
			_insertExtendText(writer, parent, preceding, preceding.data.length, text);
			return;
		}
		const endOffset = _splitInsertInTextNode(writer, parent, textNode, insertAt, text, attrs);
		writer.setSelection(writer.createPositionAt(parent, endOffset));
		return;
	}

	const inserted = writer.insertText(text, attrs, parent, position.offset);
	const endOffset = (inserted.startOffset ?? 0) + inserted.data.length;
	writer.setSelection(writer.createPositionAt(parent, endOffset));
}

export function insertTextWithLineBreaksAtSelection(
	writer: model.Writer,
	selection: model.Selection,
	text: string,
	attributes?: Record<string, unknown>,
	attributeOptions?: InsertionAttributeOptions,
): void {
	const normalized = text.replace(/\r\n?/g, '\n');
	if (!normalized.includes('\n')) {
		insertTextAtSelection(writer, selection, text, attributes, attributeOptions);
		return;
	}

	const lines = normalized.split('\n');
	insertTextAtSelection(writer, selection, lines[0] ?? '', attributes, attributeOptions);

	for (const line of lines.slice(1)) {
		insertParagraphBreakAtSelection(writer);
		if (line) {
			insertTextAtSelection(writer, selection, line, attributes, attributeOptions);
		}
	}
}

function insertParagraphBreakAtSelection(writer: model.Writer): void {
	const selection = writer.model.selection;
	const position = selection.getFirstPosition();
	if (!position) return;

	const block = position.parent;
	if (!(block instanceof model.Element) || block instanceof model.RootElement || !writer.model.schema.isBlock(block)) {
		const root = position.root;
		if (root instanceof model.Element && writer.model.schema.checkChild(root, 'paragraph')) {
			const paragraph = writer.createElement('paragraph');
			writer.insert(paragraph, root, position.offset);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		}
		return;
	}

	const parent = block.parent;
	if (!(parent instanceof model.Element) || !writer.model.schema.checkChild(parent, 'paragraph')) return;

	if (position.offset > 0 && position.offset < block.maxOffset) {
		const blockIndex = parent.getChildIndex(block);
		writer.split(position);
		if (blockIndex !== null) {
			const nextBlock = parent.getChild(blockIndex + 1);
			if (nextBlock instanceof model.Element) {
				writer.setSelection(writer.createPositionAt(nextBlock, 0));
			}
		}
		return;
	}

	const blockIndex = parent.getChildIndex(block);
	if (blockIndex === null) return;
	const paragraph = writer.createElement('paragraph');
	writer.insert(paragraph, parent, blockIndex + 1);
	writer.setSelection(writer.createPositionAt(paragraph, 0));
}

/**
 * Hot path for the overwhelmingly common case: a plain collapsed `insertText`
 * into an existing plain text run.  This skips object-selection detection,
 * replacement-attribute collection, and the generic boundary scanners while
 * preserving the same operation shape as the fallback path.
 */
function tryFastPlainCollapsedInsert(
	writer: model.Writer,
	selection: model.Selection,
	schema: model.Schema,
	text: string,
	attributes: Record<string, unknown> | undefined,
	attributeOptions: InsertionAttributeOptions | undefined,
): boolean {
	if (attributes !== undefined) return false;
	if (attributeOptions?.plainInsert !== true || attributeOptions.inheritTrailing) return false;
	if (!selection.isCollapsed || selection.rangeCount !== 1) return false;
	if (selectionHasAttributes(selection)) return false;

	const position = selection.getFirstPosition();
	if (!position) return false;

	const parent = position.parent;
	if (!(parent instanceof model.Element)) return false;
	if (parent instanceof model.RootElement) return false;
	if (schema.isObject(parent) || !schema.checkChild(parent, '$text')) return false;
	if (position.offset < 0 || position.offset > parent.maxOffset) return false;
	if (position.nodeBefore instanceof model.Element && schema.isObject(position.nodeBefore)) return false;

	const direct = locatePlainFastTarget(position);
	if (!direct) return false;
	if (hasAnyAttributes(direct.textNode)) return false;

	_insertExtendText(writer, parent, direct.textNode, direct.insertAt, text);
	return true;
}

function locatePlainFastTarget(position: model.Position): ExtendTarget | null {
	const textNode = position.textNode;
	if (textNode instanceof model.Text) {
		return {
			textNode,
			insertAt: position.offset - (textNode.startOffset ?? 0),
		};
	}

	const before = position.nodeBefore;
	if (before instanceof model.Text) {
		const start = before.startOffset ?? 0;
		if (position.offset === start + before.data.length) {
			return { textNode: before, insertAt: before.data.length };
		}
	}

	const after = position.nodeAfter;
	if (after instanceof model.Text) {
		const start = after.startOffset ?? 0;
		if (position.offset === start) {
			return { textNode: after, insertAt: 0 };
		}
	}

	return null;
}

function selectionHasAttributes(selection: model.Selection): boolean {
	return !selection.getAttributes().next().done;
}

function hasAnyAttributes(textNode: model.Text): boolean {
	return !textNode.getAttributes().next().done;
}

/** Splice `text` into `existing` at `insertAt` (paste always appends at caret). */
function _mergeInsertionData(existing: string, insertAt: number, text: string): string {
	return existing.slice(0, insertAt) + text + existing.slice(insertAt);
}

function _insertExtendText(
	writer: model.Writer,
	parent: model.Element | model.DocumentFragment,
	textNode: model.Text,
	insertAt: number,
	text: string,
): void {
	if (_shouldInsertBoundaryRun(textNode, insertAt)) {
		const textStart = textNode.startOffset ?? 0;
		const insertOffset = textStart + insertAt;
		const attrs = Object.fromEntries(textNode.getAttributes());
		writer.insertText(text, attrs, parent, insertOffset);
		writer.setSelection(writer.createPositionAt(parent, insertOffset + text.length));
		return;
	}

	const newData = _mergeInsertionData(textNode.data, insertAt, text);
	const textStart = textNode.startOffset ?? 0;
	_deleteReplaceTextNodeData(writer, textNode, newData);
	writer.setSelection(writer.createPositionAt(parent, textStart + insertAt + text.length));
}

function _shouldInsertBoundaryRun(textNode: model.Text, insertAt: number): boolean {
	if (textNode.data.length < BOUNDARY_SPLICE_TEXT_LENGTH_THRESHOLD) return false;
	return insertAt === 0 || insertAt === textNode.data.length;
}

/**
 * Locate the Text run and in-run offset for `position`, ignoring attributes.
 * Handles interior carets, junctions between siblings, and offset drift.
 */
function _locateTextAtPosition(position: model.Position, schema: model.Schema): ExtendTarget | null {
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return null;

	if (position.textNode instanceof model.Text) {
		const tn = position.textNode;
		return {
			textNode: tn,
			insertAt: position.offset - (tn.startOffset ?? 0),
		};
	}

	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const startOff = child.startOffset ?? 0;
		const endOff = startOff + child.data.length;
		if (position.offset > startOff && position.offset < endOff) {
			return { textNode: child, insertAt: position.offset - startOff };
		}
	}

	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const endOff = (child.startOffset ?? 0) + child.data.length;
		if (endOff === position.offset) {
			if (position.nodeAfter instanceof model.Element && schema.isObject(position.nodeAfter)) {
				return null;
			}
			return { textNode: child, insertAt: child.data.length };
		}
	}

	if (position.nodeAfter instanceof model.Text) {
		return { textNode: position.nodeAfter, insertAt: 0 };
	}

	if (position.offset >= parent.maxOffset && parent.maxOffset > 0) {
		for (const child of [...parent.getChildren()].reverse()) {
			if (child instanceof model.Text) {
				return { textNode: child, insertAt: child.data.length };
			}
		}
	}

	return null;
}

/** Text sibling whose end touches `position` and whose attrs match `attrs`. */
function _findPrecedingTextWithAttrs(position: model.Position, attrs: Record<string, unknown>): model.Text | null {
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return null;
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const endOff = (child.startOffset ?? 0) + child.data.length;
		if (endOff === position.offset && _attrsMatch(child, attrs)) {
			return child;
		}
	}
	const nodeBefore = position.nodeBefore;
	if (nodeBefore instanceof model.Element) {
		const lastText = findLastTextInElement(nodeBefore);
		const afterElement = (nodeBefore.startOffset ?? 0) + nodeBefore.offsetSize;
		if (lastText && afterElement === position.offset && _attrsMatch(lastText, attrs)) {
			return lastText;
		}
	}
	return null;
}

function findLastTextInElement(element: model.Element): model.Text | null {
	let last: model.Text | null = null;
	for (const child of element.getChildren()) {
		if (child instanceof model.Text) {
			last = child;
		} else if (child instanceof model.Element) {
			const nested = findLastTextInElement(child);
			if (nested) last = nested;
		}
	}
	return last;
}

function collectBoundaryFormattingAttributes(
	textNode: model.Text,
	attrs: Record<string, unknown>,
	schema: model.Schema | undefined,
): void {
	for (const [key, value] of textNode.getAttributes()) {
		if (key in attrs) continue;
		if (schema && !isBoundaryFormattingAttribute(schema, key)) continue;
		attrs[key] = value;
	}
}

function isBoundaryFormattingAttribute(schema: model.Schema, key: string): boolean {
	if (schema.isFormattingAttribute(key)) return true;
	// Some tests and lightweight integrations register formatting attributes
	// directly on `$text` without loading their feature plugin. Keep boundary
	// typing behavior compatible for these well-known inline styles while
	// leaving semantic attributes such as `linkHref` non-inclusive at run ends.
	return FALLBACK_BOUNDARY_FORMATTING_ATTRIBUTES.has(key);
}

function filterPlainReplacementAttributes(
	attrs: Record<string, unknown>,
	schema: model.Schema,
): Record<string, unknown> {
	const filtered: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(attrs)) {
		if (isBoundaryFormattingAttribute(schema, key)) continue;
		filtered[key] = value;
	}
	return filtered;
}

const FALLBACK_BOUNDARY_FORMATTING_ATTRIBUTES = new Set([
	'bold',
	'italic',
	'underline',
	'strikethrough',
	'subscript',
	'superscript',
	'code',
	'highlight',
	'fontColor',
	'fontBackgroundColor',
	'fontFamily',
	'fontSize',
]);

function hasTrailingCollapsibleWhitespace(data: string): boolean {
	if (!data.length) return false;
	const last = data[data.length - 1]!;
	return isCollapsibleWhitespaceChar(last);
}

/**
 * Whether typing at a paragraph boundary after `formattedText` should extend
 * that run. A lone single-character formatted run exits to plain; longer runs
 * or runs preceded by other block content continue formatting.
 */
function shouldContinueTerminalFormattedRun(position: model.Position, formattedText: model.Text): boolean {
	if (hasTrailingCollapsibleWhitespace(formattedText.data)) return false;
	const parent = position.parent;
	if (!(parent instanceof model.Element)) return true;
	for (const child of parent.getChildren()) {
		if (child === formattedText) break;
		return true;
	}
	return formattedText.data.length > 1;
}

function isCollapsibleWhitespaceOnly(text: string | undefined): boolean {
	if (!text?.length) return false;
	for (const ch of text) {
		if (!isCollapsibleWhitespaceChar(ch)) return false;
	}
	return true;
}

function isCollapsibleWhitespaceChar(char: string): boolean {
	return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f';
}

/**
 * Locate or synthesize a block that accepts inline text adjacent to the
 * caret. Prefers an existing paragraph immediately before, then immediately
 * after; otherwise inserts a fresh `<paragraph>` at the original offset.
 */
function resolveTextBlock(
	writer: model.Writer,
	parent: model.Element | model.DocumentFragment,
	offset: number,
): { element: model.Element; preferEnd: boolean } {
	const schema = writer.model.schema;
	const beforeIndex = offset > 0 ? offset - 1 : -1;
	const before = beforeIndex >= 0 ? parent.getChildAtOffset(beforeIndex) : null;
	const after = parent.getChildAtOffset(offset) ?? null;

	// At a root block boundary the following block owns the caret (e.g. after
	// Enter). Prefer it over appending to the preceding block's end.
	if (after instanceof model.Element && schema.checkChild(after, '$text')) {
		return { element: after, preferEnd: false };
	}
	if (before instanceof model.Element && schema.checkChild(before, '$text')) {
		return { element: before, preferEnd: true };
	}

	const paragraph = writer.createElement('paragraph');
	writer.insert(paragraph, parent, offset);
	return { element: paragraph, preferEnd: false };
}

interface ExtendTarget {
	textNode: model.Text;
	/** Offset within textNode.data where the new text should be inserted. */
	insertAt: number;
}

/**
 * Find an existing Text sibling at `position` whose attributes match `attrs`.
 * Returns the target and the data-offset where `text` should be inserted.
 */
function findExtendableText(position: model.Position, attrs: Record<string, unknown>, schema: model.Schema): ExtendTarget | null {
	const located = _locateTextAtPosition(position, schema);
	if (located && _attrsMatch(located.textNode, attrs)) {
		return located;
	}
	const preceding = _findPrecedingTextWithAttrs(position, attrs);
	if (preceding) {
		return { textNode: preceding, insertAt: preceding.data.length };
	}
	return null;
}

function _attrsMatch(textNode: model.Text, attrs: Record<string, unknown>): boolean {
	const existing = Object.fromEntries(textNode.getAttributes());
	const keys = new Set([...Object.keys(existing), ...Object.keys(attrs)]);
	for (const k of keys) {
		if (existing[k] !== attrs[k]) return false;
	}
	return true;
}

/**
 * Replace `textNode.data` with `data` via remove-before-reinsert so the
 * batch contains a proper remove+insert pair for undo/redo.
 */
function _deleteReplaceTextNodeData(writer: model.Writer, textNode: model.Text, data: string): void {
	const parent = textNode.parent;
	if (!parent) return;
	const startOff = textNode.startOffset ?? 0;
	const attrs: Record<string, unknown> = {};
	for (const [key, value] of textNode.getAttributes()) {
		attrs[key] = value;
	}
	writer.remove(textNode);
	if (data.length > 0) {
		writer.insertText(data, attrs, parent, startOff);
	}
}

/**
 * Split a Text run at `insertAt` and insert `text` with `attrs` between the
 * left and right fragments.  Used when selection attributes differ from the
 * run being edited (e.g. bold typing inside plain text).
 */
function _splitInsertInTextNode(
	writer: model.Writer,
	parent: model.Element | model.DocumentFragment,
	textNode: model.Text,
	insertAt: number,
	text: string,
	attrs: Record<string, unknown>,
): number {
	const startOff = textNode.startOffset ?? 0;
	const left = textNode.data.slice(0, insertAt);
	const right = normalizeLeadingBoundaryNbsp(text, textNode.data.slice(insertAt));
	const sourceAttrs: Record<string, unknown> = {};
	for (const [key, value] of textNode.getAttributes()) {
		sourceAttrs[key] = value;
	}

	writer.remove(textNode);

	let off = startOff;
	if (left.length > 0) {
		writer.insertText(left, sourceAttrs, parent, off);
		off += left.length;
	}
	writer.insertText(text, attrs, parent, off);
	off += text.length;
	if (right.length > 0) {
		writer.insertText(right, sourceAttrs, parent, off);
	}
	return startOff + left.length + text.length;
}

function normalizeLeadingBoundaryNbsp(insertedText: string, right: string): string {
	if (!right.startsWith('\u00A0')) return right;
	const lastInserted = insertedText[insertedText.length - 1];
	if (!lastInserted || isCollapsibleWhitespaceChar(lastInserted) || lastInserted === '\u00A0') return right;
	return ` ${right.slice(1)}`;
}

export function findSelectedObject(selection: model.Selection, schema: model.Schema): model.Element | null {
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && schema.isObject(selected)) {
		return selected;
	}
	if (selection.isCollapsed) {
		const parent = selection.getFirstPosition()?.parent;
		if (parent instanceof model.Element && schema.isObject(parent)) {
			return parent;
		}
	}
	for (const range of selection.getRanges()) {
		let object: model.Element | null = null;
		for (const step of range.getWalker()) {
			if (step.type !== 'elementStart' || !(step.item instanceof model.Element)) continue;
			if (!schema.isObject(step.item)) continue;
			if (!range.isEqual(model.Range.createOn(step.item))) continue;
			if (object) return null;
			object = step.item;
		}
		if (object) return object;
	}
	return null;
}
