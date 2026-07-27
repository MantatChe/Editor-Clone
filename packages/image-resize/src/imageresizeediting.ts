// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { ImageEditing, IMAGE_BLOCK, IMAGE_INLINE } from '@editor-clone/image';
import { priorities } from '@editor-clone/utils';
import {
	IMAGE_RESIZE_HANDLE_ATTR,
	IMAGE_RESIZE_HANDLE_CLASS,
	IMAGE_HEIGHT,
	IMAGE_WIDTH,
	RESIZE_CORNERS,
	type ResizeCorner,
} from './constants.js';
import ResizeImageCommand from './imageresizecommand.js';
import { readImageResizeConfig } from './imageresizeconfig.js';
import { applyPreviewWidth, clearPreviewWidth, registerImageWidthDowncast } from './imageresizeconversion.js';
import { registerImageWidthUpcast } from './imageresizeupcast.js';
import { formatWidthFromPixels, nudgeWidth } from './imageresizestyle.js';
import {
	findImgViewElement,
	findImageModelFromResizeHandle,
	findResizeHandleTarget,
	findSelectedImage,
	findWidgetViewElement,
	getEditableElement,
	isImageModelElement,
	isImageResizeAllowed,
	measureContainerWidth,
	measureImageWidthPx,
	type ImageResizeEditorHost,
	widgetContainsResizeHandles,
} from './imageresizeutils.js';

interface ActiveDrag {
	readonly image: model.Element;
	readonly corner: ResizeCorner;
	readonly startPointerX: number;
	readonly startWidthPx: number;
	readonly modelWidthAtStart: string | null;
	readonly startHeightPx: number | null;
	readonly modelHeightAtStart: string | null;
}

/** Registers width schema/conversion, resize command, handles, and drag lifecycle. */
export default class ImageResizeEditing extends Plugin {
	static override readonly pluginName = 'ImageResizeEditing';
	static override readonly requires = [ImageEditing];

	private _drag: ActiveDrag | null = null;
	private _trackedImage: model.Element | null = null;
	private _editable: HTMLElement | null = null;
	private _onPointerDown: ((event: PointerEvent) => void) | null = null;
	private _onPointerMove: ((event: PointerEvent) => void) | null = null;
	private _onPointerUp: ((event: PointerEvent) => void) | null = null;
	private _onKeyDown: ((event: KeyboardEvent) => void) | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			image: {
				resize: {
					unit: 'px',
					stepPx: 5,
					stepPercent: 1,
					minWidthPx: 20,
					minWidthPercent: 2,
					defaultInsertedWidth: '50%',
					restrictToContainer: false,
					maxWidthPx: null,
				},
			},
		});

		const schema = editor.model.schema;
		for (const name of [IMAGE_BLOCK, IMAGE_INLINE] as const) {
			if (schema.isRegistered(name)) {
				schema.extend(name, { allowAttributes: IMAGE_WIDTH });
				schema.extend(name, { allowAttributes: IMAGE_HEIGHT });
			}
		}

		registerImageWidthUpcast(editor);
		registerImageWidthDowncast(editor.conversion.dataDowncast, editor.conversion.editingDowncast);

		editor.addCommand('resizeImage', new ResizeImageCommand());
		const resizeCommand = editor.commands.get('resizeImage');
		if (resizeCommand) {
			this.listenTo(resizeCommand, 'change:isEnabled', () => this._syncResizeHandles());
		}

		this.listenTo(editor.model.selection, 'change:range', () => this._syncResizeHandles());
		this.listenTo(editor.model, 'change:data', (_info, ...args) => {
			if (shouldSyncImageResizeHandles(args[0] as model.ChangeDataPayload | undefined)) {
				this._syncResizeHandles();
			}
		});
		this.listenTo(editor.editing.view, 'before:forceRender', () => this._syncResizeHandles());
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
		const editable = getEditableElement(this.editor as ImageResizeEditorHost);
		if (!editable) return;
		this._editable = editable;
		this._onPointerDown = event => this._handlePointerDown(event);
		this._onPointerMove = event => this._handlePointerMove(event);
		this._onPointerUp = event => this._handlePointerUp(event);
		this._onKeyDown = event => this._handleGlobalKeydown(event);
		editable.addEventListener('pointerdown', this._onPointerDown);
		window.addEventListener('pointermove', this._onPointerMove);
		window.addEventListener('pointerup', this._onPointerUp);
		window.addEventListener('pointercancel', this._onPointerUp);
		window.addEventListener('keydown', this._onKeyDown, true);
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
		if (this._onKeyDown) window.removeEventListener('keydown', this._onKeyDown, true);
		this._editable = null;
		this._onPointerDown = null;
		this._onPointerMove = null;
		this._onPointerUp = null;
		this._onKeyDown = null;
	}

	private _handlePointerDown(event: PointerEvent): void {
		if (event.button !== 0) return;
		const handle = findResizeHandleTarget(event.target);
		if (!handle || !this._editable?.contains(handle)) return;
		const corner = handle.getAttribute(IMAGE_RESIZE_HANDLE_ATTR) as ResizeCorner | null;
		if (!corner || !RESIZE_CORNERS.includes(corner)) return;

		const image =
			findImageModelFromResizeHandle(this.editor as ImageResizeEditorHost, handle) ??
			findSelectedImage(this.editor.model);
		if (!this._isResizeCommandEnabled() || !image || !isImageResizeAllowed(image)) return;

		const imgDom = findImgDomElement(this._editable, handle);
		const startWidthPx = imgDom?.offsetWidth ?? 100;
		const startHeightPx = imgDom?.offsetHeight && imgDom.offsetHeight > 0 ? imgDom.offsetHeight : null;
		this._drag = {
			image,
			corner,
			startPointerX: event.clientX,
			startWidthPx,
			modelWidthAtStart:
				typeof image.getAttribute(IMAGE_WIDTH) === 'string' ? String(image.getAttribute(IMAGE_WIDTH)) : null,
			startHeightPx,
			modelHeightAtStart:
				typeof image.getAttribute(IMAGE_HEIGHT) === 'string' ? String(image.getAttribute(IMAGE_HEIGHT)) : null,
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
		const config = readImageResizeConfig(this.editor);
		const containerWidthPx = measureContainerWidth(this.editor as ImageResizeEditorHost, drag.image);
		const nextWidthPx = constrainImageWidthPx(drag.startWidthPx + signedDelta, config, containerWidthPx);
		const nextHeightPx = calculateProportionalHeightPx(drag, nextWidthPx);
		const previewWidth = formatWidthFromPixels(nextWidthPx, config, containerWidthPx);
		const viewDocument = this.editor.editing.view;
		viewDocument.change(writer => {
			const viewWidget = findWidgetViewElement(this.editor.editing.mapper, drag.image);
			const img = findImgViewElement(viewWidget);
			if (!img) return;
			applyPreviewWidth(writer, img, previewWidth, formatHeightCss(nextHeightPx));
		});
		event.preventDefault();
	}

	private _handlePointerUp(event: PointerEvent): void {
		const drag = this._drag;
		if (!drag) return;
		this._drag = null;

		const deltaX = event.clientX - drag.startPointerX;
		const signedDelta = drag.corner === 'nw' || drag.corner === 'sw' ? -deltaX : deltaX;
		const containerWidthPx = measureContainerWidth(this.editor as ImageResizeEditorHost, drag.image);
		const config = readImageResizeConfig(this.editor);
		const nextWidthPx = constrainImageWidthPx(drag.startWidthPx + signedDelta, config, containerWidthPx);
		const finalWidth = formatWidthFromPixels(nextWidthPx, config, containerWidthPx);
		const finalHeight = formatHeightCss(calculateProportionalHeightPx(drag, nextWidthPx));

		if (
			signedDelta === 0 ||
			(finalWidth === drag.modelWidthAtStart && (finalHeight ?? drag.modelHeightAtStart) === drag.modelHeightAtStart)
		) {
			this._revertPreview(drag.image, drag.modelWidthAtStart, drag.modelHeightAtStart);
			return;
		}

		this.editor.execute('resizeImage', { width: finalWidth, height: finalHeight ?? undefined, image: drag.image });
		this._syncResizeHandles();
		event.preventDefault();
	}

	private _handleKeydown(evt: { stop(): void }, event: KeyboardEvent): void {
		if (event.isComposing || this.editor.editing.view.isComposing) return;
		if (this._drag) {
			if (event.key === 'Escape') {
				this._cancelActiveDrag(event);
				evt.stop();
			}
			return;
		}
		if (!event.shiftKey) return;
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		const image = findSelectedImage(this.editor.model);
		if (!this._isResizeCommandEnabled() || !image || !isImageResizeAllowed(image)) return;
		const config = readImageResizeConfig(this.editor);
		const containerWidthPx = measureContainerWidth(this.editor as ImageResizeEditorHost, image);
		const fallbackPx = measureImageWidthPx(this.editor as ImageResizeEditorHost, image, config.minWidthPx);
		const current =
			typeof image.getAttribute(IMAGE_WIDTH) === 'string' ? String(image.getAttribute(IMAGE_WIDTH)) : null;
		const delta = event.key === 'ArrowRight' ? 1 : -1;
		const next = nudgeWidth(current, delta, config, fallbackPx, containerWidthPx);
		this.editor.execute('resizeImage', { width: next, image });
		event.preventDefault();
		evt.stop();
	}

	private _handleGlobalKeydown(event: KeyboardEvent): void {
		if (event.isComposing || this.editor.editing.view.isComposing || event.key !== 'Escape' || !this._drag) return;
		this._cancelActiveDrag(event);
	}

	private _cancelActiveDrag(event?: KeyboardEvent): void {
		const drag = this._drag;
		if (!drag) return;
		this._drag = null;
		this._revertPreview(drag.image, drag.modelWidthAtStart, drag.modelHeightAtStart);
		event?.preventDefault();
		event?.stopPropagation();
	}

	private _revertPreview(image: model.Element, modelWidth: string | null, modelHeight: string | null = null): void {
		this.editor.editing.view.change(writer => {
			const viewWidget = findWidgetViewElement(this.editor.editing.mapper, image);
			const img = findImgViewElement(viewWidget);
			if (!img) return;
			clearPreviewWidth(writer, img, modelWidth, modelHeight);
		});
	}

	private _syncResizeHandles(): void {
		if (this._drag) return;
		const image = findSelectedImage(this.editor.model);
		if (!this._isResizeCommandEnabled() || !image || !isImageResizeAllowed(image)) {
			if (this._trackedImage) this._clearResizeHandles();
			this._trackedImage = null;
			return;
		}
		const previousImage = this._trackedImage;
		this._trackedImage = image;
		const viewDocument = this.editor.editing.view;
		viewDocument.change(writer => {
			const previous =
				previousImage && previousImage !== image
					? findWidgetViewElement(this.editor.editing.mapper, previousImage)
					: null;
			if (previous) removeCornerHandles(writer, previous);

			const viewWidget = findWidgetViewElement(this.editor.editing.mapper, image);
			if (!viewWidget) return;
			removeCornerHandles(writer, viewWidget);
			for (const corner of RESIZE_CORNERS) {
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

	private _isResizeCommandEnabled(): boolean {
		return this.editor.commands.get('resizeImage')?.isEnabled !== false;
	}
}

function shouldSyncImageResizeHandles(payload: model.ChangeDataPayload | undefined): boolean {
	if (!payload || payload.isDocumentReset) return true;
	return payload.changes.some(
		change =>
			('name' in change && (change.name === IMAGE_BLOCK || change.name === IMAGE_INLINE)) ||
			('key' in change && (change.key === IMAGE_WIDTH || change.key === IMAGE_HEIGHT)),
	);
}

function calculateProportionalHeightPx(drag: ActiveDrag, nextWidthPx: number): number | null {
	if (!drag.modelHeightAtStart || !drag.startHeightPx || drag.startHeightPx <= 0 || drag.startWidthPx <= 0) {
		return null;
	}
	return Math.max(1, Math.round((nextWidthPx / drag.startWidthPx) * drag.startHeightPx));
}

function formatHeightCss(heightPx: number | null): string | null {
	return heightPx === null ? null : `${heightPx}px`;
}

function constrainImageWidthPx(
	widthPx: number,
	config: ReturnType<typeof readImageResizeConfig>,
	containerWidthPx: number,
): number {
	let maximum = Number.POSITIVE_INFINITY;
	if (config.restrictToContainer && containerWidthPx > 0) maximum = containerWidthPx;
	if (config.maxWidthPx !== null) maximum = Math.min(maximum, config.maxWidthPx);
	return Math.min(maximum, Math.max(config.minWidthPx, widthPx));
}

function createCornerHandle(writer: view.ViewWriter, corner: ResizeCorner): view.UIElement {
	const handle = writer.createUIElement('span');
	const [vertical, horizontal] = cornerPosition(corner);
	writer.setAttribute(handle, 'class', `${IMAGE_RESIZE_HANDLE_CLASS} ${IMAGE_RESIZE_HANDLE_CLASS}--${corner}`);
	writer.setAttribute(handle, IMAGE_RESIZE_HANDLE_ATTR, corner);
	writer.setAttribute(handle, 'role', 'button');
	writer.setAttribute(handle, 'tabindex', '0');
	writer.setAttribute(handle, 'aria-label', `Resize image ${cornerLabel(corner)} handle`);
	writer.setAttribute(handle, 'title', `Resize image (${corner})`);
	writer.setAttribute(
		handle,
		'style',
		[
			'position:absolute',
			'display:block',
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

function cornerLabel(corner: ResizeCorner): string {
	switch (corner) {
		case 'nw':
			return 'top left';
		case 'ne':
			return 'top right';
		case 'se':
			return 'bottom right';
		case 'sw':
			return 'bottom left';
	}
}

function cornerPosition(corner: ResizeCorner): [vertical: 'top' | 'bottom', horizontal: 'left' | 'right'] {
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
		if (child instanceof view.UIElement && child.getAttribute(IMAGE_RESIZE_HANDLE_ATTR)) {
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

function findImgDomElement(editable: HTMLElement, handle: HTMLElement): HTMLImageElement | null {
	const widget = handle.closest('[data-editor-clone-widget="true"]');
	if (!(widget instanceof HTMLElement) || !editable.contains(widget)) return null;
	const img = widget.querySelector('img');
	return img instanceof HTMLImageElement ? img : null;
}

export { findSelectedImage, isImageModelElement };
