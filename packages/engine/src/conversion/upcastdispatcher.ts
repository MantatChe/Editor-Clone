// SPDX-License-Identifier: MIT

import { Emitter, type EmitterEventInfo, priorities, type PriorityString } from '@editor-clone/utils';
import { DocumentFragment } from '../model/documentfragment.js';
import { Element } from '../model/element.js';
import { Position } from '../model/position.js';
import { Range } from '../model/range.js';
import { RootElement } from '../model/rootelement.js';
import { Text } from '../model/text.js';
import type { Writer } from '../model/writer.js';
import type { Schema } from '../model/schema.js';
import ContainerElement from '../view/containerelement.js';
import type ViewElement from '../view/element.js';
import ViewText from '../view/text.js';
import type ViewNode from '../view/node.js';
import { ViewDocumentFragment } from '../view/documentfragment.js';
import ElementConsumable from './elementconsumable.js';
import {
	createUpcastApi,
	insertUpcastResult,
	isViewElement,
	isViewText,
	type UpcastConversionApi,
} from './upcasthelpers.js';

/**
 * Result of an upcast element conversion.
 */
export interface UpcastElementResult {
	name: string;
	attributes?: Record<string, unknown>;
	children?: UpcastResult[];
}

/**
 * Result of an upcast text conversion.
 */
export interface UpcastTextResult {
	data: string;
	type: 'text';
	attributes?: Record<string, unknown>;
}

export type UpcastResult = UpcastElementResult | UpcastTextResult;

export interface UpcastEventData {
	viewItem: ViewNode;
	modelCursor?: Element;
	modelRange?: unknown;
}

export type UpcastConverterCallback = (
	eventInfo: EmitterEventInfo,
	data: UpcastEventData,
	conversionApi: UpcastConversionApi,
) => void;

export interface DataMarkerUpcastConfig {
	readonly model: string;
	readonly view: string;
	readonly converterPriority?: PriorityString;
}

interface RegisteredDataMarker extends DataMarkerUpcastConfig {
	readonly priority: PriorityString;
}

interface PendingDataMarker {
	readonly start: DataMarkerAnchor;
	readonly model: string;
	readonly order: number;
}

interface CompletedDataMarker {
	readonly name: string;
	readonly model: string;
	readonly start: DataMarkerAnchor;
	readonly end: DataMarkerAnchor;
	readonly order: number;
}

interface DataMarkerImportState {
	readonly pending: Map<string, PendingDataMarker>;
	readonly completed: CompletedDataMarker[];
	nextOrder: number;
}

interface DataMarkerAnchor {
	readonly parent: Element | DocumentFragment;
	readonly offset: number;
}

const DATA_MARKER_ATTR = 'data-editor-clone-marker';
const DATA_MARKER_NAME_ATTR = 'data-editor-clone-marker-name';
const DATA_MARKER_BOUNDARY_ATTR = 'data-editor-clone-marker-boundary';

/**
 * Walks the view tree depth-first and converts view nodes to model
 * representations via registered converters. Two dispatch paths share the
 * same handler registry (`_elementHandlers`): the live `convert()` path
 * (with a model writer) and the side-effect-free `upcastElement()` path
 * (used by data ingest to build a JSON-serializable tree).
 *
 * @see https://html.spec.whatwg.org/multipage/parsing.html
 * @see https://dom.spec.whatwg.org/#concept-tree-order
 */
export class UpcastDispatcher extends Emitter {
	/**
	 * Convert a view subtree into model nodes inserted at `modelCursor`.
	 */
	convert(
		viewItem: ViewNode | ViewDocumentFragment,
		modelWriter: Writer,
		modelCursor: Element | DocumentFragment,
	): void {
		const api = createUpcastApi(modelWriter, this);
		const previousMarkers = this._dataMarkerImport;
		const state: DataMarkerImportState = { pending: new Map(), completed: [], nextOrder: 0 };
		this._dataMarkerImport = state;
		try {
			if ('getChildren' in viewItem) {
				this.convertChildrenInto(viewItem, api, modelCursor);
			} else if (isViewElement(viewItem) && this._convertDataMarkerElement(viewItem, api, modelCursor)) {
				// Converted as a transparent marker wrapper/boundary.
			} else {
				const converted = this.convertNode(viewItem, api);
				if (converted) {
					modelWriter.append(converted, modelCursor);
				}
			}
			this._flushDataMarkers(state, modelWriter);
		} finally {
			this._dataMarkerImport = previousMarkers;
		}
	}

	/**
	 * Convert a view element/document-fragment's children into the supplied
	 * model cursor. Data-marker boundary elements are transparent: they insert
	 * no model node and instead create/update marker ranges around the converted
	 * children.
	 */
	convertChildrenInto(
		viewElement: ViewElement | ViewDocumentFragment,
		api: UpcastConversionApi,
		modelCursor: Element | DocumentFragment,
	): void {
		for (const child of viewElement.getChildren()) {
			if (isTopLevelFillerBreak(viewElement, child)) continue;
			if (isViewElement(child) && this._convertDataMarkerElement(child, api, modelCursor)) continue;
			const converted = this.convertNode(child, api);
			if (converted) {
				if (shouldExposeTopLevelPhrasingChildren(child, converted, modelCursor, api.writer.model.schema)) {
					for (const nested of cloneChildren(converted, api.writer)) {
						api.writer.append(nested, modelCursor);
					}
					continue;
				}
				api.writer.append(converted, modelCursor);
			}
		}
	}

	/**
	 * Convert a view element (and its subtree) into JSON-serializable upcast results.
	 */
	upcastElement(viewElement: ViewElement, schema?: InlineWhitespaceSchema): UpcastElementResult {
		const consumable = new ElementConsumable();
		consumable.registerViewElement(viewElement);
		const children: UpcastResult[] = [];

		for (const child of viewElement.getChildren()) {
			if (isViewElement(child)) {
				children.push(this.upcastElement(child, schema));
			} else if (isViewText(child)) {
				children.push(this.upcastText(child));
			}
		}

		// `upcastElement` builds JSON-only results, so we never need a
		// model writer — the dispatcher's typed handler API runs without
		// the live `Writer`. Listeners that need a writer should subscribe
		// via the live `convert()` path instead.
		let convertedResult: UpcastElementResult | null = null;
		for (const handler of this._getElementHandlers(viewElement.name)) {
			const result = handler.callback({
				element: viewElement,
				consumable,
				children,
			}, undefined);
			if (!result) continue;
			if (!convertedResult) {
				convertedResult = result;
				continue;
			}
			if (convertedResult.name !== result.name) break;
			convertedResult = mergeUpcastElementResults(convertedResult, result);
		}
		if (convertedResult) {
			if (consumable.test(viewElement, 'name')) consumable.consume(viewElement, 'name');
			return {
				...convertedResult,
				children:
					convertedResult.children && shouldNormalizeInlineElementWhitespaceByName(convertedResult.name, schema)
						? normalizeInlineElementWhitespaceResults(convertedResult.children)
						: convertedResult.children,
			};
		}

		return {
			// Unknown wrappers should not leak their tag names into the model.
			// Returning a paragraph-shaped wrapper lets block converters flatten
			// unknown phrasing tags while still preserving their textual children.
			name: 'paragraph',
			children: children.length > 0 ? children : undefined,
		};
	}

	/**
	 * Convert a view text node into an upcast result.
	 */
	upcastText(viewText: ViewText): UpcastTextResult {
		const consumable = new ElementConsumable();
		for (const handler of this._textHandlers) {
			const result = handler.callback({ text: viewText, consumable });
			if (result) return result;
		}
		return { type: 'text', data: viewText.data };
	}

	convertNode(viewItem: ViewNode, api: UpcastConversionApi): Element | Text | null {
		if (isViewText(viewItem)) {
			return this._convertTextNode(viewItem, api);
		}
		if (isViewElement(viewItem)) {
			return this._convertElementNode(viewItem, api);
		}
		return null;
	}

	onElement(
		name: string | RegExp,
		callback: UpcastElementHandler['callback'],
		priority: PriorityString = priorities.normal,
	): void {
		this._simpleParagraphFastPathSafe = null;
		if (name instanceof RegExp) {
			this._elementPatternHandlers.push({ name, callback, priority });
			this._elementPatternHandlers.sort((a, b) => priorityWeight(b.priority) - priorityWeight(a.priority));
			return;
		}
		let handlers = this._elementHandlers.get(name);
		if (!handlers) {
			handlers = [];
			this._elementHandlers.set(name, handlers);
		}
		handlers.push({ name, callback, priority });
		handlers.sort((a, b) => priorityWeight(b.priority) - priorityWeight(a.priority));
	}

	onText(callback: UpcastTextHandler['callback'], priority: PriorityString = priorities.normal): void {
		this._simpleParagraphFastPathSafe = null;
		this._textHandlers.push({ callback, priority });
		this._textHandlers.sort((a, b) => priorityWeight(b.priority) - priorityWeight(a.priority));
	}

	registerDataMarker(config: DataMarkerUpcastConfig): void {
		this._simpleParagraphFastPathSafe = null;
		const priority = config.converterPriority ?? priorities.normal;
		this._dataMarkers.push({ ...config, priority });
		this._dataMarkers.sort((a, b) => priorityWeight(b.priority) - priorityWeight(a.priority));
	}

	/**
	 * @internal True when literal `<p>text</p>` data can use the direct model
	 * materialization fast path without bypassing any custom paragraph/text
	 * upcast semantics. Raw emitter listeners are checked by the caller via
	 * `hasListeners('element:p')`; when present, callers must use `convert()`
	 * so listener stop/consume side effects stay observable.
	 */
	canUseSimpleParagraphFastPath(): boolean {
		if (this._simpleParagraphFastPathSafe !== null) return this._simpleParagraphFastPathSafe;
		if (this._getElementHandlers('p').length === 0) {
			this._simpleParagraphFastPathSafe = false;
			return false;
		}

		const sample = new ContainerElement(null, 'p');
		sample._appendChild(new ViewText(null, 'x'));
		const result = this.upcastElement(sample);
		const child = result.children?.[0];
		this._simpleParagraphFastPathSafe =
			result.name === 'paragraph' &&
			result.attributes === undefined &&
			result.children?.length === 1 &&
			child !== undefined &&
			'type' in child &&
			child.type === 'text' &&
			child.data === 'x' &&
			child.attributes === undefined;
		return this._simpleParagraphFastPathSafe;
	}

	private readonly _elementHandlers = new Map<string, UpcastElementHandler[]>();
	private readonly _elementPatternHandlers: UpcastElementHandler[] = [];
	private readonly _textHandlers: UpcastTextHandler[] = [];
	private readonly _dataMarkers: RegisteredDataMarker[] = [];
	private _dataMarkerImport: DataMarkerImportState | null = null;
	private _simpleParagraphFastPathSafe: boolean | null = null;

	private _getElementHandlers(name: string): UpcastElementHandler[] {
		const literal = this._elementHandlers.get(name) ?? [];
		const pattern = this._elementPatternHandlers.filter(handler => {
			const matcher = handler.name;
			if (!(matcher instanceof RegExp)) return false;
			matcher.lastIndex = 0;
			return matcher.test(name);
		});
		if (literal.length === 0) return pattern;
		if (pattern.length === 0) return literal;
		return [...literal, ...pattern].sort((a, b) => priorityWeight(b.priority) - priorityWeight(a.priority));
	}

	private _convertElementNode(viewElement: ViewElement, api: UpcastConversionApi): Element | null {
		api.consumable.registerViewElement(viewElement);
		const data: UpcastEventData = { viewItem: viewElement };
		const info = this.fire(`element:${viewElement.name}`, data, api);
		if (info.stopped) return null;

		let convertedResult: UpcastElementResult | null = null;
		for (const handler of this._getElementHandlers(viewElement.name)) {
			const children: UpcastResult[] = [];
			for (const child of viewElement.getChildren()) {
				if (isViewElement(child)) children.push(this.upcastElement(child, api.writer.model.schema));
				else if (isViewText(child)) children.push(this.upcastText(child));
			}
			const result = handler.callback({ element: viewElement, consumable: api.consumable, children }, api);
			if (!result) continue;
			if (!convertedResult) {
				convertedResult = result;
				continue;
			}
			if (convertedResult.name !== result.name) break;
			convertedResult = mergeUpcastElementResults(convertedResult, result);
		}

		if (convertedResult) {
			if (api.consumable.test(viewElement, 'name')) {
				api.consumable.consume(viewElement, 'name');
			}
			const el = api.writer.createElement(convertedResult.name, convertedResult.attributes);
			const children =
				convertedResult.children && shouldNormalizeInlineElementWhitespace(el, api)
					? normalizeInlineElementWhitespaceResults(convertedResult.children)
					: convertedResult.children;
			if (children && !this._containsDataMarker(viewElement)) {
				for (const child of children) {
					insertUpcastResult(child, api.writer, el);
				}
			} else {
				api.convertChildren(viewElement, el);
			}
			return el;
		}

		if (api.consumable.consume(viewElement, 'name')) {
			const fallbackName = getFallbackModelElementName(viewElement.name, api);
			if (!fallbackName) return null;
			const el = api.writer.createElement(fallbackName);
			api.convertChildren(viewElement, el);
			return el;
		}
		return null;
	}

	private _containsDataMarker(viewElement: ViewElement): boolean {
		if (this._matchDataMarker(viewElement)) return true;
		for (const child of viewElement.getChildren()) {
			if (isViewElement(child) && this._containsDataMarker(child)) return true;
		}
		return false;
	}

	private _convertDataMarkerElement(
		viewElement: ViewElement,
		api: UpcastConversionApi,
		modelCursor: Element | DocumentFragment,
	): boolean {
		const descriptor = this._matchDataMarker(viewElement);
		if (!descriptor) return false;

		const markerName = viewElement.getAttribute(DATA_MARKER_NAME_ATTR) ?? descriptor.model;
		const boundary = viewElement.getAttribute(DATA_MARKER_BOUNDARY_ATTR);
		if (boundary === 'start') {
			this._rememberDataMarkerStart(markerName, descriptor.model, modelCursor);
			return true;
		}
		if (boundary === 'end') {
			this._commitDataMarker(markerName, modelCursor);
			return true;
		}

		const start = dataMarkerAnchor(modelCursor);
		this.convertChildrenInto(viewElement, api, modelCursor);
		const end = dataMarkerAnchor(modelCursor);
		this._rememberCompletedDataMarker(markerName, descriptor.model, start, end, this._takeDataMarkerOrder());
		return true;
	}

	private _matchDataMarker(viewElement: ViewElement): RegisteredDataMarker | null {
		for (const descriptor of this._dataMarkers) {
			if (viewElement.name !== descriptor.view) continue;
			const markerModel = viewElement.getAttribute(DATA_MARKER_ATTR);
			if (markerModel && !markerNameMatches(markerModel, descriptor.model)) continue;
			return descriptor;
		}
		return null;
	}

	private _rememberDataMarkerStart(markerName: string, model: string, modelCursor: Element | DocumentFragment): void {
		this._dataMarkerImport?.pending.set(markerName, {
			start: dataMarkerAnchor(modelCursor),
			model,
			order: this._takeDataMarkerOrder(),
		});
	}

	private _commitDataMarker(markerName: string, modelCursor: Element | DocumentFragment): void {
		const pending = this._dataMarkerImport?.pending.get(markerName);
		if (!pending) return;
		this._dataMarkerImport?.pending.delete(markerName);
		const end = dataMarkerAnchor(modelCursor);
		this._rememberCompletedDataMarker(markerName, pending.model, pending.start, end, pending.order);
	}

	private _takeDataMarkerOrder(): number {
		const state = this._dataMarkerImport;
		if (!state) return 0;
		return state.nextOrder++;
	}

	private _rememberCompletedDataMarker(
		markerName: string,
		model: string,
		start: DataMarkerAnchor,
		end: DataMarkerAnchor,
		order: number,
	): void {
		this._dataMarkerImport?.completed.push({ name: markerName, model, start, end, order });
	}

	private _flushDataMarkers(state: DataMarkerImportState, writer: Writer): void {
		for (const marker of [...state.completed].sort((a, b) => a.order - b.order)) {
			this._setDataMarker(marker.name, marker.model, marker.start, marker.end, writer);
		}
	}

	private _setDataMarker(
		markerName: string,
		model: string,
		start: DataMarkerAnchor,
		end: DataMarkerAnchor,
		writer: Writer,
	): void {
		if (!markerNameMatches(markerName, model)) return;
		try {
			const range = new Range(anchorToPosition(start), anchorToPosition(end));
			if (writer.model.markers.has(markerName)) {
				writer.updateMarker(markerName, { range, affectsData: true });
			} else {
				writer.addMarker(markerName, { range, usingOperation: true, affectsData: true });
			}
		} catch {
			// Malformed boundary pairs are ignored so data import can continue.
		}
	}

	private _convertTextNode(viewText: ViewText, api: UpcastConversionApi): Text | null {
		const data: UpcastEventData = { viewItem: viewText };
		const info = this.fire('text', data, api);
		if (info.stopped) return null;

		for (const handler of this._textHandlers) {
			const result = handler.callback({ text: viewText, consumable: api.consumable });
			if (result) {
				return api.writer.createText(result.data, result.attributes);
			}
		}

		if (api.consumable.consume(viewText, 'name')) {
			return api.writer.createText(viewText.data);
		}
		return null;
	}
}

function mergeUpcastElementResults(left: UpcastElementResult, right: UpcastElementResult): UpcastElementResult {
	return {
		name: left.name,
		attributes: mergeOptionalRecords(left.attributes, right.attributes),
		children: mergeOptionalChildren(left.children, right.children),
	};
}

function mergeOptionalChildren(
	left: UpcastResult[] | undefined,
	right: UpcastResult[] | undefined,
): UpcastResult[] | undefined {
	if (!left) return right;
	if (!right) return left;
	if (left.length !== right.length) return right;
	return left.map((leftChild, index) => mergeUpcastChild(leftChild, right[index]!));
}

function mergeUpcastChild(left: UpcastResult, right: UpcastResult): UpcastResult {
	if ('type' in left || 'type' in right) {
		if ('type' in left && 'type' in right && left.type === right.type && left.data === right.data) {
			return {
				type: 'text',
				data: right.data,
				attributes: mergeOptionalRecords(left.attributes, right.attributes),
			};
		}
		return right;
	}
	if (left.name !== right.name) return right;
	return {
		name: right.name,
		attributes: mergeOptionalRecords(left.attributes, right.attributes),
		children: mergeOptionalChildren(left.children, right.children),
	};
}

function mergeOptionalRecords(
	left: Record<string, unknown> | undefined,
	right: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
	if (!left && !right) return undefined;
	return { ...(left ?? {}), ...(right ?? {}) };
}

function getFallbackModelElementName(viewName: string, api: UpcastConversionApi): string | null {
	const schema = api.writer.model.schema;
	if (schema.isRegistered(viewName)) return viewName;
	if (schema.isRegistered('paragraph')) return 'paragraph';
	return null;
}

function shouldNormalizeInlineElementWhitespace(element: Element, api: UpcastConversionApi): boolean {
	const schema = api.writer.model.schema;
	return schema.isInline(element) && !schema.isObject(element);
}

interface InlineWhitespaceSchema {
	isInline(item: string | Element): boolean;
	isObject(item: string | Element): boolean;
}

function shouldNormalizeInlineElementWhitespaceByName(
	modelName: string,
	schema: InlineWhitespaceSchema | undefined,
): boolean {
	return !!schema && schema.isInline(modelName) && !schema.isObject(modelName);
}

function normalizeInlineElementWhitespaceResults(children: UpcastResult[]): UpcastResult[] {
	const normalized = children.map(child => {
		if ('type' in child && child.type === 'text') {
			return { ...child, data: child.data.replace(/\s+/g, ' ') };
		}
		return child;
	});
	trimBoundaryText(normalized, 'start');
	trimBoundaryText(normalized, 'end');
	return normalized.filter(child => !('type' in child && child.type === 'text' && child.data.length === 0));
}

function trimBoundaryText(children: UpcastResult[], edge: 'start' | 'end'): void {
	const indexes = edge === 'start' ? children.keys() : reverseIndexes(children);
	for (const index of indexes) {
		const child = children[index]!;
		if (!('type' in child) || child.type !== 'text') return;
		const data = edge === 'start' ? child.data.trimStart() : child.data.trimEnd();
		children[index] = { ...child, data };
		if (data.length > 0) return;
	}
}

function* reverseIndexes<T>(items: readonly T[]): IterableIterator<number> {
	for (let index = items.length - 1; index >= 0; index--) yield index;
}

function isTopLevelFillerBreak(parent: ViewElement | ViewDocumentFragment, child: ViewNode): boolean {
	// Root-level `<br>` before following content is usually a browser/parser filler
	// and should not create an empty block. A final root `<br>` is author data,
	// often used to keep a caret line after a loaded block template, so keep it
	// and let paragraph post-fixers wrap/merge it into a valid block.
	return (
		parent instanceof ViewDocumentFragment &&
		isViewElement(child) &&
		child.name === 'br' &&
		child.childCount === 0 &&
		child.nextSibling !== null
	);
}

const TOP_LEVEL_PHRASING_ELEMENTS = new Set([
	'a',
	'abbr',
	'b',
	'bdi',
	'bdo',
	'cite',
	'code',
	'data',
	'del',
	'dfn',
	'em',
	'i',
	'ins',
	'kbd',
	'mark',
	'q',
	'rp',
	'rt',
	'ruby',
	's',
	'samp',
	'small',
	'span',
	'strike',
	'strong',
	'sub',
	'sup',
	'time',
	'u',
	'var',
]);

function shouldExposeTopLevelPhrasingChildren(
	viewNode: ViewNode,
	converted: Element | Text,
	modelCursor: Element | DocumentFragment,
	schema: Schema,
): converted is Element {
	if (!(modelCursor instanceof DocumentFragment || modelCursor instanceof RootElement)) return false;
	if (!isViewElement(viewNode)) return false;
	if (!TOP_LEVEL_PHRASING_ELEMENTS.has(viewNode.name)) return false;
	if (!(converted instanceof Element) || converted.name !== 'paragraph') return false;

	for (const child of converted.getChildren()) {
		if (child instanceof Element && schema.isBlock(child)) return false;
	}
	return true;
}

function cloneChildren(element: Element, writer: Writer): Array<Element | Text> {
	const out: Array<Element | Text> = [];
	for (const child of element.getChildren()) {
		if (child instanceof Text) {
			out.push(writer.createText(child.data, Object.fromEntries(child.getAttributes())));
		} else if (child instanceof Element) {
			out.push(writer.cloneElement(child, true));
		}
	}
	return out;
}

function markerNameMatches(name: string, model: string): boolean {
	return name === model || name.startsWith(`${model}:`);
}

function dataMarkerAnchor(parent: Element | DocumentFragment): DataMarkerAnchor {
	return { parent, offset: parent.maxOffset };
}

function anchorToPosition(anchor: DataMarkerAnchor): Position {
	return Position.fromParentAndOffset(anchor.parent, anchor.offset);
}

interface UpcastElementHandler {
	name: string | RegExp;
	callback: (data: {
		element: ViewElement;
		consumable: ElementConsumable;
		children: UpcastResult[];
	}, api?: UpcastConversionApi) => UpcastElementResult | null;
	priority: PriorityString;
}

interface UpcastTextHandler {
	callback: (data: { text: ViewText; consumable: ElementConsumable }) => UpcastTextResult | null;
	priority: PriorityString;
}

function priorityWeight(priority: PriorityString): number {
	const weights: Record<PriorityString, number> = {
		highest: 1_000_000,
		high: 1_000,
		normal: 0,
		low: -1_000,
		lowest: -1_000_000,
	};
	return weights[priority];
}
