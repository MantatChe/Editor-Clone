// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';

export interface WidgetResizeSession {
	readonly element: HTMLElement;
	readonly startWidth: number;
	readonly startHeight: number;
	readonly startX: number;
	readonly startY: number;
}

export interface WidgetResizeResult {
	readonly width: number;
	readonly height: number;
}

export function beginWidgetResize(
	element: HTMLElement,
	event: Pick<PointerEvent, 'clientX' | 'clientY'>,
): WidgetResizeSession {
	const rect = element.getBoundingClientRect();
	return {
		element,
		startWidth: rect.width || element.offsetWidth,
		startHeight: rect.height || element.offsetHeight,
		startX: event.clientX,
		startY: event.clientY,
	};
}

export function updateWidgetResize(
	session: WidgetResizeSession,
	event: Pick<PointerEvent, 'clientX' | 'clientY'>,
): WidgetResizeResult {
	return {
		width: Math.max(16, Math.round(session.startWidth + event.clientX - session.startX)),
		height: Math.max(16, Math.round(session.startHeight + event.clientY - session.startY)),
	};
}

export function applyWidgetResize(element: HTMLElement, result: WidgetResizeResult): void {
	element.style.width = `${result.width}px`;
	element.style.height = `${result.height}px`;
}

/** Shared package marker for features that wire widget resize handles. */
export default class WidgetResize extends Plugin {
	static override readonly pluginName = 'WidgetResize';
}
