// SPDX-License-Identifier: MIT

import type { MarkerCollection } from '../marker.js';
import type { Range } from '../range.js';
import { Operation } from './operation.js';
import { rangeToJSON } from './serialize.js';

export class MarkerOperation extends Operation {
	readonly type = 'marker' as const;
	readonly isDocumentOperation = false;
	readonly name: string;
	readonly oldRange: Range | null;
	readonly newRange: Range | null;
	readonly affectsData: boolean;
	readonly oldAffectsData: boolean | null;
	/** @internal Runtime handle (NOT part of the serialized form). */
	readonly markers: MarkerCollection;

	constructor(
		baseVersion: number,
		name: string,
		oldRange: Range | null,
		newRange: Range | null,
		affectsData: boolean,
		markers: MarkerCollection,
		oldAffectsData: boolean | null = oldRange ? affectsData : null,
	) {
		super(baseVersion);
		this.name = name;
		this.oldRange = oldRange;
		this.newRange = newRange;
		this.affectsData = affectsData;
		this.oldAffectsData = oldAffectsData;
		this.markers = markers;
	}

	_execute(): void {
		if (this.newRange) {
			this.markers._set(this.name, this.newRange, {
				affectsData: this.affectsData,
				managedUsingOperations: true,
			});
		} else {
			this.markers._remove(this.name);
		}
	}

	getReversed(): Operation {
		return new MarkerOperation(
			-1,
			this.name,
			this.newRange,
			this.oldRange,
			this.oldAffectsData ?? this.affectsData,
			this.markers,
			this.affectsData,
		);
	}

	override clone(): MarkerOperation {
		return new MarkerOperation(
			this.baseVersion,
			this.name,
			this.oldRange,
			this.newRange,
			this.affectsData,
			this.markers,
			this.oldAffectsData,
		);
	}

	protected override _extraJSON(): Record<string, unknown> {
		return {
			name: this.name,
			oldRange: this.oldRange ? rangeToJSON(this.oldRange) : null,
			newRange: this.newRange ? rangeToJSON(this.newRange) : null,
			affectsData: this.affectsData,
		};
	}
}
