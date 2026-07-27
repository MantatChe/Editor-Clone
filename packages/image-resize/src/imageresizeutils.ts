// SPDX-License-Identifier: MIT

import { model, view } from '@editor-clone/engine';
import { IMAGE_BLOCK, IMAGE_INLINE, IMAGE_UPLOAD_STATUS } from '@editor-clone/image';
import { isWidgetViewElement } from '@editor-clone/widget';
import { IMAGE_RESIZE_HANDLE_ATTR } from './constants.js';

export function isImageModelElement(element: model.Element): boolean {
	return element.name === IMAGE_BLOCK || element.name === IMAGE_INLINE;
}

export function findSelectedImage(document: model.Document): model.Element | null {
	const selection = document.selection;
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && isImageModelElement(selected)) return selected;

	const position = selection.getFirstPosition();
	if (!position) return null;
	try {
		if (position.parent instanceof model.Element && isImageModelElement(position.parent)) {
			return position.parent;
		}
		const nodeAfter = position.nodeAfter;
		if (nodeAfter instanceof model.Element && isImageModelElement(nodeAfter)) return nodeAfter;
		const nodeBefore = position.nodeBefore;
		if (nodeBefore instanceof model.Element && isImageModelElement(nodeBefore)) return nodeBefore;
	} catch {
		return null;
	}
	return null;
}

export function isImageResizeAllowed(image: model.Element): boolean {
	return image.getAttribute(IMAGE_UPLOAD_STATUS) !== 'uploading';
}

export function findWidgetViewElement(
	mapper: { toViewElement(item: model.Element): view.ViewElement | null | undefined },
	image: model.Element,
): view.ViewElement | null {
	return mapper.toViewElement(image) ?? null;
}

export function findImgViewElement(container: view.ViewElement | null): view.ViewElement | null {
	if (!container) return null;
	if (container.name === 'img') return container;
	for (const child of container.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === 'img') return child;
		const nested = findImgViewElement(child);
		if (nested) return nested;
	}
	return null;
}

export function findResizeHandleTarget(eventTarget: EventTarget | null): HTMLElement | null {
	if (!(eventTarget instanceof Element)) return null;
	const handle = eventTarget.closest(`[${IMAGE_RESIZE_HANDLE_ATTR}]`);
	return handle instanceof HTMLElement ? handle : null;
}

export function isResizeHandleViewElement(element: view.ViewElement): boolean {
	return element.getAttribute(IMAGE_RESIZE_HANDLE_ATTR) !== undefined;
}

export function widgetContainsResizeHandles(container: view.ViewElement): boolean {
	for (const child of container.getChildren()) {
		if (child instanceof view.UIElement && isResizeHandleViewElement(child)) return true;
	}
	return false;
}

export function isMappedImageWidget(element: view.ViewElement): boolean {
	return (
		isWidgetViewElement(element) &&
		(element.name === 'figure' || element.getAttribute('class')?.includes('editor-image-inline') === true)
	);
}

/** Minimal host shape for reading the mounted editable element from editor UI. */
export interface EditableElementHost {
	readonly ui?: {
		readonly view?: {
			readonly editableView?: { readonly element?: unknown };
		};
	};
}

/** Editor surface used for mapper → DOM resolution during resize measurement. */
export interface ImageResizeEditorHost extends EditableElementHost {
	readonly editing: {
		readonly mapper: {
			toViewElement(item: model.Element): view.ViewElement | null | undefined;
			toModelElement(viewElement: view.ViewElement): model.Element | undefined;
		};
		readonly view: unknown;
	};
}

function readDomConverter(view: unknown): view.DomConverter | null {
	const renderer = (
		view as { _getRenderer?: () => { readonly domConverter: view.DomConverter } | null }
	)._getRenderer?.();
	return renderer?.domConverter ?? null;
}

export function getEditableElement(editor: EditableElementHost): HTMLElement | null {
	const element = editor.ui?.view?.editableView?.element;
	return element instanceof HTMLElement ? element : null;
}

export function findImageModelFromResizeHandle(
	editor: ImageResizeEditorHost,
	handle: HTMLElement,
): model.Element | null {
	const widget = handle.closest('[data-editor-clone-widget="true"]');
	if (!(widget instanceof HTMLElement)) return null;
	const domConverter = readDomConverter(editor.editing.view);
	if (!domConverter) return null;
	const viewNode = domConverter.domToView(widget);
	if (!(viewNode instanceof view.ViewElement)) return null;
	const modelEl = editor.editing.mapper.toModelElement(viewNode);
	if (!(modelEl instanceof model.Element) || !isImageModelElement(modelEl)) return null;
	return modelEl;
}

export function findImageWidgetDom(editor: ImageResizeEditorHost, image: model.Element): HTMLElement | null {
	const viewWidget = findWidgetViewElement(editor.editing.mapper, image);
	if (!viewWidget) return null;
	const domConverter = readDomConverter(editor.editing.view);
	if (!domConverter) return null;
	const dom = domConverter.viewToDom(viewWidget);
	return dom instanceof HTMLElement ? dom : null;
}

export function findImageDomForModel(editor: ImageResizeEditorHost, image: model.Element): HTMLImageElement | null {
	const widgetDom = findImageWidgetDom(editor, image);
	if (!widgetDom) return null;
	const img = widgetDom.querySelector('img');
	return img instanceof HTMLImageElement ? img : null;
}

export function measureImageWidthPx(editor: ImageResizeEditorHost, image: model.Element, fallback: number): number {
	return findImageDomForModel(editor, image)?.offsetWidth ?? fallback;
}

export function measureContainerWidth(editor: ImageResizeEditorHost, image: model.Element, fallback = 600): number {
	const widgetDom = findImageWidgetDom(editor, image);
	if (!widgetDom) return fallback;
	const cell = widgetDom.closest('td, th');
	if (cell instanceof HTMLElement && cell.clientWidth > 0) return cell.clientWidth;
	const editable = getEditableElement(editor);
	if (editable && editable.clientWidth > 0) return editable.clientWidth;
	const parent = widgetDom.parentElement;
	if (parent && parent.clientWidth > 0) return parent.clientWidth;
	const imgWidth = findImageDomForModel(editor, image)?.offsetWidth ?? 0;
	return imgWidth > 0 ? imgWidth : fallback;
}

export function countViewResizeHandles(
	mapper: { toViewElement(item: model.Element): view.ViewElement | null | undefined },
	image: model.Element,
): number {
	const widget = findWidgetViewElement(mapper, image);
	if (!widget) return 0;
	let count = 0;
	for (const child of widget.getChildren()) {
		if (child instanceof view.UIElement && isResizeHandleViewElement(child)) count++;
	}
	return count;
}
