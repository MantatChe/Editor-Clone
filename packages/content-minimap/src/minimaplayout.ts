// SPDX-License-Identifier: MIT

import { CONTENT_MINIMAP_PANEL_CLASS } from './constants.js';

export interface MinimapMetrics {
	readonly contentHeight: number;
	readonly viewportTop: number;
	readonly viewportHeight: number;
	readonly scale: number;
	readonly sourceWidth: number;
	readonly panelWidth: number;
	readonly scrollHeight: number;
}

export function computeMinimapMetrics(
	scrollHeight: number,
	scrollTop: number,
	clientHeight: number,
	sourceWidth: number,
	panelWidth: number,
): MinimapMetrics {
	const safeWidth = Math.max(1, sourceWidth);
	const scale = panelWidth / safeWidth;
	return {
		scrollHeight,
		contentHeight: Math.max(1, scrollHeight * scale),
		viewportTop: scrollTop * scale,
		viewportHeight: Math.max(1, clientHeight * scale),
		scale,
		sourceWidth: safeWidth,
		panelWidth,
	};
}

export function scrollTopFromMinimapClick(clickY: number, metrics: MinimapMetrics): number {
	const scaledHeight = Math.max(1, metrics.contentHeight);
	const ratio = Math.min(1, Math.max(0, clickY / scaledHeight));
	const fullHeight = metrics.scrollHeight;
	const centered = ratio * fullHeight - metrics.viewportHeight / metrics.scale / 2;
	const maxScroll = Math.max(0, fullHeight - metrics.viewportHeight / metrics.scale);
	return Math.min(maxScroll, Math.max(0, centered));
}

export function renderMinimapPreview(previewRoot: HTMLElement, editable: HTMLElement, metrics: MinimapMetrics): void {
	previewRoot.style.width = `${metrics.panelWidth}px`;
	previewRoot.style.height = `${metrics.contentHeight}px`;

	let inner = previewRoot.querySelector<HTMLElement>(`.${CONTENT_MINIMAP_PANEL_CLASS}__inner`);
	if (!inner) {
		inner = document.createElement('div');
		inner.className = `${CONTENT_MINIMAP_PANEL_CLASS}__inner`;
		previewRoot.appendChild(inner);
	}

	inner.style.width = `${metrics.sourceWidth}px`;
	inner.style.transform = `scale(${metrics.scale})`;
	inner.style.transformOrigin = 'top left';
	inner.replaceChildren();
	for (const child of editable.childNodes) {
		inner.appendChild(child.cloneNode(true));
	}
}

export function updateViewportIndicator(indicator: HTMLElement, metrics: MinimapMetrics): void {
	indicator.style.top = `${metrics.viewportTop}px`;
	indicator.style.height = `${Math.max(4, metrics.viewportHeight)}px`;
}
