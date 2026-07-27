// SPDX-License-Identifier: MIT

import { ButtonView, ContextMenuView, EditorUI, MenuBarView, View, isModalDialogOpen } from '@editor-clone/ui';
import type { MenuItemDefinition } from '@editor-clone/ui';
import type { ContextMenuItem, EditorThemeConfig, ToolbarGroup, ToolbarItem } from '@editor-clone/ui';
import { model } from '@editor-clone/engine';
import type ClassicEditor from './classiceditor.js';
import AccessibilityHelpView from './accessibilityhelpview.js';
import ClassicEditorUIView from './classiceditoruiview.js';

const LAZY_TOOLBAR_ITEM_THRESHOLD = 32;
const LAZY_TOOLBAR_EAGER_ITEM_COUNT = 32;
let editorApplicationLabelCounter = 0;

export type ClassicToolbarLazyConfig =
	| boolean
	| {
			readonly enabled?: boolean;
			readonly threshold?: number;
			readonly eagerItemCount?: number;
	  };

export interface ClassicEditorResizeOptions {
	readonly direction?: 'vertical' | 'both';
	readonly minHeight?: number;
	readonly maxHeight?: number;
	readonly minWidth?: number;
	readonly maxWidth?: number;
	readonly keyboardStep?: number;
}

export type ClassicEditorResizeConfig = boolean | 'vertical' | 'both' | ClassicEditorResizeOptions;

export interface ClassicEditorAutoResizeOptions {
	readonly enabled?: boolean;
	readonly bottomMargin?: number;
	readonly minHeight?: number;
	readonly maxHeight?: number;
}

export type ClassicEditorAutoResizeConfig = boolean | ClassicEditorAutoResizeOptions;

export interface ClassicEditorElementPathOptions {
	readonly enabled?: boolean;
	readonly label?: string;
}

export type ClassicEditorElementPathConfig = boolean | ClassicEditorElementPathOptions;

export interface ClassicEditorInlineOptions {
	readonly enabled?: boolean;
	/** Keeps the toolbar visible or reveals it while focus is inside the editor. */
	readonly toolbarVisibility?: 'always' | 'onFocus';
	/** Sticky toolbar offset in CSS pixels. */
	readonly stickyToolbarTop?: number;
}

export type ClassicEditorInlineConfig = boolean | ClassicEditorInlineOptions;

export interface ClassicEditorContextMenuOptions {
	readonly enabled?: boolean;
	readonly items?: ReadonlyArray<string | '|'>;
	readonly label?: string;
	/** Hides disabled actions and suppresses the menu when no action is available. */
	readonly autoHideUnavailableItems?: boolean;
	/** Preserves explicit access to the browser-native menu for advanced users. */
	readonly useNativeWithShiftKey?: boolean;
}

export type ClassicEditorContextMenuConfig = boolean | string | ClassicEditorContextMenuOptions;

export interface ClassicToolbarGroupConfig {
	/** Optional accessible group label. */
	readonly name?: string;
	readonly items: ReadonlyArray<string | View | '|'>;
	/** Renders the group behind a popup toolbar trigger. */
	readonly dropdown?: boolean;
	/** Tooltip shown on the popup toolbar trigger. */
	readonly tooltip?: string;
	/** Inline SVG or component name used as the popup trigger icon. */
	readonly icon?: string;
}

export type ClassicToolbarItem = ToolbarItem | string | ClassicToolbarGroupConfig;

export type ClassicToolbarItemsUpdater = (
	current: ReadonlyArray<ClassicToolbarItem>,
) => ReadonlyArray<ClassicToolbarItem>;

export interface ClassicToolbarUpdateOptions {
	readonly groups?: Readonly<Record<string, ClassicToolbarGroupConfig>>;
	readonly lazy?: ClassicToolbarLazyConfig;
}

export interface ClassicEditorUIConfig {
	readonly theme?: EditorThemeConfig;
	readonly toolbar?: {
		readonly items?: ReadonlyArray<ClassicToolbarItem>;
		/** Named popup groups referenced by name from `items`. */
		readonly groups?: Readonly<Record<string, ClassicToolbarGroupConfig>>;
		readonly lazy?: ClassicToolbarLazyConfig;
	};
	readonly resize?: ClassicEditorResizeConfig;
	readonly autoResize?: ClassicEditorAutoResizeConfig;
	readonly elementPath?: ClassicEditorElementPathConfig;
	readonly contextMenu?: ClassicEditorContextMenuConfig;
	readonly menuBar?: boolean;
	readonly inline?: ClassicEditorInlineConfig;
}

interface NormalizedToolbarLazyConfig {
	readonly enabled: boolean;
	readonly threshold: number;
	readonly eagerItemCount: number;
}

interface NormalizedResizeConfig {
	readonly enabled: boolean;
	readonly direction: 'vertical' | 'both';
	readonly minHeight: number;
	readonly maxHeight: number;
	readonly minWidth: number;
	readonly maxWidth: number;
	readonly keyboardStep: number;
}

interface ActiveEditorResize {
	readonly startX: number;
	readonly startY: number;
	readonly startWidth: number;
	readonly startHeight: number;
}

interface CommandExecutedPayload {
	readonly name: string;
	readonly valueBefore: unknown;
	readonly valueAfter: unknown;
}

interface MenuCommandPayload {
	readonly command: string;
	readonly value: string;
}

function isMenuCommandPayload(value: unknown): value is MenuCommandPayload {
	if (typeof value !== 'object' || value === null) return false;
	const payload = value as Partial<MenuCommandPayload>;
	return typeof payload.command === 'string' && typeof payload.value === 'string';
}

interface NormalizedAutoResizeConfig {
	readonly enabled: boolean;
	readonly bottomMargin: number;
	readonly minHeight: number;
	readonly maxHeight: number;
}

interface NormalizedContextMenuConfig {
	readonly mode: 'suppress' | 'custom';
	readonly items: ReadonlyArray<string | '|'>;
	readonly label: string;
	readonly autoHideUnavailableItems: boolean;
	readonly useNativeWithShiftKey: boolean;
}

interface NormalizedInlineConfig {
	readonly enabled: boolean;
	readonly toolbarVisibility: 'always' | 'onFocus';
	readonly stickyToolbarTop: number;
}

const DEFAULT_CONTEXT_MENU_ITEMS: ReadonlyArray<string | '|'> = ['undo', 'redo', '|', 'bold', 'italic', 'link'];

const CONTEXT_MENU_ITEM_GROUPS: Readonly<Record<string, ReadonlyArray<string>>> = Object.freeze({
	table: Object.freeze([
		'insertTable',
		'tableProperties',
		'cellProperties',
		'insertTableRowBelow',
		'insertTableColumnLeft',
		'insertTableColumnRight',
		'deleteTableRow',
		'deleteTableColumn',
		'deleteTable',
		'mergeTableCells',
		'splitTableCell',
		'toggleTableCaption',
	]),
	link: Object.freeze(['link', 'unlink']),
	lists: Object.freeze(['bulletedList', 'numberedList']),
	image: Object.freeze(['insertImage', 'imageAltText', 'toggleImageCaption', 'linkImage']),
	format: Object.freeze(['style']),
	formats: Object.freeze(['style']),
});

const CONTEXT_MENU_ITEM_LABELS: Readonly<Record<string, string>> = Object.freeze({
	insertImage: 'Insert image',
});

function isClassicToolbarGroupConfig(value: unknown): value is ClassicToolbarGroupConfig {
	return (
		typeof value === 'object' &&
		value !== null &&
		!(value instanceof View) &&
		Array.isArray((value as { readonly items?: unknown }).items)
	);
}

/**
 * Concrete editor UI for the classic layout.
 */
export default class ClassicEditorUI extends EditorUI {
	override readonly view: ClassicEditorUIView;
	private _toolbarEscapeBound = false;
	private _toolbarHydrated = false;
	private _toolbarGroups: Readonly<Record<string, ClassicToolbarGroupConfig>> = {};
	private _rawToolbarItems: ClassicToolbarItem[] = [];
	private _toolbarShortcutBound = false;
	private _accessibilityHelpView: AccessibilityHelpView | null = null;
	private readonly _toolbarFocusElements: HTMLElement[] = [];
	private readonly _applicationLabelId = ++editorApplicationLabelCounter;
	private _resizeHandle: HTMLElement | null = null;
	private _activeResize: ActiveEditorResize | null = null;
	private _resizeConfig: NormalizedResizeConfig | null = null;
	private _autoResizeConfig: NormalizedAutoResizeConfig | null = null;
	private _autoResizeObserver: MutationObserver | null = null;
	private _autoResizeScheduled = false;
	private _elementPathNodes: model.Element[] = [];
	private _elementPathEnabled = false;
	private _contextMenuView: ContextMenuView | null = null;
	private _contextMenuEditable: HTMLElement | null = null;
	private _contextMenuDomHandler: ((event: MouseEvent) => void) | null = null;
	private _contextMenuKeyHandler: ((event: KeyboardEvent) => void) | null = null;
	private _contextMenuOutsideHandler: ((event: Event) => void) | null = null;
	private _contextMenuViewportHandler: (() => void) | null = null;
	private _inlineFocusHandler: ((event: FocusEvent) => void) | null = null;
	private _inlineBlurHandler: ((event: FocusEvent) => void) | null = null;
	private readonly _elementPathSelectionHandler = (): void => this._refreshElementPath();
	private readonly _elementPathSelectHandler = (...args: unknown[]): void => {
		const payload =
			typeof args[1] === 'object' && args[1] !== null ? (args[1] as { readonly index?: unknown }) : {};
		const index = Number(payload.index);
		if (!Number.isInteger(index)) return;
		const element = this._elementPathNodes[index];
		if (!element || !element.parent) return;
		this.editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(element));
		});
	};

	constructor(editor: ClassicEditor) {
		super(editor);
		this.view = new ClassicEditorUIView(editor.locale);
	}

	init(config: ClassicEditorUIConfig = {}): void {
		this._toolbarGroups =
			config.toolbar?.groups ??
			(this.editor.config.get('toolbar.groups') as
				| Readonly<Record<string, ClassicToolbarGroupConfig>>
				| undefined) ??
			{};
		const rawItems = this._getRawToolbarItems(config);
		this._rawToolbarItems = [...rawItems];
		const lazy = normalizeToolbarLazyConfig(config.toolbar?.lazy);
		const shouldHydrateLater = lazy.enabled && rawItems.length > lazy.threshold;
		this._toolbarHydrated = !shouldHydrateLater;
		this.view.setToolbarItems(
			shouldHydrateLater
				? this._resolveLazyToolbarItems(rawItems, lazy.eagerItemCount)
				: this._resolveToolbarItems(rawItems),
		);
		if (this.view.toolbar) {
			this.view.toolbar.render();
		}
		this._installMenuBar(config.menuBar === true);
		this.view.render();
		this.setTheme(config.theme ?? 'light');
		this._syncApplicationLabel();
		this._installElementPath(config.elementPath);
		this.ariaLiveAnnouncer.attach(this.view.element!);
		this.editor.on('command:executed', this._handleCommandExecuted);
		this._installResizeHandle(normalizeResizeConfig(config.resize));
		this._installAutoResize(normalizeAutoResizeConfig(config.autoResize));
		this._installContextMenu(
			normalizeContextMenuConfig(config.contextMenu, this.editor.config.get('style_formats_autohide') === true),
		);
		this._installInlineMode(normalizeInlineConfig(config.inline));

		this._trackToolbarFocus();

		const editable = this.view.editableView.element;
		if (editable) {
			this.focusTracker.add(editable);
		}

		this._bindToolbarShortcut();
	}

	private _installMenuBar(enabled: boolean): void {
		if (!enabled) return;
		const definitions: MenuItemDefinition[] = [];
		if (this.editor.commands.has('blockDirection')) {
			definitions.push({
				label: 'Format',
				children: [
					{ label: 'Left to right', value: { command: 'blockDirection', value: 'ltr' } },
					{ label: 'Right to left', value: { command: 'blockDirection', value: 'rtl' } },
				],
			});
		}
		const menuBar = new MenuBarView(this.editor.locale, definitions);
		menuBar.on('execute', (_event, payload: unknown) => {
			if (!isMenuCommandPayload(payload)) return;
			this.editor.execute(payload.command, { value: payload.value });
		});
		this.view.setMenuBar(menuBar);
	}

	getToolbarHeight(): number {
		return this.view.toolbar?.getHeight() ?? 0;
	}

	/**
	 * Rebuilds the toolbar in-place while preserving the editor, document, and
	 * keyboard focus contract.
	 */
	updateToolbar(
		itemsOrUpdater: ReadonlyArray<ClassicToolbarItem> | ClassicToolbarItemsUpdater,
		options: ClassicToolbarUpdateOptions = {},
	): ReadonlyArray<ClassicToolbarItem> {
		const current = Object.freeze([...this._rawToolbarItems]);
		const next = typeof itemsOrUpdater === 'function' ? itemsOrUpdater(current) : itemsOrUpdater;
		if (!Array.isArray(next)) {
			throw new TypeError('ClassicEditorUI.updateToolbar() requires an array of toolbar items.');
		}

		const toolbar = this.view.toolbar;
		const toolbarElement = toolbar?.element;
		const activeElement = toolbarElement?.ownerDocument.activeElement;
		const restoreToolbarFocus = activeElement instanceof Node && Boolean(toolbarElement?.contains(activeElement));

		this._rawToolbarItems = [...next];
		if (options.groups) this._toolbarGroups = options.groups;
		const lazy = normalizeToolbarLazyConfig(options.lazy);
		const shouldHydrateLater = lazy.enabled && this._rawToolbarItems.length > lazy.threshold;
		this._toolbarHydrated = !shouldHydrateLater;
		this.view.setToolbarItems(
			shouldHydrateLater
				? this._resolveLazyToolbarItems(this._rawToolbarItems, lazy.eagerItemCount)
				: this._resolveToolbarItems(this._rawToolbarItems),
		);
		this._trackToolbarFocus();
		if (restoreToolbarFocus) toolbar?.focusCycler.focusFirst();
		return [...this._rawToolbarItems];
	}

	get accessibilityHelpElement(): HTMLElement | null {
		return this._accessibilityHelpView?.element ?? null;
	}

	openAccessibilityHelp(): void {
		if (!this._accessibilityHelpView) {
			const help = new AccessibilityHelpView(this.editor.locale);
			this.view.registerChild(help);
			if (help.element && this.view.element) this.view.element.appendChild(help.element);
			this._accessibilityHelpView = help;
		}
		this._accessibilityHelpView.open();
	}

	closeAccessibilityHelp(): void {
		this._accessibilityHelpView?.close();
	}

	override destroy(): void {
		this.editor.off('command:executed', this._handleCommandExecuted);
		this.editor.model.selection.off('change:range', this._elementPathSelectionHandler);
		this.view.elementPathView.off('select', this._elementPathSelectHandler);
		this._elementPathNodes = [];
		this._destroyAutoResize();
		this._destroyContextMenu();
		this._destroyInlineMode();
		this._stopResize();
		this._resizeHandle?.remove();
		this._resizeHandle = null;
		this._resizeConfig = null;
		this._accessibilityHelpView = null;
		super.destroy();
	}

	/** Recalculates editable height immediately when automatic resizing is enabled. */
	refreshAutoResize(): void {
		const config = this._autoResizeConfig;
		const editable = this.view.editableView.element;
		if (!config || !editable) return;

		const previousHeight = measuredDimension(editable, 'height', config.minHeight);
		editable.style.height = 'auto';
		const measuredContentHeight = editable.scrollHeight;
		const contentHeight =
			Number.isFinite(measuredContentHeight) && measuredContentHeight > 0
				? measuredContentHeight
				: previousHeight;
		const desiredHeight = contentHeight + config.bottomMargin;
		const nextHeight = Math.round(clamp(desiredHeight, config.minHeight, config.maxHeight));
		editable.style.height = `${nextHeight}px`;
		editable.style.overflowY =
			Number.isFinite(config.maxHeight) && desiredHeight > config.maxHeight ? 'auto' : 'hidden';
	}

	private _getRawToolbarItems(config: ClassicEditorUIConfig): ReadonlyArray<ClassicToolbarItem> {
		const raw = config.toolbar?.items ?? this.editor.config.get('toolbar.items');
		return Array.isArray(raw) ? raw : [];
	}

	private _installInlineMode(config: NormalizedInlineConfig): void {
		if (!config.enabled) return;
		const root = this.view.element;
		const editable = this.view.editableView.element;
		if (!root || !editable) return;

		this.view.setInlineMode(config.stickyToolbarTop);
		if (config.toolbarVisibility === 'always' || !this.view.toolbar?.element) return;

		const syncToolbarVisibility = (): void => {
			const active = root.ownerDocument.activeElement;
			this.view.toolbar!.element!.hidden = !(active instanceof Node && root.contains(active));
		};
		this._inlineFocusHandler = () => syncToolbarVisibility();
		this._inlineBlurHandler = () => queueMicrotask(syncToolbarVisibility);
		root.addEventListener('focusin', this._inlineFocusHandler);
		root.addEventListener('focusout', this._inlineBlurHandler);
		syncToolbarVisibility();
	}

	private _destroyInlineMode(): void {
		const root = this.view.element;
		if (root && this._inlineFocusHandler) root.removeEventListener('focusin', this._inlineFocusHandler);
		if (root && this._inlineBlurHandler) root.removeEventListener('focusout', this._inlineBlurHandler);
		this._inlineFocusHandler = null;
		this._inlineBlurHandler = null;
	}

	private _installContextMenu(config: NormalizedContextMenuConfig | null): void {
		if (!config) return;
		const editable = this.view.editableView.element;
		if (!editable) return;
		this._contextMenuEditable = editable;

		if (config.mode === 'suppress') {
			this._contextMenuDomHandler = event => {
				event.preventDefault();
			};
			this._contextMenuKeyHandler = event => {
				if (!isContextMenuKey(event)) return;
				event.preventDefault();
			};
			editable.addEventListener('contextmenu', this._contextMenuDomHandler);
			editable.addEventListener('keydown', this._contextMenuKeyHandler);
			return;
		}

		const menu = new ContextMenuView();
		menu.set('label', config.label);
		const menuItems = this._resolveContextMenuItems(config.items);
		menu.setItems(menuItems);
		menu.render();
		this.view.registerChild(menu);
		this.view.element?.append(menu.element!);
		this._contextMenuView = menu;

		this._contextMenuDomHandler = event => {
			if (event.shiftKey && config.useNativeWithShiftKey) {
				menu.close(false);
				return;
			}
			event.preventDefault();
			if (config.autoHideUnavailableItems && syncContextMenuItemAvailability(menu, menuItems, true) === 0) {
				menu.close(false);
				return;
			}
			const point = normalizeContextMenuPoint(event.clientX, event.clientY, editable);
			menu.openAt(point.x, point.y, editable);
		};
		this._contextMenuKeyHandler = event => {
			if (!isContextMenuKey(event)) return;
			event.preventDefault();
			if (config.autoHideUnavailableItems && syncContextMenuItemAvailability(menu, menuItems, true) === 0) {
				menu.close(false);
				return;
			}
			const point = getKeyboardContextMenuPoint(editable);
			menu.openAt(point.x, point.y, editable);
		};
		this._contextMenuOutsideHandler = event => {
			const target = event.target;
			if (!(target instanceof Node) || menu.element?.contains(target)) return;
			menu.close(false);
		};
		this._contextMenuViewportHandler = () => menu.close(false);

		editable.addEventListener('contextmenu', this._contextMenuDomHandler);
		editable.addEventListener('keydown', this._contextMenuKeyHandler);
		editable.ownerDocument.addEventListener('pointerdown', this._contextMenuOutsideHandler, true);
		editable.ownerDocument.defaultView?.addEventListener('resize', this._contextMenuViewportHandler);
		editable.ownerDocument.defaultView?.addEventListener('scroll', this._contextMenuViewportHandler, true);
	}

	private _resolveContextMenuItems(rawItems: ReadonlyArray<string | '|'>): ContextMenuItem[] {
		const items: ContextMenuItem[] = [];
		const seen = new Set<string>();
		for (const name of expandContextMenuItemGroups(rawItems)) {
			if (name === '|') {
				if (items.length > 0 && items[items.length - 1] !== '|') items.push('|');
				continue;
			}
			if (seen.has(name) || !this.componentFactory.has(name)) continue;
			seen.add(name);
			const component = this.componentFactory.create(name);
			const contextLabel = CONTEXT_MENU_ITEM_LABELS[name];
			if (contextLabel) component.set('label', this.editor.t(contextLabel));
			items.push(component);
		}
		if (items[items.length - 1] === '|') items.pop();
		return items;
	}

	private _destroyContextMenu(): void {
		const editable = this._contextMenuEditable;
		if (editable) {
			if (this._contextMenuDomHandler) {
				editable.removeEventListener('contextmenu', this._contextMenuDomHandler);
			}
			if (this._contextMenuKeyHandler) {
				editable.removeEventListener('keydown', this._contextMenuKeyHandler);
			}
			if (this._contextMenuOutsideHandler) {
				editable.ownerDocument.removeEventListener('pointerdown', this._contextMenuOutsideHandler, true);
			}
			if (this._contextMenuViewportHandler) {
				editable.ownerDocument.defaultView?.removeEventListener('resize', this._contextMenuViewportHandler);
				editable.ownerDocument.defaultView?.removeEventListener(
					'scroll',
					this._contextMenuViewportHandler,
					true,
				);
			}
		}
		if (this._contextMenuView) {
			this.view.unregisterChild(this._contextMenuView);
			this._contextMenuView.destroy();
		}
		this._contextMenuView = null;
		this._contextMenuEditable = null;
		this._contextMenuDomHandler = null;
		this._contextMenuKeyHandler = null;
		this._contextMenuOutsideHandler = null;
		this._contextMenuViewportHandler = null;
	}

	private _installElementPath(config: ClassicEditorElementPathConfig | undefined): void {
		const normalized = normalizeElementPathConfig(config);
		this._elementPathEnabled = normalized.enabled;
		this.view.elementPathView.set('label', normalized.label || this.editor.t('Element path'));
		if (!normalized.enabled) {
			this.view.setElementPathItems([]);
			return;
		}
		this.editor.model.selection.on('change:range', this._elementPathSelectionHandler);
		this.view.elementPathView.on('select', this._elementPathSelectHandler);
		this._refreshElementPath();
	}

	private _refreshElementPath(): void {
		if (!this._elementPathEnabled) return;
		const selected = this.editor.model.selection.getSelectedElement();
		const position = this.editor.model.selection.getFirstPosition();
		const parent = position?.parent;
		let current: model.Element | null =
			selected instanceof model.Element ? selected : parent instanceof model.Element ? parent : null;
		const elements: model.Element[] = [];
		while (current) {
			if (!('rootName' in current)) elements.unshift(current);
			const nextParent = current.parent;
			current = nextParent instanceof model.Element ? nextParent : null;
		}
		this._elementPathNodes = elements;
		this.view.setElementPathItems(elements.map(element => ({ name: element.name })));
	}

	private _resolveToolbarItems(raw: ReadonlyArray<ClassicToolbarItem>): ToolbarItem[] {
		if (!Array.isArray(raw)) return [];

		const result: ToolbarItem[] = [];
		for (const item of raw) {
			if (item === '|' || item === '-') {
				result.push(item);
			} else if (typeof item === 'string') {
				if (this.componentFactory.has(item)) {
					result.push(this.componentFactory.create(item));
				} else if (isClassicToolbarGroupConfig(this._toolbarGroups[item])) {
					const group = this._resolveToolbarGroup(this._toolbarGroups[item]!, item, true);
					if (group) result.push(group);
				}
				// 未注册的toolbar item安静跳过
			} else if (isClassicToolbarGroupConfig(item)) {
				const group = this._resolveToolbarGroup(
					item,
					undefined,
					Boolean(item.dropdown || item.tooltip || item.icon),
				);
				if (group) result.push(group);
			} else if (item instanceof View) {
				result.push(item);
			}
		}
		return result;
	}

	private _resolveToolbarGroup(
		config: ClassicToolbarGroupConfig,
		id?: string,
		dropdown = false,
	): ToolbarGroup | null {
		const items: Array<View | '|'> = [];
		for (const item of config.items) {
			if (item === '|') {
				if (items.length > 0 && items[items.length - 1] !== '|') items.push('|');
				continue;
			}
			if (typeof item === 'string') {
				if (this.componentFactory.has(item)) items.push(this.componentFactory.create(item));
			} else if (item instanceof View) {
				items.push(item);
			}
		}
		if (items[items.length - 1] === '|') items.pop();
		if (items.length === 0) return null;

		const name = typeof config.name === 'string' ? config.name.trim() : '';
		if (!dropdown) return name ? { name, items } : { items };
		const tooltip = typeof config.tooltip === 'string' ? config.tooltip.trim() : '';
		const icon = this._resolveToolbarGroupIcon(config.icon);
		return {
			id,
			name: name || tooltip || id,
			tooltip: tooltip || name || id,
			icon,
			items,
			dropdown: true,
		};
	}

	private _resolveToolbarGroupIcon(rawIcon: string | undefined): string | undefined {
		const icon = typeof rawIcon === 'string' ? rawIcon.trim() : '';
		if (!icon) return undefined;
		if (icon.startsWith('<svg')) return icon;
		if (!this.componentFactory.has(icon)) return undefined;
		const view = this.componentFactory.create(icon);
		const resolved = typeof view.get('icon') === 'string' ? String(view.get('icon')) : '';
		view.destroy();
		return resolved || undefined;
	}

	private _resolveLazyToolbarItems(raw: ReadonlyArray<ClassicToolbarItem>, eagerItemCount: number): ToolbarItem[] {
		const eager = this._resolveToolbarItems(raw.slice(0, eagerItemCount));
		eager.push(this._createToolbarHydratorButton(raw));
		return eager;
	}

	private _createToolbarHydratorButton(raw: ReadonlyArray<ClassicToolbarItem>): ButtonView {
		const button = new ButtonView(this.editor.locale);
		button.set({
			label: 'Show all toolbar items',
			withText: true,
			tooltip: true,
		});
		button.on('execute', () => {
			this._hydrateToolbar(raw);
		});
		return button;
	}

	private _hydrateToolbar(raw: ReadonlyArray<ClassicToolbarItem>): void {
		if (this._toolbarHydrated || this.view.isDestroyed) return;
		this._toolbarHydrated = true;
		this.view.setToolbarItems(this._resolveToolbarItems(raw));
		this._trackToolbarFocus();
	}

	private _trackToolbarFocus(): void {
		if (!this.view.toolbar) return;
		for (const element of this._toolbarFocusElements) {
			this.focusTracker.remove(element);
		}
		this._toolbarFocusElements.length = 0;
		for (const item of this.view.toolbar.items) {
			if (item.element) {
				this.focusTracker.add(item.element);
				this._toolbarFocusElements.push(item.element);
			}
		}
		if (this._toolbarEscapeBound) return;
		this._toolbarEscapeBound = true;
		this.view.toolbar.on('escape', () => {
			const editable = this.view.editableView.element;
			editable?.focus();
		});
	}

	private _bindToolbarShortcut(): void {
		if (this._toolbarShortcutBound) return;
		this._toolbarShortcutBound = true;
		this.editor.keystrokes.set('Alt+F10', (_event, cancel) => {
			if (!this._focusToolbar()) return false;
			cancel();
			return true;
		});
		this.editor.keystrokes.set(
			'Alt+0',
			(_event, cancel) => {
				this.openAccessibilityHelp();
				cancel();
				return true;
			},
			{ priority: 'highest' },
		);
	}

	private _syncApplicationLabel(): void {
		const root = this.view.element;
		if (!root) return;

		const configuredTitle = this.editor.config.get('title');
		const baseLabel =
			typeof configuredTitle === 'string' && configuredTitle.trim()
				? configuredTitle.trim()
				: this.editor.t('Rich Text Editor');
		const configuredLabel = this.editor.config.get('ariaLabel');
		const suffix =
			typeof configuredLabel === 'string' && configuredLabel.trim()
				? configuredLabel.trim()
				: String(this._applicationLabelId);

		root.setAttribute('role', 'application');
		root.setAttribute('aria-label', `${baseLabel}, ${suffix}`);
	}

	private _focusToolbar(): boolean {
		if (isModalDialogOpen(this.view.element)) return false;
		const toolbar = this.view.toolbar?.element;
		if (!toolbar) return false;
		const candidates = [
			...toolbar.querySelectorAll<HTMLElement>('button,select,input,textarea,a[href],[role="button"],[tabindex]'),
		].filter(isToolbarFocusCandidate);
		const target = candidates.find(element => element.getAttribute('tabindex') === '0') ?? candidates[0];
		if (!target) return false;
		target.focus();
		return toolbar.contains(target);
	}

	private _installResizeHandle(config: NormalizedResizeConfig): void {
		this._resizeConfig = config.enabled ? config : null;
		if (!config.enabled || !this.view.element) return;

		const handle = document.createElement('div');
		handle.className = 'ck ck-editor__resize-handle';
		handle.setAttribute('data-editor-clone-editor-resize-handle', 'true');
		handle.setAttribute('role', 'separator');
		handle.setAttribute('aria-label', 'Resize editor');
		handle.setAttribute('aria-orientation', config.direction === 'vertical' ? 'vertical' : 'undefined');
		handle.tabIndex = 0;
		Object.assign(handle.style, {
			alignSelf: config.direction === 'both' ? 'flex-end' : 'stretch',
			background: 'transparent',
			boxSizing: 'border-box',
			cursor: config.direction === 'vertical' ? 'ns-resize' : 'nwse-resize',
			height: '12px',
			marginLeft: config.direction === 'both' ? 'auto' : '0',
			touchAction: 'none',
			userSelect: 'none',
			width: config.direction === 'both' ? '12px' : '100%',
		});
		handle.addEventListener('pointerdown', this._handleResizePointerDown);
		handle.addEventListener('keydown', this._handleResizeKeyDown);
		this.view.element.appendChild(handle);
		this._resizeHandle = handle;
		this._syncResizeAriaValue();
	}

	private readonly _handleCommandExecuted = (_info: unknown, ...args: unknown[]): void => {
		const payload = args[0];
		if (!isCommandExecutedPayload(payload)) return;
		this.ariaLiveAnnouncer.announce(commandOutcomeMessage(payload));
	};

	private _installAutoResize(config: NormalizedAutoResizeConfig): void {
		if (!config.enabled) return;
		const editable = this.view.editableView.element;
		if (!editable) return;
		this._autoResizeConfig = config;
		editable.addEventListener('input', this._handleAutoResizeInput);
		this.editor.model.on('change:data', this._handleAutoResizeDataChange);
		if (typeof MutationObserver !== 'undefined') {
			this._autoResizeObserver = new MutationObserver(() => this._scheduleAutoResize());
			this._autoResizeObserver.observe(editable, {
				attributes: true,
				characterData: true,
				childList: true,
				subtree: true,
			});
		}
		this._scheduleAutoResize();
	}

	private readonly _handleAutoResizeInput = (): void => {
		this._scheduleAutoResize();
	};

	private readonly _handleAutoResizeDataChange = (): void => {
		this._scheduleAutoResize();
	};

	private _scheduleAutoResize(): void {
		if (this._autoResizeScheduled || !this._autoResizeConfig) return;
		this._autoResizeScheduled = true;
		queueMicrotask(() => {
			this._autoResizeScheduled = false;
			this.refreshAutoResize();
		});
	}

	private _destroyAutoResize(): void {
		this._autoResizeObserver?.disconnect();
		this._autoResizeObserver = null;
		this.view.editableView.element?.removeEventListener('input', this._handleAutoResizeInput);
		this.editor.model.off('change:data', this._handleAutoResizeDataChange);
		this._autoResizeConfig = null;
		this._autoResizeScheduled = false;
	}

	private readonly _handleResizePointerDown = (event: PointerEvent): void => {
		if (event.button !== 0 || !this._resizeConfig) return;
		const editable = this.view.editableView.element;
		const root = this.view.element;
		if (!editable || !root) return;
		event.preventDefault();
		this._activeResize = {
			startX: event.clientX,
			startY: event.clientY,
			startWidth: measuredDimension(root, 'width', this._resizeConfig.minWidth),
			startHeight: measuredDimension(editable, 'height', this._resizeConfig.minHeight),
		};
		this._resizeHandle?.setAttribute('aria-grabbed', 'true');
		window.addEventListener('pointermove', this._handleResizePointerMove);
		window.addEventListener('pointerup', this._handleResizePointerUp);
		window.addEventListener('pointercancel', this._handleResizePointerUp);
	};

	private readonly _handleResizePointerMove = (event: PointerEvent): void => {
		const active = this._activeResize;
		const config = this._resizeConfig;
		if (!active || !config) return;
		event.preventDefault();
		this._applyEditorSize(
			active.startHeight + event.clientY - active.startY,
			config.direction === 'both' ? active.startWidth + event.clientX - active.startX : null,
		);
	};

	private readonly _handleResizePointerUp = (): void => {
		this._stopResize();
	};

	private readonly _handleResizeKeyDown = (event: KeyboardEvent): void => {
		const config = this._resizeConfig;
		const editable = this.view.editableView.element;
		const root = this.view.element;
		if (!config || !editable || !root) return;
		const multiplier = event.shiftKey ? 5 : 1;
		const delta = config.keyboardStep * multiplier;
		const height = measuredDimension(editable, 'height', config.minHeight);
		const width = measuredDimension(root, 'width', config.minWidth);
		if (event.key === 'ArrowUp') {
			event.preventDefault();
			this._applyEditorSize(height - delta, null);
		} else if (event.key === 'ArrowDown') {
			event.preventDefault();
			this._applyEditorSize(height + delta, null);
		} else if (config.direction === 'both' && event.key === 'ArrowLeft') {
			event.preventDefault();
			this._applyEditorSize(height, width - delta);
		} else if (config.direction === 'both' && event.key === 'ArrowRight') {
			event.preventDefault();
			this._applyEditorSize(height, width + delta);
		}
	};

	private _applyEditorSize(height: number, width: number | null): void {
		const config = this._resizeConfig;
		const editable = this.view.editableView.element;
		const root = this.view.element;
		if (!config || !editable || !root) return;
		editable.style.height = `${Math.round(clamp(height, config.minHeight, config.maxHeight))}px`;
		if (width !== null && config.direction === 'both') {
			root.style.width = `${Math.round(clamp(width, config.minWidth, config.maxWidth))}px`;
		}
		this._syncResizeAriaValue();
	}

	private _syncResizeAriaValue(): void {
		const editable = this.view.editableView.element;
		const config = this._resizeConfig;
		if (!editable || !config || !this._resizeHandle) return;
		this._resizeHandle.setAttribute(
			'aria-valuenow',
			String(Math.round(measuredDimension(editable, 'height', config.minHeight))),
		);
		this._resizeHandle.setAttribute('aria-valuemin', String(config.minHeight));
		if (Number.isFinite(config.maxHeight)) {
			this._resizeHandle.setAttribute('aria-valuemax', String(config.maxHeight));
		}
	}

	private _stopResize(): void {
		this._activeResize = null;
		this._resizeHandle?.removeAttribute('aria-grabbed');
		if (typeof window === 'undefined') return;
		window.removeEventListener('pointermove', this._handleResizePointerMove);
		window.removeEventListener('pointerup', this._handleResizePointerUp);
		window.removeEventListener('pointercancel', this._handleResizePointerUp);
	}
}

function isToolbarFocusCandidate(element: HTMLElement): boolean {
	if (element.hidden || element.closest('[hidden], [aria-hidden="true"]')) return false;
	if (element instanceof HTMLButtonElement && element.disabled) return false;
	if (element instanceof HTMLInputElement && (element.disabled || element.type === 'hidden')) return false;
	if (element instanceof HTMLSelectElement && element.disabled) return false;
	if (element instanceof HTMLTextAreaElement && element.disabled) return false;
	return true;
}

function normalizeToolbarLazyConfig(input: ClassicToolbarLazyConfig | undefined): NormalizedToolbarLazyConfig {
	if (input === false) {
		return { enabled: false, threshold: Number.POSITIVE_INFINITY, eagerItemCount: Number.POSITIVE_INFINITY };
	}
	if (input === true || input === undefined) {
		return {
			enabled: true,
			threshold: LAZY_TOOLBAR_ITEM_THRESHOLD,
			eagerItemCount: LAZY_TOOLBAR_EAGER_ITEM_COUNT,
		};
	}
	const threshold = normalizePositiveInteger(input.threshold, LAZY_TOOLBAR_ITEM_THRESHOLD);
	return {
		enabled: input.enabled !== false,
		threshold,
		eagerItemCount: Math.min(
			normalizePositiveInteger(input.eagerItemCount, LAZY_TOOLBAR_EAGER_ITEM_COUNT),
			threshold,
		),
	};
}

function normalizePositiveInteger(value: unknown, fallback: number): number {
	return Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : fallback;
}

function normalizeElementPathConfig(
	input: ClassicEditorElementPathConfig | undefined,
): Required<ClassicEditorElementPathOptions> {
	if (input === false) return { enabled: false, label: '' };
	if (input === true || input === undefined) return { enabled: true, label: '' };
	return {
		enabled: input.enabled !== false,
		label: typeof input.label === 'string' ? input.label.trim() : '',
	};
}

function normalizeContextMenuConfig(
	input: ClassicEditorContextMenuConfig | undefined,
	styleFormatsAutoHide = false,
): NormalizedContextMenuConfig | null {
	if (input === undefined) return null;
	if (input === false || (typeof input === 'object' && input.enabled === false)) {
		return {
			mode: 'suppress',
			items: [],
			label: 'Context menu',
			autoHideUnavailableItems: false,
			useNativeWithShiftKey: false,
		};
	}
	if (typeof input === 'string') {
		return {
			mode: 'custom',
			items: parseContextMenuItemString(input),
			label: 'Context menu',
			autoHideUnavailableItems: styleFormatsAutoHide,
			useNativeWithShiftKey: true,
		};
	}
	const options = typeof input === 'object' ? input : {};
	return {
		mode: 'custom',
		items: options.items ?? DEFAULT_CONTEXT_MENU_ITEMS,
		label: options.label?.trim() || 'Context menu',
		autoHideUnavailableItems: options.autoHideUnavailableItems ?? styleFormatsAutoHide,
		useNativeWithShiftKey: options.useNativeWithShiftKey ?? true,
	};
}

function syncContextMenuItemAvailability(
	menu: ContextMenuView,
	items: readonly ContextMenuItem[],
	hideUnavailable: boolean,
): number {
	for (const item of items) {
		if (item === '|' || !item.element) continue;
		const autoHidden = item.element.dataset.ckeContextMenuAutoHidden === 'true';
		const unavailable = item.get('isEnabled') === false;
		if (hideUnavailable && unavailable) {
			item.element.hidden = true;
			item.element.dataset.ckeContextMenuAutoHidden = 'true';
		} else if (autoHidden) {
			item.element.hidden = false;
			delete item.element.dataset.ckeContextMenuAutoHidden;
		}
	}
	hideOrphanContextMenuSeparators(menu.element);
	return menu.element?.querySelectorAll('[role="menuitem"]:not([hidden])').length ?? 0;
}

function hideOrphanContextMenuSeparators(menuElement: HTMLElement | null): void {
	if (!menuElement) return;
	const children = [...menuElement.children] as HTMLElement[];
	for (const [index, child] of children.entries()) {
		if (child.getAttribute('role') !== 'separator') continue;
		const hasVisibleBefore = hasVisibleContextMenuItemUntilSeparator(children.slice(0, index).reverse());
		const hasVisibleAfter = hasVisibleContextMenuItemUntilSeparator(children.slice(index + 1));
		child.hidden = !hasVisibleBefore || !hasVisibleAfter;
	}
}

function hasVisibleContextMenuItemUntilSeparator(candidates: readonly HTMLElement[]): boolean {
	for (const candidate of candidates) {
		const role = candidate.getAttribute('role');
		if (role === 'separator') return false;
		if (role === 'menuitem' && !candidate.hidden) return true;
	}
	return false;
}

function normalizeInlineConfig(input: ClassicEditorInlineConfig | undefined): NormalizedInlineConfig {
	if (input === false || input === undefined) {
		return { enabled: false, toolbarVisibility: 'always', stickyToolbarTop: 0 };
	}
	if (input === true) {
		return { enabled: true, toolbarVisibility: 'onFocus', stickyToolbarTop: 0 };
	}
	return {
		enabled: input.enabled !== false,
		toolbarVisibility: input.toolbarVisibility === 'always' ? 'always' : 'onFocus',
		stickyToolbarTop:
			typeof input.stickyToolbarTop === 'number' &&
			Number.isFinite(input.stickyToolbarTop) &&
			input.stickyToolbarTop >= 0
				? input.stickyToolbarTop
				: 0,
	};
}

function parseContextMenuItemString(input: string): ReadonlyArray<string | '|'> {
	return input
		.trim()
		.split(/\s+/)
		.map(item => item.trim())
		.filter((item): item is string | '|' => item.length > 0);
}

function expandContextMenuItemGroups(items: ReadonlyArray<string | '|'>): ReadonlyArray<string | '|'> {
	return items.flatMap(item => {
		if (item === '|') return item;
		return CONTEXT_MENU_ITEM_GROUPS[item.toLowerCase()] ?? [item];
	});
}

function isContextMenuKey(event: KeyboardEvent): boolean {
	return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
}

function normalizeContextMenuPoint(clientX: number, clientY: number, editable: HTMLElement): { x: number; y: number } {
	if (clientX !== 0 || clientY !== 0) return { x: clientX, y: clientY };
	return getKeyboardContextMenuPoint(editable);
}

function getKeyboardContextMenuPoint(editable: HTMLElement): { x: number; y: number } {
	const selection = editable.ownerDocument.getSelection();
	if (selection?.rangeCount) {
		const range = selection.getRangeAt(0);
		if (typeof range.getBoundingClientRect === 'function') {
			const rect = range.getBoundingClientRect();
			if (rect.width > 0 || rect.height > 0) {
				return { x: rect.left, y: rect.bottom };
			}
		}
	}
	const rect = editable.getBoundingClientRect();
	return { x: rect.left + 8, y: rect.top + 8 };
}

function normalizeResizeConfig(input: ClassicEditorResizeConfig | undefined): NormalizedResizeConfig {
	if (input === false || input === undefined) {
		return resizeDefaults(false, 'vertical');
	}
	if (input === true || input === 'vertical') {
		return resizeDefaults(true, 'vertical');
	}
	if (input === 'both') {
		return resizeDefaults(true, 'both');
	}
	const defaults = resizeDefaults(true, input.direction === 'both' ? 'both' : 'vertical');
	const minHeight = normalizeDimension(input.minHeight, defaults.minHeight);
	const minWidth = normalizeDimension(input.minWidth, defaults.minWidth);
	return {
		enabled: true,
		direction: input.direction === 'both' ? 'both' : 'vertical',
		minHeight,
		maxHeight: normalizeMaximumDimension(input.maxHeight, minHeight),
		minWidth,
		maxWidth: normalizeMaximumDimension(input.maxWidth, minWidth),
		keyboardStep: normalizeDimension(input.keyboardStep, defaults.keyboardStep),
	};
}

function normalizeAutoResizeConfig(input: ClassicEditorAutoResizeConfig | undefined): NormalizedAutoResizeConfig {
	if (input === false || input === undefined) {
		return { enabled: false, bottomMargin: 16, minHeight: 120, maxHeight: Number.POSITIVE_INFINITY };
	}
	if (input === true) {
		return { enabled: true, bottomMargin: 16, minHeight: 120, maxHeight: Number.POSITIVE_INFINITY };
	}
	const minHeight = normalizeDimension(input.minHeight, 120);
	return {
		enabled: input.enabled !== false,
		bottomMargin: normalizeNonNegativeDimension(input.bottomMargin, 16),
		minHeight,
		maxHeight: normalizeMaximumDimension(input.maxHeight, minHeight),
	};
}

function resizeDefaults(enabled: boolean, direction: 'vertical' | 'both'): NormalizedResizeConfig {
	return {
		enabled,
		direction,
		minHeight: 120,
		maxHeight: Number.POSITIVE_INFINITY,
		minWidth: 240,
		maxWidth: Number.POSITIVE_INFINITY,
		keyboardStep: 10,
	};
}

function normalizeDimension(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function normalizeNonNegativeDimension(value: unknown, fallback: number): number {
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function normalizeMaximumDimension(value: unknown, minimum: number): number {
	const normalized = normalizeDimension(value, Number.POSITIVE_INFINITY);
	return Math.max(minimum, normalized);
}

function measuredDimension(element: HTMLElement, dimension: 'width' | 'height', fallback: number): number {
	const rectValue = element.getBoundingClientRect()[dimension];
	if (Number.isFinite(rectValue) && rectValue > 0) return rectValue;
	const styleValue = Number.parseFloat(element.style[dimension]);
	return Number.isFinite(styleValue) && styleValue > 0 ? styleValue : fallback;
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

function commandOutcomeMessage(payload: CommandExecutedPayload): string {
	const label = humanizeCommandName(payload.name);
	if (typeof payload.valueAfter === 'boolean') {
		return `${label} ${payload.valueAfter ? 'applied' : 'removed'}`;
	}
	return `${label} completed`;
}

function isCommandExecutedPayload(value: unknown): value is CommandExecutedPayload {
	return Boolean(value && typeof value === 'object' && typeof (value as { name?: unknown }).name === 'string');
}

function humanizeCommandName(name: string): string {
	const spaced = name
		.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
		.replace(/[-_]+/g, ' ')
		.trim();
	return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase() : 'Action';
}
