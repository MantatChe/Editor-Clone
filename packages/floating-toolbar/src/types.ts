// SPDX-License-Identifier: MIT

export interface FloatingToolbarConfig {
	/** Enables the inline bubble toolbar. Defaults to true. */
	readonly enabled?: boolean;
	/** Component factory names rendered in the bubble. Missing components are skipped. */
	readonly items?: readonly string[];
	/** DOM container for the absolutely positioned toolbar. Defaults to the editable wrapper. */
	readonly container?: HTMLElement | null;
	/** Gap in CSS pixels between the selection rect and the floating toolbar. */
	readonly offset?: number;
}

export type FloatingToolbarConfigInput = false | FloatingToolbarConfig | undefined;

export interface FloatingToolbarAnchor {
	readonly rect: DOMRectReadOnly;
	readonly containerRect: DOMRectReadOnly;
	readonly viewportWidth: number;
	readonly viewportHeight: number;
	/** Effective horizontal CSS zoom/scale applied between viewport rects and container CSS coordinates. */
	readonly viewportScaleX?: number;
	/** Effective vertical CSS zoom/scale applied between viewport rects and container CSS coordinates. */
	readonly viewportScaleY?: number;
	readonly offset?: number;
	/** Horizontal scroll offset of the container that owns the absolute-positioned toolbar. */
	readonly containerScrollLeft?: number;
	/** Vertical scroll offset of the container that owns the absolute-positioned toolbar. */
	readonly containerScrollTop?: number;
	/** Viewport Y coordinate above which the toolbar must not overlap fixed editor chrome. */
	readonly reservedTop?: number;
}

export interface FloatingToolbarPosition {
	readonly left: number;
	readonly top: number;
	readonly placement: 'top' | 'bottom';
}
