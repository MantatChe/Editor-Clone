// SPDX-License-Identifier: MIT

import {
	FocusCycler,
	FocusTracker,
	uid,
	type FocusableView,
	type FocusableViewsCollection,
	type Locale,
} from '@editor-clone/utils';
import { applyUiLanguageAttributes } from './i18n/direction.js';
import ButtonView from './buttonview.js';
import { translate } from './i18n/translate.js';
import { themeVar } from './theme.js';
import View from './view.js';
import ViewCollection from './viewcollection.js';

export type ToolbarGroupItem = View | '|';

/**
 * A set of controls that stays together as one toolbar layout/overflow unit.
 *
 * `name` is optional. When omitted, the group remains semantically grouped but
 * does not invent an accessible label on behalf of the integration.
 */
export interface ToolbarGroup {
	readonly name?: string;
	readonly items: ReadonlyArray<ToolbarGroupItem>;
	/** Renders the group behind one popup trigger instead of inline. */
	readonly dropdown?: boolean;
	/** Stable integration identifier used by the trigger and popup panel. */
	readonly id?: string;
	/** Tooltip shown by a dropdown group trigger. */
	readonly tooltip?: string;
	/** Inline SVG displayed by a dropdown group trigger. */
	readonly icon?: string;
}

export type ToolbarItem = View | '|' | '-' | ToolbarGroup;
export type ToolbarLocale = Locale;

class ToolbarGroupView extends View {
	private readonly _group: ToolbarGroup;
	private _buttonView: ButtonView | null = null;
	private _panel: HTMLElement | null = null;
	private _isOpen = false;
	private readonly _handleOutsidePointer = (event: Event): void => {
		if (!this._isOpen) return;
		const target = event.target;
		if (!(target instanceof Node)) {
			this.close();
			return;
		}
		if (this.element?.contains(target) || this._panel?.contains(target)) return;
		this.close();
	};
	private readonly _handleViewportChange = (): void => {
		if (this._isOpen) this._positionPanel();
	};

	constructor(group: ToolbarGroup) {
		super();
		this._group = group;
	}

	protected override createElement(): HTMLElement {
		if (this._group.dropdown) return this._createDropdownElement();

		const element = document.createElement('div');
		element.className = 'ck ck-toolbar__group';
		element.setAttribute('role', 'group');
		const name = normalizeToolbarGroupName(this._group.name);
		if (name) element.setAttribute('aria-label', name);
		styleToolbarGroup(element);

		for (const item of this._group.items) {
			if (item === '|') {
				const separator = document.createElement('span');
				separator.className = 'ck ck-toolbar__separator ck-toolbar__group-separator';
				separator.setAttribute('role', 'separator');
				separator.setAttribute('aria-orientation', 'vertical');
				styleSeparator(separator);
				element.appendChild(separator);
				continue;
			}

			item.render();
			if (!item.element) continue;
			item.element.classList.add('ck-toolbar__group-item');
			this.registerChild(item);
			element.appendChild(item.element);
		}

		return element;
	}

	open(): void {
		if (!this._panel || !this._buttonView?.element) return;
		this._mountPanel();
		this._isOpen = true;
		this._panel.hidden = false;
		this._panel.style.display = 'flex';
		this._buttonView.element.setAttribute('aria-expanded', 'true');
		this._positionPanel();
		document.addEventListener('pointerdown', this._handleOutsidePointer, true);
		document.addEventListener('mousedown', this._handleOutsidePointer, true);
		window.addEventListener('resize', this._handleViewportChange);
		window.addEventListener('scroll', this._handleViewportChange, true);
		findToolbarFocusableElements(this._panel)[0]?.focus();
	}

	close(restoreFocus = false): void {
		this._isOpen = false;
		if (this._panel) {
			this._panel.hidden = true;
			this._panel.style.display = 'none';
		}
		this._buttonView?.element?.setAttribute('aria-expanded', 'false');
		document.removeEventListener('pointerdown', this._handleOutsidePointer, true);
		document.removeEventListener('mousedown', this._handleOutsidePointer, true);
		window.removeEventListener('resize', this._handleViewportChange);
		window.removeEventListener('scroll', this._handleViewportChange, true);
		if (restoreFocus) this._buttonView?.focus();
	}

	override destroy(): void {
		this.close();
		this._panel?.remove();
		this._panel = null;
		this._buttonView = null;
		super.destroy();
	}

	private _createDropdownElement(): HTMLElement {
		const host = document.createElement('span');
		host.className = 'ck ck-toolbar__group-dropdown';
		Object.assign(host.style, {
			display: 'inline-flex',
			position: 'relative',
			flex: '0 0 auto',
		});

		const id = normalizeToolbarGroupId(this._group.id || this._group.name);
		const label =
			normalizeToolbarGroupName(this._group.name) ||
			normalizeToolbarGroupName(this._group.tooltip) ||
			'Toolbar group';
		const tooltip = normalizeToolbarGroupName(this._group.tooltip) || label;
		const panelId = `editor-clone-toolbar-group-panel-${uid()}`;
		const button = new ButtonView();
		button.set({
			label,
			icon: this._group.icon ?? '',
			withText: !this._group.icon,
			tooltip,
		});
		button.render();
		this.registerChild(button);
		this._buttonView = button;
		if (button.element) {
			button.element.setAttribute('aria-haspopup', 'toolbar');
			button.element.setAttribute('aria-expanded', 'false');
			button.element.setAttribute('aria-controls', panelId);
			if (id) button.element.dataset.editorCloneToolbarGroup = id;
			host.appendChild(button.element);
		}
		this.listenTo(button, 'execute', () => {
			if (this._isOpen) this.close(true);
			else this.open();
		});

		const panel = document.createElement('div');
		panel.id = panelId;
		panel.className = 'ck ck-toolbar__group-panel';
		panel.hidden = true;
		panel.setAttribute('role', 'toolbar');
		panel.setAttribute('aria-label', `${label} tools`);
		if (id) panel.dataset.editorCloneToolbarGroupPanel = id;
		Object.assign(panel.style, {
			position: 'fixed',
			top: '0',
			left: '0',
			display: 'none',
			alignItems: 'center',
			gap: '0.25rem',
			padding: '0.25rem',
			border: `1px solid ${themeVar('panelBorder')}`,
			borderRadius: themeVar('borderRadius'),
			background: themeVar('panelBackground'),
			boxShadow: themeVar('panelShadow'),
			zIndex: '100',
		});
		panel.addEventListener('keydown', event => this._handlePanelKeydown(event));

		for (const item of this._group.items) {
			if (item === '|') {
				const separator = document.createElement('span');
				separator.className = 'ck ck-toolbar__separator ck-toolbar__group-separator';
				separator.setAttribute('role', 'separator');
				separator.setAttribute('aria-orientation', 'vertical');
				styleSeparator(separator);
				panel.appendChild(separator);
				continue;
			}
			item.render();
			if (!item.element) continue;
			item.element.classList.add('ck-toolbar__group-item');
			this.registerChild(item);
			this.listenTo(item, 'execute', () => this.close());
			panel.appendChild(item.element);
		}

		this._panel = panel;
		this._mountPanel();
		return host;
	}

	private _mountPanel(): void {
		if (!this._panel) return;
		const target = document.body ?? this.element;
		if (target && this._panel.parentElement !== target) target.appendChild(this._panel);
	}

	private _positionPanel(): void {
		const panel = this._panel;
		const button = this._buttonView?.element;
		if (!panel || !button) return;
		const rect = button.getBoundingClientRect();
		const viewportWidth = document.documentElement.clientWidth || window.innerWidth || 1024;
		const viewportHeight = document.documentElement.clientHeight || window.innerHeight || 768;
		const panelWidth = Math.max(panel.offsetWidth, panel.scrollWidth, rect.width);
		const panelHeight = Math.max(panel.offsetHeight, panel.scrollHeight);
		const below = rect.bottom + 2;
		const above = rect.top - panelHeight - 2;
		const fitsBelow = below + panelHeight <= viewportHeight;
		const top = fitsBelow || above < 0 ? below : above;
		panel.dataset.editorCloneToolbarGroupPlacement = fitsBelow || above < 0 ? 'bottom' : 'top';
		panel.style.left = `${Math.round(Math.max(0, Math.min(rect.left, viewportWidth - panelWidth)))}px`;
		panel.style.top = `${Math.round(Math.max(0, top))}px`;
	}

	private _handlePanelKeydown(event: KeyboardEvent): void {
		if (event.key === 'Escape') {
			event.preventDefault();
			this.close(true);
			return;
		}
		const focusables = findToolbarFocusableElements(this._panel!);
		if (focusables.length === 0) return;
		const current = Math.max(0, focusables.indexOf(document.activeElement as HTMLElement));
		let next = current;
		if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % focusables.length;
		else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
			next = (current - 1 + focusables.length) % focusables.length;
		} else if (event.key === 'Home') next = 0;
		else if (event.key === 'End') next = focusables.length - 1;
		else return;
		event.preventDefault();
		focusables[next]?.focus();
	}
}

class ToolbarFocusables {
	private readonly _entries: FocusableView[] = [];

	reset(entries: FocusableView[]): void {
		this._entries.length = 0;
		this._entries.push(...entries);
	}

	get length(): number {
		return this._entries.length;
	}

	get(index: number): FocusableView | undefined {
		return this._entries[index];
	}
}

/**
 * Horizontal toolbar with separators, optional line breaks, and overflow menu.
 *
 * Arrow-key navigation follows ARIA APG toolbar roving `tabindex` pattern.
 * Pressing Escape fires an `escape` event for P0-S12 editor focus-return wiring.
 *
 * @see https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/
 */
export default class ToolbarView extends View {
	readonly items: ViewCollection = new ViewCollection((type, items) =>
		this._onItemsCollectionChange(type, items),
	);
	readonly focusTracker: FocusTracker = new FocusTracker();
	readonly focusCycler: FocusCycler;
	readonly itemsConfig: ToolbarItem[] = [];

	private readonly _focusables = new ToolbarFocusables();
	private readonly _trackedElements: HTMLElement[] = [];
	private readonly _itemMainParents = new WeakMap<HTMLElement, HTMLElement>();
	private readonly _itemNaturalWidths = new WeakMap<HTMLElement, number>();
	private readonly _overflowRegionId = `editor-clone-toolbar-overflow-${uid()}`;
	private _resizeObserver: ResizeObserver | null = null;
	private _overflowButton: HTMLButtonElement | null = null;
	private _mainRegion: HTMLElement | null = null;
	private _overflowRegion: HTMLElement | null = null;
	private _overflowItemsRegion: HTMLElement | null = null;
	private _overflowExpanded = false;
	private _visibleCount = Number.POSITIVE_INFINITY;
	private _syncingItemsCollection = false;

	constructor(locale?: Locale) {
		super();
		this.set({
			locale,
			label: translate(locale, 'Editor toolbar'),
			wrapAround: false,
		});
		this.focusCycler = new FocusCycler({
			focusables: this._focusables,
			focusTracker: this.focusTracker,
			wrapAround: false,
		});
		this.on('change:label', () => this._syncAriaLabel());
		this.on('change:locale', () => this._syncUiLanguageAttributes());
		this.on('change:wrapAround', () => {
			this.focusCycler.wrapAround = Boolean(this.get('wrapAround'));
		});
	}

	get focusables(): FocusableViewsCollection {
		if (this.isRendered && !this.isDestroyed) this._refreshFocusables();
		return this._focusables;
	}

	getHeight(): number {
		const element = this.element;
		if (!element) return 0;

		const rectHeight = element.getBoundingClientRect().height;
		if (rectHeight > 0) return rectHeight;

		return element.offsetHeight;
	}

	setItems(items: ReadonlyArray<ToolbarItem>): void {
		this.itemsConfig.length = 0;
		this.itemsConfig.push(...items);
		if (this.isRendered) this._rebuild();
	}

	override render(): void {
		if (this.isRendered) return;

		super.render();
		if (!this.element) return;

		this._mainRegion = this.element.querySelector('.ck-toolbar__items');
		this._overflowRegion = this.element.querySelector('.ck-toolbar__overflow');
		this._overflowButton = this.element.querySelector('.ck-toolbar__overflow-button');
		this._overflowItemsRegion = this.element.querySelector('.ck-toolbar__overflow-items');

		this._syncUiLanguageAttributes();
		this._syncAriaLabel();
		this._rebuild();
		this._setupOverflowObserver();
		this.element.addEventListener('keydown', this._onKeyDown);
		this.element.addEventListener('mousedown', this._onMouseDown);
		this._overflowButton?.addEventListener('click', this._onOverflowButtonClick);
	}

	override destroy(): void {
		if (this.isDestroyed) return;

		this._resizeObserver?.disconnect();
		this._resizeObserver = null;
		this.element?.removeEventListener('keydown', this._onKeyDown);
		this.element?.removeEventListener('mousedown', this._onMouseDown);
		this._overflowButton?.removeEventListener('click', this._onOverflowButtonClick);

		for (const el of this._trackedElements) this.focusTracker.remove(el);
		this._trackedElements.length = 0;
		this.focusTracker.destroy();

		for (const view of [...this.items]) {
			if (!view.isDestroyed) view.destroy();
		}
		this._syncingItemsCollection = true;
		try {
			this.items.clear();
		} finally {
			this._syncingItemsCollection = false;
		}
		this.itemsConfig.length = 0;

		this._mainRegion = null;
		this._overflowRegion = null;
		this._overflowItemsRegion = null;
		this._overflowButton = null;
		this._overflowExpanded = false;
		this._visibleCount = Number.POSITIVE_INFINITY;
		this._focusables.reset([]);

		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const toolbar = document.createElement('div');
		toolbar.className = 'ck ck-toolbar';
		toolbar.setAttribute('role', 'toolbar');
		toolbar.setAttribute('aria-orientation', 'horizontal');
		styleToolbar(toolbar);

		const items = document.createElement('div');
		items.className = 'ck ck-toolbar__items';
		styleToolbarItems(items);
		toolbar.appendChild(items);

		const overflow = document.createElement('div');
		overflow.className = 'ck ck-toolbar__overflow';
		overflow.hidden = true;
		styleOverflowRegion(overflow);

		const overflowButton = document.createElement('button');
		overflowButton.type = 'button';
		overflowButton.className = 'ck ck-button ck-toolbar__overflow-button';
		overflowButton.name = 'editor-clone-button-more-actions';
		overflowButton.setAttribute('aria-label', translate(this, 'More actions'));
		overflowButton.setAttribute('aria-haspopup', 'true');
		overflowButton.setAttribute('aria-expanded', 'false');
		overflowButton.setAttribute('aria-controls', this._overflowRegionId);
		overflowButton.textContent = '…';
		styleOverflowButton(overflowButton);
		overflow.appendChild(overflowButton);

		const overflowItems = document.createElement('div');
		overflowItems.className = 'ck ck-toolbar__overflow-items';
		overflowItems.id = this._overflowRegionId;
		overflowItems.hidden = true;
		styleToolbarItems(overflowItems);
		overflow.appendChild(overflowItems);
		toolbar.appendChild(overflow);

		return toolbar;
	}

	/**
	 * Roving `tabindex` keyboard navigation per ARIA APG toolbar pattern.
	 *
	 * @see https://www.w3.org/WAI/ARIA/apg/patterns/toolbar/
	 */
	private readonly _onKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape') {
			event.preventDefault();
			this.fire('escape');
			return;
		}

		this._refreshFocusables();
		const focusables = this._getNavigationFocusables();
		if (focusables.length === 0) return;

		const isRtl = this._isRtl();

		switch (event.key) {
			case 'ArrowRight':
				if (isRtl) this.focusCycler.focusPrevious();
				else this.focusCycler.focusNext();
				break;
			case 'ArrowDown':
				this.focusCycler.focusNext();
				break;
			case 'ArrowLeft':
				if (isRtl) this.focusCycler.focusNext();
				else this.focusCycler.focusPrevious();
				break;
			case 'ArrowUp':
				this.focusCycler.focusPrevious();
				break;
			case 'Home':
				this.focusCycler.focusFirst();
				break;
			case 'End':
				this.focusCycler.focusLast();
				break;
			default:
				return;
		}

		event.preventDefault();
		this._syncRovingTabindexFromFocus(focusables);
	};

	private readonly _onMouseDown = (event: MouseEvent): void => {
		const target = event.target;
		if (!(target instanceof HTMLElement)) return;
		if (target.closest(TOOLBAR_FOCUSABLE_SELECTOR)) return;
		event.preventDefault();
	};

	private readonly _onOverflowButtonClick = (): void => {
		this.setOverflowExpanded(!this._overflowExpanded);
		this._overflowButton?.focus();
	};

	/**
	 * Expands or collapses additional toolbar items without removing the overflow
	 * trigger from the keyboard tab order.
	 */
	setOverflowExpanded(expanded: boolean): void {
		const hosts = this._collectItemHosts();
		const overflowing = this._visibleCount < hosts.length;
		this._overflowExpanded = overflowing && expanded;
		this._applyOverflow();
	}

	get isOverflowExpanded(): boolean {
		return this._overflowExpanded;
	}

	private _rebuild(): void {
		if (
			!this._mainRegion ||
			!this._overflowRegion ||
			!this._overflowItemsRegion ||
			!this._overflowButton
		) return;

		this._syncingItemsCollection = true;
		try {
			for (const view of [...this.items]) {
				this.unregisterChild(view);
				view.destroy();
			}
			this.items.clear();

			for (const el of this._trackedElements) {
				this.focusTracker.remove(el);
			}
			this._trackedElements.length = 0;

			this._mainRegion.innerHTML = '';
			this._overflowItemsRegion.innerHTML = '';
			this._overflowItemsRegion.id = this._overflowRegionId;
			this._overflowButton.setAttribute('aria-controls', this._overflowRegionId);

			const itemViews: View[] = [];
			let rowContainer!: HTMLElement;

			const startRow = (): void => {
				rowContainer = document.createElement('div');
				rowContainer.className = 'ck ck-toolbar__items ck-toolbar__row';
				styleToolbarRow(rowContainer);
				this._mainRegion!.appendChild(rowContainer);
			};

			startRow();

			for (const configuredEntry of this.itemsConfig) {
				const entry = isToolbarGroup(configuredEntry)
					? new ToolbarGroupView(configuredEntry)
					: configuredEntry;
				if (entry === '-') {
					startRow();
					continue;
				}

				if (entry === '|') {
					const sep = document.createElement('span');
					sep.className = 'ck ck-toolbar__separator';
					sep.setAttribute('role', 'separator');
					sep.setAttribute('aria-orientation', 'vertical');
					styleSeparator(sep);
					rowContainer.appendChild(sep);
					continue;
				}

				entry.render();
				if (!entry.element) continue;
				entry.element.classList.add('ck-toolbar__item');
				rowContainer.appendChild(entry.element);
				this._itemMainParents.set(entry.element, rowContainer);
				this.items.add(entry);
				this.registerChild(entry);
				itemViews.push(entry);
				this.focusTracker.add(entry.element);
				this._trackedElements.push(entry.element);
			}

			this.focusTracker.add(this._overflowButton);
			this._trackedElements.push(this._overflowButton);
		} finally {
			this._syncingItemsCollection = false;
		}

		this._visibleCount = Number.POSITIVE_INFINITY;
		this._applyOverflow();
		this._refreshFocusables();
		this._applyRovingTabindex(0, this._getNavigationFocusables());
	}

	private _onItemsCollectionChange(type: string, views: readonly View[]): void {
		if (this._syncingItemsCollection || this.isDestroyed) return;
		if (!this.isRendered || !this._mainRegion || !this._overflowRegion || !this._overflowButton) return;

		if (type === 'remove' || type === 'clear') {
			for (const view of views) this._removeRenderedItemView(view);
		} else if (type === 'add') {
			for (const view of views) this._attachExternallyAddedItemView(view);
		}

		this._applyOverflow();
	}

	private _removeRenderedItemView(view: View): void {
		this.unregisterChild(view);
		if (view.element) {
			this.focusTracker.remove(view.element);
			this._untrackElement(view.element);
			this._itemMainParents.delete(view.element);
			view.element.remove();
		}
		const configIndex = this.itemsConfig.indexOf(view);
		if (configIndex >= 0) this.itemsConfig.splice(configIndex, 1);
		if (!view.isDestroyed) view.destroy();
	}

	private _attachExternallyAddedItemView(view: View): void {
		if (this.itemsConfig.indexOf(view) < 0) this.itemsConfig.push(view);
		if (!view.element) view.render();
		if (!view.element) return;
		view.element.classList.add('ck-toolbar__item');
		const row = this._ensureMainRow();
		row.appendChild(view.element);
		this._itemMainParents.set(view.element, row);
		this.registerChild(view);
		this.focusTracker.add(view.element);
		this._trackedElements.push(view.element);
	}

	private _untrackElement(element: HTMLElement): void {
		const index = this._trackedElements.indexOf(element);
		if (index >= 0) this._trackedElements.splice(index, 1);
	}

	private _setupOverflowObserver(): void {
		if (typeof ResizeObserver === 'undefined' || !this.element) return;

		this._resizeObserver = new ResizeObserver(() => this._updateOverflowCount());
		this._resizeObserver.observe(this.element);
		this._updateOverflowCount();
	}

	private _updateOverflowCount(): void {
		if (!this.element) return;

		const itemElements = this._collectItemHosts();
		const availableWidth = this.element.clientWidth;
		if (availableWidth <= 0 || itemElements.length === 0) {
			this._visibleCount = itemElements.length;
			this._applyOverflow();
			return;
		}

		const contentWidth = Math.max(
			0,
			availableWidth -
				readHorizontalBoxLength(this.element, 'paddingLeft') -
				readHorizontalBoxLength(this.element, 'paddingRight'),
		);
		const itemGap = this._mainRegion
			? readFlexGap(this._mainRegion.querySelector<HTMLElement>('.ck-toolbar__row'))
			: 0;
		const itemWidths = itemElements.map(element => this._readNaturalItemWidth(element));
		const allItemsWidth =
			itemWidths.reduce((sum, width) => sum + width, 0) +
			itemGap * Math.max(0, itemWidths.length - 1);

		if (allItemsWidth <= contentWidth) {
			this._visibleCount = itemElements.length;
			this._applyOverflow();
			return;
		}

		const overflowButtonWidth = this._readOverflowButtonWidth();
		const toolbarGap = readFlexGap(this.element);
		const widthForItems = Math.max(0, contentWidth - overflowButtonWidth - toolbarGap);
		let occupiedWidth = 0;
		let visibleCount = 0;

		for (const width of itemWidths) {
			const nextWidth = occupiedWidth + (visibleCount > 0 ? itemGap : 0) + width;
			if (nextWidth > widthForItems) break;
			occupiedWidth = nextWidth;
			visibleCount++;
		}

		this._visibleCount = visibleCount;
		this._applyOverflow();
	}

	private _readNaturalItemWidth(element: HTMLElement): number {
		const measured = element.getBoundingClientRect().width || element.offsetWidth;
		if (measured > 0) {
			this._itemNaturalWidths.set(element, measured);
			return measured;
		}
		return this._itemNaturalWidths.get(element) ?? 0;
	}

	private _readOverflowButtonWidth(): number {
		if (!this._overflowButton) return 0;
		const measured =
			this._overflowButton.getBoundingClientRect().width ||
			this._overflowButton.offsetWidth;
		return measured > 0 ? measured : 32;
	}

	private _applyOverflow(): void {
		if (
			!this._mainRegion ||
			!this._overflowRegion ||
			!this._overflowItemsRegion ||
			!this._overflowButton
		) return;

		const hosts = this._collectItemHosts();
		const overflowing = this._visibleCount < hosts.length;
		if (!overflowing) this._overflowExpanded = false;

		hosts.forEach((host, index) => {
			if (index < this._visibleCount) {
				const mainParent = this._itemMainParents.get(host) ?? this._ensureMainRow();
				if (host.parentNode !== mainParent) mainParent.appendChild(host);
				host.hidden = false;
			} else {
				this._overflowItemsRegion!.appendChild(host);
				host.hidden = !this._overflowExpanded;
			}
		});

		this._overflowRegion.hidden = !overflowing;
		this._overflowRegion.style.display = overflowing ? 'flex' : 'none';
		this._overflowRegion.style.pointerEvents = overflowing ? 'auto' : 'none';
		this._overflowItemsRegion.hidden = !overflowing || !this._overflowExpanded;
		this._overflowButton.hidden = !overflowing;
		this._overflowButton.setAttribute('aria-expanded', this._overflowExpanded ? 'true' : 'false');
		this._syncOverflowButtonLabel();

		this._refreshFocusables();
		const focusables = this._getNavigationFocusables();
		if (focusables.length === 0) return;

		let anchorIndex = focusables.findIndex(el => el.getAttribute('tabindex') === '0');
		if (anchorIndex < 0) anchorIndex = 0;

		const anchor = focusables[anchorIndex];
		if (anchor?.hidden || anchor?.closest('[hidden]')) {
			anchorIndex = 0;
		}

		this._applyRovingTabindex(anchorIndex, focusables);
	}

	private _collectItemHosts(): HTMLElement[] {
		return [...this.items].map(view => view.element).filter((el): el is HTMLElement => el !== null);
	}

	private _ensureMainRow(): HTMLElement {
		if (!this._mainRegion) throw new Error('ToolbarView main region is not rendered.');
		const existing = this._mainRegion.querySelector<HTMLElement>('.ck-toolbar__row');
		if (existing) return existing;
		const row = document.createElement('div');
		row.className = 'ck ck-toolbar__items ck-toolbar__row';
		styleToolbarRow(row);
		this._mainRegion.appendChild(row);
		return row;
	}

	private _refreshFocusables(): void {
		const entries: FocusableView[] = [];
		const hosts = this._collectItemHosts();
		const overflowing = this._visibleCount < hosts.length;

		for (const view of this.items) {
			if (!view.element) continue;
			if (isHiddenToolbarElement(view.element)) continue;
			for (const focusable of findToolbarFocusableElements(view.element)) {
				entries.push({ element: focusable, focus: () => focusable.focus() });
			}
		}

		if (overflowing && this._overflowButton && !this._overflowButton.hidden) {
			entries.push({
				element: this._overflowButton,
				focus: () => this._overflowButton!.focus(),
			});
		}

		this._focusables.reset(entries);
		this.focusCycler.wrapAround = Boolean(this.get('wrapAround'));
	}

	private _getNavigationFocusables(): HTMLElement[] {
		const result: HTMLElement[] = [];
		for (let i = 0; i < this._focusables.length; i++) {
			const entry = this._focusables.get(i);
			if (entry?.element) result.push(entry.element);
		}
		return result;
	}

	private _syncRovingTabindexFromFocus(focusables: HTMLElement[]): void {
		const active = document.activeElement;
		const index = focusables.findIndex(el => el === active || el.contains(active));
		if (index >= 0) this._applyRovingTabindex(index, focusables);
	}

	private _isRtl(): boolean {
		if (!this.element) return false;
		return getComputedStyle(this.element).direction === 'rtl';
	}

	private _applyRovingTabindex(activeIndex: number, focusables: HTMLElement[]): void {
		focusables.forEach((el, index) => {
			el.setAttribute('tabindex', index === activeIndex ? '0' : '-1');
		});
	}

	private _syncUiLanguageAttributes(): void {
		if (!this.element) return;
		applyUiLanguageAttributes(this.element, this);
		this._syncOverflowButtonLabel();
	}

	private _syncOverflowButtonLabel(): void {
		this._overflowButton?.setAttribute('aria-label', translate(this, 'More actions'));
	}

	private _syncAriaLabel(): void {
		if (!this.element) return;
		const label = String(this.get('label') ?? '');
		if (label) this.element.setAttribute('aria-label', label);
		else this.element.removeAttribute('aria-label');
	}
}

function readFlexGap(element: HTMLElement | null): number {
	if (!element) return 0;
	const style = getComputedStyle(element);
	return readCssLength(style.columnGap || style.gap, element);
}

function readHorizontalBoxLength(
	element: HTMLElement,
	property: 'paddingLeft' | 'paddingRight',
): number {
	return readCssLength(getComputedStyle(element)[property], element);
}

function readCssLength(value: string, element: HTMLElement): number {
	const numericValue = Number.parseFloat(value);
	if (!Number.isFinite(numericValue)) return 0;
	if (value.endsWith('rem')) {
		const rootFontSize = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
		return numericValue * (Number.isFinite(rootFontSize) && rootFontSize > 0 ? rootFontSize : 16);
	}
	if (value.endsWith('em')) {
		const fontSize = Number.parseFloat(getComputedStyle(element).fontSize);
		return numericValue * (Number.isFinite(fontSize) && fontSize > 0 ? fontSize : 16);
	}
	return numericValue;
}

function styleToolbar(toolbar: HTMLElement): void {
	Object.assign(toolbar.style, {
		display: 'flex',
		alignItems: 'center',
		gap: '0.25rem',
		boxSizing: 'border-box',
		width: '100%',
		minHeight: '2.5rem',
		padding: '0.25rem',
		border: `1px solid ${themeVar('panelBorder')}`,
		borderBottom: '0',
		borderRadius: `${themeVar('borderRadius')} ${themeVar('borderRadius')} 0 0`,
		background: themeVar('panelBackground'),
		overflowX: 'auto',
		overflowY: 'visible',
	});
}

function styleToolbarItems(container: HTMLElement): void {
	Object.assign(container.style, {
		display: 'flex',
		flexDirection: 'column',
		alignItems: 'stretch',
		gap: '0.25rem',
		flex: '1 1 auto',
		minWidth: '0',
		maxWidth: '100%',
		boxSizing: 'border-box',
	});
}

function styleOverflowRegion(container: HTMLElement): void {
	Object.assign(container.style, {
		alignItems: 'stretch',
		flex: '0 1 auto',
		flexDirection: 'column',
		gap: '0.25rem',
		minWidth: '2rem',
	});
}

function styleToolbarRow(container: HTMLElement): void {
	Object.assign(container.style, {
		display: 'flex',
		alignItems: 'center',
		gap: '0.25rem',
		flexWrap: 'wrap',
		overflowX: 'auto',
		minWidth: '0',
		width: '100%',
		boxSizing: 'border-box',
	});
}

function styleToolbarGroup(container: HTMLElement): void {
	Object.assign(container.style, {
		display: 'inline-flex',
		alignItems: 'center',
		gap: '0.25rem',
		flex: '0 0 auto',
		minWidth: '0',
		boxSizing: 'border-box',
	});
}

function styleOverflowButton(button: HTMLButtonElement): void {
	Object.assign(button.style, {
		display: 'inline-flex',
		alignItems: 'center',
		justifyContent: 'center',
		boxSizing: 'border-box',
		minWidth: '2rem',
		width: '2rem',
		height: '2rem',
		padding: '0',
		margin: '0',
		border: `1px solid ${themeVar('buttonBorder')}`,
		borderRadius: themeVar('borderRadius'),
		background: themeVar('buttonBackground'),
		color: themeVar('buttonText'),
		font: 'inherit',
		fontSize: '14px',
		lineHeight: '1',
		cursor: 'pointer',
	});
}

function styleSeparator(separator: HTMLElement): void {
	Object.assign(separator.style, {
		display: 'inline-block',
		width: '1px',
		height: '1.5rem',
		margin: '0 0.125rem',
		background: themeVar('panelBorder'),
		flex: '0 0 auto',
	});
}

function isToolbarGroup(value: ToolbarItem): value is ToolbarGroup {
	return (
		typeof value === 'object' &&
		value !== null &&
		!(value instanceof View) &&
		Array.isArray(value.items)
	);
}

function normalizeToolbarGroupName(value: unknown): string {
	return typeof value === 'string' ? value.trim() : '';
}

function normalizeToolbarGroupId(value: unknown): string {
	return normalizeToolbarGroupName(value)
		.toLowerCase()
		.replace(/[^a-z0-9_-]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

const TOOLBAR_FOCUSABLE_SELECTOR = [
	'button',
	'select',
	'input',
	'textarea',
	'a[href]',
	'[role="button"]',
	'[tabindex]',
].join(',');

function findToolbarFocusableElements(host: HTMLElement): HTMLElement[] {
	if (isToolbarFocusableElement(host)) return [host];
	const candidates = [...host.querySelectorAll<HTMLElement>(TOOLBAR_FOCUSABLE_SELECTOR)];
	return candidates.filter(candidate => isToolbarFocusableElement(candidate));
}

function isToolbarFocusableElement(element: HTMLElement): boolean {
	if (isHiddenToolbarElement(element)) return false;
	if (element instanceof HTMLButtonElement || element instanceof HTMLInputElement) {
		return element.type !== 'hidden' && !element.disabled;
	}
	if (element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) return !element.disabled;
	const tag = element.tagName.toLowerCase();
	return (
		tag === 'a' ||
		tag === 'button' ||
		tag === 'input' ||
		tag === 'select' ||
		tag === 'textarea' ||
		element.getAttribute('role') === 'button' ||
		element.hasAttribute('tabindex')
	);
}

function isHiddenToolbarElement(element: HTMLElement): boolean {
	return element.hidden || !!element.closest('[hidden], [aria-hidden="true"]');
}
