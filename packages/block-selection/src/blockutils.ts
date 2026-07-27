// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { conversion, model, view } from '@editor-clone/engine';

export type BlockSelectionDirection = 'previous' | 'next';
export type BlockMoveDirection = 'up' | 'down';

export interface SerializedSelectedBlocks {
	readonly html: string;
	readonly text: string;
}

export function isSelectableRootBlock(
	schema: model.Schema,
	node: model.Node | null | undefined,
): node is model.Element {
	return node instanceof model.Element && node.parent instanceof model.RootElement && schema.isBlock(node);
}

export function getSelectedRootBlocks(selection: model.Selection, schema: model.Schema): model.Element[] {
	const blocks: model.Element[] = [];
	const seen = new Set<model.Element>();

	for (const range of selection.getRanges()) {
		const root = range.root;
		if (!(root instanceof model.RootElement)) continue;
		if (selection.containsEntireContent(root)) continue;

		// Stale selection positions can briefly point past the current root
		// content right after a paste rewrites the tree (Notion-shape, deeply
		// nested div clipboard payloads). Position.parent resolves the path and
		// throws RangeError("offsetToIndex: offset N exceeds element content")
		// when that happens. We treat such ranges as not-applicable and let the
		// next selection refresh land at a valid position instead of crashing
		// the entire editor render loop.
		let startParent: model.Element | model.DocumentFragment;
		let endParent: model.Element | model.DocumentFragment;
		try {
			startParent = range.start.parent;
			endParent = range.end.parent;
		} catch {
			continue;
		}

		if (startParent === root && endParent === root) {
			for (const child of root.getChildren()) {
				if (!isSelectableRootBlock(schema, child)) continue;
				const start = child.startOffset;
				const end = child.endOffset;
				if (start == null || end == null) continue;
				if (start >= range.start.offset && end <= range.end.offset && !seen.has(child)) {
					blocks.push(child);
					seen.add(child);
				}
			}
		}
	}

	return blocks;
}

export function findCurrentRootBlock(selection: model.Selection, schema: model.Schema): model.Element | null {
	const selected = getSelectedRootBlocks(selection, schema)[0];
	if (selected) return selected;

	const position = selection.focus ?? selection.getFirstPosition();
	if (!position) return null;
	return findRootBlockAtPosition(position, schema);
}

export function findRootBlockAtPosition(position: model.Position, schema: model.Schema): model.Element | null {
	let parent: model.Element | model.DocumentFragment;
	try {
		parent = position.parent;
	} catch {
		return null;
	}
	if (parent instanceof model.DocumentFragment) return null;
	let node: model.Node | null = parent;

	while (node && !(node instanceof model.RootElement)) {
		if (node instanceof model.Element && isSelectableRootBlock(schema, node)) return node;
		const next: model.NodeParent | null = node.parent ?? null;
		node = next instanceof model.DocumentFragment ? null : next;
	}
	return null;
}

export function findAdjacentRootBlock(
	selection: model.Selection,
	schema: model.Schema,
	direction: BlockSelectionDirection,
): model.Element | null {
	const selected = getSelectedRootBlocks(selection, schema);
	const anchor = direction === 'previous' ? selected[0] : selected[selected.length - 1];
	const current = anchor ?? findCurrentRootBlock(selection, schema);
	if (!current || !(current.parent instanceof model.RootElement)) return null;

	const root = current.parent;
	const currentIndex = root.getChildIndex(current);
	if (currentIndex === null) return null;
	const step = direction === 'previous' ? -1 : 1;
	for (let index = currentIndex + step; index >= 0 && index < root.childCount; index += step) {
		const candidate = root.getChild(index);
		if (isSelectableRootBlock(schema, candidate)) return candidate;
	}
	return null;
}

export function selectRootBlock(writer: model.Writer, block: model.Element): void {
	selectRootBlocks(writer, [block]);
}

export function selectRootBlocks(writer: model.Writer, blocks: readonly model.Element[]): void {
	const ordered = orderLiveRootBlocks(writer.model.schema, blocks);
	if (ordered.length === 0) return;
	const first = ordered[0]!;
	const last = ordered[ordered.length - 1]!;
	const root = first.parent as model.RootElement;
	writer.setSelection(
		writer.createRange(
			writer.createPositionAt(root, first.startOffset ?? 0),
			writer.createPositionAt(root, last.endOffset ?? (last.startOffset ?? 0) + last.offsetSize),
		),
	);
}

export function resolveBlockTarget(editor: Editor, target?: unknown): model.Element | null {
	const root = editor.model.getRoot('main');
	if (!root) return null;
	if (target instanceof model.Element && isSelectableRootBlock(editor.model.schema, target)) return target;
	if (Number.isInteger(target)) {
		const child = root.getChild(target as number);
		return isSelectableRootBlock(editor.model.schema, child) ? child : null;
	}
	if (typeof target === 'object' && target !== null && 'index' in target) {
		const index = (target as { index?: unknown }).index;
		if (Number.isInteger(index)) {
			const child = root.getChild(index as number);
			return isSelectableRootBlock(editor.model.schema, child) ? child : null;
		}
	}
	return findCurrentRootBlock(editor.model.selection, editor.model.schema);
}

export function removeRootBlocks(writer: model.Writer, blocks: readonly model.Element[]): void {
	const live = orderLiveRootBlocks(writer.model.schema, blocks);
	if (live.length === 0) return;
	const root = live[0]!.parent as model.RootElement;
	const firstOffset = Math.min(...live.map(block => block.startOffset ?? 0));

	for (const block of [...live].sort((a, b) => (b.startOffset ?? 0) - (a.startOffset ?? 0))) {
		if (block.parent) writer.remove(block);
	}

	const next = root.getChildAtOffset(Math.min(firstOffset, Math.max(0, root.maxOffset - 1)));
	if (next instanceof model.Element && writer.model.schema.checkChild(next, '$text')) {
		writer.setSelection(writer.createPositionAt(next, 0));
		return;
	}
	const previous =
		firstOffset > 0 ? root.getChildAtOffset(Math.min(firstOffset - 1, Math.max(0, root.maxOffset - 1))) : null;
	if (previous instanceof model.Element && writer.model.schema.checkChild(previous, '$text')) {
		writer.setSelection(writer.createPositionAt(previous, previous.maxOffset));
		return;
	}
	writer.setSelection(writer.createPositionAt(root, Math.min(firstOffset, root.maxOffset)));
}

export function findRootBlockMoveTargetIndex(
	schema: model.Schema,
	blocks: readonly model.Element[],
	direction: BlockMoveDirection,
): number | null {
	const live = orderLiveRootBlocks(schema, blocks);
	if (live.length === 0) return null;
	const root = live[0]!.parent as model.RootElement;
	const first = live[0]!;
	const last = live[live.length - 1]!;
	const start = first.startOffset ?? 0;
	const end = last.endOffset ?? start + live.length;

	if (direction === 'up') {
		for (let offset = start - 1; offset >= 0; offset--) {
			const candidate = root.getChildAtOffset(offset);
			if (isSelectableRootBlock(schema, candidate)) return candidate.startOffset ?? offset;
		}
		return null;
	}

	for (let offset = end; offset < root.maxOffset; offset++) {
		const candidate = root.getChildAtOffset(offset);
		if (isSelectableRootBlock(schema, candidate)) {
			return (candidate.startOffset ?? offset) + candidate.offsetSize;
		}
	}
	return null;
}

export function moveRootBlocksToIndex(
	writer: model.Writer,
	blocks: readonly model.Element[],
	targetIndex: number,
): boolean {
	const live = orderLiveRootBlocks(writer.model.schema, blocks);
	if (live.length === 0) return false;
	const root = live[0]!.parent as model.RootElement;
	const first = live[0]!;
	const last = live[live.length - 1]!;
	const start = first.startOffset ?? 0;
	const end = last.endOffset ?? start + live.length;
	const target = Math.max(0, Math.min(Math.floor(targetIndex), root.maxOffset));

	if (target >= start && target <= end) {
		selectRootBlocks(writer, live);
		return false;
	}

	writer.move(
		writer.createRange(writer.createPositionAt(root, start), writer.createPositionAt(root, end)),
		writer.createPositionAt(root, target),
	);
	selectRootBlocks(writer, live);
	return true;
}

export function serializeRootBlocks(editor: Editor, blocks: readonly model.Element[]): SerializedSelectedBlocks | null {
	if (blocks.length === 0) return null;
	return {
		html: serializeBlocksToHtml(editor, blocks),
		text: serializeBlocksToText(blocks),
	};
}

function serializeBlocksToHtml(editor: Editor, blocks: readonly model.Element[]): string {
	const tempModel = new model.Document();
	const tempRoot = tempModel.createRoot();
	tempModel.change(
		writer => {
			for (const block of blocks) {
				writer.append(writer.cloneElement(block, true), tempRoot);
			}
		},
		{ isUndoable: false },
	);

	const viewDocument = new view.ViewDocument();
	const viewRoot = viewDocument.createRoot('main');
	const mapper = new conversion.Mapper();
	editor.conversion.syncModelRootToView(
		tempModel,
		viewDocument,
		viewRoot,
		'main',
		editor.conversion.dataDowncast,
		mapper,
	);

	const fragment = new view.ViewDocumentFragment();
	viewDocument.change(writer => {
		while (viewRoot.childCount > 0) {
			const child = viewRoot.getChild(0)!;
			writer.remove(child);
			writer.append(fragment, child);
		}
	});
	return editor.data.processor.toData(fragment);
}

function serializeBlocksToText(blocks: readonly model.Element[]): string {
	const parts: string[] = [];
	for (const block of blocks) {
		const range = model.Range.createIn(block);
		let blockText = '';
		for (const step of range.getWalker()) {
			if (step.type === 'text') blockText += step.item.data;
		}
		parts.push(blockText);
	}
	return parts.join('\n');
}

function orderLiveRootBlocks(schema: model.Schema, blocks: readonly model.Element[]): model.Element[] {
	const seen = new Set<model.Element>();
	const root = blocks.find(block => block.parent instanceof model.RootElement)?.parent;
	if (!(root instanceof model.RootElement)) return [];
	return blocks
		.filter(block => {
			if (block.parent !== root || !isSelectableRootBlock(schema, block) || seen.has(block)) return false;
			seen.add(block);
			return true;
		})
		.sort((a, b) => (a.startOffset ?? 0) - (b.startOffset ?? 0));
}
