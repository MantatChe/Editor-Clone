// SPDX-License-Identifier: MIT

import type { Document } from './document.js';
import { DocumentFragment } from './documentfragment.js';
import { Element } from './element.js';
import { Marker } from './marker.js';
import { Node } from './node.js';
import { Position } from './position.js';
import { Range } from './range.js';
import { Selection, type SelectionPlaceOptions, type SelectionSetTarget } from './selection.js';
import { Text } from './text.js';
import { InsertOperation } from './operation/insertoperation.js';
import { RemoveOperation } from './operation/removeoperation.js';
import { MoveOperation } from './operation/moveoperation.js';
import { AttributeOperation } from './operation/attributeoperation.js';
import { RenameOperation } from './operation/renameoperation.js';
import { SplitOperation } from './operation/splitoperation.js';
import { MergeOperation } from './operation/mergeoperation.js';
import { MarkerOperation } from './operation/markeroperation.js';
import type { Operation } from './operation/operation.js';

export type WriterTarget = Position | Element | DocumentFragment;
export type WriterOffset = number | 'end' | 'before' | 'after';
export interface InsertObjectOptions {
	readonly setSelection?: 'on' | 'before' | 'after' | false | null;
}
export type InsertObjectTarget = Position | Range | Selection | null | undefined;

export class Writer {
	readonly model: Document;
	private readonly _batch: Operation[];

	constructor(model: Document, batch: Operation[]) {
		this.model = model;
		this._batch = batch;
	}

	// --- factories ---

	createElement(name: string, attributes?: Record<string, unknown>): Element {
		return new Element(name, attributes);
	}

	createText(data: string, attributes?: Record<string, unknown>): Text {
		return new Text(data, attributes);
	}

	cloneElement(element: Element, deep = true): Element {
		const clone = new Element(element.name, element.getAttributes());
		if (deep) {
			for (const child of element.getChildren()) {
				if (child instanceof Text) {
					clone._insertChild(clone.childCount, child._clone());
				} else if (child instanceof Element) {
					clone._insertChild(clone.childCount, this.cloneElement(child, true));
				}
			}
		}
		return clone;
	}

	// --- mutation primitives ---

	/**
	 * Re-apply a deserialized or reversed {@link Operation} inside the active
	 * `change()` batch so history, `change:data`, and downcast stay in sync.
	 */
	applyOperation(op: Operation): void {
		this.model._assertWriter(this);
		this._applyOperation(op);
	}

	private _applyOperation(op: Operation): void {
		op._execute();
		this.model.markers._transformByOperation(op);
		this._batch.push(op);
		this.model._incrementVersion();
	}

	insert(item: Node | DocumentFragment, target: WriterTarget, offset?: WriterOffset): void {
		this.model._assertWriter(this);
		let position = this.createPositionAt(target, offset);
		this._assertNotGraveyardRoot(position.root, 'insert');

		if (position.root instanceof DocumentFragment || (position.root instanceof Element && !position.root.isAttached())) {
			const parent = position.parent;
			const index = parent.offsetToIndex(position.offset);
			const items = item instanceof DocumentFragment ? item._removeChildren(0, item.childCount) : [item];
			parent._insertChild(index, items);
			return;
		}

		position = this._splitTextAtPosition(position);
		const fragmentMarkers = item instanceof DocumentFragment ? mapDocumentFragmentMarkers(item, position) : [];
		const items = item instanceof DocumentFragment ? item._removeChildren(0, item.childCount) : [item];
		const op = new InsertOperation(this.model.version, position, items, false);
		this._applyOperation(op);
		this._restoreDocumentFragmentMarkers(fragmentMarkers);
	}

	insertElement(
		name: string,
		attributes: Record<string, unknown> | WriterTarget,
		target?: WriterTarget,
		offset?: WriterOffset,
	): Element {
		const { attrs, finalTarget, finalOffset } = splitAttrTargetArgs(attributes, target, offset);
		const element = this.createElement(name, attrs);
		this.insert(element, finalTarget, finalOffset);
		return element;
	}

	insertText(
		data: string,
		attributes: Record<string, unknown> | WriterTarget,
		target?: WriterTarget,
		offset?: WriterOffset,
	): Text {
		const { attrs, finalTarget, finalOffset } = splitAttrTargetArgs(attributes, target, offset);
		const text = this.createText(data, attrs);
		this.insert(text, finalTarget, finalOffset);
		return text;
	}

	append(item: Node, parent: Element | DocumentFragment): void {
		this.insert(item, parent, 'end');
	}

	appendText(data: string, parent: Element | DocumentFragment): Text {
		return this.insertText(data, parent);
	}

	insertObject(object: Element, target?: InsertObjectTarget, options: InsertObjectOptions = {}): Element {
		this.model._assertWriter(this);
		let position = this._resolveObjectInsertionPosition(target);
		position = this._splitTextAtPosition(position);
		this.insert(object, position);

		switch (options.setSelection) {
			case 'on':
				this.setSelection(this.createRangeOn(object));
				break;
			case 'before':
				this.setSelection(this.createPositionBefore(object));
				break;
			case false:
			case null:
				break;
			case 'after':
			default:
				this.setSelection(this.createPositionAfter(object));
				break;
		}

		return object;
	}

	private _resolveObjectInsertionPosition(target?: InsertObjectTarget): Position {
		if (target instanceof Position) return target;
		if (target instanceof Range) {
			if (!target.isCollapsed) this.remove(target);
			return target.start;
		}

		const selection = target instanceof Selection ? target : this.model.selection;
		const range = selection.getFirstRange();
		if (range && !range.isCollapsed) {
			const start = range.start;
			for (const selectedRange of [...selection.getRanges()].reverse()) {
				if (!selectedRange.isCollapsed) this.remove(selectedRange);
			}
			return start;
		}

		const position = selection.getFirstPosition();
		if (position) return position;

		const root = this.model.getRoot('main');
		if (root) return Position.fromParentAndOffset(root, root.maxOffset);
		throw new Error('Writer.insertObject: no insertion position available');
	}

	remove(itemOrRange: Node | Range): void {
		this.model._assertWriter(this);
		if (itemOrRange instanceof Node) {
			this._assertNotGraveyardRoot(itemOrRange.root, 'remove');
			const parent = itemOrRange.parent;
			if (!parent) throw new Error('Writer.remove: node is detached');
			const idx = parent.getChildIndex(itemOrRange);
			if (idx === null) throw new Error('Writer.remove: node not found in parent');
			const startOff = itemOrRange.startOffset ?? 0;
			const sz = itemOrRange.offsetSize;
			const sourcePos = Position.fromParentAndOffset(parent, startOff);
			this._removeDataMarkersFullyContainedInRange(new Range(sourcePos, sourcePos.getShiftedBy(sz)));
			const graveEnd = Position.fromParentAndOffset(this.model.graveyard, this.model.graveyard.maxOffset);
			const op = new RemoveOperation(this.model.version, sourcePos, sz, graveEnd);
			this._applyOperation(op);
			return;
		}
		this._assertNotGraveyardRoot(itemOrRange.root, 'remove');
		const fullElementBoundaryRange = this._getFullElementBoundaryRange(itemOrRange);
		if (fullElementBoundaryRange) {
			const count = fullElementBoundaryRange.end.offset - fullElementBoundaryRange.start.offset;
			if (count === 0) return;
			this._removeDataMarkersFullyContainedInRange(fullElementBoundaryRange);
			const graveEnd = Position.fromParentAndOffset(this.model.graveyard, this.model.graveyard.maxOffset);
			const op = new RemoveOperation(this.model.version, fullElementBoundaryRange.start, count, graveEnd);
			this._applyOperation(op);
			return;
		}
		// Range boundaries that fall INSIDE a Text node must split that Text
		// before the underlying `RemoveOperation` runs, because the operation
		// removes whole child nodes by index — a sub-text range would
		// otherwise remove the entire run (e.g. removing "<o-3>" inside
		// `Text "hi "` would drop "hi" too).
		const splitEndPos = this._splitTextAtPosition(itemOrRange.end);
		const splitStartPos = this._splitTextAtPosition(itemOrRange.start);
		const splitRange = new Range(splitStartPos, splitEndPos);
		this._removeDataMarkersFullyContainedInRange(splitRange);
		const flat = splitRange.getMinimalFlatRanges();
		for (let i = flat.length - 1; i >= 0; i--) {
			const r = flat[i]!;
			const count = r.end.offset - r.start.offset;
			if (count === 0) continue;
			const graveEnd = Position.fromParentAndOffset(this.model.graveyard, this.model.graveyard.maxOffset);
			const op = new RemoveOperation(this.model.version, r.start, count, graveEnd);
			this._applyOperation(op);
		}
	}

	move(range: Range, target: Position): void {
		this.model._assertWriter(this);
		this._assertNotGraveyardRoot(range.root, 'move');
		this._assertNotGraveyardRoot(target.root, 'move');
		const flat = range.getMinimalFlatRanges();
		for (let i = flat.length - 1; i >= 0; i--) {
			const r = flat[i]!;
			const count = r.end.offset - r.start.offset;
			if (count === 0) continue;
			const op = new MoveOperation(this.model.version, r.start, count, target);
			this._applyOperation(op);
		}
	}

	rename(element: Element, newName: string): Element {
		this.model._assertWriter(this);
		this._assertNotGraveyardRoot(element.root, 'rename');
		const parent = element.parent;
		if (!parent) throw new Error('Writer.rename: element is detached');
		const beforePos = this.createPositionBefore(element);
		const op = new RenameOperation(this.model.version, beforePos, element.name, newName);
		this._applyOperation(op);
		return parent.getChildAtOffset(beforePos.offset) as Element;
	}

	setAttribute(key: string, value: unknown, itemOrRange: Node | Range): void {
		this.model._assertWriter(this);
		this._assertNotGraveyardRoot(itemOrRange.root, 'setAttribute');
		const range = itemOrRange instanceof Node ? Range.createOn(itemOrRange) : itemOrRange;
		this._splitHomogeneousAttrRange(range, key, value);
	}

	removeAttribute(key: string, itemOrRange: Node | Range): void {
		this.model._assertWriter(this);
		this._assertNotGraveyardRoot(itemOrRange.root, 'removeAttribute');
		const range = itemOrRange instanceof Node ? Range.createOn(itemOrRange) : itemOrRange;
		this._splitHomogeneousAttrRange(range, key, null);
	}

	clearAttributes(itemOrRange: Node | Range): void {
		this.model._assertWriter(this);
		this._assertNotGraveyardRoot(itemOrRange.root, 'clearAttributes');
		const range = itemOrRange instanceof Node ? Range.createOn(itemOrRange) : itemOrRange;
		for (const entry of range.getWalker()) {
			const node = entry.type === 'text' ? entry.item.textNode : entry.item;
			for (const [key] of node.getAttributes()) {
				const op = new AttributeOperation(
					this.model.version,
					Range.createOn(node),
					key,
					node.getAttribute(key) ?? null,
					null,
				);
				this._applyOperation(op);
			}
		}
	}

	/**
	 * Splits a range into runs of homogeneous attribute value and emits one
	 * AttributeOperation per run. This is required for `getReversed()` to
	 * correctly restore heterogeneous attribute distributions on undo.
	 */
	private _splitHomogeneousAttrRange(range: Range, key: string, newValue: unknown): void {
		const bounded = this._boundRangeToTextNodeEdges(range);
		const entries: Array<{ node: Node; oldValue: unknown }> = [];
		for (const node of getAttributeTargets(bounded)) {
			entries.push({ node, oldValue: node.getAttribute(key) ?? null });
		}
		if (entries.length === 0) return;

		let runStart = 0;
		let runValue = entries[0]!.oldValue;
		for (let i = 1; i <= entries.length; i++) {
			const currentValue = i < entries.length ? entries[i]!.oldValue : Symbol('end');
			if (currentValue !== runValue || i === entries.length) {
				if (runValue !== newValue) {
					const startNode = entries[runStart]!.node;
					const endNode = entries[i - 1]!.node;
					const opRange = new Range(
						Position.fromParentAndOffset(startNode.parent!, startNode.startOffset ?? 0),
						Position.fromParentAndOffset(endNode.parent!, (endNode.startOffset ?? 0) + endNode.offsetSize),
					);
					const op = new AttributeOperation(this.model.version, opRange, key, runValue, newValue);
					this._applyOperation(op);
				}
				runStart = i;
				runValue = currentValue;
			}
		}
	}

	/**
	 * Split interior text positions so attribute ranges align with whole Text
	 * siblings — partial selections only format the selected substring.
	 */
	private _boundRangeToTextNodeEdges(range: Range): Range {
		if (range.isCollapsed) return range;
		const start = this._splitTextAtPosition(range.start);
		const end = this._splitTextAtPosition(range.end);
		return new Range(start, end);
	}

	private _splitTextAtPosition(position: Position): Position {
		const textNode = position.textNode;
		if (!(textNode instanceof Text)) return position;

		const parent = textNode.parent;
		if (!parent) return position;

		const textStart = textNode.startOffset ?? 0;
		const offsetInText = position.offset - textStart;
		if (offsetInText <= 0 || offsetInText >= textNode.data.length) {
			return position;
		}
		const textEnd = textStart + textNode.data.length;
		const collapsedMarkersToRestore = [...this.model.markers.getAll()]
			.filter(marker => {
				const range = marker.getRange();
				if (!range.isCollapsed) return false;
				const start = range.start;
				return start.parent === parent && start.offset >= textStart && start.offset <= textEnd;
			})
			.map(marker => ({
				name: marker.name,
				offset: marker.getStart().offset,
				affectsData: marker.affectsData,
				managedUsingOperations: marker.managedUsingOperations,
			}));

		const attrs: Record<string, unknown> = {};
		for (const [attrKey, value] of textNode.getAttributes()) {
			attrs[attrKey] = value;
		}

		const before = textNode.data.slice(0, offsetInText);
		const after = textNode.data.slice(offsetInText);
		this.remove(textNode);
		if (before.length > 0) {
			this.insertText(before, attrs, parent, textStart);
		}
		const afterOffset = textStart + before.length;
		if (after.length > 0) {
			this.insertText(after, attrs, parent, afterOffset);
		}
		for (const marker of collapsedMarkersToRestore) {
			const markerPosition = Position.fromParentAndOffset(parent, marker.offset);
			this.model.markers._set(marker.name, new Range(markerPosition, markerPosition), {
				affectsData: marker.affectsData,
				managedUsingOperations: marker.managedUsingOperations,
			});
		}
		return Position.fromParentAndOffset(parent, afterOffset);
	}

	// --- positions / ranges ---

	createPositionAt(target: WriterTarget, offset?: WriterOffset): Position {
		if (target instanceof Position) return target;
		if (offset === undefined || offset === 'end') {
			return Position.fromParentAndOffset(target, target.maxOffset);
		}
		if (offset === 'before' || offset === 'after') {
			throw new Error(
				"Writer.createPositionAt: 'before'/'after' require a Node target; use createPositionBefore/After",
			);
		}
		return Position.fromParentAndOffset(target, offset);
	}

	createPositionBefore(node: Node): Position {
		const parent = node.parent;
		if (!parent) throw new Error('Writer.createPositionBefore: node is detached');
		return Position.fromParentAndOffset(parent, node.startOffset ?? 0);
	}

	createPositionAfter(node: Node): Position {
		const parent = node.parent;
		if (!parent) throw new Error('Writer.createPositionAfter: node is detached');
		return Position.fromParentAndOffset(parent, (node.startOffset ?? 0) + node.offsetSize);
	}

	createRange(start: Position, end?: Position): Range {
		if (end && start.root === end.root && start.isAfter(end)) {
			return new Range(end, start);
		}
		return new Range(start, end);
	}

	createRangeIn(element: Element | DocumentFragment): Range {
		return Range.createIn(element);
	}

	createRangeOn(item: Node): Range {
		return Range.createOn(item);
	}

	split(position: Position): { position: Position; range: Range } {
		this.model._assertWriter(this);
		this._assertNotGraveyardRoot(position.root, 'split');
		position = this._splitTextAtPosition(position);
		const container = position.parent;
		if (!(container instanceof Element) || !container.parent) {
			throw new Error('Writer.split: position is not in a splittable element');
		}
		const offset = position.offset;
		if (offset === 0) {
			throw new Error('Writer.split: cannot split at offset 0 (would create empty element)');
		}
		const splitIndex = container.offsetToIndex(offset);
		const howMany = container.childCount - splitIndex;
		const insertionPos = this.createPositionAfter(container);
		const op = new SplitOperation(this.model.version, position, howMany, insertionPos);
		this._applyOperation(op);
		// New sibling is one element wide; range covers [container, newSibling].
		const containerStart = container.startOffset ?? 0;
		return {
			position: insertionPos,
			range: new Range(
				Position.fromParentAndOffset(container.parent, containerStart),
				Position.fromParentAndOffset(container.parent, containerStart + container.offsetSize + 1),
			),
		};
	}

	merge(position: Position): void {
		this.model._assertWriter(this);
		this._assertNotGraveyardRoot(position.root, 'merge');
		const left = position.nodeBefore;
		const right = position.nodeAfter;
		if (!(left instanceof Element) || !(right instanceof Element)) {
			throw new Error('Writer.merge: both sides of the position must be elements');
		}
		// Schema compatibility check: both elements should have the same name
		// to ensure the merged result is schema-valid.
		if (left.name !== right.name) {
			throw new Error(
				`Writer.merge: cannot merge elements of different types ('${left.name}' and '${right.name}')`,
			);
		}
		const sourcePos = Position.fromParentAndOffset(position.parent, right.startOffset ?? 0);
		const targetEnd = Position.fromParentAndOffset(left, left.maxOffset);
		const gravePos = Position.fromParentAndOffset(this.model.graveyard, this.model.graveyard.maxOffset);
		const op = new MergeOperation(this.model.version, sourcePos, right.maxOffset, targetEnd, sourcePos, gravePos);
		this._applyOperation(op);
	}

	// --- selection ---

	setSelection(args: SelectionSetTarget, options?: SelectionPlaceOptions): void;
	setSelection(target: WriterTarget, offset?: WriterOffset): void;
	setSelection(
		args: SelectionSetTarget | WriterTarget,
		optionsOrOffset?: SelectionPlaceOptions | WriterOffset,
	): void {
		if (isElementLikeTarget(args)) {
			this.model.selection.setTo(this.createPositionAt(args, normalizeSelectionOffset(optionsOrOffset)));
			return;
		}
		this.model.selection.setTo(args as SelectionSetTarget, optionsOrOffset as SelectionPlaceOptions | undefined);
	}

	setSelectionFocus(position: Position): void {
		this.model.selection.setFocus(position);
	}

	setSelectionAttribute(key: string, value: unknown): void {
		this.model.selection.setAttribute(key, value);
	}

	removeSelectionAttribute(key: string): void {
		this.model.selection.removeAttribute(key);
	}

	overrideSelectionGravity(): number {
		return this.model.selection._overrideGravity();
	}

	restoreSelectionGravity(token: number): void {
		this.model.selection._restoreGravity(token);
	}

	private _getFullElementBoundaryRange(range: Range): Range | null {
		if (range.isCollapsed || range.isFlat) return null;

		const startParent = safePositionParent(range.start);
		const endParent = safePositionParent(range.end);
		if (!(startParent instanceof Element) || !(endParent instanceof Element)) return null;
		if (startParent === endParent) return null;
		if (startParent.parent === null || startParent.parent !== endParent.parent) return null;
		if (range.start.offset !== 0) return null;
		if (range.end.offset !== endParent.maxOffset) return null;

		const startOffset = startParent.startOffset;
		const endOffset = endParent.endOffset;
		if (startOffset === null || endOffset === null) return null;

		return new Range(
			Position.fromParentAndOffset(startParent.parent, startOffset),
			Position.fromParentAndOffset(startParent.parent, endOffset),
		);
	}

	private _assertNotGraveyardRoot(root: unknown, methodName: string): void {
		if (root === this.model.graveyard) {
			throw new Error(`Writer.${methodName}: graveyard root is protected from manual changes`);
		}
	}

	private _restoreDocumentFragmentMarkers(markers: readonly PendingFragmentMarker[]): void {
		for (const marker of markers) {
			if (this.model.markers.has(marker.name)) continue;
			this.model.markers._set(marker.name, marker.range, {
				affectsData: false,
				managedUsingOperations: false,
			});
		}
	}

	// --- markers ---

	addMarker(name: string, options: { range: Range; usingOperation: boolean; affectsData?: boolean }): Marker {
		this.model._assertWriter(this);
		if (this.model.markers.has(name)) {
			throw new Error(`Writer.addMarker: '${name}' already exists; use updateMarker`);
		}
		if (!options.usingOperation) {
			return this.model.markers._set(name, options.range, {
				affectsData: options.affectsData ?? false,
				managedUsingOperations: false,
			});
		}
		const op = new MarkerOperation(
			this.model.version,
			name,
			null,
			options.range,
			options.affectsData ?? false,
			this.model.markers,
		);
		this._applyOperation(op);
		return this.model.markers.get(name)!;
	}

	updateMarker(nameOrMarker: string | Marker, options: { range?: Range; affectsData?: boolean }): void {
		this.model._assertWriter(this);
		const name = typeof nameOrMarker === 'string' ? nameOrMarker : nameOrMarker.name;
		const marker = this.model.markers.get(name);
		if (!marker) throw new Error(`Writer.updateMarker: '${name}' does not exist`);
		const oldRange = marker.getRange();
		const newRange = options.range ?? oldRange;
		if (!marker.managedUsingOperations) {
			this.model.markers._set(name, newRange, {
				affectsData: options.affectsData ?? marker.affectsData,
				managedUsingOperations: false,
			});
			return;
		}
		const op = new MarkerOperation(
			this.model.version,
			name,
			oldRange,
			newRange,
			options.affectsData ?? marker.affectsData,
			this.model.markers,
			marker.affectsData,
		);
		this._applyOperation(op);
	}

	removeMarker(nameOrMarker: string | Marker): void {
		this.model._assertWriter(this);
		const name = typeof nameOrMarker === 'string' ? nameOrMarker : nameOrMarker.name;
		const marker = this.model.markers.get(name);
		if (!marker) return;
		const oldRange = marker.getRange();
		if (!marker.managedUsingOperations) {
			this.model.markers._remove(name);
			return;
		}
		const op = new MarkerOperation(
			this.model.version,
			name,
			oldRange,
			null,
			marker.affectsData,
			this.model.markers,
			marker.affectsData,
		);
		this._applyOperation(op);
	}

	private _removeDataMarkersFullyContainedInRange(range: Range): void {
		for (const marker of [...this.model.markers.getAll()]) {
			if (!marker.affectsData) continue;
			if (!range.containsRange(marker.getRange())) continue;
			this.removeMarker(marker);
		}
	}
}

interface PendingFragmentMarker {
	readonly name: string;
	readonly range: Range;
}

function mapDocumentFragmentMarkers(fragment: DocumentFragment, insertionPosition: Position): PendingFragmentMarker[] {
	const mapped: PendingFragmentMarker[] = [];
	for (const [name, range] of fragment.markers) {
		if (range.start.root !== fragment || range.end.root !== fragment) continue;
		mapped.push({
			name,
			range: new Range(
				mapDocumentFragmentPosition(range.start, insertionPosition),
				mapDocumentFragmentPosition(range.end, insertionPosition),
			),
		});
	}
	return mapped;
}

function mapDocumentFragmentPosition(fragmentPosition: Position, insertionPosition: Position): Position {
	const insertionPath = insertionPosition.path;
	const fragmentPath = fragmentPosition.path;
	const insertionOffset = insertionPath[insertionPath.length - 1] ?? 0;
	const fragmentOffset = fragmentPath[0] ?? 0;
	return new Position(insertionPosition.root, [
		...insertionPath.slice(0, -1),
		insertionOffset + fragmentOffset,
		...fragmentPath.slice(1),
	]);
}

function getAttributeTargets(range: Range): Node[] {
	const selectedElements = new Set<Element>();
	const targets: Node[] = [];

	for (const entry of range.getWalker()) {
		if (entry.type === 'elementEnd') continue;
		const node = entry.type === 'text' ? entry.item.textNode : entry.item;
		if (hasAncestorInSet(node, selectedElements)) continue;
		targets.push(node);
		if (node instanceof Element) selectedElements.add(node);
	}

	return targets;
}

function hasAncestorInSet(node: Node, ancestors: ReadonlySet<Element>): boolean {
	let parent = node.parent;
	while (parent instanceof Element) {
		if (ancestors.has(parent)) return true;
		parent = parent.parent;
	}
	return false;
}

function splitAttrTargetArgs(
	attributes: Record<string, unknown> | WriterTarget,
	target?: WriterTarget,
	offset?: WriterOffset,
): { attrs: Record<string, unknown> | undefined; finalTarget: WriterTarget; finalOffset: WriterOffset | undefined } {
	if (attributes instanceof Position || attributes instanceof Element || attributes instanceof DocumentFragment) {
		return { attrs: undefined, finalTarget: attributes, finalOffset: target as WriterOffset | undefined };
	}
	if (!target) throw new Error('insertElement/insertText: target is required when attributes are provided');
	return { attrs: attributes, finalTarget: target, finalOffset: offset };
}

function isElementLikeTarget(value: unknown): value is Element | DocumentFragment {
	return value instanceof Element || value instanceof DocumentFragment;
}

function normalizeSelectionOffset(value: SelectionPlaceOptions | WriterOffset | undefined): WriterOffset | undefined {
	return typeof value === 'number' || value === 'end' || value === 'before' || value === 'after' ? value : undefined;
}

function safePositionParent(position: Position): Element | DocumentFragment | null {
	try {
		return position.parent;
	} catch {
		return null;
	}
}
