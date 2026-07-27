// SPDX-License-Identifier: MIT

import type { DocumentFragment } from './documentfragment.js';
import { Element } from './element.js';
import { Text } from './text.js';
import type { Node } from './node.js';

export interface SchemaItemDefinition {
	inheritAllFrom?: string;
	inheritTypesFrom?: string | string[];
	allowIn?: string | string[];
	allowChildren?: string | string[];
	disallowChildren?: string | string[];
	allowAttributes?: string | string[];
	disallowAttributes?: string | string[];
	isBlock?: boolean;
	isInline?: boolean;
	isLimit?: boolean;
	isObject?: boolean;
	isContent?: boolean;
	isSelectable?: boolean;
}

export interface SchemaAttributeProperties {
	isFormatting?: boolean;
	copyOnEnter?: boolean;
}

export interface SchemaCompiledDefinition {
	name: string;
	allowIn: ReadonlySet<string>;
	allowChildren: ReadonlySet<string>;
	disallowChildren: ReadonlySet<string>;
	allowAttributes: ReadonlySet<string>;
	disallowAttributes: ReadonlySet<string>;
	isBlock: boolean;
	isInline: boolean;
	isLimit: boolean;
	isObject: boolean;
	isContent: boolean;
	isSelectable: boolean;
}

interface MutableCompiledDefinition {
	name: string;
	allowIn: Set<string>;
	allowChildren: Set<string>;
	disallowChildren: Set<string>;
	allowAttributes: Set<string>;
	disallowAttributes: Set<string>;
	isBlock: boolean;
	isInline: boolean;
	isLimit: boolean;
	isObject: boolean;
	isContent: boolean;
	isSelectable: boolean;
}

const BUILTINS: ReadonlyArray<[string, SchemaItemDefinition]> = [
	['$root', { isLimit: true }],
	['$container', { allowIn: '$root' }],
	['$block', { allowIn: '$root', allowChildren: ['$text', '$inlineObject'], isBlock: true }],
	['$blockObject', { allowIn: '$root', isBlock: true, isObject: true, isContent: true, isSelectable: true }],
	['$inlineObject', { allowIn: '$block', isInline: true, isObject: true, isContent: true, isSelectable: true }],
	['$text', { allowIn: '$block', isInline: true, isContent: true }],
	['$marker', {}],
	['$clipboardHolder', { allowChildren: '$block' }],
	['$documentFragment', {}],
];

const EMPTY_ATTRIBUTE_PROPERTIES: Readonly<SchemaAttributeProperties> = Object.freeze({});
const ALL_CHECKS = '*';
const ATTRIBUTE_CHECK_SEPARATOR = '\u0000';

export interface SchemaChildCheckContext {
	readonly parent: Element | DocumentFragment;
	readonly parentName: string;
	readonly child: string | Node;
	readonly childName: string;
}

export interface SchemaAttributeCheckContext {
	readonly item: string | Element | Text;
	readonly itemName: string;
	readonly attributeName: string;
}

export type SchemaChildCheckCallback = (context: SchemaChildCheckContext) => boolean | void;
export type SchemaAttributeCheckCallback = (context: SchemaAttributeCheckContext) => boolean | void;

function toArray(value: string | string[] | undefined): string[] {
	if (value == null) return [];
	return Array.isArray(value) ? value.slice() : [value];
}

export class Schema {
	private readonly _sourceDefs: Map<string, SchemaItemDefinition[]> = new Map();
	private readonly _attributeProperties: Map<string, SchemaAttributeProperties> = new Map();
	private readonly _childChecks: Map<string, SchemaChildCheckCallback[]> = new Map();
	private readonly _attributeChecks: Map<string, SchemaAttributeCheckCallback[]> = new Map();
	private _compiled: Map<string, MutableCompiledDefinition> | null = null;

	constructor() {
		for (const [name, def] of BUILTINS) this.register(name, def);
	}

	register(name: string, definition: SchemaItemDefinition = {}): void {
		if (this._sourceDefs.has(name)) {
			throw new Error(`Schema.register: '${name}' is already registered`);
		}
		this._sourceDefs.set(name, [definition]);
		this._compiled = null;
	}

	extend(name: string, definition: SchemaItemDefinition): void {
		const list = this._sourceDefs.get(name);
		if (!list) throw new Error(`Schema.extend: '${name}' is not registered`);
		list.push(definition);
		this._compiled = null;
	}

	isRegistered(name: string): boolean {
		return this._sourceDefs.has(name);
	}

	getDefinition(elementOrName: string | Element): SchemaCompiledDefinition | undefined {
		const name = typeof elementOrName === 'string' ? elementOrName : elementOrName.name;
		return this._getCompiled().get(name);
	}

	getDefinitions(): IterableIterator<SchemaCompiledDefinition> {
		return this._getCompiled().values();
	}

	isBlock(item: string | Element): boolean {
		return this.getDefinition(item)?.isBlock ?? false;
	}

	isBlockElement(item: string | Element): boolean {
		const definition = this.getDefinition(item);
		return Boolean(definition?.isBlock && !definition.isObject);
	}

	isBlockObject(item: string | Element): boolean {
		const definition = this.getDefinition(item);
		return Boolean(definition?.isBlock && definition.isObject);
	}

	isInline(item: string | Element): boolean {
		return this.getDefinition(item)?.isInline ?? false;
	}

	isInlineElement(item: string | Element): boolean {
		const definition = this.getDefinition(item);
		return Boolean(definition?.isInline && !definition.isObject && definition.name !== '$text');
	}

	isInlineObject(item: string | Element): boolean {
		const definition = this.getDefinition(item);
		return Boolean(definition?.isInline && definition.isObject);
	}

	isLimit(item: string | Element): boolean {
		return this.getDefinition(item)?.isLimit ?? false;
	}

	isObject(item: string | Element): boolean {
		return this.getDefinition(item)?.isObject ?? false;
	}

	isContent(item: string | Element): boolean {
		return this.getDefinition(item)?.isContent ?? false;
	}

	isSelectable(item: string | Element): boolean {
		return this.getDefinition(item)?.isSelectable ?? false;
	}

	checkChild(parent: Element | DocumentFragment, child: string | Node): boolean {
		const parentName = parent instanceof Element ? parent.name : '$documentFragment';
		const childName = typeof child === 'string' ? child : child instanceof Text ? '$text' : (child as Element).name;
		const parentDef = this._getCompiled().get(parentName);
		const childDef = this._getCompiled().get(childName);
		if (!parentDef || !childDef) return false;

		const context: SchemaChildCheckContext = { parent, parentName, child, childName };
		if (childName === '$marker') return this._evaluateChildChecks(context, true);

		let allowed = false;
		if (parentDef.allowChildren.has(childName)) allowed = true;
		for (const allowedChild of parentDef.allowChildren) {
			if (matchesSchemaReference(childName, childDef, allowedChild)) allowed = true;
		}
		if (childDef.allowIn.has(parentName)) allowed = true;
		for (const allowedParent of childDef.allowIn) {
			if (matchesSchemaReference(parentName, parentDef, allowedParent)) allowed = true;
		}

		if (allowed && this._isChildDisallowed(parentDef, childName, childDef)) return false;
		return this._evaluateChildChecks(context, allowed);
	}

	checkAttribute(item: string | Element | Text, attributeName: string): boolean {
		const name = typeof item === 'string' ? item : item instanceof Text ? '$text' : item.name;
		const def = this._getCompiled().get(name);
		if (!def) return false;
		if (def.disallowAttributes.has(attributeName)) return false;
		return this._evaluateAttributeChecks({ item, itemName: name, attributeName }, def.allowAttributes.has(attributeName));
	}

	addChildCheck(callback: SchemaChildCheckCallback, parentName?: string): void {
		appendCheck(this._childChecks, parentName ?? ALL_CHECKS, callback);
	}

	addAttributeCheck(callback: SchemaAttributeCheckCallback, itemName?: string, attributeName?: string): void {
		appendCheck(this._attributeChecks, attributeCheckKey(itemName ?? ALL_CHECKS, attributeName), callback);
	}

	setAttributeProperties(attributeName: string, properties: SchemaAttributeProperties): void {
		const current = this._attributeProperties.get(attributeName) ?? {};
		this._attributeProperties.set(attributeName, { ...current, ...properties });
	}

	getAttributeProperties(attributeName: string): Readonly<SchemaAttributeProperties> {
		return this._attributeProperties.get(attributeName) ?? EMPTY_ATTRIBUTE_PROPERTIES;
	}

	isFormattingAttribute(attributeName: string): boolean {
		return this.getAttributeProperties(attributeName).isFormatting === true;
	}

	getFormattingAttributes(): string[] {
		return [...this._attributeProperties.entries()]
			.filter(([, properties]) => properties.isFormatting === true)
			.map(([attributeName]) => attributeName);
	}

	private _getCompiled(): Map<string, MutableCompiledDefinition> {
		if (this._compiled) return this._compiled;
		const compiled = new Map<string, MutableCompiledDefinition>();
		for (const name of this._sourceDefs.keys()) {
			compiled.set(name, {
				name,
				allowIn: new Set(),
				allowChildren: new Set(),
				disallowChildren: new Set(),
				allowAttributes: new Set(),
				disallowAttributes: new Set(),
				isBlock: false,
				isInline: false,
				isLimit: false,
				isObject: false,
				isContent: false,
				isSelectable: false,
			});
		}
		const visiting = new Set<string>();
		const merge = (name: string): MutableCompiledDefinition => {
			const target = compiled.get(name)!;
			if (visiting.has(name)) return target;
			visiting.add(name);
			for (const def of this._sourceDefs.get(name)!) {
				if (def.inheritAllFrom && compiled.has(def.inheritAllFrom)) {
					const parent = merge(def.inheritAllFrom);
					for (const v of parent.allowIn) target.allowIn.add(v);
					for (const v of parent.allowChildren) target.allowChildren.add(v);
					for (const v of parent.disallowChildren) target.disallowChildren.add(v);
					for (const v of parent.allowAttributes) target.allowAttributes.add(v);
					for (const v of parent.disallowAttributes) target.disallowAttributes.add(v);
					target.isBlock ||= parent.isBlock;
					target.isInline ||= parent.isInline;
					target.isLimit ||= parent.isLimit;
					target.isObject ||= parent.isObject;
					target.isContent ||= parent.isContent;
					target.isSelectable ||= parent.isSelectable;
				}
				for (const from of toArray(def.inheritTypesFrom)) {
					if (!compiled.has(from)) continue;
					const parent = merge(from);
					target.isBlock ||= parent.isBlock;
					target.isInline ||= parent.isInline;
					target.isLimit ||= parent.isLimit;
					target.isObject ||= parent.isObject;
					target.isContent ||= parent.isContent;
					target.isSelectable ||= parent.isSelectable;
				}
				for (const v of toArray(def.allowIn)) target.allowIn.add(v);
				for (const v of toArray(def.allowChildren)) target.allowChildren.add(v);
				for (const v of toArray(def.disallowChildren)) target.disallowChildren.add(v);
				for (const v of toArray(def.allowAttributes)) target.allowAttributes.add(v);
				for (const v of toArray(def.disallowAttributes)) target.disallowAttributes.add(v);
				if (def.isBlock) target.isBlock = true;
				if (def.isInline) target.isInline = true;
				if (def.isLimit) target.isLimit = true;
				if (def.isObject) target.isObject = true;
				if (def.isContent) target.isContent = true;
				if (def.isSelectable) target.isSelectable = true;
			}
			visiting.delete(name);
			return target;
		};
		for (const name of this._sourceDefs.keys()) merge(name);
		this._compiled = compiled;
		return compiled;
	}

	private _isChildDisallowed(
		parentDef: MutableCompiledDefinition,
		childName: string,
		childDef: MutableCompiledDefinition,
	): boolean {
		if (parentDef.disallowChildren.has(childName)) return true;
		for (const disallowedChild of parentDef.disallowChildren) {
			if (matchesSchemaReference(childName, childDef, disallowedChild)) return true;
		}
		return false;
	}

	private _evaluateChildChecks(context: SchemaChildCheckContext, fallback: boolean): boolean {
		const checked = evaluateSchemaChecks([
			...(this._childChecks.get(ALL_CHECKS) ?? []),
			...(this._childChecks.get(context.parentName) ?? []),
		], context);
		return checked ?? fallback;
	}

	private _evaluateAttributeChecks(context: SchemaAttributeCheckContext, fallback: boolean): boolean {
		const callbacks: SchemaAttributeCheckCallback[] = [];
		for (const key of [
			attributeCheckKey(ALL_CHECKS),
			attributeCheckKey(ALL_CHECKS, context.attributeName),
			attributeCheckKey(context.itemName),
			attributeCheckKey(context.itemName, context.attributeName),
		]) {
			callbacks.push(...(this._attributeChecks.get(key) ?? []));
		}
		const checked = evaluateSchemaChecks(callbacks, context);
		return checked ?? fallback;
	}
}

function appendCheck<T>(checks: Map<string, T[]>, key: string, callback: T): void {
	const callbacks = checks.get(key);
	if (callbacks) {
		callbacks.push(callback);
	} else {
		checks.set(key, [callback]);
	}
}

function attributeCheckKey(itemName: string, attributeName?: string): string {
	return attributeName ? `${itemName}${ATTRIBUTE_CHECK_SEPARATOR}${attributeName}` : itemName;
}

function evaluateSchemaChecks<TContext>(
	callbacks: ReadonlyArray<(context: TContext) => boolean | void>,
	context: TContext,
): boolean | undefined {
	let allowed: boolean | undefined;
	for (const callback of callbacks) {
		const result = callback(context);
		if (result === false) return false;
		if (result === true) allowed = true;
	}
	return allowed;
}

function matchesSchemaReference(
	actualName: string,
	actualDef: SchemaCompiledDefinition,
	referenceName: string,
): boolean {
	if (actualName === referenceName) return true;
	if (!referenceName.startsWith('$')) return false;

	switch (referenceName) {
		case '$block':
			return actualDef.isBlock;
		case '$blockObject':
			return actualDef.isBlock && actualDef.isObject;
		case '$inlineObject':
			return actualDef.isInline && actualDef.isObject;
		case '$text':
			return actualName === '$text';
		case '$root':
		case '$container':
		case '$marker':
		case '$clipboardHolder':
		case '$documentFragment':
			return actualName === referenceName;
		default:
			return false;
	}
}
