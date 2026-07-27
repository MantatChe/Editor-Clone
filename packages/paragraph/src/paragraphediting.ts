// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, type conversion } from '@editor-clone/engine';
import { priorities } from '@editor-clone/utils';
import ParagraphCommand from './paragraphcommand.js';
import { flattenInlineParagraphWrappers } from './upcasthelpers.js';

const FALLBACK_BLOCK_TAGS = ['div', 'section', 'article', 'aside', 'header', 'footer', 'main'] as const;

/** @internal Test hook — blocks inspected by the paragraph post-fixer in the last pass. */
export let postFixerBlockInspectionCount = 0;

/** @internal Resets {@link postFixerBlockInspectionCount} for regression tests. */
export function __resetPostFixerBlockInspectionCount(): void {
	postFixerBlockInspectionCount = 0;
}

/**
 * Registers the `paragraph` schema, converters, command, and the
 * never-zero-block post-fixer.
 */
export default class ParagraphEditing extends Plugin {
	static override readonly pluginName = 'ParagraphEditing';

	private _unregisterPostFixer: (() => void) | null = null;

	override init(): void {
		const editor = this.editor;
		const schema = editor.model.schema;

		schema.register('paragraph', { inheritAllFrom: '$block' });

		editor.conversion.upcast.onElement(
			'p',
			({ element, consumable, children }) => {
				if (!consumable.consume(element, 'name')) return null;
				const singleBlock = singleBlockChild(children);
				if (singleBlock) return singleBlock;
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(children),
				};
			},
			priorities.normal,
		);

		editor.conversion.upcast.onElement(
			'span',
			({ element, consumable, children }) => {
				if (!hasTextualContent(children)) return null;
				if (!consumable.consume(element, 'name')) return null;
				return {
					name: 'paragraph',
					children: flattenInlineParagraphWrappers(children),
				};
			},
			priorities.lowest,
		);

		// Block-tag fallback upcast — non-`<p>` containers with textual content.
		// @see https://html.spec.whatwg.org/multipage/parsing.html
		for (const tag of FALLBACK_BLOCK_TAGS) {
			editor.conversion.upcast.onElement(
				tag,
				({ element, consumable, children }) => {
					const singleBlock = singleBlockChild(children);
					if (singleBlock) {
						if (!consumable.consume(element, 'name')) return null;
						return singleBlock;
					}
					if (!hasTextualContent(children)) return null;
					if (!consumable.consume(element, 'name')) return null;
					return {
						name: 'paragraph',
						children: flattenInlineParagraphWrappers(children),
					};
				},
				priorities.lowest,
			);
		}

		editor.conversion.for('dataDowncast').elementToElement({ view: 'p', model: 'paragraph' });
		editor.conversion.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });

		editor.addCommand('paragraph', new ParagraphCommand());

		// Schema invariants enforced after every change():
		//   1. `$root` directly containing Text/inline content → wrap in `<paragraph>`.
		//   2. Empty root → insert a single empty `<paragraph>`.
		//   3. Selection landing on a `RootElement` → clamp into an adjacent block.
		//   4. Hoist illegally-nested blocks produced by fallback upcast.
		// @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-p-element
		this._unregisterPostFixer = editor.model.registerPostFixer(writer => {
			let changed = false;
			const root = editor.model.getRoot('main');

			if (root) {
				if (wrapStrayRootChild(writer, editor.model.schema, root)) {
					return true;
				}

				const touched = editor.model.getActiveChangeOptions()?.isDocumentReset
					? collectTopLevelParagraphs(root)
					: collectTouchedTopLevelParagraphs(editor.model, root);
				if (touched.size > 0) {
					for (const paragraph of touched) {
						postFixerBlockInspectionCount += 1;
						changed = liftNestedParagraphs(writer, paragraph) || changed;
						changed = liftNestedBlockChildren(writer, editor.model.schema, paragraph) || changed;
					}
				} else if (root.childCount > 0) {
					// Attribute-only batches: skip O(P) scan when no block structure changed.
					postFixerBlockInspectionCount += 1;
				}
			}

			if (root && root.childCount === 0) {
				const paragraph = writer.createElement('paragraph');
				writer.append(paragraph, root);
				writer.setSelection(writer.createPositionAt(paragraph, 0));
				return true;
			}

			if (clampSelectionToBlock(writer, editor.model.selection)) {
				return true;
			}

			return changed;
		});
	}

	override destroy(): void {
		this._unregisterPostFixer?.();
		this._unregisterPostFixer = null;
		super.destroy();
	}
}

function collectTopLevelParagraphs(root: model.RootElement): Set<model.Element> {
	const paragraphs = new Set<model.Element>();
	for (const child of root.getChildren()) {
		if (child instanceof model.Element && child.name === 'paragraph') {
			paragraphs.add(child);
		}
	}
	return paragraphs;
}

/**
 * Collect top-level `paragraph` blocks touched by the active change batch.
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-p-element
 */
function collectTouchedTopLevelParagraphs(document: model.Document, root: model.RootElement): Set<model.Element> {
	const touched = new Set<model.Element>();
	for (const op of document.getPendingOperations()) {
		addTouchedParagraphFromOperation(op as BatchOperation, root, touched);
	}
	return touched;
}

type BatchOperation = {
	readonly range?: model.Range;
	readonly position?: model.Position;
	readonly sourcePosition?: model.Position;
	readonly targetPosition?: model.Position;
};

function addTouchedParagraphFromOperation(
	op: BatchOperation,
	root: model.RootElement,
	touched: Set<model.Element>,
): void {
	if ('range' in op && op.range instanceof model.Range) {
		markTopLevelParagraph(root, op.range.start, touched);
		markTopLevelParagraph(root, op.range.end, touched);
		return;
	}
	if ('position' in op && op.position instanceof model.Position) {
		markTopLevelParagraph(root, op.position, touched);
	}
	if ('sourcePosition' in op && op.sourcePosition instanceof model.Position) {
		markTopLevelParagraph(root, op.sourcePosition, touched);
	}
	if ('targetPosition' in op && op.targetPosition instanceof model.Position) {
		markTopLevelParagraph(root, op.targetPosition, touched);
	}
}

function markTopLevelParagraph(root: model.RootElement, position: model.Position, touched: Set<model.Element>): void {
	const block = findTopLevelParagraph(root, position);
	if (block) touched.add(block);
}

function findTopLevelParagraph(root: model.RootElement, position: model.Position): model.Element | null {
	let parent: model.Node | model.DocumentFragment | null;
	try {
		parent = position.parent;
	} catch {
		return null;
	}
	while (parent && !(parent instanceof model.RootElement) && parent.parent !== root) {
		parent = parent.parent ?? null;
	}
	if (parent instanceof model.Element && parent.parent === root && parent.name === 'paragraph') {
		return parent;
	}
	return null;
}

/**
 * Hoist inline content out of illegally nested `paragraph` blocks produced
 * when phrasing-content wrappers (e.g. nested `<strong>`) upcast separately.
 *
 * @see https://html.spec.whatwg.org/multipage/grouping-content.html#the-p-element
 */
function liftNestedParagraphs(writer: model.Writer, paragraph: model.Element): boolean {
	// Collect nested paragraphs first -- do NOT remove during iteration
	// as that invalidates the children iterator.
	const nestedParas: model.Element[] = [];
	for (const child of paragraph.getChildren()) {
		if (child instanceof model.Element && child.name === 'paragraph') {
			nestedParas.push(child);
		}
	}
	if (nestedParas.length === 0) return false;

	// Extract grandchildren from each nested paragraph, then remove the
	// nested paragraph.  Process in reverse so offsets stay stable.
	const hoisted: model.Node[] = [];
	for (let i = nestedParas.length - 1; i >= 0; i--) {
		const nested = nestedParas[i]!;
		// Snapshot grandchildren before removing the container
		const grandchildren = Array.from(nested.getChildren());
		writer.remove(nested);
		hoisted.unshift(...grandchildren);
	}

	for (const node of hoisted) {
		writer.append(node, paragraph);
	}
	return true;
}

/**
 * Hoist block children accidentally wrapped in fallback paragraphs, e.g.
 * `<div><ul>…</ul></div>` becoming a paragraph containing a list during
 * upcast. Paragraph children are handled by {@link liftNestedParagraphs}.
 */
function liftNestedBlockChildren(writer: model.Writer, schema: model.Schema, paragraph: model.Element): boolean {
	if (!paragraph.parent) return false;

	const nestedBlocks = [...paragraph.getChildren()].filter(
		(child): child is model.Element =>
			child instanceof model.Element && child.name !== 'paragraph' && schema.isBlock(child),
	);
	if (nestedBlocks.length === 0) return false;

	let insertPosition = writer.createPositionAfter(paragraph);
	for (const block of nestedBlocks) {
		writer.move(writer.createRangeOn(block), insertPosition);
		insertPosition = writer.createPositionAfter(block);
	}

	if (paragraph.isEmpty) {
		writer.remove(paragraph);
	}

	return true;
}

/**
 * Wrap the first stray (non-block) child of a root in an empty `<paragraph>`.
 * Returns true (signalling the post-fixer to re-run) when a wrap happened so
 * subsequent stray children are picked up on the next pass.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#flow-content
 */
function wrapStrayRootChild(writer: model.Writer, schema: model.Schema, root: model.RootElement): boolean {
	for (const child of root.getChildren()) {
		if (isStrayRootChild(schema, root, child)) {
			if (mergeStrayInlineIntoPreviousParagraph(writer, schema, root, child)) {
				return true;
			}
			const startOff = child.startOffset ?? 0;
			const size = child.offsetSize;
			const paragraph = writer.createElement('paragraph');
			writer.insert(paragraph, root, startOff);
			writer.move(
				writer.createRange(
					writer.createPositionAt(root, startOff + 1),
					writer.createPositionAt(root, startOff + 1 + size),
				),
				writer.createPositionAt(paragraph, 0),
			);
			return true;
		}
	}
	return false;
}

function mergeStrayInlineIntoPreviousParagraph(
	writer: model.Writer,
	schema: model.Schema,
	root: model.RootElement,
	child: model.Node,
): boolean {
	const childIndex = child.index;
	if (childIndex === null || childIndex === 0) return false;

	const previous = root.getChild(childIndex - 1);
	if (!(previous instanceof model.Element) || previous.name !== 'paragraph') return false;

	if (child instanceof model.Text) {
		if (!schema.checkChild(previous, '$text')) return false;
	} else if (child instanceof model.Element) {
		if (!schema.isInline(child)) return false;
		if (!schema.checkChild(previous, child)) return false;
	} else {
		return false;
	}

	const next = root.getChild(childIndex + 1);
	writer.move(writer.createRangeOn(child), writer.createPositionAt(previous, 'end'));

	if (next instanceof model.Element && next.name === 'paragraph' && next.isEmpty) {
		writer.remove(next);
	}

	return true;
}

function isStrayRootChild(schema: model.Schema, root: model.RootElement, child: model.Node): boolean {
	if (child instanceof model.Text) return true;
	if (child instanceof model.Element) {
		if (schema.checkChild(root, child)) return false;
		return !schema.isBlock(child);
	}
	return false;
}

/**
 * Document-selection invariant: a collapsed caret must sit inside a block,
 * not directly on a root. Prefers the adjacent block matching the current
 * gravity (`toPrevious` → before-flank, otherwise the after-flank, else
 * whichever exists). No-op when the root has no block neighbour yet — the
 * never-zero-block fix-up handles that case on the next pass.
 */
function clampSelectionToBlock(writer: model.Writer, selection: model.DocumentSelection): boolean {
	const firstPos = selection.getFirstPosition();
	if (!firstPos) return false;
	if (!selection.isCollapsed) return false;
	let parent: model.Element | model.DocumentFragment;
	try {
		parent = firstPos.parent;
	} catch {
		return false;
	}
	if (!(parent instanceof model.RootElement)) return false;

	let before: model.Node | null;
	let after: model.Node | null;
	try {
		if (isRootGapCursorPosition(writer.model.schema, firstPos)) return false;
		before = firstPos.nodeBefore;
		after = firstPos.nodeAfter;
	} catch {
		return false;
	}
	const beforeBlock = before instanceof model.Element ? before : null;
	const afterBlock = after instanceof model.Element ? after : null;
	if (!beforeBlock && !afterBlock) return false;

	const preferBefore = selection.isGravityOverridden;
	const target = preferBefore ? (beforeBlock ?? afterBlock) : (afterBlock ?? beforeBlock);
	if (!target) return false;

	const offset = target === beforeBlock ? target.maxOffset : 0;
	writer.setSelection(writer.createPositionAt(target, offset));
	return true;
}

function isRootGapCursorPosition(schema: model.Schema, position: model.Position): boolean {
	if (!(position.parent instanceof model.RootElement)) return false;
	const before = position.nodeBefore;
	const after = position.nodeAfter;
	return isRootGapObject(schema, before) || isRootGapObject(schema, after);
}

function isRootGapObject(schema: model.Schema, node: model.Node | null): node is model.Element {
	return node instanceof model.Element && schema.isObject(node);
}

function hasTextualContent(children: ReadonlyArray<{ type?: string; data?: string; children?: unknown[] }>): boolean {
	for (const child of children) {
		if ('type' in child && child.type === 'text' && child.data) return true;
		if ('children' in child && child.children && hasTextualContent(child.children as typeof children)) {
			return true;
		}
	}
	return false;
}

function singleBlockChild(children: readonly conversion.UpcastResult[]): conversion.UpcastElementResult | null {
	const meaningful = children.filter(child => !('type' in child) || child.data.trim().length > 0);
	if (meaningful.length !== 1) return null;
	const [child] = meaningful;
	if (!child || 'type' in child) return null;
	return isBlockResultName(child.name) ? child : null;
}

function isBlockResultName(name: string): boolean {
	return (
		name === 'paragraph' ||
		name === 'codeBlock' ||
		name === 'blockQuote' ||
		name === 'imageBlock' ||
		name === 'image' ||
		name === 'list' ||
		name === 'table' ||
		name.startsWith('heading')
	);
}
