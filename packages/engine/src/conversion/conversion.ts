// SPDX-License-Identifier: MIT

import { Emitter, type EmitterEventInfo } from '@editor-clone/utils';
import { describeViewSelection, inputProbe, isInputProbesEnabled } from '../debug/inputprobes.js';
import type { Document as ModelDocument } from '../model/document.js';
import type { ChangeDataPayload } from '../model/document.js';
import type { DiffItemMarker } from '../model/differ.js';
import { Element } from '../model/element.js';
import type { Position } from '../model/position.js';
import { Range } from '../model/range.js';
import { Text } from '../model/text.js';
import type ViewDocument from '../view/document.js';
import type ViewElement from '../view/element.js';
import type ViewPosition from '../view/position.js';
import ViewSelection from '../view/selection.js';
import { DowncastWriter } from '../view/downcastwriter.js';
import { UpcastDispatcher } from './upcastdispatcher.js';
import { DowncastDispatcher, type DowncastEventData } from './downcastdispatcher.js';
import { ConversionHelpers, type ConversionPipeline } from './conversionhelpers.js';
import Mapper from './mapper.js';
import { createDowncastApi, type DowncastConversionApi } from './downcasthelpers.js';
import ModelConsumable from './modelconsumable.js';

/**
 * Grace period after model `change:data` during which stale native selection
 * events from the renderer flush are filtered.
 *
 * 200 ms covers the worst-case Linux headless time between a model mutation
 * and the renderer flushing DOM. Measured at p99 ≈ 130 ms on ubuntu-24.04 GHA
 * runner; 200 ms gives ~50% headroom. If this gets bumped, also bump timing
 * assumptions in `tests/regression/selection-grace-inline-matrix.test.ts`.
 */
export const POST_MUTATION_SELECTION_GRACE_MS = 200;

/**
 * Central conversion registry holding three pipeline instances:
 * - `upcast`: view → model (HTML parse / paste ingest)
 * - `dataDowncast`: model → view (data export)
 * - `editingDowncast`: model → view (live editing)
 *
 * The class also wires model `change:data` and model selection events to
 * the editing pipeline. All view mutations land inside a single
 * `viewDocument.change()` block per model batch, mirroring the
 * mutation-record batching contract of DOM MutationObserver.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 * @see https://dom.spec.whatwg.org/#mutation-observers
 */
export default class Conversion extends Emitter {
	readonly upcast = new UpcastDispatcher();
	readonly dataDowncast = new DowncastDispatcher();
	readonly editingDowncast = new DowncastDispatcher();

	readonly mapper = new Mapper();

	private _unbindModel: (() => void) | null = null;
	private _unbindSelection: (() => void) | null = null;
	private _unbindViewSelection: (() => void) | null = null;
	private _selectionConverterRegistered = false;
	/**
	 * Re-entrancy latch for the DOM ↔ model selection sync. Set while a
	 * native (DOM-origin) selection is being written into the model so the
	 * synchronous model → view → DOM echo cannot re-enter the DOM → model
	 * handler. The asynchronous half of the loop is terminated by the
	 * equality guards on both ends (see {@link bindModelToView}).
	 */
	private _syncingSelection = false;
	/**
	 * While true, ignore DOM → model selection updates that expand a
	 * collapsed model caret into a full-block range. Cleared on the next
	 * animation frame so stale `selectionchange` bursts are all dropped.
	 */
	private _suppressFullBlockDomSync = false;
	/** Drop backward DOM caret sync briefly after each model content mutation. */
	private _postMutationSelectionGraceUntil = 0;
	private _editingView: ViewDocument | null = null;
	private _processingChangeData = false;
	private readonly _queuedChangeData: ChangeDataPayload[] = [];
	private _batchWriter: DowncastWriter | null = null;
	private _batchConsumable: ModelConsumable | null = null;
	private _batchApi: DowncastConversionApi | null = null;

	/**
	 * Get the fluent conversion helper for a given pipeline.
	 */
	for(pipeline: ConversionPipeline): ConversionHelpers {
		switch (pipeline) {
			case 'upcast':
				return new ConversionHelpers('upcast', this.upcast, null, null);
			case 'dataDowncast':
				return new ConversionHelpers('dataDowncast', null, this.dataDowncast, this.mapper);
			case 'editingDowncast':
				return new ConversionHelpers('editingDowncast', null, this.editingDowncast, this.mapper);
		}
	}

	/**
	 * Wire the editing downcast pipeline to model `change:data` so the view
	 * stays in sync. All view mutations batch through one
	 * `viewDocument.change()` per model change set; the renderer is
	 * triggered when the batch closes. Re-entrant `change:data` events
	 * fired while a batch is converting are queued and processed in FIFO
	 * order once the outer batch finishes (audit arch M9).
	 *
	 * Also wires model selection → view selection downcast. Output-direction
	 * selection writes are suppressed while `viewDocument.isComposing`
	 * is true to avoid fighting the IME caret (audit a11y M1).
	 *
	 * @see https://w3c.github.io/editing/docs/editing.html#selection
	 */
	/**
	 * The editing {@link ViewDocument} last passed to {@link bindModelToView},
	 * or `null` when unbound. Used by {@link DataController} composition guards.
	 */
	get editingView(): ViewDocument | null {
		return this._editingView;
	}

	bindModelToView(model: ModelDocument, viewDocument: ViewDocument, viewRootName = 'main'): void {
		this._unbindModel?.();
		this._unbindSelection?.();
		this._unbindViewSelection?.();
		this._editingView = viewDocument;

		this._registerSelectionConverter();

		const handler = (_info: unknown, payload: ChangeDataPayload) => {
			if (!payload.changes.length) return;

			if (this._processingChangeData) {
				this._queuedChangeData.push(payload);
				return;
			}

			const mutationCanMoveNativeCaret = _isViewRootFocused(viewDocument, viewRootName);
			this._suppressFullBlockDomSync = mutationCanMoveNativeCaret;
			this._postMutationSelectionGraceUntil = mutationCanMoveNativeCaret
				? Date.now() + POST_MUTATION_SELECTION_GRACE_MS
				: 0;
			if (typeof requestAnimationFrame === 'function') {
				requestAnimationFrame(() => {
					this._suppressFullBlockDomSync = false;
				});
			} else {
				queueMicrotask(() => {
					this._suppressFullBlockDomSync = false;
				});
			}

			if (_isLargeModelRoot(model, viewRootName)) {
				if (payload.inputText) {
					viewDocument._deferRenderingUntilNextTask();
				} else {
					viewDocument._deferRenderingUntilMicrotask();
				}
			}
			this._drainChangeDataQueue(model, viewDocument, viewRootName, payload);
			// Selection is converted inside each downcast batch (after
			// `convertChanges`) so a single render writes the post-mutation caret.
			// Converting here as well would trigger a second render with a stale
			// view selection and leave the native caret on `(p, 1)` mid-keystroke.
		};

		// Part B — model → view → DOM selection rendering. The converter
		// stores the mapped view selection on `viewDocument.selection`; the
		// renderer (triggered when this `change()` closes) writes it to the
		// native DOM selection.
		//
		// When operations are still pending, a `change:data` is about to fire
		// for the same batch; defer to the data handler above so the selection
		// maps against the updated view. Pure selection moves (no operations —
		// arrow keys, DOM → model sync) are converted immediately here.
		const selectionHandler = (_info: unknown) => {
			if (this._syncingSelection) return;
			if (model.getPendingOperations().length > 0) return;
			this._convertSelectionToView(model, viewDocument, viewRootName);
		};

		// Part A — DOM → model selection bridge. `SelectionObserver` maps the
		// native selection to a view selection and delegates `selectionchange`
		// to the view document; here we map that back to model positions and
		// update the model selection (without producing operations / history).
		const viewSelectionChangeHandler = (_info: unknown, viewSelection?: ViewSelection) => {
			this._applyViewSelectionToModel(model, viewDocument, viewSelection);
		};

		model.on('change:data', handler as (info: unknown, ...args: unknown[]) => void);
		model.selection.on('change:range', selectionHandler as (info: unknown, ...args: unknown[]) => void);
		viewDocument.on('selectionchange', viewSelectionChangeHandler as (info: unknown, ...args: unknown[]) => void);
		this._unbindModel = () => model.off('change:data', handler as (info: unknown, ...args: unknown[]) => void);
		this._unbindSelection = () =>
			model.selection.off('change:range', selectionHandler as (info: unknown, ...args: unknown[]) => void);
		this._unbindViewSelection = () =>
			viewDocument.off(
				'selectionchange',
				viewSelectionChangeHandler as (info: unknown, ...args: unknown[]) => void,
			);
	}

	/**
	 * Convert the current model selection to the view selection inside a view
	 * `change()` block (so the renderer flushes and writes the native DOM
	 * caret when the block closes). Skipped while composing.
	 */
	private _convertSelectionToView(model: ModelDocument, viewDocument: ViewDocument, viewRootName: string): void {
		if (viewDocument.isComposing) return;
		const viewRoot = viewDocument.getRoot(viewRootName);
		if (!viewRoot) return;
		viewDocument.change(() => {
			const writer = new DowncastWriter(viewDocument);
			const api = createDowncastApi(writer, this.mapper, this.editingDowncast);
			const ranges = Array.from(model.selection.getRanges());
			this.editingDowncast.convertSelection(ranges, api, model.selection.isBackward);
		});
	}

	/**
	 * Register the default editing-downcast `selection` converter exactly
	 * once. It maps the model selection ranges to view positions and stores
	 * the result on `viewDocument.selection` so the renderer can drive the
	 * native DOM caret.
	 */
	private _registerSelectionConverter(): void {
		if (this._selectionConverterRegistered) return;
		this._selectionConverterRegistered = true;

		this.editingDowncast.onSelection((_info: EmitterEventInfo, data: DowncastEventData, api) => {
			const viewDocument = api.writer.document;
			if (!viewDocument) return;

			const ranges = data.ranges ?? [];
			const first = ranges[0];
			const last = ranges[ranges.length - 1];
			if (!first || !last) return;

			const isBackward = data.isBackward ?? false;
			const anchorModel = isBackward ? last.end : first.start;
			const focusModel = isBackward ? first.start : last.end;

			try {
				const anchorView = api.mapper.toViewPosition(anchorModel);
				const focusView = api.mapper.toViewPosition(focusModel);
				const viewSelection = new ViewSelection();
				viewSelection._setTo(anchorView, focusView, isBackward);
				viewDocument.selection._setSelection(viewSelection);
			} catch {
				// No view mapping yet (e.g. before first render) — skip.
			}
		});
	}

	/**
	 * Map a DOM-origin view selection back to the model selection.
	 *
	 * Loop termination: the new model selection is compared against the
	 * current one and skipped when equal, so a no-op round trip
	 * (DOM → model → view → DOM) settles without re-firing. The
	 * {@link _syncingSelection} latch additionally blocks synchronous
	 * re-entry. Selection updates are applied directly (no `change()` batch)
	 * so they never produce operations or pollute undo history.
	 */
	private _applyViewSelectionToModel(
		model: ModelDocument,
		viewDocument: ViewDocument,
		viewSelection?: ViewSelection,
	): void {
		if (viewDocument.isComposing) return;
		if (this._syncingSelection) return;

		// One-shot: pointer/keyboard intent must not leak into later spurious
		// `selectionchange` events (e.g. after DOM text sync or probe UI clicks).
		const userIntent = viewDocument.userInitiatedSelection;
		viewDocument._setUserInitiatedSelection(false);

		const sel = viewSelection ?? viewDocument.selection.getSelection();
		const anchor = sel.anchor;
		const focus = sel.focus;
		if (!anchor || !focus) return;

		const selectedObject = resolveSelectedObject(model);
		if (selectedObject && sel.isCollapsed && !userIntent) {
			if (isInputProbesEnabled()) {
				inputProbe('conversion:domToModel', {
					action: 'skip-object-collapse',
					view: describeViewSelection(sel),
					modelObject: selectedObject.name,
				});
			}
			this._restoreViewSelectionFromModel(model, viewDocument, true);
			return;
		}

		let modelAnchor: Position;
		let modelFocus: Position;
		try {
			modelAnchor = this.mapper.toModelPosition(anchor);
			modelFocus = this.mapper.toModelPosition(focus);
		} catch {
			return;
		}

		const backward = modelFocus.isBefore(modelAnchor);
		const start = backward ? modelFocus : modelAnchor;
		const end = backward ? modelAnchor : modelFocus;

		let range: Range;
		try {
			range = new Range(start, end);
		} catch {
			return;
		}
		range = _canonicalRootSelectionRange(model, viewDocument, sel, range);

		const root = model.getRoot('main');
		if (
			!userIntent &&
			root &&
			!range.isCollapsed &&
			model.selection.containsEntireContent(root) &&
			_viewSelectionTouchesRootStart(viewDocument, sel) &&
			!_rangeCoversEntireRoot(range, root)
		) {
			if (isInputProbesEnabled()) {
				inputProbe('conversion:domToModel', {
					action: 'skip-full-root-prefix',
					view: describeViewSelection(sel),
					modelOffset: model.selection.getFirstPosition()?.offset ?? null,
				});
			}
			this._restoreViewSelectionFromModel(model, viewDocument, true);
			return;
		}

		if (range.isCollapsed) {
			const parent = range.start.parent;
			if (parent instanceof Element && model.schema.isObject(parent)) {
				range = Range.createOn(parent);
			}
		}

		if (this._modelSelectionEquals(model, range, backward)) {
			if (isInputProbesEnabled()) {
				inputProbe('conversion:domToModel', {
					action: 'skip-equal',
					view: describeViewSelection(sel),
					modelOffset: model.selection.getFirstPosition()?.offset ?? null,
				});
			}
			return;
		}

		if (!userIntent && range.isCollapsed && !model.selection.isCollapsed && _selectionContainsEntireRoot(model)) {
			if (isInputProbesEnabled()) {
				inputProbe('conversion:domToModel', {
					action: 'skip-full-root-collapse',
					view: describeViewSelection(sel),
					modelOffset: model.selection.getFirstPosition()?.offset ?? null,
				});
			}
			this._restoreViewSelectionFromModel(model, viewDocument, true);
			return;
		}

		if (!userIntent && _selectionIsPartialRootRange(model)) {
			if (isInputProbesEnabled()) {
				inputProbe('conversion:domToModel', {
					action: 'skip-root-range-echo',
					view: describeViewSelection(sel),
					modelOffset: model.selection.getFirstPosition()?.offset ?? null,
				});
			}
			this._restoreViewSelectionFromModel(model, viewDocument, true);
			return;
		}

		if (
			this._suppressFullBlockDomSync &&
			model.selection.isCollapsed &&
			!range.isCollapsed &&
			_isFullBlockContentRange(range)
		) {
			if (isInputProbesEnabled()) {
				inputProbe('conversion:domToModel', {
					action: 'skip-full-block',
					view: describeViewSelection(sel),
					modelOffset: model.selection.getFirstPosition()?.offset ?? null,
				});
			}
			this._restoreViewSelectionFromModel(model, viewDocument, true);
			return;
		}

		const modelCaretOffset = _modelCaretOffset(model);
		if (
			!userIntent &&
			model.selection.isCollapsed &&
			modelCaretOffset != null &&
			_isStaleExpandedSelectionAroundCollapsedCaret(range, model)
		) {
			if (isInputProbesEnabled()) {
				inputProbe('conversion:domToModel', {
					action: 'skip-inline-prefix-artifact',
					view: describeViewSelection(sel),
					modelBefore: modelCaretOffset,
					modelAfter: range.end.offset,
				});
			}
			this._restoreViewSelectionFromModel(model, viewDocument, true);
			return;
		}

		const modelAfter = range.isCollapsed ? (backward ? range.end.offset : range.start.offset) : range.start.offset;

		const inPostMutationGrace = Date.now() < this._postMutationSelectionGraceUntil;
		const collapsedArtifactRewind = range.isCollapsed && model.selection.isCollapsed;
		const inlineSelectionWhollyBeforeCaret = _isInlineSelectionWhollyBeforeCaret(
			range,
			modelCaretOffset,
			modelAfter,
		);
		const inlineSelectionWhollyAfterCaret = _isInlineSelectionWhollyAfterCaret(range, modelCaretOffset, modelAfter);
		const freshInlineSelectionOnDifferentLeaf =
			(inlineSelectionWhollyBeforeCaret || inlineSelectionWhollyAfterCaret) &&
			_incomingSelectionTargetsDifferentTextLeaf(model, range);
		const postMutationArtifactCandidate =
			!(inPostMutationGrace && freshInlineSelectionOnDifferentLeaf) &&
			(range.isCollapsed || (modelCaretOffset != null && range.end.offset >= modelCaretOffset));
		const drillsFromListContainer =
			range.isCollapsed &&
			_isCollapsedInlineContentRange(range) &&
			_isModelListContainerPosition(model.selection.getFirstPosition());

		if (
			modelCaretOffset != null &&
			model.selection.isCollapsed &&
			inPostMutationGrace &&
			!userIntent &&
			!drillsFromListContainer &&
			// The grace window exists to drop browser caret rewinds caused by
			// renderer mutations. Expanded stale ranges normally include the
			// current model caret (e.g. "old highlight around insertion point").
			// Do not drop a fresh range wholly before/after the caret on a different
			// text leaf: that is how native selection immediately after an inline
			// split reaches toolbar commands (P1-S05 / p0-smoke:1539 regression).
			postMutationArtifactCandidate
		) {
			if (isInputProbesEnabled()) {
				inputProbe('conversion:domToModel', {
					action: 'skip-post-mutation-artifact',
					view: describeViewSelection(sel),
					modelBefore: modelCaretOffset,
					modelAfter,
				});
			}
			this._restoreViewSelectionFromModel(model, viewDocument, true);
			return;
		}

		if (
			modelCaretOffset != null &&
			modelAfter < modelCaretOffset &&
			!userIntent &&
			!drillsFromListContainer &&
			!(inPostMutationGrace && freshInlineSelectionOnDifferentLeaf && modelCaretOffset - modelAfter <= 2) &&
			(collapsedArtifactRewind || (inPostMutationGrace && range.isCollapsed))
		) {
			if (isInputProbesEnabled()) {
				inputProbe('conversion:domToModel', {
					action: 'skip-artifact-rewind',
					view: describeViewSelection(sel),
					modelBefore: modelCaretOffset,
					modelAfter,
				});
			}
			this._restoreViewSelectionFromModel(model, viewDocument, true);
			return;
		}

		this._syncingSelection = true;
		try {
			model.selection.setTo(range, { backward });
		} finally {
			this._syncingSelection = false;
		}

		if (isInputProbesEnabled()) {
			inputProbe('conversion:domToModel', {
				action: 'apply',
				view: describeViewSelection(sel),
				modelBefore: modelCaretOffset,
				modelAfter: model.selection.getFirstPosition()?.offset ?? null,
			});
		}
	}

	private _modelSelectionEquals(model: ModelDocument, range: Range, backward: boolean): boolean {
		const sel = model.selection;
		if (sel.rangeCount !== 1) return false;
		const current = sel.getFirstRange();
		if (!current) return false;
		return current.isEqual(range) && sel.isBackward === backward;
	}

	private _restoreViewSelectionFromModel(model: ModelDocument, viewDocument: ViewDocument, render = false): void {
		const restore = () => {
			const ranges = Array.from(model.selection.getRanges());
			const first = ranges[0];
			const last = ranges[ranges.length - 1];
			if (!first || !last) return;

			const isBackward = model.selection.isBackward;
			const anchorModel = isBackward ? last.end : first.start;
			const focusModel = isBackward ? first.start : last.end;

			try {
				const viewSelection = new ViewSelection();
				viewSelection._setTo(
					this.mapper.toViewPosition(anchorModel),
					this.mapper.toViewPosition(focusModel),
					isBackward,
				);
				viewDocument.selection._setSelection(viewSelection);
			} catch {
				// No view mapping yet; the next model→view conversion will settle.
			}
		};

		if (render) {
			viewDocument.change(restore);
		} else {
			restore();
		}
	}

	/**
	 * Perform an initial full downcast of the model root into the view root.
	 * Intended for first-time init and catastrophic recovery
	 * (`EditingController.forceRender`); the steady-state path uses
	 * incremental diff conversion via {@link bindModelToView}.
	 *
	 * @see https://dom.spec.whatwg.org/#concept-node-replace-all
	 */
	syncModelRootToView(
		model: ModelDocument,
		viewDocument: ViewDocument,
		viewRoot: ViewElement,
		rootName = 'main',
		dispatcher: DowncastDispatcher = this.editingDowncast,
		mapper: Mapper = this.mapper,
	): void {
		const modelRoot = model.getRoot(rootName);
		if (!modelRoot) return;

		viewDocument.change(() => {
			const writer = new DowncastWriter(viewDocument);
			const api = createDowncastApi(writer, mapper, dispatcher);

			mapper.bindElements(modelRoot, viewRoot);

			while (viewRoot.childCount > 0) {
				const child = viewRoot.getChild(0)!;
				// Unbind the old view subtree before destroying it. During data
				// loads the model root has already been replaced, so the old model
				// children are no longer reachable from `modelRoot`.
				mapper.unbindViewSubtree(child);
				writer.remove(child);
			}

			for (const child of modelRoot.getChildren()) {
				const viewChild = dispatcher.convertNode(child, api);
				if (viewChild) writer.append(viewRoot, viewChild);
			}

			const markers = [...model.markers.getAll()];
			const orderedMarkers = dispatcher === this.dataDowncast
				? markers
				: markers.sort((a, b) => a.name.localeCompare(b.name));
			for (const marker of orderedMarkers) {
				const range = marker.getRange();
				if (range.root !== modelRoot) continue;
				if (dispatcher === this.dataDowncast && !marker.affectsData) continue;
				dispatcher.convertMarker(
					{
						type: 'marker',
						name: marker.name,
						oldRange: null,
						newRange: range,
						affectsData: marker.affectsData,
						oldMarkerData: null,
						newMarkerData: {
							range,
							affectsData: marker.affectsData,
						},
					} satisfies DiffItemMarker,
					api,
				);
			}

			if (dispatcher === this.editingDowncast && !viewDocument.isComposing) {
				const ranges = Array.from(model.selection.getRanges());
				this.editingDowncast.convertSelection(ranges, api, model.selection.isBackward);
			}
		});
	}

	/**
	 * @internal Test hook — whether re-entrant `change:data` is queued.
	 */
	get _isProcessingChangeData(): boolean {
		return this._processingChangeData;
	}

	/**
	 * @internal Test hook — pending re-entrant batches awaiting drain.
	 */
	get _pendingChangeDataCount(): number {
		return this._queuedChangeData.length;
	}

	/**
	 * @internal Test hook — pooled downcast writer for editing batches.
	 */
	get _editingBatchWriter(): DowncastWriter | null {
		return this._batchWriter;
	}

	private _drainChangeDataQueue(
		model: ModelDocument,
		viewDocument: ViewDocument,
		viewRootName: string,
		initial: ChangeDataPayload,
	): void {
		const queue: ChangeDataPayload[] = [initial];
		while (queue.length > 0) {
			const payload = queue.shift()!;
			this._processingChangeData = true;
			try {
				this._applyChangeDataBatch(model, viewDocument, viewRootName, payload);
			} finally {
				this._processingChangeData = false;
			}
			while (this._queuedChangeData.length > 0) {
				queue.push(this._queuedChangeData.shift()!);
			}
		}
	}

	private _applyChangeDataBatch(
		model: ModelDocument,
		viewDocument: ViewDocument,
		viewRootName: string,
		payload: ChangeDataPayload,
	): void {
		const viewRoot = viewDocument.getRoot(viewRootName);
		const modelRoot = model.getRoot(viewRootName);
		if (!viewRoot || !modelRoot) return;

		this.mapper.bindElements(modelRoot, viewRoot);

		if (payload.isDocumentReset && (payload.documentResetRootName ?? viewRootName) === viewRootName) {
			this.syncModelRootToView(model, viewDocument, viewRoot, viewRootName);
			return;
		}

		const { writer, api } = this._ensureEditingBatch(viewDocument);
		viewDocument.change(() => {
			this.editingDowncast.convertChanges(payload.changes, writer, this.mapper, viewRoot, modelRoot, api);
			if (!viewDocument.isComposing) {
				const ranges = Array.from(model.selection.getRanges());
				this.editingDowncast.convertSelection(ranges, api, model.selection.isBackward);
			}
		});
	}

	private _ensureEditingBatch(viewDocument: ViewDocument): {
		writer: DowncastWriter;
		api: DowncastConversionApi;
	} {
		if (!this._batchWriter || this._batchWriter.document !== viewDocument) {
			this._batchWriter = new DowncastWriter(viewDocument);
			this._batchConsumable = new ModelConsumable();
			this._batchApi = createDowncastApi(
				this._batchWriter,
				this.mapper,
				this.editingDowncast,
				this._batchConsumable,
			);
		}
		return { writer: this._batchWriter, api: this._batchApi! };
	}

	destroy(): void {
		this._unbindModel?.();
		this._unbindModel = null;
		this._unbindSelection?.();
		this._unbindSelection = null;
		this._unbindViewSelection?.();
		this._unbindViewSelection = null;
		this._syncingSelection = false;
		this._suppressFullBlockDomSync = false;
		this._editingView = null;
		this._queuedChangeData.length = 0;
		this._processingChangeData = false;
		this._batchWriter = null;
		this._batchConsumable = null;
		this._batchApi = null;
		this.stopListening();
	}
}

function _isLargeModelRoot(model: ModelDocument, rootName: string): boolean {
	const root = model.getRoot(rootName);
	return Boolean(root && root.childCount > 100);
}

function _modelCaretOffset(model: ModelDocument): number | null {
	const pos = model.selection.getFirstPosition();
	if (!pos) return null;
	if (model.selection.isCollapsed) return pos.offset;
	const focus = model.selection.focus;
	return focus?.offset ?? pos.offset;
}

function _selectionContainsEntireRoot(model: ModelDocument): boolean {
	const root = model.getRoot('main');
	return Boolean(root && model.selection.containsEntireContent(root));
}

function _selectionIsPartialRootRange(model: ModelDocument): boolean {
	const root = model.getRoot('main');
	if (!root || model.selection.isCollapsed || model.selection.containsEntireContent(root)) return false;
	if (model.selection.rangeCount !== 1) return false;
	const range = model.selection.getFirstRange();
	if (!range) return false;
	return range.start.parent === root && range.end.parent === root && range.start.offset < range.end.offset;
}

/**
 * Native full-document selections often anchor at the editable root but focus
 * inside the final text leaf (`div@0 → #text@end`). The model must still see a
 * canonical root range; otherwise the next insert/delete treats the selection
 * as a partial cross-ancestor range and leaves leading/trailing blocks behind.
 */
function _canonicalRootSelectionRange(
	model: ModelDocument,
	viewDocument: ViewDocument,
	viewSelection: ViewSelection,
	range: Range,
): Range {
	const root = model.getRoot('main');
	const viewRoot = viewDocument.getRoot('main');
	if (!root) return range;
	if (
		!viewRoot ||
		(!_viewPositionIsRootStart(viewSelection.anchor, viewRoot) &&
			!_viewPositionIsRootStart(viewSelection.focus, viewRoot))
	) {
		return range;
	}
	if (_positionReachesRootStart(range.start, root) && _positionReachesRootEnd(range.end, root)) {
		return Range.createIn(root);
	}
	return range;
}

function _viewPositionIsRootStart(position: ViewPosition | null, viewRoot: ViewElement): boolean {
	return Boolean(position && position.parent === viewRoot && position.offset === 0);
}

function _viewSelectionTouchesRootStart(viewDocument: ViewDocument, viewSelection: ViewSelection): boolean {
	const viewRoot = viewDocument.getRoot('main');
	return Boolean(
		viewRoot &&
		(_viewPositionIsRootStart(viewSelection.anchor, viewRoot) ||
			_viewPositionIsRootStart(viewSelection.focus, viewRoot)),
	);
}

function _rangeCoversEntireRoot(range: Range, root: Element): boolean {
	return _positionReachesRootStart(range.start, root) && _positionReachesRootEnd(range.end, root);
}

function _positionReachesRootStart(position: Position, root: Element): boolean {
	if (position.root !== root) return false;
	let parent = position.parent;
	let offset = position.offset;

	while (parent instanceof Element) {
		if (offset !== 0) return false;
		if (parent === root) return true;
		const grandparent = parent.parent;
		if (!(grandparent instanceof Element)) return false;
		const startOffset = parent.startOffset;
		if (startOffset !== 0) return false;
		parent = grandparent;
		offset = startOffset;
	}

	return false;
}

function _positionReachesRootEnd(position: Position, root: Element): boolean {
	if (position.root !== root) return false;
	let parent = position.parent;
	let offset = position.offset;

	while (parent instanceof Element) {
		if (offset !== parent.maxOffset) return false;
		if (parent === root) return true;
		const grandparent = parent.parent;
		if (!(grandparent instanceof Element)) return false;
		const endOffset = parent.endOffset;
		if (endOffset == null) return false;
		parent = grandparent;
		offset = endOffset;
	}

	return false;
}

/** Caret parked on the list container (e.g. native `(ul, n)`) rather than inside an item. */
function _isModelListContainerPosition(pos: Position | null): boolean {
	if (!pos) return false;
	return pos.parent instanceof Element && pos.parent.name === 'list';
}

/** Collapsed range inside a block that holds inline content (`listItem`, `paragraph`, …). */
function _isCollapsedInlineContentRange(range: Range): boolean {
	if (!range.isCollapsed) return false;
	const parent = range.start.parent;
	if (!(parent instanceof Element)) return false;
	return parent.name === 'listItem' || parent.name === 'paragraph';
}

/** True when the mapped range/caret sits entirely before the current model caret. */
function _isInlineSelectionWhollyBeforeCaret(
	range: Range,
	modelCaretOffset: number | null,
	modelAfter: number,
): boolean {
	if (modelCaretOffset == null || modelAfter >= modelCaretOffset) return false;
	if (range.isCollapsed) return _isCollapsedInlineContentRange(range);
	return range.end.offset < modelCaretOffset;
}

/** True when the mapped range/caret sits entirely after the current model caret. */
function _isInlineSelectionWhollyAfterCaret(
	range: Range,
	modelCaretOffset: number | null,
	modelAfter: number,
): boolean {
	if (modelCaretOffset == null || modelAfter <= modelCaretOffset) return false;
	if (range.isCollapsed) return _isCollapsedInlineContentRange(range);
	return range.start.offset > modelCaretOffset;
}

function _textLeafContext(pos: Position): Text | null {
	const interior = pos.textNode;
	if (interior) return interior;
	const after = pos.nodeAfter;
	if (after instanceof Text) return after;
	const before = pos.nodeBefore;
	if (before instanceof Text) return before;
	return null;
}

/** True when the incoming DOM→model selection lands on a different text leaf than the current caret. */
function _incomingSelectionTargetsDifferentTextLeaf(model: ModelDocument, range: Range): boolean {
	const caretLeaf = _textLeafContext(model.selection.getFirstPosition()!);
	const incomingLeaf = _textLeafContext(range.start);
	if (!caretLeaf || !incomingLeaf) return false;
	return caretLeaf !== incomingLeaf;
}

function _isViewRootFocused(viewDocument: ViewDocument, rootName: string): boolean {
	const viewRoot = viewDocument.getRoot(rootName);
	const domRoot = viewRoot?._domElement;
	const active = domRoot?.ownerDocument.activeElement;
	return !!domRoot && (active === domRoot || (!!active && domRoot.contains(active)));
}

/** True when `range` spans all inline content inside a single block. */
function _isFullBlockContentRange(range: Range): boolean {
	if (range.isCollapsed) return false;
	const start = range.start;
	const end = range.end;
	if (start.parent !== end.parent) return false;
	if (!(start.parent instanceof Element)) return false;
	const block = start.parent;
	if (start.offset !== 0 || end.offset !== block.maxOffset) return false;
	return block.maxOffset > 0;
}

/**
 * Blink/WebKit often echo a collapsed caret as an expanded range around it:
 * - prefix `(0)–(caret)` or backward `(caret)–(0)`
 * - suffix `(caret)–(max)` through end of block
 * - infix `(before)–(after)` with the caret strictly inside (stuck anchor/focus)
 *
 * Applying any of these while the model caret stayed collapsed rewinds typing.
 */
function _isStaleExpandedSelectionAroundCollapsedCaret(range: Range, model: ModelDocument): boolean {
	if (range.isCollapsed || !model.selection.isCollapsed) return false;
	const caret = model.selection.getFirstPosition();
	if (!caret) return false;
	const block = caret.parent;
	if (!(block instanceof Element)) return false;
	if (range.start.parent !== block || range.end.parent !== block) return false;

	if (range.end.isEqual(caret) && range.start.offset < caret.offset && range.start.offset === 0) {
		return true;
	}

	if (range.start.isEqual(caret) && range.end.offset > caret.offset && range.end.offset === block.maxOffset) {
		return true;
	}

	return range.containsPosition(caret);
}

function resolveSelectedObject(model: ModelDocument): Element | null {
	const selected = model.selection.getSelectedElement();
	if (selected instanceof Element && model.schema.isObject(selected)) {
		return selected;
	}
	try {
		const parent = model.selection.getFirstPosition()?.parent;
		if (parent instanceof Element && model.schema.isObject(parent)) {
			return parent;
		}
	} catch {
		return null;
	}
	return null;
}
