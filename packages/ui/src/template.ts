// SPDX-License-Identifier: MIT

import type { Observable } from '@editor-clone/utils';

/**
 * Declarative template DSL for UI views.
 *
 * Bindings subscribe to `@editor-clone/utils` Observable `change:*` events and update only
 * affected DOM nodes — no string templating or full-tree re-render.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#concept-node-insert
 */
export interface TemplateBinding {
	readonly observable: Observable;
	readonly property: string;
	readonly transform?: (value: unknown) => unknown;
}

export interface TemplateIfBinding {
	readonly observable: Observable;
	readonly property: string;
	readonly valueIfTrue: unknown;
	readonly transform?: (value: unknown) => unknown;
}

export type TemplateAttributeInput =
	| string
	| boolean
	| null
	| undefined
	| TemplateBinding
	| TemplateIfBinding
	| ReadonlyArray<string | TemplateBinding | TemplateIfBinding>;

export interface TemplateTextNode {
	readonly text: string | TemplateBinding;
}

export interface TemplateIfNode {
	readonly if: TemplateBinding | TemplateIfBinding;
	readonly then: ReadonlyArray<TemplateChildNode>;
	readonly else?: ReadonlyArray<TemplateChildNode>;
	readonly tag?: string;
}

export interface TemplateRepeatNode {
	readonly forEach: TemplateBinding;
	readonly render: (item: unknown, index: number) => TemplateChildNode;
	readonly empty?: ReadonlyArray<TemplateChildNode>;
	readonly tag?: string;
}

export type TemplateChildNode = TemplateElementNode | TemplateTextNode | TemplateIfNode | TemplateRepeatNode;

export interface TemplateElementNode {
	readonly tag: string;
	readonly attributes?: Record<string, TemplateAttributeInput>;
	readonly children?: ReadonlyArray<TemplateChildNode>;
	readonly on?: Record<string, TemplateBinding | ((event: Event) => void)>;
}

export type TemplateDefinition = TemplateElementNode;

export interface TemplateBindChain {
	to(property: string, transform?: (value: unknown) => unknown): TemplateBinding;
	if(property: string, valueIfTrue: unknown, transform?: (value: unknown) => unknown): TemplateIfBinding;
}

type BindingUnsubscribe = () => void;

function isBinding(value: unknown): value is TemplateBinding {
	return (
		typeof value === 'object' &&
		value !== null &&
		'observable' in value &&
		'property' in value &&
		!('valueIfTrue' in value)
	);
}

function isIfBinding(value: unknown): value is TemplateIfBinding {
	return (
		typeof value === 'object' &&
		value !== null &&
		'observable' in value &&
		'property' in value &&
		'valueIfTrue' in value
	);
}

function resolveBindingValue(binding: TemplateBinding): unknown {
	const raw = binding.observable.get(binding.property);
	return binding.transform ? binding.transform(raw) : raw;
}

function resolveIfBindingValue(binding: TemplateIfBinding): unknown {
	const raw = binding.observable.get(binding.property);
	const truthy = binding.transform ? binding.transform(raw) : raw;
	return truthy ? binding.valueIfTrue : undefined;
}

function normalizeClassTokens(input: TemplateAttributeInput): string {
	if (input === null || input === undefined || input === false) return '';
	if (typeof input === 'string') return input;
	if (Array.isArray(input)) {
		return input
			.map(token => {
				if (typeof token === 'string') return token;
				if (isBinding(token)) {
					const value = resolveBindingValue(token);
					return value === null || value === undefined || value === false ? '' : String(value);
				}
				if (isIfBinding(token)) {
					const value = resolveIfBindingValue(token);
					return value === null || value === undefined || value === false ? '' : String(value);
				}
				return '';
			})
			.filter(Boolean)
			.join(' ');
	}
	if (isBinding(input)) {
		const value = resolveBindingValue(input);
		return value === null || value === undefined || value === false ? '' : String(value);
	}
	if (isIfBinding(input)) {
		const value = resolveIfBindingValue(input);
		return value === null || value === undefined || value === false ? '' : String(value);
	}
	return input ? 'true' : '';
}

function resolveAttributeValue(input: TemplateAttributeInput): string | null {
	if (input === null || input === undefined || input === false) return null;
	if (typeof input === 'string') return input;
	if (Array.isArray(input)) return normalizeClassTokens(input) || null;
	if (typeof input === 'boolean') return input ? '' : null;
	if (isBinding(input)) {
		const value = resolveBindingValue(input);
		if (value === null || value === undefined || value === false) return null;
		return String(value);
	}
	if (isIfBinding(input)) {
		const value = resolveIfBindingValue(input);
		if (value === null || value === undefined || value === false) return null;
		return String(value);
	}
	return null;
}

export default class Template {
	private readonly _definition: TemplateDefinition;
	private readonly _unsubscribe: BindingUnsubscribe[] = [];
	private _root: HTMLElement | null = null;
	private readonly _textNodes = new Map<TemplateBinding, Text>();
	private readonly _attributeBindings = new Map<HTMLElement, Map<string, TemplateBinding | TemplateIfBinding>>();
	private readonly _classBindings = new Map<
		HTMLElement,
		ReadonlyArray<string | TemplateBinding | TemplateIfBinding>
	>();

	constructor(definition: TemplateDefinition) {
		this._definition = definition;
	}

	static bind(observable: Observable): TemplateBindChain {
		return {
			to: (property, transform) => ({ observable, property, transform }),
			if: (property, valueIfTrue, transform) => ({
				observable,
				property,
				valueIfTrue,
				transform,
			}),
		};
	}

	render(): { element: HTMLElement; update(): void } {
		if (this._root) {
			return { element: this._root, update: () => this._applyAllBindings() };
		}

		this._root = this._renderNode(this._definition) as HTMLElement;
		this._applyAllBindings();
		return { element: this._root, update: () => this._applyAllBindings() };
	}

	destroy(): void {
		for (const off of this._unsubscribe) off();
		this._unsubscribe.length = 0;
		this._textNodes.clear();
		this._attributeBindings.clear();
		this._classBindings.clear();
		this._root = null;
	}

	private _renderNode(node: TemplateChildNode): HTMLElement | Text {
		if ('if' in node) return this._renderIfNode(node);
		if ('forEach' in node) return this._renderRepeatNode(node);
		if ('text' in node) {
			const textNode = document.createTextNode(typeof node.text === 'string' ? node.text : '');
			if (isBinding(node.text)) {
				this._textNodes.set(node.text, textNode);
				this._watchBinding(node.text, () => {
					const value = resolveBindingValue(node.text as TemplateBinding);
					textNode.data = value === null || value === undefined ? '' : String(value);
				});
			}
			return textNode;
		}

		const element = document.createElement(node.tag);

		if (node.attributes) {
			const attrMap = new Map<string, TemplateBinding | TemplateIfBinding>();
			for (const [name, value] of Object.entries(node.attributes)) {
				if (name === 'class' && Array.isArray(value)) {
					this._classBindings.set(element, value);
					for (const token of value) {
						if (isBinding(token) || isIfBinding(token)) {
							this._watchBinding(token, () => this._applyClassAttribute(element, value));
						}
					}
					element.className = normalizeClassTokens(value);
					continue;
				}

				if (isBinding(value) || isIfBinding(value)) {
					attrMap.set(name, value);
					this._watchBinding(value, () => this._applyAttribute(element, name, value));
					continue;
				}
				const resolved = resolveAttributeValue(value);
				if (resolved !== null) {
					if (name === 'class') element.className = resolved;
					else element.setAttribute(name, resolved);
				}
			}
			if (attrMap.size > 0) this._attributeBindings.set(element, attrMap);
		}

		if (node.children) {
			for (const child of node.children) {
				element.appendChild(this._renderNode(child));
			}
		}

		if (node.on) {
			for (const [eventName, handler] of Object.entries(node.on)) {
				if (typeof handler === 'function') {
					element.addEventListener(eventName, handler);
					this._unsubscribe.push(() => element.removeEventListener(eventName, handler));
					continue;
				}
				const listener = () => {
					const target = handler.observable;
					const method = (target as unknown as Record<string, unknown>)[handler.property];
					if (typeof method === 'function') {
						(method as (...args: unknown[]) => unknown).call(target);
						return;
					}
					target.fire(handler.property);
				};
				element.addEventListener(eventName, listener);
				this._unsubscribe.push(() => element.removeEventListener(eventName, listener));
			}
		}

		return element;
	}

	private _renderIfNode(node: TemplateIfNode): HTMLElement {
		const host = document.createElement(node.tag ?? 'span');
		host.setAttribute('data-editor-template-if', '');
		const renderBranch = (): void => {
			const raw = isIfBinding(node.if) ? resolveIfBindingValue(node.if) : resolveBindingValue(node.if);
			const active = raw === null || raw === undefined || raw === false ? (node.else ?? []) : node.then;
			host.replaceChildren();
			for (const child of active) host.appendChild(this._renderNode(child));
		};
		this._watchBinding(node.if, renderBranch);
		return host;
	}

	private _renderRepeatNode(node: TemplateRepeatNode): HTMLElement {
		const host = document.createElement(node.tag ?? 'span');
		host.setAttribute('data-editor-template-repeat', node.forEach.property);
		const renderList = (): void => {
			const raw = resolveBindingValue(node.forEach);
			const items = Array.isArray(raw)
				? raw
				: raw && typeof raw === 'object' && Symbol.iterator in raw
					? [...(raw as Iterable<unknown>)]
					: [];
			host.replaceChildren();
			const children =
				items.length > 0 ? items.map((item, index) => node.render(item, index)) : (node.empty ?? []);
			for (const child of children) host.appendChild(this._renderNode(child));
		};
		this._watchBinding(node.forEach, renderList);
		return host;
	}

	/**
	 * @see https://html.spec.whatwg.org/multipage/dom.html
	 */
	private _watchBinding(binding: TemplateBinding | TemplateIfBinding, callback: () => void): void {
		const eventName = `change:${binding.property}`;
		const handler = () => callback();
		binding.observable.on(eventName, handler);
		this._unsubscribe.push(() => binding.observable.off(eventName, handler));
		callback();
	}

	private _applyClassAttribute(
		element: HTMLElement,
		tokens: ReadonlyArray<string | TemplateBinding | TemplateIfBinding>,
	): void {
		element.className = normalizeClassTokens(tokens);
	}

	private _applyAttribute(element: HTMLElement, name: string, value: TemplateBinding | TemplateIfBinding): void {
		const resolved = isIfBinding(value) ? resolveIfBindingValue(value) : resolveBindingValue(value);
		if (resolved === null || resolved === undefined || resolved === false) {
			element.removeAttribute(name);
			if (name === 'class') element.className = '';
			return;
		}
		const stringValue = String(resolved);
		if (name === 'class') element.className = stringValue;
		else element.setAttribute(name, stringValue);
	}

	private _applyAllBindings(): void {
		for (const [binding, textNode] of this._textNodes) {
			const value = resolveBindingValue(binding);
			textNode.data = value === null || value === undefined ? '' : String(value);
		}
		for (const [element, tokens] of this._classBindings) {
			this._applyClassAttribute(element, tokens);
		}
		for (const [element, attrs] of this._attributeBindings) {
			for (const [name, binding] of attrs) {
				this._applyAttribute(element, name, binding);
			}
		}
	}
}
