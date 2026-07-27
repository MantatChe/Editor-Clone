// SPDX-License-Identifier: MIT

import { Emitter } from '@editor-clone/utils';
import type { Document as ModelDocument } from '../model/document.js';
import type { Marker } from '../model/marker.js';
import type { Node as ModelNode } from '../model/node.js';
import { clampDocumentSelectionToBounds } from '../model/selectionbounds.js';
import { ViewDocument } from '../view/index.js';
import type Conversion from '../conversion/conversion.js';
import type { DowncastDispatcher } from '../conversion/downcastdispatcher.js';
import type Mapper from '../conversion/mapper.js';

/**
 * Maintains a long-lived view document in sync with the model editing pipeline.
 *
 * The constructor calls {@link Conversion.bindModelToView}, which subscribes
 * to model `change:data` and selection events: diff items flow through the
 * editing {@link DowncastDispatcher}, view mutations batch in one
 * `view.change()`, then the renderer flushes incrementally. Output-direction
 * selection writes are suppressed while `viewDocument.isComposing` to preserve
 * the P0-S06 r2 composition guarantees.
 *
 * {@link forceRender} performs a full-tree sync for init / catastrophic recovery
 * and is deferred until `compositionend` when called mid-composition.
 *
 * @see https://w3c.github.io/editing/docs/editing.html
 * @see https://dom.spec.whatwg.org/#mutation-observers
 */
export default class EditingController extends Emitter {
	readonly model: ModelDocument;
	readonly view: ViewDocument;
	readonly conversion: Conversion;
	readonly mapper: Mapper;
	readonly downcastDispatcher: DowncastDispatcher;

	private _pendingForceRender = false;
	private _compositionGuardBound = false;
	private _unregisterSelectionBoundsPostFixer: (() => void) | null = null;

	constructor(model: ModelDocument, conversion: Conversion) {
		super();
		this.model = model;
		this.conversion = conversion;
		this.view = new ViewDocument();
		this.mapper = conversion.mapper;
		this.downcastDispatcher = conversion.editingDowncast;
		this.view.createRoot('main');

		this._unregisterSelectionBoundsPostFixer = this.model.registerPostFixer(writer =>
			clampDocumentSelectionToBounds(writer, this.model.selection),
		);

		this.conversion.bindModelToView(this.model, this.view, 'main');
	}

	/**
	 * Perform an initial full downcast of the current model into the view.
	 */
	init(): void {
		this.forceRender();
	}

	/**
	 * Clean up all listeners.
	 */
	destroy(): void {
		this._pendingForceRender = false;
		this._unregisterSelectionBoundsPostFixer?.();
		this._unregisterSelectionBoundsPostFixer = null;
		this.conversion.destroy();
		this.stopListening();
	}

	/**
	 * Force a full re-render of the view from the current model state.
	 * Deferred until composition ends when the editing view is composing.
	 */
	forceRender(): void {
		if (this.view.isComposing) {
			this._pendingForceRender = true;
			this._ensureCompositionGuard();
			return;
		}
		this._runForceRender();
	}

	/**
	 * Re-run editing downcast for a model item without creating a model
	 * operation. This is the public reconversion API for cases where external
	 * converter state changed and `Writer.updateMarker()` / model mutations
	 * would be semantically misleading.
	 */
	reconvertItem(item: ModelNode): void {
		if (item.document !== this.model) return;
		this.forceRender();
	}

	/**
	 * Re-run editing downcast for a marker without touching its range or
	 * options. Accepts a marker instance or marker name for parity with marker
	 * writer APIs while keeping conversion outside the writer.
	 */
	reconvertMarker(markerOrName: Marker | string): void {
		const marker =
			typeof markerOrName === 'string'
				? this.model.markers.get(markerOrName)
				: this.model.markers.get(markerOrName.name);
		if (!marker) return;
		this.forceRender();
	}

	private _ensureCompositionGuard(): void {
		if (this._compositionGuardBound) return;
		this._compositionGuardBound = true;
		this.view.on('change:isComposing', ((_info, isComposing: boolean) => {
			if (!isComposing && this._pendingForceRender) {
				this._pendingForceRender = false;
				this._runForceRender();
			}
		}) as (info: unknown, ...args: unknown[]) => void);
	}

	private _runForceRender(): void {
		const viewRoot = this.view.getRoot('main');
		if (!viewRoot) return;
		this.conversion.syncModelRootToView(this.model, this.view, viewRoot, 'main');
		this.view.fire('before:forceRender');
		this.view.forceRender();
	}
}
