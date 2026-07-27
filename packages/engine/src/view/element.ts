// SPDX-License-Identifier: MIT

import type ViewDocument from './document.js';
import ViewNode, { type ViewNodeParent } from './node.js';

/**
 * Base view element node. Corresponds to a DOM element after conversion.
 *
 * Subclasses constrain behaviour:
 * - {@link ContainerElement} — holds children, renders opening+closing tags.
 * - {@link AttributeElement} — lightweight wrapper that adds an attribute
 *   (e.g. `bold`, `italic`) and honours priority ordering.
 * - {@link EmptyElement} — self-closing inline element (e.g. `<br>`, `<img>`).
 * - {@link UIElement} — plugin-owned DOM; the engine never mutates its DOM.
 * - {@link RawElement} — opaque view element that holds a raw DOM node
 *   (used by custom features).
 * - {@link EditableElement} — root editable container.
 */
export default class ViewElement extends ViewNode {
	declare document: ViewDocument | null;

	readonly name: string;

	/**
	 * @internal Back-reference set during DOM reconciliation by the Renderer.
	 */
	_domElement: HTMLElement | null = null;

	private readonly _children: ViewNode[] = [];
	private readonly _attrs: Map<string, string> = new Map();
	private readonly _unsafeAttributesToRender: Set<string> = new Set();

	constructor(document: ViewDocument | null, name: string) {
		super();
		this.document = document;
		this.name = name;
	}

	override get type(): number {
		return 1;
	}

	override get offsetSize(): number {
		return 1;
	}

	get childCount(): number {
		return this._children.length;
	}

	get maxOffset(): number {
		let total = 0;
		for (const child of this._children) total += viewChildOffsetSize(child);
		return total;
	}

	get isEmpty(): boolean {
		return this._children.length === 0;
	}

	getChild(index: number): ViewNode | undefined {
		return this._children[index];
	}

	getChildIndex(node: ViewNode): number | null {
		const idx = this._children.indexOf(node);
		return idx === -1 ? null : idx;
	}

	getChildren(): IterableIterator<ViewNode> {
		return this._children[Symbol.iterator]();
	}

	// --- Attribute API ---

	getAttribute(key: string): string | undefined {
		return this._attrs.get(key);
	}

	hasAttribute(key: string): boolean {
		return this._attrs.has(key);
	}

	getAttributeKeys(): IterableIterator<string> {
		return this._attrs.keys();
	}

	getAttributes(): IterableIterator<[string, string]> {
		return this._attrs.entries();
	}

	getStyle(): Readonly<Record<string, string>>;
	getStyle(property: string): string | undefined;
	getStyle(property?: string): Readonly<Record<string, string>> | string | undefined {
		const styles = parseStyleAttribute(this._attrs.get('style') ?? '');
		if (property === undefined) return styles;
		return styles[normalizeStylePropertyName(property)];
	}

	/** @internal */
	_setAttribute(key: string, value: unknown): void {
		this._attrs.set(key, normalizeViewAttributeValue(key, value));
	}

	/** @internal */
	_removeAttribute(key: string): boolean {
		return this._attrs.delete(key);
	}

	/** @internal */
	_setUnsafeAttributesToRender(names: readonly string[] | undefined): void {
		this._unsafeAttributesToRender.clear();
		for (const name of names ?? []) {
			if (typeof name === 'string' && name.trim()) this._unsafeAttributesToRender.add(name.trim().toLowerCase());
		}
	}

	/** @internal */
	_shouldRenderUnsafeAttribute(name: string): boolean {
		return this._unsafeAttributesToRender.has(name.toLowerCase());
	}

	/** @internal */
	_getUnsafeAttributesToRender(): readonly string[] {
		return [...this._unsafeAttributesToRender].sort();
	}

	// --- Internal mutation API ---

	/** @internal */
	_insertChild(index: number, items: ViewNode | Iterable<ViewNode>): void {
		const list = Array.isArray(items) ? items : [items];
		for (const item of list) {
			if (item.parent) {
				throw new Error('ViewElement._insertChild: node already has a parent');
			}
			item._setParent(this as unknown as ViewNodeParent);
		}
		this._children.splice(index, 0, ...list);
	}

	/** @internal */
	_removeChildren(index: number, howMany = 1): ViewNode[] {
		const removed = this._children.splice(index, howMany);
		for (const item of removed) item._setParent(null);
		return removed;
	}

	/** @internal */
	_appendChild(child: ViewNode): void {
		this._insertChild(this._children.length, child);
	}
}

function viewChildOffsetSize(child: ViewNode): number {
	const maybeElement = child as ViewNode & { readonly maxOffset?: number; readonly type?: number };
	// Attribute elements are transparent formatting wrappers: their parent
	// offset space is the wrapped inline content width, not one structural
	// element slot. Container/empty/UI/raw elements, including empty inline
	// anchors such as bookmarks, still occupy one slot so model↔view
	// selection mapping does not clamp positions after them.
	if (maybeElement.type === 4 && typeof maybeElement.maxOffset === 'number') {
		return maybeElement.maxOffset;
	}
	return child.offsetSize;
}

function normalizeViewAttributeValue(key: string, value: unknown): string {
	if (key === 'class' && Array.isArray(value)) {
		return value
			.map(item => String(item).trim())
			.filter(Boolean)
			.join(' ');
	}
	return String(value);
}

function parseStyleAttribute(style: string): Readonly<Record<string, string>> {
	const styles: Record<string, string> = {};
	for (const declaration of splitCssDeclarations(style)) {
		const separator = declaration.indexOf(':');
		if (separator < 0) continue;
		const name = normalizeStylePropertyName(declaration.slice(0, separator));
		const value = declaration.slice(separator + 1).trim();
		if (!name || !value) continue;
		styles[name] = value;
	}
	return Object.freeze(styles);
}

function normalizeStylePropertyName(property: string): string {
	const trimmed = property.trim();
	return trimmed.startsWith('--') ? trimmed : trimmed.toLowerCase();
}

function splitCssDeclarations(style: string): string[] {
	const declarations: string[] = [];
	let current = '';
	let quote: '"' | "'" | null = null;
	let depth = 0;

	for (let i = 0; i < style.length; i++) {
		const char = style[i]!;
		if (quote) {
			current += char;
			if (char === quote && style[i - 1] !== '\\') quote = null;
			continue;
		}
		if (char === '"' || char === "'") {
			quote = char;
			current += char;
			continue;
		}
		if (char === '(') depth++;
		else if (char === ')' && depth > 0) depth--;
		if (char === ';' && depth === 0) {
			declarations.push(current);
			current = '';
			continue;
		}
		current += char;
	}
	if (current) declarations.push(current);
	return declarations;
}
