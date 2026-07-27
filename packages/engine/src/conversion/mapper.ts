// SPDX-License-Identifier: MIT

import { Emitter } from '@editor-clone/utils';
import { Element } from '../model/element.js';
import { Text } from '../model/text.js';
import { Position } from '../model/position.js';
import { Range } from '../model/range.js';
import type { RootElement } from '../model/rootelement.js';
import ViewElement from '../view/element.js';
import ViewText from '../view/text.js';
import type ViewNode from '../view/node.js';
import ViewPosition, { viewPositionContribution } from '../view/position.js';
import ViewRange from '../view/range.js';
import type { ViewDocumentFragment } from '../view/documentfragment.js';

export interface ModelToViewPositionEventData {
	modelPosition: Position;
	mapper: Mapper;
	viewPosition?: ViewPosition;
}

export interface ViewToModelPositionEventData {
	viewPosition: ViewPosition;
	mapper: Mapper;
	modelPosition?: Position;
}

/**
 * Bidirectional binding map between model and view trees.
 *
 * Position mapping walks bound ancestor chains and translates offsets within
 * shared structural containers (per DOM Range boundary-point semantics).
 *
 * @see https://dom.spec.whatwg.org/#concept-range-bp-set
 */
export default class Mapper extends Emitter {
	private readonly _modelToView = new WeakMap<object, ViewNode>();
	private readonly _viewToModel = new WeakMap<ViewNode, object>();
	// Per-parent offset cache invalidated on bind/unbind. Hot-path
	// position mapping reads from this WeakMap to avoid repeated
	// O(siblings) cumulative-offset walks (audit perf P1).
	private readonly _modelChildOffsets = new WeakMap<object, Map<object, number>>();
	private readonly _viewChildOffsets = new WeakMap<object, Map<ViewNode, number>>();

	bindElements(modelElement: Element, viewElement: ViewElement): void {
		this._modelToView.set(modelElement, viewElement);
		this._viewToModel.set(viewElement, modelElement);
		this._invalidateParentCaches(modelElement, viewElement);
	}

	bindText(modelText: Text, viewText: ViewText): void {
		this._modelToView.set(modelText, viewText);
		this._viewToModel.set(viewText, modelText);
		this._invalidateParentCaches(modelText, viewText);
	}

	/**
	 * @internal Invalidate cached offset arrays for a node's parents on
	 * either side so subsequent `toView*` / `toModel*` calls rebuild.
	 */
	private _invalidateParentCaches(modelNode: object, viewNode: ViewNode): void {
		const mParent = (modelNode as { parent?: object | null }).parent;
		if (mParent) this._modelChildOffsets.delete(mParent);
		const vParent = (viewNode as { parent?: object | null }).parent;
		if (vParent) this._viewChildOffsets.delete(vParent);
	}

	toViewElement(modelElement: Element): ViewElement | undefined {
		const node = this._modelToView.get(modelElement);
		return node instanceof ViewElement ? node : undefined;
	}

	toModelElement(viewElement: ViewElement): Element | undefined {
		const node = this._viewToModel.get(viewElement);
		return node instanceof Element ? node : undefined;
	}

	toViewText(modelText: Text): ViewText | undefined {
		const node = this._modelToView.get(modelText);
		return node instanceof ViewText ? node : undefined;
	}

	toModelText(viewText: ViewText): Text | undefined {
		const node = this._viewToModel.get(viewText);
		return node instanceof Text ? node : undefined;
	}

	hasModelBinding(modelElement: object): boolean {
		return this._modelToView.has(modelElement);
	}

	hasViewBinding(viewNode: ViewNode): boolean {
		return this._viewToModel.has(viewNode);
	}

	unbindModelElement(modelElement: Element): void {
		const viewNode = this._modelToView.get(modelElement);
		if (viewNode) {
			this._viewToModel.delete(viewNode);
		}
		this._modelToView.delete(modelElement);
		this._invalidateParentCaches(modelElement, viewNode ?? ({} as ViewNode));
	}

	unbindViewElement(viewElement: ViewElement): void {
		const modelNode = this._viewToModel.get(viewElement);
		if (modelNode) {
			this._modelToView.delete(modelNode);
		}
		this._viewToModel.delete(viewElement);
		this._invalidateParentCaches(modelNode ?? {}, viewElement);
	}

	/**
	 * Recursively unbind a view subtree and any matching model nodes.
	 * Used by full-root rendering paths that discard the old view tree before
	 * rebuilding it from the current model snapshot.
	 */
	unbindViewSubtree(viewNode: ViewNode): void {
		const modelNode = this._viewToModel.get(viewNode);
		if (modelNode) {
			this._modelToView.delete(modelNode);
		}
		this._viewToModel.delete(viewNode);
		this._invalidateParentCaches(modelNode ?? {}, viewNode);

		if (viewNode instanceof ViewElement) {
			for (const child of viewNode.getChildren()) {
				this.unbindViewSubtree(child);
			}
		}
	}

	/**
	 * Recursively unbind a model subtree and the matching view subtree.
	 * Called during `convertRemove` so removed children do not leak
	 * WeakMap entries (audit perf P4, arch M5).
	 *
	 * @see https://dom.spec.whatwg.org/#concept-node-remove
	 */
	unbindModelSubtree(modelNode: object): void {
		const viewNode = this._modelToView.get(modelNode);
		// Iteratively unbind text/element children before the parent so
		// downstream tooling sees a clean tree at the time the parent unbinds.
		if (modelNode instanceof Element) {
			for (const child of modelNode.getChildren()) {
				this.unbindModelSubtree(child);
			}
		}
		if (viewNode) {
			this.unbindViewSubtree(viewNode);
		}
		this._modelToView.delete(modelNode);
	}

	/**
	 * Test-only / inspection helper: how many model→view bindings does
	 * the mapper still hold for a given subtree root? Returns 0 for an
	 * unbound root with no bound descendants.
	 */
	countSubtreeBindings(root: object): number {
		let n = 0;
		if (this._modelToView.has(root)) n += 1;
		if (root instanceof Element) {
			for (const child of root.getChildren()) {
				n += this.countSubtreeBindings(child);
			}
		}
		return n;
	}

	toViewPosition(modelPosition: Position): ViewPosition {
		const data: ModelToViewPositionEventData = { modelPosition, mapper: this };
		this.fire('modelToViewPosition', data);
		if (data.viewPosition) return data.viewPosition;

		const mapped = this._mapModelPositionToView(modelPosition);
		if (!mapped) {
			throw new RangeError('Mapper.toViewPosition: no view mapping for model position');
		}
		return mapped;
	}

	toModelPosition(viewPosition: ViewPosition): Position {
		const data: ViewToModelPositionEventData = { viewPosition, mapper: this };
		this.fire('viewToModelPosition', data);
		if (data.modelPosition) return data.modelPosition;

		const mapped = this._mapViewPositionToModel(viewPosition);
		if (!mapped) {
			throw new RangeError('Mapper.toModelPosition: no model mapping for view position');
		}
		return mapped;
	}

	toViewRange(modelRange: Range): ViewRange {
		return new ViewRange(this.toViewPosition(modelRange.start), this.toViewPosition(modelRange.end));
	}

	toModelRange(viewRange: ViewRange): Range {
		return new Range(this.toModelPosition(viewRange.start), this.toModelPosition(viewRange.end));
	}

	private _mapModelPositionToView(modelPosition: Position): ViewPosition | null {
		const textNode = modelPosition.textNode;
		if (textNode) {
			const viewText = this.toViewText(textNode);
			if (viewText?.parent) {
				const textStart = textNode.startOffset ?? 0;
				const innerOffset = modelPosition.offset - textStart;
				const parentOffset = this._viewOffsetBeforeNode(viewText.parent, viewText);
				return new ViewPosition(viewText.parent, parentOffset + innerOffset);
			}
		}

		const { parent, offset } = this._resolveModelPosition(modelPosition);
		const viewParent = this._findViewParent(parent, offset);
		if (!viewParent) return null;

		const viewOffset = this._modelOffsetToViewOffset(parent, offset, viewParent.parent);
		return new ViewPosition(viewParent.parent, viewOffset);
	}

	private _mapViewPositionToModel(viewPosition: ViewPosition): Position | null {
		const viewParent = viewPosition.parent;
		const child = this._viewChildAtOffset(viewParent, viewPosition.offset);
		if (child instanceof ViewText) {
			const modelText = this.toModelText(child);
			if (modelText && this._isTextBindingInViewContext(modelText, viewParent, viewPosition.offset)) {
				const innerOffset = viewPosition.offset - this._viewOffsetBeforeNode(viewParent, child);
				const textStart = modelText.startOffset ?? 0;
				return Position.fromParentAndOffset(modelText.parent!, textStart + innerOffset);
			}
		}

		const modelParent = this._findModelParent(viewParent, viewPosition.offset);
		if (!modelParent) return null;

		const mappedViewOffset =
			viewParent === modelParent.viewElement
				? viewPosition.offset
				: this._viewOffsetInAncestor(viewParent, viewPosition.offset, modelParent.viewElement);
		const modelOffset = this._viewOffsetToModelOffset(
			modelParent.viewElement,
			mappedViewOffset,
			modelParent.parent,
		);
		return Position.fromParentAndOffset(modelParent.parent, modelOffset);
	}

	private _isTextBindingInViewContext(
		modelText: Text,
		viewParent: ViewElement | ViewDocumentFragment,
		viewOffset: number,
	): boolean {
		if (!modelText.parent) return false;
		const modelParent = this._findModelParent(viewParent, viewOffset);
		if (!modelParent) return true;
		return modelText.parent === modelParent.parent;
	}

	private _resolveModelPosition(pos: Position): { parent: Element | RootElement; offset: number } {
		const parent = pos.parent;
		if (!(parent instanceof Element)) {
			throw new RangeError('Mapper: model position parent must be an Element');
		}
		return { parent, offset: pos.offset };
	}

	private _findViewParent(
		modelParent: Element | RootElement,
		_offset: number,
	): { parent: ViewElement | ViewDocumentFragment; modelElement: Element | RootElement } | null {
		let current: Element | RootElement | null = modelParent;
		while (current) {
			const viewEl = current instanceof Element ? this.toViewElement(current) : undefined;
			if (viewEl) {
				return { parent: viewEl, modelElement: current };
			}
			current = current.parent instanceof Element ? current.parent : null;
		}
		return null;
	}

	private _findModelParent(
		viewParent: ViewElement | ViewDocumentFragment,
		_offset: number,
	): { parent: Element | RootElement; viewElement: ViewElement } | null {
		let current: ViewElement | ViewDocumentFragment | null = viewParent;
		while (current) {
			if (current instanceof ViewElement) {
				const modelEl = this.toModelElement(current);
				if (modelEl) {
					return { parent: modelEl, viewElement: current };
				}
			}
			current = current instanceof ViewElement && current.parent ? current.parent : null;
		}
		return null;
	}

	private _modelOffsetToViewOffset(
		modelParent: Element | RootElement,
		modelOffset: number,
		viewParent: ViewElement | ViewDocumentFragment,
	): number {
		const table = this._modelOffsetTable(modelParent);
		let viewOffset = 0;
		let acc = 0;
		for (const { modelNode, viewSize } of table) {
			if (acc >= modelOffset) break;
			viewOffset += viewSize;
			acc += modelNode.offsetSize;
		}
		return Math.min(viewOffset, viewParent.maxOffset);
	}

	private _viewOffsetToModelOffset(
		viewParent: ViewElement | ViewDocumentFragment,
		viewOffset: number,
		modelParent: Element | RootElement,
	): number {
		let modelOffset = 0;
		let acc = 0;
		for (const child of viewParent.getChildren()) {
			const contribution = viewPositionContribution(child);
			if (acc >= viewOffset) break;
			const modelNode =
				child instanceof ViewElement || child instanceof ViewText ? this._viewToModel.get(child) : undefined;
			if (modelNode instanceof Text || modelNode instanceof Element) {
				modelOffset += modelNode.offsetSize;
			} else {
				modelOffset += Math.min(contribution, viewOffset - acc);
			}
			acc += contribution;
		}
		return Math.min(modelOffset, modelParent.maxOffset);
	}

	private _viewOffsetBeforeNode(parent: ViewElement | ViewDocumentFragment, node: ViewNode): number {
		let offset = 0;
		for (const child of parent.getChildren()) {
			if (child === node) {
				return offset;
			}
			offset += viewPositionContribution(child);
		}
		return offset;
	}

	private _viewOffsetInAncestor(
		parent: ViewElement | ViewDocumentFragment,
		offset: number,
		ancestor: ViewElement,
	): number {
		let current: ViewElement | ViewDocumentFragment = parent;
		let currentOffset = offset;
		while (current !== ancestor) {
			if (!(current instanceof ViewElement) || !current.parent) {
				return currentOffset;
			}
			currentOffset += this._viewOffsetBeforeNode(current.parent, current);
			current = current.parent;
		}
		return currentOffset;
	}

	/**
	 * Build (or fetch) the model-to-view child-offset table for `parent`.
	 * Each entry caches `{ modelNode, viewSize }` so position mapping
	 * skips the per-call cumulative walk. Invalidated by
	 * `bindElements` / `bindText` / `unbindModelElement` / `unbindModelSubtree`.
	 */
	private _modelOffsetTable(parent: Element | RootElement): Array<{ modelNode: Element | Text; viewSize: number }> {
		const table: Array<{ modelNode: Element | Text; viewSize: number }> = [];
		for (const child of parent.getChildren()) {
			if (!(child instanceof Element || child instanceof Text)) continue;
			const view = this._modelToView.get(child);
			const viewSize = view ? viewPositionContribution(view) : child instanceof Element ? 1 : child.offsetSize;
			table.push({ modelNode: child, viewSize });
		}
		return table;
	}

	private _viewChildAtOffset(parent: ViewElement | ViewDocumentFragment, offset: number): ViewNode | null {
		let acc = 0;
		for (const child of parent.getChildren()) {
			const next = acc + viewPositionContribution(child);
			if (offset > acc && offset < next && child instanceof ViewText) {
				return child;
			}
			if (offset === acc) return child;
			acc = next;
		}
		return null;
	}
}
