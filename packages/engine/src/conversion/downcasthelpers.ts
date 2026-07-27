// SPDX-License-Identifier: MIT

import { Element } from '../model/element.js';
import { Text } from '../model/text.js';
import type { Node } from '../model/node.js';
import { Position } from '../model/position.js';
import { Range } from '../model/range.js';
import { RootElement } from '../model/rootelement.js';
import type ViewElement from '../view/element.js';
import type ViewNode from '../view/node.js';
import ViewText from '../view/text.js';
import { viewPositionContribution } from '../view/position.js';
import { DowncastWriter } from '../view/downcastwriter.js';
import ModelConsumable from './modelconsumable.js';
import type Mapper from './mapper.js';

/**
 * API surface passed to downcast converter listeners. One instance is
 * created per `convertChanges()` call; its `consumable` ledger lives for
 * the duration of a single conversion pass and is dropped at batch end
 * (audit arch B1 — per-batch consumable ownership).
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 */
export interface DowncastConversionApi {
	readonly consumable: ModelConsumable;
	readonly writer: DowncastWriter;
	readonly mapper: Mapper;
	convertItem(item: Node): ViewNode | null;
	convertChildren(modelElement: Element, viewElement: ViewElement): void;
	applyElementAttributes(modelElement: Element, viewElement: ViewElement): void;
}

export function createDowncastApi(
	writer: DowncastWriter,
	mapper: Mapper,
	dispatcher: {
		convertNode(item: Node, api: DowncastConversionApi): ViewNode | null;
		applyElementAttributes?(modelElement: Element, viewElement: ViewElement, api: DowncastConversionApi): void;
		applyTextAttributes?(modelText: Text, viewText: ViewText, api: DowncastConversionApi): void;
	},
	reusableConsumable?: ModelConsumable,
): DowncastConversionApi {
	const consumable = reusableConsumable ?? new ModelConsumable();
	if (reusableConsumable) {
		reusableConsumable.reset();
	}
	const api: DowncastConversionApi = {
		consumable,
		writer,
		mapper,
		convertItem(item) {
			return dispatcher.convertNode(item, api);
		},
		applyElementAttributes(modelElement, viewElement) {
			dispatcher.applyElementAttributes?.(modelElement, viewElement, api);
		},
		convertChildren(modelElement, viewElement) {
			for (const child of modelElement.getChildren()) {
				let viewChild = api.convertItem(child);
				if (viewChild?.parent && viewChild.parent !== viewElement) {
					api.mapper.unbindModelSubtree(child);
					viewChild = api.convertItem(child);
				}
				if (viewChild && !viewChild.parent) {
					writer.append(viewElement, viewChild);
					if (child instanceof Text && viewChild instanceof ViewText && dispatcher.applyTextAttributes) {
						dispatcher.applyTextAttributes(child, viewChild, api);
					} else if (child instanceof Element && dispatcher.applyElementAttributes) {
						dispatcher.applyElementAttributes(child, viewChild as ViewElement, api);
					}
				}
			}
		},
	};
	return api;
}

/**
 * Resolve live model nodes inserted at a diff position.
 *
 * @see https://w3c.github.io/editing/docs/editing.html#position
 */
export function getNodesAtPosition(root: RootElement, position: Position, length: number): Node[] {
	const nodes: Node[] = [];
	let remaining = length;
	const parent = position.parent;
	if (!(parent instanceof Element)) return nodes;

	let offset = position.offset;
	while (remaining > 0) {
		const child = parent.getChildAtOffset(offset);
		if (!child) break;
		nodes.push(child);
		remaining -= child.offsetSize;
		offset += child.offsetSize;
	}
	return nodes;
}

export function findViewParentForModelPosition(mapper: Mapper, position: Position, viewRoot: ViewElement): ViewElement {
	const parent = position.parent;
	if (parent instanceof Element && !(parent instanceof RootElement)) {
		const bound = mapper.toViewElement(parent);
		if (bound) return bound;
	}
	return viewRoot;
}

export function insertViewNodeAtModelPosition(
	writer: DowncastWriter,
	mapper: Mapper,
	viewRoot: ViewElement,
	position: Position,
	viewNode: ViewNode,
): void {
	const viewParent = findViewParentForModelPosition(mapper, position, viewRoot);
	const viewOffset = offsetInViewParent(mapper, position, viewParent);
	writer.insert(viewParent, viewOffset, viewNode);
}

function offsetInViewParent(mapper: Mapper, position: Position, viewParent: ViewElement): number {
	try {
		return mapper.toViewPosition(position).offset;
	} catch {
		const modelParent = position.parent;
		if (!(modelParent instanceof Element)) return viewParent.maxOffset;
		let offset = 0;
		for (const child of modelParent.getChildren()) {
			if ((child.startOffset ?? 0) >= position.offset) break;
			const viewChild =
				child instanceof Element
					? mapper.toViewElement(child)
					: child instanceof Text
						? mapper.toViewText(child)
						: null;
			offset += viewChild ? viewPositionContribution(viewChild) : child.offsetSize;
		}
		return Math.min(offset, viewParent.maxOffset);
	}
}

/**
 * Yield each unique text {@link Node} visited by the {@link Range} walker.
 * The walker emits each text leaf once so the prior `Set` materialization
 * was redundant (audit perf M1).
 */
export function walkRangeNodes(range: Range): Node[] {
	const nodes: Node[] = [];
	const seen = new WeakSet<Node>();
	for (const value of range.getWalker()) {
		if (value.type === 'text') {
			const t = value.item.textNode;
			if (!seen.has(t)) {
				seen.add(t);
				nodes.push(t);
			}
		}
	}
	return nodes;
}

/**
 * Yield the unique model nodes whose attributes may need downcasting for a
 * changed attribute range. Inline attributes target text leaves; block-level
 * attributes target elements. The range walker emits both elementStart and
 * elementEnd for an element, so this helper keeps one entry per live node.
 */
export function walkRangeAttributeTargets(range: Range): Node[] {
	const nodes: Node[] = [];
	const seen = new WeakSet<Node>();
	for (const value of range.getWalker()) {
		const node = value.type === 'text' ? value.item.textNode : value.type === 'elementStart' ? value.item : null;
		if (!node || seen.has(node)) continue;
		seen.add(node);
		nodes.push(node);
	}
	return nodes;
}

export function isTextNode(node: Node): node is Text {
	return node instanceof Text;
}

export function isElementNode(node: Node): node is Element {
	return node instanceof Element;
}
