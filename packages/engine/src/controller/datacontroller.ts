// SPDX-License-Identifier: MIT

import { EditorCloneError, Emitter } from '@editor-clone/utils';
import type { Document as ModelDocument } from '../model/document.js';
import type { Writer } from '../model/writer.js';
import { Element } from '../model/element.js';
import { DocumentFragment } from '../model/documentfragment.js';
import { Text } from '../model/text.js';
import { Range } from '../model/range.js';
import { ContainerElement as ViewContainerElement, ViewDocument, ViewText } from '../view/index.js';
import { ViewDocumentFragment } from '../view/documentfragment.js';
import type Conversion from '../conversion/conversion.js';
import Mapper from '../conversion/mapper.js';
import HtmlDataProcessor from '../dataprocessor/htmldataprocessor.js';
import type { DataProcessor } from '../dataprocessor/dataprocessor.js';
import {
	assertHtmlInputWithinLimits,
	assertViewFragmentWithinLimits,
	normalizeDataInputLimits,
	type DataInputLimitOverrides,
	type DataInputLimits,
} from '../dataprocessor/inputlimits.js';
import type { Selection } from '../model/selection.js';
import { CompositionGuardError } from './compositionguarderror.js';
import { insertHtmlViewFragmentAtSelection } from './inserthtml.js';

const BLOCK_LEVEL_ELEMENT_NAMES =
	'address|article|aside|blockquote|caption|details|div|dl|figure|figcaption|footer|h[1-6]|header|hr|li|main|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul';

const BLOCK_SIBLING_BOUNDARY_REGEXP = new RegExp(`>(?=<(?:${BLOCK_LEVEL_ELEMENT_NAMES})(?:\\s|>|/))`, 'gi');

const PRESERVED_HTML_CONTENT_ATTRIBUTE = 'htmlContent';
const PRESERVED_HTML_ATTRIBUTES_ATTRIBUTE = 'htmlAttributes';

export interface DataControllerSetOptions {
	rootName?: string;
	/** Whether the replacement should become a normal undo step. Defaults to false for transparent data loads. */
	isUndoable?: boolean;
}

export interface DataControllerInsertHtmlOptions {
	selection?: Selection;
}

export interface DataControllerGetOptions {
	rootName?: string;
	/**
	 * Serialization entity mode. `raw` leaves safe greater-than characters in
	 * text nodes literal while retaining required escaping for `<` and `&`.
	 */
	format?: 'html' | 'raw';
	/**
	 * Behaviour while the bound editing view is composing.
	 * - `'committed'` (default): serialize the committed model (excludes
	 *   in-progress IME text).
	 * - `'throw'`: reject with {@link CompositionGuardError}.
	 */
	duringComposition?: 'committed' | 'throw';
	/**
	 * Preserve readable line breaks between serialized block-level siblings.
	 *
	 * The default data pipeline intentionally serializes compact HTML. Set this
	 * option for integrations that need human-readable block boundaries without
	 * changing the model or data downcast converters.
	 */
	retainNewlines?: boolean;
}

export interface DataControllerOptions {
	readonly inputLimits?: DataInputLimitOverrides;
}

function retainBlockSiblingNewlines(data: string): string {
	return data.replace(BLOCK_SIBLING_BOUNDARY_REGEXP, '>\n');
}

function decodeRawTextEntities(data: string): string {
	let output = '';
	let inTag = false;
	let quote: '"' | "'" | null = null;
	for (let index = 0; index < data.length; index++) {
		const character = data[index]!;
		if (inTag) {
			output += character;
			if (quote) {
				if (character === quote) quote = null;
			} else if (character === '"' || character === "'") {
				quote = character;
			} else if (character === '>') {
				inTag = false;
			}
			continue;
		}
		if (character === '<') {
			inTag = true;
			output += character;
			continue;
		}
		const entity = /^&(?:gt|#0*62|#x0*3e);/i.exec(data.slice(index));
		if (entity) {
			output += '>';
			index += entity[0].length - 1;
			continue;
		}
		output += character;
	}
	return output;
}

function findInitialSelectionTarget(modelRoot: Element): Element | DocumentFragment {
	for (const child of modelRoot.getChildren()) {
		if (!(child instanceof Element || child instanceof DocumentFragment)) continue;
		if (child instanceof Element && isHiddenInitialSelectionCandidate(child)) continue;
		return child;
	}
	return modelRoot;
}

function isHiddenInitialSelectionCandidate(element: Element): boolean {
	if (isPreservedHtmlAttributeMapHidden(element.getAttribute(PRESERVED_HTML_ATTRIBUTES_ATTRIBUTE))) return true;

	const htmlContent = element.getAttribute(PRESERVED_HTML_CONTENT_ATTRIBUTE);
	return typeof htmlContent === 'string' && isSerializedRootElementHidden(htmlContent);
}

function isPreservedHtmlAttributeMapHidden(value: unknown): boolean {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
	const attributes = value as Readonly<Record<string, unknown>>;
	if (attributes.hidden !== undefined) return true;
	if (String(attributes['aria-hidden'] ?? '').toLowerCase() === 'true') return true;
	return isHiddenStyle(String(attributes.style ?? ''));
}

function isSerializedRootElementHidden(html: string): boolean {
	const startTag = getSerializedRootStartTag(html);
	if (!startTag) return false;
	if (hasSerializedBooleanAttribute(startTag, 'hidden')) return true;
	if (getSerializedAttributeValue(startTag, 'aria-hidden')?.toLowerCase() === 'true') return true;
	return isHiddenStyle(getSerializedAttributeValue(startTag, 'style') ?? '');
}

function getSerializedRootStartTag(html: string): string | null {
	const match = /^\s*<([a-z][\w:-]*)(?:\s[^>]*)?>/i.exec(html);
	return match?.[0] ?? null;
}

function hasSerializedBooleanAttribute(startTag: string, name: string): boolean {
	return new RegExp(`\\s${escapeRegExp(name)}(?:\\s|=|/?>)`, 'i').test(startTag);
}

function getSerializedAttributeValue(startTag: string, name: string): string | null {
	const escaped = escapeRegExp(name);
	const quoted = new RegExp(`\\s${escaped}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, 'i').exec(startTag);
	if (quoted) return quoted[2] ?? '';
	const unquoted = new RegExp(`\\s${escaped}\\s*=\\s*([^\\s>]+)`, 'i').exec(startTag);
	return unquoted?.[1] ?? null;
}

function isHiddenStyle(style: string): boolean {
	return /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\s*(?:;|$)/i.test(style);
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Bridges the data pipeline: HTML → throwaway view → upcast → model, and reverse.
 *
 * Never references {@link EditingController}; each `get()` / `set()` uses a
 * fresh throwaway view instance and (for `get()`) a fresh {@link Mapper} so
 * the shared editing mapper is not disturbed.
 *
 * ## Composition contract
 * Do not call {@link set} while the bound editing view is composing — the
 * call throws {@link CompositionGuardError}. {@link get} returns the committed
 * model by default; pass `duringComposition: 'throw'` to reject instead.
 *
 * ## Re-entrancy
 * Calling {@link set} or {@link get} from inside a `change:data` downcast
 * handler is undefined; defer data loads until the outer batch completes.
 *
 * ## Cost bounds
 * {@link set} is **O(N)** model teardown plus **O(|html|)** parse/sanitize/upcast
 * (cold-load only). {@link get} is **O(N)** downcast plus **O(N)** serialize per call.
 *
 * @see https://html.spec.whatwg.org/multipage/dom.html#insertadjacenthtml
 */
export default class DataController extends Emitter {
	readonly model: ModelDocument;
	readonly conversion: Conversion;
	processor: DataProcessor;

	private readonly _rootName: string;
	private readonly _inputLimits: DataInputLimits;
	private _initialized = false;

	constructor(
		model: ModelDocument,
		conversion: Conversion,
		processor: DataProcessor = new HtmlDataProcessor(),
		options: DataControllerOptions = {},
	) {
		super();
		this.model = model;
		this.conversion = conversion;
		this.processor = processor;
		this._inputLimits = normalizeDataInputLimits(options.inputLimits);
		this._rootName = 'main';
	}

	/**
	 * Mark the controller initialized and optionally load initial HTML.
	 * Converter registration remains the caller's responsibility (plugins /
	 * editor bootstrap).
	 */
	init(initialData?: string): void {
		this._initialized = true;
		if (initialData !== undefined) {
			this.set(initialData);
		}
	}

	/**
	 * Replace the data processor before {@link init}. Plugins use this to swap
	 * in alternate serializers (e.g. Markdown I/O) during bootstrap.
	 */
	useProcessor(processor: DataProcessor): void {
		if (this._initialized) {
			throw new Error('DataController.useProcessor() must run before init()');
		}
		this.processor = processor;
	}

	/**
	 * Parse HTML, upcast into the model root, and replace the current root.
	 * By default the batch is a non-undoable transparent load. Public editor
	 * integrations can opt into an undoable replacement step.
	 */
	set(data: string, options?: DataControllerSetOptions): void {
		if (this.conversion.editingView?.isComposing) {
			throw new CompositionGuardError('set');
		}

		const rootName = options?.rootName ?? this._rootName;
		const isUndoable = options?.isUndoable === true;
		const versionBefore = this.model.version;
		let viewFragment: ViewDocumentFragment | null = null;
		let modelFragment: DocumentFragment | null = null;
		let useDetachedBulkUpcast = false;
		if (data) {
			if (this._canUseSimpleParagraphModelFastPath()) {
				modelFragment = this._toSimpleParagraphModelFragment(data);
			}
			if (!modelFragment && this._canBypassDataProcessorForHtmlFastPath()) {
				viewFragment = this._toSimpleParagraphViewFragment(data);
				if (viewFragment) {
					useDetachedBulkUpcast = true;
				}
			}
			if (!modelFragment && !viewFragment) {
				assertHtmlInputWithinLimits(data, this._inputLimits);
				viewFragment = this.processor.toView(data);
				assertViewFragmentWithinLimits(viewFragment, this._inputLimits);
			}
		}

		this.model.change(
			writer => {
				this._clearMarkers(rootName);
				this._clearRoot(writer, rootName);
				if (!viewFragment && !modelFragment) {
					this._resetSelection(writer, rootName);
					return;
				}

				const modelRoot = this.model.getRoot(rootName);
				if (!modelRoot) return;

				if (modelFragment) {
					writer.insert(modelFragment, modelRoot, 'end');
				} else if (useDetachedBulkUpcast && viewFragment) {
					const modelFragment = new DocumentFragment();
					this.conversion.upcast.convert(viewFragment, writer, modelFragment);
					writer.insert(modelFragment, modelRoot, 'end');
				} else if (viewFragment) {
					this.conversion.upcast.convert(viewFragment, writer, modelRoot);
				}
				this._resetSelection(writer, rootName);
			},
			{ isUndoable, isDocumentReset: true, documentResetRootName: rootName },
		);

		const versionAfter = this.model.version;
		if (!isUndoable && versionAfter > versionBefore) {
			this.model.history.markOperationsAsUndone(versionBefore + 1, versionAfter);
		}
	}

	/**
	 * Downcast the model root through the data pipeline and serialize to HTML.
	 * Uses a detached view document and ephemeral mapper (audit arch B1).
	 *
	 * While the bound editing view is composing, returns the committed model
	 * unless `duringComposition: 'throw'` is passed.
	 */
	get(options?: DataControllerGetOptions): string {
		if (this.conversion.editingView?.isComposing && options?.duringComposition === 'throw') {
			throw new CompositionGuardError('get');
		}

		const rootName = options?.rootName ?? this._rootName;
		const modelRoot = this.model.getRoot(rootName);
		if (!modelRoot || modelRoot.isEmpty) return '';

		const viewDoc = new ViewDocument();
		const viewRoot = viewDoc.createRoot(rootName);
		const exportMapper = new Mapper();
		this.conversion.syncModelRootToView(
			this.model,
			viewDoc,
			viewRoot,
			rootName,
			this.conversion.dataDowncast,
			exportMapper,
		);

		const fragment = new ViewDocumentFragment();
		viewDoc.change(writer => {
			while (viewRoot.childCount > 0) {
				const child = viewRoot.getChild(0)!;
				writer.remove(child);
				fragment._appendChild(child);
			}
		});
		let data = this.processor.toData(fragment);
		if (options?.format === 'raw') data = decodeRawTextEntities(data);
		return options?.retainNewlines ? retainBlockSiblingNewlines(data) : data;
	}

	/** Shortcut: parse a data string to a throwaway view fragment. */
	toView(data: string): ViewDocumentFragment {
		assertHtmlInputWithinLimits(data, this._inputLimits);
		const fragment = this.processor.toView(data);
		assertViewFragmentWithinLimits(fragment, this._inputLimits);
		return fragment;
	}

	/** Shortcut: parse a data string and upcast it to a detached model fragment. */
	toModel(data: string): DocumentFragment {
		if (!data) return new DocumentFragment();
		const viewFragment = this.toView(data);
		const modelFragment = new DocumentFragment();
		if (viewFragment.childCount === 0) return modelFragment;
		this.model.change(
			writer => {
				this.conversion.upcast.convert(viewFragment, writer, modelFragment);
			},
			{ isUndoable: false },
		);
		return modelFragment;
	}

	/** Shortcut: serialize a view fragment to a data string. */
	toData(viewFragment: ViewDocumentFragment): string {
		return this.processor.toData(viewFragment);
	}

	/**
	 * Parse HTML, upcast, and insert at the current selection inside one
	 * undoable batch. Rejects during active IME composition.
	 */
	insertHtml(html: string, options?: DataControllerInsertHtmlOptions): void {
		if (this.conversion.editingView?.isComposing) {
			throw new CompositionGuardError('set');
		}

		const viewFragment = html ? this.toView(html) : null;
		if (!viewFragment || viewFragment.childCount === 0) return;

		const selection = options?.selection ?? this.model.selection;
		this.model.change(writer => {
			insertHtmlViewFragmentAtSelection(writer, this.conversion, this.model.schema, viewFragment, selection);
		});
	}

	get isInitialized(): boolean {
		return this._initialized;
	}

	private _resetSelection(writer: Writer, rootName: string): void {
		const modelRoot = this.model.getRoot(rootName);
		if (!modelRoot) return;
		const target = findInitialSelectionTarget(modelRoot);
		writer.setSelection(writer.createPositionAt(target, 'end'));
	}

	private _clearRoot(writer: Writer, rootName: string): void {
		const root = this.model.getRoot(rootName);
		if (!root) return;
		if (root.isEmpty) return;
		writer.remove(Range.createIn(root));
	}

	private _canUseSimpleParagraphModelFastPath(): boolean {
		return (
			this._canBypassDataProcessorForHtmlFastPath() &&
			this.conversion.upcast.canUseSimpleParagraphFastPath() &&
			!this.conversion.upcast.hasListeners('element:p')
		);
	}

	private _canBypassDataProcessorForHtmlFastPath(): boolean {
		return (
			this.processor.constructor === HtmlDataProcessor && !(this.processor as HtmlDataProcessor).hasContentFilters
		);
	}

	private _toSimpleParagraphModelFragment(data: string): DocumentFragment | null {
		const texts = this._toSimpleParagraphTexts(data);
		if (!texts) return null;
		return new DocumentFragment(
			texts.map(text => {
				const paragraph = new Element('paragraph');
				if (text.length > 0) {
					paragraph._insertChild(0, new Text(text));
				}
				return paragraph;
			}),
		);
	}

	private _toSimpleParagraphViewFragment(data: string): ViewDocumentFragment | null {
		const texts = this._toSimpleParagraphTexts(data);
		if (!texts) return null;

		const fragment = new ViewDocumentFragment();
		for (const text of texts) {
			const paragraph = new ViewContainerElement(null, 'p');
			if (text.length > 0) {
				paragraph._appendChild(new ViewText(null, text));
			}
			fragment._appendChild(paragraph);
		}

		return fragment;
	}

	private _toSimpleParagraphTexts(data: string): string[] | null {
		if (!this.model.schema.isRegistered('paragraph')) return null;
		if (!data.startsWith('<p>')) return null;
		if (data.includes('&')) return null;
		this._assertSimpleParagraphInputWithinLimits(data);

		const texts: string[] = [];
		let paragraphCount = 0;
		let cursor = 0;
		while (cursor < data.length) {
			if (!data.startsWith('<p>', cursor)) return null;
			const textStart = cursor + 3;
			const textEnd = data.indexOf('</p>', textStart);
			if (textEnd === -1) return null;
			const text = data.slice(textStart, textEnd);
			// The fast path deliberately accepts only literal text content.
			// Anything tag-like, commented, or entity-encoded stays on the
			// sanitizer + DOMParser path.
			if (text.includes('<')) return null;

			texts.push(text);
			paragraphCount += 1;
			if (paragraphCount > this._inputLimits.maxHtmlNodes) {
				throw new EditorCloneError('engine:data-input-too-complex', {
					kind: 'html-elements',
					nodes: paragraphCount,
					maxHtmlNodes: this._inputLimits.maxHtmlNodes,
				});
			}
			cursor = textEnd + 4;
		}

		return texts.length === 0 ? null : texts;
	}

	private _assertSimpleParagraphInputWithinLimits(data: string): void {
		// For simple literal <p>text</p> batches the shape scanner below proves
		// depth=1 and counts paragraph nodes, so avoid the general DOM-safe regex
		// complexity scan on the hot 100k-char setData path.
		if (data.length > this._inputLimits.maxInputBytes) {
			throw new EditorCloneError('engine:data-input-too-large', {
				kind: 'html',
				bytes: data.length,
				maxBytes: this._inputLimits.maxInputBytes,
			});
		}
		// UTF-8 is at most 3 bytes per UTF-16 code unit for BMP text and 4 bytes
		// per surrogate pair (2 code units), so length*3 is a safe upper bound.
		// Only inputs near the configured ceiling need the exact byte scan.
		if (data.length * 3 > this._inputLimits.maxInputBytes) {
			assertHtmlInputWithinLimits(data, this._inputLimits);
		}
	}

	private _clearMarkers(rootName: string): void {
		const root = this.model.getRoot(rootName);
		if (!root) return;
		for (const marker of [...this.model.markers.getAll()]) {
			if (marker.getRange().root === root) {
				this.model.markers._remove(marker.name);
			}
		}
	}
}
