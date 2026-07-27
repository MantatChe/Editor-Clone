// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { conversion, model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { priorities } from '@editor-clone/utils';
import { readEmojiConfig } from './config.js';
import {
	EMOJI_COMMAND,
	EMOJI_IMAGE_ALT,
	EMOJI_IMAGE_ATTRIBUTES,
	EMOJI_IMAGE_CLASS,
	EMOJI_IMAGE_HEIGHT,
	EMOJI_IMAGE_ID,
	EMOJI_IMAGE_MODEL,
	EMOJI_IMAGE_SRC,
	EMOJI_IMAGE_WIDTH,
} from './constants.js';
import { configureEmojiCatalog, matchColonEmojiQuery, normalizeEmojiEntry, type EmojiEntry } from './emojidata.js';
import EmojiCommand from './emojicommand.js';
import EmojiPickerView from './emojipickerview.js';
import { collectTextBeforePosition } from './textutils.js';

interface ContextualSession {
	readonly picker: EmojiPickerView;
	readonly host: HTMLElement;
	readonly replaceFrom: number;
	readonly replaceTo: number;
	readonly detachViewportListeners: () => void;
}

const CONTEXTUAL_GAP_PX = 6;
const CONTEXTUAL_VIEWPORT_MARGIN_PX = 8;

/** Registers emoji insert command and optional colon-trigger picker. */
export default class EmojiEditing extends Plugin {
	static override readonly pluginName = 'EmojiEditing';
	static override readonly requires = [ParagraphEditing, Typing];

	private _contextual: ContextualSession | null = null;
	private _syncScheduled = false;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			emoji: {
				enabled: true,
				colonTrigger: true,
			},
		});

		const config = readEmojiConfig(editor);
		if (!config.enabled) return;
		configureEmojiCatalog(config);

		editor.model.schema.register(EMOJI_IMAGE_MODEL, {
			inheritTypesFrom: '$inlineObject',
			allowIn: '$block',
			allowAttributes: [...EMOJI_IMAGE_ATTRIBUTES],
		});
		editor.model.schema.extend('$block', { allowChildren: EMOJI_IMAGE_MODEL });
		this._registerImageUpcast();
		this._registerImageDowncast('dataDowncast', false);
		this._registerImageDowncast('editingDowncast', true);

		editor.addCommand(EMOJI_COMMAND, new EmojiCommand());

		if (!config.colonTrigger) return;

		this.listenTo(editor.model, 'change:data', (_info, ...args) => {
			if (editor.editing.view.isComposing) return;
			if (!this._shouldScheduleColonSync(args[0] as model.ChangeDataPayload | undefined)) return;
			this._scheduleColonSync();
		});

		this.listenTo(
			editor.editing.view,
			'keydown',
			(evt, ...args) => {
				if (!this._contextual) return;
				const event = args[0] as KeyboardEvent;
				switch (event.key) {
					case 'ArrowDown':
						event.preventDefault();
						this._contextual.picker.moveSelection(1);
						break;
					case 'ArrowUp':
						event.preventDefault();
						this._contextual.picker.moveSelection(-1);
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

	override destroy(): void {
		this._closeContextual();
		super.destroy();
	}

	private _scheduleColonSync(): void {
		if (this._syncScheduled) return;
		this._syncScheduled = true;
		queueMicrotask(() => {
			this._syncScheduled = false;
			this._syncColonTrigger();
		});
	}

	private _shouldScheduleColonSync(payload: model.ChangeDataPayload | undefined): boolean {
		if (this._contextual) return true;
		if (!payload || payload.isDocumentReset) return true;
		const text = payload.inputText;
		if (text === null || text === undefined) return true;
		return text.includes(':');
	}

	private _syncColonTrigger(): void {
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

		const before = collectTextBeforePosition(position);
		if (before === null) {
			this._closeContextual();
			return;
		}

		const match = matchColonEmojiQuery(before);
		if (!match) {
			this._closeContextual();
			return;
		}

		this._openContextual(match.query, match.markerStart, position.offset);
	}

	private _openContextual(query: string, replaceFrom: number, replaceTo: number): void {
		if (
			this._contextual &&
			this._contextual.replaceFrom === replaceFrom &&
			this._contextual.replaceTo === replaceTo &&
			this._contextual.picker.getQuery() === query
		) {
			return;
		}

		this._closeContextual();

		const host = document.createElement('div');
		host.className = 'ck ck-emoji-contextual';
		Object.assign(host.style, {
			position: 'fixed',
			zIndex: '10000',
			width: '16rem',
			padding: '0.55rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			boxShadow: '0 6px 20px rgba(0,0,0,0.15)',
			font: '14px/1.2 system-ui, sans-serif',
		});
		host.addEventListener('mousedown', event => event.preventDefault());

		const picker = new EmojiPickerView(this.editor.locale);
		picker.on('execute', (_info, value, selectedEntry) => {
			const entry = normalizeEmojiEntry(selectedEntry ?? value);
			if (entry) this._insertEmoji(entry, replaceFrom, replaceTo);
		});
		picker.on('layoutChanged', () => this._scheduleContextualPosition(host));
		picker.render();
		if (picker.element) host.append(picker.element);
		document.body.append(host);
		this._positionContextual(host);
		const detachViewportListeners = this._attachContextualViewportListeners(host);

		picker.setQuery(query);
		this._contextual = { picker, host, replaceFrom, replaceTo, detachViewportListeners };
	}

	private _positionContextual(host: HTMLElement): void {
		const doc = host.ownerDocument;
		const win = doc.defaultView ?? window;
		const selection = win.getSelection();
		let rect: DOMRect | undefined;
		if (selection && selection.rangeCount > 0) {
			try {
				rect = selection.getRangeAt(0).getBoundingClientRect();
			} catch {
				rect = undefined;
			}
		}
		if (!rect || (rect.width === 0 && rect.height === 0)) {
			Object.assign(host.style, { top: `${CONTEXTUAL_VIEWPORT_MARGIN_PX}px`, left: `${CONTEXTUAL_VIEWPORT_MARGIN_PX}px` });
			return;
		}
		const hostRect = host.getBoundingClientRect();
		const hostWidth = hostRect.width || host.offsetWidth || 0;
		const hostHeight = hostRect.height || host.offsetHeight || 0;
		const viewportWidth = doc.documentElement.clientWidth || win.innerWidth || 0;
		const viewportHeight = doc.documentElement.clientHeight || win.innerHeight || 0;
		const preferredTop = rect.bottom + CONTEXTUAL_GAP_PX;
		const top =
			viewportHeight > 0
				? clampContextualPosition(
						preferredTop + hostHeight > viewportHeight - CONTEXTUAL_VIEWPORT_MARGIN_PX
							? rect.top - CONTEXTUAL_GAP_PX - hostHeight
							: preferredTop,
						CONTEXTUAL_VIEWPORT_MARGIN_PX,
						Math.max(CONTEXTUAL_VIEWPORT_MARGIN_PX, viewportHeight - hostHeight - CONTEXTUAL_VIEWPORT_MARGIN_PX),
					)
				: preferredTop;
		const left =
			viewportWidth > 0
				? clampContextualPosition(
						rect.left,
						CONTEXTUAL_VIEWPORT_MARGIN_PX,
						Math.max(CONTEXTUAL_VIEWPORT_MARGIN_PX, viewportWidth - hostWidth - CONTEXTUAL_VIEWPORT_MARGIN_PX),
					)
				: rect.left;
		Object.assign(host.style, {
			top: `${Math.round(top)}px`,
			left: `${Math.round(left)}px`,
		});
	}

	private _attachContextualViewportListeners(host: HTMLElement): () => void {
		const win = host.ownerDocument.defaultView ?? window;
		const update = (): void => this._scheduleContextualPosition(host);
		win.addEventListener('scroll', update, true);
		win.addEventListener('resize', update);
		return () => {
			win.removeEventListener('scroll', update, true);
			win.removeEventListener('resize', update);
		};
	}

	private _scheduleContextualPosition(host: HTMLElement): void {
		const update = (): void => {
			if (!host.isConnected) return;
			this._positionContextual(host);
		};
		if (typeof requestAnimationFrame === 'function') {
			requestAnimationFrame(update);
			return;
		}
		queueMicrotask(update);
	}

	private _insertFromContextual(): void {
		const session = this._contextual;
		if (!session) return;
		const entry = session.picker.getSelectedEmoji();
		if (!entry) return;
		this._insertEmoji(entry, session.replaceFrom, session.replaceTo);
	}

	private _insertEmoji(entry: EmojiEntry, replaceFrom: number, replaceTo: number): void {
		const editor = this.editor;
		const command = editor.commands.get(EMOJI_COMMAND);
		if (!command?.isEnabled) return;
		editor.execute(EMOJI_COMMAND, { entry, replaceFrom, replaceTo });
		this._closeContextual();
	}

	private _registerImageUpcast(): void {
		this.editor.conversion.upcast.onElement(
			'img',
			({ element, consumable }) => {
				const classNames = (element.getAttribute('class') ?? '').split(/\s+/);
				const id = element.getAttribute('data-editor-emoji-id');
				if (!id && !classNames.includes(EMOJI_IMAGE_CLASS)) return null;
				const entry = normalizeEmojiEntry({
					id: id ?? element.getAttribute('alt') ?? 'custom-emoji',
					name: element.getAttribute('alt') ?? id ?? 'Custom emoji',
					keywords: [],
					imageUrl: element.getAttribute('src'),
					alt: element.getAttribute('alt'),
					width: element.getAttribute('width'),
					height: element.getAttribute('height'),
				});
				if (!entry?.imageUrl || !consumable.consume(element, 'name')) return null;
				for (const attribute of ['src', 'alt', 'width', 'height', 'class', 'data-editor-emoji-id']) {
					consumable.consume(element, `attribute:${attribute}`);
				}
				return {
					name: EMOJI_IMAGE_MODEL,
					attributes: {
						[EMOJI_IMAGE_ID]: entry.id,
						[EMOJI_IMAGE_SRC]: entry.imageUrl,
						[EMOJI_IMAGE_ALT]: entry.alt ?? entry.name,
						[EMOJI_IMAGE_WIDTH]: entry.width ?? 24,
						[EMOJI_IMAGE_HEIGHT]: entry.height ?? 24,
					},
				};
			},
			priorities.highest,
		);
	}

	private _registerImageDowncast(pipeline: 'dataDowncast' | 'editingDowncast', editing: boolean): void {
		this.editor.conversion[pipeline].onInsert(
			EMOJI_IMAGE_MODEL,
			(_info, data, api) => this._insertImageView(data, api, editing),
			priorities.highest,
		);
	}

	private _insertImageView(
		data: { readonly item: unknown },
		api: conversion.DowncastConversionApi,
		editing: boolean,
	): void {
		const item = data.item;
		if (!(item instanceof model.Element) || item.name !== EMOJI_IMAGE_MODEL) return;
		if (!api.consumable.consume(item, 'name')) return;
		const src = item.getAttribute(EMOJI_IMAGE_SRC);
		if (typeof src !== 'string') return;
		const image = api.writer.createEmptyElement('img');
		api.writer.setAttribute(image, 'class', EMOJI_IMAGE_CLASS);
		api.writer.setAttribute(
			image,
			'data-editor-emoji-id',
			String(item.getAttribute(EMOJI_IMAGE_ID) ?? 'custom-emoji'),
		);
		api.writer.setAttribute(image, 'src', src);
		api.writer.setAttribute(image, 'alt', String(item.getAttribute(EMOJI_IMAGE_ALT) ?? 'Custom emoji'));
		api.writer.setAttribute(image, 'width', String(item.getAttribute(EMOJI_IMAGE_WIDTH) ?? 24));
		api.writer.setAttribute(image, 'height', String(item.getAttribute(EMOJI_IMAGE_HEIGHT) ?? 24));
		if (editing) {
			api.writer.setAttribute(image, 'contenteditable', 'false');
			api.writer.setAttribute(image, 'draggable', 'false');
			api.writer.setAttribute(
				image,
				'style',
				'display:inline-block;vertical-align:text-bottom;object-fit:contain',
			);
		}
		api.mapper.bindElements(item, image as view.ViewElement);
	}

	private _closeContextual(): void {
		const session = this._contextual;
		if (!session) return;
		session.detachViewportListeners();
		session.picker.destroy();
		session.host.remove();
		this._contextual = null;
	}
}

function clampContextualPosition(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), max);
}
