// SPDX-License-Identifier: MIT

import View from './view.js';
import { themeVar } from './theme.js';

export interface BalloonPanelAnchor {
	readonly rect: DOMRectReadOnly;
	readonly containerRect: DOMRectReadOnly;
	readonly viewportWidth: number;
	readonly viewportHeight: number;
	/** Effective horizontal CSS zoom/scale applied between viewport rects and container CSS coordinates. */
	readonly viewportScaleX?: number;
	/** Effective vertical CSS zoom/scale applied between viewport rects and container CSS coordinates. */
	readonly viewportScaleY?: number;
	readonly offset?: number;
	readonly containerScrollLeft?: number;
	readonly containerScrollTop?: number;
	readonly closeWhenAnchorOutsideContainer?: boolean;
}

export interface BalloonPanelPosition {
	readonly left: number;
	readonly top: number;
	readonly placement: 'top' | 'bottom';
}

export default class BalloonPanelView extends View {
	private _lastPosition: BalloonPanelPosition | null = null;

	constructor() {
		super();
		this.set({ isOpen: false });
	}

	open(anchor: BalloonPanelAnchor): void {
		if (!this.element) this.render();
		if (!this.element) return;
		this.set('isOpen', true);
		this.element.hidden = false;
		this.element.style.display = 'block';
		this.updatePosition(anchor);
	}

	close(): void {
		if (!this.element) return;
		this.set('isOpen', false);
		this.element.hidden = true;
		this.element.style.display = 'none';
	}

	updatePosition(anchor: BalloonPanelAnchor): void {
		if (!this.element) return;
		if (anchor.closeWhenAnchorOutsideContainer === true && !anchorIsFullyVisible(anchor)) {
			this.close();
			return;
		}
		const width = this.element.offsetWidth || 160;
		const height = this.element.offsetHeight || 40;
		const offset = typeof anchor.offset === 'number' ? Math.max(0, anchor.offset) : 8;
		const containerScrollLeft = Math.max(0, anchor.containerScrollLeft ?? 0);
		const containerScrollTop = Math.max(0, anchor.containerScrollTop ?? 0);
		const scaleX = normalizeViewportScale(anchor.viewportScaleX);
		const scaleY = normalizeViewportScale(anchor.viewportScaleY);
		const containerWidth = (anchor.containerRect.width || anchor.viewportWidth) / scaleX + containerScrollLeft;
		const targetLeft = (anchor.rect.left - anchor.containerRect.left) / scaleX + containerScrollLeft;
		const targetTop = (anchor.rect.top - anchor.containerRect.top) / scaleY + containerScrollTop;
		const targetWidth = anchor.rect.width / scaleX;
		const targetHeight = anchor.rect.height / scaleY;
		const left = Math.max(0, Math.min(containerWidth - width, targetLeft + targetWidth / 2 - width / 2));
		let top = targetTop - height - offset;
		let placement: BalloonPanelPosition['placement'] = 'top';
		if (top < 0) {
			top = targetTop + targetHeight + offset;
			placement = 'bottom';
		}
		this._lastPosition = { left: Math.round(left), top: Math.round(Math.max(0, top)), placement };
		this.element.dataset.editorCloneBalloonPlacement = placement;
		this.element.style.left = `${this._lastPosition.left}px`;
		this.element.style.top = `${this._lastPosition.top}px`;
		this._positionTip(placement, width);
	}

	get isOpen(): boolean {
		return Boolean(this.get('isOpen')) && !!this.element && !this.element.hidden;
	}

	get lastPosition(): BalloonPanelPosition | null {
		return this._lastPosition;
	}

	protected override createElement(): HTMLElement {
		const element = document.createElement('div');
		element.className = 'ck ck-balloon-panel';
		element.setAttribute('role', 'dialog');
		element.setAttribute('aria-live', 'polite');
		element.hidden = true;
		Object.assign(element.style, {
			position: 'absolute',
			display: 'none',
			boxSizing: 'border-box',
			padding: '0.5rem',
			border: `1px solid ${themeVar('panelBorder')}`,
			borderRadius: themeVar('borderRadius'),
			background: themeVar('panelBackground'),
			boxShadow: themeVar('panelShadow'),
			zIndex: '80',
		});
		const tip = document.createElement('span');
		tip.className = 'ck ck-balloon-panel__tip';
		tip.setAttribute('aria-hidden', 'true');
		Object.assign(tip.style, {
			position: 'absolute',
			width: '10px',
			height: '10px',
			transform: 'rotate(45deg)',
			pointerEvents: 'none',
			boxSizing: 'border-box',
		});
		tip.style.setProperty('--editor-clone-balloon-tip-background', themeVar('panelBackground'));
		tip.style.setProperty('background', 'var(--editor-clone-balloon-tip-background, #fff)');
		tip.style.setProperty('border', `1px solid ${themeVar('panelBorder')}`);
		element.append(tip);
		return element;
	}

	private _positionTip(placement: BalloonPanelPosition['placement'], panelWidth: number): void {
		const tip = this.element?.querySelector<HTMLElement>(':scope > .ck-balloon-panel__tip');
		if (!tip) return;
		tip.style.left = `${Math.max(8, Math.round(panelWidth / 2 - 5))}px`;
		if (placement === 'top') {
			tip.style.top = '';
			tip.style.bottom = '-5px';
			tip.style.borderLeft = '0';
			tip.style.borderTop = '0';
			tip.style.borderRight = `1px solid ${themeVar('panelBorder')}`;
			tip.style.borderBottom = `1px solid ${themeVar('panelBorder')}`;
		} else {
			tip.style.top = '-5px';
			tip.style.bottom = '';
			tip.style.borderRight = '0';
			tip.style.borderBottom = '0';
			tip.style.borderLeft = `1px solid ${themeVar('panelBorder')}`;
			tip.style.borderTop = `1px solid ${themeVar('panelBorder')}`;
		}
	}
}

function anchorIsFullyVisible(anchor: BalloonPanelAnchor): boolean {
	const rect = anchor.rect;
	const container = anchor.containerRect;
	return (
		rect.left >= container.left &&
		rect.right <= container.right &&
		rect.top >= container.top &&
		rect.bottom <= container.bottom
	);
}

function normalizeViewportScale(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 1;
}
