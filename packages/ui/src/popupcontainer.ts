// SPDX-License-Identifier: MIT

import type View from './view.js';

export interface PopupContainerEditorHost {
	readonly config: {
		get(path: string): unknown;
	};
	fire(name: string, payload?: unknown): unknown;
}

export interface PopupContainerContext {
	readonly editor: PopupContainerEditorHost;
	readonly view: View;
	readonly panel: HTMLElement;
	readonly anchor: HTMLElement;
}

export type PopupContainerSource =
	| HTMLElement
	| string
	| ((context: PopupContainerContext) => HTMLElement | null | undefined)
	| null;

interface PopupPortalState {
	readonly view: View;
	readonly panel: HTMLElement;
	readonly anchor: HTMLElement;
	readonly originalParent: Node;
	readonly originalNextSibling: ChildNode | null;
	readonly originalStyle: string;
	readonly onViewportChange: () => void;
	limiter: HTMLElement | null;
}

const EDITOR_BY_VIEW = new WeakMap<View, PopupContainerEditorHost>();
const PORTAL_BY_PANEL = new WeakMap<HTMLElement, PopupPortalState>();
const PANELS_BY_VIEW = new WeakMap<View, Set<HTMLElement>>();

/** @internal Binds a component-factory view to the editor that owns its popup configuration. */
export function bindPopupPortalEditor(view: View, editor: PopupContainerEditorHost | undefined): void {
	if (editor) EDITOR_BY_VIEW.set(view, editor);
}

/** @internal Captures a popup's stable host before any built-in auto-portalling logic runs. */
export function preparePopupPortal(view: View, panel: HTMLElement, anchor: HTMLElement): void {
	if (PORTAL_BY_PANEL.has(panel) || !panel.parentNode) return;
	const state: PopupPortalState = {
		view,
		panel,
		anchor,
		originalParent: panel.parentNode,
		originalNextSibling: panel.nextSibling,
		originalStyle: panel.getAttribute('style') ?? '',
		onViewportChange: () => positionPortalledPanel(panel),
		limiter: null,
	};
	PORTAL_BY_PANEL.set(panel, state);
	const panels = PANELS_BY_VIEW.get(view) ?? new Set<HTMLElement>();
	panels.add(panel);
	PANELS_BY_VIEW.set(view, panels);
}

/**
 * Moves a popup panel into `ui.popupContainer` while it is open.
 *
 * The source may be an element, selector, or per-popup resolver. The panel is
 * positioned against its trigger in viewport coordinates, tracks scroll and
 * resize, and is restored byte-for-byte to its original host and inline style
 * on close or view destruction.
 */
export function syncPopupPortal(
	view: View,
	panel: HTMLElement,
	anchor: HTMLElement,
	isOpen: boolean,
): boolean {
	if (!isOpen) {
		restorePopupPanel(panel);
		return false;
	}

	const editor = EDITOR_BY_VIEW.get(view);
	if (!editor) return false;
	const configured = editor.config.get('ui.popupContainer') ?? editor.config.get('popupContainer');
	if (configured === null || configured === undefined || configured === '') return false;

	const context: PopupContainerContext = { editor, view, panel, anchor };
	const target = resolvePopupTarget(configured, context);
	if (!target.ok) {
		editor.fire('ui:popupContainerError', {
			reason: target.reason,
			source: configured,
			panel,
			anchor,
		});
		restorePopupPanel(panel);
		return false;
	}

	let state = PORTAL_BY_PANEL.get(panel);
	if (!state) {
		if (!panel.parentNode) {
			editor.fire('ui:popupContainerError', { reason: 'detached-panel', panel, anchor });
			return false;
		}
		preparePopupPortal(view, panel, anchor);
		state = PORTAL_BY_PANEL.get(panel)!;
	}

	if (panel.parentElement !== target.element) target.element.appendChild(panel);
	state.limiter = target.element;
	panel.dataset.editorClonePopupPortal = 'true';
	const configuredZIndex = Number(editor.config.get('ui.popupZIndex'));
	panel.style.position = 'fixed';
	panel.style.zIndex = String(Number.isFinite(configuredZIndex) && configuredZIndex >= 0 ? configuredZIndex : 10000);
	positionPortalledPanel(panel);
	const win = panel.ownerDocument.defaultView;
	win?.addEventListener('resize', state.onViewportChange);
	win?.addEventListener('scroll', state.onViewportChange, true);
	queueMicrotask(() => {
		if (PORTAL_BY_PANEL.has(panel) && !panel.hidden) positionPortalledPanel(panel);
	});
	return true;
}

/** @internal Releases every portalled panel owned by a view. */
export function releasePopupPortals(view: View): void {
	const panels = PANELS_BY_VIEW.get(view);
	if (panels) {
		for (const panel of [...panels]) restorePopupPanel(panel);
		PANELS_BY_VIEW.delete(view);
	}
	EDITOR_BY_VIEW.delete(view);
}

function resolvePopupTarget(
	source: unknown,
	context: PopupContainerContext,
): { readonly ok: true; readonly element: HTMLElement } | { readonly ok: false; readonly reason: string } {
	let candidate: unknown = source;
	if (typeof source === 'function') {
		try {
			candidate = (source as (context: PopupContainerContext) => unknown)(context);
		} catch {
			return { ok: false, reason: 'resolver-error' };
		}
	}
	if (typeof candidate === 'string') {
		try {
			candidate = context.panel.ownerDocument.querySelector(candidate);
		} catch {
			return { ok: false, reason: 'invalid-selector' };
		}
		if (!candidate) return { ok: false, reason: 'not-found' };
	}
	if (!(candidate instanceof HTMLElement)) return { ok: false, reason: 'invalid-target' };
	if (candidate.ownerDocument !== context.panel.ownerDocument) return { ok: false, reason: 'wrong-document' };
	if (!candidate.isConnected) return { ok: false, reason: 'detached-target' };
	if (candidate === context.panel || context.panel.contains(candidate)) {
		return { ok: false, reason: 'cyclic-target' };
	}
	return { ok: true, element: candidate };
}

function positionPortalledPanel(panel: HTMLElement): void {
	const state = PORTAL_BY_PANEL.get(panel);
	if (!state || !panel.isConnected) return;
	const rect = state.anchor.getBoundingClientRect();
	const win = panel.ownerDocument.defaultView;
	const viewportWidth = win?.innerWidth ?? panel.ownerDocument.documentElement.clientWidth ?? 1024;
	const viewportHeight = win?.innerHeight ?? panel.ownerDocument.documentElement.clientHeight ?? 768;
	const panelWidth = panel.offsetWidth || 320;
	const panelHeight = panel.offsetHeight || 240;
	const gap = 4;
	const bounds = readPopupBounds(state.limiter, viewportWidth, viewportHeight);
	const minLeft = bounds.left + 8;
	const maxLeft = Math.max(minLeft, bounds.right - panelWidth - 8);
	const left = Math.max(minLeft, Math.min(rect.left, maxLeft));
	const preferredTop = rect.bottom + gap;
	const minTop = bounds.top + 8;
	const maxTop = Math.max(minTop, bounds.bottom - panelHeight - 8);
	const top =
		preferredTop + panelHeight <= bounds.bottom - 8
			? Math.max(minTop, Math.min(preferredTop, maxTop))
			: Math.max(minTop, Math.min(rect.top - panelHeight - gap, maxTop));
	panel.dataset.editorClonePopupPlacement = preferredTop + panelHeight <= bounds.bottom - 8 ? 'bottom' : 'top';
	panel.style.left = `${left}px`;
	panel.style.top = `${top}px`;
	panel.style.maxWidth = bounds.isViewport ? 'calc(100vw - 16px)' : `${Math.max(0, bounds.width - 16)}px`;
	panel.style.maxHeight = bounds.isViewport ? 'calc(100vh - 16px)' : `${Math.max(0, bounds.height - 16)}px`;
}

interface PopupBounds {
	readonly left: number;
	readonly top: number;
	readonly right: number;
	readonly bottom: number;
	readonly width: number;
	readonly height: number;
	readonly isViewport: boolean;
}

function readPopupBounds(
	limiter: HTMLElement | null,
	viewportWidth: number,
	viewportHeight: number,
): PopupBounds {
	const documentElement = limiter?.ownerDocument.documentElement;
	if (
		!limiter ||
		limiter === limiter.ownerDocument.body ||
		limiter === documentElement
	) {
		return {
			left: 0,
			top: 0,
			right: viewportWidth,
			bottom: viewportHeight,
			width: viewportWidth,
			height: viewportHeight,
			isViewport: true,
		};
	}

	const rect = limiter.getBoundingClientRect();
	if (!(rect.width > 0 && rect.height > 0)) {
		return {
			left: 0,
			top: 0,
			right: viewportWidth,
			bottom: viewportHeight,
			width: viewportWidth,
			height: viewportHeight,
			isViewport: true,
		};
	}
	const left = Math.max(0, rect.left);
	const top = Math.max(0, rect.top);
	const right = Math.min(viewportWidth, rect.right);
	const bottom = Math.min(viewportHeight, rect.bottom);
	return {
		left,
		top,
		right,
		bottom,
		width: Math.max(0, right - left),
		height: Math.max(0, bottom - top),
		isViewport: false,
	};
}

function restorePopupPanel(panel: HTMLElement): void {
	const state = PORTAL_BY_PANEL.get(panel);
	if (!state) return;
	const win = panel.ownerDocument.defaultView;
	win?.removeEventListener('resize', state.onViewportChange);
	win?.removeEventListener('scroll', state.onViewportChange, true);
	if (state.originalNextSibling?.parentNode === state.originalParent) {
		state.originalParent.insertBefore(panel, state.originalNextSibling);
	} else {
		state.originalParent.appendChild(panel);
	}
	if (state.originalStyle) panel.setAttribute('style', state.originalStyle);
	else panel.removeAttribute('style');
	delete panel.dataset.editorClonePopupPortal;
	delete panel.dataset.editorClonePopupPlacement;
	PORTAL_BY_PANEL.delete(panel);
	const panels = PANELS_BY_VIEW.get(state.view);
	panels?.delete(panel);
	if (panels?.size === 0) PANELS_BY_VIEW.delete(state.view);
}
