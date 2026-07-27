// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view, type conversion } from '@editor-clone/engine';
import {
	BlockSelectionEditing,
	MOVE_SELECTED_BLOCKS_TO_COMMAND,
	SELECT_BLOCK_COMMAND,
	getSelectedRootBlocks,
	isSelectableRootBlock,
} from '@editor-clone/block-selection';
import { priorities } from '@editor-clone/utils';
import {
	DEFAULT_DRAG_START_THRESHOLD_PX,
	DEFAULT_DRAG_HANDLE_ICON,
	DEFAULT_DRAG_HANDLE_LABEL,
	DEFAULT_HANDLE_GUTTER_PX,
	DEFAULT_HANDLE_INSIDE_PX,
	DEFAULT_HANDLE_VERTICAL_TOLERANCE_PX,
	DRAG_HANDLE_ATTRIBUTE,
	DRAG_HANDLE_CLASS,
	DRAG_HANDLE_DRAGGING_ATTRIBUTE,
	DRAG_HANDLE_DROP_AFTER_ATTRIBUTE,
	DRAG_HANDLE_DROP_BEFORE_ATTRIBUTE,
	DRAG_HANDLE_EDITING_PLUGIN,
	DRAG_HANDLE_ICON_ATTRIBUTE,
	DRAG_HANDLE_LABEL_ATTRIBUTE,
} from './constants.js';
import { installDragHandleStyles } from './styles.js';

export interface DragHandleConfig {
	readonly enabled?: boolean;
	readonly gutterPx?: number;
	readonly insidePx?: number;
	readonly verticalTolerancePx?: number;
	readonly icon?: string;
	readonly label?: string;
}

type NormalizedDragHandleConfig = Required<DragHandleConfig>;

type DragHandleViewWriter = Pick<
	view.ViewWriter | conversion.DowncastConversionApi['writer'],
	'setAttribute' | 'removeAttribute'
>;

type RendererAccess = {
	readonly domConverter: view.DomConverter;
	_getDomRoot(): HTMLElement | null;
};

type ViewDocumentWithRenderer = view.ViewDocument & {
	_getRenderer?(): RendererAccess | null;
};

type ViewDocumentWithNativeSelectionControls = view.ViewDocument & {
	_setUserInitiatedSelection(value: boolean): void;
};

type ViewElementWithDom = view.ViewElement & {
	readonly _domElement?: HTMLElement | null;
};

interface DomBlockHit {
	readonly block: model.Element;
	readonly domElement: HTMLElement;
}

interface DropMarker {
	readonly element: view.ViewElement;
	readonly side: 'before' | 'after';
}

/** Adds hover/click block-handle affordances for root-level selectable blocks. */
export default class DragHandleEditing extends Plugin {
	static override readonly pluginName = DRAG_HANDLE_EDITING_PLUGIN;
	static override readonly requires = [BlockSelectionEditing];

	private _pendingBlock: model.Element | null = null;
	private _pendingStartX = 0;
	private _pendingStartY = 0;
	private _isDragging = false;
	private _dropTargetIndex: number | null = null;
	private _draggingViewElement: view.ViewElement | null = null;
	private _dropMarker: DropMarker | null = null;
	private _onWindowMouseMove: ((event: MouseEvent) => void) | null = null;
	private _onWindowMouseUp: ((event: MouseEvent) => void) | null = null;
	private _onWindowKeyDown: ((event: KeyboardEvent) => void) | null = null;

	override init(): void {
		installDragHandleStyles();
		this.editor.config.define({ dragHandle: { enabled: true } satisfies DragHandleConfig });
		this._registerInsertRefreshers();
		this._registerPointerHandlers();
		this._attachWindowDragHandlers();
		this.listenTo(this.editor.model, 'change:data', (_evt, ...args) => {
			if (this._shouldRefreshHandles(args[0] as model.ChangeDataPayload | undefined)) {
				this._refreshHandles();
			}
		});
		this.listenTo(this.editor, 'change:isReadOnly', () => this._refreshHandles());
	}

	override afterInit(): void {
		this._refreshHandles();
	}

	override destroy(): void {
		this._pendingBlock = null;
		this._detachWindowDragHandlers();
		this.editor.editing.view.change(writer => this._clearDragMarkers(writer));
		super.destroy();
	}

	private _attachWindowDragHandlers(): void {
		if (typeof window === 'undefined') return;
		this._onWindowMouseMove = event => this._handlePointerMove({ stop() {} }, event);
		this._onWindowMouseUp = event => this._handlePointerUp({ stop() {} }, event);
		this._onWindowKeyDown = event => {
			if (event.key !== 'Escape' || !this._pendingBlock) return;
			this._pendingBlock = null;
			this._isDragging = false;
			this._dropTargetIndex = null;
			this.editor.editing.view.change(writer => this._clearDragMarkers(writer));
			event.preventDefault();
		};
		window.addEventListener('mousemove', this._onWindowMouseMove, true);
		window.addEventListener('mouseup', this._onWindowMouseUp, true);
		window.addEventListener('keydown', this._onWindowKeyDown, true);
	}

	private _detachWindowDragHandlers(): void {
		if (typeof window === 'undefined') return;
		if (this._onWindowMouseMove) window.removeEventListener('mousemove', this._onWindowMouseMove, true);
		if (this._onWindowMouseUp) window.removeEventListener('mouseup', this._onWindowMouseUp, true);
		if (this._onWindowKeyDown) window.removeEventListener('keydown', this._onWindowKeyDown, true);
		this._onWindowMouseMove = null;
		this._onWindowMouseUp = null;
		this._onWindowKeyDown = null;
	}

	private _registerInsertRefreshers(): void {
		const names = rootBlockModelNames(this.editor.model.schema);
		for (const name of names) {
			this.editor.conversion.editingDowncast.onInsert(
				name,
				(_info, data, api) => {
					if (!(data.item instanceof model.Element)) return;
					const viewElement = api.mapper.toViewElement(data.item);
					if (!viewElement) return;
					applyDragHandleAttributes(
						api.writer,
						this.editor.model.schema,
						data.item,
						viewElement,
						this._readEffectiveDragHandleConfig(),
					);
				},
				priorities.low,
			);
		}
	}

	private _registerPointerHandlers(): void {
		const viewDocument = this.editor.editing.view;
		this.listenTo(
			viewDocument,
			'mousedown',
			(_evt, ...args) => {
				this._handlePointerDown(args[0] as MouseEvent);
			},
			{ priority: priorities.highest },
		);
		this.listenTo(
			viewDocument,
			'mousemove',
			(evt, ...args) => {
				this._handlePointerMove(evt, args[0] as MouseEvent);
			},
			{ priority: priorities.highest },
		);
		this.listenTo(
			viewDocument,
			'mouseup',
			(evt, ...args) => {
				this._handlePointerUp(evt, args[0] as MouseEvent);
			},
			{ priority: priorities.highest },
		);
	}

	private _handlePointerDown(event: MouseEvent): void {
		this._pendingBlock = null;
		this._isDragging = false;
		this._dropTargetIndex = null;
		if (!this._isEnabled()) return;
		if (event.button !== 0) return;
		const hit = this._findBlockHandleFromPointer(event);
		if (!hit) return;
		this._pendingBlock = hit.block;
		this._pendingStartX = event.clientX;
		this._pendingStartY = event.clientY;
		(this.editor.editing.view as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
		event.preventDefault();
		event.stopPropagation();
	}

	private _handlePointerMove(evt: { stop(): void }, event: MouseEvent): void {
		const block = this._pendingBlock;
		if (!block || !block.parent) return;
		const distance = Math.hypot(event.clientX - this._pendingStartX, event.clientY - this._pendingStartY);
		if (!this._isDragging && distance < DEFAULT_DRAG_START_THRESHOLD_PX) return;

		this._isDragging = true;
		event.preventDefault();
		event.stopPropagation();
		evt.stop();
		(this.editor.editing.view as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
		this._dropTargetIndex = this._findDropTargetIndexFromPointer(event);
		this._refreshDragMarkers(block, this._dropTargetIndex);
	}

	private _handlePointerUp(evt: { stop(): void }, event: MouseEvent): void {
		const block = this._pendingBlock;
		const isDragging = this._isDragging;
		const dropTargetIndex = this._dropTargetIndex;
		this._pendingBlock = null;
		this._isDragging = false;
		this._dropTargetIndex = null;
		if (!block || !block.parent) return;
		event.preventDefault();
		event.stopPropagation();
		evt.stop();
		(this.editor.editing.view as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
		this.editor.editing.view.change(writer => this._clearDragMarkers(writer));
		if (isDragging && dropTargetIndex !== null) {
			this._moveBlockSelectionToIndex(block, dropTargetIndex);
			return;
		}
		this.editor.execute(SELECT_BLOCK_COMMAND, block);
	}

	private _refreshHandles(): void {
		const config = this._readEffectiveDragHandleConfig();
		const rootNames = this.editor.model.getRootNames();
		this.editor.editing.view.change(writer => {
			for (const rootName of rootNames) {
				const root = this.editor.model.getRoot(rootName);
				if (!root) continue;
				for (const child of root.getChildren()) {
					if (!(child instanceof model.Element)) continue;
					const viewElement = this.editor.editing.mapper.toViewElement(child);
					if (!viewElement) continue;
					applyDragHandleAttributes(writer, this.editor.model.schema, child, viewElement, config);
				}
			}
		});
	}

	private _shouldRefreshHandles(payload: model.ChangeDataPayload | undefined): boolean {
		if (!payload || payload.isDocumentReset) return true;
		return payload.changes.some(change => 'name' in change && change.name !== '$text');
	}

	private _findBlockHandleFromPointer(event: MouseEvent): DomBlockHit | null {
		const renderer = (this.editor.editing.view as ViewDocumentWithRenderer)._getRenderer?.() ?? null;
		const domRoot = renderer?._getDomRoot() ?? null;
		if (!domRoot) return null;
		const root = this.editor.model.getRoot('main');
		if (!root) return null;
		for (const child of root.getChildren()) {
			if (!isSelectableRootBlock(this.editor.model.schema, child)) continue;
			const viewElement = this.editor.editing.mapper.toViewElement(child);
			const domElement = viewElement ? ((viewElement as ViewElementWithDom)._domElement ?? null) : null;
			if (!domElement || !domRoot.contains(domElement)) continue;
			if (
				pointFallsInsideHandle(
					event.clientX,
					event.clientY,
					domElement,
					readDragHandleConfig(this.editor.config.get('dragHandle')),
				)
			) {
				return { block: child, domElement };
			}
		}
		return null;
	}

	private _moveBlockSelectionToIndex(block: model.Element, targetIndex: number): void {
		const selectedBlocks = getSelectedRootBlocks(this.editor.model.selection, this.editor.model.schema);
		if (!selectedBlocks.includes(block)) {
			this.editor.execute(SELECT_BLOCK_COMMAND, block);
		}
		this.editor.execute(MOVE_SELECTED_BLOCKS_TO_COMMAND, { index: targetIndex });
	}

	private _findDropTargetIndexFromPointer(event: MouseEvent): number | null {
		const renderer = (this.editor.editing.view as ViewDocumentWithRenderer)._getRenderer?.() ?? null;
		const domRoot = renderer?._getDomRoot() ?? null;
		if (!domRoot) return null;
		const root = this.editor.model.getRoot('main');
		if (!root) return null;

		let lastSelectable: model.Element | null = null;
		for (const child of root.getChildren()) {
			if (!isSelectableRootBlock(this.editor.model.schema, child)) continue;
			const viewElement = this.editor.editing.mapper.toViewElement(child);
			const domElement = viewElement ? ((viewElement as ViewElementWithDom)._domElement ?? null) : null;
			if (!domElement || !domRoot.contains(domElement)) continue;
			const rect = domElement.getBoundingClientRect();
			if (isZeroLayoutRect(rect)) continue;
			lastSelectable = child;
			if (event.clientY < rect.top) return child.startOffset ?? 0;
			if (event.clientY <= rect.bottom) {
				const midpoint = rect.top + rect.height / 2;
				return (child.startOffset ?? 0) + (event.clientY < midpoint ? 0 : child.offsetSize);
			}
		}

		return lastSelectable ? (lastSelectable.startOffset ?? 0) + lastSelectable.offsetSize : root.maxOffset;
	}

	private _refreshDragMarkers(block: model.Element, targetIndex: number | null): void {
		this.editor.editing.view.change(writer => {
			this._clearDragMarkers(writer);
			const viewElement = this.editor.editing.mapper.toViewElement(block);
			if (viewElement) {
				writer.setAttribute(viewElement, DRAG_HANDLE_DRAGGING_ATTRIBUTE, 'true');
				this._draggingViewElement = viewElement;
			}
			if (targetIndex === null) return;
			const marker = this._dropMarkerForIndex(targetIndex);
			if (!marker) return;
			writer.setAttribute(
				marker.element,
				marker.side === 'before' ? DRAG_HANDLE_DROP_BEFORE_ATTRIBUTE : DRAG_HANDLE_DROP_AFTER_ATTRIBUTE,
				'true',
			);
			this._dropMarker = marker;
		});
	}

	private _clearDragMarkers(writer: DragHandleViewWriter): void {
		if (this._draggingViewElement) {
			writer.removeAttribute(this._draggingViewElement, DRAG_HANDLE_DRAGGING_ATTRIBUTE);
			this._draggingViewElement = null;
		}
		if (this._dropMarker) {
			writer.removeAttribute(this._dropMarker.element, DRAG_HANDLE_DROP_BEFORE_ATTRIBUTE);
			writer.removeAttribute(this._dropMarker.element, DRAG_HANDLE_DROP_AFTER_ATTRIBUTE);
			this._dropMarker = null;
		}
	}

	private _dropMarkerForIndex(targetIndex: number): DropMarker | null {
		const root = this.editor.model.getRoot('main');
		if (!root) return null;
		let last: view.ViewElement | null = null;
		for (const child of root.getChildren()) {
			if (!isSelectableRootBlock(this.editor.model.schema, child)) continue;
			const viewElement = this.editor.editing.mapper.toViewElement(child);
			if (!viewElement) continue;
			last = viewElement;
			if ((child.startOffset ?? 0) >= targetIndex) return { element: viewElement, side: 'before' };
		}
		return last ? { element: last, side: 'after' } : null;
	}

	private _isEnabled(): boolean {
		return this._readEffectiveDragHandleConfig() !== false;
	}

	private _readEffectiveDragHandleConfig(): NormalizedDragHandleConfig | false {
		if (this.editor.isReadOnly) return false;
		return readDragHandleConfig(this.editor.config.get('dragHandle'));
	}
}

export function readDragHandleConfig(input: unknown): NormalizedDragHandleConfig | false {
	if (input === false) return false;
	const config = typeof input === 'object' && input !== null ? (input as DragHandleConfig) : {};
	if (config.enabled === false) return false;
	return {
		enabled: true,
		gutterPx: positiveNumber(config?.gutterPx) ?? DEFAULT_HANDLE_GUTTER_PX,
		insidePx: positiveNumber(config?.insidePx) ?? DEFAULT_HANDLE_INSIDE_PX,
		verticalTolerancePx: positiveNumber(config?.verticalTolerancePx) ?? DEFAULT_HANDLE_VERTICAL_TOLERANCE_PX,
		icon: nonEmptyString(config.icon) ?? DEFAULT_DRAG_HANDLE_ICON,
		label: nonEmptyString(config.label) ?? DEFAULT_DRAG_HANDLE_LABEL,
	};
}

export function rootBlockModelNames(schema: model.Schema): string[] {
	return [...schema.getDefinitions()].filter(def => !def.name.startsWith('$') && def.isBlock).map(def => def.name);
}

function applyDragHandleAttributes(
	writer: DragHandleViewWriter,
	schema: model.Schema,
	element: model.Element,
	viewElement: view.ViewElement,
	config: NormalizedDragHandleConfig | false,
): void {
	const shouldShow = config !== false && isSelectableRootBlock(schema, element);
	if (shouldShow) {
		writer.setAttribute(viewElement, DRAG_HANDLE_ATTRIBUTE, 'true');
		writer.setAttribute(viewElement, DRAG_HANDLE_ICON_ATTRIBUTE, config.icon);
		writer.setAttribute(viewElement, DRAG_HANDLE_LABEL_ATTRIBUTE, config.label);
		setClassToken(writer, viewElement, DRAG_HANDLE_CLASS, true);
	} else {
		writer.removeAttribute(viewElement, DRAG_HANDLE_ATTRIBUTE);
		writer.removeAttribute(viewElement, DRAG_HANDLE_ICON_ATTRIBUTE);
		writer.removeAttribute(viewElement, DRAG_HANDLE_LABEL_ATTRIBUTE);
		setClassToken(writer, viewElement, DRAG_HANDLE_CLASS, false);
	}
}

function pointFallsInsideHandle(
	clientX: number,
	clientY: number,
	element: HTMLElement,
	config: DragHandleConfig | false,
): boolean {
	if (config === false) return false;
	const rect = element.getBoundingClientRect();
	if (isZeroLayoutRect(rect)) return false;
	return (
		clientX >= rect.left - config.gutterPx! &&
		clientX <= rect.left + config.insidePx! &&
		clientY >= rect.top - config.verticalTolerancePx! &&
		clientY <= rect.bottom + config.verticalTolerancePx!
	);
}

function isZeroLayoutRect(rect: DOMRect): boolean {
	return (
		rect.left === 0 &&
		rect.top === 0 &&
		rect.right === 0 &&
		rect.bottom === 0 &&
		rect.width === 0 &&
		rect.height === 0
	);
}

function positiveNumber(value: unknown): number | null {
	return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function nonEmptyString(value: unknown): string | null {
	return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function setClassToken(writer: DragHandleViewWriter, element: view.ViewElement, token: string, present: boolean): void {
	const tokens = new Set((element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean));
	if (present) tokens.add(token);
	else tokens.delete(token);
	const value = [...tokens].join(' ');
	if (value) writer.setAttribute(element, 'class', value);
	else writer.removeAttribute(element, 'class');
}
