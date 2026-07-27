// SPDX-License-Identifier: MIT

import { Emitter } from '@editor-clone/utils';
import type ViewDocument from './document.js';

/**
 * Abstract base for all view-layer observers.
 *
 * Lifecycle:
 * 1. `new XObserver(viewDoc, …deps)` — construct (disabled by default).
 * 2. `observe(domRoot)` — attach DOM listeners; **auto-enables** so the
 *    observer starts firing immediately. Most callers want this.
 * 3. `disable()` / `enable()` — pause / resume without removing listeners.
 * 4. `stopObserving()` / `destroy()` — fully detach.
 *
 * ## ViewDocument event bus
 * Every observer event MUST also reach `viewDocument`. The base class wires
 * this up via {@link Emitter.delegate}: subclasses declare the events they
 * emit by passing them to {@link Observer.delegateEvents}; the base does the
 * rest. Plugins/controllers should always subscribe on `viewDocument`, never
 * on individual observer instances.
 */
export default abstract class Observer extends Emitter {
	readonly viewDocument: ViewDocument;
	private _enabled = false;
	private _delegatedEvents: readonly string[] = [];

	constructor(viewDocument: ViewDocument) {
		super();
		this.viewDocument = viewDocument;
	}

	/**
	 * Subclass hook. Implementations must call `super.observe(domRoot)` (or
	 * `this.enable()` directly) at the end so the observer becomes active.
	 */
	observe(_domRoot: HTMLElement): void {
		// Default: just enable. Subclasses override and call super.observe().
		this.enable();
	}

	/**
	 * Declare which event names this observer forwards to `viewDocument`.
	 * Must be called from the subclass constructor (so the delegation is in
	 * place before any DOM listener fires). Calling twice replaces the
	 * previous delegation set.
	 *
	 * @internal
	 */
	protected delegateEvents(events: readonly string[]): void {
		if (this._delegatedEvents.length > 0) {
			this.stopDelegating(this._delegatedEvents.slice(), this.viewDocument);
		}
		this._delegatedEvents = events;
		if (events.length > 0) {
			this.delegate(events.slice(), this.viewDocument);
		}
	}

	abstract stopObserving(): void;

	disable(): void {
		this._enabled = false;
	}

	enable(): void {
		this._enabled = true;
	}

	get isEnabled(): boolean {
		return this._enabled;
	}

	destroy(): void {
		this.stopObserving();
		this.disable();
		this.stopListening();
		if (this._delegatedEvents.length > 0) {
			this.stopDelegating(this._delegatedEvents.slice(), this.viewDocument);
			this._delegatedEvents = [];
		}
	}
}
