// SPDX-License-Identifier: MIT

import { View, applyUiLanguageAttributes, translate } from '@editor-clone/ui';
import {
	BLOCK_TOOLBAR_ACTION_ATTRIBUTE,
	BLOCK_TOOLBAR_ATTRIBUTE,
	BLOCK_TOOLBAR_BLOCK_INDEX_ATTRIBUTE,
	BLOCK_TOOLBAR_BLOCK_NAME_ATTRIBUTE,
	BLOCK_TOOLBAR_CLASS,
} from './constants.js';
import type { BlockToolbarAnchor, BlockToolbarPosition, BlockToolbarTypeOption } from './types.js';

export type BlockToolbarAction = 'select' | 'duplicate' | 'delete' | 'moveUp' | 'moveDown' | 'copyLink';

const ACTIONS: readonly { readonly action: BlockToolbarAction; readonly label: string; readonly text: string }[] = [
	{ action: 'select', label: 'Select block', text: '▣' },
	{ action: 'duplicate', label: 'Duplicate block', text: '⧉' },
	{ action: 'moveUp', label: 'Move block up', text: '↑' },
	{ action: 'moveDown', label: 'Move block down', text: '↓' },
	{ action: 'delete', label: 'Delete block', text: '×' },
	{ action: 'copyLink', label: 'Copy link to block', text: '🔗' },
];

/** DOM view for the current-block left rail. */
export default class BlockToolbarView extends View {
	private readonly _types: readonly BlockToolbarTypeOption[];
	private _select: HTMLSelectElement | null = null;
	private _lastPosition: BlockToolbarPosition | null = null;
	private _activeControlIndex = 0;

	constructor(locale: unknown | undefined, types: readonly BlockToolbarTypeOption[]) {
		super();
		this._types = types;
		this.set({ isOpen: false, locale, blockType: 'paragraph' });
		this.on('change:blockType', () => this._syncBlockType());
	}

	open(anchor: BlockToolbarAnchor): void {
		if (!this.element) this.render();
		if (!this.element) return;
		this.set('isOpen', true);
		this.element.hidden = false;
		this.element.removeAttribute('aria-hidden');
		this.element.style.display = 'inline-flex';
		this.element.setAttribute(BLOCK_TOOLBAR_BLOCK_NAME_ATTRIBUTE, anchor.blockName);
		this.element.setAttribute(BLOCK_TOOLBAR_BLOCK_INDEX_ATTRIBUTE, String(anchor.blockIndex));
		this.set('blockType', anchor.blockName, { silent: true });
		this._syncBlockType();
		this._syncRovingTabindex();
		this.updatePosition(anchor);
	}

	updatePosition(anchor: BlockToolbarAnchor): void {
		if (!this.element || this.element.hidden) return;
		const rect = this.element.getBoundingClientRect();
		const width = rect.width || this.element.offsetWidth || 220;
		const height = rect.height || this.element.offsetHeight || 40;
		const offset = typeof anchor.offset === 'number' && Number.isFinite(anchor.offset) ? anchor.offset : 8;
		const blockLeft = anchor.rect.left - anchor.containerRect.left;
		const blockTop = anchor.rect.top - anchor.containerRect.top;
		const blockMiddle = blockTop + anchor.rect.height / 2;
		let left = blockLeft - width - offset;
		let placement: BlockToolbarPosition['placement'] = 'left';
		if (left < 0) {
			const maxLeft = Math.max(0, (anchor.containerRect.width || anchor.viewportWidth) - width);
			left = Math.max(0, Math.min(maxLeft, blockLeft + anchor.rect.width - width - offset));
			placement = 'inside-left';
		}
		left = clampLeftToViewport(left, width, anchor.containerRect, anchor.viewportWidth);
		const maxTop = Math.max(0, (anchor.containerRect.height || anchor.viewportHeight) - height);
		const preferredTop = blockMiddle - height / 2;
		const top =
			placement === 'inside-left'
				? nonOverlappingInsideTop(blockTop, anchor.rect.height, height, maxTop, offset)
				: Math.max(0, Math.min(maxTop, preferredTop));
		this._lastPosition = { left: Math.round(left), top: Math.round(top), placement };
		this.element.dataset.editorCloneBlockToolbarPlacement = placement;
		Object.assign(this.element.style, {
			left: `${this._lastPosition.left}px`,
			top: `${this._lastPosition.top}px`,
		});
	}

	close(): void {
		if (!this.element) return;
		this.set('isOpen', false);
		this.element.hidden = true;
		this.element.setAttribute('aria-hidden', 'true');
		this.element.style.display = 'none';
		this.element.parentNode?.removeChild(this.element);
	}

	override focus(): void {
		if (!this.element || this.element.hidden) return;
		this._syncRovingTabindex();
		(this._focusableControls()[this._activeControlIndex] ?? this._select ?? this.element).focus();
	}

	get isOpen(): boolean {
		return Boolean(this.get('isOpen')) && !!this.element && !this.element.hidden;
	}

	get lastPosition(): BlockToolbarPosition | null {
		return this._lastPosition;
	}

	override destroy(): void {
		this._select = null;
		this._lastPosition = null;
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('div');
		host.className = `ck ${BLOCK_TOOLBAR_CLASS}`;
		host.setAttribute(BLOCK_TOOLBAR_ATTRIBUTE, 'true');
		host.setAttribute('role', 'toolbar');
		host.setAttribute('aria-orientation', 'horizontal');
		host.setAttribute('aria-label', translate(this, 'Block toolbar'));
		applyUiLanguageAttributes(host, this);
		host.setAttribute('aria-hidden', 'true');
		host.addEventListener('keydown', event => {
			if (event.key === 'Escape') {
				event.preventDefault();
				this.fire('escape');
				return;
			}
			if (!this._handleRovingKey(event)) return;
			event.preventDefault();
		});
		host.hidden = true;
		Object.assign(host.style, {
			position: 'absolute',
			display: 'none',
			alignItems: 'center',
			gap: '3px',
			boxSizing: 'border-box',
			padding: '4px',
			border: '1px solid #bfc5cc',
			borderRadius: '7px',
			background: '#fff',
			boxShadow: '0 10px 24px rgba(15,23,42,.18)',
			zIndex: '62',
			maxWidth: 'min(26rem, calc(100vw - 16px))',
		});

		const select = document.createElement('select');
		select.setAttribute('aria-label', translate(this, 'Block type'));
		select.setAttribute(BLOCK_TOOLBAR_ACTION_ATTRIBUTE, 'type');
		Object.assign(select.style, {
			boxSizing: 'border-box',
			height: '1.75rem',
			maxWidth: '8rem',
			border: '1px solid #ccced1',
			borderRadius: '4px',
			background: '#fff',
			color: '#222',
			font: 'inherit',
			padding: '0 0.35rem',
		});
		for (const type of this._types) {
			const option = document.createElement('option');
			option.value = type.model;
			option.textContent = translate(this, type.label);
			select.appendChild(option);
		}
		select.addEventListener('mousedown', event => event.preventDefault());
		select.addEventListener('change', () => {
			this.set('blockType', select.value, { silent: true });
			this.fire('type', select.value);
		});
		this._select = select;
		host.appendChild(select);

		for (const descriptor of ACTIONS) {
			const button = document.createElement('button');
			button.type = 'button';
			button.textContent = descriptor.text;
			button.setAttribute('aria-label', translate(this, descriptor.label));
			button.setAttribute(BLOCK_TOOLBAR_ACTION_ATTRIBUTE, descriptor.action);
			Object.assign(button.style, {
				display: 'inline-flex',
				alignItems: 'center',
				justifyContent: 'center',
				boxSizing: 'border-box',
				width: '1.75rem',
				height: '1.75rem',
				padding: '0',
				border: '1px solid #ccced1',
				borderRadius: '4px',
				background: '#fff',
				color: '#222',
				cursor: 'pointer',
			});
			button.addEventListener('mousedown', event => event.preventDefault());
			button.addEventListener('click', event => {
				event.preventDefault();
				this.fire('execute', descriptor.action);
			});
			host.appendChild(button);
		}

		this._syncRovingTabindex();
		return host;
	}

	private _syncBlockType(): void {
		if (!this._select) return;
		const value = String(this.get('blockType') ?? 'paragraph');
		const hasOption = [...this._select.options].some(option => option.value === value);
		this._select.value = hasOption ? value : 'paragraph';
	}

	private _handleRovingKey(event: KeyboardEvent): boolean {
		const controls = this._focusableControls();
		if (controls.length === 0) return false;
		const current = controls.findIndex(
			control => control === document.activeElement || control.contains(document.activeElement),
		);
		const from = current >= 0 ? current : this._activeControlIndex;
		let next = from;

		if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = Math.min(controls.length - 1, from + 1);
		else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = Math.max(0, from - 1);
		else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = controls.length - 1;
		else return false;

		this._activeControlIndex = next;
		this._syncRovingTabindex();
		controls[next]?.focus();
		return true;
	}

	private _syncRovingTabindex(): void {
		const controls = this._focusableControls();
		if (controls.length === 0) return;
		if (this._activeControlIndex < 0 || this._activeControlIndex >= controls.length) this._activeControlIndex = 0;
		for (let index = 0; index < controls.length; index++) {
			controls[index]?.setAttribute('tabindex', index === this._activeControlIndex ? '0' : '-1');
		}
	}

	private _focusableControls(): HTMLElement[] {
		if (!this.element) return [];
		return [...this.element.querySelectorAll<HTMLElement>('select,button')].filter(control => {
			if (control.closest('[hidden], [aria-hidden="true"]')) return false;
			if (control instanceof HTMLButtonElement || control instanceof HTMLSelectElement) return !control.disabled;
			return true;
		});
	}
}

function nonOverlappingInsideTop(
	blockTop: number,
	blockHeight: number,
	toolbarHeight: number,
	maxTop: number,
	offset: number,
): number {
	const below = blockTop + blockHeight + offset;
	if (below <= maxTop) return below;
	const above = blockTop - toolbarHeight - offset;
	if (above >= 0) return above;
	return Math.max(0, Math.min(maxTop, below));
}

function clampLeftToViewport(
	left: number,
	toolbarWidth: number,
	containerRect: DOMRectReadOnly,
	viewportWidth: number,
): number {
	const viewportPadding = 8;
	const containerLeft = Number.isFinite(containerRect.left) ? containerRect.left : 0;
	const visibleWidth = viewportWidth || containerRect.width || toolbarWidth;
	const minLeft = 0;
	const maxLeft = Math.max(minLeft, visibleWidth - containerLeft - toolbarWidth - viewportPadding);
	return Math.max(minLeft, Math.min(maxLeft, left));
}
