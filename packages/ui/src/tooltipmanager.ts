// SPDX-License-Identifier: MIT

import { uid } from '@editor-clone/utils';

export interface TooltipOptions {
	readonly text: string;
	readonly position?: 'top' | 'bottom';
}

/** Small DOM tooltip manager shared by toolbar buttons and ad-hoc controls. */
export default class TooltipManager {
	private readonly _tooltips = new WeakMap<HTMLElement, HTMLElement>();
	private readonly _listeners = new WeakMap<HTMLElement, Array<() => void>>();

	attach(host: HTMLElement, options: TooltipOptions | string | true): HTMLElement | null {
		const text =
			options === true
				? host.getAttribute('aria-label') || host.textContent?.trim() || ''
				: typeof options === 'string'
					? options
					: options.text;
		if (!text) return null;
		this.detach(host);

		const tooltip = document.createElement('span');
		const id = `editor-clone-tooltip-${uid()}`;
		tooltip.id = id;
		tooltip.className = 'ck ck-tooltip';
		tooltip.role = 'tooltip';
		tooltip.textContent = text;
		tooltip.hidden = true;
		Object.assign(tooltip.style, {
			position: 'absolute',
			zIndex: '1000',
			padding: '0.25rem 0.4rem',
			borderRadius: '3px',
			background: 'rgba(34,34,34,.96)',
			color: '#fff',
			font: '12px/1.2 system-ui, sans-serif',
			whiteSpace: 'normal',
			maxWidth: 'calc(100vw - 16px)',
			overflowWrap: 'break-word',
			pointerEvents: 'none',
			transform: 'translate(-50%, -100%)',
		});

		let suppressedNativeTitles: Array<{ readonly element: HTMLElement; readonly title: string }> = [];
		let delayedShowTimer: ReturnType<typeof setTimeout> | null = null;
		let delayedHideTimer: ReturnType<typeof setTimeout> | null = null;
		let lastPointerDownTime = Number.NEGATIVE_INFINITY;
		const show = (): void => {
			cancelDelayedShow();
			cancelDelayedHide();
			if (shouldSuppressTooltipForCurrentPointer(host)) {
				hide();
				return;
			}
			if (!host.isConnected) {
				hide();
				return;
			}
			suppressedNativeTitles = suppressAncestorNativeTitles(host);
			const parent = host.offsetParent instanceof HTMLElement ? host.offsetParent : document.body;
			if (!tooltip.parentNode) parent.appendChild(tooltip);
			const hostRect = host.getBoundingClientRect();
			const parentRect = parent.getBoundingClientRect();
			const placeBottom = typeof options === 'object' && options.position === 'bottom';
			tooltip.hidden = false;
			host.setAttribute('aria-describedby', id);
			const tooltipWidth = tooltip.getBoundingClientRect().width || tooltip.offsetWidth || 0;
			const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 0;
			const center = hostRect.left + hostRect.width / 2;
			const margin = 8;
			const clampedCenter =
				tooltipWidth > 0 && viewportWidth > 0
					? Math.max(margin + tooltipWidth / 2, Math.min(center, viewportWidth - margin - tooltipWidth / 2))
					: center;
			tooltip.style.left = `${Math.round(clampedCenter - parentRect.left)}px`;
			tooltip.style.top = `${Math.round((placeBottom ? hostRect.bottom + 6 : hostRect.top - 6) - parentRect.top)}px`;
			tooltip.style.transform = placeBottom ? 'translate(-50%, 0)' : 'translate(-50%, -100%)';
		};
		const showAfterPointerFocusDelay = (): void => {
			cancelDelayedShow();
			delayedShowTimer = setTimeout(() => {
				delayedShowTimer = null;
				show();
			}, POINTER_FOCUS_TOOLTIP_DELAY_MS);
		};
		const hide = (): void => {
			cancelDelayedShow();
			cancelDelayedHide();
			tooltip.hidden = true;
			host.removeAttribute('aria-describedby');
			restoreSuppressedNativeTitles();
		};
		const hideAfterPointerLeaveDelay = (): void => {
			cancelDelayedShow();
			cancelDelayedHide();
			restoreSuppressedNativeTitles();
			delayedHideTimer = setTimeout(() => {
				delayedHideTimer = null;
				hide();
			}, POINTER_LEAVE_TOOLTIP_HIDE_DELAY_MS);
		};
		const hideOnEscape = (event: KeyboardEvent): void => {
			if (event.key === 'Escape') hide();
		};
		const rememberPointerDown = (): void => {
			lastPointerDownTime = Date.now();
		};
		const showOnFocus = (): void => {
			if (Date.now() - lastPointerDownTime <= POINTER_FOCUS_WINDOW_MS) showAfterPointerFocusDelay();
			else show();
		};
		const cancelDelayedShow = (): void => {
			if (delayedShowTimer === null) return;
			clearTimeout(delayedShowTimer);
			delayedShowTimer = null;
		};
		const cancelDelayedHide = (): void => {
			if (delayedHideTimer === null) return;
			clearTimeout(delayedHideTimer);
			delayedHideTimer = null;
		};
		const restoreSuppressedNativeTitles = (): void => {
			restoreAncestorNativeTitles(suppressedNativeTitles);
			suppressedNativeTitles = [];
		};

		host.setAttribute('data-editor-clone-tooltip', text);
		host.addEventListener('pointerdown', rememberPointerDown);
		host.addEventListener('mousedown', rememberPointerDown);
		host.addEventListener('mouseenter', show);
		host.addEventListener('focus', showOnFocus);
		host.addEventListener('mouseleave', hideAfterPointerLeaveDelay);
		host.addEventListener('blur', hide);
		host.addEventListener('keydown', hideOnEscape);
		document.addEventListener('keydown', hideOnEscape, true);
		this._tooltips.set(host, tooltip);
		this._listeners.set(host, [
			() => host.removeEventListener('pointerdown', rememberPointerDown),
			() => host.removeEventListener('mousedown', rememberPointerDown),
			() => host.removeEventListener('mouseenter', show),
			() => host.removeEventListener('focus', showOnFocus),
			() => host.removeEventListener('mouseleave', hideAfterPointerLeaveDelay),
			() => host.removeEventListener('blur', hide),
			() => host.removeEventListener('keydown', hideOnEscape),
			() => document.removeEventListener('keydown', hideOnEscape, true),
			cancelDelayedShow,
			cancelDelayedHide,
			restoreSuppressedNativeTitles,
		]);
		return tooltip;
	}

	detach(host: HTMLElement): void {
		for (const off of this._listeners.get(host) ?? []) off();
		this._listeners.delete(host);
		const tooltip = this._tooltips.get(host);
		if (tooltip?.parentNode) tooltip.parentNode.removeChild(tooltip);
		this._tooltips.delete(host);
		host.removeAttribute('aria-describedby');
		host.removeAttribute('data-editor-clone-tooltip');
	}
}

export const defaultTooltipManager = new TooltipManager();

const POINTER_FOCUS_TOOLTIP_DELAY_MS = 300;
const POINTER_FOCUS_WINDOW_MS = 800;
const POINTER_LEAVE_TOOLTIP_HIDE_DELAY_MS = 150;

function suppressAncestorNativeTitles(host: HTMLElement): Array<{ readonly element: HTMLElement; readonly title: string }> {
	const suppressed: Array<{ readonly element: HTMLElement; readonly title: string }> = [];
	let current = host.parentElement;
	while (current && current !== document.body.parentElement) {
		const title = current.getAttribute('title');
		if (title !== null) {
			current.removeAttribute('title');
			current.dataset.editorCloneSuppressedTitle = title;
			suppressed.push({ element: current, title });
		}
		current = current.parentElement;
	}
	return suppressed;
}

function restoreAncestorNativeTitles(
	suppressed: ReadonlyArray<{ readonly element: HTMLElement; readonly title: string }>,
): void {
	for (let i = suppressed.length - 1; i >= 0; i--) {
		const { element, title } = suppressed[i]!;
		element.setAttribute('title', title);
		delete element.dataset.editorCloneSuppressedTitle;
	}
}

function shouldSuppressTooltipForCurrentPointer(host: HTMLElement): boolean {
	const win = host.ownerDocument.defaultView ?? window;
	const matchMedia = win.matchMedia?.bind(win);
	if (matchMedia?.('(hover: none), (pointer: coarse)').matches) return true;
	const navigatorLike = win.navigator as Navigator & { maxTouchPoints?: number };
	return Boolean(navigatorLike.maxTouchPoints && navigatorLike.maxTouchPoints > 0);
}
