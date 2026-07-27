// SPDX-License-Identifier: MIT

import { Observable } from '@editor-clone/utils';
import { Differ, type DiffItem } from './differ.js';
import { DocumentSelection } from './documentselection.js';
import { Element } from './element.js';
import { History } from './history.js';
import { MarkerCollection } from './marker.js';
import { Position } from './position.js';
import { Range } from './range.js';
import { RootElement } from './rootelement.js';
import { Schema } from './schema.js';
import { Selection } from './selection.js';
import { Text } from './text.js';
import { Writer, type InsertObjectOptions, type InsertObjectTarget } from './writer.js';
import {
	assertDocumentSnapshot,
	DOCUMENT_SNAPSHOT_VERSION,
	hydrateRootFromSnapshot,
	markersToSnapshot,
	rootToSnapshot,
	type DocumentSnapshot,
} from './snapshot.js';
import type { Operation } from './operation/operation.js';
import { OperationFactory } from './operation/operationfactory.js';
import {
	deserializeRange,
	rangeToJSON,
	type SerializedOperation,
	type SerializedRange,
} from './operation/serialize.js';

export type PostFixer = (writer: Writer) => boolean;

/**
 * Payload fired with the `change:data` event after every `change()` call
 * that produces at least one operation.
 */
export interface ChangeDataPayload {
	changes: DiffItem[];
	operations: Operation[];
	/** When false, undo plugin must not record this batch. Default true. */
	isUndoable?: boolean;
	/** True when the batch was produced by undo/redo replay. */
	isUndoRedo?: boolean;
	/**
	 * True when the batch replaced an entire model root from data input.
	 * Editing downcast can use this to perform one full root sync instead of
	 * replaying a large remove/insert diff storm.
	 */
	isDocumentReset?: boolean;
	/** Root affected by {@link isDocumentReset}; defaults to `main`. */
	documentResetRootName?: string;
	/** Model selection snapshot taken before the batch callback ran. */
	selectionBefore?: SerializedSelection;
	/** Model selection snapshot after operations/post-fixers completed. */
	selectionAfter?: SerializedSelection;
	/** Optional logical undo group used by cross-package features such as typing. */
	undoGroup?: string | null;
	/**
	 * Text inserted by the originating input operation, when known.
	 *
	 * This lets auto-* features cheaply reject ordinary typing that cannot
	 * possibly trigger them instead of rescanning the current block on every
	 * keystroke in large documents.
	 */
	inputText?: string | null;
	/** Browser/editor input type that originated this batch, when known. */
	inputType?: string | null;
	/** Keyboard key that originated this batch, when known. */
	inputKey?: string | null;
}

export interface SerializedSelection {
	readonly ranges: SerializedRange[];
	readonly isBackward: boolean;
	readonly attributes: Array<[string, unknown]>;
}

export interface DocumentChangeOptions {
	isUndoable?: boolean;
	isUndoRedo?: boolean;
	undoGroup?: string | null;
	isDocumentReset?: boolean;
	documentResetRootName?: string;
	inputText?: string | null;
	inputType?: string | null;
	inputKey?: string | null;
}

export interface ModifySelectionOptions {
	direction?: 'forward' | 'backward';
	unit?: 'character' | 'word';
}

const GRAVEYARD_ROOT = '$graveyard';

export class Document extends Observable {
	readonly schema: Schema;
	readonly selection: DocumentSelection;
	readonly markers: MarkerCollection;
	readonly history: History;
	private _version = 0;
	private readonly _roots = new Map<string, RootElement>();
	private readonly _postFixers: PostFixer[] = [];
	private _activeWriter: Writer | null = null;
	private readonly _enqueued: Array<(w: Writer) => void> = [];
	private _activeOperations: Operation[] = [];
	private _activeChangeOptions: DocumentChangeOptions | null = null;
	private readonly _differ = new Differ();

	constructor() {
		super();
		this.schema = new Schema();
		this.markers = new MarkerCollection();
		this.selection = new DocumentSelection();
		this.history = new History(this);
		const graveyard = new RootElement(this, '$root', GRAVEYARD_ROOT);
		this._roots.set(GRAVEYARD_ROOT, graveyard);
	}

	get version(): number {
		return this._version;
	}

	get graveyard(): RootElement {
		return this._roots.get(GRAVEYARD_ROOT)!;
	}

	createRoot(elementName = '$root', rootName = 'main'): RootElement {
		if (this._roots.has(rootName)) {
			throw new Error(`Document.createRoot: root '${rootName}' already exists`);
		}
		const root = new RootElement(this, elementName, rootName);
		this._roots.set(rootName, root);
		return root;
	}

	getRoot(rootName = 'main'): RootElement | null {
		return this._roots.get(rootName) ?? null;
	}

	getRootNames(): string[] {
		const names: string[] = [];
		for (const [name] of this._roots) {
			if (name !== GRAVEYARD_ROOT) names.push(name);
		}
		return names;
	}

	getRoots(): RootElement[] {
		const roots: RootElement[] = [];
		for (const [name, root] of this._roots) {
			if (name !== GRAVEYARD_ROOT) roots.push(root);
		}
		return roots;
	}

	toSnapshot(): DocumentSnapshot {
		const roots: Record<string, ReturnType<typeof rootToSnapshot>> = {};
		for (const [name, root] of this._roots) {
			roots[name] = rootToSnapshot(root);
		}
		return {
			schemaVersion: DOCUMENT_SNAPSHOT_VERSION,
			version: this._version,
			roots,
			markers: markersToSnapshot(this.markers),
		};
	}

	static fromSnapshot(input: unknown): Document {
		const snapshot = assertDocumentSnapshot(input);
		const doc = new Document();
		for (const [rootName, serializedRoot] of Object.entries(snapshot.roots)) {
			const root = rootName === GRAVEYARD_ROOT ? doc.graveyard : doc.createRoot(serializedRoot.name, rootName);
			hydrateRootFromSnapshot(root, serializedRoot);
		}
		for (const marker of snapshot.markers) {
			doc.markers._set(marker.name, deserializeRange(doc, marker.range), {
				affectsData: marker.affectsData,
				managedUsingOperations: marker.managedUsingOperations,
			});
		}
		doc._version = snapshot.version;
		return doc;
	}

	static replay(snapshot: unknown, operations: readonly SerializedOperation[]): Document {
		if (!Array.isArray(operations)) {
			throw new Error('Document.replay: operations must be an array');
		}
		const doc = Document.fromSnapshot(snapshot);
		doc.change(
			writer => {
				for (const serialized of operations) {
					writer.applyOperation(OperationFactory.fromJSON(serialized, doc));
				}
			},
			{ isUndoable: false },
		);
		return doc;
	}

	change<T>(callback: (writer: Writer) => T, options?: DocumentChangeOptions): T {
		if (this._activeWriter) {
			return callback(this._activeWriter);
		}
		const batch: Operation[] = [];
		this._activeOperations = batch;
		this._activeChangeOptions = options ?? null;
		const writer = new Writer(this, batch);
		this._activeWriter = writer;
		const selectionBefore = snapshotSelection(this.selection);
		let result: T;
		try {
			this.fire('beforeChanges');
			result = callback(writer);
			this._runPostFixers(writer);
		} finally {
			this._activeWriter = null;
			this._activeOperations = [];
			this._activeChangeOptions = null;
		}
		this.fire('change');
		if (batch.length > 0) {
			const selectionAfter = snapshotSelection(this.selection);
			this._recordHistory(batch);
			const changes = this._differ.diff(batch);
			this.fire('change:data', {
				changes,
				operations: batch,
				isUndoable: options?.isUndoable ?? true,
				isUndoRedo: options?.isUndoRedo ?? false,
				isDocumentReset: options?.isDocumentReset ?? false,
				documentResetRootName: options?.documentResetRootName,
				undoGroup: options?.undoGroup ?? null,
				inputText: options?.inputText ?? null,
				inputType: options?.inputType ?? null,
				inputKey: options?.inputKey ?? null,
				selectionBefore,
				selectionAfter,
			} satisfies ChangeDataPayload);
		}
		this.fire('afterChanges');
		this._flushEnqueued();
		return result;
	}

	enqueueChange(callback: (writer: Writer) => void): void {
		if (this._activeWriter) {
			this._enqueued.push(callback);
			return;
		}
		this.change(callback);
	}

	/**
	 * Insert an object element at a model position/range/selection.
	 *
	 * This intentionally lives on Document as the public model facade while the
	 * Writer performs the tree surgery, including splitting text when an inline
	 * object is inserted in the middle of a text run.
	 */
	insertObject(
		object: Element,
		target?: InsertObjectTarget,
		_placeOrOffset?: unknown,
		options: InsertObjectOptions = {},
	): Element {
		let inserted = object;
		this.change(writer => {
			inserted = writer.insertObject(object, target, options);
		});
		return inserted;
	}

	registerPostFixer(callback: PostFixer): () => void {
		this._postFixers.push(callback);
		return () => {
			const index = this._postFixers.indexOf(callback);
			if (index !== -1) this._postFixers.splice(index, 1);
		};
	}

	createSelection(target?: Range | Position | Selection | null): Selection {
		const selection = new Selection();
		if (target) selection.setTo(target);
		return selection;
	}

	createRange(start: Position, end?: Position): Range {
		if (end && start.root === end.root && start.isAfter(end)) return new Range(end, start);
		return new Range(start, end);
	}

	/**
	 * Moves or extends a model selection by a character or word boundary.
	 *
	 * Word movement intentionally treats adjacent text nodes with different
	 * inline attributes as one transparent text stream, matching native
	 * `Selection.modify()` behavior for inline elements.
	 */
	modifySelection(selection: Selection, options: ModifySelectionOptions = {}): void {
		const focus = selection.focus ?? selection.getLastPosition() ?? selection.getFirstPosition();
		if (!focus) return;
		const direction = options.direction === 'backward' ? 'backward' : 'forward';
		const unit = options.unit === 'word' ? 'word' : 'character';
		const target =
			unit === 'word' ? wordBoundaryPosition(focus, direction) : characterBoundaryPosition(focus, direction);
		selection.setFocus(target);
	}

	/**
	 * Operations accumulated in the active {@link change} batch.
	 * Empty outside an in-flight `change()` / post-fixer pass.
	 */
	getPendingOperations(): readonly Operation[] {
		return this._activeOperations;
	}

	/**
	 * Options of the currently running outer `change()` batch.
	 * Empty outside an in-flight batch.
	 *
	 * Used by UI layers that receive synchronous selection events before the
	 * matching `change:data` payload is emitted.
	 */
	getActiveChangeOptions(): Readonly<DocumentChangeOptions> | null {
		return this._activeChangeOptions;
	}

	toJSON(): unknown {
		const out: Record<string, unknown> = {
			version: this._version,
			roots: {},
		};
		for (const [name, root] of this._roots) {
			(out.roots as Record<string, unknown>)[name] = root.toJSON();
		}
		return out;
	}

	// -------------------------------------------------------------------
	// Internal helpers
	// -------------------------------------------------------------------

	private _recordHistory(batch: Operation[]): void {
		for (const op of batch) {
			this.history.addOperation(op, this._version);
		}
	}

	private _runPostFixers(writer: Writer): void {
		if (this._postFixers.length === 0) return;
		let pass = 0;
		while (pass < 50) {
			let changed = false;
			for (const fix of this._postFixers) {
				if (fix(writer)) changed = true;
			}
			if (!changed) return;
			pass += 1;
		}
		throw new Error('Document.change: post-fixers did not converge after 50 passes');
	}

	private _flushEnqueued(): void {
		while (this._enqueued.length > 0) {
			const callback = this._enqueued.shift()!;
			this.change(callback);
		}
	}

	/** @internal Used by Writer to ensure mutation only happens inside `change()`. */
	_assertWriter(writer: Writer): void {
		if (writer !== this._activeWriter) {
			throw new Error('Writer used outside of Document.change()');
		}
	}

	/** @internal Used by Writer to advance the version counter after each operation. */
	_incrementVersion(): void {
		this._version += 1;
	}

	/** @internal Returns the current operation batch array (populated by Writer). */
	get _batch(): Operation[] {
		return this._activeOperations;
	}
}

function snapshotSelection(selection: DocumentSelection): SerializedSelection {
	return {
		ranges: [...selection.getRanges()].map(rangeToJSON),
		isBackward: selection.isBackward,
		attributes: [...selection.getAttributes()],
	};
}

function characterBoundaryPosition(position: Position, direction: 'forward' | 'backward'): Position {
	const parent = position.parent;
	const offset =
		direction === 'backward' ? Math.max(0, position.offset - 1) : Math.min(parent.maxOffset, position.offset + 1);
	return Position.fromParentAndOffset(parent, offset);
}

function wordBoundaryPosition(position: Position, direction: 'forward' | 'backward'): Position {
	const block = textContainerAtPosition(position);
	if (!block) return characterBoundaryPosition(position, direction);
	const offset = Math.max(0, Math.min(position.offset, block.maxOffset));
	const text = textContentInOffsetSpace(block);
	const targetOffset = direction === 'backward' ? previousWordBoundary(text, offset) : nextWordBoundary(text, offset);
	return Position.fromParentAndOffset(block, targetOffset);
}

function textContainerAtPosition(position: Position): Element | null {
	let current: Element | import('./documentfragment.js').DocumentFragment | null = position.parent;
	while (current instanceof Element) {
		if (hasTextContent(current)) return current;
		current = current.parent ?? null;
	}
	return null;
}

function hasTextContent(element: Element): boolean {
	for (const child of element.getChildren()) {
		if (child instanceof Text) return true;
	}
	return false;
}

function textContentInOffsetSpace(element: Element): string {
	let text = '';
	for (const child of element.getChildren()) {
		if (child instanceof Text) text += child.data;
		else text += ' '.repeat(child.offsetSize);
	}
	return text;
}

function previousWordBoundary(text: string, offset: number): number {
	let cursor = Math.max(0, Math.min(offset, text.length));
	while (cursor > 0 && isWordSeparator(text[cursor - 1]!)) cursor -= 1;
	while (cursor > 0 && !isWordSeparator(text[cursor - 1]!)) cursor -= 1;
	return cursor;
}

function nextWordBoundary(text: string, offset: number): number {
	let cursor = Math.max(0, Math.min(offset, text.length));
	while (cursor < text.length && isWordSeparator(text[cursor]!)) cursor += 1;
	while (cursor < text.length && !isWordSeparator(text[cursor]!)) cursor += 1;
	return cursor;
}

function isWhitespace(character: string): boolean {
	return /\s/u.test(character);
}

/** Characters which delimit a word for model word-unit movement. */
function isWordSeparator(character: string): boolean {
	return isWhitespace(character) || character === '+';
}
