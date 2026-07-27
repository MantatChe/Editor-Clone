// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { priorities } from '@editor-clone/utils';
import { readMentionConfig } from './config.js';
import {
	DEFAULT_MENTION_RESULT_LIMIT,
	MENTION_ATTRIBUTE,
	MENTION_CLASS,
	MENTION_COMMAND,
	MENTION_ID_ATTR,
	MENTION_MARKER_ATTR,
	MENTION_MODEL,
	MENTION_NAME_ATTR,
	MENTION_USER_ID_ATTR,
	MENTION_VIEW,
} from './constants.js';
import MentionCommand from './commands/mentioncommand.js';
import MentionSuggestionsView from './mentionsuggestionsview.js';
import { collectTextBeforePosition } from './textutils.js';
import {
	filterStaticMentionItems,
	limitMentionItems,
	matchMentionQuery,
	mentionFromModelValue,
	mentionLabel,
	normalizeMentionItem,
	shouldSearchFeed,
	textContainsMentionMarker,
} from './mentionutils.js';
import type { MentionFeedDefinition, MentionInsertResult, MentionItem, MentionMarker, NormalizedMention } from './types.js';

interface ContextualSession {
	readonly view: MentionSuggestionsView;
	readonly host: HTMLElement;
	readonly marker: MentionMarker;
	readonly cleanup: readonly (() => void)[];
	query: string;
	readonly replaceFrom: number;
	replaceTo: number;
	requestId: number;
}

interface MentionDowncastData {
	readonly item: unknown;
	readonly key?: string;
	readonly newValue?: unknown;
}

interface MentionDowncastApi {
	readonly consumable: { consume(item: unknown, type: string): boolean };
	readonly writer: view.DowncastWriter;
	readonly mapper: {
		bindElements(modelElement: model.Element, viewElement: view.ViewElement): void;
		toViewElement(modelElement: model.Element): view.ViewElement | null | undefined;
	};
}

/** Registers mention schema, conversion, insert command, and async feed trigger. */
export default class MentionEditing extends Plugin {
	static override readonly pluginName = 'MentionEditing';
	static override readonly requires = [ParagraphEditing, Typing];

	private _contextual: ContextualSession | null = null;
	private _syncScheduled = false;
	private _requestCounter = 0;
	private _feeds: readonly MentionFeedDefinition[] = [];

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			mention: {
				enabled: true,
				trigger: true,
				feeds: [],
				collaboration: undefined,
			},
		});

		const config = readMentionConfig(editor);
		if (!config.enabled) return;
		this._feeds = config.feeds;

		editor.model.schema.register(MENTION_MODEL, {
			inheritTypesFrom: '$inlineObject',
			allowIn: '$block',
			allowAttributes: MENTION_ATTRIBUTE,
		});
		editor.model.schema.extend('$block', { allowChildren: MENTION_MODEL });

		this._registerUpcast();
		this._registerDowncast('dataDowncast');
		this._registerDowncast('editingDowncast');

		editor.addCommand(MENTION_COMMAND, new MentionCommand(result => this._notifyInserted(result)));

		if (config.trigger) this._registerTrigger();
	}

	override destroy(): void {
		this._closeContextual();
		super.destroy();
	}

	private _registerUpcast(): void {
		this.editor.conversion.upcast.onElement(
			MENTION_VIEW,
			({ element, consumable, children }) => {
				const parsed = mentionFromViewElement(element, children);
				if (!parsed || !consumable.consume(element, 'name')) return null;
				return { name: MENTION_MODEL, attributes: { [MENTION_ATTRIBUTE]: parsed } };
			},
			priorities.high,
		);
	}

	private _registerDowncast(pipeline: 'dataDowncast' | 'editingDowncast'): void {
		const dispatcher = this.editor.conversion[pipeline];
		dispatcher.onInsert(
			MENTION_MODEL,
			(_info, data, api) =>
				this._insertMentionView(data as MentionDowncastData, api as MentionDowncastApi, pipeline),
			priorities.high,
		);
		dispatcher.onAttribute(
			MENTION_ATTRIBUTE,
			(_info, data, api) =>
				this._updateMentionView(data as MentionDowncastData, api as MentionDowncastApi, pipeline),
			priorities.high,
		);
	}

	private _insertMentionView(
		data: MentionDowncastData,
		api: MentionDowncastApi,
		pipeline: 'dataDowncast' | 'editingDowncast',
	): void {
		const item = data.item;
		if (!(item instanceof model.Element) || item.name !== MENTION_MODEL) return;
		if (!api.consumable.consume(item, 'name')) return;
		const mention = mentionFromModelValue(item.getAttribute(MENTION_ATTRIBUTE));
		if (!mention) return;
		const viewEl = createMentionViewElement(api.writer, mention, pipeline);
		api.mapper.bindElements(item, viewEl);
	}

	private _updateMentionView(
		data: MentionDowncastData,
		api: MentionDowncastApi,
		pipeline: 'dataDowncast' | 'editingDowncast',
	): void {
		const item = data.item;
		if (!(item instanceof model.Element) || item.name !== MENTION_MODEL) return;
		if (data.key && !api.consumable.consume(item, `attribute:${data.key}`)) return;
		const viewEl = api.mapper.toViewElement(item);
		const mention = mentionFromModelValue(data.newValue ?? item.getAttribute(MENTION_ATTRIBUTE));
		if (!viewEl || !mention) return;
		syncMentionViewElement(api.writer, viewEl, mention, pipeline);
	}

	private _registerTrigger(): void {
		const editor = this.editor;
		this.listenTo(editor, 'change:isReadOnly', () => {
			if (editor.isReadOnly) this._closeContextual();
		});

		this.listenTo(editor.model, 'change:data', (_info, ...args) => {
			if (!this._shouldScheduleMentionSync(args[0] as model.ChangeDataPayload | undefined)) return;
			this._scheduleMentionSync();
		});

		this.listenTo(
			editor.editing.view,
			'keydown',
			(evt, ...args) => {
				if (!this._contextual) return;
				const event = args[0] as KeyboardEvent;
				switch (event.key) {
					case 'ArrowDown':
						if (this._contextual.view.getItemCount() <= 1) return;
						event.preventDefault();
						this._contextual.view.moveSelection(1);
						break;
					case 'ArrowUp':
						if (this._contextual.view.getItemCount() <= 1) return;
						event.preventDefault();
						this._contextual.view.moveSelection(-1);
						break;
					case 'Enter':
						event.preventDefault();
						this._insertFromContextual();
						break;
					case 'Escape':
						event.preventDefault();
						this._closeContextual();
						break;
					default:
						return;
				}
				evt.stop();
			},
			{ priority: priorities.high },
		);
	}

	private _scheduleMentionSync(): void {
		if (this._syncScheduled) return;
		this._syncScheduled = true;
		queueMicrotask(() => {
			this._syncScheduled = false;
			void this._syncMentionTrigger();
		});
	}

	private _shouldScheduleMentionSync(payload: model.ChangeDataPayload | undefined): boolean {
		if (this._contextual) return true;
		if (!payload || payload.isDocumentReset) return true;
		const text = payload.inputText;
		if (text === null || text === undefined) return true;
		return this._feeds.some(feed => textContainsMentionMarker(text, feed.marker));
	}

	private async _syncMentionTrigger(): Promise<void> {
		const editor = this.editor;
		const selection = editor.model.selection;
		if (!selection.isCollapsed) {
			this._closeContextual();
			return;
		}

		const position = selection.getFirstPosition();
		if (!position || !(position.parent instanceof model.Element)) {
			this._closeContextual();
			return;
		}
		if (!editor.model.schema.checkChild(position.parent, MENTION_MODEL)) {
			this._closeContextual();
			return;
		}

		const before = collectTextBeforePosition(position);
		if (before === null) {
			this._closeContextual();
			return;
		}

		const match = matchMentionQuery(
			before,
			this._feeds.map(feed => feed.marker),
		);
		if (!match) {
			this._closeContextual();
			return;
		}

		const replaceTo = position.offset;
		const session = this._openContextual(match.marker, match.query, match.markerStart, replaceTo);
		await this._loadSuggestions(session);
	}

	private _openContextual(
		marker: MentionMarker,
		query: string,
		replaceFrom: number,
		replaceTo: number,
	): ContextualSession {
		const existing = this._contextual;
		if (
			existing &&
			existing.marker === marker &&
			existing.replaceFrom === replaceFrom
		) {
			if (existing.query !== query || existing.replaceTo !== replaceTo) {
				existing.query = query;
				existing.replaceTo = replaceTo;
				existing.requestId = ++this._requestCounter;
			}
			positionMentionContextualHost(this.editor, existing.host);
			return existing;
		}

		this._closeContextual();

		const suggestions = new MentionSuggestionsView(this.editor.locale);
		suggestions.setMessage('Loading mentions');
		suggestions.on('execute', (_info, item) =>
			this._insertMention(item as NormalizedMention, replaceFrom, replaceTo),
		);

		const host = document.createElement('div');
		host.className = 'ck ck-mention-contextual';
		Object.assign(host.style, {
			position: 'fixed',
			top: '3rem',
			left: '0.5rem',
			right: '0.5rem',
			zIndex: '10000',
			width: 'min(17rem, calc(100vw - 1rem))',
			maxWidth: 'calc(100vw - 1rem)',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
		});
		host.addEventListener('mousedown', event => event.preventDefault());
		suggestions.render();
		if (suggestions.element) host.append(suggestions.element);
		document.body.append(host);
		positionMentionContextualHost(this.editor, host);
		const cleanup = this._bindContextualVisibilityGuards();

		this._contextual = {
			view: suggestions,
			host,
			marker,
			cleanup,
			query,
			replaceFrom,
			replaceTo,
			requestId: ++this._requestCounter,
		};
		return this._contextual;
	}

	private async _loadSuggestions(session: ContextualSession): Promise<void> {
		const feed = this._feeds.find(candidate => candidate.marker === session.marker);
		if (!feed || !shouldSearchFeed(feed, session.query)) {
			session.view.setItemRenderer(null);
			session.view.setMessage('No mention feed configured');
			session.view.setItems([]);
			return;
		}
		const requestId = session.requestId;
		try {
			const raw = await resolveFeedItems(feed, session.query, session.marker);
			if (!this._contextual || this._contextual.requestId !== requestId) return;
			const limit = mentionFeedLimit(feed);
			const items = Array.isArray(feed.feed)
				? filterStaticMentionItems(raw, session.query, session.marker, limit)
				: limitMentionItems(raw, session.marker, limit);
			session.view.setItemRenderer(feed.itemRenderer);
			session.view.setMessage('No matching mentions');
			session.view.setItems(items);
		} catch {
			if (!this._contextual || this._contextual.requestId !== requestId) return;
			session.view.setItemRenderer(null);
			session.view.setMessage('Mention feed failed');
			session.view.setItems([]);
		}
	}

	private _insertFromContextual(): void {
		const session = this._contextual;
		const item = session?.view.getSelectedItem();
		if (!session || !item) return;
		this._insertMention(item, session.replaceFrom, session.replaceTo);
	}

	private _insertMention(item: NormalizedMention, replaceFrom: number, replaceTo: number): void {
		const command = this.editor.commands.get(MENTION_COMMAND);
		if (!command?.isEnabled) return;
		this._notifySelected(item);
		this.editor.execute(MENTION_COMMAND, { item, marker: item.marker, replaceFrom, replaceTo });
		this._closeContextual();
	}

	private _notifyInserted(result: MentionInsertResult): void {
		this.fire('mention:inserted', result);
		const config = readMentionConfig(this.editor);
		config.onInsert?.(result);
		config.onInserted?.(result);
	}

	private _notifySelected(item: NormalizedMention): void {
		const config = readMentionConfig(this.editor);
		config.onSelect?.(item);
		config.onSelected?.(item);
	}

	private _closeContextual(): void {
		if (!this._contextual) return;
		const session = this._contextual;
		this._contextual = null;
		for (const off of session.cleanup) off();
		session.view.destroy();
		session.host.remove();
	}

	private _bindContextualVisibilityGuards(): readonly (() => void)[] {
		const root = this.editor.editing.view.getDomRoot('main');
		if (!root) return [];

		const check = (): void => {
			if (!this._contextual) return;
			if (!selectionAnchorIsVisibleInRoot(this.editor, root)) {
				this._closeContextual();
				return;
			}
			positionMentionContextualHost(this.editor, this._contextual.host);
		};
		const windowScrollOptions = { capture: true, passive: true } satisfies AddEventListenerOptions;

		root.addEventListener('scroll', check, { passive: true });
		window.addEventListener('scroll', check, windowScrollOptions);
		window.addEventListener('resize', check);
		return [
			() => root.removeEventListener('scroll', check),
			() => window.removeEventListener('scroll', check, windowScrollOptions),
			() => window.removeEventListener('resize', check),
		];
	}
}

function positionMentionContextualHost(editor: import('@editor-clone/core').Editor, host: HTMLElement): void {
	const root = editor.editing.view.getDomRoot('main');
	if (!root) return;

	const anchorRect = nativeCollapsedSelectionRect(root) ?? modelSelectionAnchorRect(editor, root);
	if (!anchorRect) return;

	const margin = 8;
	const gap = 4;
	const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 1024;
	const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 768;
	const measuredRect = host.getBoundingClientRect();
	const hostWidth = Math.min(
		Math.max(measuredRect.width || host.offsetWidth || 272, 160),
		Math.max(160, viewportWidth - margin * 2),
	);
	const hostHeight = Math.max(measuredRect.height || host.offsetHeight || 120, 48);
	const maxLeft = Math.max(margin, viewportWidth - hostWidth - margin);
	const left = Math.min(Math.max(anchorRect.left, margin), maxLeft);
	const belowTop = anchorRect.bottom + gap;
	const aboveTop = anchorRect.top - hostHeight - gap;
	const hasRoomBelow = belowTop + hostHeight <= viewportHeight - margin;
	const top = hasRoomBelow || aboveTop < margin ? belowTop : aboveTop;

	host.style.right = 'auto';
	host.style.left = `${Math.round(left)}px`;
	host.style.top = `${Math.round(Math.max(margin, Math.min(top, viewportHeight - margin)))}px`;
	host.style.width = `${Math.round(hostWidth)}px`;
	host.style.maxWidth = `calc(100vw - ${margin * 2}px)`;
}

function selectionAnchorIsVisibleInRoot(editor: import('@editor-clone/core').Editor, root: HTMLElement): boolean {
	const rootRect = root.getBoundingClientRect();
	if (rootRect.width <= 0 || rootRect.height <= 0) return true;

	const nativeRect = nativeCollapsedSelectionRect(root);
	if (nativeRect) return rectIntersects(nativeRect, rootRect);

	const position = editor.model.selection.getFirstPosition();
	const modelRoot = editor.model.getRoot('main');
	if (!position || !modelRoot) return true;

	let block: model.Element | model.DocumentFragment | null | undefined = position.parent;
	while (block instanceof model.Element && block.parent && block.parent !== modelRoot) {
		block = block.parent;
	}
	if (!(block instanceof model.Element)) return true;

	const index = modelRoot.getChildIndex(block);
	if (index === null) return true;
	const domBlock = root.children[index] as HTMLElement | undefined;
	if (!domBlock) return true;
	return rectIntersects(domBlock.getBoundingClientRect(), rootRect);
}

function modelSelectionAnchorRect(editor: import('@editor-clone/core').Editor, root: HTMLElement): DOMRect | null {
	const position = editor.model.selection.getFirstPosition();
	const modelRoot = editor.model.getRoot('main');
	if (!position || !modelRoot) return null;

	let block: model.Element | model.DocumentFragment | null | undefined = position.parent;
	while (block instanceof model.Element && block.parent && block.parent !== modelRoot) {
		block = block.parent;
	}
	if (!(block instanceof model.Element)) return null;

	const index = modelRoot.getChildIndex(block);
	if (index === null) return null;
	const domBlock = root.children[index] as HTMLElement | undefined;
	if (!domBlock) return null;
	const rect = domBlock.getBoundingClientRect();
	return rect.width === 0 && rect.height === 0 ? null : DOMRect.fromRect(rect);
}

function nativeCollapsedSelectionRect(root: HTMLElement): DOMRect | null {
	const selection = root.ownerDocument.getSelection?.();
	if (!selection || selection.rangeCount === 0) return null;
	const range = selection.getRangeAt(0);
	if (!root.contains(range.commonAncestorContainer)) return null;
	const rect = range.getBoundingClientRect();
	if (rect.width === 0 && rect.height === 0) {
		const fallback = range.getClientRects()[0];
		return fallback ? DOMRect.fromRect(fallback) : null;
	}
	return rect;
}

function rectIntersects(rect: DOMRect | DOMRectReadOnly, rootRect: DOMRect | DOMRectReadOnly): boolean {
	return rect.bottom > rootRect.top && rect.top < rootRect.bottom && rect.right > rootRect.left && rect.left < rootRect.right;
}

function mentionFromViewElement(
	element: { getAttribute(name: string): string | undefined },
	children: readonly unknown[],
): NormalizedMention | null {
	const className = element.getAttribute('class') ?? '';
	const hasMentionClass = className.split(/\s+/).includes(MENTION_CLASS);
	const rawId = element.getAttribute(MENTION_ID_ATTR);
	if (!hasMentionClass && !rawId) return null;
	const text = children.map(child => ('type' in Object(child) && (child as { data?: string }).data) || '').join('');
	const rawMarker = element.getAttribute(MENTION_MARKER_ATTR) ?? inferMarkerFromText(text);
	const name = element.getAttribute(MENTION_NAME_ATTR) ?? text.replace(rawMarker, '');
	return normalizeMentionItem(
		{
			id: rawId ?? name,
			name,
			marker: rawMarker,
			userId: element.getAttribute(MENTION_USER_ID_ATTR),
		},
		rawMarker,
	);
}

function createMentionViewElement(
	writer: view.DowncastWriter,
	mention: NormalizedMention,
	pipeline: 'dataDowncast' | 'editingDowncast',
): view.ViewElement {
	const viewEl = writer.createContainerElement(MENTION_VIEW);
	syncMentionViewElement(writer, viewEl, mention, pipeline);
	return viewEl;
}

function syncMentionViewElement(
	writer: view.DowncastWriter,
	viewEl: view.ViewElement,
	mention: NormalizedMention,
	pipeline: 'dataDowncast' | 'editingDowncast',
): void {
	writer.setAttribute(
		viewEl,
		'class',
		pipeline === 'editingDowncast' ? `${MENTION_CLASS} ck-mention` : MENTION_CLASS,
	);
	writer.setAttribute(viewEl, MENTION_ID_ATTR, mention.id);
	writer.setAttribute(viewEl, MENTION_NAME_ATTR, mention.name);
	writer.setAttribute(viewEl, MENTION_MARKER_ATTR, mention.marker);
	writer.setAttribute(viewEl, 'aria-label', mentionLabel(mention));
	if (pipeline === 'editingDowncast') writer.setAttribute(viewEl, 'contenteditable', 'false');
	if (mention.userId) writer.setAttribute(viewEl, MENTION_USER_ID_ATTR, mention.userId);
	else writer.removeAttribute(viewEl, MENTION_USER_ID_ATTR);
	writer.clear(viewEl);
	writer.append(viewEl, writer.createText(mentionLabel(mention)));
}

function mentionFeedLimit(feed: MentionFeedDefinition): number {
	return normalizeMentionLimit(feed.dropdownLimit) ?? normalizeMentionLimit(feed.limit) ?? DEFAULT_MENTION_RESULT_LIMIT;
}

function normalizeMentionLimit(value: unknown): number | null {
	return Number.isSafeInteger(value) && (value as number) >= 0 ? (value as number) : null;
}

async function resolveFeedItems(
	feed: MentionFeedDefinition,
	query: string,
	marker: MentionMarker,
): Promise<readonly MentionItem[]> {
	const source = feed.feed;
	if (typeof source === 'function') return source(query, marker);
	return source;
}

function inferMarkerFromText(text: string): MentionMarker {
	return text.startsWith('#') ? '#' : '@';
}
