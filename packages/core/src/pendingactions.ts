// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';

export interface PendingAction {
	readonly message: string;
	readonly id: number;
	/** Timestamp (ms) when this action was added. */
	readonly addedAt: number;
}

/**
 * Tracks pending asynchronous actions (e.g. uploads, autosave) with a
 * configurable timeout. When an action exceeds the timeout, a console
 * warning is emitted and the action is automatically removed.
 *
 * Usage:
 * ```ts
 * const pending = new PendingActions({ timeout: 30000 });
 * const id = pending.add('Uploading image');
 * // ... later ...
 * pending.remove(id);
 * ```
 */
export class PendingActions extends Observable {
	private readonly _actions = new Map<number, PendingAction>();
	private readonly _timers = new Map<number, ReturnType<typeof setTimeout>>();
	private _nextId = 1;
	private readonly _timeout: number;

	/**
	 * @param options.timeout Timeout in milliseconds. Default 30000 (30s).
	 */
	constructor(options?: { timeout?: number }) {
		super();
		this._timeout = options?.timeout ?? 30_000;
	}

	get hasAny(): boolean {
		return this._actions.size > 0;
	}

	get length(): number {
		return this._actions.size;
	}

	[Symbol.iterator](): IterableIterator<PendingAction> {
		return this._actions.values();
	}

	/**
	 * Register a new pending action.
	 * @returns A unique ID that must be passed to `remove()` when done.
	 */
	add(message: string): number {
		const id = this._nextId++;
		const action: PendingAction = {
			message,
			id,
			addedAt: Date.now(),
		};
		this._actions.set(id, action);

		// Start timeout timer.
		if (this._timeout > 0) {
			const timer = setTimeout(() => {
				console.warn(
					`PendingActions: action '${message}' (id=${id}) timed out after ${this._timeout}ms and was removed.`,
				);
				this.remove(id);
			}, this._timeout);
			this._timers.set(id, timer);
		}

		this.fire('add', action);
		if (this._actions.size === 1) {
			this.fire('change:hasAny', true);
		}
		return id;
	}

	/**
	 * Remove a previously registered pending action.
	 */
	remove(id: number): void {
		const action = this._actions.get(id);
		if (!action) return;

		const timer = this._timers.get(id);
		if (timer) {
			clearTimeout(timer);
			this._timers.delete(id);
		}

		this._actions.delete(id);
		this.fire('remove', action);
		if (this._actions.size === 0) {
			this.fire('change:hasAny', false);
		}
	}

	/**
	 * Remove all pending actions and clear all timers.
	 */
	removeAll(): void {
		for (const timer of this._timers.values()) {
			clearTimeout(timer);
		}
		this._timers.clear();
		const hadAny = this._actions.size > 0;
		this._actions.clear();
		if (hadAny) {
			this.fire('change:hasAny', false);
		}
	}

	/**
	 * Tear down all timers.
	 */
	destroy(): void {
		this.removeAll();
		this.stopListening();
	}
}
