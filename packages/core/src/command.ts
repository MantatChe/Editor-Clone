// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import type Editor from './editor.js';

/**
 * Abstract command registered with the editor's {@link CommandCollection}.
 *
 * `refresh()` recomputes `isEnabled` and `value`. The editor calls it when the
 * model document fires `change:data` or the selection fires `change:range`.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 */
export default abstract class Command extends Observable {
	editor: Editor | null = null;

	private readonly _forceDisabled = new Set<string>();

	constructor() {
		super();
		this.set('isEnabled', true);
	}

	/**
	 * Recompute observable state from the current model selection / document.
	 */
	refresh(): void {
		const enabled = this._forceDisabled.size === 0 && this._checkEnabled();
		this.set('isEnabled', enabled);
		this.set('value', this._getValue());
	}

	/** Disable the command under an opaque channel id (stackable). */
	forceDisabled(id: string): void {
		this._forceDisabled.add(id);
		this.refresh();
	}

	/** Re-enable a previously forced channel. */
	clearForceDisabled(id: string): void {
		this._forceDisabled.delete(id);
		this.refresh();
	}

	/** @internal Check if the command is currently available. */
	protected _checkEnabled(): boolean {
		return true;
	}

	/** @internal Get current value (for toggle/state commands). */
	protected _getValue(): unknown {
		return undefined;
	}

	/** Whether executing this command mutates editor data (used for read-only locking). */
	get affectsData(): boolean {
		return true;
	}

	get isEnabled(): boolean {
		return (this.get('isEnabled') as boolean) ?? true;
	}

	get value(): unknown {
		return this.get('value');
	}

	/** Execute the command. Override in subclasses. */
	abstract execute(...args: unknown[]): unknown;

	destroy(): void {
		this._forceDisabled.clear();
		this.stopListening();
	}
}
