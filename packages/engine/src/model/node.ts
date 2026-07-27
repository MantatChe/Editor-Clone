// SPDX-License-Identifier: MIT

import type { DocumentFragment } from './documentfragment.js';
import type { Element } from './element.js';

/**
 * `NodeParent` is the union of all valid parent types for a model `Node`.
 *
 * `RootElement` is intentionally NOT listed separately because it extends `Element`.
 */
export type NodeParent = Element | DocumentFragment;

/**
 * Abstract base class for every node in the model tree.
 *
 * Subclasses: {@link Element} (and its subclass {@link RootElement}) and {@link Text}.
 *
 * Identity & position bookkeeping rules:
 * - The single source of truth is `parent`. `index` / `startOffset` / `endOffset`
 *   are derived on read.
 * - Detached nodes have `parent === null` and report `index` / offsets as `null`.
 */
export abstract class Node {
	private _parent: NodeParent | null = null;
	private readonly _attrs: Map<string, unknown> = new Map();

	/** The size this node contributes to its parent's offset space. Text returns data.length; Element returns 1. */
	abstract readonly offsetSize: number;

	get parent(): NodeParent | null {
		return this._parent;
	}

	get index(): number | null {
		if (!this._parent) return null;
		const idx = this._parent.getChildIndex(this);
		return idx;
	}

	get startOffset(): number | null {
		const parent = this._parent;
		if (!parent) return null;
		return parent.getChildStartOffset(this);
	}

	get endOffset(): number | null {
		const start = this.startOffset;
		if (start === null) return null;
		return start + this.offsetSize;
	}

	get root(): Node | DocumentFragment {
		let walker: Node | NodeParent = this;
		while ('parent' in walker && walker.parent !== null) {
			walker = walker.parent;
		}
		return walker as Node | DocumentFragment;
	}

	get document(): import('./document.js').Document | null {
		const r = this.root;
		// `r === this` ⇒ I am the topmost detached node; only RootElement, which
		// overrides this getter, holds a Document back-reference.
		if (r === (this as unknown as Node | DocumentFragment)) return null;
		return (r as { document?: import('./document.js').Document | null }).document ?? null;
	}

	isAttached(): boolean {
		return this.document != null;
	}

	getAttribute(key: string): unknown {
		return this._attrs.get(key);
	}

	hasAttribute(key: string): boolean {
		return this._attrs.has(key);
	}

	getAttributeKeys(): IterableIterator<string> {
		return this._attrs.keys();
	}

	getAttributes(): IterableIterator<[string, unknown]> {
		return this._attrs.entries();
	}

	getPath(): number[] {
		const path: number[] = [];
		let node: Node = this;
		while (node.parent) {
			const off = node.startOffset;
			if (off === null) break;
			path.unshift(off);
			node = node.parent as unknown as Node;
		}
		return path;
	}

	getCommonAncestor(other: Node, options?: { includeSelf?: boolean }): NodeParent | null {
		const ancestorsA = ancestorsOf(this, options?.includeSelf ?? false);
		const ancestorsB = new Set(ancestorsOf(other, options?.includeSelf ?? false));
		for (const a of ancestorsA) {
			if (ancestorsB.has(a)) return a;
		}
		return null;
	}

	toJSON(): unknown {
		const out: Record<string, unknown> = {};
		if (this._attrs.size > 0) {
			out.attributes = Object.fromEntries(this._attrs);
		}
		return out;
	}

	// --- internal API used by Writer/Operations ---

	/** @internal */
	_setAttribute(key: string, value: unknown): void {
		this._attrs.set(key, value);
	}

	/** @internal */
	_removeAttribute(key: string): boolean {
		return this._attrs.delete(key);
	}

	/** @internal */
	_clearAttributes(): void {
		this._attrs.clear();
	}

	/** @internal */
	_setParent(parent: NodeParent | null): void {
		this._parent = parent;
	}

	/** @internal Copy attributes from another node. Used by Text/Element cloning. */
	_copyAttributesFrom(source: Iterable<[string, unknown]>): void {
		for (const [k, v] of source) this._attrs.set(k, v);
	}
}

function ancestorsOf(node: Node, includeSelf: boolean): NodeParent[] {
	const out: NodeParent[] = [];
	if (includeSelf && (node as unknown as { childCount?: number }).childCount !== undefined) {
		out.push(node as unknown as NodeParent);
	}
	let walker: NodeParent | null = node.parent;
	while (walker) {
		out.push(walker);
		walker = (walker as { parent?: NodeParent | null }).parent ?? null;
	}
	return out;
}
