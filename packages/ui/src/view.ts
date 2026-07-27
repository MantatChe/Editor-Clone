// SPDX-License-Identifier: MIT

import { EditorCloneError, Observable } from '@editor-clone/utils';
import type Template from './template.js';
import { preparePopupPortal, releasePopupPortals, syncPopupPortal } from './popupcontainer.js';

/**
 * Module-private child lifecycle store — keeps `_unboundChildren` off the public API.
 *
 * @internal
 */
const UNBOUND_CHILDREN = new WeakMap<View, Set<View>>();

function getUnboundChildren(view: View): Set<View> {
	let set = UNBOUND_CHILDREN.get(view);
	if (!set) {
		set = new Set();
		UNBOUND_CHILDREN.set(view, set);
	}
	return set;
}

/**
 * Base UI view — imperative DOM widget with optional {@link Template} bindings.
 *
 * `render()` is idempotent per architecture §5.1.
 *
 * @see https://html.spec.whatwg.org/multipage/webappapis.html#dom-document-createelement
 */
export default abstract class View extends Observable {
	element: HTMLElement | null = null;
	template?: Template;

	private _isRendered = false;
	private _isDestroyed = false;
	private _connectionObserver: MutationObserver | null = null;
	private _popupObserver: MutationObserver | null = null;

	constructor() {
		super();
		this.set('isConnected', false, { silent: true });
	}

	render(): void {
		if (this._isRendered) return;
		if (this._isDestroyed) {
			throw new EditorCloneError('ui:view-render-after-destroy');
		}

		if (this.template) {
			const { element } = this.template.render();
			this.element = element;
		} else {
			this.element = this.createElement();
		}

		this._isRendered = true;
		this._startConnectionObserver();
		this._startPopupPortalObserver();
	}

	destroy(): void {
		if (this._isDestroyed) return;
		this._isDestroyed = true;
		releasePopupPortals(this);

		const children = UNBOUND_CHILDREN.get(this);
		if (children) {
			for (const child of children) {
				child.destroy();
			}
			children.clear();
			UNBOUND_CHILDREN.delete(this);
		}

		if (this.element?.parentNode) {
			this.element.parentNode.removeChild(this.element);
		}
		this.element = null;
		this._isRendered = false;
		this._stopConnectionObserver();
		this._popupObserver?.disconnect();
		this._popupObserver = null;
		this._syncConnectedState();

		this.template?.destroy();
		this.template = undefined;
		this.stopListening();
		this.unbind();
	}

	registerChild(child: View): void {
		getUnboundChildren(this).add(child);
		if (!child.element) child.render();

		const childElement = child.element;
		if (!childElement) return;

		// Reparent only when the child is mounted outside this view subtree.
		if (childElement.parentNode && this.element && !this.element.contains(childElement)) {
			childElement.parentNode.removeChild(childElement);
		}
	}

	unregisterChild(child: View): void {
		const children = UNBOUND_CHILDREN.get(this);
		if (!children) return;
		children.delete(child);
		if (children.size === 0) UNBOUND_CHILDREN.delete(this);
	}

	protected createElement(): HTMLElement {
		return document.createElement('div');
	}

	focus(): void {
		this.element?.focus();
	}

	isVisible(): boolean {
		const element = this.element;
		if (!element || this._isDestroyed || !element.isConnected) return false;
		if (this.get('isVisible') === false) return false;

		let current: HTMLElement | null = element;
		while (current) {
			if (current.hidden || current.getAttribute('aria-hidden') === 'true') return false;

			const computed = current.ownerDocument.defaultView?.getComputedStyle(current);
			const display = computed?.display || current.style.display;
			const visibility = computed?.visibility || current.style.visibility;
			const opacity = computed?.opacity || current.style.opacity;

			if (display === 'none') return false;
			if (visibility === 'hidden' || visibility === 'collapse') return false;
			if (opacity === '0') return false;

			current = current.parentElement;
		}

		return true;
	}

	get isRendered(): boolean {
		return this._isRendered;
	}

	get isDestroyed(): boolean {
		return this._isDestroyed;
	}

	get isConnected(): boolean {
		const isConnected = this._readConnectedState();
		if (this.get('isConnected') !== isConnected) {
			this.set('isConnected', isConnected);
		}
		return isConnected;
	}

	private _startConnectionObserver(): void {
		this._stopConnectionObserver();
		this._syncConnectedState();

		const doc = this.element?.ownerDocument;
		const root = doc?.documentElement;
		if (!root || typeof MutationObserver === 'undefined') return;

		this._connectionObserver = new MutationObserver(() => this._syncConnectedState());
		this._connectionObserver.observe(root, { childList: true, subtree: true });
	}

	private _startPopupPortalObserver(): void {
		this._popupObserver?.disconnect();
		this._popupObserver = null;
		const root = this.element;
		if (!root || typeof MutationObserver === 'undefined') return;
		const panels = [
			...root.querySelectorAll<HTMLElement>('[class*="-dialog__panel"]'),
		];
		if (panels.length === 0) return;
		const anchor =
			root.querySelector<HTMLElement>('button[aria-haspopup]') ??
			root.querySelector<HTMLElement>('button') ??
			root;
		for (const panel of panels) preparePopupPortal(this, panel, anchor);
		this._popupObserver = new MutationObserver(records => {
			for (const record of records) {
				const panel = record.target;
				if (!(panel instanceof HTMLElement)) continue;
				syncPopupPortal(this, panel, anchor, !panel.hidden);
			}
		});
		for (const panel of panels) {
			this._popupObserver.observe(panel, { attributes: true, attributeFilter: ['hidden'] });
		}
	}

	private _stopConnectionObserver(): void {
		this._connectionObserver?.disconnect();
		this._connectionObserver = null;
	}

	private _syncConnectedState(): void {
		this.set('isConnected', this._readConnectedState());
	}

	private _readConnectedState(): boolean {
		return Boolean(this.element?.isConnected);
	}
}
