// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { MediaEmbedEditing, MEDIA_EMBED_MODEL } from '@editor-clone/media-embed';
import { priorities } from '@editor-clone/utils';
import {
	MEDIA_EMBED_RESIZE_COMMAND,
	MEDIA_EMBED_RESIZE_CORNERS,
	MEDIA_EMBED_RESIZE_HANDLE_ATTR,
	MEDIA_EMBED_RESIZE_HANDLE_CLASS,
	MEDIA_EMBED_WIDTH,
	type MediaEmbedResizeCorner,
} from './constants.js';
import { readMediaEmbedResizeConfig } from './mediaembedresizeconfig.js';
import {
	applyPreviewWidth,
	clearPreviewWidth,
	registerMediaEmbedWidthDowncast,
	registerMediaEmbedWidthUpcast,
} from './mediaembedresizeconversion.js';
import { formatWidthFromPixels, nudgeWidth } from './mediaembedresizestyle.js';
import {
	findMediaEmbedModelFromResizeHandle,
	findMediaEmbedWrapperViewElement,
	findResizeHandleTarget,
	findSelectedMediaEmbed,
	findWidgetViewElement,
	getEditableElement,
	isMediaEmbedModelElement,
	measureContainerWidth,
	measureMediaEmbedWidthPx,
	type MediaEmbedResizeEditorHost,
	widgetContainsResizeHandles,
} from './mediaembedresizeutils.js';
import ResizeMediaEmbedCommand from './resizemediaembedcommand.js';

interface ActiveDrag {
	readonly embed: model.Element;
	readonly corner: MediaEmbedResizeCorner;
	readonly startPointerX: number;
	readonly startWidthPx: number;
	readonly modelWidthAtStart: string | null;
}

/** Registers media embed width schema/conversion, resize command, handles, and drag lifecycle. */
export default class MediaEmbedResizeEditing extends Plugin {
	static override readonly pluginName = 'MediaEmbedResizeEditing';
	static override readonly requires = [MediaEmbedEditing];

	private _drag: ActiveDrag | null = null;
	private _trackedEmbed: model.Element | null = null;
	private _editable: HTMLElement | null = null;
	private _onPointerDown: ((event: PointerEvent) => void) | null = null;
	private _onPointerMove: ((event: PointerEvent) => void) | null = null;
	private _onPointerUp: ((event: PointerEvent) => void) | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			mediaEmbed: {
				resize: {
					unit: 'px',
					stepPx: 10,
					stepPercent: 2,
					minWidthPx: 160,
					minWidthPercent: 10,
				},
			},
		});

		if (editor.model.schema.isRegistered(MEDIA_EMBED_MODEL)) {
			editor.model.schema.extend(MEDIA_EMBED_MODEL, { allowAttributes: MEDIA_EMBED_WIDTH });
		}

		registerMediaEmbedWidthUpcast(editor);
		registerMediaEmbedWidthDowncast(editor.conversion.dataDowncast, editor.conversion.editingDowncast);

		editor.addCommand(MEDIA_EMBED_RESIZE_COMMAND, new ResizeMediaEmbedCommand());

		this.listenTo(editor.model.selection, 'change:range', () => this._syncResizeHandles());
		this.listenTo(editor.model, 'change:data', (_info, ...args) => {
			if (shouldSyncMediaEmbedResizeHandles(args[0] as model.ChangeDataPayload | undefined)) {
				this._syncResizeHandles();
			}
		});
		this.listenTo(
			editor.editing.view,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				this._handleKeydown(evt, event);
			},
			{ priority: priorities.high },
		);

		this.listenTo(editor, 'ready', () => this._attachPointerHandlers());
	}

	override destroy(): void {
		this._detachPointerHandlers();
		this._clearResizeHandles();
		super.destroy();
	}

	private _attachPointerHandlers(): void {
		if (this._editable) return;
		const editable = getEditableElement(this.editor as MediaEmbedResizeEditorHost);
		if (!editable) return;
		this._editable = editable;
		this._onPointerDown = event => this._handlePointerDown(event);
		this._onPointerMove = event => this._handlePointerMove(event);
		this._onPointerUp = event => this._handlePointerUp(event);
		editable.addEventListener('pointerdown', this._onPointerDown);
		window.addEventListener('pointermove', this._onPointerMove);
		window.addEventListener('pointerup', this._onPointerUp);
		window.addEventListener('pointercancel', this._onPointerUp);
	}

	private _detachPointerHandlers(): void {
		if (this._editable && this._onPointerDown) {
			this._editable.removeEventListener('pointerdown', this._onPointerDown);
		}
		if (this._onPointerMove) {
			window.removeEventListener('pointermove', this._onPointerMove);
			window.removeEventListener('pointerup', this._onPointerUp!);
			window.removeEventListener('pointercancel', this._onPointerUp!);
		}
		this._editable = null;
		this._onPointerDown = null;
		this._onPointerMove = null;
		this._onPointerUp = null;
	}

	private _handlePointerDown(event: PointerEvent): void {
		if (event.button !== 0) return;
		const handle = findResizeHandleTarget(event.target);
		if (!handle || !this._editable?.contains(handle)) return;
		const corner = handle.getAttribute(MEDIA_EMBED_RESIZE_HANDLE_ATTR) as MediaEmbedResizeCorner | null;
		if (!corner || !MEDIA_EMBED_RESIZE_CORNERS.includes(corner)) return;

		const embed =
			findMediaEmbedModelFromResizeHandle(this.editor as MediaEmbedResizeEditorHost, handle) ??
			findSelectedMediaEmbed(this.editor.model);
		if (!embed || !isMediaEmbedModelElement(embed)) return;

		const widgetDom = findMediaEmbedDomElement(this._editable, handle);
		const startWidthPx = widgetDom?.offsetWidth ?? readMediaEmbedResizeConfig(this.editor).minWidthPx;
		this._drag = {
			embed,
			corner,
			startPointerX: event.clientX,
			startWidthPx,
			modelWidthAtStart:
				typeof embed.getAttribute(MEDIA_EMBED_WIDTH) === 'string'
					? String(embed.getAttribute(MEDIA_EMBED_WIDTH))
					: null,
		};
		handle.setPointerCapture?.(event.pointerId);
		event.preventDefault();
		event.stopPropagation();
	}

	private _handlePointerMove(event: PointerEvent): void {
		const drag = this._drag;
		if (!drag) return;
		const deltaX = event.clientX - drag.startPointerX;
		const signedDelta = drag.corner === 'nw' || drag.corner === 'sw' ? -deltaX : deltaX;
		const nextWidthPx = Math.max(
			readMediaEmbedResizeConfig(this.editor).minWidthPx,
			drag.startWidthPx + signedDelta,
		);
		this.editor.editing.view.change(writer => {
			const viewWidget = findWidgetViewElement(this.editor.editing.mapper, drag.embed);
			const wrapper = findMediaEmbedWrapperViewElement(viewWidget);
			if (!wrapper) return;
			applyPreviewWidth(writer, wrapper, `${Math.round(nextWidthPx)}px`);
		});
		event.preventDefault();
	}

	private _handlePointerUp(event: PointerEvent): void {
		const drag = this._drag;
		if (!drag) return;
		this._drag = null;

		const deltaX = event.clientX - drag.startPointerX;
		const signedDelta = drag.corner === 'nw' || drag.corner === 'sw' ? -deltaX : deltaX;
		const config = readMediaEmbedResizeConfig(this.editor);
		const nextWidthPx = Math.max(config.minWidthPx, drag.startWidthPx + signedDelta);
		const containerWidthPx = measureContainerWidth(this.editor as MediaEmbedResizeEditorHost, drag.embed);
		const finalWidth = formatWidthFromPixels(nextWidthPx, config, containerWidthPx);

		if (signedDelta === 0 || finalWidth === drag.modelWidthAtStart) {
			this._revertPreview(drag.embed, drag.modelWidthAtStart);
			return;
		}

		this.editor.execute(MEDIA_EMBED_RESIZE_COMMAND, { width: finalWidth, embed: drag.embed });
		this._syncResizeHandles();
		event.preventDefault();
	}

	private _handleKeydown(evt: { stop(): void }, event: KeyboardEvent): void {
		if (event.isComposing || this.editor.editing.view.isComposing) return;
		if (this._drag) {
			if (event.key === 'Escape') {
				const embed = this._drag.embed;
				const modelWidth = this._drag.modelWidthAtStart;
				this._drag = null;
				this._revertPreview(embed, modelWidth);
				event.preventDefault();
				evt.stop();
			}
			return;
		}
		if (!event.shiftKey) return;
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		const embed = findSelectedMediaEmbed(this.editor.model);
		if (!embed || !isMediaEmbedModelElement(embed)) return;
		const config = readMediaEmbedResizeConfig(this.editor);
		const containerWidthPx = measureContainerWidth(this.editor as MediaEmbedResizeEditorHost, embed);
		const fallbackPx = measureMediaEmbedWidthPx(
			this.editor as MediaEmbedResizeEditorHost,
			embed,
			config.minWidthPx,
		);
		const current =
			typeof embed.getAttribute(MEDIA_EMBED_WIDTH) === 'string'
				? String(embed.getAttribute(MEDIA_EMBED_WIDTH))
				: null;
		const delta = event.key === 'ArrowRight' ? 1 : -1;
		const next = nudgeWidth(current, delta, config, fallbackPx, containerWidthPx);
		this.editor.execute(MEDIA_EMBED_RESIZE_COMMAND, { width: next, embed });
		event.preventDefault();
		evt.stop();
	}

	private _revertPreview(embed: model.Element, modelWidth: string | null): void {
		this.editor.editing.view.change(writer => {
			const viewWidget = findWidgetViewElement(this.editor.editing.mapper, embed);
			const wrapper = findMediaEmbedWrapperViewElement(viewWidget);
			if (!wrapper) return;
			clearPreviewWidth(writer, wrapper, modelWidth);
		});
	}

	private _syncResizeHandles(): void {
		if (this._drag) return;
		const embed = findSelectedMediaEmbed(this.editor.model);
		if (!embed || !isMediaEmbedModelElement(embed)) {
			if (this._trackedEmbed) this._clearResizeHandles();
			this._trackedEmbed = null;
			return;
		}
		const previousEmbed = this._trackedEmbed;
		this._trackedEmbed = embed;
		const viewDocument = this.editor.editing.view;
		viewDocument.change(writer => {
			const previous =
				previousEmbed && previousEmbed !== embed
					? findWidgetViewElement(this.editor.editing.mapper, previousEmbed)
					: null;
			if (previous) removeCornerHandles(writer, previous);

			const viewWidget = findWidgetViewElement(this.editor.editing.mapper, embed);
			if (!viewWidget) return;
			removeCornerHandles(writer, viewWidget);
			for (const corner of MEDIA_EMBED_RESIZE_CORNERS) {
				writer.append(viewWidget, createCornerHandle(writer, corner));
			}
		});
	}

	private _clearResizeHandles(): void {
		const viewDocument = this.editor.editing.view;
		viewDocument.change(writer => {
			const root = viewDocument.getRoot('main');
			if (!root) return;
			clearHandlesInSubtree(writer, root);
		});
	}
}

function shouldSyncMediaEmbedResizeHandles(payload: model.ChangeDataPayload | undefined): boolean {
	if (!payload || payload.isDocumentReset) return true;
	return payload.changes.some(
		change =>
			('name' in change && change.name === MEDIA_EMBED_MODEL) ||
			('key' in change && change.key === MEDIA_EMBED_WIDTH),
	);
}

function createCornerHandle(writer: view.ViewWriter, corner: MediaEmbedResizeCorner): view.UIElement {
	const handle = writer.createUIElement('span');
	const [vertical, horizontal] = cornerPosition(corner);
	writer.setAttribute(
		handle,
		'class',
		`${MEDIA_EMBED_RESIZE_HANDLE_CLASS} ${MEDIA_EMBED_RESIZE_HANDLE_CLASS}--${corner}`,
	);
	writer.setAttribute(handle, MEDIA_EMBED_RESIZE_HANDLE_ATTR, corner);
	writer.setAttribute(handle, 'title', `Resize media embed (${corner})`);
	writer.setAttribute(
		handle,
		'style',
		[
			'position:absolute',
			`${vertical}:0`,
			`${horizontal}:0`,
			'width:10px',
			'height:10px',
			'border:1px solid #1e88e5',
			'border-radius:2px',
			'background:#fff',
			'box-sizing:border-box',
			'cursor:nwse-resize',
			'pointer-events:auto',
			'z-index:2',
			'transform:translate(-50%, -50%)',
		].join(';'),
	);
	return handle;
}

function cornerPosition(corner: MediaEmbedResizeCorner): [vertical: 'top' | 'bottom', horizontal: 'left' | 'right'] {
	switch (corner) {
		case 'nw':
			return ['top', 'left'];
		case 'ne':
			return ['top', 'right'];
		case 'se':
			return ['bottom', 'right'];
		case 'sw':
			return ['bottom', 'left'];
	}
}

function removeCornerHandles(writer: view.ViewWriter, container: view.ViewElement): void {
	for (const child of [...container.getChildren()]) {
		if (child instanceof view.UIElement && child.getAttribute(MEDIA_EMBED_RESIZE_HANDLE_ATTR)) {
			writer.remove(child);
		}
	}
}

function clearHandlesInSubtree(writer: view.ViewWriter, node: view.ViewElement): void {
	if (widgetContainsResizeHandles(node)) removeCornerHandles(writer, node);
	for (const child of node.getChildren()) {
		if (child instanceof view.ViewElement) clearHandlesInSubtree(writer, child);
	}
}

function findMediaEmbedDomElement(editable: HTMLElement, handle: HTMLElement): HTMLElement | null {
	const widget = handle.closest('[data-editor-clone-widget="true"]');
	if (!(widget instanceof HTMLElement) || !editable.contains(widget)) return null;
	return widget;
}

export { findSelectedMediaEmbed, isMediaEmbedModelElement };
