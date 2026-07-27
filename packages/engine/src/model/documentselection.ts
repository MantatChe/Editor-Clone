// SPDX-License-Identifier: MIT

import { Selection } from './selection.js';

export type SelectionGravity = 'toNext' | 'toPrevious';

/**
 * Selection bound to a {@link Document}. Supports a gravity override (used by
 * inline-attribute features like Bold to control which side of an attribute
 * boundary a freshly-typed character inherits attributes from).
 */
export class DocumentSelection extends Selection {
	private _gravityOverride: SelectionGravity | null = null;
	private _gravityToken = 0;

	get isGravityOverridden(): boolean {
		return this._gravityOverride !== null;
	}

	/** @internal */
	_overrideGravity(): number {
		this._gravityOverride = 'toPrevious';
		this._gravityToken += 1;
		this.fire('change:gravity', this._gravityOverride);
		return this._gravityToken;
	}

	/** @internal */
	_restoreGravity(token: number): void {
		if (token !== this._gravityToken) return;
		this._gravityOverride = null;
		this.fire('change:gravity', null);
	}
}
