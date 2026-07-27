// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

const segmenter =
	typeof Intl !== 'undefined' && 'Segmenter' in Intl
		? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
		: null;

/**
 * Delete all content covered by a non-collapsed selection.
 *
 * The range walker is consumed before mutating the tree.  Mutating while
 * walking root-level children can skip siblings as offsets shift (e.g. a
 * select-all range with paragraph → table → image → paragraph).
 */
export function deleteSelectionContent(
	writer: model.Writer,
	selection: model.Selection,
	options: { readonly deleteAdjacentWordSpace?: boolean } = {},
): void {
	const ranges = [...selection.getRanges()]
		.filter(range => !range.isCollapsed)
		.sort((a, b) => {
			if (a.start.isAfter(b.start)) return -1;
			if (a.start.isBefore(b.start)) return 1;
			return 0;
		});
	const pendingFormatting = collectDeletedSelectionFormatting(writer.model.schema, ranges);
	let collapseTo: model.Position | null = null;
	const candidateLists = new Set<model.Element>();

	for (const originalRange of ranges) {
		const canonicalRange = canonicalizeFullRootRange(originalRange);
		const range = options.deleteAdjacentWordSpace
			? expandSelectedWordRangeToAvoidDoubleSpace(canonicalRange)
			: canonicalRange;
		const leadingRemovalAfterDelete = getLeadingStartBlocksRemovalAfterDelete(writer.model.schema, range);
		const mergeAfterDelete = getCrossBlockMergeAfterDelete(writer.model.schema, range);
		if (!collapseTo || range.start.isBefore(collapseTo)) {
			collapseTo = range.start;
		}

		const textCuts = new Map<model.Text, Array<{ start: number; end: number }>>();
		const elementStarts: model.Element[] = [];

		for (const step of range.getWalker()) {
			if (step.type === 'text') {
				const proxy = step.item;
				collectListAncestors(proxy.textNode, candidateLists);
				const cuts = textCuts.get(proxy.textNode) ?? [];
				cuts.push({
					start: proxy.offsetInText,
					end: proxy.offsetInText + proxy.offsetSize,
				});
				textCuts.set(proxy.textNode, cuts);
			} else if (step.type === 'elementStart') {
				elementStarts.push(step.item);
				collectListAncestors(step.item, candidateLists);
			}
		}

		const elementSet = new Set(elementStarts);
		const topmostElements = elementStarts.filter(element => !hasAncestorInSet(element, elementSet));

		for (const [textNode, cuts] of textCuts) {
			if (hasAncestorInSet(textNode, elementSet)) continue;
			cuts.sort((a, b) => b.start - a.start);
			let data = textNode.data;
			for (const { start, end } of cuts) {
				data = data.slice(0, start) + data.slice(end);
			}
			replaceTextNodeData(writer, textNode, data);
		}

		topmostElements.sort((a, b) => compareNodesByStart(b, a));
		for (const element of topmostElements) {
			if (element.parent) {
				writer.remove(element);
			}
		}

		const leadingRemovalPosition = leadingRemovalAfterDelete
			? removeEmptyLeadingStartBlocksBeforeRangeEnd(writer, leadingRemovalAfterDelete)
			: null;
		if (leadingRemovalPosition) {
			collapseTo = leadingRemovalPosition;
		} else if (mergeAfterDelete && mergeBlocksAfterRangeDeletion(writer, mergeAfterDelete)) {
			collapseTo = writer.createPositionAt(mergeAfterDelete.target, mergeAfterDelete.offset);
		}
	}

	const replacementSelection = replaceEmptyCandidateListsWithParagraphs(writer, candidateLists, collapseTo);
	if (collapseTo) {
		writer.setSelection(replacementSelection ?? collapseTo);
		applyDeletedRunFormatting(writer, pendingFormatting);
	}
}

function collectDeletedSelectionFormatting(
	schema: model.Schema,
	ranges: readonly model.Range[],
): Map<string, unknown> | null {
	let initialized = false;
	let sawText = false;
	let common = new Map<string, unknown>();

	for (const range of ranges) {
		for (const step of range.getWalker()) {
			if (step.type !== 'text') continue;
			const proxy = step.item;
			const selectedText = proxy.textNode.data.slice(
				proxy.offsetInText,
				proxy.offsetInText + proxy.offsetSize,
			);
			if (selectedText.trim().length === 0) continue;
			const attrs = collectFormattingAttributes(schema, proxy.textNode);
			if (!initialized) {
				common = attrs;
				initialized = true;
			} else {
				for (const [key, value] of [...common]) {
					if (!attrs.has(key) || !Object.is(attrs.get(key), value)) {
						common.delete(key);
					}
				}
			}
			sawText = true;
		}
	}

	if (!sawText) return null;

	// A link is intentionally non-inclusive at an ordinary run boundary, so
	// typing after a partial deletion must not accidentally extend the link.
	// When the user selects the complete linked run, however, deleting it leaves
	// an empty caret with no model text from which to recover the link. Preserve
	// that one unambiguous link identity for the immediately following typing.
	const wholeLinkHref = collectWholeDeletedLinkHref(schema, ranges);
	if (wholeLinkHref !== null) common.set('linkHref', wholeLinkHref);

	return common.size > 0 ? common : null;
}

function collectWholeDeletedLinkHref(schema: model.Schema, ranges: readonly model.Range[]): string | null {
	if (!schema.checkAttribute('$text', 'linkHref') || ranges.length !== 1) return null;

	const range = ranges[0]!;
	const textNodes: model.Text[] = [];
	for (const step of range.getWalker()) {
		if (step.type !== 'text') continue;
		const proxy = step.item;
		const textNode = proxy.textNode;
		if (!(textNode instanceof model.Text)) return null;
		if (proxy.offsetInText !== 0 || proxy.offsetSize !== textNode.data.length) return null;
		textNodes.push(textNode);
	}
	if (textNodes.length === 0) return null;

	const href = textNodes[0]!.getAttribute('linkHref');
	if (typeof href !== 'string' || !href) return null;
	if (textNodes.some(textNode => textNode.getAttribute('linkHref') !== href)) return null;

	const first = textNodes[0]!;
	const last = textNodes[textNodes.length - 1]!;
	if (range.start.parent !== first.parent || range.end.parent !== last.parent) return null;
	if (range.start.offset !== first.startOffset || range.end.offset !== (last.startOffset ?? 0) + last.data.length) {
		return null;
	}

	const parent = first.parent;
	if (!(parent instanceof model.Element)) return null;
	const firstIndex = parent.getChildIndex(first);
	const lastIndex = parent.getChildIndex(last);
	if (firstIndex === null || lastIndex === null) return null;
	const previous = firstIndex > 0 ? parent.getChild(firstIndex - 1) : null;
	const next = lastIndex + 1 < parent.childCount ? parent.getChild(lastIndex + 1) : null;
	if (previous instanceof model.Text && previous.getAttribute('linkHref') === href) return null;
	if (next instanceof model.Text && next.getAttribute('linkHref') === href) return null;

	return href;
}

function collectFormattingAttributes(schema: model.Schema, textNode: model.Text): Map<string, unknown> {
	const attrs = new Map<string, unknown>();
	for (const [key, value] of textNode.getAttributes()) {
		if (!schema.isFormattingAttribute(key)) continue;
		if (!schema.checkAttribute('$text', key)) continue;
		attrs.set(key, value);
	}
	return attrs;
}

function expandSelectedWordRangeToAvoidDoubleSpace(range: model.Range): model.Range {
	if (range.isCollapsed) return range;
	if (range.start.parent !== range.end.parent || !(range.start.parent instanceof model.Element)) return range;
	const parent = range.start.parent;
	if (range.start.offset <= 0 || range.end.offset >= parent.maxOffset) return range;
	const before = charAtModelOffset(parent, range.start.offset - 1);
	const after = charAtModelOffset(parent, range.end.offset);
	if (!before || !after || !isWhitespace(before) || !isWhitespace(after)) return range;
	const selected = collectTextInBlockOffsetRange(parent, range.start.offset, range.end.offset);
	if (!selected || /\s/u.test(selected)) return range;
	return new model.Range(range.start, model.Position.fromParentAndOffset(parent, range.end.offset + 1));
}

interface CrossBlockMergeAfterDelete {
	readonly target: model.Element;
	readonly source: model.Element;
	readonly offset: number;
}

interface LeadingStartBlocksRemovalAfterDelete {
	readonly parent: model.Element;
	readonly startBlock: model.Element;
	readonly endBlock: model.Element;
}

function getLeadingStartBlocksRemovalAfterDelete(
	schema: model.Schema,
	range: model.Range,
): LeadingStartBlocksRemovalAfterDelete | null {
	const startBlock = findTextBlockAtPosition(schema, range.start);
	const endBlock = findTextBlockAtPosition(schema, range.end);
	if (!startBlock || !endBlock || startBlock === endBlock) return null;
	if (startBlock.name !== endBlock.name) return null;
	if (!(startBlock.parent instanceof model.Element) || startBlock.parent !== endBlock.parent) return null;
	if (!isPositionAtStartOfBlock(range.start, startBlock)) return null;
	if (!isPositionAtStartOfBlock(range.end, endBlock)) return null;
	return { parent: startBlock.parent, startBlock, endBlock };
}

function removeEmptyLeadingStartBlocksBeforeRangeEnd(
	writer: model.Writer,
	removal: LeadingStartBlocksRemovalAfterDelete,
): model.Position | null {
	const { parent, startBlock, endBlock } = removal;
	if (startBlock.parent !== parent || endBlock.parent !== parent) return null;
	const startIndex = parent.getChildIndex(startBlock);
	const endIndex = parent.getChildIndex(endBlock);
	if (startIndex === null || endIndex === null || startIndex >= endIndex) return null;

	const blocksToRemove: model.Element[] = [];
	for (let index = startIndex; index < endIndex; index++) {
		const child = parent.getChild(index);
		if (!(child instanceof model.Element) || child.name !== startBlock.name || !child.isEmpty) return null;
		blocksToRemove.push(child);
	}

	for (let index = blocksToRemove.length - 1; index >= 0; index--) {
		const block = blocksToRemove[index]!;
		if (block.parent) writer.remove(block);
	}
	return endBlock.parent ? writer.createPositionAt(endBlock, 0) : null;
}

function getCrossBlockMergeAfterDelete(schema: model.Schema, range: model.Range): CrossBlockMergeAfterDelete | null {
	const startBlock = findTextBlockAtPosition(schema, range.start);
	const endBlock = findTextBlockAtPosition(schema, range.end);
	if (!startBlock || !endBlock || startBlock === endBlock) return null;
	if (!startBlock.parent || startBlock.parent !== endBlock.parent) return null;
	if (isPositionAtStartOfBlock(range.end, endBlock)) return null;
	if (!canMoveChildrenInto(schema, endBlock, startBlock)) return null;

	return {
		target: startBlock,
		source: endBlock,
		offset: range.start.offset,
	};
}

function findTextBlockAtPosition(schema: model.Schema, position: model.Position): model.Element | null {
	let current: model.Element | model.DocumentFragment | null = position.parent;
	while (current) {
		if (current instanceof model.Element && schema.isBlock(current) && schema.checkChild(current, '$text')) {
			return current;
		}
		current = current.parent ?? null;
	}
	return null;
}

function isPositionAtStartOfBlock(position: model.Position, block: model.Element): boolean {
	if (position.parent === block && position.offset === 0) return true;
	if (position.parent === block.parent && position.nodeAfter === block) return true;
	return false;
}

function canMoveChildrenInto(schema: model.Schema, source: model.Element, target: model.Element): boolean {
	for (const child of source.getChildren()) {
		if (!schema.checkChild(target, child)) return false;
	}
	return true;
}

function mergeBlocksAfterRangeDeletion(writer: model.Writer, merge: CrossBlockMergeAfterDelete): boolean {
	const { target, source } = merge;
	if (!target.parent || !source.parent || target === source) return false;
	if (!source.isEmpty) {
		writer.move(writer.createRangeIn(source), writer.createPositionAt(target, 'end'));
	}
	if (source.parent) {
		writer.remove(source);
	}
	return true;
}

function canonicalizeFullRootRange(range: model.Range): model.Range {
	const root = range.root;
	if (!(root instanceof model.RootElement)) return range;
	if (
		range.start.parent === root &&
		range.start.offset === 0 &&
		range.end.parent === root &&
		range.end.offset === root.maxOffset
	) {
		return model.Range.createIn(root);
	}
	return range;
}

function hasAncestorInSet(node: model.Node, ancestors: ReadonlySet<model.Element>): boolean {
	let parent = node.parent;
	while (parent instanceof model.Element) {
		if (ancestors.has(parent)) return true;
		parent = parent.parent;
	}
	return false;
}

function compareNodesByStart(a: model.Element, b: model.Element): number {
	const aParent = a.parent;
	const bParent = b.parent;
	if (!aParent || !bParent) return 0;
	const aPosition = model.Position.fromParentAndOffset(aParent, a.startOffset ?? 0);
	const bPosition = model.Position.fromParentAndOffset(bParent, b.startOffset ?? 0);
	if (aPosition.isBefore(bPosition)) return -1;
	if (aPosition.isAfter(bPosition)) return 1;
	return 0;
}

function collectDeletedRunFormatting(
	writer: model.Writer,
	textNode: model.Text,
): Map<string, unknown> | null {
	const schema = writer.model.schema;
	const attrs = new Map<string, unknown>();

	for (const [key, value] of textNode.getAttributes()) {
		if (!schema.isFormattingAttribute(key)) continue;
		if (!schema.checkAttribute('$text', key)) continue;
		attrs.set(key, value);
	}

	return attrs.size > 0 ? attrs : null;
}

function applyDeletedRunFormatting(
	writer: model.Writer,
	attrs: ReadonlyMap<string, unknown> | null,
): void {
	if (!attrs) return;

	// Keep formatting on the empty block as well as on the pending caret
	// selection.  Once the final character of a formatted run is deleted,
	// there is no text node left for the selection attribute to describe.  The
	// block attribute is the durable representation used by the font feature
	// for an empty line, so it must be restored before the next render.
	const position = writer.model.selection.getFirstPosition();
	const block = position ? findTextBlockAtPosition(writer.model.schema, position) : null;
	if (block?.isEmpty) {
		for (const [key, value] of attrs) {
			if (writer.model.schema.checkAttribute(block, key)) writer.setAttribute(key, value, block);
		}
	}

	for (const [key, value] of attrs) {
		writer.setSelectionAttribute(key, value);
	}
}

/**
 * Delete one Unicode code point backward from a collapsed selection.
 *
 * Native `deleteContentBackward` is code-point based for combining marks:
 * Backspace after `a\u0301` removes only the combining acute, leaving `a`.
 * Surrogate pairs still travel as one code point.
 *
 * @see https://infra.spec.whatwg.org/#code-point
 */
export function deleteGraphemeBackward(writer: model.Writer, selection: model.Selection): void {
	const position = selection.getFirstPosition();
	if (!position) return;

	// A custom inline container can become empty after its last character is
	// deleted.  Backspace at that empty container's start must remove the
	// container itself rather than entering the block-boundary merge path,
	// which treats the inline element as a sibling block and can attempt an
	// invalid move into the element being removed.
	if (
		position.offset === 0 &&
		position.parent instanceof model.Element &&
		position.parent.isEmpty &&
		writer.model.schema.isInline(position.parent) &&
		position.parent.parent instanceof model.Element
	) {
		const inlineElement = position.parent;
		const insertPosition = writer.createPositionBefore(inlineElement);
		writer.remove(inlineElement);
		writer.setSelection(insertPosition);
		return;
	}

	const textNode = position.textNode;
	if (textNode) {
		// Snapshot parent + startOffset BEFORE mutation: replaceTextNodeData
		// detaches the original Text node and reinserts a fresh one, so the
		// `textNode` reference becomes stale by the time we re-read it.
		const parent = textNode.parent;
		if (!parent) return;
		const textStart = textNode.startOffset ?? 0;
		const textOffset = position.offset - textStart;
		if (textOffset > 0) {
			const before = textNode.data.slice(0, textOffset);
			const graphemeStart = codePointBoundaryBefore(before);
			const newData = textNode.data.slice(0, graphemeStart) + textNode.data.slice(textOffset);
			const pendingFormatting = newData.length === 0 ? collectDeletedRunFormatting(writer, textNode) : null;
			replaceTextNodeData(writer, textNode, newData, { start: graphemeStart, end: textOffset });
			writer.setSelection(writer.createPositionAt(parent, textStart + graphemeStart));
			applyDeletedRunFormatting(writer, pendingFormatting);
			return;
		}
	}

	const nodeBefore = position.nodeBefore;
	if (nodeBefore instanceof model.Text && nodeBefore.data.length > 0) {
		// Same snapshotting rule as the interior-text branch: replaceTextNodeData
		// removes (and possibly re-inserts) the Text node, leaving the reference
		// detached with `parent === null` and `startOffset === null`.
		const parent = nodeBefore.parent;
		if (!parent) return;
		const nodeStart = nodeBefore.startOffset ?? 0;
		const graphemeStart = codePointBoundaryBefore(nodeBefore.data);
		const newData = nodeBefore.data.slice(0, graphemeStart);
		const pendingFormatting = newData.length === 0 ? collectDeletedRunFormatting(writer, nodeBefore) : null;
		replaceTextNodeData(writer, nodeBefore, nodeBefore.data.slice(0, graphemeStart), {
			start: graphemeStart,
			end: nodeBefore.data.length,
		});
		writer.setSelection(writer.createPositionAt(parent, nodeStart + graphemeStart));
		applyDeletedRunFormatting(writer, pendingFormatting);
		return;
	}

	if (
		nodeBefore instanceof model.Element &&
		writer.model.schema.isObject(nodeBefore) &&
		writer.model.schema.isSelectable(nodeBefore)
	) {
		const insertPosition = writer.createPositionBefore(nodeBefore);
		writer.remove(nodeBefore);
		writer.setSelection(insertPosition);
		return;
	}

	// Fallback: offset is past the last child (e.g. DOM caret at
	// parent.maxOffset where nodeBefore/After are both null).  Scan
	// backwards for the last Text node and delete from its end.
	if (
		position.offset > 0 &&
		!textNode &&
		!(nodeBefore instanceof model.Text) &&
		position.parent instanceof model.Element
	) {
		const lastText = findLastTextChild(position.parent);
		if (lastText && _textHasData(lastText)) {
			const p = lastText.parent!;
			const startOff = lastText.startOffset ?? 0;
			const graphemeStart = codePointBoundaryBefore(lastText.data);
			const newData = lastText.data.slice(0, graphemeStart);
			const pendingFormatting = newData.length === 0 ? collectDeletedRunFormatting(writer, lastText) : null;
			replaceTextNodeData(writer, lastText, lastText.data.slice(0, graphemeStart), {
				start: graphemeStart,
				end: lastText.data.length,
			});
			writer.setSelection(writer.createPositionAt(p, startOff + graphemeStart));
			applyDeletedRunFormatting(writer, pendingFormatting);
			return;
		}
	}

	// Caret at the start of the first block with inline content: backspace is a
	// no-op.  Later blocks still fall through to the merge path below.
	if (position.offset === 0 && position.parent instanceof model.Element) {
		const block = position.parent;
		const grandparent = block.parent;
		if (grandparent instanceof model.Element && grandparent.getChildIndex(block) === 0) {
			if (unwrapEmptyContainerBlockOnBackspace(writer, block, grandparent)) return;
			if (
				block.name !== 'paragraph' &&
				writer.model.schema.isBlock(block) &&
				writer.model.schema.checkChild(block, '$text') &&
				writer.model.schema.checkChild(grandparent, 'paragraph')
			) {
				const paragraph = writer.rename(block, 'paragraph');
				for (const [key] of paragraph.getAttributes()) {
					if (!writer.model.schema.checkAttribute(paragraph, key)) {
						writer.removeAttribute(key, paragraph);
					}
				}
				writer.setSelection(writer.createPositionAt(paragraph, 0));
				return;
			}
			return;
		}
	}

	// Caret sits at the start of a block (offset 0, no nodeBefore in this parent).
	// Merge with the previous sibling block if one exists; otherwise no-op.
	// @see https://w3c.github.io/editing/docs/editing.html#delete-the-selection
	if (position.offset === 0 && position.parent instanceof model.Element) {
		const block = position.parent;
		const grandparent = block.parent;
		if (grandparent instanceof model.Element) {
			const blockIndex = grandparent.getChildIndex(block);
			if (blockIndex !== null && blockIndex > 0) {
				const prev = grandparent.getChild(blockIndex - 1);
				if (prev instanceof model.Element) {
					if (shouldPreserveEmptyBlockAtLimitBoundary(writer.model.schema, grandparent, prev, block)) {
						writer.setSelection(writer.createPositionAt(block, 0));
						return;
					}
					mergeOrRemovePreviousBlock(writer, prev, block);
					return;
				}
			}
			return;
		}
	}

	// Fallback: caret directly after a non-text element (e.g. inline object).
	// Removing the whole previous block is intentionally last-resort.
	if (nodeBefore instanceof model.Element) {
		const range = writer.createRange(
			writer.createPositionAt(nodeBefore, 0),
			writer.createPositionAt(nodeBefore, nodeBefore.maxOffset),
		);
		writer.remove(range);
		writer.setSelection(range.start);
	}
}

function shouldPreserveEmptyBlockAtLimitBoundary(
	schema: model.Schema,
	parent: model.Element,
	prev: model.Element,
	block: model.Element,
): boolean {
	return (
		block.isEmpty &&
		prev.name !== block.name &&
		schema.isLimit(parent) &&
		!(parent instanceof model.RootElement) &&
		schema.isBlock(prev) &&
		schema.isBlock(block) &&
		schema.checkChild(prev, '$text') &&
		schema.checkChild(block, '$text')
	);
}

function unwrapEmptyContainerBlockOnBackspace(
	writer: model.Writer,
	block: model.Element,
	grandparent: model.Element,
): boolean {
	const schema = writer.model.schema;
	if (block.name !== 'paragraph' || !block.isEmpty) return false;
	if (!schema.isBlock(grandparent) || grandparent.parent == null) return false;
	if (!(grandparent.parent instanceof model.Element)) return false;
	if (!schema.checkChild(grandparent.parent, 'paragraph')) return false;
	if (grandparent.childCount !== 1) return false;

	const parent = grandparent.parent;
	const grandparentIndex = parent.getChildIndex(grandparent);
	if (grandparentIndex !== null && grandparentIndex > 0) {
		const previous = parent.getChild(grandparentIndex - 1);
		if (
			previous instanceof model.Element &&
			schema.isObject(previous) &&
			schema.isSelectable(previous)
		) {
			writer.remove(grandparent);
			writer.setSelection(writer.createRangeOn(previous));
			return true;
		}
	}
	const offset = grandparent.startOffset ?? 0;
	writer.remove(grandparent);
	const paragraph = writer.createElement('paragraph');
	writer.insert(paragraph, parent, offset);
	writer.setSelection(writer.createPositionAt(paragraph, 0));
	return true;
}

/** Delete the previous whitespace-delimited word across inline formatting runs. */
export function deleteWordBackward(writer: model.Writer, selection: model.Selection): void {
	const position = selection.getFirstPosition();
	if (!position) return;
	const block = findTextBlockAtPosition(writer.model.schema, position);
	if (!block) {
		deleteGraphemeBackward(writer, selection);
		return;
	}
	const offset = Math.max(0, Math.min(position.offset, block.maxOffset));
	const textBeforeCaret = collectTextBeforeBlockOffset(block, offset);
	const startOffset = previousWordStartOffset(textBeforeCaret);
	if (startOffset >= offset) {
		deleteGraphemeBackward(writer, selection);
		return;
	}
	const start = writer.createPositionAt(block, startOffset);
	const end = writer.createPositionAt(block, offset);
	writer.remove(writer.createRange(start, end));
	writer.setSelection(writer.createPositionAt(block, startOffset));
}

function mergeOrRemovePreviousBlock(writer: model.Writer, prev: model.Element, block: model.Element): void {
	const schema = writer.model.schema;

	if (schema.isBlock(prev) && schema.isObject(prev) && schema.isSelectable(prev)) {
		if (block.maxOffset === 0 && block.parent) {
			writer.remove(block);
		}
		if (prev.parent) {
			writer.setSelection(writer.createRangeOn(prev));
		}
		return;
	}

	if (prev.name === block.name) {
		if (prev.isEmpty && !block.isEmpty) {
			// `writer.merge()` keeps the target block's attributes.  An empty
			// preceding line has no content whose block formatting should win;
			// the line being kept is the source of truth for the merged result.
			for (const [key] of [...prev.getAttributes()]) {
				if (!block.hasAttribute(key) && schema.checkAttribute(prev, key)) writer.removeAttribute(key, prev);
			}
			for (const [key, value] of block.getAttributes()) {
				if (schema.checkAttribute(prev, key)) writer.setAttribute(key, value, prev);
			}
		}
		const mergeOffset = prev.maxOffset;
		const mergePos = writer.createPositionAt(block.parent!, block.startOffset ?? 0);
		writer.merge(mergePos);
		writer.setSelection(writer.createPositionAt(prev, mergeOffset));
		return;
	}

	if (schema.checkChild(prev, '$text') && schema.checkChild(block, '$text')) {
		const mergeOffset = prev.maxOffset;
		writer.move(writer.createRangeIn(block), writer.createPositionAt(prev, 'end'));
		if (block.parent) writer.remove(block);
		writer.setSelection(writer.createPositionAt(prev, mergeOffset));
		return;
	}

	// Heterogeneous block boundaries are not a safe place to invent a destructive
	// fallback.  Examples: `details` followed by a paragraph, a table followed
	// by text, or other block-object/editable-island pairs.  Removing the
	// previous sibling on Backspace makes the document valid by accident while
	// deleting unrelated content.  If we cannot prove that the two blocks can be
	// merged as text containers, preserve both blocks and leave the caret at the
	// boundary.
	writer.setSelection(writer.createPositionAt(block, 0));
}

function collectTextBeforeBlockOffset(block: model.Element, offset: number): string {
	let text = '';
	for (const child of block.getChildren()) {
		const start = child.startOffset ?? 0;
		if (start >= offset) break;
		const take = Math.max(0, Math.min(child.offsetSize, offset - start));
		if (child instanceof model.Text) text += child.data.slice(0, take);
		else text += ' '.repeat(take);
	}
	return text;
}

function collectTextInBlockOffsetRange(block: model.Element, startOffset: number, endOffset: number): string | null {
	let text = '';
	for (let offset = startOffset; offset < endOffset; offset++) {
		const char = charAtModelOffset(block, offset);
		if (char === null) return null;
		text += char;
	}
	return text;
}

function charAtModelOffset(block: model.Element, offset: number): string | null {
	for (const child of block.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const start = child.startOffset ?? 0;
		const end = start + child.data.length;
		if (offset >= start && offset < end) return child.data[offset - start] ?? null;
	}
	return null;
}

function previousWordStartOffset(textBeforeCaret: string): number {
	let offset = textBeforeCaret.length;
	while (offset > 0 && isWhitespace(textBeforeCaret[offset - 1]!)) offset -= 1;
	while (offset > 0 && !isWhitespace(textBeforeCaret[offset - 1]!)) offset -= 1;
	return offset;
}

function isWhitespace(character: string): boolean {
	return /\s/u.test(character);
}

/**
 * Delete one Unicode code point forward from a collapsed selection.
 */
export function deleteGraphemeForward(writer: model.Writer, selection: model.Selection): void {
	const position = selection.getFirstPosition();
	if (!position) return;

	const textNode = position.textNode;
	if (textNode) {
		const parent = textNode.parent;
		if (!parent) return;
		const textStart = textNode.startOffset ?? 0;
		const textOffset = position.offset - textStart;
		if (textOffset < textNode.data.length) {
			const after = textNode.data.slice(textOffset);
			const graphemeEnd = textOffset + codePointBoundaryAfter(after);
			const newData = textNode.data.slice(0, textOffset) + textNode.data.slice(graphemeEnd);
			const pendingFormatting = newData.length === 0 ? collectDeletedRunFormatting(writer, textNode) : null;
			replaceTextNodeData(
				writer,
				textNode,
				newData,
				{ start: textOffset, end: graphemeEnd },
			);
			writer.setSelection(writer.createPositionAt(parent, textStart + textOffset));
			applyDeletedRunFormatting(writer, pendingFormatting);
			return;
		}
	}

	const nodeAfter = position.nodeAfter;
	if (
		nodeAfter instanceof model.Element &&
		writer.model.schema.isObject(nodeAfter) &&
		writer.model.schema.isSelectable(nodeAfter)
	) {
		const insertPosition = writer.createPositionBefore(nodeAfter);
		writer.remove(nodeAfter);
		writer.setSelection(insertPosition);
		return;
	}

	if (nodeAfter instanceof model.Text && nodeAfter.data.length > 0) {
		const parent = nodeAfter.parent;
		if (!parent) return;
		const nodeStart = nodeAfter.startOffset ?? 0;
		const graphemeEnd = codePointBoundaryAfter(nodeAfter.data);
		const newData = nodeAfter.data.slice(graphemeEnd);
		const pendingFormatting = newData.length === 0 ? collectDeletedRunFormatting(writer, nodeAfter) : null;
		replaceTextNodeData(writer, nodeAfter, newData, { start: 0, end: graphemeEnd });
		writer.setSelection(writer.createPositionAt(parent, nodeStart));
		applyDeletedRunFormatting(writer, pendingFormatting);
		return;
	}

	if (position.offset === 0 && position.parent instanceof model.Element && position.parent.maxOffset === 0) {
		const block = position.parent;
		const grandparent = block.parent;
		if (grandparent instanceof model.Element) {
			const blockIndex = grandparent.getChildIndex(block);
			if (blockIndex !== null && blockIndex > 0 && writer.model.schema.isBlock(block)) {
				const previous = grandparent.getChild(blockIndex - 1);
				if (
					previous instanceof model.Element &&
					writer.model.schema.isObject(previous) &&
					writer.model.schema.isSelectable(previous)
				) {
					writer.remove(block);
					if (previous.parent) writer.setSelection(writer.createRangeOn(previous));
					return;
				}
			}
			if (blockIndex !== null && blockIndex >= 0 && blockIndex < grandparent.childCount - 1) {
				const next = grandparent.getChild(blockIndex + 1);
				if (next instanceof model.Element && writer.model.schema.isBlock(block)) {
					writer.remove(block);
					if (next.parent) {
						const selection = writer.model.schema.checkChild(next, '$text')
							? writer.createPositionAt(next, 0)
							: writer.createPositionBefore(next);
						writer.setSelection(selection);
					}
					return;
				}
			}
			if (blockIndex !== null && blockIndex >= 0 && blockIndex < grandparent.childCount - 1) {
				const next = grandparent.getChild(blockIndex + 1);
				if (
					next instanceof model.Element &&
					writer.model.schema.isBlock(block) &&
					writer.model.schema.isObject(next) &&
					writer.model.schema.isSelectable(next)
				) {
					writer.remove(block);
					if (next.parent) writer.setSelection(writer.createPositionBefore(next));
					return;
				}
			}
		}
	}
}

function replaceTextNodeData(
	writer: model.Writer,
	textNode: model.Text,
	data: string,
	deletedRange?: { readonly start: number; readonly end: number },
): void {
	const parent = textNode.parent;
	if (!parent) return;
	const startOff = textNode.startOffset ?? 0;
	const endOff = startOff + textNode.data.length;
	const collapsedMarkersToRestore = deletedRange
		? [...writer.model.markers.getAll()]
				.filter(marker => {
					const range = marker.getRange();
					if (!range.isCollapsed) return false;
					const start = range.start;
					return start.parent === parent && start.offset >= startOff && start.offset <= endOff;
				})
				.map(marker => ({
					name: marker.name,
					offset: transformCollapsedOffsetThroughTextDeletion(
						marker.getStart().offset,
						startOff,
						deletedRange,
					),
					affectsData: marker.affectsData,
					managedUsingOperations: marker.managedUsingOperations,
				}))
		: [];
	const attrs: Record<string, unknown> = {};
	for (const [key, value] of textNode.getAttributes()) {
		attrs[key] = value;
	}
	writer.remove(textNode);
	if (data.length > 0) {
		writer.insertText(data, attrs, parent, startOff);
	}
	for (const marker of collapsedMarkersToRestore) {
		const offset = Math.max(startOff, Math.min(startOff + data.length, marker.offset));
		const position = writer.createPositionAt(parent, offset);
		const range = new model.Range(position, position);
		if (writer.model.markers.has(marker.name)) {
			writer.updateMarker(marker.name, { range, affectsData: marker.affectsData });
		} else {
			writer.addMarker(marker.name, {
				range,
				usingOperation: marker.managedUsingOperations,
				affectsData: marker.affectsData,
			});
		}
	}
}

function transformCollapsedOffsetThroughTextDeletion(
	offset: number,
	textStart: number,
	deletedRange: { readonly start: number; readonly end: number },
): number {
	const relative = offset - textStart;
	if (relative <= deletedRange.start) return offset;
	if (relative >= deletedRange.end) return offset - (deletedRange.end - deletedRange.start);
	return textStart + deletedRange.start;
}

export function graphemeBoundaryBefore(text: string, activeSegmenter = segmenter): number {
	if (!text.length) return 0;
	if (activeSegmenter) {
		const segments = [...activeSegmenter.segment(text)];
		if (segments.length === 0) return 0;
		const last = segments[segments.length - 1]!;
		return last.index;
	}
	return Math.max(0, text.length - 1);
}

export function graphemeBoundaryAfter(text: string, activeSegmenter = segmenter): number {
	if (!text.length) return 0;
	if (activeSegmenter) {
		const segments = [...activeSegmenter.segment(text)];
		if (segments.length === 0) return 0;
		return segments[0]!.segment.length;
	}
	return 1;
}

function codePointBoundaryBefore(text: string): number {
	const codePoints = Array.from(text);
	codePoints.pop();
	return codePoints.join('').length;
}

function codePointBoundaryAfter(text: string): number {
	return Array.from(text)[0]?.length ?? 0;
}

/**
 * Find the last Text child in an element (scanning right to left).
 */
function findLastTextChild(parent: model.Element): model.Text | null {
	const children = [...parent.getChildren()];
	for (let i = children.length - 1; i >= 0; i--) {
		if (children[i] instanceof model.Text) return children[i] as model.Text;
	}
	return null;
}

function _textHasData(n: model.Text): boolean {
	return n.data.length > 0;
}

function collectListAncestors(node: model.Node, out: Set<model.Element>): void {
	let current: model.Node | model.NodeParent | null = node;
	while (current) {
		if (current instanceof model.Element && current.name === 'list') out.add(current);
		current = current.parent;
	}
}

function replaceEmptyCandidateListsWithParagraphs(
	writer: model.Writer,
	candidates: ReadonlySet<model.Element>,
	collapseTo: model.Position | null,
): model.Position | null {
	let selection: model.Position | null = null;
	const lists = [...candidates]
		.filter(list => list.parent && list.name === 'list' && listContainsOnlyEmptyItems(list))
		.sort((a, b) => compareNodesByStart(b, a));

	for (const list of lists) {
		const parent = list.parent;
		const offset = list.startOffset;
		if (!parent || offset === null) continue;
		const shouldSelect = selection === null && (!collapseTo || positionIsInsideElement(collapseTo, list));
		let paragraph: model.Element | null = null;
		if (writer.model.schema.checkChild(parent, 'paragraph')) {
			paragraph = writer.createElement('paragraph');
		}
		writer.remove(list);
		if (paragraph) {
			writer.insert(paragraph, parent, offset);
			if (shouldSelect) selection = writer.createPositionAt(paragraph, 0);
		} else if (shouldSelect) {
			selection = writer.createPositionAt(parent, Math.min(offset, parent.maxOffset));
		}
	}

	return selection;
}

function listContainsOnlyEmptyItems(list: model.Element): boolean {
	if (list.childCount === 0) return false;
	for (const child of list.getChildren()) {
		if (!(child instanceof model.Element) || child.name !== 'listItem') return false;
		if (hasNonEmptyContent(child)) return false;
	}
	return true;
}

function hasNonEmptyContent(node: model.Node): boolean {
	if (node instanceof model.Text) return node.data.length > 0;
	if (node instanceof model.Element) {
		for (const child of node.getChildren()) {
			if (hasNonEmptyContent(child)) return true;
		}
	}
	return false;
}

function positionIsInsideElement(position: model.Position, element: model.Element): boolean {
	let parent: model.Element | model.DocumentFragment | null = position.parent;
	while (parent) {
		if (parent === element) return true;
		parent = parent.parent;
	}
	return false;
}
