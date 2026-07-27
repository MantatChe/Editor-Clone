// SPDX-License-Identifier: MIT

export interface RectLike {
	readonly left: number;
	readonly top: number;
	readonly right: number;
	readonly bottom: number;
	readonly width?: number;
	readonly height?: number;
}

export interface RectProvider {
	getBoundingClientRect(): RectLike;
	getClientRects?(): Iterable<RectLike> | ArrayLike<RectLike>;
}

export interface ScrollViewportToShowTargetOptions {
	readonly viewport: Element | Window;
	readonly target: RectProvider;
	readonly alignToTop?: boolean;
	readonly forceScroll?: boolean;
	readonly viewportOffset?: number;
	readonly toolbarOffset?: number;
	readonly limiter?: Element | null;
}

/** Geometry helper for viewport/client rectangles. */
export class Rect {
	readonly left: number;
	readonly top: number;
	readonly right: number;
	readonly bottom: number;
	readonly width: number;
	readonly height: number;
	private readonly _sourceElement: Element | null;

	constructor(source: RectLike | RectProvider | Window) {
		const rect = isWindow(source)
			? rectFromWindow(source)
			: isRectProvider(source)
				? rectFromProvider(source)
				: source;
		this._sourceElement = isElement(source) ? source : null;
		this.left = normalizeNumber(rect.left);
		this.top = normalizeNumber(rect.top);
		this.right = normalizeNumber(rect.right);
		this.bottom = normalizeNumber(rect.bottom);
		this.width = normalizeNumber(rect.width ?? this.right - this.left);
		this.height = normalizeNumber(rect.height ?? this.bottom - this.top);
	}

	/** Returns a new rect with borders and scrollbars excluded from the box. */
	excludeScrollbarsAndBorders(element: Element): Rect {
		const style = getElementStyle(element);
		const inlineStyle = (element as HTMLElement).style;
		const borderLeft = readPx(style?.borderLeftWidth) || readPx(inlineStyle?.borderLeftWidth);
		const borderRight = readPx(style?.borderRightWidth) || readPx(inlineStyle?.borderRightWidth);
		const borderTop = readPx(style?.borderTopWidth) || readPx(inlineStyle?.borderTopWidth);
		const borderBottom = readPx(style?.borderBottomWidth) || readPx(inlineStyle?.borderBottomWidth);
		const dimensions = element as Element & {
			readonly offsetWidth?: number;
			readonly offsetHeight?: number;
			readonly clientWidth?: number;
			readonly clientHeight?: number;
		};
		const offsetWidth = normalizeNumber(dimensions.offsetWidth) || this.width;
		const offsetHeight = normalizeNumber(dimensions.offsetHeight) || this.height;
		const clientWidth = normalizeNumber(dimensions.clientWidth) || Math.max(0, offsetWidth - borderLeft - borderRight);
		const clientHeight = normalizeNumber(dimensions.clientHeight) || Math.max(0, offsetHeight - borderTop - borderBottom);
		const verticalScrollbar = Math.max(0, offsetWidth - clientWidth - borderLeft - borderRight);
		const horizontalScrollbar = Math.max(0, offsetHeight - clientHeight - borderTop - borderBottom);
		const direction = style?.direction || inlineStyle?.direction || (element as HTMLElement).dir;
		const scrollbarOnLeft = direction === 'rtl';
		const left = this.left + borderLeft + (scrollbarOnLeft ? verticalScrollbar : 0);
		const right = this.right - borderRight - (scrollbarOnLeft ? 0 : verticalScrollbar);
		const top = this.top + borderTop;
		const bottom = this.bottom - borderBottom - horizontalScrollbar;
		return new Rect({
			left,
			right,
			top,
			bottom,
			width: Math.max(0, right - left),
			height: Math.max(0, bottom - top),
		});
	}

	/** Returns the part of the source rectangle visible inside clipping ancestors. */
	getVisible(): Rect | null {
		const source = this._sourceElement;
		if (!source) {
			console.warn('Rect#getVisible() was called for an abstract rectangle without a DOM source.');
			return this;
		}
		let visible: Rect | null = this;
		let ancestor = source.parentElement;
		const sourcePosition = getElementPosition(source);
		if (sourcePosition === 'fixed') return visible;
		let absoluteEscapesStaticAncestors = sourcePosition === 'absolute';

		while (ancestor && visible) {
			const style = getElementStyle(ancestor);
			const ancestorPosition = getElementPosition(ancestor, style);
			if (absoluteEscapesStaticAncestors && ancestorPosition === 'static') {
				ancestor = ancestor.parentElement;
				continue;
			}
			absoluteEscapesStaticAncestors = false;
			if (clipsOverflow(style)) {
				const clippingRect = new Rect(ancestor).excludeScrollbarsAndBorders(ancestor);
				visible = intersectRects(visible, clippingRect);
			}
			if (ancestorPosition === 'fixed') break;
			ancestor = ancestor.parentElement;
		}

		return visible;
	}
}

function isElement(value: unknown): value is Element {
	return typeof Element !== 'undefined' && value instanceof Element;
}

function getElementPosition(element: Element, style: CSSStyleDeclaration | null = getElementStyle(element)): string {
	return style?.position || (element as HTMLElement).style?.position || 'static';
}

function clipsOverflow(style: CSSStyleDeclaration | null): boolean {
	if (!style) return false;
	return [style.overflow, style.overflowX, style.overflowY].some(value =>
		value === 'hidden' || value === 'clip' || value === 'auto' || value === 'scroll',
	);
}

function intersectRects(left: Rect, right: Rect): Rect | null {
	const nextLeft = Math.max(left.left, right.left);
	const nextTop = Math.max(left.top, right.top);
	const nextRight = Math.min(left.right, right.right);
	const nextBottom = Math.min(left.bottom, right.bottom);
	if (nextRight <= nextLeft || nextBottom <= nextTop) return null;
	return new Rect({
		left: nextLeft,
		top: nextTop,
		right: nextRight,
		bottom: nextBottom,
		width: nextRight - nextLeft,
		height: nextBottom - nextTop,
	});
}

function rectFromProvider(source: RectProvider): RectLike {
	const clientRects = readClientRects(source);
	if (clientRects.length === 0) return source.getBoundingClientRect();

	let left = Number.POSITIVE_INFINITY;
	let top = Number.POSITIVE_INFINITY;
	let right = Number.NEGATIVE_INFINITY;
	let bottom = Number.NEGATIVE_INFINITY;
	for (const rect of clientRects) {
		left = Math.min(left, normalizeNumber(rect.left));
		top = Math.min(top, normalizeNumber(rect.top));
		right = Math.max(right, normalizeNumber(rect.right));
		bottom = Math.max(bottom, normalizeNumber(rect.bottom));
	}
	if (!Number.isFinite(left) || !Number.isFinite(top) || !Number.isFinite(right) || !Number.isFinite(bottom)) {
		return source.getBoundingClientRect();
	}
	return { left, top, right, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

function readClientRects(source: RectProvider): RectLike[] {
	if (typeof source.getClientRects !== 'function') return [];
	const raw = source.getClientRects();
	const out: RectLike[] = [];
	if (Symbol.iterator in Object(raw)) {
		for (const rect of raw as Iterable<RectLike>) out.push(rect);
		return out;
	}
	for (let index = 0; index < (raw as ArrayLike<RectLike>).length; index++) {
		const rect = (raw as ArrayLike<RectLike>)[index];
		if (rect) out.push(rect);
	}
	return out;
}

/** Cross-document Node predicate that does not rely only on `instanceof Node`. */
export function isNode(value: unknown): value is Node {
	if (typeof Node !== 'undefined' && value instanceof Node) return true;
	if (!value || typeof value !== 'object') return false;
	const candidate = value as { readonly nodeType?: unknown; readonly nodeName?: unknown };
	return (
		typeof candidate.nodeType === 'number' &&
		Number.isInteger(candidate.nodeType) &&
		candidate.nodeType >= 1 &&
		candidate.nodeType <= 12 &&
		typeof candidate.nodeName === 'string' &&
		candidate.nodeName.length > 0
	);
}

/**
 * Scrolls a viewport just enough to reveal a target rectangle.
 *
 * Returns true only when a scroll position was changed. When `forceScroll` is
 * enabled, the target can be aligned even if it is already fully visible.
 */
export function scrollViewportToShowTarget(options: ScrollViewportToShowTargetOptions): boolean {
	const viewportOffset =
		Math.max(0, normalizeNumber(options.viewportOffset)) + Math.max(0, normalizeNumber(options.toolbarOffset));

	if (isWindow(options.viewport) && isElement(options.target)) {
		const ancestorScrolled = scrollOutermostScrollableAncestorToShowTarget(options.target, options, viewportOffset);
		if (options.limiter) return ancestorScrolled;
		if (ancestorScrolled && isTargetVisibleInViewport(options.target, options.viewport, viewportOffset)) {
			return true;
		}
	}

	const viewportRect = viewportVisibleRect(options.viewport);
	const targetRect = new Rect(options.target);
	const targetAbove = targetRect.top < viewportRect.top + viewportOffset;
	const targetBelow = targetRect.bottom > viewportRect.bottom - viewportOffset;

	if (!options.forceScroll && !targetAbove && !targetBelow) return false;

	const alignToTop = options.alignToTop ?? options.forceScroll === true;
	let delta: number;
	if (alignToTop) {
		delta = targetRect.top - viewportRect.top - viewportOffset;
	} else if (targetAbove) {
		delta = targetRect.top - viewportRect.top - viewportOffset;
	} else {
		delta = targetRect.bottom - viewportRect.bottom + viewportOffset;
	}

	if (delta === 0) return false;
	return scrollViewportBy(options.viewport, delta);
}

function scrollOutermostScrollableAncestorToShowTarget(
	target: Element,
	options: ScrollViewportToShowTargetOptions,
	viewportOffset: number,
): boolean {
	const scrollable = findOutermostScrollableAncestor(target, options.limiter);
	if (!scrollable) return false;
	return scrollViewportToShowTarget({
		...options,
		viewport: scrollable,
		viewportOffset,
		toolbarOffset: 0,
	});
}

function findOutermostScrollableAncestor(target: Element, limiter?: Element | null): Element | null {
	let candidate = target.parentElement;
	let outermost: Element | null = null;
	while (candidate && candidate !== candidate.ownerDocument?.documentElement && candidate !== candidate.ownerDocument?.body) {
		if (isScrollableAncestor(candidate)) outermost = candidate;
		if (limiter && candidate === limiter) break;
		candidate = candidate.parentElement;
	}
	return outermost;
}

function isScrollableAncestor(element: Element): boolean {
	const style = getElementStyle(element);
	const inlineStyle = (element as HTMLElement).style;
	const overflowY = style?.overflowY || style?.overflow || inlineStyle?.overflowY || inlineStyle?.overflow;
	if (!['auto', 'scroll', 'hidden'].includes(overflowY ?? '')) return false;
	const metrics = element as Element & { readonly scrollHeight?: number; readonly clientHeight?: number };
	return normalizeNumber(metrics.scrollHeight) > normalizeNumber(metrics.clientHeight);
}

function isTargetVisibleInViewport(target: Element, viewport: Window, viewportOffset: number): boolean {
	const viewportRect = viewportVisibleRect(viewport);
	const targetRect = new Rect(target);
	return targetRect.top >= viewportRect.top + viewportOffset && targetRect.bottom <= viewportRect.bottom - viewportOffset;
}

function viewportVisibleRect(viewport: Element | Window): Rect {
	if (isWindow(viewport)) return new Rect(viewport);
	return new Rect(viewport).excludeScrollbarsAndBorders(viewport);
}

function scrollViewportBy(viewport: Element | Window, deltaY: number): boolean {
	if (isWindow(viewport)) {
		const before = normalizeNumber(viewport.scrollY);
		viewport.scrollTo(normalizeNumber(viewport.scrollX), before + deltaY);
		return normalizeNumber(viewport.scrollY) !== before;
	}

	const scrollable = viewport as Element & { scrollTop: number };
	const before = normalizeNumber(scrollable.scrollTop);
	scrollable.scrollTop = before + deltaY;
	return normalizeNumber(scrollable.scrollTop) !== before;
}

function isRectProvider(value: RectLike | RectProvider): value is RectProvider {
	return typeof (value as RectProvider).getBoundingClientRect === 'function';
}

function isWindow(value: unknown): value is Window {
	if (!value || typeof value !== 'object') return false;
	if (typeof Window !== 'undefined' && value instanceof Window) return true;
	const candidate = value as { readonly window?: unknown; readonly document?: unknown };
	return candidate.window === value && typeof candidate.document === 'object';
}

function rectFromWindow(view: Window): RectLike {
	const visualViewport = view.visualViewport;
	if (visualViewport) {
		const left = normalizeNumber(visualViewport.offsetLeft);
		const top = normalizeNumber(visualViewport.offsetTop);
		const width = normalizeNumber(visualViewport.width);
		const height = normalizeNumber(visualViewport.height);
		return {
			left,
			top,
			right: left + width,
			bottom: top + height,
			width,
			height,
		};
	}

	const width = normalizeNumber(view.document?.documentElement?.clientWidth) || normalizeNumber(view.innerWidth);
	const height = normalizeNumber(view.document?.documentElement?.clientHeight) || normalizeNumber(view.innerHeight);
	return {
		left: 0,
		top: 0,
		right: width,
		bottom: height,
		width,
		height,
	};
}

function getElementStyle(element: Element): CSSStyleDeclaration | null {
	const view = element.ownerDocument?.defaultView ?? globalThis.window;
	return typeof view?.getComputedStyle === 'function' ? view.getComputedStyle(element) : null;
}

function readPx(value: string | null | undefined): number {
	const parsed = Number.parseFloat(value ?? '');
	return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeNumber(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}
