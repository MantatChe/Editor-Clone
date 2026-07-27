// SPDX-License-Identifier: MIT

import {
	describeViewSelection,
	inputProbe,
	isInputProbesEnabled,
	readDomCaretSnapshot,
	readTargetRangeSnapshot,
} from '../debug/inputprobes.js';
import type DomConverter from './domconverter.js';
import ViewElement from './element.js';
import ViewPosition, { viewPositionContribution } from './position.js';
import ViewSelection from './selection.js';
import type ViewNode from './node.js';
import type { ViewDocumentFragment } from './documentfragment.js';
import ViewText from './text.js';

/** Editing-only widget marker written by `@editor-clone/widget` downcast helpers. */
const EDITOR_WIDGET_ATTRIBUTE = 'data-editor-clone-widget';

const WIDGET_TYPING_INPUT_TYPES = new Set([
	'insertText',
	'insertReplacementText',
	'deleteContentBackward',
	'deleteContentForward',
]);

/**
 * Read the live native DOM selection inside `domRoot` and translate it to a
 * {@link ViewSelection}. Returns `null` when the native selection is missing,
 * outside the root, or cannot be mapped.
 *
 * Shared by {@link SelectionObserver} (async microtask) and
 * {@link InputObserver} (sync, before `beforeinput`) so model selection is
 * current when typing handlers run.
 *
 * @see https://w3c.github.io/selection-api/
 */
const BEFORE_INPUT_TARGET_TYPES = new Set([
	'insertText',
	'insertReplacementText',
	'deleteContentBackward',
	'deleteContentForward',
]);

/**
 * Map `beforeinput` {@link InputEvent#getTargetRanges} to a view selection.
 * Browsers keep the authoritative insert/delete caret in the target range
 * even when `getSelection()` still reports a stale full-block range.
 *
 * @see https://www.w3.org/TR/input-events-2/#dom-inputevent-gettargetranges
 */
export function readBeforeInputTargetToViewSelection(
	domRoot: HTMLElement,
	domConverter: DomConverter,
	event: InputEvent,
): ViewSelection | null {
	if (typeof event.getTargetRanges !== 'function') return null;
	if (!BEFORE_INPUT_TARGET_TYPES.has(event.inputType)) return null;

	const domRange = event.getTargetRanges()[0];
	if (!domRange) return null;
	if (!domRoot.contains(domRange.startContainer)) return null;
	if (!domRoot.contains(domRange.endContainer)) return null;

	const points = normalizeElementBoundaryPoints(
		domRange.startContainer,
		domRange.startOffset,
		domRange.endContainer,
		domRange.endOffset,
		domRange.collapsed,
	);
	const startContainer = points?.anchorNode ?? domRange.startContainer;
	const startOffset = points?.anchorOffset ?? domRange.startOffset;
	const endContainer = points?.focusNode ?? domRange.endContainer;
	const endOffset = points?.focusOffset ?? domRange.endOffset;
	const isCollapsedTarget =
		points !== null
			? points.anchorNode === points.focusNode && points.anchorOffset === points.focusOffset
			: domRange.collapsed;

	const preservesWhitespace = rootPreservesWhitespace(domRoot);
	const snapCollapsedTrailingWhitespace =
		!preservesWhitespace && isCollapsedTarget && INSERT_INPUT_TYPES.has(event.inputType);
	const anchorPos = domToViewPosition(domConverter, startContainer, startOffset, { snapCollapsedTrailingWhitespace });
	const focusPos = domToViewPosition(domConverter, endContainer, endOffset, { snapCollapsedTrailingWhitespace });
	if (!anchorPos || !focusPos) return null;

	const viewSelection = new ViewSelection();

	// Collapsed targets are caret positions (insertText, etc.).
	if (isCollapsedTarget) {
		const widgetSelection = expandWidgetSelectionFromDom(domRoot, domConverter, startContainer);
		if (widgetSelection) return widgetSelection;
		viewSelection._setTo(anchorPos, anchorPos, false);
		return viewSelection;
	}

	// Delete targets describe the slice that will be removed. A span of one
	// code unit at a collapsed caret is a grapheme delete; wider spans are
	// selection deletes and must stay expanded for Typing.
	// @see https://www.w3.org/TR/input-events-2/#event-type-deletecontentbackward
	if (event.inputType === 'deleteContentBackward' || event.inputType === 'deleteContentForward') {
		if (_deleteTargetSpan(domRange) > 1) {
			// Cross-container targets on a collapsed native caret are block-boundary
			// artifacts (e.g. Backspace at blockquote start reports p@N → blockquote@0).
			const nativeSel = typeof window !== 'undefined' ? window.getSelection() : null;
			if (
				nativeSel?.isCollapsed &&
				domRange.startContainer !== domRange.endContainer &&
				domRoot.contains(nativeSel.anchorNode) &&
				domRoot.contains(nativeSel.focusNode)
			) {
				const caretPos = event.inputType === 'deleteContentBackward' ? focusPos : anchorPos;
				viewSelection._setTo(caretPos, caretPos, false);
				return viewSelection;
			}
			const backward = anchorPos.parent === focusPos.parent && anchorPos.offset > focusPos.offset;
			viewSelection._setTo(anchorPos, focusPos, backward);
			return viewSelection;
		}
		if (event.inputType === 'deleteContentBackward') {
			viewSelection._setTo(focusPos, focusPos, false);
		} else {
			viewSelection._setTo(anchorPos, anchorPos, false);
		}
		return viewSelection;
	}

	// IME / macOS often reports a transient 1-code-unit highlight around the
	// caret for `insertText`; that highlight is NOT an intentional
	// replace-selection. But macOS double-space autocorrect also fires
	// `insertText` with `data === '. '` against a 1-unit range — there the
	// replacement IS intentional. Disambiguate by `event.data` length: only
	// the same-width "single code unit replaces single code unit" pattern
	// is treated as the spurious IME highlight.
	if (
		INSERT_INPUT_TYPES.has(event.inputType) &&
		startContainer === endContainer &&
		startContainer.nodeType === 3 &&
		Math.abs(endOffset - startOffset) === 1 &&
		(event.data ?? '').length === 1
	) {
		viewSelection._setTo(focusPos, focusPos, false);
		return viewSelection;
	}

	const backward = anchorPos.parent === focusPos.parent && anchorPos.offset > focusPos.offset;
	viewSelection._setTo(anchorPos, focusPos, backward);
	return viewSelection;
}

const INSERT_INPUT_TYPES = new Set(['insertText', 'insertReplacementText']);

/**
 * Resolve the view selection to sync before an insert `beforeinput` handler runs.
 *
 * Cross-browser rules (Chromium / WebKit / Gecko):
 * - Deletes: {@link InputEvent#getTargetRanges} when available.
 * - Inserts: live native selection is the ground truth when it disagrees with a
 *   lagging target (Blink/WebKit often freeze `getTargetRanges` one or more
 *   code units behind during rapid `insertText`).
 * - Clicks: when target and native agree with each other but lag the engine
 *   selection, trust the DOM (SelectionObserver may not have run yet).
 * - No `getTargetRanges`: native selection only.
 */
export function resolveBeforeInputViewSelection(
	domRoot: HTMLElement,
	domConverter: DomConverter,
	event: InputEvent,
	currentSelection?: ViewSelection | null,
): ViewSelection | null {
	if (INSERT_INPUT_TYPES.has(event.inputType) && currentSelection?.isCollapsed) {
		const maybeBumped = _bumpInsertCaretPastFollowingWidget(currentSelection);
		if (
			maybeBumped === currentSelection &&
			_nativeSelectionMatchesCollapsedViewSelection(domRoot, domConverter, currentSelection)
		) {
			return currentSelection;
		}
	}

	const targetSelection = readBeforeInputTargetToViewSelection(domRoot, domConverter, event);

	// A renderer-owned full-root selection is the editor's authoritative
	// "select all" state. Blink/WebKit can still expose a shrunken native
	// selection / target range when the root contains non-editable widgets, so
	// keep the current full-root selection for the next typing/delete command.
	if (currentSelection && WIDGET_TYPING_INPUT_TYPES.has(event.inputType) && isFullRootSelection(currentSelection)) {
		return currentSelection;
	}

	if (!INSERT_INPUT_TYPES.has(event.inputType)) {
		let resolved = targetSelection ?? readNativeSelectionToViewSelection(domRoot, domConverter);
		// Blink/WebKit can report a stale `getTargetRanges()` caret at the end
		// of an inline run while the engine caret still sits mid-run (e.g. after
		// replacing part of a bold selection with a space). Backspacing from
		// the lagging target would delete the wrong grapheme.
		if (
			event.inputType === 'deleteContentBackward' &&
			currentSelection?.isCollapsed &&
			resolved?.isCollapsed &&
			targetSelection?.isCollapsed &&
			resolved === targetSelection &&
			_wouldFastForwardDeleteCaret(currentSelection, targetSelection)
		) {
			resolved = currentSelection;
		}
		return resolved;
	}

	if (
		currentSelection?.isCollapsed &&
		targetSelection?.isCollapsed &&
		_collapsedCaretOffsetsMatch(currentSelection, targetSelection)
	) {
		const maybeBumped = _bumpInsertCaretPastFollowingWidget(currentSelection);
		if (maybeBumped === currentSelection) {
			return currentSelection;
		}
	}

	const nativeSelection = readNativeSelectionToViewSelection(domRoot, domConverter);
	let resolved = targetSelection ?? nativeSelection;
	if (!resolved) return null;

	let rewindRejected = false;
	let rewindStrategy: 'native' | 'dom-agreed' | 'current' | null = null;

	if (
		currentSelection?.isCollapsed &&
		targetSelection?.isCollapsed &&
		resolved === targetSelection &&
		_wouldStaleInsertTargetRewindCaret(currentSelection, targetSelection)
	) {
		if (rootPreservesWhitespace(domRoot)) {
			// `getTargetRanges()` often maps inside `<strong>` while the live
			// native caret maps to the block offset before preserved trailing
			// whitespace. Both are valid in pre-wrap; prefer native when it
			// sits before the terminal space, otherwise trust the target.
			if (
				nativeSelection?.isCollapsed &&
				_viewCaretBeforePreservedTrailingWhitespace(nativeSelection)
			) {
				resolved = nativeSelection;
			} else if (_viewCaretBeforePreservedTrailingWhitespace(targetSelection)) {
				resolved = targetSelection;
			} else {
				rewindRejected = true;
				if (
					nativeSelection?.isCollapsed &&
					!_wouldStaleInsertTargetRewindCaret(currentSelection, nativeSelection)
				) {
					resolved = nativeSelection;
					rewindStrategy = 'native';
				} else if (
					nativeSelection?.isCollapsed &&
					_collapsedCaretOffsetsMatch(targetSelection, nativeSelection) &&
					!_shouldPreferCurrentOverDomAgreed(currentSelection, targetSelection)
				) {
					resolved = targetSelection;
					rewindStrategy = 'dom-agreed';
				} else {
					resolved = currentSelection;
					rewindStrategy = 'current';
				}
			}
		} else {
			rewindRejected = true;
			if (
				nativeSelection?.isCollapsed &&
				!_wouldStaleInsertTargetRewindCaret(currentSelection, nativeSelection)
			) {
				resolved = nativeSelection;
				rewindStrategy = 'native';
			} else if (
				nativeSelection?.isCollapsed &&
				_collapsedCaretOffsetsMatch(targetSelection, nativeSelection) &&
				!_shouldPreferCurrentOverDomAgreed(currentSelection, targetSelection)
			) {
				resolved = targetSelection;
				rewindStrategy = 'dom-agreed';
			} else {
				resolved = currentSelection;
				rewindStrategy = 'current';
			}
		}
	}

	resolved = _collapseInsertOneUnitHighlight(resolved, event);

	if (INSERT_INPUT_TYPES.has(event.inputType) && resolved?.isCollapsed) {
		resolved = _bumpInsertCaretPastFollowingWidget(resolved);
	}

	if (
		INSERT_INPUT_TYPES.has(event.inputType) &&
		currentSelection?.isCollapsed &&
		resolved?.isCollapsed &&
		currentSelection.focus &&
		resolved.focus &&
		_caretSitsImmediatelyAfterWidget(currentSelection.focus) &&
		!_caretSitsImmediatelyAfterWidget(resolved.focus) &&
		currentSelection.focus.parent === resolved.focus.parent
	) {
		resolved = currentSelection;
	}

	if (currentSelection && resolved?.isCollapsed && WIDGET_TYPING_INPUT_TYPES.has(event.inputType)) {
		const widgetFromDom = expandWidgetSelectionFromDom(
			domRoot,
			domConverter,
			(event.getTargetRanges?.()[0]?.startContainer as globalThis.Node | undefined) ??
				(typeof window !== 'undefined' ? (window.getSelection()?.anchorNode ?? null) : null),
		);
		if (widgetFromDom) {
			resolved = widgetFromDom;
		} else if (isViewSelectionOnWidgetObject(currentSelection)) {
			resolved = currentSelection;
		}
	}

	if (isInputProbesEnabled()) {
		inputProbe('resolveBeforeInputViewSelection', {
			inputType: event.inputType,
			data: event.data ?? null,
			domNative: readDomCaretSnapshot(),
			domTarget: readTargetRangeSnapshot(event),
			viewCurrent: describeViewSelection(currentSelection),
			viewTarget: describeViewSelection(targetSelection),
			viewNative: describeViewSelection(nativeSelection),
			viewResolved: describeViewSelection(resolved),
			rewindRejected,
			rewindStrategy,
		});
	}

	return resolved;
}

function _nativeSelectionMatchesCollapsedViewSelection(
	domRoot: HTMLElement,
	domConverter: DomConverter,
	viewSelection: ViewSelection,
): boolean {
	const focus = viewSelection.focus;
	if (!focus || !viewSelection.isCollapsed) return false;

	const nativeSel = typeof window !== 'undefined' ? window.getSelection() : null;
	if (!nativeSel?.isCollapsed || !nativeSel.anchorNode || !nativeSel.focusNode) return false;
	if (!domRoot.contains(nativeSel.anchorNode) || !domRoot.contains(nativeSel.focusNode)) return false;

	const point = domConverter.viewPositionToDom(focus);
	if (!point) return false;

	return (
		nativeSel.anchorNode === point.node &&
		nativeSel.focusNode === point.node &&
		nativeSel.anchorOffset === point.offset &&
		nativeSel.focusOffset === point.offset
	);
}

/**
 * Collapse a transient 1-unit `getTargetRanges()` highlight that some IMEs
 * (notably Blink/WebKit on macOS) attach to a plain `insertText` event for a
 * single code unit. Treating that highlight as a real replacement range would
 * silently wipe the focused character.
 *
 * Guard against collapsing GENUINE 1-unit replacements (e.g. macOS's
 * double-space autocorrect, which fires `insertText` with `data === '. '`
 * and a 1-unit target meaning "replace the prior space with '. '"). The
 * disambiguator: when `event.data` has more than one code unit, the IME is
 * actually rewriting the range — keep it expanded.
 */
function _collapseInsertOneUnitHighlight(selection: ViewSelection, event: InputEvent): ViewSelection {
	if (selection.isCollapsed) return selection;
	const anchor = selection.anchor;
	const focus = selection.focus;
	if (!anchor || !focus) return selection;
	if (anchor.parent !== focus.parent) return selection;
	if (Math.abs(anchor.offset - focus.offset) !== 1) return selection;
	const data = event.data ?? '';
	// Autocorrect / replacement intents send 0- or multi-unit data against a
	// 1-unit range. Only collapse when the IME is dropping a single code
	// unit into the same-width slot it just highlighted (the spurious case).
	if (data.length !== 1) return selection;
	const collapsed = new ViewSelection();
	collapsed._setTo(focus, focus, false);
	return collapsed;
}

function isFullRootSelection(selection: ViewSelection): boolean {
	if (selection.isCollapsed) return false;
	const first = selection.getFirstPosition();
	const last = selection.getLastPosition();
	if (!first || !last) return false;
	const root = first.parent;
	if (!(root instanceof ViewElement)) return false;
	return first.offset === 0 && last.parent === root && last.offset === root.maxOffset && root.parent === null;
}

function _collapsedCaretOffsetsMatch(a: ViewSelection, b: ViewSelection): boolean {
	const aFocus = a.focus;
	const bFocus = b.focus;
	if (!aFocus || !bFocus) return false;
	return aFocus.parent === bFocus.parent && aFocus.offset === bFocus.offset;
}

function _wouldRewindInsertCaret(current: ViewSelection, candidate: ViewSelection): boolean {
	const currentFocus = current.focus;
	const candidateFocus = candidate.focus;
	if (!currentFocus || !candidateFocus) return false;
	if (currentFocus.parent !== candidateFocus.parent) return false;
	return candidateFocus.offset < currentFocus.offset;
}

/** Same-block rewinds plus stale cross-block targets (common after Enter). */
function _wouldStaleInsertTargetRewindCaret(current: ViewSelection, candidate: ViewSelection): boolean {
	if (_wouldRewindInsertCaret(current, candidate)) return true;

	const currentKey = _viewCaretSortKey(current.focus);
	const candidateKey = _viewCaretSortKey(candidate.focus);
	if (!currentKey || !candidateKey) return false;
	return _compareCaretSortKeys(candidateKey, currentKey) < 0;
}

/** Full path from editable root to caret — handles nested limit editables (details/admonition). */
function _viewCaretSortKey(pos: ViewPosition | null | undefined): readonly number[] | null {
	if (!pos) return null;

	const segments: number[] = [pos.offset];
	let node: ViewElement | ViewDocumentFragment = pos.parent;

	while (node instanceof ViewElement && node.parent != null) {
		const parent = node.parent;
		let index = 0;
		let found = false;
		for (const child of parent.getChildren()) {
			if (child === node) {
				segments.unshift(index);
				found = true;
				break;
			}
			index += viewPositionContribution(child);
		}
		if (!found) return null;
		node = parent;
	}

	if (!(node instanceof ViewElement) || node.parent !== null) return null;
	return segments;
}

function _compareCaretSortKeys(a: readonly number[], b: readonly number[]): number {
	const len = Math.max(a.length, b.length);
	for (let i = 0; i < len; i++) {
		const av = a[i] ?? -1;
		const bv = b[i] ?? -1;
		if (av !== bv) return av - bv;
	}
	return 0;
}

/** Engine caret after an inline widget; DOM target still in preceding text. */
function _bumpInsertCaretPastFollowingWidget(selection: ViewSelection): ViewSelection {
	const focus = selection.focus;
	if (!focus || !(focus.parent instanceof ViewElement)) return selection;

	let acc = 0;
	const children = [...focus.parent.getChildren()];
	for (let i = 0; i < children.length; i += 1) {
		const child = children[i]!;
		const end = acc + viewPositionContribution(child);
		if (focus.offset === end) {
			const next = children[i + 1];
			if (next instanceof ViewElement && next.getAttribute(EDITOR_WIDGET_ATTRIBUTE) === 'true') {
				const bumped = new ViewPosition(focus.parent, end + widgetOffsetSize(next));
				const bumpedSelection = new ViewSelection();
				bumpedSelection._setTo(bumped, bumped, false);
				return bumpedSelection;
			}
		}
		acc = end;
	}
	return selection;
}

function _shouldPreferCurrentOverDomAgreed(current: ViewSelection, target: ViewSelection): boolean {
	const currentFocus = current.focus;
	const targetFocus = target.focus;
	if (!currentFocus || !targetFocus || !current.isCollapsed || !target.isCollapsed) return false;
	if (currentFocus.parent !== targetFocus.parent) return false;
	return _caretSitsImmediatelyAfterWidget(currentFocus) && !_caretSitsImmediatelyAfterWidget(targetFocus);
}

function _caretSitsImmediatelyAfterWidget(pos: ViewPosition): boolean {
	if (!(pos.parent instanceof ViewElement)) return false;
	let acc = 0;
	for (const child of pos.parent.getChildren()) {
		const next = acc + widgetOffsetSize(child);
		if (pos.offset === next) {
			return child instanceof ViewElement && child.getAttribute(EDITOR_WIDGET_ATTRIBUTE) === 'true';
		}
		if (pos.offset > acc && pos.offset < next) return false;
		acc = next;
	}
	return false;
}

function _wouldFastForwardDeleteCaret(current: ViewSelection, candidate: ViewSelection): boolean {
	const currentFocus = current.focus;
	const candidateFocus = candidate.focus;
	if (!currentFocus || !candidateFocus) return false;
	if (currentFocus.parent !== candidateFocus.parent) return false;
	// Only reject small stale-target drifts. A large forward jump means the
	// caret genuinely moved (keyboard navigation); trust the target there.
	return candidateFocus.offset > currentFocus.offset && candidateFocus.offset - currentFocus.offset <= 2;
}

export function readNativeSelectionToViewSelection(
	domRoot: HTMLElement,
	domConverter: DomConverter,
): ViewSelection | null {
	const nativeSel = typeof window !== 'undefined' ? window.getSelection() : null;
	if (!nativeSel) return null;
	if (!nativeSel.anchorNode || !nativeSel.focusNode) return null;
	if (!domRoot.contains(nativeSel.anchorNode)) return null;
	if (!domRoot.contains(nativeSel.focusNode)) return null;

	const points = normalizeElementBoundarySelection(nativeSel);
	if (!points) return null;

	const snapCollapsedTrailingWhitespace =
		!rootPreservesWhitespace(domRoot) &&
		nativeSel.isCollapsed &&
		points.anchorNode === points.focusNode &&
		points.anchorOffset === points.focusOffset;
	const anchorPos = domToViewPosition(domConverter, points.anchorNode, points.anchorOffset, {
		snapCollapsedTrailingWhitespace,
	});
	const focusPos = domToViewPosition(domConverter, points.focusNode, points.focusOffset, {
		snapCollapsedTrailingWhitespace,
	});
	if (!anchorPos || !focusPos) return null;

	if (nativeSel.isCollapsed) {
		const widgetSelection = expandWidgetSelectionFromDom(domRoot, domConverter, points.anchorNode);
		if (widgetSelection) return widgetSelection;
	}

	const viewSelection = new ViewSelection();
	viewSelection._setTo(anchorPos, focusPos, isBackwards(nativeSel));
	return viewSelection;
}

function findWidgetDomAncestor(domNode: globalThis.Node | null | undefined, domRoot: HTMLElement): HTMLElement | null {
	let current: globalThis.Node | null = domNode ?? null;
	while (current && current !== domRoot) {
		if (current instanceof HTMLElement && current.getAttribute(EDITOR_WIDGET_ATTRIBUTE) === 'true') {
			return current;
		}
		current = current.parentNode;
	}
	return null;
}

function createViewSelectionOnWidget(domConverter: DomConverter, widgetDom: HTMLElement): ViewSelection | null {
	const viewWidget = domConverter.findCorrespondingViewNode(widgetDom);
	if (!(viewWidget instanceof ViewElement)) return null;
	if (viewWidget.getAttribute(EDITOR_WIDGET_ATTRIBUTE) !== 'true') return null;

	const parent = viewWidget.parent;
	if (!(parent instanceof ViewElement)) return null;

	let beforeOffset = 0;
	for (const child of parent.getChildren()) {
		if (child === viewWidget) {
			const afterOffset = beforeOffset + widgetOffsetSize(viewWidget);
			const viewSelection = new ViewSelection();
			viewSelection._setTo(new ViewPosition(parent, beforeOffset), new ViewPosition(parent, afterOffset), false);
			return viewSelection;
		}
		beforeOffset += widgetOffsetSize(child);
	}
	return null;
}

/** Widget/object elements occupy one parent slot even when `maxOffset` is 0. */
function widgetOffsetSize(node: ViewNode): number {
	if (node instanceof ViewElement && node.getAttribute(EDITOR_WIDGET_ATTRIBUTE) === 'true') {
		return node.offsetSize;
	}
	return viewPositionContribution(node);
}

function expandWidgetSelectionFromDom(
	domRoot: HTMLElement,
	domConverter: DomConverter,
	domNode: globalThis.Node | null | undefined,
): ViewSelection | null {
	const widgetDom = findWidgetDomAncestor(domNode, domRoot);
	if (!widgetDom) return null;
	return createViewSelectionOnWidget(domConverter, widgetDom);
}

/**
 * Resolve a pointer event target inside an object widget to a whole-widget
 * view selection. Browsers may park the native caret in the previous/next text
 * block when a `contenteditable=false` widget sits between blocks, so relying
 * only on `window.getSelection()` loses the user's actual click target.
 */
export function readWidgetSelectionFromDomTarget(
	domRoot: HTMLElement,
	domConverter: DomConverter,
	domNode: globalThis.Node | null | undefined,
): ViewSelection | null {
	return expandWidgetSelectionFromDom(domRoot, domConverter, domNode);
}

function isViewSelectionOnWidgetObject(selection: ViewSelection): boolean {
	if (selection.isCollapsed) return false;
	const anchor = selection.anchor;
	const focus = selection.focus;
	if (!anchor || !focus) return false;
	if (anchor.parent !== focus.parent) return false;

	const start = Math.min(anchor.offset, focus.offset);
	const end = Math.max(anchor.offset, focus.offset);
	const parent = anchor.parent;
	if (!(parent instanceof ViewElement)) return false;

	let offset = 0;
	let widgetCount = 0;
	for (const child of parent.getChildren()) {
		const size = widgetOffsetSize(child);
		const next = offset + size;
		if (next > start && offset < end) {
			if (
				child instanceof ViewElement &&
				child.getAttribute(EDITOR_WIDGET_ATTRIBUTE) === 'true' &&
				offset >= start &&
				next <= end
			) {
				widgetCount += 1;
			} else {
				return false;
			}
		}
		offset = next;
	}
	return widgetCount === 1;
}

/**
 * Browsers (and our renderer when a text binding is momentarily missing)
 * sometimes report an inline wrapper selection as `(element, 0)–(element, N)`
 * instead of a collapsed text caret.  Mapping that literally selects the
 * entire formatted run in the model, so a single Backspace deletes
 * everything after Bold is enabled.
 *
 * Collapse such single-run element-boundary ranges to a text caret.
 */
function normalizeElementBoundarySelection(nativeSel: globalThis.Selection): {
	anchorNode: globalThis.Node;
	anchorOffset: number;
	focusNode: globalThis.Node;
	focusOffset: number;
} | null {
	const anchorNode = nativeSel.anchorNode;
	const focusNode = nativeSel.focusNode;
	if (!anchorNode || !focusNode) return null;

	const normalizedBoundary = normalizeElementBoundaryPoints(
		anchorNode,
		nativeSel.anchorOffset,
		focusNode,
		nativeSel.focusOffset,
		nativeSel.isCollapsed,
	);
	if (normalizedBoundary) return normalizedBoundary;

	// Collapsed block-boundary carets — common after DOM reconciliation when
	// the browser parks the caret on `(p, 1)` instead of the text node.
	if (nativeSel.isCollapsed && anchorNode === focusNode && anchorNode.nodeType === 1) {
		const listContainer = _normalizeCollapsedListContainerCaret(
			anchorNode as globalThis.Element,
			nativeSel.anchorOffset,
		);
		if (listContainer) return listContainer;

		const collapsed = _normalizeCollapsedBlockCaret(anchorNode as globalThis.Element, nativeSel.anchorOffset);
		if (collapsed) return collapsed;
	}

	// Intentional full-text selections (Shift+arrow, drag, Ctrl+A) must be
	// preserved. Stale full-block DOM ranges after model edits are dropped by
	// Conversion's post-change:data latch and by getTargetRanges on beforeinput.

	return {
		anchorNode,
		anchorOffset: nativeSel.anchorOffset,
		focusNode,
		focusOffset: nativeSel.focusOffset,
	};
}

function normalizeElementBoundaryPoints(
	anchorNode: globalThis.Node,
	anchorOffset: number,
	focusNode: globalThis.Node,
	focusOffset: number,
	isCollapsed: boolean,
): {
	anchorNode: globalThis.Node;
	anchorOffset: number;
	focusNode: globalThis.Node;
	focusOffset: number;
} | null {
	if (isCollapsed || anchorNode !== focusNode || anchorNode.nodeType !== 1 || anchorOffset === focusOffset) {
		return null;
	}

	const el = anchorNode as globalThis.Element;
	const minOff = Math.min(anchorOffset, focusOffset);
	const maxOff = Math.max(anchorOffset, focusOffset);
	const childCount = el.childNodes.length;
	if (childCount === 0) return null;

	const textChild = findOnlyTextChild(el);
	if (!textChild) {
		// Empty blocks use a presentational filler <br>.  The filler is not bound
		// to the live view tree, so map the DOM range to the parent block start.
		if (childCount === 1 && el.childNodes[0]?.nodeName === 'BR') {
			return {
				anchorNode: el,
				anchorOffset: 0,
				focusNode: el,
				focusOffset: 0,
			};
		}
		return null;
	}

	// Partial suffix artifacts pin the anchor at the text end while the focus
	// sits earlier in the same inline run (`(strong,6)–(strong,11)`).
	const textLen = textChild.length;
	if ((maxOff === textLen || maxOff === childCount) && focusOffset < anchorOffset) {
		const textOffset = _textOffsetForElementFocus(textChild, focusOffset, childCount);
		return {
			anchorNode: textChild,
			anchorOffset: textOffset,
			focusNode: textChild,
			focusOffset: textOffset,
		};
	}

	if (minOff !== 0 || maxOff !== childCount) return null;

	// Renderer/click artifacts often report a caret at the edge of a single
	// text run as `(element,0)–(element,childCount)`. Collapse to the focus
	// edge for both block and inline wrappers: forward artifacts land at the
	// run end; backward artifacts land at the run start.
	const textOffset = _textOffsetForElementFocus(textChild, focusOffset, childCount);
	return {
		anchorNode: textChild,
		anchorOffset: textOffset,
		focusNode: textChild,
		focusOffset: textOffset,
	};
}

function _normalizeCollapsedBlockCaret(
	element: globalThis.Element,
	offset: number,
): {
	anchorNode: globalThis.Node;
	anchorOffset: number;
	focusNode: globalThis.Node;
	focusOffset: number;
} | null {
	const tag = element.tagName.toLowerCase();
	if (tag !== 'p' && tag !== 'div' && tag !== 'li') return null;

	const childCount = element.childNodes.length;
	if (childCount === 1 && element.childNodes[0]?.nodeName === 'BR') {
		return {
			anchorNode: element,
			anchorOffset: 0,
			focusNode: element,
			focusOffset: 0,
		};
	}

	const textChild = findOnlyTextChild(element);
	if (!textChild) return null;

	if (offset <= 0) {
		return {
			anchorNode: textChild,
			anchorOffset: 0,
			focusNode: textChild,
			focusOffset: 0,
		};
	}

	if (offset >= childCount) {
		const end = textChild.length;
		return {
			anchorNode: textChild,
			anchorOffset: end,
			focusNode: textChild,
			focusOffset: end,
		};
	}

	// Single text child: `(p, 1)` is the end-of-run caret, not offset 0.
	if (childCount === 1) {
		const end = textChild.length;
		return {
			anchorNode: textChild,
			anchorOffset: end,
			focusNode: textChild,
			focusOffset: end,
		};
	}

	return null;
}

/** Collapsed `(ul|ol, n)` carets before child `n` map into that list item's text. */
function _normalizeCollapsedListContainerCaret(
	element: globalThis.Element,
	offset: number,
): {
	anchorNode: globalThis.Node;
	anchorOffset: number;
	focusNode: globalThis.Node;
	focusOffset: number;
} | null {
	const tag = element.tagName.toLowerCase();
	if (tag !== 'ul' && tag !== 'ol') return null;
	const childCount = element.childNodes.length;
	if (childCount === 0 || offset <= 0 || offset > childCount) return null;

	const li = findListItemAtListBoundary(element, offset);
	if (!li) return null;

	const textChild = findOnlyTextChild(li);
	if (!textChild) return null;

	return {
		anchorNode: textChild,
		anchorOffset: 0,
		focusNode: textChild,
		focusOffset: 0,
	};
}

/** Resolve the `<li>` targeted by a collapsed list-container boundary caret. */
function findListItemAtListBoundary(list: globalThis.Element, offset: number): globalThis.Element | null {
	const childCount = list.childNodes.length;
	const direct = list.childNodes[offset];
	if (isListItemElement(direct)) return direct;
	for (let i = offset; i < childCount; i += 1) {
		const node = list.childNodes[i];
		if (isListItemElement(node)) return node;
	}
	for (let i = offset - 1; i >= 0; i -= 1) {
		const node = list.childNodes[i];
		if (isListItemElement(node)) return node;
	}
	return null;
}

function isListItemElement(node: globalThis.ChildNode | undefined): node is globalThis.Element {
	return !!node && node.nodeType === 1 && (node as globalThis.Element).tagName.toLowerCase() === 'li';
}

function _textOffsetForElementFocus(textChild: globalThis.Text, focusOffset: number, childCount: number): number {
	if (focusOffset >= childCount) return textChild.length;
	if (focusOffset <= 0) return 0;
	return 0;
}

function findOnlyTextChild(element: globalThis.Element): globalThis.Text | null {
	let text: globalThis.Text | null = null;
	for (const child of element.childNodes) {
		if (child.nodeType === 3) {
			if (text) return null;
			text = child as globalThis.Text;
		} else {
			return null;
		}
	}
	return text;
}

function domToViewPosition(
	domConverter: DomConverter,
	domNode: globalThis.Node,
	domOffset: number,
	options: { snapCollapsedTrailingWhitespace?: boolean } = {},
): ViewPosition | null {
	const viewNode = domConverter.findCorrespondingViewNode(domNode);
	if (!viewNode) return null;

	if (viewNode instanceof ViewText) {
		let off = Math.max(0, Math.min(domOffset, viewNode.data.length));
		if (options.snapCollapsedTrailingWhitespace) {
			off = snapCollapsedTrailingWhitespaceOffset(viewNode, off);
		}
		const parent = viewNode.parent;
		if (!(parent instanceof ViewElement)) return null;
		let parentOffset = 0;
		for (const sibling of parent.getChildren()) {
			if (sibling === viewNode) {
				parentOffset += off;
				break;
			}
			parentOffset += viewPositionContribution(sibling);
		}
		return new ViewPosition(parent, parentOffset);
	}

	if (viewNode instanceof ViewElement) {
		let viewOffset = 0;
		let i = 0;
		for (const child of viewNode.getChildren()) {
			if (i >= domOffset) break;
			viewOffset += viewPositionContribution(child);
			i++;
		}
		return new ViewPosition(viewNode, viewOffset);
	}

	return null;
}

/**
 * Blink/WebKit report a mouse click at the visual end of a line as the DOM
 * point before a trailing collapsible space (`"x |"` becomes text offset 1
 * instead of 2). In an editor this feels like typing after the space, not
 * inserting before the invisible trailing space. Normalize only collapsed
 * carets, only when the remaining text is all ordinary collapsible
 * whitespace, and only when this text node is terminal in its inline run.
 */
function snapCollapsedTrailingWhitespaceOffset(viewText: ViewText, offset: number): number {
	const data = viewText.data;
	if (offset < 0 || offset >= data.length) return offset;
	if (!isCollapsibleWhitespace(data[offset]!)) return offset;
	for (let i = offset; i < data.length; i += 1) {
		if (!isCollapsibleWhitespace(data[i]!)) return offset;
	}
	if (!isTerminalInlineRunText(viewText)) return offset;
	return data.length;
}

/** Caret immediately before preserved trailing collapsible whitespace (pre-wrap). */
function _viewCaretBeforePreservedTrailingWhitespace(selection: ViewSelection): boolean {
	const focus = selection.focus;
	if (!focus) return false;
	return _viewPositionBeforePreservedTrailingWhitespace(focus);
}

function _viewPositionBeforePreservedTrailingWhitespace(pos: ViewPosition): boolean {
	const parent = pos.parent;
	if (!(parent instanceof ViewElement)) return false;

	let acc = 0;
	for (const child of parent.getChildren()) {
		const size = viewPositionContribution(child);
		if (pos.offset > acc && pos.offset <= acc + size) {
			if (!(child instanceof ViewText)) return false;
			const innerOffset = pos.offset - acc;
			if (innerOffset >= child.data.length) return false;
			if (!isCollapsibleWhitespace(child.data[innerOffset]!)) return false;
			for (let i = innerOffset; i < child.data.length; i += 1) {
				if (!isCollapsibleWhitespace(child.data[i]!)) return false;
			}
			return isTerminalInlineRunText(child);
		}
		acc += size;
	}
	return false;
}

function isCollapsibleWhitespace(char: string): boolean {
	return char === ' ' || char === '\t' || char === '\n' || char === '\r' || char === '\f';
}

function isTerminalInlineRunText(viewText: ViewText): boolean {
	let node: ViewText | ViewElement = viewText;
	let parent = viewText.parent;
	while (parent instanceof ViewElement) {
		if (node.nextSibling) return false;
		if (isLineBoundaryElement(parent)) return true;
		node = parent;
		parent = parent.parent;
	}
	return true;
}

function isLineBoundaryElement(element: ViewElement): boolean {
	return (
		element.name === 'p' ||
		element.name === 'div' ||
		element.name === 'li' ||
		element.name === 'blockquote' ||
		element.name === 'td' ||
		element.name === 'th' ||
		/^h[1-6]$/.test(element.name)
	);
}

function rootPreservesWhitespace(domRoot: HTMLElement): boolean {
	const inline = domRoot.style.whiteSpace;
	const value =
		inline ||
		(typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
			? window.getComputedStyle(domRoot).whiteSpace
			: '');
	return value === 'pre' || value === 'pre-wrap' || value === 'break-spaces';
}

/** Code-unit width of a delete {@link InputEvent#getTargetRanges} entry. */
function _deleteTargetSpan(domRange: {
	readonly collapsed: boolean;
	readonly startContainer: globalThis.Node;
	readonly endContainer: globalThis.Node;
	readonly startOffset: number;
	readonly endOffset: number;
}): number {
	if (domRange.collapsed) return 0;
	if (domRange.startContainer === domRange.endContainer && domRange.startContainer.nodeType === 3) {
		return Math.abs(domRange.endOffset - domRange.startOffset);
	}
	return 2;
}

function isBackwards(nativeSel: globalThis.Selection): boolean {
	if (nativeSel.isCollapsed) return false;
	const anchorNode = nativeSel.anchorNode;
	const focusNode = nativeSel.focusNode;
	if (!anchorNode || !focusNode) return false;
	if (anchorNode === focusNode) {
		return nativeSel.anchorOffset > nativeSel.focusOffset;
	}

	const rel = anchorNode.compareDocumentPosition(focusNode);

	const focusFollows = (rel & globalThis.Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
	return !focusFollows;
}
