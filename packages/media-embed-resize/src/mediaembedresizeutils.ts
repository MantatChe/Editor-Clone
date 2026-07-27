// SPDX-License-Identifier: MIT

import { model, view } from '@editor-clone/engine';
import { MEDIA_EMBED_MODEL } from '@editor-clone/media-embed';
import { MEDIA_EMBED_RESIZE_HANDLE_ATTR } from './constants.js';

export function isMediaEmbedModelElement(element: model.Element): boolean {
	return element.name === MEDIA_EMBED_MODEL;
}

export function findSelectedMediaEmbed(document: model.Document): model.Element | null {
	const selection = document.selection;
	const selected = selection.getSelectedElement();
	if (selected instanceof model.Element && isMediaEmbedModelElement(selected)) return selected;

	const position = selection.getFirstPosition();
	if (!position) return null;
	if (position.parent instanceof model.Element && isMediaEmbedModelElement(position.parent)) {
		return position.parent;
	}
	const nodeAfter = position.nodeAfter;
	if (nodeAfter instanceof model.Element && isMediaEmbedModelElement(nodeAfter)) return nodeAfter;
	const nodeBefore = position.nodeBefore;
	if (nodeBefore instanceof model.Element && isMediaEmbedModelElement(nodeBefore)) return nodeBefore;
	return null;
}

export function findWidgetViewElement(
	mapper: { toViewElement(item: model.Element): view.ViewElement | null | undefined },
	embed: model.Element,
): view.ViewElement | null {
	return mapper.toViewElement(embed) ?? null;
}

export function findMediaEmbedWrapperViewElement(container: view.ViewElement | null): view.ViewElement | null {
	if (!container) return null;
	if (container.name === 'div' && (container.getAttribute('class') ?? '').split(/\s+/).includes('media-embed')) {
		return container;
	}
	for (const child of container.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		const nested = findMediaEmbedWrapperViewElement(child);
		if (nested) return nested;
	}
	return null;
}

export function findDescendantViewElement(root: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of root.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === name) return child;
		const nested = findDescendantViewElement(child, name);
		if (nested) return nested;
	}
	return null;
}

export function findResizeHandleTarget(eventTarget: EventTarget | null): HTMLElement | null {
	if (!(eventTarget instanceof Element)) return null;
	const handle = eventTarget.closest(`[${MEDIA_EMBED_RESIZE_HANDLE_ATTR}]`);
	return handle instanceof HTMLElement ? handle : null;
}

export function isResizeHandleViewElement(element: view.ViewElement): boolean {
	return element.getAttribute(MEDIA_EMBED_RESIZE_HANDLE_ATTR) !== undefined;
}

export function widgetContainsResizeHandles(container: view.ViewElement): boolean {
	for (const child of container.getChildren()) {
		if (child instanceof view.UIElement && isResizeHandleViewElement(child)) return true;
	}
	return false;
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
export interface MediaEmbedResizeEditorHost extends EditableElementHost {
	readonly editing: {
		readonly mapper: {
			toViewElement(item: model.Element): view.ViewElement | null | undefined;
			toModelElement(viewElement: view.ViewElement): model.Element | undefined;
		};
		readonly view: unknown;
	};
}

function readDomConverter(viewDocument: unknown): view.DomConverter | null {
	const renderer = (
		viewDocument as { _getRenderer?: () => { readonly domConverter: view.DomConverter } | null }
	)._getRenderer?.();
	return renderer?.domConverter ?? null;
}

export function getEditableElement(editor: EditableElementHost): HTMLElement | null {
	const element = editor.ui?.view?.editableView?.element;
	return element instanceof HTMLElement ? element : null;
}

export function findMediaEmbedModelFromResizeHandle(
	editor: MediaEmbedResizeEditorHost,
	handle: HTMLElement,
): model.Element | null {
	const widget = handle.closest('[data-editor-clone-widget="true"]');
	if (!(widget instanceof HTMLElement)) return null;
	const domConverter = readDomConverter(editor.editing.view);
	if (!domConverter) return null;
	const viewNode = domConverter.domToView(widget);
	if (!(viewNode instanceof view.ViewElement)) return null;
	const modelEl = editor.editing.mapper.toModelElement(viewNode);
	if (!(modelEl instanceof model.Element) || !isMediaEmbedModelElement(modelEl)) return null;
	return modelEl;
}

export function findMediaEmbedWidgetDom(editor: MediaEmbedResizeEditorHost, embed: model.Element): HTMLElement | null {
	const viewWidget = findWidgetViewElement(editor.editing.mapper, embed);
	if (!viewWidget) return null;
	const domConverter = readDomConverter(editor.editing.view);
	if (!domConverter) return null;
	const dom = domConverter.viewToDom(viewWidget);
	return dom instanceof HTMLElement ? dom : null;
}

export function measureMediaEmbedWidthPx(
	editor: MediaEmbedResizeEditorHost,
	embed: model.Element,
	fallback: number,
): number {
	return findMediaEmbedWidgetDom(editor, embed)?.offsetWidth ?? fallback;
}

export function measureContainerWidth(
	editor: MediaEmbedResizeEditorHost,
	embed: model.Element,
	fallback = 600,
): number {
	const widgetDom = findMediaEmbedWidgetDom(editor, embed);
	if (!widgetDom) return fallback;
	const cell = widgetDom.closest('td, th');
	if (cell instanceof HTMLElement && cell.clientWidth > 0) return cell.clientWidth;
	const editable = getEditableElement(editor);
	if (editable && editable.clientWidth > 0) return editable.clientWidth;
	const parent = widgetDom.parentElement;
	if (parent && parent.clientWidth > 0) return parent.clientWidth;
	return widgetDom.offsetWidth > 0 ? widgetDom.offsetWidth : fallback;
}

export function countViewResizeHandles(
	mapper: { toViewElement(item: model.Element): view.ViewElement | null | undefined },
	embed: model.Element,
): number {
	const widget = findWidgetViewElement(mapper, embed);
	if (!widget) return 0;
	let count = 0;
	for (const child of widget.getChildren()) {
		if (child instanceof view.UIElement && isResizeHandleViewElement(child)) count++;
	}
	return count;
}
