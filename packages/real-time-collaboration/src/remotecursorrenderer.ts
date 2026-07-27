// SPDX-License-Identifier: MIT

import type { AwarenessState } from '@editor-clone/collaboration-core';
import type { RemoteCursorRect, RemoteCursorRendererOptions } from './types.js';

const DEFAULT_CURSOR_CLASS = 'editor-remote-cursor';
const DEFAULT_LABEL_CLASS = 'editor-remote-cursor__label';
const DEFAULT_SELECTION_CLASS = 'editor-remote-selection';
const DEFAULT_MARKER_ATTRIBUTE = 'data-editor-remote-client-id';
const DEFAULT_COLOR = '#1a73e8';

export class RemoteCursorRenderer {
	private readonly _container: HTMLElement;
	private readonly _resolveCursorRect: RemoteCursorRendererOptions['resolveCursorRect'];
	private readonly _className: string;
	private readonly _labelClassName: string;
	private readonly _selectionClassName: string;
	private readonly _markerAttribute: string;
	private readonly _markers = new Map<string, HTMLElement>();

	constructor(options: RemoteCursorRendererOptions) {
		this._container = options.container;
		this._resolveCursorRect = options.resolveCursorRect;
		this._className = options.className ?? DEFAULT_CURSOR_CLASS;
		this._labelClassName = options.labelClassName ?? DEFAULT_LABEL_CLASS;
		this._selectionClassName = options.selectionClassName ?? DEFAULT_SELECTION_CLASS;
		this._markerAttribute = options.markerAttribute ?? DEFAULT_MARKER_ATTRIBUTE;
		ensureOverlayContainer(this._container);
	}

	render(states: readonly AwarenessState[]): void {
		const live = new Set<string>();
		for (const state of states) {
			if (!state.cursor) continue;
			const rect = this._resolveCursorRect(state);
			if (!rect) continue;
			live.add(state.clientId);
			this._renderMarker(state, normalizeRect(rect));
		}
		for (const [clientId, marker] of this._markers) {
			if (!live.has(clientId)) {
				marker.remove();
				this._markers.delete(clientId);
			}
		}
	}

	clear(): void {
		for (const marker of this._markers.values()) marker.remove();
		this._markers.clear();
	}

	destroy(): void {
		this.clear();
	}

	private _renderMarker(state: AwarenessState, rect: Required<RemoteCursorRect>): void {
		const marker = this._markers.get(state.clientId) ?? this._createMarker(state.clientId);
		const color = state.user.color ?? DEFAULT_COLOR;
		marker.style.left = `${rect.left}px`;
		marker.style.top = `${rect.top}px`;
		marker.style.height = `${Math.max(12, rect.height)}px`;
		marker.style.borderColor = color;
		marker.style.color = color;
		marker.dataset.userName = state.user.name ?? state.user.id;
		const label = marker.querySelector<HTMLElement>(`.${this._labelClassName}`);
		if (label) {
			label.textContent = state.user.name ?? state.user.id;
			label.style.backgroundColor = color;
		}
	}

	private _createMarker(clientId: string): HTMLElement {
		const marker = document.createElement('span');
		marker.className = this._className;
		marker.setAttribute(this._markerAttribute, clientId);
		marker.style.position = 'absolute';
		marker.style.display = 'block';
		marker.style.width = '0';
		marker.style.borderLeft = '2px solid currentColor';
		marker.style.pointerEvents = 'none';
		marker.style.zIndex = '20';

		const label = document.createElement('span');
		label.className = this._labelClassName;
		label.style.position = 'absolute';
		label.style.left = '0';
		label.style.top = '-1.4em';
		label.style.padding = '1px 4px';
		label.style.borderRadius = '4px';
		label.style.color = '#fff';
		label.style.font = '11px/1.3 sans-serif';
		label.style.whiteSpace = 'nowrap';
		marker.append(label);

		const selection = document.createElement('span');
		selection.className = this._selectionClassName;
		selection.hidden = true;
		marker.append(selection);

		this._container.append(marker);
		this._markers.set(clientId, marker);
		return marker;
	}
}

function ensureOverlayContainer(container: HTMLElement): void {
	const position = container.style.position || getComputedStyle(container).position;
	if (!position || position === 'static') container.style.position = 'relative';
}

function normalizeRect(rect: RemoteCursorRect | DOMRect): Required<RemoteCursorRect> {
	return {
		left: rect.left,
		top: rect.top,
		width: rect.width ?? 0,
		height: rect.height ?? 16,
	};
}
