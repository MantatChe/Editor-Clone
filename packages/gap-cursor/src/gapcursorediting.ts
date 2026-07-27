// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { ParagraphEditing } from '@editor-clone/paragraph';
import { priorities } from '@editor-clone/utils';
import { GAP_CURSOR_AFTER_ATTRIBUTE, GAP_CURSOR_BEFORE_ATTRIBUTE, GAP_CURSOR_EDITING_PLUGIN } from './constants.js';
import {
	acceptsText,
	findGapCursorContext,
	getTopLevelBlock,
	isBlockObject,
	type GapCursorContext,
	type GapCursorSide,
} from './modelutils.js';
import { installGapCursorStyles } from './styles.js';

interface PendingPointerGap {
	readonly object: model.Element;
	readonly side: GapCursorSide;
}

interface ActiveGap {
	readonly object: model.Element;
	readonly side: GapCursorSide;
}

interface DomObjectHit {
	readonly object: model.Element;
	readonly domElement: HTMLElement;
}

type RendererAccess = {
	readonly domConverter: view.DomConverter;
	_getDomRoot(): HTMLElement | null;
};

type ViewDocumentWithRenderer = view.ViewDocument & {
	_getRenderer?(): RendererAccess | null;
};

type ViewDocumentWithNativeSelectionControls = view.ViewDocument & {
	_setRendererOutput(value: boolean): void;
	_setUserInitiatedSelection(value: boolean): void;
};

type ViewElementWithDom = view.ViewElement & {
	readonly _domElement?: HTMLElement | null;
};

const POINTER_HIT_TOLERANCE_PX = 16;

/** Registers gap-cursor navigation, visual markers, and input handling. */
export default class GapCursorEditing extends Plugin {
	static override readonly pluginName = GAP_CURSOR_EDITING_PLUGIN;
	static override readonly requires = [ParagraphEditing];

	private _markedElement: view.ViewElement | null = null;
	private _markedAttribute: string | null = null;
	private _preferredSide: GapCursorSide | null = null;
	private _pendingPointerGap: PendingPointerGap | null = null;
	private _activeGap: ActiveGap | null = null;

	override init(): void {
		installGapCursorStyles();
		const viewDocument = this.editor.editing.view;

		this.listenTo(
			viewDocument,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				this._handleKeydown(evt, event);
			},
			{ priority: priorities.highest },
		);

		this.listenTo(
			viewDocument,
			'beforeinput',
			(evt, ...args) => {
				const event = args[0] as InputEvent;
				this._handleBeforeInput(evt, event);
			},
			{ priority: priorities.highest },
		);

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
			'mouseup',
			(evt, ...args) => {
				this._handlePointerUp(evt, args[0] as MouseEvent);
			},
			{ priority: priorities.highest },
		);

		this.listenTo(
			viewDocument,
			'selectionchange',
			(evt, ...args) => {
				this._handleSelectionChangeEcho(evt, args[0] as view.ViewSelection | undefined);
			},
			{ priority: priorities.highest },
		);

		this.listenTo(this.editor.model.selection, 'change:range', () => this._refreshVisualMarker());
		this.listenTo(this.editor.model, 'change:data', () => this._refreshVisualMarker());
		this.listenTo(viewDocument, 'before:forceRender', () => this._refreshVisualMarker());
	}

	override destroy(): void {
		this._clearVisualMarker();
		this._pendingPointerGap = null;
		this._activeGap = null;
		super.destroy();
	}

	private _handleKeydown(evt: { stop(): void }, event: KeyboardEvent): void {
		if (event.isComposing || this.editor.editing.view.isComposing) return;
		if (event.altKey || event.ctrlKey || event.metaKey) return;

		if (event.key === 'Enter' && !event.shiftKey) {
			if (!this._selectionIsGap()) return;
			event.preventDefault();
			evt.stop();
			this._insertParagraphAtGap();
			return;
		}

		if (event.key.length === 1 && this._selectionIsGap()) {
			event.preventDefault();
			evt.stop();
			this._insertParagraphAtGap(event.key);
			return;
		}

		const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
		const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
		if (!backward && !forward) return;
		if (!(backward ? this._canMoveBackward() : this._canMoveForward())) return;

		event.preventDefault();
		evt.stop();
		let moved = false;
		this.editor.model.change(writer => {
			moved = backward ? this._moveBackward(writer) : this._moveForward(writer);
		});
		if (!moved) return;
		this._flushVisualMarker();
		this._suppressNativeSelectionEcho();
	}

	private _handleBeforeInput(evt: { stop(): void }, event: InputEvent): void {
		if (event.isComposing || this.editor.editing.view.isComposing) return;
		if (!this._selectionIsGap()) return;

		if (event.inputType === 'insertParagraph') {
			event.preventDefault();
			evt.stop();
			this._insertParagraphAtGap();
			return;
		}

		if (event.inputType === 'insertText' || event.inputType === 'insertReplacementText') {
			const data = event.data ?? '';
			if (!data) return;
			event.preventDefault();
			evt.stop();
			this._insertParagraphAtGap(data);
		}
	}

	private _handlePointerDown(event: MouseEvent): void {
		if (event.button !== 0) return;
		const hit = this._findRootObjectFromDomTarget(event.target) ?? this._findRootObjectFromPointer(event);
		if (!hit) {
			this._pendingPointerGap = null;
			this._clearActiveGap();
			this._clearVisualMarker();
			return;
		}
		this._pendingPointerGap = {
			object: hit.object,
			side:
				event.clientY <=
				hit.domElement.getBoundingClientRect().top + hit.domElement.getBoundingClientRect().height / 2
					? 'before'
					: 'after',
		};
		(this.editor.editing.view as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
		event.preventDefault();
		event.stopPropagation();
	}

	private _handlePointerUp(evt: { stop(): void }, event: MouseEvent): void {
		const pending = this._pendingPointerGap;
		this._pendingPointerGap = null;
		if (!pending) return;
		if (!pending.object.parent) return;
		event.preventDefault();
		event.stopPropagation();
		evt.stop();
		(this.editor.editing.view as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
		this.editor.model.change(writer => {
			this._setGapAroundObject(writer, pending.object, pending.side);
		});
		this._flushVisualMarker();
		this._suppressNativeSelectionEcho();
	}

	private _handleSelectionChangeEcho(evt: { stop(): void }, selection?: view.ViewSelection): void {
		if (this._pendingPointerGap) {
			evt.stop();
			(this.editor.editing.view as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
			return;
		}
		if (this._isExactActiveGapSelection(selection)) {
			evt.stop();
			(this.editor.editing.view as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
			return;
		}
		if (!this._isAdjacentNativeSelectionEcho(selection)) return;
		evt.stop();
		(this.editor.editing.view as ViewDocumentWithNativeSelectionControls)._setUserInitiatedSelection(false);
		if (this._modelSelectionMatchesActiveGap()) {
			return;
		}
		this._restoreActiveGapSelection();
		this._suppressNativeSelectionEcho();
	}

	private _selectionIsGap(): boolean {
		return this._getGapContext() !== null;
	}

	private _canMoveForward(): boolean {
		const selected = this.editor.model.selection.getSelectedElement();
		if (isBlockObject(this.editor.model.schema, selected) && selected.parent instanceof model.RootElement) {
			return true;
		}
		const gap = this._getGapContext();
		if (gap) {
			const after = gap.root.getChildAtOffset(gap.offset);
			return isBlockObject(this.editor.model.schema, after) || acceptsText(this.editor.model.schema, after);
		}
		const position = this.editor.model.selection.getFirstPosition();
		if (!position) return false;
		const block = getTopLevelBlock(position, this.editor.model.schema);
		if (!block || !acceptsText(this.editor.model.schema, block)) return false;
		if (position.parent !== block || position.offset !== block.maxOffset) return false;
		const root = block.parent;
		if (!(root instanceof model.RootElement)) return false;
		const index = root.getChildIndex(block);
		if (index === null) return false;
		return isBlockObject(this.editor.model.schema, root.getChild(index + 1));
	}

	private _canMoveBackward(): boolean {
		const selected = this.editor.model.selection.getSelectedElement();
		if (isBlockObject(this.editor.model.schema, selected) && selected.parent instanceof model.RootElement) {
			return true;
		}
		const gap = this._getGapContext();
		if (gap) {
			const before = gap.offset > 0 ? gap.root.getChildAtOffset(gap.offset - 1) : null;
			return isBlockObject(this.editor.model.schema, before) || acceptsText(this.editor.model.schema, before);
		}
		const position = this.editor.model.selection.getFirstPosition();
		if (!position) return false;
		const block = getTopLevelBlock(position, this.editor.model.schema);
		if (!block || !acceptsText(this.editor.model.schema, block)) return false;
		if (position.parent !== block || position.offset !== 0) return false;
		const root = block.parent;
		if (!(root instanceof model.RootElement)) return false;
		const index = root.getChildIndex(block);
		if (index === null || index === 0) return false;
		return isBlockObject(this.editor.model.schema, root.getChild(index - 1));
	}

	private _moveForward(writer: model.Writer): boolean {
		const selected = this.editor.model.selection.getSelectedElement();
		if (isBlockObject(this.editor.model.schema, selected) && selected.parent instanceof model.RootElement) {
			this._setGapAroundObject(writer, selected, 'after');
			return true;
		}

		const selection = this.editor.model.selection;
		const position = selection.getFirstPosition();
		if (!position) return false;
		const gap = this._getGapContext();
		if (gap) return this._moveForwardFromGap(writer, gap.root, gap.offset);
		return this._moveForwardFromTextBoundary(writer, position);
	}

	private _moveBackward(writer: model.Writer): boolean {
		const selected = this.editor.model.selection.getSelectedElement();
		if (isBlockObject(this.editor.model.schema, selected) && selected.parent instanceof model.RootElement) {
			this._setGapAroundObject(writer, selected, 'before');
			return true;
		}

		const selection = this.editor.model.selection;
		const position = selection.getFirstPosition();
		if (!position) return false;
		const gap = this._getGapContext();
		if (gap) return this._moveBackwardFromGap(writer, gap.root, gap.offset);
		return this._moveBackwardFromTextBoundary(writer, position);
	}

	private _moveForwardFromGap(writer: model.Writer, root: model.RootElement, offset: number): boolean {
		const after = root.getChildAtOffset(offset);
		if (isBlockObject(this.editor.model.schema, after)) {
			this._setGapAroundObject(writer, after, 'after');
			return true;
		}
		if (acceptsText(this.editor.model.schema, after)) {
			this._clearActiveGap();
			writer.setSelection(writer.createPositionAt(after, 0));
			return true;
		}
		return false;
	}

	private _moveBackwardFromGap(writer: model.Writer, root: model.RootElement, offset: number): boolean {
		const before = offset > 0 ? root.getChildAtOffset(offset - 1) : null;
		if (isBlockObject(this.editor.model.schema, before)) {
			this._setGapAroundObject(writer, before, 'before');
			return true;
		}
		if (acceptsText(this.editor.model.schema, before)) {
			this._clearActiveGap();
			writer.setSelection(writer.createPositionAt(before, before.maxOffset));
			return true;
		}
		return false;
	}

	private _moveForwardFromTextBoundary(writer: model.Writer, position: model.Position): boolean {
		const block = getTopLevelBlock(position, this.editor.model.schema);
		if (!block || !acceptsText(this.editor.model.schema, block)) return false;
		if (!position.isEqual(writer.createPositionAt(block, block.maxOffset))) return false;
		const root = block.parent;
		if (!(root instanceof model.RootElement)) return false;
		const index = root.getChildIndex(block);
		if (index === null) return false;
		const after = root.getChild(index + 1);
		if (!isBlockObject(this.editor.model.schema, after)) return false;
		this._setGapAroundObject(writer, after, 'before');
		return true;
	}

	private _moveBackwardFromTextBoundary(writer: model.Writer, position: model.Position): boolean {
		const block = getTopLevelBlock(position, this.editor.model.schema);
		if (!block || !acceptsText(this.editor.model.schema, block)) return false;
		if (!position.isEqual(writer.createPositionAt(block, 0))) return false;
		const root = block.parent;
		if (!(root instanceof model.RootElement)) return false;
		const index = root.getChildIndex(block);
		if (index === null || index === 0) return false;
		const before = root.getChild(index - 1);
		if (!isBlockObject(this.editor.model.schema, before)) return false;
		this._setGapAroundObject(writer, before, 'after');
		return true;
	}

	private _insertParagraphAtGap(text = ''): void {
		this.editor.model.change(writer => {
			const gap = this._getGapContext();
			if (!gap) return;
			const paragraph = writer.createElement('paragraph');
			writer.insert(paragraph, gap.root, gap.offset);
			if (text) {
				writer.insertText(text, {}, paragraph, 0);
			}
			this._clearActiveGap();
			writer.setSelection(writer.createPositionAt(paragraph, text.length));
		});
	}

	private _setGapAroundObject(writer: model.Writer, object: model.Element, side: GapCursorSide): void {
		if (!(object.parent instanceof model.RootElement)) return;
		this._preferredSide = side;
		this._activeGap = { object, side };
		const position = side === 'before' ? writer.createPositionBefore(object) : writer.createPositionAfter(object);
		if (this.editor.model.selection.isCollapsed && this.editor.model.selection.getFirstPosition()?.isEqual(position)) {
			return;
		}
		writer.setSelection(position);
	}

	private _clearActiveGap(): void {
		this._preferredSide = null;
		this._activeGap = null;
	}

	private _getGapContext(): GapCursorContext | null {
		const selectionContext = findGapCursorContext(
			this.editor.model.selection,
			this.editor.model.schema,
			this._preferredSide,
		);
		const activeContext = this._getActiveGapContext();

		if (activeContext) {
			if (!selectionContext) return activeContext;
			if (isSameGapContext(selectionContext, activeContext)) return activeContext;
			if (
				selectionContext.root === activeContext.root &&
				Math.abs(selectionContext.offset - activeContext.offset) <= 1
			) {
				return activeContext;
			}
		}

		if (selectionContext) return selectionContext;
		return null;
	}

	private _getActiveGapContext(): GapCursorContext | null {
		const active = this._activeGap;
		if (!active) return null;
		const { object, side } = active;
		if (!isBlockObject(this.editor.model.schema, object)) {
			this._activeGap = null;
			return null;
		}
		if (!(object.parent instanceof model.RootElement)) {
			this._activeGap = null;
			return null;
		}
		const offset = side === 'before' ? object.startOffset : object.endOffset;
		if (typeof offset !== 'number') {
			this._activeGap = null;
			return null;
		}
		return { root: object.parent, offset, side, object };
	}

	private _findRootObjectFromPointer(event: MouseEvent): DomObjectHit | null {
		const renderer = (this.editor.editing.view as ViewDocumentWithRenderer)._getRenderer?.() ?? null;
		const domRoot = renderer?._getDomRoot() ?? null;
		if (!domRoot) return null;
		const root = this.editor.model.getRoot('main');
		if (!root) return null;

		for (const child of root.getChildren()) {
			if (!isBlockObject(this.editor.model.schema, child)) continue;
			const viewElement = this.editor.editing.mapper.toViewElement(child);
			const domElement = viewElement ? ((viewElement as ViewElementWithDom)._domElement ?? null) : null;
			if (!domElement || !domRoot.contains(domElement)) continue;
			if (pointFallsInsideElement(event.clientX, event.clientY, domElement)) {
				return { object: child, domElement };
			}
		}
		return null;
	}

	private _isAdjacentNativeSelectionEcho(selection?: view.ViewSelection): boolean {
		const active = this._getActiveGapContext();
		const modelPosition = this._getCollapsedMappedModelPosition(selection);
		if (!active || !modelPosition) return false;
		if (modelPosition.parent === active.root && modelPosition.offset === active.offset) return false;

		const adjacent =
			active.side === 'before'
				? active.offset > 0
					? active.root.getChildAtOffset(active.offset - 1)
					: null
				: active.root.getChildAtOffset(active.offset);
		if (!acceptsText(this.editor.model.schema, adjacent)) return false;
		if (modelPosition.parent !== adjacent) return false;
		return active.side === 'before' ? modelPosition.offset === adjacent.maxOffset : modelPosition.offset === 0;
	}

	private _isExactActiveGapSelection(selection?: view.ViewSelection): boolean {
		const active = this._getActiveGapContext();
		const modelPosition = this._getCollapsedMappedModelPosition(selection);
		return !!active && !!modelPosition && modelPosition.parent === active.root && modelPosition.offset === active.offset;
	}

	private _getCollapsedMappedModelPosition(selection?: view.ViewSelection): model.Position | null {
		if (!selection?.isCollapsed) return null;
		const anchor = selection.anchor;
		const focus = selection.focus;
		if (!anchor || !focus || !anchor.isEqual(focus)) return null;

		try {
			return this.editor.editing.mapper.toModelPosition(anchor);
		} catch {
			return null;
		}
	}

	private _restoreActiveGapSelection(): void {
		const active = this._getActiveGapContext();
		if (!active) return;
		if (this._modelSelectionMatchesActiveGap(active)) {
			this._flushVisualMarker();
			return;
		}
		this.editor.model.change(writer => {
			this._setGapAroundObject(writer, active.object, active.side);
		});
		this._flushVisualMarker();
	}

	private _modelSelectionMatchesActiveGap(active = this._getActiveGapContext()): boolean {
		if (!active || !this.editor.model.selection.isCollapsed) return false;
		const current = this.editor.model.selection.getFirstPosition();
		return current?.parent === active.root && current.offset === active.offset;
	}

	private _findRootObjectFromDomTarget(target: EventTarget | null): DomObjectHit | null {
		const renderer = (this.editor.editing.view as ViewDocumentWithRenderer)._getRenderer?.() ?? null;
		const domRoot = renderer?._getDomRoot() ?? null;
		const domConverter = renderer?.domConverter ?? null;
		if (!domRoot || !domConverter) return null;
		if (typeof Node === 'undefined' || !(target instanceof Node)) return null;

		let current: Node | null = target;
		while (current && current !== domRoot) {
			const viewNode = domConverter.findCorrespondingViewNode(current);
			if (viewNode instanceof view.ViewElement) {
				const object = this.editor.editing.mapper.toModelElement(viewNode);
				if (isBlockObject(this.editor.model.schema, object) && object.parent instanceof model.RootElement) {
					const domElement =
						(viewNode as ViewElementWithDom)._domElement ??
						(current instanceof HTMLElement ? current : current.parentElement);
					if (domElement) return { object, domElement };
				}
			}
			current = current.parentNode;
		}
		return null;
	}

	private _refreshVisualMarker(): void {
		const context = this._getGapContext();
		if (!context && !this._markedElement) return;
		this.editor.editing.view.change(writer => {
			this._clearVisualMarkerWithWriter(writer);
			if (!context) return;
			const viewElement = this.editor.editing.mapper.toViewElement(context.object);
			if (!viewElement) return;
			const attr = context.side === 'before' ? GAP_CURSOR_BEFORE_ATTRIBUTE : GAP_CURSOR_AFTER_ATTRIBUTE;
			writer.setAttribute(viewElement, attr, 'true');
			this._markedElement = viewElement;
			this._markedAttribute = attr;
		});
	}

	private _flushVisualMarker(): void {
		this.editor.editing.view.forceRender();
		this._refreshVisualMarker();
		this.editor.editing.view.forceRender();
	}

	private _suppressNativeSelectionEcho(): void {
		const viewDocument = this.editor.editing.view as ViewDocumentWithNativeSelectionControls;
		viewDocument._setUserInitiatedSelection(false);
		viewDocument._setRendererOutput(true);
		const release = (): void => {
			viewDocument._setRendererOutput(false);
			this.editor.editing.view.forceRender();
		};
		setTimeout(release, 0);
	}

	private _clearVisualMarker(): void {
		this.editor.editing.view.change(writer => this._clearVisualMarkerWithWriter(writer));
	}

	private _clearVisualMarkerWithWriter(writer: view.ViewWriter): void {
		if (!this._markedElement || !this._markedAttribute) return;
		writer.removeAttribute(this._markedElement, this._markedAttribute);
		this._markedElement = null;
		this._markedAttribute = null;
	}
}

function isSameGapContext(left: GapCursorContext, right: GapCursorContext): boolean {
	return (
		left.root === right.root &&
		left.object === right.object &&
		left.offset === right.offset &&
		left.side === right.side
	);
}

function pointFallsInsideElement(clientX: number, clientY: number, element: HTMLElement): boolean {
	const rect = element.getBoundingClientRect();
	return (
		clientX >= rect.left - POINTER_HIT_TOLERANCE_PX &&
		clientX <= rect.right + POINTER_HIT_TOLERANCE_PX &&
		clientY >= rect.top - POINTER_HIT_TOLERANCE_PX &&
		clientY <= rect.bottom + POINTER_HIT_TOLERANCE_PX
	);
}
