// SPDX-License-Identifier: MIT

import Observer from '../observer.js';
import type DomConverter from '../domconverter.js';
import type ViewDocument from '../document.js';
import type ViewNode from '../node.js';

export interface MouseObserverViewEventData {
	readonly domEvent: Event;
	readonly eventPhase: number;
	readonly viewTarget: ViewNode | null;
	readonly currentTarget: ViewNode | null;
	readonly propagationPath: readonly ViewNode[];
}

type ViewDocumentWithRenderer = ViewDocument & {
	_getRenderer?(): { readonly domConverter: DomConverter } | null;
};

/**
 * Observes `mousedown`, `mouseup`, `click`, and `contextmenu` events on the editable DOM root.
 */
export default class MouseObserver extends Observer {
	private _domRoot: HTMLElement | null = null;
	private _onMouseDown: ((event: Event) => void) | null = null;
	private _onMouseUp: ((event: Event) => void) | null = null;
	private _onClick: ((event: Event) => void) | null = null;
	private _onContextMenu: ((event: Event) => void) | null = null;

	constructor(viewDocument: ViewDocument) {
		super(viewDocument);
		this.delegateEvents(['mousedown', 'mouseup', 'click', 'contextmenu']);
	}

	override observe(domRoot: HTMLElement): void {
		this._domRoot = domRoot;
		this._onMouseDown = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('mousedown', event, this._buildViewEventData(event));
		};
		this._onMouseUp = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('mouseup', event, this._buildViewEventData(event));
		};
		this._onClick = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('click', event, this._buildViewEventData(event));
		};
		this._onContextMenu = (event: Event) => {
			if (!this.isEnabled) return;
			this.fire('contextmenu', event, this._buildViewEventData(event));
		};
		domRoot.addEventListener('mousedown', this._onMouseDown);
		domRoot.addEventListener('mouseup', this._onMouseUp);
		domRoot.addEventListener('click', this._onClick);
		domRoot.addEventListener('contextmenu', this._onContextMenu);
		super.observe(domRoot);
	}

	stopObserving(): void {
		if (this._domRoot) {
			if (this._onMouseDown) this._domRoot.removeEventListener('mousedown', this._onMouseDown);
			if (this._onMouseUp) this._domRoot.removeEventListener('mouseup', this._onMouseUp);
			if (this._onClick) this._domRoot.removeEventListener('click', this._onClick);
			if (this._onContextMenu) this._domRoot.removeEventListener('contextmenu', this._onContextMenu);
		}
		this._domRoot = null;
	}

	private _buildViewEventData(event: Event): MouseObserverViewEventData {
		const domConverter = (this.viewDocument as ViewDocumentWithRenderer)._getRenderer?.()?.domConverter ?? null;
		const target = event.target instanceof Node && domConverter ?
			domConverter.findCorrespondingViewNode(event.target) :
			null;
		const currentTarget = event.currentTarget instanceof Node && domConverter ?
			domConverter.findCorrespondingViewNode(event.currentTarget) :
			null;
		const viewTarget = target ?? currentTarget;

		return {
			domEvent: event,
			eventPhase: event.eventPhase,
			viewTarget,
			currentTarget,
			propagationPath: viewTarget ? viewPropagationPath(viewTarget) : [],
		};
	}
}

function viewPropagationPath(target: ViewNode): ViewNode[] {
	const path: ViewNode[] = [];
	let current: ViewNode | null = target;

	while (current) {
		path.push(current);
		current = current.parent as ViewNode | null;
	}

	return path;
}
