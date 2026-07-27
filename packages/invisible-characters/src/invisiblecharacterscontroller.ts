// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { resolveClassicEditableHost } from './classiceditablehost.js';
import {
	INVISIBLE_CHARACTERS_LAYER_CLASS,
	INVISIBLE_CHARACTERS_MARKER_CLASS,
	INVISIBLE_CHARACTERS_ROOT_CLASS,
} from './constants.js';
import { collectInvisibleCharacterMarkers, type InvisibleCharacterMarkerDescriptor } from './markerdetection.js';

interface LayerHostState {
	readonly element: HTMLElement;
	readonly previousPosition: string;
}

interface MarkerPoint {
	readonly left: number;
	readonly top: number;
	readonly virtual: boolean;
}

/** Tracks invisible-character visibility and renders non-serializing overlay markers. */
export default class InvisibleCharactersController {
	private _isVisible = false;
	private _layer: HTMLElement | null = null;
	private _layerHostState: LayerHostState | null = null;
	private _refreshScheduled = false;
	private _window: Window | null = null;
	private _host: HTMLElement | null = null;
	private readonly _scheduleRefreshBound = (): void => this.scheduleRefresh();

	constructor(private readonly _editor: Editor) {}

	get isVisible(): boolean {
		return this._isVisible;
	}

	toggle(): void {
		this.setVisible(!this._isVisible);
	}

	setVisible(isVisible: boolean): void {
		if (this._isVisible === isVisible) return;
		this._isVisible = isVisible;
		this._syncRootClass();
		if (this._isVisible) this.refresh();
		else this._removeLayer();
	}

	scheduleRefresh(): void {
		if (!this._isVisible || this._refreshScheduled) return;
		this._refreshScheduled = true;
		queueMicrotask(() => {
			this._refreshScheduled = false;
			this.refresh();
		});
	}

	refresh(): void {
		if (!this._isVisible) return;
		const host = resolveClassicEditableHost(this._editor)?.editableElement;
		if (!host) {
			this._removeLayer();
			return;
		}

		const layer = this._ensureLayer(host);
		this._syncLayerBounds(host, layer);
		this._renderMarkers(host, layer);
	}

	destroy(): void {
		this._isVisible = false;
		this._syncRootClass();
		this._removeLayer();
	}

	private _syncRootClass(): void {
		const viewDocument = this._editor.editing.view;
		viewDocument.change(writer => {
			const root = viewDocument.getRoot('main');
			if (!root) return;
			const current = root.getAttribute('class') ?? '';
			const classes = new Set(current.split(/\s+/).filter(Boolean));
			if (this._isVisible) classes.add(INVISIBLE_CHARACTERS_ROOT_CLASS);
			else classes.delete(INVISIBLE_CHARACTERS_ROOT_CLASS);
			const next = [...classes].join(' ');
			if (next) writer.setAttribute(root, 'class', next);
			else writer.removeAttribute(root, 'class');
		});

		const host = resolveClassicEditableHost(this._editor);
		host?.editableElement.classList.toggle(INVISIBLE_CHARACTERS_ROOT_CLASS, this._isVisible);
	}

	private _ensureLayer(host: HTMLElement): HTMLElement {
		const container = host.parentElement ?? host;
		if (this._layer?.isConnected && this._layer.parentElement === container) {
			return this._layer;
		}
		this._removeLayer();
		this._prepareLayerHost(container);

		const layer = host.ownerDocument.createElement('div');
		layer.className = INVISIBLE_CHARACTERS_LAYER_CLASS;
		layer.setAttribute('aria-hidden', 'true');
		layer.setAttribute('contenteditable', 'false');
		container.append(layer);
		this._layer = layer;
		this._listenToWindow(host.ownerDocument.defaultView);
		this._listenToHostScroll(host);
		return layer;
	}

	private _prepareLayerHost(container: HTMLElement): void {
		if (this._layerHostState?.element === container) return;
		const view = container.ownerDocument.defaultView;
		const position = view?.getComputedStyle(container).position ?? container.style.position;
		if (position !== 'static' && position !== '') {
			this._layerHostState = null;
			return;
		}
		this._layerHostState = { element: container, previousPosition: container.style.position };
		container.style.position = 'relative';
	}

	private _listenToWindow(win: Window | null): void {
		if (this._window === win) return;
		this._window?.removeEventListener('resize', this._scheduleRefreshBound);
		this._window = win;
		this._window?.addEventListener('resize', this._scheduleRefreshBound, { passive: true });
	}

	private _listenToHostScroll(host: HTMLElement): void {
		if (this._host === host) return;
		this._host?.removeEventListener('scroll', this._scheduleRefreshBound);
		this._host = host;
		this._host.addEventListener('scroll', this._scheduleRefreshBound, { passive: true });
	}

	private _syncLayerBounds(host: HTMLElement, layer: HTMLElement): void {
		const container = layer.parentElement;
		if (!container || container === host) {
			layer.style.left = '0px';
			layer.style.top = '0px';
			layer.style.width = `${Math.max(host.scrollWidth, host.clientWidth)}px`;
			layer.style.height = `${Math.max(host.scrollHeight, host.clientHeight)}px`;
			return;
		}

		const hostRect = host.getBoundingClientRect();
		const containerRect = container.getBoundingClientRect();
		layer.style.left = `${hostRect.left - containerRect.left + container.scrollLeft}px`;
		layer.style.top = `${hostRect.top - containerRect.top + container.scrollTop}px`;
		layer.style.width = `${Math.max(host.scrollWidth, hostRect.width)}px`;
		layer.style.height = `${Math.max(host.scrollHeight, hostRect.height)}px`;
	}

	private _renderMarkers(host: HTMLElement, layer: HTMLElement): void {
		const markers = collectInvisibleCharacterMarkers(host);
		layer.replaceChildren(...markers.map(marker => this._createMarkerElement(host, marker)));
	}

	private _createMarkerElement(host: HTMLElement, marker: InvisibleCharacterMarkerDescriptor): HTMLElement {
		const element = host.ownerDocument.createElement('span');
		element.className = `${INVISIBLE_CHARACTERS_MARKER_CLASS} ${INVISIBLE_CHARACTERS_MARKER_CLASS}--${marker.kind}`;
		element.textContent = marker.symbol;
		element.dataset.kind = marker.kind;
		element.dataset.label = marker.label;
		element.title = marker.label;
		element.setAttribute('aria-hidden', 'true');
		const point = measureMarkerPoint(host, marker);
		element.style.left = `${Math.max(0, point.left)}px`;
		element.style.top = `${Math.max(0, point.top)}px`;
		if (point.virtual) element.classList.add('is-virtual');
		return element;
	}

	private _removeLayer(): void {
		this._layer?.remove();
		this._layer = null;
		this._window?.removeEventListener('resize', this._scheduleRefreshBound);
		this._window = null;
		this._host?.removeEventListener('scroll', this._scheduleRefreshBound);
		this._host = null;
		if (this._layerHostState) {
			this._layerHostState.element.style.position = this._layerHostState.previousPosition;
			this._layerHostState = null;
		}
	}
}

function measureMarkerPoint(host: HTMLElement, marker: InvisibleCharacterMarkerDescriptor): MarkerPoint {
	const hostRect = host.getBoundingClientRect();
	const rect = getMarkerRect(marker) ?? getParentElementRect(marker.node);
	if (!rect) return { left: 0, top: 0, virtual: true };
	const hasRealGeometry = rect.width > 0 || rect.height > 0 || rect.left !== 0 || rect.top !== 0;
	const left =
		rect.left - hostRect.left + host.scrollLeft + (marker.kind === 'paragraphEnd' ? rect.width : rect.width / 2);
	const top = rect.top - hostRect.top + host.scrollTop;
	return { left, top, virtual: !hasRealGeometry };
}

function getMarkerRect(marker: InvisibleCharacterMarkerDescriptor): DOMRect | null {
	const doc = marker.node.ownerDocument;
	if (!doc) return null;
	const range = doc.createRange();
	try {
		if (marker.node.nodeType === Node.TEXT_NODE && marker.offset !== null) {
			range.setStart(marker.node, marker.offset);
			range.setEnd(marker.node, marker.offset + 1);
			return firstRect(range) ?? collapsedTextRect(range, marker.node, marker.offset);
		}
		if (marker.kind === 'paragraphEnd' && marker.node instanceof Element) {
			range.selectNodeContents(marker.node);
			range.collapse(false);
			return firstRect(range) ?? marker.node.getBoundingClientRect();
		}
		if (marker.node instanceof Element) {
			range.selectNode(marker.node);
			return firstRect(range) ?? marker.node.getBoundingClientRect();
		}
		return null;
	} finally {
		range.detach();
	}
}

function collapsedTextRect(range: Range, node: Node, offset: number): DOMRect | null {
	try {
		range.setStart(node, offset);
		range.collapse(true);
		return firstRect(range) ?? range.getBoundingClientRect();
	} catch {
		return null;
	}
}

function firstRect(range: Range): DOMRect | null {
	const rects = Array.from(range.getClientRects());
	return rects[0] ?? range.getBoundingClientRect() ?? null;
}

function getParentElementRect(node: Node): DOMRect | null {
	const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
	return element?.getBoundingClientRect() ?? null;
}
