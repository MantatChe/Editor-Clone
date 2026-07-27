// SPDX-License-Identifier: MIT
//
// History: stores serialized operations and exposes undo metadata.
//
// Operations are stored as serialized JSON (`SerializedOperation[]`).
// Deserialization happens on demand via `OperationFactory.fromJSON()`.

import type { Document } from './document.js';
import type { Operation } from './operation/operation.js';
import { OperationFactory } from './operation/operationfactory.js';
import type { SerializedOperation } from './operation/serialize.js';

const UNDONE_MARKER = -1;

/** @internal */
interface HistoryEntry {
	serialized: SerializedOperation;
	/**
	 * Grouping key for undo/redo. All ops produced inside one `change()` share
	 * the same value (assigned by `Document._recordHistory`). After being
	 * undone the entry is re-flagged with `UNDONE_MARKER` so future
	 * `getUndoableOperations` calls skip it.
	 */
	undoBatchId: number;
}

export class History {
	private readonly _document: Document;
	private readonly _entries: HistoryEntry[] = [];

	constructor(document: Document) {
		this._document = document;
	}

	/** Total number of recorded operations (across all versions). */
	get length(): number {
		return this._entries.length;
	}

	/**
	 * Records an operation. Called by Document after each op is executed.
	 *
	 * @param undoBatchId - Required grouping key. Document passes the
	 *   post-batch version so every op produced by one `change()` shares the
	 *   same value.
	 */
	addOperation(op: Operation, undoBatchId: number): void {
		this._entries.push({
			serialized: op.toJSON(),
			undoBatchId,
		});
	}

	/**
	 * Returns the operation at the given 1-indexed version.
	 * Returns null if version is out of range.
	 */
	getOperation(version: number): Operation | null {
		const entry = this._entryForAppliedVersion(version);
		return entry ? OperationFactory.fromJSON(entry.serialized, this._document) : null;
	}

	/**
	 * Returns all operations in the inclusive version range [from, to].
	 * 1-indexed. Returns empty array if range is invalid.
	 */
	getOperations(fromVersion?: number, toVersion?: number): Operation[] {
		return this._entriesInVersionRange(fromVersion, toVersion).map(entry =>
			OperationFactory.fromJSON(entry.serialized, this._document),
		);
	}

	/**
	 * Returns the reversed operations of every non-undone entry in the given
	 * range, in reverse application order (latest first). Apply each returned
	 * op inside one `Document.change()` to undo the range.
	 */
	getUndoableOperations(fromVersion?: number, toVersion?: number): Operation[] {
		const entries = this._entriesInVersionRange(fromVersion, toVersion);
		const reversed: Operation[] = [];
		for (let i = entries.length - 1; i >= 0; i--) {
			const entry = entries[i]!;
			if (entry.undoBatchId === UNDONE_MARKER) continue;
			const op = OperationFactory.fromJSON(entry.serialized, this._document);
			reversed.push(op.getReversed());
		}
		return reversed;
	}

	/**
	 * Returns the batch id assigned to the entry at the 1-indexed version.
	 * Pair with `markOperationsAsUndone` to flag a whole batch.
	 */
	getBatchId(version: number): number | null {
		const entry = this._entryForAppliedVersion(version);
		if (!entry) return null;
		return entry.undoBatchId === UNDONE_MARKER ? null : entry.undoBatchId;
	}

	/**
	 * Marks every entry in the 1-indexed inclusive range [from, to] as undone.
	 * Subsequent `getUndoableOperations` calls skip these entries.
	 */
	markOperationsAsUndone(fromVersion: number, toVersion: number): void {
		for (const entry of this._entriesInVersionRange(fromVersion, toVersion)) entry.undoBatchId = UNDONE_MARKER;
	}

	private _entryForAppliedVersion(version: number): HistoryEntry | null {
		return (
			this._entries.find(entry => appliedVersion(entry) === version) ??
			this._legacyOrdinalEntryIfUnambiguous(version)
		);
	}

	private _entriesInVersionRange(fromVersion: number | undefined, toVersion: number | undefined): HistoryEntry[] {
		if (this._entries.length === 0) return [];
		const from = fromVersion ?? Math.min(...this._entries.map(appliedVersion));
		const to = toVersion ?? Math.max(...this._entries.map(appliedVersion));
		if (from > to) return [];
		const versionEntries = this._entries.filter(entry => {
			const version = appliedVersion(entry);
			return version >= from && version <= to;
		});
		if (versionEntries.length > 0) return versionEntries;
		return this._legacyOrdinalRangeIfUnambiguous(fromVersion, toVersion);
	}

	private _legacyOrdinalEntryIfUnambiguous(version: number): HistoryEntry | null {
		if (this._entries.length === 0) return null;
		const minAppliedVersion = Math.min(...this._entries.map(appliedVersion));
		if (version < 1 || version > this._entries.length || version >= minAppliedVersion) return null;
		return this._entries[version - 1] ?? null;
	}

	private _legacyOrdinalRangeIfUnambiguous(
		fromVersion: number | undefined,
		toVersion: number | undefined,
	): HistoryEntry[] {
		const minAppliedVersion = Math.min(...this._entries.map(appliedVersion));
		const from = fromVersion ?? 1;
		const to = toVersion ?? this._entries.length;
		if (from < 1 || to < from || to > this._entries.length || from >= minAppliedVersion || to >= minAppliedVersion) {
			return [];
		}
		return this._entries.slice(from - 1, to);
	}
}

function appliedVersion(entry: HistoryEntry): number {
	return entry.serialized.baseVersion + 1;
}
