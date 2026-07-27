// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import { priorities } from '@editor-clone/utils';
import { ParagraphEditing } from '@editor-clone/paragraph';
import {
	DEFAULT_PLACEHOLDER_ELEMENTS,
	DEFAULT_PLACEHOLDER_TEXT,
	PLACEHOLDER_CLASS,
	PLACEHOLDER_EDITING_PLUGIN,
	PLACEHOLDER_EMPTY_ATTRIBUTE,
	PLACEHOLDER_VIEW_ATTRIBUTE,
} from './constants.js';
import { installPlaceholderStyles } from './styles.js';

export interface PlaceholderConfig {
	/** Global placeholder text used for configured elements without an element-specific override. */
	readonly text?: string;
	/** Model element names that should receive a placeholder when empty. */
	readonly elements?: readonly string[];
	/** Per-model-element placeholder text overrides. */
	readonly elementText?: Readonly<Record<string, string>>;
	/** Explicit off switch for integrations that load the plugin but do not want default placeholders. */
	readonly enabled?: boolean;
}

export type PlaceholderConfigInput = string | false | PlaceholderConfig | undefined;

/** Projects editing-only placeholder text onto empty configured block views. */
export default class PlaceholderEditing extends Plugin {
	static override readonly pluginName = PLACEHOLDER_EDITING_PLUGIN;
	static override readonly requires = [ParagraphEditing];

	private readonly _compositionSuppressedElements = new Set<model.Element>();
	private readonly _registeredModelNames = new Set<string>();
	private _placeholderConfig: PlaceholderConfigInput;

	override init(): void {
		installPlaceholderStyles();
		this._ensureDefaultConfig();
		this._placeholderConfig = this.editor.config.get('placeholder') as PlaceholderConfigInput;
		this._registerInsertRefreshers();
		this.listenTo(this.editor.model, 'change:data', (_evt, ...args) =>
			this._refreshPlaceholdersForChange(args[0] as model.ChangeDataPayload | undefined),
		);
		this.listenTo(this.editor.editing.view, 'change:isComposing', (_evt, ...args) => {
			this._refreshCompositionPlaceholders(Boolean(args[0]));
		});
	}

	override afterInit(): void {
		this._refreshPlaceholders();
	}

	/**
	 * Updates placeholder configuration without recreating the editor.
	 *
	 * Existing empty blocks are refreshed immediately. Newly configured model
	 * elements also receive an editing-downcast refresher for future inserts.
	 */
	setPlaceholder(config: PlaceholderConfigInput): void {
		this._placeholderConfig = config;
		this._registerInsertRefreshers();
		this._refreshPlaceholders();
	}

	private _ensureDefaultConfig(): void {
		if (this.editor.config.get('placeholder') !== undefined) return;
		this.editor.config.set('placeholder', {
			text: DEFAULT_PLACEHOLDER_TEXT,
			elements: [...DEFAULT_PLACEHOLDER_ELEMENTS],
		} satisfies PlaceholderConfig);
	}

	private _registerInsertRefreshers(): void {
		const entries = readPlaceholderEntries(this._placeholderConfig);
		for (const modelName of entries.keys()) {
			if (this._registeredModelNames.has(modelName)) continue;
			this._registeredModelNames.add(modelName);
			this.editor.conversion.editingDowncast.onInsert(
				modelName,
				(_info, data, api) => {
					if (!(data.item instanceof model.Element)) return;
					const viewElement = api.mapper.toViewElement(data.item);
					if (!viewElement) return;
					const currentEntries = readPlaceholderEntries(this._placeholderConfig);
					applyPlaceholderAttributes(api.writer, data.item, viewElement, currentEntries);
				},
				priorities.low,
			);
		}
	}

	private _refreshPlaceholders(): void {
		const entries = readPlaceholderEntries(this._placeholderConfig);
		const rootNames = this.editor.model.getRootNames();
		this.editor.editing.view.change(writer => {
			for (const rootName of rootNames) {
				const root = this.editor.model.getRoot(rootName);
				if (!root) continue;
				for (const child of root.getChildren()) {
					if (child instanceof model.Element) {
						this._refreshElement(writer, child, entries);
					}
				}
			}
		});
	}

	private _refreshPlaceholdersForChange(payload: model.ChangeDataPayload | undefined): void {
		if (!this._isLargeDocument() || !payload || payload.isDocumentReset) {
			this._refreshPlaceholders();
			return;
		}

		const entries = readPlaceholderEntries(this._placeholderConfig);
		if (entries.size === 0) return;

		const candidates = new Set<model.Element>();
		for (const change of payload.changes) {
			const parent =
				'position' in change
					? change.position.parent
					: 'range' in change
						? change.range.start.parent
						: null;
			this._collectPlaceholderAncestors(parent, candidates);
		}

		if (candidates.size === 0) return;
		this.editor.editing.view.change(writer => {
			for (const element of candidates) {
				this._refreshElement(writer, element, entries);
			}
		});
	}

	private _collectPlaceholderAncestors(
		node: model.Element | model.DocumentFragment | null,
		out: Set<model.Element>,
	): void {
		let current: model.Element | model.DocumentFragment | null = node;
		while (current instanceof model.Element && !(current instanceof model.RootElement)) {
			out.add(current);
			current = current.parent;
		}
	}

	private _isLargeDocument(): boolean {
		const root = this.editor.model.getRoot('main');
		return Boolean(root && root.childCount > 100);
	}

	private _refreshElement(
		writer: view.ViewWriter,
		element: model.Element,
		entries: ReadonlyMap<string, string>,
	): void {
		const viewElement = this.editor.editing.mapper.toViewElement(element);
		if (!viewElement) return;

		applyPlaceholderAttributes(writer, element, viewElement, entries, this._compositionSuppressedElements);

		for (const child of element.getChildren()) {
			if (child instanceof model.Element) this._refreshElement(writer, child, entries);
		}
	}

	private _refreshCompositionPlaceholders(isComposing: boolean): void {
		const entries = readPlaceholderEntries(this._placeholderConfig);
		if (entries.size === 0) return;

		let elementsToRefresh = new Set(this._compositionSuppressedElements);
		if (isComposing) {
			this._compositionSuppressedElements.clear();
			const parent = this.editor.model.selection.getFirstPosition()?.parent;
			this._collectPlaceholderAncestors(parent ?? null, this._compositionSuppressedElements);
			elementsToRefresh = new Set(this._compositionSuppressedElements);
		} else {
			this._compositionSuppressedElements.clear();
		}

		if (elementsToRefresh.size > 0) {
			this.editor.editing.view.change(writer => {
				for (const element of elementsToRefresh) {
					this._refreshElement(writer, element, entries);
				}
			});
		}
	}
}

type PlaceholderViewWriter = Pick<
	view.ViewWriter | conversion.DowncastConversionApi['writer'],
	'setAttribute' | 'removeAttribute'
>;

function applyPlaceholderAttributes(
	writer: PlaceholderViewWriter,
	element: model.Element,
	viewElement: view.ViewElement,
	entries: ReadonlyMap<string, string>,
	suppressedElements: ReadonlySet<model.Element> = new Set(),
): void {
	const placeholder = entries.get(element.name) ?? null;
	const shouldShow = placeholder !== null && element.isEmpty && !suppressedElements.has(element);
	if (shouldShow) {
		writer.setAttribute(viewElement, PLACEHOLDER_VIEW_ATTRIBUTE, placeholder);
		writer.setAttribute(viewElement, 'aria-placeholder', placeholder);
		writer.setAttribute(viewElement, PLACEHOLDER_EMPTY_ATTRIBUTE, 'true');
		setClassToken(writer, viewElement, PLACEHOLDER_CLASS, true);
	} else {
		writer.removeAttribute(viewElement, PLACEHOLDER_VIEW_ATTRIBUTE);
		writer.removeAttribute(viewElement, 'aria-placeholder');
		writer.removeAttribute(viewElement, PLACEHOLDER_EMPTY_ATTRIBUTE);
		setClassToken(writer, viewElement, PLACEHOLDER_CLASS, false);
	}
}

export function readPlaceholderEntries(input: PlaceholderConfigInput): ReadonlyMap<string, string> {
	if (input === false) return new Map();
	if (typeof input === 'string') {
		const text = input.trim();
		return text ? new Map(DEFAULT_PLACEHOLDER_ELEMENTS.map(name => [name, text])) : new Map();
	}
	if (!input || input.enabled === false) return new Map();

	const fallback = normalizeText(input.text) ?? DEFAULT_PLACEHOLDER_TEXT;
	const elementNames = new Set<string>();
	for (const name of input.elements ?? DEFAULT_PLACEHOLDER_ELEMENTS) {
		const normalized = normalizeElementName(name);
		if (normalized) elementNames.add(normalized);
	}
	for (const name of Object.keys(input.elementText ?? {})) {
		const normalized = normalizeElementName(name);
		if (normalized) elementNames.add(normalized);
	}

	const entries = new Map<string, string>();
	for (const name of elementNames) {
		const specific = normalizeText(input.elementText?.[name]);
		entries.set(name, specific ?? fallback);
	}
	return entries;
}

function setClassToken(
	writer: PlaceholderViewWriter,
	element: view.ViewElement,
	token: string,
	present: boolean,
): void {
	const tokens = new Set((element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
	if (present) tokens.add(token);
	else tokens.delete(token);
	const value = [...tokens].join(' ');
	if (value) writer.setAttribute(element, 'class', value);
	else writer.removeAttribute(element, 'class');
}

function normalizeText(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const text = value.trim();
	return text.length > 0 ? text : null;
}

function normalizeElementName(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const name = value.trim();
	return /^[A-Za-z][A-Za-z0-9_-]*$/.test(name) ? name : null;
}
