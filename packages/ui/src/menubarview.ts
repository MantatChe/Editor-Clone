// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import View from './view.js';
import { translate } from './i18n/index.js';
import { themeVar } from './theme.js';

export interface MenuItemDefinition {
	readonly label: string;
	readonly value?: unknown;
	readonly isEnabled?: boolean;
	readonly children?: readonly MenuItemDefinition[];
}

interface MenuNode {
	readonly definition: MenuItemDefinition;
	readonly button: HTMLButtonElement;
	readonly parent: MenuNode | null;
	readonly level: number;
	readonly children: MenuNode[];
	submenu: HTMLElement | null;
}

/** Accessible menubar with nested menus and direction-aware keyboard navigation. */
export default class MenuBarView extends View {
	private readonly _definitions: readonly MenuItemDefinition[];
	private readonly _locale: Locale | undefined;
	private readonly _roots: MenuNode[] = [];
	private readonly _onDocumentPointerDown = (event: Event): void => {
		const target = event.target;
		if (target instanceof Node && this.element?.contains(target)) return;
		this._closeAll(false);
	};

	constructor(locale?: Locale, definitions: readonly MenuItemDefinition[] = []) {
		super();
		this._locale = locale;
		this._definitions = definitions;
		this.set({ locale, dir: locale?.contentLanguageDirection === 'rtl' ? 'rtl' : 'ltr' });
		this.on('change:dir', () => this._syncDirection());
	}

	override focus(): void {
		this._focusNode(firstEnabled(this._roots));
	}

	override destroy(): void {
		document.removeEventListener('pointerdown', this._onDocumentPointerDown, true);
		document.removeEventListener('mousedown', this._onDocumentPointerDown, true);
		super.destroy();
	}

	protected override createElement(): HTMLElement {
		const root = document.createElement('div');
		root.className = 'ck ck-menubar';
		root.setAttribute('role', 'menubar');
		root.setAttribute('aria-orientation', 'horizontal');
		Object.assign(root.style, {
			display: 'flex',
			alignItems: 'center',
			gap: '0.125rem',
			position: 'relative',
		});

		this._roots.length = 0;
		for (const definition of this._definitions) {
			const node = this._createNode(definition, null, 0);
			this._roots.push(node);
			root.appendChild(node.button);
			if (node.submenu) root.appendChild(node.submenu);
		}
		this._syncTopLevelTabIndexes();
		queueMicrotask(() => this._syncDirection());
		return root;
	}

	private _createNode(definition: MenuItemDefinition, parent: MenuNode | null, level: number): MenuNode {
		const button = document.createElement('button');
		button.type = 'button';
		button.className = level === 0 ? 'ck ck-menubar__item' : 'ck ck-menu__item';
		button.setAttribute('role', 'menuitem');
		button.textContent = translate(this._locale, definition.label);
		button.disabled = definition.isEnabled === false;
		button.setAttribute('aria-disabled', String(definition.isEnabled === false));
		const commandValue = readCommandValue(definition.value);
		if (commandValue !== null) button.dataset.commandValue = commandValue;
		Object.assign(button.style, {
			display: 'block',
			width: level === 0 ? 'auto' : '100%',
			padding: '0.4rem 0.65rem',
			border: '0',
			background: 'transparent',
			color: 'inherit',
			textAlign: 'start',
			whiteSpace: 'nowrap',
			cursor: definition.isEnabled === false ? 'default' : 'pointer',
		});

		const node: MenuNode = {
			definition,
			button,
			parent,
			level,
			children: [],
			submenu: null,
		};
		const childDefinitions = definition.children?.filter(isUsableDefinition) ?? [];
		if (childDefinitions.length) {
			button.setAttribute('aria-haspopup', 'menu');
			button.setAttribute('aria-expanded', 'false');
			const submenu = document.createElement('div');
			submenu.className = 'ck ck-menu';
			submenu.setAttribute('role', 'menu');
			submenu.setAttribute('aria-orientation', 'vertical');
			submenu.hidden = true;
			Object.assign(submenu.style, {
				display: 'none',
				position: 'absolute',
				minWidth: '10rem',
				padding: '0.25rem',
				border: `1px solid ${themeVar('panelBorder')}`,
				borderRadius: themeVar('borderRadius'),
				background: themeVar('panelBackground'),
				boxShadow: themeVar('panelShadow'),
				zIndex: '100',
			});
			for (const childDefinition of childDefinitions) {
				const child = this._createNode(childDefinition, node, level + 1);
				node.children.push(child);
				submenu.appendChild(child.button);
				if (child.submenu) submenu.appendChild(child.submenu);
			}
			node.submenu = submenu;
			this._positionSubmenu(node);
		}

		button.addEventListener('keydown', event => this._handleKeydown(event, node));
		button.addEventListener('click', event => {
			event.preventDefault();
			if (definition.isEnabled === false) return;
			if (node.children.length) {
				if (node.submenu?.hidden === false) this._closeNode(node, true);
				else this._openNode(node, false);
				return;
			}
			this.fire('execute', definition.value, definition);
			this._closeAll(false);
		});
		button.addEventListener('pointerenter', () => {
			if (definition.isEnabled === false || !node.parent || node.parent.submenu?.hidden !== false) return;
			this._focusNode(node);
		});
		return node;
	}

	private _handleKeydown(event: KeyboardEvent, node: MenuNode): void {
		if (node.definition.isEnabled === false) return;
		const rtl = this._isRtl();
		const openKey = rtl ? 'ArrowLeft' : 'ArrowRight';
		const closeKey = rtl ? 'ArrowRight' : 'ArrowLeft';

		if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
			event.preventDefault();
			if (node.children.length) this._openNode(node, true);
			else {
				this.fire('execute', node.definition.value, node.definition);
				this._closeAll(false);
			}
			return;
		}

		if (event.key === 'Escape') {
			const owner = node.parent;
			if (!owner) return;
			event.preventDefault();
			this._closeNode(owner, true);
			return;
		}

		if (node.children.length && event.key === openKey) {
			event.preventDefault();
			this._openNode(node, true);
			return;
		}

		if (node.parent && event.key === closeKey) {
			event.preventDefault();
			this._closeNode(node.parent, true);
			return;
		}

		if (node.level === 0 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
			event.preventDefault();
			const delta = event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') ? 1 : -1;
			this._focusRelative(this._roots, node, delta);
			return;
		}

		const siblings = node.parent?.children ?? this._roots;
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			if (node.level === 0 && node.children.length) this._openNode(node, true);
			else this._focusRelative(siblings, node, 1);
		} else if (event.key === 'ArrowUp') {
			event.preventDefault();
			this._focusRelative(siblings, node, -1);
		} else if (event.key === 'Home') {
			event.preventDefault();
			this._focusNode(firstEnabled(siblings));
		} else if (event.key === 'End') {
			event.preventDefault();
			this._focusNode(lastEnabled(siblings));
		}
	}

	private _openNode(node: MenuNode, focusFirst: boolean): void {
		if (!node.submenu || !node.children.length) return;
		for (const sibling of node.parent?.children ?? this._roots) {
			if (sibling !== node) this._closeNode(sibling, false);
		}
		node.submenu.hidden = false;
		node.submenu.style.display = 'block';
		node.button.setAttribute('aria-expanded', 'true');
		this._positionSubmenu(node);
		document.addEventListener('pointerdown', this._onDocumentPointerDown, true);
		document.addEventListener('mousedown', this._onDocumentPointerDown, true);
		if (focusFirst) this._focusNode(firstEnabled(node.children));
	}

	private _closeNode(node: MenuNode, restoreFocus: boolean): void {
		for (const child of node.children) this._closeNode(child, false);
		if (node.submenu) {
			node.submenu.hidden = true;
			node.submenu.style.display = 'none';
			node.button.setAttribute('aria-expanded', 'false');
		}
		if (restoreFocus) this._focusNode(node);
		if (!this._hasOpenMenu()) {
			document.removeEventListener('pointerdown', this._onDocumentPointerDown, true);
			document.removeEventListener('mousedown', this._onDocumentPointerDown, true);
		}
	}

	private _closeAll(restoreFocus: boolean): void {
		const focused = this._nodeForElement(document.activeElement);
		for (const root of this._roots) this._closeNode(root, false);
		if (restoreFocus && focused) this._focusNode(focused.level === 0 ? focused : topAncestor(focused));
		document.removeEventListener('pointerdown', this._onDocumentPointerDown, true);
		document.removeEventListener('mousedown', this._onDocumentPointerDown, true);
	}

	private _focusRelative(siblings: readonly MenuNode[], current: MenuNode, delta: number): void {
		const enabled = siblings.filter(node => node.definition.isEnabled !== false);
		if (!enabled.length) return;
		const currentIndex = Math.max(0, enabled.indexOf(current));
		this._focusNode(enabled[(currentIndex + delta + enabled.length) % enabled.length] ?? null);
	}

	private _focusNode(node: MenuNode | null): void {
		if (!node) return;
		if (node.level === 0) {
			for (const root of this._roots) root.button.tabIndex = root === node ? 0 : -1;
		}
		node.button.focus();
	}

	private _positionSubmenu(node: MenuNode): void {
		if (!node.submenu) return;
		if (node.level === 0) {
			node.submenu.style.top = '100%';
			if (this._isRtl()) {
				node.submenu.style.right = '0';
				node.submenu.style.left = 'auto';
			} else {
				node.submenu.style.left = '0';
				node.submenu.style.right = 'auto';
			}
		} else {
			node.submenu.style.top = '0';
			if (this._isRtl()) {
				node.submenu.style.right = '100%';
				node.submenu.style.left = 'auto';
			} else {
				node.submenu.style.left = '100%';
				node.submenu.style.right = 'auto';
			}
		}
	}

	private _syncDirection(): void {
		if (!this.element) return;
		this.element.dir = this._isRtl() ? 'rtl' : 'ltr';
		for (const node of walkNodes(this._roots)) this._positionSubmenu(node);
	}

	private _syncTopLevelTabIndexes(): void {
		const first = firstEnabled(this._roots);
		for (const root of this._roots) root.button.tabIndex = root === first ? 0 : -1;
		for (const node of walkNodes(this._roots)) {
			if (node.level > 0) node.button.tabIndex = -1;
		}
	}

	private _isRtl(): boolean {
		return this.get('dir') === 'rtl';
	}

	private _hasOpenMenu(): boolean {
		return [...walkNodes(this._roots)].some(node => node.submenu?.hidden === false);
	}

	private _nodeForElement(element: Element | null): MenuNode | null {
		if (!element) return null;
		return [...walkNodes(this._roots)].find(node => node.button === element) ?? null;
	}
}

function readCommandValue(value: unknown): string | null {
	if (typeof value !== 'object' || value === null) return null;
	const candidate = (value as { readonly value?: unknown }).value;
	return typeof candidate === 'string' ? candidate : null;
}

function isUsableDefinition(value: MenuItemDefinition): boolean {
	return typeof value.label === 'string' && value.label.trim().length > 0;
}

function firstEnabled(nodes: readonly MenuNode[]): MenuNode | null {
	return nodes.find(node => node.definition.isEnabled !== false) ?? null;
}

function lastEnabled(nodes: readonly MenuNode[]): MenuNode | null {
	return [...nodes].reverse().find(node => node.definition.isEnabled !== false) ?? null;
}

function topAncestor(node: MenuNode): MenuNode {
	let current = node;
	while (current.parent) current = current.parent;
	return current;
}

function* walkNodes(nodes: readonly MenuNode[]): Generator<MenuNode> {
	for (const node of nodes) {
		yield node;
		yield* walkNodes(node.children);
	}
}
