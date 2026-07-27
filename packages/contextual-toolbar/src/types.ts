// SPDX-License-Identifier: MIT

import type { model } from '@editor-clone/engine';

export type ContextualToolbarWidgetName = 'table' | 'image' | 'mediaEmbed' | 'details' | 'math';
export type ContextualToolbarItemName = string | '|' | '-';

export interface ContextualToolbarConfig {
	readonly enabled?: boolean;
	readonly container?: HTMLElement | null;
	readonly offset?: number;
	readonly items?: Partial<Record<ContextualToolbarWidgetName, readonly ContextualToolbarItemName[]>>;
}

export type ContextualToolbarConfigInput = ContextualToolbarConfig | false | null | undefined;

export interface ContextualToolbarTarget {
	readonly widget: ContextualToolbarWidgetName;
	readonly element: model.Element;
	readonly rect: DOMRectReadOnly;
}

export interface ContextualToolbarAnchor {
	readonly rect: DOMRectReadOnly;
	readonly containerRect: DOMRectReadOnly;
	readonly viewportWidth: number;
	readonly viewportHeight: number;
	/** Effective horizontal CSS zoom/scale applied between viewport rects and container CSS coordinates. */
	readonly viewportScaleX?: number;
	/** Effective vertical CSS zoom/scale applied between viewport rects and container CSS coordinates. */
	readonly viewportScaleY?: number;
	readonly offset: number;
	readonly widget: ContextualToolbarWidgetName;
}

export interface ContextualToolbarPosition {
	readonly left: number;
	readonly top: number;
	readonly placement: 'top' | 'bottom';
}
