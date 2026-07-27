// SPDX-License-Identifier: MIT

import { priorities, type PriorityString } from '@editor-clone/utils';
import { Element } from '../model/element.js';
import { Text } from '../model/text.js';
import type { Position } from '../model/position.js';
import type { Range } from '../model/range.js';
import ViewElement from '../view/element.js';
import ViewText from '../view/text.js';
import AttributeElement from '../view/attributeelement.js';
import ViewPosition, { viewPositionContribution } from '../view/position.js';
import { DowncastWriter } from '../view/downcastwriter.js';
import type { UpcastDispatcher } from './upcastdispatcher.js';
import type { DowncastDispatcher } from './downcastdispatcher.js';
import type Mapper from './mapper.js';
import type { DowncastConversionApi } from './downcasthelpers.js';
import type { UpcastConversionApi } from './upcasthelpers.js';
import type { UpcastElementResult } from './upcastdispatcher.js';
import type { EmitterEventInfo } from '@editor-clone/utils';

export type { MarkerA11yContract } from './markera11y.js';
export { applyMarkerA11yContract } from './markera11y.js';

export type ConversionPipeline = 'upcast' | 'dataDowncast' | 'editingDowncast';

type ViewMatcherPattern = {
	readonly name?: string | RegExp;
	readonly attributes?: true | string | readonly string[] | Readonly<Record<string, unknown>>;
	readonly classes?: true | string | readonly string[];
	readonly styles?: true | string | readonly string[] | Readonly<Record<string, unknown>>;
};

type ElementToElementConfig = {
	view: string | ViewMatcherPattern | ((element: ViewElement, api: { writer: DowncastWriter }) => ViewElement);
	model:
		| string
		| ((element: ViewElement, api: UpcastConversionApi) => string | UpcastElementResult);
	converterPriority?: PriorityString;
};

type AttributeToAttributeConfig = {
	view: string | { name?: string; key?: string; value?: unknown; styles?: Record<string, string> };
	model: string | { key: string; value?: unknown };
	converterPriority?: PriorityString;
};

export type AttributeToElementConfig = {
	model: string | { key: string; value: unknown };
	view: string | ((value: unknown, api: { writer: DowncastWriter }) => AttributeElement);
	converterPriority?: PriorityString;
	/**
	 * Merge adjacent rendering-equivalent wrappers produced by this converter.
	 * Opting in also allows identical `contenteditable="false"` siblings to
	 * merge; wrappers with different attributes or unsafe-rendering policies
	 * always remain separate.
	 */
	mergeSiblings?: boolean;
};

/**
 * Marker-converter config. `view` may be a string (used as the view element
 * name) or a factory; downstream consumers MUST set ARIA semantics on the
 * produced element to expose the marker to assistive tech.
 *
 * Recommended a11y contract for annotation/comment markers:
 *   `role="mark"`, `aria-label="<human-readable description>"`, and where
 *   the boundary should be announced live `aria-live="polite"`.
 *
 * @see https://www.w3.org/TR/wai-aria-1.2/#mark
 * @see https://www.w3.org/TR/wai-aria-1.2/#aria-live
 */
type MarkerConfig = {
	model: string;
	view: string | ((data: unknown, api: { writer: DowncastWriter }) => ViewElement);
	converterPriority?: PriorityString;
};

const DATA_MARKER_ATTR = 'data-editor-clone-marker';
const DATA_MARKER_NAME_ATTR = 'data-editor-clone-marker-name';
const DATA_MARKER_BOUNDARY_ATTR = 'data-editor-clone-marker-boundary';
const DATA_MARKER_BOUNDARY_ORDER = new WeakMap<ViewElement, number>();

/**
 * Fluent API for registering view↔model converters on the three pipelines
 * exposed by {@link Conversion}: `upcast`, `dataDowncast`,
 * `editingDowncast`. Each helper call wires through the underlying
 * {@link UpcastDispatcher} / {@link DowncastDispatcher} emitter events so
 * other plugins can intercept the same hooks.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 * @see https://html.spec.whatwg.org/multipage/parsing.html
 */
export class ConversionHelpers {
	constructor(
		private readonly _pipeline: ConversionPipeline,
		private readonly _upcast: UpcastDispatcher | null,
		private readonly _downcast: DowncastDispatcher | null,
		private readonly _mapper: Mapper | null,
	) {}

	elementToElement(config: ElementToElementConfig): this {
		const priority = config.converterPriority ?? priorities.normal;
		const modelName = typeof config.model === 'string' ? config.model : null;

		if (this._pipeline === 'upcast' && this._upcast) {
			const viewName = upcastViewName(config.view);
			this._upcast.onElement(
				viewName,
				({ element, consumable, children }, conversionApi) => {
					if (!viewMatcherMatches(element, config.view)) return null;
					if (!consumable.consume(element, 'name')) return null;
					consumeViewMatcher(element, config.view, consumable);
					if (typeof config.model === 'function') {
						if (!conversionApi) return null;
						const result = config.model(element, conversionApi);
						return typeof result === 'string' ? { name: result, children } : result;
					}
					return { name: config.model, children };
				},
				priority,
			);
		}

		if (this._pipeline !== 'upcast' && this._downcast && modelName) {
			this._downcast.onInsert(
				modelName,
				(_info, data, api) => {
					if (!(data.item instanceof Element)) return;
					const modelEl = data.item;
					if (!api.consumable.consume(modelEl, 'name')) return;

					let viewEl: ViewElement;
					if (typeof config.view === 'function') {
						viewEl = config.view(modelEl as unknown as ViewElement, { writer: api.writer });
					} else {
						const viewName =
							typeof config.view === 'string'
								? config.view
							: (viewMatcherName(config.view) ?? modelName);
						const attrs =
							this._pipeline === 'editingDowncast' ? { class: `editor-${modelName}` } : undefined;
						viewEl = api.writer.createContainerElement(viewName, attrs);
					}
					api.mapper.bindElements(modelEl, viewEl);
					api.convertChildren(modelEl, viewEl);
				},
				priority,
			);
		}

		return this;
	}

	elementToStructure(config: ElementToElementConfig): this {
		return this.elementToElement(config);
	}

	/**
	 * Downcast a model element into a nested {@link EditableElement} with
	 * the WAI-ARIA defaults from
	 * {@link DowncastWriter.createEditableElement}.
	 *
	 * @see https://www.w3.org/WAI/ARIA/apg/patterns/textbox/
	 */
	elementToEditableElement(config: ElementToElementConfig): this {
		const priority = config.converterPriority ?? priorities.normal;
		const modelName = typeof config.model === 'string' ? config.model : null;

		if (this._pipeline !== 'upcast' && this._downcast && modelName) {
			this._downcast.onInsert(
					modelName,
				(_info, data, api) => {
					if (!(data.item instanceof Element)) return;
					const modelEl = data.item;
					if (!api.consumable.consume(modelEl, 'name')) return;

					let viewEl: ViewElement;
					if (typeof config.view === 'function') {
						viewEl = config.view(modelEl as unknown as ViewElement, { writer: api.writer });
					} else {
						const viewName = typeof config.view === 'string' ? config.view : modelName;
						const attrs =
							this._pipeline === 'editingDowncast' ? { class: `editor-${modelName}` } : undefined;
						viewEl = api.writer.createEditableElement(viewName, attrs);
					}
					api.mapper.bindElements(modelEl, viewEl);
					api.convertChildren(modelEl, viewEl);
				},
				priority,
			);
		}

		return this;
	}

	attributeToAttribute(config: AttributeToAttributeConfig): this {
		const priority = config.converterPriority ?? priorities.normal;
		const modelKey = typeof config.model === 'string' ? config.model : config.model.key;
		const modelValue = typeof config.model === 'string' ? true : config.model.value;

		if (this._pipeline === 'upcast' && this._upcast) {
			// Specific element converters only — the `'*'` wildcard
			// previously registered here was dead code (audit arch M4).
			this._upcast.onElement(
				'span',
				({ element, consumable }) => {
					const style = element.getAttribute('style') ?? '';
					if (style.includes('font-weight') && (style.includes('bold') || style.includes('700'))) {
						if (consumable.consume(element, 'styles:font-weight')) {
							return {
								name: '$block',
								children: [{ type: 'text', data: '', attributes: { [modelKey]: modelValue ?? true } }],
							};
						}
					}
					return null;
				},
				priority,
			);

			this._upcast.onElement(
				'strong',
				({ element, consumable, children }) => {
					if (consumable.consume(element, 'name')) {
						return {
							name: 'paragraph',
							children: children.map(c =>
								'type' in c && c.type === 'text'
									? { ...c, attributes: { ...(c.attributes ?? {}), [modelKey]: modelValue ?? true } }
									: c,
							),
						};
					}
					return null;
				},
				priority,
			);
		}

		if (this._pipeline !== 'upcast' && this._downcast) {
			const viewName = typeof config.view === 'string' ? config.view : 'span';
			this._downcast.onAttribute(
				modelKey,
				(_info, data, api) => {
					const text = data.item;
					if (!(text instanceof Text)) return;
					if (!api.consumable.consume(text, `attribute:${modelKey}`)) return;

					const viewText = api.mapper.toViewText(text);
					if (!viewText?.parent) return;
					const range = api.writer.createRange(
						api.writer.createPositionBefore(viewText),
						api.writer.createPositionAfter(viewText),
					);

					const cleared = data.newValue === null || data.newValue === undefined || data.newValue === false;
					if (cleared) {
						const wrapper = viewText.parent;
						if (wrapper instanceof AttributeElement && wrapper.name === viewName) {
							api.writer.unwrap(range, wrapper);
						}
						return;
					}

					const attrEl = api.writer.createAttributeElement(viewName, 10);
					api.writer.wrap(range, attrEl);
				},
				priority,
			);
		}

		return this;
	}

	attributeToElement(config: AttributeToElementConfig): this {
		const priority = config.converterPriority ?? priorities.normal;
		const modelKey = typeof config.model === 'string' ? config.model : config.model.key;
		const modelValue = typeof config.model === 'string' ? true : config.model.value;

		if (this._pipeline !== 'upcast' && this._downcast) {
			this._downcast.onAttribute(
				modelKey,
				(_info, data, api) => {
					const text = data.item;
					if (!(text instanceof Text)) return;
					if (!api.consumable.consume(text, `attribute:${modelKey}`)) return;

					const viewText = api.mapper.toViewText(text);
					if (!viewText?.parent) return;
					const range = api.writer.createRange(
						api.writer.createPositionBefore(viewText),
						api.writer.createPositionAfter(viewText),
					);

					const targetName = typeof config.view === 'string' ? config.view : null;
					const cleared =
						data.newValue === null ||
						data.newValue === undefined ||
						data.newValue === false ||
						data.newValue !== modelValue;
					if (cleared) {
						const wrapper = viewText.parent;
						if (
							wrapper instanceof AttributeElement &&
							(targetName === null || wrapper.name === targetName)
						) {
							api.writer.unwrap(range, wrapper);
						}
						return;
					}

					const viewEl: AttributeElement =
						typeof config.view === 'function'
							? config.view(data.newValue, { writer: api.writer })
							: api.writer.createAttributeElement(config.view, 10);
					if (config.mergeSiblings !== undefined) {
						viewEl._setMergeSiblings(config.mergeSiblings);
					}

					const existingWrapper = viewText.parent;
					if (
						existingWrapper instanceof AttributeElement &&
						existingWrapper.name === viewEl.name &&
						existingWrapper._priority === viewEl._priority
					) {
						return;
					}

					api.writer.wrap(range, viewEl);
				},
				priority,
			);
		}

		return this;
	}

	markerToElement(config: MarkerConfig): this {
		return this._registerMarker(config, 'element');
	}

	markerToHighlight(config: MarkerConfig): this {
		return this._registerMarker(config, 'highlight');
	}

	markerToData(config: MarkerConfig): this {
		if (this._pipeline === 'upcast' && this._upcast && typeof config.view === 'string') {
			this._upcast.registerDataMarker({
				model: config.model,
				view: config.view,
				converterPriority: config.converterPriority,
			});
		}
		return this._registerMarker(config, 'data');
	}

	private _registerMarker(config: MarkerConfig, _kind: 'element' | 'highlight' | 'data'): this {
		if (!this._downcast) return this;
		const priority = config.converterPriority ?? priorities.normal;
		const viewName = typeof config.view === 'string' ? config.view : config.model;

		if (_kind === 'data') {
			const markerViews = new Map<string, { start: ViewElement; end: ViewElement }>();
			const markerOrder = new Map<string, number>();
			let nextMarkerOrder = 0;

			const add = (_info: EmitterEventInfo, data: unknown, api: DowncastConversionApi): void => {
				const markerData = data as { markerName?: string; range?: Range; affectsData?: boolean };
				const markerName = markerData.markerName ?? config.model;
				if (!markerData.range || markerData.affectsData !== true) return;
				if (!markerNameMatches(markerName, config.model)) return;
				let order = markerOrder.get(markerName);
				if (order === undefined) {
					order = nextMarkerOrder++;
					markerOrder.set(markerName, order);
				}

				const start = createDataMarkerBoundary(config, viewName, markerName, 'start', api, order);
				const end = createDataMarkerBoundary(config, viewName, markerName, 'end', api, order);
				const viewStart = tryMapDataMarkerPosition(api, markerData.range.start);
				const viewEnd = tryMapDataMarkerPosition(api, markerData.range.end);
				if (!viewStart || !viewEnd) return;
				insertBoundaryAt(api.writer, viewEnd, end);
				insertBoundaryAt(api.writer, viewStart, start);
				markerViews.set(markerName, { start, end });
			};

			const remove = (_info: EmitterEventInfo, data: unknown, api: DowncastConversionApi): void => {
				const markerData = data as { markerName?: string };
				const markerName = markerData.markerName ?? config.model;
				if (!markerNameMatches(markerName, config.model)) return;
				const pair = markerViews.get(markerName);
				if (!pair) return;
				api.writer.remove(pair.end);
				api.writer.remove(pair.start);
				markerViews.delete(markerName);
				markerOrder.delete(markerName);
			};

			this._downcast.on('addMarker', add as (info: EmitterEventInfo, ...args: unknown[]) => void, {
				priority,
			});
			this._downcast.on('removeMarker', remove as (info: EmitterEventInfo, ...args: unknown[]) => void, {
				priority,
			});
			return this;
		}

		// Track materialized marker view elements by marker name so remove
		// is an O(1) incremental op without re-mapping the model range
		// (audit perf M5 / M6).
		const markerViews = new Map<string, ViewElement>();

		this._downcast.onAddMarker(
			config.model,
			(_info: EmitterEventInfo, data, api: DowncastConversionApi) => {
				const markerEl =
					typeof config.view === 'function'
						? config.view(data, { writer: api.writer })
						: api.writer.createContainerElement(viewName, { 'data-editor-clone-marker': config.model });
				if (data.range) {
					const viewRange = api.mapper.toViewRange(data.range);
					const parent = viewRange.start.parent as ViewElement;
					api.writer.insert(parent, viewRange.start.offset, markerEl);
					const markerKey = data.markerName ?? config.model;
					markerViews.set(markerKey, markerEl);
				}
			},
			priority,
		);

		this._downcast.onRemoveMarker(
			config.model,
			(_info, data, api) => {
				const markerKey = data.markerName ?? config.model;
				const markerEl = markerViews.get(markerKey);
				if (markerEl?.parent) {
					api.writer.remove(markerEl);
				}
				markerViews.delete(markerKey);
			},
			priority,
		);

		return this;
	}
}

function upcastViewName(view: ElementToElementConfig['view']): string | RegExp {
	if (typeof view === 'string') return view;
	if (typeof view === 'function') return 'container';
	return view.name ?? /.*/;
}

function viewMatcherName(view: ViewMatcherPattern): string | null {
	return typeof view.name === 'string' ? view.name : null;
}

function viewMatcherMatches(element: ViewElement, view: ElementToElementConfig['view']): boolean {
	if (typeof view === 'string') return element.name === view;
	if (typeof view === 'function') return true;
	if (typeof view.name === 'string' && element.name !== view.name) return false;
	if (view.name instanceof RegExp) {
		view.name.lastIndex = 0;
		if (!view.name.test(element.name)) return false;
	}
	return (
		attributesMatch(element, view.attributes) &&
		classesMatch(element, view.classes) &&
		stylesMatch(element, view.styles)
	);
}

function attributesMatch(element: ViewElement, attributes: ViewMatcherPattern['attributes']): boolean {
	if (!attributes || attributes === true) return true;
	if (typeof attributes === 'string') return element.hasAttribute(attributes);
	if (Array.isArray(attributes)) return attributes.every(key => element.hasAttribute(key));
	return Object.entries(attributes).every(([key, expected]) =>
		attributeValueMatches(element.getAttribute(key), expected),
	);
}

function classesMatch(element: ViewElement, classes: ViewMatcherPattern['classes']): boolean {
	if (!classes || classes === true) return true;
	const required = typeof classes === 'string' ? [classes] : classes;
	const tokens = new Set((element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
	return required.every(token => tokens.has(token));
}

function stylesMatch(element: ViewElement, styles: ViewMatcherPattern['styles']): boolean {
	if (!styles || styles === true) return true;
	const declarations = parseInlineStyle(element.getAttribute('style'));
	if (typeof styles === 'string') return declarations.has(styles.toLowerCase());
	if (Array.isArray(styles)) return styles.every(key => declarations.has(key.toLowerCase()));
	return Object.entries(styles).every(([key, expected]) =>
		attributeValueMatches(declarations.get(key.toLowerCase()), expected),
	);
}

function attributeValueMatches(value: unknown, expected: unknown): boolean {
	if (value === undefined) return false;
	if (expected === true) return true;
	if (expected instanceof RegExp) {
		expected.lastIndex = 0;
		return expected.test(String(value));
	}
	if (Array.isArray(expected)) return expected.some(candidate => attributeValueMatches(value, candidate));
	return String(value) === String(expected);
}

function consumeViewMatcher(
	element: ViewElement,
	view: ElementToElementConfig['view'],
	consumable: {
		consume(
			item: ViewElement,
			type: 'name' | `attribute:${string}` | `styles:${string}` | `classes:${string}`,
		): boolean;
	},
): void {
	if (typeof view === 'string' || typeof view === 'function') return;
	for (const key of matcherAttributeKeys(element, view.attributes)) consumable.consume(element, `attribute:${key}`);
	for (const className of matcherClassNames(element, view.classes))
		consumable.consume(element, `classes:${className}`);
	for (const styleName of matcherStyleNames(element, view.styles)) consumable.consume(element, `styles:${styleName}`);
}

function matcherAttributeKeys(element: ViewElement, attributes: ViewMatcherPattern['attributes']): string[] {
	if (!attributes) return [];
	if (attributes === true) return [...element.getAttributeKeys()];
	if (typeof attributes === 'string') return [attributes];
	if (Array.isArray(attributes)) return [...attributes];
	return Object.keys(attributes);
}

function matcherClassNames(element: ViewElement, classes: ViewMatcherPattern['classes']): string[] {
	if (!classes) return [];
	if (classes === true) {
		// `classes: true` is a broad matcher ("this converter accepts whatever
		// classes are present"), not an exclusive claim on every class token.
		// Keep specific tokens available for later converters such as
		// `{ classes: 'btn-lg' }` so several upcast rules can materialize
		// different model attributes from the same view element.
		void element;
		return [];
	}
	if (typeof classes === 'string') return [classes];
	return [...classes];
}

function matcherStyleNames(element: ViewElement, styles: ViewMatcherPattern['styles']): string[] {
	if (!styles) return [];
	if (styles === true) return [...parseInlineStyle(element.getAttribute('style')).keys()];
	if (typeof styles === 'string') return [styles];
	if (Array.isArray(styles)) return [...styles];
	return Object.keys(styles);
}

function parseInlineStyle(style: string | undefined): Map<string, string> {
	const declarations = new Map<string, string>();
	for (const raw of splitCssDeclarations(style ?? '')) {
		const separator = raw.indexOf(':');
		if (separator < 0) continue;
		const key = raw.slice(0, separator).trim().toLowerCase();
		const value = raw.slice(separator + 1).trim();
		if (key && value) declarations.set(key, value);
	}
	return declarations;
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
		if (char === ';' && depth === 0 && !isDataUriMetadataSeparator(current)) {
			declarations.push(current);
			current = '';
			continue;
		}
		current += char;
	}
	if (current) declarations.push(current);
	return declarations;
}

function isDataUriMetadataSeparator(declarationPrefix: string): boolean {
	const separator = declarationPrefix.indexOf(':');
	if (separator < 0) return false;
	const value = declarationPrefix.slice(separator + 1).trimStart().toLowerCase();
	const dataIndex = value.lastIndexOf('data:');
	if (dataIndex < 0) return false;
	return !value.slice(dataIndex).includes(',');
}

function createDataMarkerBoundary(
	config: MarkerConfig,
	viewName: string,
	markerName: string,
	boundary: 'start' | 'end',
	api: DowncastConversionApi,
	order: number,
): ViewElement {
	const attrs = {
		[DATA_MARKER_ATTR]: config.model,
		[DATA_MARKER_NAME_ATTR]: markerName,
		[DATA_MARKER_BOUNDARY_ATTR]: boundary,
	};
	const element =
		typeof config.view === 'function'
			? config.view({ markerName, boundary, affectsData: true }, { writer: api.writer })
			: api.writer.createContainerElement(viewName, attrs);
	for (const [key, value] of Object.entries(attrs)) {
		api.writer.setAttribute(element, key, value);
	}
	DATA_MARKER_BOUNDARY_ORDER.set(element, order);
	return element;
}

function tryMapDataMarkerPosition(
	api: DowncastConversionApi,
	position: Position,
): ReturnType<DowncastConversionApi['mapper']['toViewPosition']> | null {
	try {
		return api.mapper.toViewPosition(position);
	} catch (error) {
		if (error instanceof RangeError) return null;
		throw error;
	}
}

function insertBoundaryAt(writer: DowncastWriter, position: ViewPosition, boundary: ViewElement): void {
	const { parent, offset } = splitViewTextAt(position.parent, position.offset);
	let insertionOffset = offset;

	const boundaryType = boundary.getAttribute(DATA_MARKER_BOUNDARY_ATTR);
	const boundaryOrder = DATA_MARKER_BOUNDARY_ORDER.get(boundary);
	if ((boundaryType === 'start' || boundaryType === 'end') && boundaryOrder !== undefined) {
		while (insertionOffset < parent.childCount) {
			const sibling = parent.getChild(insertionOffset);
			if (!(sibling instanceof ViewElement) || sibling.getAttribute(DATA_MARKER_BOUNDARY_ATTR) !== boundaryType)
				break;
			const siblingOrder = DATA_MARKER_BOUNDARY_ORDER.get(sibling);
			if (siblingOrder === undefined) break;
			const shouldInsertBefore = boundaryType === 'start' ? boundaryOrder < siblingOrder : boundaryOrder > siblingOrder;
			if (shouldInsertBefore) break;
			insertionOffset++;
		}
	}

	writer.insert(parent, insertionOffset, boundary);
}

function splitViewTextAt(
	parent: ViewPosition['parent'],
	offset: number,
): { parent: ViewPosition['parent']; offset: number } {
	if (!(parent instanceof ViewElement)) {
		return { parent, offset };
	}
	let cursor = 0;
	for (const child of parent.getChildren()) {
		const width = viewPositionContribution(child);
		const next = cursor + width;
		if (child instanceof ViewText && offset > cursor && offset < next) {
			const index = parent.getChildIndex(child);
			if (index === null) return { parent, offset };
			const innerOffset = offset - cursor;
			const before = new ViewText(parent.document, child.data.slice(0, innerOffset));
			const after = new ViewText(parent.document, child.data.slice(innerOffset));
			parent._removeChildren(index, 1);
			const replacements = [before, after].filter(text => text.data.length > 0);
			parent._insertChild(index, replacements);
			return { parent, offset };
		}
		if (offset <= cursor) return { parent, offset };
		cursor = next;
	}
	return { parent, offset };
}

function markerNameMatches(name: string, model: string): boolean {
	return name === model || name.startsWith(`${model}:`);
}
