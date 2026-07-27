// SPDX-License-Identifier: MIT

import { Emitter, type EmitterEventInfo } from '@editor-clone/utils';
import { priorities, type PriorityString } from '@editor-clone/utils';
import { Element } from '../model/element.js';
import { Text } from '../model/text.js';
import type { Node } from '../model/node.js';
import type { DiffItem, DiffItemAttribute, DiffItemInsert, DiffItemMarker, DiffItemRemove } from '../model/differ.js';
import { Position } from '../model/position.js';
import type { Range } from '../model/range.js';
import { RootElement } from '../model/rootelement.js';
import ViewElement from '../view/element.js';
import ViewText from '../view/text.js';
import AttributeElement from '../view/attributeelement.js';
import type ViewNode from '../view/node.js';
import type { DowncastWriter } from '../view/downcastwriter.js';
import ViewPosition, { viewPositionContribution } from '../view/position.js';
import type Mapper from './mapper.js';
import {
	createDowncastApi,
	getNodesAtPosition,
	insertViewNodeAtModelPosition,
	type DowncastConversionApi,
	walkRangeAttributeTargets,
} from './downcasthelpers.js';

export type DowncastInsertCallback = DowncastConverterCallback;

export type DowncastConverterCallback = (
	eventInfo: EmitterEventInfo,
	data: DowncastEventData,
	conversionApi: DowncastConversionApi,
) => void;

export interface DowncastEventData {
	item: Node;
	range?: Range;
	key?: string;
	oldValue?: unknown;
	newValue?: unknown;
	markerName?: string;
	affectsData?: boolean;
	/** Selection conversion payload (fired by {@link DowncastDispatcher.convertSelection}). */
	ranges?: readonly Range[];
	/** Selection direction for the `'selection'` event. */
	isBackward?: boolean;
}

/**
 * Dispatches model changes (from `change:data` events) to registered
 * downcast converters that produce view tree mutations. One dispatcher is
 * driven per pipeline (data / editing); each `convertChanges` call owns a
 * fresh consumable ledger.
 *
 * @see https://w3c.github.io/editing/docs/editing.html#events-inputevents
 * @see https://dom.spec.whatwg.org/#mutation-observers — DOM mutation batching model.
 */
export class DowncastDispatcher extends Emitter {
	/**
	 * Process a batch of diff items inside a single view `change()` block.
	 * The conversion API (including its consumable ledger) lives for the
	 * lifetime of this call only.
	 */
	convertChanges(
		changes: DiffItem[],
		writer: DowncastWriter,
		mapper: Mapper,
		viewRoot: ViewElement,
		modelRoot: RootElement,
		reusableApi?: DowncastConversionApi,
	): void {
		const api = reusableApi ?? createDowncastApi(writer, mapper, this);
		if (reusableApi) {
			reusableApi.consumable.reset();
		}

		const insertedElementsInBatch = this._collectInsertedElementsInBatch(changes, mapper, modelRoot);
		for (const change of changes) {
			switch (change.type) {
				case 'insert':
					this.convertInsert(change, api, viewRoot, modelRoot, insertedElementsInBatch);
					break;
				case 'remove':
					this.convertRemove(change, api, mapper);
					break;
				case 'attribute':
					this.convertAttribute(change, api);
					break;
				case 'marker':
					this.convertMarker(change, api);
					break;
			}
		}
	}

	convertInsert(
		diff: DiffItemInsert,
		api: DowncastConversionApi,
		viewRoot: ViewElement,
		modelRoot: RootElement,
		insertedElementsInBatch: WeakSet<Element> = new WeakSet(),
	): void {
		const nodes = this._resolveInsertedNodes(diff, api.mapper, modelRoot);
		// Advance the model anchor for each inserted node so multi-node
		// inserts land in the correct view-tree order (audit perf P3).
		for (const node of nodes) {
			const unboundAncestor = this._topmostUnboundInsertAncestor(node, api.mapper);
			if (unboundAncestor && unboundAncestor !== node) {
				if (insertedElementsInBatch.has(unboundAncestor)) {
					// The differ can report child inserts before the enclosing
					// element insert in the same batch (e.g. DataController#setData:
					// text/image children, then root remove, then paragraph insert).
					// Converting the ancestor from the child diff would insert it
					// into the old view tree, and a later remove at the same root
					// offset would delete it again. Let the ancestor's own insert
					// diff convert the complete subtree after removals settle.
					continue;
				}
				this._insertConvertedNode(unboundAncestor, diff, api, viewRoot);
				continue;
			}
			this._insertConvertedNode(node, diff, api, viewRoot);
		}
	}

	private _collectInsertedElementsInBatch(
		changes: readonly DiffItem[],
		mapper: Mapper,
		modelRoot: RootElement,
	): WeakSet<Element> {
		const elements = new WeakSet<Element>();
		for (const change of changes) {
			if (change.type !== 'insert') continue;
			for (const node of this._resolveInsertedNodes(change, mapper, modelRoot)) {
				if (node instanceof Element) elements.add(node);
			}
		}
		return elements;
	}

	private _insertConvertedNode(
		node: Node,
		diff: DiffItemInsert,
		api: DowncastConversionApi,
		viewRoot: ViewElement,
	): void {
		const parent = node.parent;
		if (!parent) return;
		const stepPos = Position.fromParentAndOffset(parent, node.startOffset ?? diff.position.offset);
		const viewNode = this.convertNode(node, api);
		if (viewNode && !viewNode.parent) {
			insertViewNodeAtModelPosition(api.writer, api.mapper, viewRoot, stepPos, viewNode);
		}
		// Trigger `attribute:*` per inline attribute so wrappers (bold,
		// italic, …) materialize for fresh Text inserts. `convertChildren`
		// already does this for nested converts; without the same call here
		// `_insertExtendText`-style inserts would lose their `<strong>`.
		if (node instanceof Text && viewNode instanceof ViewText && viewNode.parent) {
			this.applyTextAttributes(node, viewNode, api);
		} else if (node instanceof Element && viewNode instanceof ViewElement && viewNode.parent) {
			this.applyElementAttributes(node, viewNode, api);
		}
	}

	private _topmostUnboundInsertAncestor(node: Node, mapper: Mapper): Element | null {
		let parent = node.parent;
		let top: Element | null = null;
		while (parent instanceof Element) {
			if (parent.name === '$root' || mapper.hasModelBinding(parent)) break;
			top = parent;
			parent = parent.parent;
		}
		return top;
	}

	/**
	 * Resolve the live model nodes represented by an insert diff.
	 *
	 * Most insert diffs point at their final live position and
	 * {@link getNodesAtPosition} is enough. Text surgery in one batch can,
	 * however, produce stale insert offsets from intermediate operations:
	 * selecting the middle of a bold text run splits out a right-hand text node
	 * at its original offset, then later removes the selected middle. The final
	 * node is still live but its diff offset is now past the paragraph end.
	 *
	 * In that case, fall back to contiguous, not-yet-bound live model nodes with
	 * the requested name/length. Those are precisely the nodes that still need
	 * an editing view counterpart in this batch.
	 */
	private _resolveInsertedNodes(diff: DiffItemInsert, mapper: Mapper, modelRoot: RootElement): Node[] {
		let direct: Node[] = [];
		try {
			direct = getNodesAtPosition(modelRoot, diff.position, diff.length);
		} catch {
			// Insert diffs may carry operation-time positions that no longer
			// resolve after earlier operations in the same batch removed or merged
			// ancestors. Skip the direct path and fall through to the live-node
			// fallback when a parent can still be resolved.
		}
		if (direct.length > 0 && direct.some(node => !mapper.hasModelBinding(node))) {
			return direct;
		}

		let parent: Element | null = null;
		try {
			const resolvedParent = diff.position.parent;
			parent = resolvedParent instanceof Element ? resolvedParent : null;
		} catch {
			return direct;
		}
		if (!(parent instanceof Element)) return direct;

		const targetOffset = Math.min(diff.position.offset, parent.maxOffset);
		const candidates: Array<{ start: number; nodes: Node[] }> = [];
		const children = [...parent.getChildren()];

		for (let i = 0; i < children.length; i++) {
			const first = children[i]!;
			if (!this._isUnboundInsertCandidate(first, diff, mapper)) continue;

			let total = 0;
			const run: Node[] = [];
			for (let j = i; j < children.length; j++) {
				const child = children[j]!;
				if (!this._isUnboundInsertCandidate(child, diff, mapper)) break;
				total += child.offsetSize;
				run.push(child);
				if (total === diff.length) {
					candidates.push({ start: first.startOffset ?? 0, nodes: run.slice() });
					break;
				}
				if (total > diff.length) break;
			}
		}

		if (candidates.length === 0) return direct;
		candidates.sort((a, b) => {
			const ad = Math.abs(a.start - targetOffset);
			const bd = Math.abs(b.start - targetOffset);
			if (ad !== bd) return ad - bd;
			return b.start - a.start;
		});
		return candidates[0]!.nodes;
	}

	private _isUnboundInsertCandidate(node: Node, diff: DiffItemInsert, mapper: Mapper): boolean {
		if (mapper.hasModelBinding(node)) return false;
		if (diff.name === '$text') return node instanceof Text;
		return node instanceof Element && node.name === diff.name;
	}

	/**
	 * Remove `diff.length` view nodes starting at the mapped position and
	 * unbind their full subtrees from the mapper.
	 *
	 * Honors the consumable gate: a listener that does not consume
	 * `name` on the synthesized item blocks the default remove path
	 * (mirrors the insert contract; audit arch M1).
	 *
	 * @see https://dom.spec.whatwg.org/#concept-node-remove
	 */
	convertRemove(diff: DiffItemRemove, api: DowncastConversionApi, mapper: Mapper): void {
		const removeSentinel = { kind: 'remove', name: diff.name } as unknown as Node;
		const eventData: DowncastEventData = { item: removeSentinel };
		const info = this.fire(`remove:${diff.name}`, eventData, api);
		if (info.stopped) return;
		if (!api.consumable.consume(removeSentinel, 'name')) return;

		// DiffItem positions are the original Operation positions captured
		// at op-creation time and may resolve to nodes that have already
		// been moved across the tree or replaced by subsequent operations.
		// When the mapper cannot compute a view position, fall back to
		// finding view nodes for model neighbours still in the live tree.
		let viewPos: ViewPosition | null = null;
		try {
			viewPos = mapper.toViewPosition(diff.position);
		} catch {
			viewPos = this._inferRemovePosition(diff, mapper);
		}
		if (!viewPos) return;
		const parent = viewPos.parent;
		if (!('getChild' in parent) || typeof parent.getChild !== 'function') return;
		const viewParent = parent as ViewElement;

		// `diff.length` walks model offsets; each iteration peels one
		// view child off at the same start index (siblings shift left).
		let remaining = diff.length;
		let startIdx = offsetToIndex(viewParent, viewPos.offset);
		let rootLevelRemove = false;
		try {
			rootLevelRemove = diff.position.parent instanceof RootElement;
		} catch {
			rootLevelRemove = false;
		}
		if (startIdx >= viewParent.childCount && rootLevelRemove && viewParent.childCount > 0) {
			// Root-level multi-child deletes are reported in operation-time
			// offsets. Earlier removes in the same batch shift the remaining
			// siblings left, so a later remove at the original end offset should
			// still peel the last live view child rather than becoming a no-op.
			startIdx = viewParent.childCount - 1;
		}
		while (remaining > 0) {
			const child = viewParent.getChild(startIdx);
			if (!child) break;
			const consumed = viewPositionContribution(child);
			this._unbindBoundary(mapper, child);
			api.writer.remove(child);
			remaining -= consumed;
		}
	}

	/**
	 * Fallback: infer a view remove position when {@link Mapper.toViewPosition}
	 * cannot map the diff's position (e.g. after a text replace in the same
	 * batch that moved the original model node away).
	 *
	 * Uses nearby model nodes that still have view bindings to locate the
	 * correct view offset, then peels `diff.length` offset-size from there.
	 */
	private _inferRemovePosition(diff: DiffItemRemove, mapper: Mapper): ViewPosition | null {
		// Walk adjacent model nodes around the diff position to find one
		// with a view binding; use it as an anchor for removal.
		let candidate: Node | null | undefined;
		try {
			candidate = diff.position.textNode ?? diff.position.nodeBefore ?? diff.position.nodeAfter;
		} catch {
			return null;
		}
		if (!candidate) return null;

		const viewNode =
			candidate instanceof Element
				? mapper.toViewElement(candidate)
				: candidate instanceof Text
					? mapper.toViewText(candidate)
					: null;
		if (!viewNode?.parent) return null;

		const viewParent = viewNode.parent;
		const idx = [...viewParent.getChildren()].indexOf(viewNode);
		if (idx === -1) return null;

		// Compute the cumulative offset up to `idx`, then advance past
		// the anchor node if the diff position was after it.
		let off = 0;
		let i = 0;
		for (const child of viewParent.getChildren()) {
			if (i >= idx) break;
			off += viewPositionContribution(child);
			i++;
		}
		if (diff.position.nodeBefore === candidate) {
			off += viewPositionContribution(viewNode);
		}
		return new ViewPosition(viewParent, off);
	}

	convertAttribute(diff: DiffItemAttribute, api: DowncastConversionApi): void {
		// Attribute diff ranges are captured at op-creation time; structural
		// changes later in the same batch can leave them unresolvable in the
		// post-batch document (see Differ coordinate-frame contract).
		let nodes: Node[];
		try {
			nodes = walkRangeAttributeTargets(diff.range);
		} catch {
			return;
		}
		for (const node of nodes) {
			const eventData: DowncastEventData = {
				item: node,
				range: diff.range,
				key: diff.key,
				oldValue: diff.oldValue,
				newValue: diff.newValue,
			};
			const eventName = `attribute:${diff.key}`;
			const info = this.fire(eventName, eventData, api);
			if (info.stopped) continue;
			if (api.consumable.test(node, `attribute:${diff.key}`)) {
				this._applyDefaultAttribute(diff, node, api);
			}
		}
	}

	convertMarker(diff: DiffItemMarker, api: DowncastConversionApi): void {
		const markerData = (range: Range): DowncastEventData =>
			({
				markerName: diff.name,
				range,
				affectsData: diff.affectsData,
				item: this._markerSentinel(diff.name),
			}) as DowncastEventData;

		if (diff.oldRange && diff.newRange) {
			this._fireMarkerNameEvents('removeMarker', diff.name, markerData(diff.oldRange), api, 'full-to-group');
			this.fire('removeMarker', markerData(diff.oldRange), api);
			this.fire('addMarker', markerData(diff.newRange), api);
			this._fireMarkerNameEvents('addMarker', diff.name, markerData(diff.newRange), api, 'group-to-full');
			return;
		}
		if (diff.newRange && !diff.oldRange) {
			this.fire('addMarker', markerData(diff.newRange), api);
			this._fireMarkerNameEvents('addMarker', diff.name, markerData(diff.newRange), api, 'group-to-full');
		} else if (!diff.newRange && diff.oldRange) {
			this._fireMarkerNameEvents('removeMarker', diff.name, markerData(diff.oldRange), api, 'full-to-group');
			this.fire('removeMarker', markerData(diff.oldRange), api);
		}
	}

	private _fireMarkerNameEvents(
		prefix: 'addMarker' | 'removeMarker',
		markerName: string,
		data: DowncastEventData,
		api: DowncastConversionApi,
		order: 'group-to-full' | 'full-to-group',
	): void {
		const names = markerEventNames(markerName);
		if (order === 'full-to-group') names.reverse();
		for (const name of names) {
			this.fire(`${prefix}:${name}`, data, api);
		}
	}

	/**
	 * Fire the `'selection'` event so converters can synchronize the view
	 * selection. Output-direction guards (e.g. `viewDocument.isComposing`)
	 * are enforced by the caller (see {@link Conversion.bindModelToView}).
	 *
	 * @see https://w3c.github.io/editing/docs/execCommand/#selection
	 */
	convertSelection(modelSelectionRanges: readonly Range[], api: DowncastConversionApi, isBackward = false): void {
		this.fire('selection', { ranges: modelSelectionRanges, isBackward } as unknown as DowncastEventData, api);
	}

	convertNode(item: Node, api: DowncastConversionApi): ViewNode | null {
		const eventName = item instanceof Element ? `insert:${item.name}` : 'insert:$text';
		const data: DowncastEventData = { item };
		const info = this.fire(eventName, data, api);
		if (info.stopped) {
			// A listener explicitly stopped propagation — view mutation is
			// the listener's responsibility. Return whatever the mapper
			// recorded (or null if nothing bound).
			if (item instanceof Element) return api.mapper.toViewElement(item) ?? null;
			if (item instanceof Text) return api.mapper.toViewText(item) ?? null;
			return null;
		}

		if (item instanceof Element) {
			const bound = api.mapper.toViewElement(item);
			if (bound) {
				this.applyElementAttributes(item, bound, api);
				return bound;
			}
			if (api.consumable.test(item, 'name')) {
				const viewElement = this._defaultElementDowncast(item, api);
				if (viewElement instanceof ViewElement) {
					this.applyElementAttributes(item, viewElement, api);
				}
				return viewElement;
			}
		}
		if (item instanceof Text) {
			const bound = api.mapper.toViewText(item);
			if (bound) return bound;
			if (api.consumable.test(item, 'name')) {
				return this._defaultTextDowncast(item, api);
			}
		}
		return null;
	}

	onInsert(name: string, callback: DowncastConverterCallback, priority: PriorityString = priorities.normal): void {
		this.on(`insert:${name}`, callback as (info: EmitterEventInfo, ...args: unknown[]) => void, { priority });
	}

	onRemove(name: string, callback: DowncastConverterCallback, priority: PriorityString = priorities.normal): void {
		this.on(`remove:${name}`, callback as (info: EmitterEventInfo, ...args: unknown[]) => void, { priority });
	}

	onAttribute(key: string, callback: DowncastConverterCallback, priority: PriorityString = priorities.normal): void {
		this.on(`attribute:${key}`, callback as (info: EmitterEventInfo, ...args: unknown[]) => void, { priority });
	}

	onAddMarker(name: string, callback: DowncastConverterCallback, priority: PriorityString = priorities.normal): void {
		this.on(`addMarker:${name}`, callback as (info: EmitterEventInfo, ...args: unknown[]) => void, { priority });
	}

	onRemoveMarker(
		name: string,
		callback: DowncastConverterCallback,
		priority: PriorityString = priorities.normal,
	): void {
		this.on(`removeMarker:${name}`, callback as (info: EmitterEventInfo, ...args: unknown[]) => void, { priority });
	}

	onSelection(callback: DowncastConverterCallback, priority: PriorityString = priorities.normal): void {
		this.on('selection', callback as (info: EmitterEventInfo, ...args: unknown[]) => void, { priority });
	}

	private _defaultElementDowncast(item: Element, api: DowncastConversionApi): ViewNode | null {
		if (!api.consumable.consume(item, 'name')) return null;
		const viewElement = api.writer.createContainerElement(item.name);
		api.mapper.bindElements(item, viewElement);
		api.convertChildren(item, viewElement);
		return viewElement;
	}

	/**
	 * Re-fire `attribute:*` per key for model element attributes after the
	 * element converter has bound a view element. This lets block features
	 * such as alignment materialize attributes during full downcast, not only
	 * after incremental attribute changes.
	 */
	applyElementAttributes(modelElement: Element, _viewElement: ViewElement, api: DowncastConversionApi): void {
		for (const [key, value] of modelElement.getAttributes()) {
			if (value === null || value === undefined || value === false) continue;
			const attrData: DowncastEventData = {
				item: modelElement,
				key,
				newValue: value,
				oldValue: null,
			};
			this.fire(`attribute:${key}`, attrData, api);
		}
	}

	/**
	 * Re-fire `attribute:*` per key after a text node is appended into the
	 * view, so wrappers materialize once the view text has a parent. Stops
	 * firing if a listener calls `info.stop()` (audit perf M3).
	 */
	applyTextAttributes(modelText: Text, viewText: ViewText, api: DowncastConversionApi): void {
		for (const [key, value] of modelText.getAttributes()) {
			if (value === null || value === undefined || value === false) continue;
			const attrData: DowncastEventData = {
				item: modelText,
				key,
				newValue: value,
				oldValue: null,
			};
			const info = this.fire(`attribute:${key}`, attrData, api);
			if (info.stopped) continue;
		}
		void viewText;
	}

	private _defaultTextDowncast(item: Text, api: DowncastConversionApi): ViewNode | null {
		if (!api.consumable.consume(item, 'name')) return null;
		const viewText = api.writer.createText(item.data);
		api.mapper.bindText(item, viewText);
		return viewText;
	}

	/**
	 * Default attribute downcast: wraps text in a `<span data-editor-clone-${key}>`
	 * on set, and unwraps that span on clear. Real feature converters
	 * (`attributeToElement` / `attributeToAttribute`) override this via
	 * earlier consume.
	 */
	private _applyDefaultAttribute(diff: DiffItemAttribute, node: Node, api: DowncastConversionApi): void {
		if (!(node instanceof Text)) return;
		if (!api.consumable.consume(node, `attribute:${diff.key}`)) return;

		const viewText = api.mapper.toViewText(node);
		if (!viewText?.parent) return;

		const range = api.writer.createRange(
			api.writer.createPositionBefore(viewText),
			api.writer.createPositionAfter(viewText),
		);

		const cleared = diff.newValue === null || diff.newValue === undefined || diff.newValue === false;
		if (cleared) {
			// Look for the immediate wrapper carrying our marker attribute.
			const wrapper = viewText.parent;
			if (
				wrapper instanceof AttributeElement &&
				wrapper.getAttribute(`data-editor-clone-${diff.key}`) !== undefined
			) {
				api.writer.unwrap(range, wrapper);
			}
			return;
		}

		const attrEl = api.writer.createAttributeElement('span', 10, {
			[`data-editor-clone-${diff.key}`]: String(diff.newValue),
		});
		api.writer.wrap(range, attrEl);
	}

	private _unbindBoundary(mapper: Mapper, viewChild: ViewNode): void {
		if (viewChild instanceof ViewText) {
			const modelText = mapper.toModelText(viewChild);
			if (modelText) mapper.unbindModelSubtree(modelText);
			return;
		}
		const asElement = viewChild as ViewElement;
		const modelEl = mapper.toModelElement(asElement);
		if (modelEl) mapper.unbindModelSubtree(modelEl);
	}

	private readonly _markerSentinels = new Map<string, Node>();
	private _markerSentinel(name: string): Node {
		let s = this._markerSentinels.get(name);
		if (!s) {
			s = { kind: 'marker', name } as unknown as Node;
			this._markerSentinels.set(name, s);
		}
		return s;
	}
}

function markerEventNames(markerName: string): string[] {
	const parts = markerName.split(':').filter(Boolean);
	if (parts.length === 0) return [markerName];

	const names: string[] = [];
	for (let i = 1; i <= parts.length; i++) {
		names.push(parts.slice(0, i).join(':'));
	}
	return names;
}

function offsetToIndex(parent: ViewElement, offset: number): number {
	let acc = 0;
	let idx = 0;
	for (const child of parent.getChildren()) {
		const next = acc + viewPositionContribution(child);
		if (offset <= acc) return idx;
		acc = next;
		idx++;
	}
	return idx;
}
