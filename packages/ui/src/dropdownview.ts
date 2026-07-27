// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import ButtonView from './buttonview.js';
import ListView from './listview.js';
import type { ListItemDefinition } from './listitemview.js';
import View from './view.js';
import { themeVar } from './theme.js';

export default class DropdownView extends View {
	readonly buttonView: ButtonView;
	readonly listView: ListView;
	private _panel: HTMLElement | null = null;
	private _positionListenersActive = false;
	private _outsidePointerListenersActive = false;
	private _ignoreNextPanelFocusOut = false;
	private _panelPointerTimer: ReturnType<typeof setTimeout> | null = null;
	private readonly _boundPositionPanel = (): void => this._positionPanel();
	private readonly _boundCloseOnScroll = (event: Event): void => this._handleGlobalScroll(event);
	private readonly _boundPanelFocusOut = (event: FocusEvent): void => this._handlePanelFocusOut(event);
	private readonly _boundPanelPointerDown = (): void => this._markPanelPointerInteraction();
	private readonly _boundDocumentPointerDown = (event: Event): void => this._handleDocumentPointerDown(event);

	constructor(locale?: Locale, items: readonly ListItemDefinition[] = []) {
		super();
		this.buttonView = new ButtonView(locale);
		this.buttonView.set({ label: 'Dropdown', tooltip: true, withText: true });
		this.listView = new ListView(locale, items);
		this.registerChild(this.buttonView);
		this.registerChild(this.listView);
		this.set({ isOpen: false, locale });
		this.buttonView.on('execute', () => this.toggle());
		this.listView.on('execute', (_info, value, item) => {
			this.fire('execute', value, item);
			this.close();
		});
	}

	setItems(items: readonly ListItemDefinition[]): void {
		this.listView.setItems(items);
	}

	open(): void {
		if (!this.element) this.render();
		if (!this._panel) return;
		this._mountPanel();
		this.set('isOpen', true);
		this._panel.hidden = false;
		this._panel.style.display = 'block';
		this._positionPanel();
		this._attachPositionListeners();
		this._attachOutsidePointerListeners();
		this.buttonView.element?.setAttribute('aria-expanded', 'true');
		this.listView.focus();
	}

	close(): void {
		this.set('isOpen', false);
		this._detachPositionListeners();
		this._detachOutsidePointerListeners();
		if (this._panel) {
			this._panel.hidden = true;
			this._panel.style.display = 'none';
		}
		this.buttonView.element?.setAttribute('aria-expanded', 'false');
	}

	toggle(): void {
		if (this.isOpen) this.close();
		else this.open();
	}

	get isOpen(): boolean {
		return Boolean(this.get('isOpen')) && !!this._panel && !this._panel.hidden;
	}

	override destroy(): void {
		this._detachPositionListeners();
		this._detachOutsidePointerListeners();
		const panel = this._panel;
		this._panel = null;
		if (this._panelPointerTimer !== null) {
			clearTimeout(this._panelPointerTimer);
			this._panelPointerTimer = null;
		}
		if (panel?.parentNode) {
			panel.removeEventListener('pointerdown', this._boundPanelPointerDown);
			panel.removeEventListener('mousedown', this._boundPanelPointerDown);
			panel.removeEventListener('focusout', this._boundPanelFocusOut);
			panel.parentNode.removeChild(panel);
		}
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-dropdown';
		Object.assign(host.style, { display: 'inline-flex', position: 'relative' });
		this.buttonView.render();
		if (this.buttonView.element) {
			this.buttonView.element.setAttribute('aria-haspopup', 'listbox');
			this.buttonView.element.setAttribute('aria-expanded', 'false');
			host.appendChild(this.buttonView.element);
		}
		const panel = document.createElement('div');
		panel.className = 'ck ck-dropdown__panel';
		panel.hidden = true;
		Object.assign(panel.style, {
			position: 'fixed',
			top: '0',
			left: '0',
			display: 'none',
			minWidth: '12rem',
			border: `1px solid ${themeVar('panelBorder')}`,
			borderRadius: themeVar('borderRadius'),
			background: themeVar('panelBackground'),
			boxShadow: themeVar('panelShadow'),
			zIndex: '90',
		});
		panel.addEventListener('keydown', event => {
			if (event.key === 'Escape') {
				event.preventDefault();
				this.close();
				this.buttonView.focus();
			}
		});
		panel.addEventListener('focusout', this._boundPanelFocusOut);
		panel.addEventListener('pointerdown', this._boundPanelPointerDown);
		panel.addEventListener('mousedown', this._boundPanelPointerDown);
		this.listView.render();
		if (this.listView.element) panel.appendChild(this.listView.element);
		this._panel = panel;
		this._mountPanel();
		return host;
	}

	private _mountPanel(): void {
		if (!this._panel) return;
		const target = document.body ?? this.element;
		if (!target || this._panel.parentElement === target) return;
		target.appendChild(this._panel);
	}

	private _positionPanel(): void {
		if (!this._panel || !this.element) return;
		const anchor = this.buttonView.element ?? this.element;
		const rect = anchor.getBoundingClientRect();
		const viewportWidth = document.documentElement?.clientWidth || window.innerWidth || 1024;
		const viewportHeight = document.documentElement?.clientHeight || window.innerHeight || 768;
		const gap = 2;
		const panelWidth = Math.max(this._panel.offsetWidth || 0, this._panel.scrollWidth || 0, 192, rect.width);
		const panelHeight = Math.max(this._panel.offsetHeight || 0, this.listView.element?.offsetHeight || 0);
		const left = Math.max(0, Math.min(rect.left, viewportWidth - panelWidth));
		const belowTop = rect.bottom + gap;
		const aboveTop = rect.top - panelHeight - gap;
		const fitsBelow = belowTop + panelHeight <= viewportHeight;
		const fitsAbove = aboveTop >= 0;
		const top = fitsBelow
			? belowTop
			: fitsAbove
				? aboveTop
				: Math.max(0, Math.min(belowTop, viewportHeight - panelHeight));

		this._panel.dataset.editorCloneDropdownPlacement = fitsBelow || !fitsAbove ? 'bottom' : 'top';
		this._panel.style.top = `${Math.round(top)}px`;
		this._panel.style.left = `${Math.round(left)}px`;
		this._panel.style.minWidth = `${Math.max(192, rect.width)}px`;
	}

	private _attachPositionListeners(): void {
		if (this._positionListenersActive) return;
		this._positionListenersActive = true;
		window.addEventListener('resize', this._boundPositionPanel);
		window.addEventListener('scroll', this._boundCloseOnScroll, true);
	}

	private _detachPositionListeners(): void {
		if (!this._positionListenersActive) return;
		this._positionListenersActive = false;
		window.removeEventListener('resize', this._boundPositionPanel);
		window.removeEventListener('scroll', this._boundCloseOnScroll, true);
	}

	private _attachOutsidePointerListeners(): void {
		if (this._outsidePointerListenersActive) return;
		this._outsidePointerListenersActive = true;
		document.addEventListener('pointerdown', this._boundDocumentPointerDown, true);
		document.addEventListener('mousedown', this._boundDocumentPointerDown, true);
	}

	private _detachOutsidePointerListeners(): void {
		if (!this._outsidePointerListenersActive) return;
		this._outsidePointerListenersActive = false;
		document.removeEventListener('pointerdown', this._boundDocumentPointerDown, true);
		document.removeEventListener('mousedown', this._boundDocumentPointerDown, true);
	}

	private _handleDocumentPointerDown(event: Event): void {
		if (!this.isOpen) return;
		const target = event.target;
		if (!(target instanceof Node)) {
			this.close();
			return;
		}
		if (this.element?.contains(target) || this._panel?.contains(target)) return;
		this.close();
	}

	private _handleGlobalScroll(event: Event): void {
		if (!this.isOpen) return;
		const target = event.target;
		if (target instanceof Node && (this._panel?.contains(target) || this.element?.contains(target))) {
			this._positionPanel();
			return;
		}
		this.close();
	}

	private _handlePanelFocusOut(event: FocusEvent): void {
		if (this._ignoreNextPanelFocusOut) return;
		const next = event.relatedTarget;
		if (next instanceof Node && this._panel?.contains(next)) return;
		this.close();
	}

	private _markPanelPointerInteraction(): void {
		this._ignoreNextPanelFocusOut = true;
		if (this._panelPointerTimer !== null) clearTimeout(this._panelPointerTimer);
		this._panelPointerTimer = setTimeout(() => {
			this._ignoreNextPanelFocusOut = false;
			this._panelPointerTimer = null;
		}, 0);
	}
}
