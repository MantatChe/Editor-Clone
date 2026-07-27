// SPDX-License-Identifier: MIT

import Observer from '../observer.js';
import type ViewDocument from '../document.js';
import DomConverter from '../domconverter.js';
import ViewPosition, { viewPositionContribution } from '../position.js';
import ViewSelection from '../selection.js';
import ViewText from '../text.js';
import { readNativeSelectionToViewSelection, readWidgetSelectionFromDomTarget } from '../nativedomselection.js';

const KEYBOARD_SELECTION_NAVIGATION_KEYS = new Set([
	'ArrowLeft',
	'ArrowRight',
	'ArrowUp',
	'ArrowDown',
	'Home',
	'End',
	'PageUp',
	'PageDown',
]);

const KEYBOARD_SELECTION_ACTION_KEYS = new Set(['Enter', 'Backspace', 'Delete', 'Tab']);
const NATIVE_INTERACTIVE_CONTROL_SELECTOR =
	'input,textarea,select,button,[data-editor-clone-native-focus="true"]';

/**
 * Observes the native DOM selection and maps it to a view {@link ViewSelection}
 * via the live `_domElement` / `_domText` bindings.
 *
 * ## Composition guard
 * Reads `viewDocument.isComposing`. While `true`, selection updates are
 * suppressed entirely — the IME owns the caret during composition and any
 * `setBaseAndExtent`-style write would either be ignored or actively
 * interfere with the IME's own caret placement.
 *
 * @see https://w3c.github.io/selection-api/
 */
export default class SelectionObserver extends Observer {
	private _domConverter: DomConverter;
	private _domRoot: HTMLElement | null = null;
	private _onSelectionChange: (() => void) | null = null;
	private _onDocumentPointerDown: ((event: Event) => void) | null = null;
	private _onDocumentPointerUp: ((event: Event) => void) | null = null;
	private _onWindowBlur: (() => void) | null = null;
	private _onPointerDown: ((event: Event) => void) | null = null;
	private _onPointerUp: ((event: Event) => void) | null = null;
	private _onClick: ((event: Event) => void) | null = null;
	private _onFocus: ((event: Event) => void) | null = null;
	private _onKeyDown: ((event: Event) => void) | null = null;
	private _isPointerSelecting = false;
	private _isExternalPointerSelecting = false;
	private _restoreExternalSelectionGuard: (() => void) | null = null;
	private _pending = false;

	constructor(viewDocument: ViewDocument, domConverter: DomConverter) {
		super(viewDocument);
		this._domConverter = domConverter;
		this.delegateEvents(['selectionchange']);
	}

	override observe(domRoot: HTMLElement): void {
		this._domRoot = domRoot;
		this._onSelectionChange = () => {
			if (!this.isEnabled) return;
			if (this._pending) return;
			// Snapshot guards at dispatch time: `selectionchange` often fires while
			// the renderer mutates `Text.data`, but the microtask runs after
			// `isRendererOutput` clears — that stale read rewinds the model (#64–#73).
			const deferSkip = this.viewDocument.isComposing || this.viewDocument.isRendererOutput;
			this._pending = true;
			queueMicrotask(() => {
				this._pending = false;
				if (deferSkip) return;
				if (this._hasNativeInteractiveFocus()) return;
				this._handleSelectionChange();
			});
		};
		document.addEventListener('selectionchange', this._onSelectionChange);
		// If a drag selection starts outside the editable and then crosses into
		// the contenteditable root, browsers may collapse the outside page
		// selection and focus/select the editor instead.  Treat the pointer-down
		// origin as the authority: outside-origin drags are page selections, not
		// editor selections.
		this._onDocumentPointerDown = (event: Event) => {
			if (!this.isEnabled) return;
			if (this.viewDocument.isComposing || this.viewDocument.isRendererOutput) return;
			if (!this._domRoot) return;
			const target = event.target;
			if (!(target instanceof globalThis.Node)) return;
			if (this._domRoot.contains(target)) {
				this._endExternalPointerSelection();
				return;
			}
			this._beginExternalPointerSelection();
		};
		this._onDocumentPointerUp = () => {
			if (!this._isExternalPointerSelecting) return;
			this._releaseExternalPointerSelectionAfterCurrentEvent();
		};
		this._onWindowBlur = () => this._endExternalPointerSelection();
		document.addEventListener('mousedown', this._onDocumentPointerDown, true);
		document.addEventListener('pointerdown', this._onDocumentPointerDown, true);
		document.addEventListener('mouseup', this._onDocumentPointerUp, true);
		document.addEventListener('pointerup', this._onDocumentPointerUp, true);
		document.addEventListener('pointercancel', this._onDocumentPointerUp, true);
		document.addEventListener('dragend', this._onDocumentPointerUp, true);
		window.addEventListener('blur', this._onWindowBlur);
		// Mark pointer-origin selections at pointer-down time, not only on
		// release. Browsers emit `selectionchange` continuously during drag
		// selection and often before `mouseup`/`pointerup`; waiting until
		// release makes the DOM→model bridge classify those genuine cursor
		// moves as stale renderer artifacts and snap the caret back.
		this._onPointerDown = (event: Event) => {
			if (!this.isEnabled) return;
			if (this.viewDocument.isComposing || this.viewDocument.isRendererOutput) return;
			if (this._isExternalPointerSelecting) return;
			const target = event.target;
			if (!(target instanceof globalThis.Node) || !this._domRoot?.contains(target)) return;
			if (isNativeInteractiveControlTarget(target, this._domRoot)) {
				this._pending = false;
				this._isPointerSelecting = false;
				this.viewDocument._setUserInitiatedSelection(false);
				return;
			}
			this._isPointerSelecting = true;
			this.viewDocument._setUserInitiatedSelection(true);
		};
		// Pointer release updates the native caret synchronously on all engines,
		// while `selectionchange` may defer (notably iOS Safari). Sync immediately
		// so the next `beforeinput` reads the clicked position, not a stale model.
		this._onPointerUp = (event: Event) => {
			if (!this.isEnabled) return;
			if (this.viewDocument.isComposing || this.viewDocument.isRendererOutput) return;
			if (this._isExternalPointerSelecting) return;
			const target = event.target;
			if (!(target instanceof globalThis.Node) || !this._domRoot?.contains(target)) return;
			if (isNativeInteractiveControlTarget(target, this._domRoot)) {
				this._pending = false;
				this._isPointerSelecting = false;
				this.viewDocument._setUserInitiatedSelection(false);
				return;
			}
			this._pending = false;
			this._isPointerSelecting = false;
			this.viewDocument._setUserInitiatedSelection(true);
			const widgetSelection = readWidgetSelectionFromDomTarget(this._domRoot, this._domConverter, target);
			if (widgetSelection) {
				this.viewDocument.selection._setSelection(widgetSelection);
				this.fire('selectionchange', widgetSelection);
				this._focusDomRootAfterWidgetSelection();
				return;
			}
			this._handleSelectionChange();
		};
		this._onClick = (event: Event) => {
			if (!this.isEnabled) return;
			if (this.viewDocument.isComposing || this.viewDocument.isRendererOutput) return;
			if (this._isExternalPointerSelecting) return;
			const target = event.target;
			if (!(target instanceof globalThis.Node) || !this._domRoot?.contains(target)) return;
			if (isNativeInteractiveControlTarget(target, this._domRoot)) {
				this._pending = false;
				this._isPointerSelecting = false;
				this.viewDocument._setUserInitiatedSelection(false);
				return;
			}
			const widgetSelection = readWidgetSelectionFromDomTarget(this._domRoot, this._domConverter, target);
			this._pending = false;
			this._isPointerSelecting = false;
			this.viewDocument._setUserInitiatedSelection(true);
			if (!widgetSelection) {
				this._handleSelectionChange();
				if ((event as MouseEvent).altKey) this._expandCollapsedSelectionToWord();
				return;
			}
			// Object widgets are editing controls. If the widget contains an
			// anchor (e.g. a linked image), a normal click must select the widget
			// instead of navigating away from the editor page.
			event.preventDefault();
			event.stopPropagation();
		};
		this._onFocus = (event: Event) => {
			if (!this.isEnabled) return;
			if (this.viewDocument.isComposing || this.viewDocument.isRendererOutput) return;
			if (this._isExternalPointerSelecting) return;
			const target = event.target;
			if (!(target instanceof globalThis.Node) || !this._domRoot?.contains(target)) return;
			if (isNativeInteractiveControlTarget(target, this._domRoot)) {
				this._pending = false;
				this._isPointerSelecting = false;
				this.viewDocument._setUserInitiatedSelection(false);
				return;
			}
			this._pending = false;
			this._isPointerSelecting = false;
			this.viewDocument._setUserInitiatedSelection(true);
			this._handleSelectionChange();
		};
		this._onKeyDown = (event: Event) => {
			if (!this.isEnabled) return;
			if (this.viewDocument.isComposing || this.viewDocument.isRendererOutput) return;
			const target = event.target;
			if (!(target instanceof globalThis.Node) || !this._domRoot?.contains(target)) return;
			if (isNativeInteractiveControlTarget(target, this._domRoot)) {
				this._isPointerSelecting = false;
				this.viewDocument._setUserInitiatedSelection(false);
				return;
			}

			const keyboardEvent = event as KeyboardEvent;
			if (
				!KEYBOARD_SELECTION_NAVIGATION_KEYS.has(keyboardEvent.key) &&
				!KEYBOARD_SELECTION_ACTION_KEYS.has(keyboardEvent.key)
			) {
				this._isPointerSelecting = false;
				this.viewDocument._setUserInitiatedSelection(false);
				return;
			}

			if (KEYBOARD_SELECTION_NAVIGATION_KEYS.has(keyboardEvent.key)) {
				this.viewDocument._setUserInitiatedSelection(true);
				this._scheduleKeyboardSelectionSync(keyboardEvent);
				return;
			}

			if (!KEYBOARD_SELECTION_ACTION_KEYS.has(keyboardEvent.key)) return;
			// Enter/Tab/Delete/Backspace handlers run on keydown and read the model
			// selection.  Native arrow-key selectionchange can be delayed or skipped
			// under load, so synchronously bridge the current DOM caret first.
			this._pending = false;
			this.viewDocument._setUserInitiatedSelection(true);
			this._handleSelectionChange();
		};
		domRoot.addEventListener('keydown', this._onKeyDown, true);
		domRoot.addEventListener('mousedown', this._onPointerDown, true);
		domRoot.addEventListener('pointerdown', this._onPointerDown, true);
		domRoot.addEventListener('mouseup', this._onPointerUp, true);
		domRoot.addEventListener('pointerup', this._onPointerUp, true);
		domRoot.addEventListener('click', this._onClick, true);
		domRoot.addEventListener('focus', this._onFocus, true);
		super.observe(domRoot);
	}

	stopObserving(): void {
		if (this._onSelectionChange) {
			document.removeEventListener('selectionchange', this._onSelectionChange);
		}
		if (this._onDocumentPointerDown) {
			document.removeEventListener('mousedown', this._onDocumentPointerDown, true);
			document.removeEventListener('pointerdown', this._onDocumentPointerDown, true);
		}
		if (this._onDocumentPointerUp) {
			document.removeEventListener('mouseup', this._onDocumentPointerUp, true);
			document.removeEventListener('pointerup', this._onDocumentPointerUp, true);
			document.removeEventListener('pointercancel', this._onDocumentPointerUp, true);
			document.removeEventListener('dragend', this._onDocumentPointerUp, true);
		}
		if (this._onWindowBlur) {
			window.removeEventListener('blur', this._onWindowBlur);
		}
		if (this._domRoot) {
			if (this._onPointerDown) {
				this._domRoot.removeEventListener('mousedown', this._onPointerDown, true);
				this._domRoot.removeEventListener('pointerdown', this._onPointerDown, true);
			}
			if (this._onPointerUp) {
				this._domRoot.removeEventListener('mouseup', this._onPointerUp, true);
				this._domRoot.removeEventListener('pointerup', this._onPointerUp, true);
			}
			if (this._onClick) {
				this._domRoot.removeEventListener('click', this._onClick, true);
			}
			if (this._onFocus) {
				this._domRoot.removeEventListener('focus', this._onFocus, true);
			}
			if (this._onKeyDown) {
				this._domRoot.removeEventListener('keydown', this._onKeyDown, true);
			}
		}
		this._domRoot = null;
		this._onSelectionChange = null;
		this._onDocumentPointerDown = null;
		this._onDocumentPointerUp = null;
		this._onWindowBlur = null;
		this._onPointerDown = null;
		this._onPointerUp = null;
		this._onClick = null;
		this._onFocus = null;
		this._onKeyDown = null;
		this._isPointerSelecting = false;
		this._endExternalPointerSelection();
	}

	private _beginExternalPointerSelection(): void {
		if (!this._domRoot || this._isExternalPointerSelecting) return;

		this._isExternalPointerSelecting = true;
		this._isPointerSelecting = false;
		this.viewDocument._setUserInitiatedSelection(false);

		const domRoot = this._domRoot;
		const style = domRoot.style as CSSStyleDeclaration & { webkitUserSelect?: string };
		const previousUserSelect = style.userSelect;
		const previousWebkitUserSelect = style.webkitUserSelect ?? '';
		const previousPointerEvents = style.pointerEvents;
		const previousGuard = domRoot.getAttribute('data-editor-clone-external-selection-guard');

		style.userSelect = 'none';
		style.webkitUserSelect = 'none';
		style.pointerEvents = 'none';
		domRoot.setAttribute('data-editor-clone-external-selection-guard', 'true');
		this._restoreExternalSelectionGuard = () => {
			style.userSelect = previousUserSelect;
			style.webkitUserSelect = previousWebkitUserSelect;
			style.pointerEvents = previousPointerEvents;
			if (previousGuard === null) {
				domRoot.removeAttribute('data-editor-clone-external-selection-guard');
			} else {
				domRoot.setAttribute('data-editor-clone-external-selection-guard', previousGuard);
			}
		};
	}

	private _releaseExternalPointerSelectionAfterCurrentEvent(): void {
		this._restoreExternalSelectionGuard?.();
		this._restoreExternalSelectionGuard = null;
		queueMicrotask(() => {
			this._isExternalPointerSelecting = false;
		});
	}

	private _endExternalPointerSelection(): void {
		this._restoreExternalSelectionGuard?.();
		this._restoreExternalSelectionGuard = null;
		this._isExternalPointerSelecting = false;
	}

	private _scheduleKeyboardSelectionSync(keyboardEvent: KeyboardEvent): void {
		const sync = () => {
			if (!this.isEnabled) return;
			if (this.viewDocument.isComposing || this.viewDocument.isRendererOutput) return;
			if (keyboardEvent.defaultPrevented) return;
			if (!this._domRoot) return;
			this._pending = false;
			this.viewDocument._setUserInitiatedSelection(true);
			this._handleSelectionChange();
		};

		queueMicrotask(sync);
		if (typeof requestAnimationFrame === 'function') {
			requestAnimationFrame(sync);
		} else {
			setTimeout(sync, 0);
		}
	}

	private _focusDomRootAfterWidgetSelection(): void {
		const domRoot = this._domRoot;
		if (!domRoot) return;
		if (document.activeElement === domRoot) return;
		if (document.activeElement && domRoot.contains(document.activeElement)) return;
		if (typeof domRoot.focus !== 'function') return;

		try {
			domRoot.focus({ preventScroll: true });
		} catch {
			domRoot.focus();
		}
	}

	private _handleSelectionChange(): void {
		if (!this.isEnabled) return;
		// B1: composition guard — single source of truth on ViewDocument.
		if (this.viewDocument.isComposing) return;
		// Ignore selectionchange bursts while the renderer mutates the DOM
		// (browsers park the caret on `(p, 1)` until we write the target).
		if (this.viewDocument.isRendererOutput) return;

		if (!this._domRoot) return;
		if (this._isExternalPointerSelecting) return;
		if (this._hasNativeInteractiveFocus()) return;

		const viewSelection = readNativeSelectionToViewSelection(this._domRoot, this._domConverter);
		if (!viewSelection) return;

		if (this._isPointerSelecting) {
			this.viewDocument._setUserInitiatedSelection(true);
		}
		this.viewDocument.selection._setSelection(viewSelection);
		this.fire('selectionchange', viewSelection);
	}

	private _hasNativeInteractiveFocus(): boolean {
		const active = document.activeElement;
		return !!active && this._domRoot?.contains(active) === true && isNativeInteractiveControlTarget(active, this._domRoot);
	}

	private _expandCollapsedSelectionToWord(): void {
		const selection = this.viewDocument.selection.getSelection();
		if (!selection.isCollapsed) return;
		const position = selection.anchor;
		if (!position) return;

		const word = findWordAtPosition(position);
		if (!word) return;

		const expanded = new ViewSelection();
		expanded._setTo(
			new ViewPosition(position.parent, word.startOffset),
			new ViewPosition(position.parent, word.endOffset),
			false,
		);
		this.viewDocument.selection._setSelection(expanded);
		this.fire('selectionchange', expanded);
	}
}

function isNativeInteractiveControlTarget(target: EventTarget | null, domRoot: HTMLElement | null): boolean {
	if (!domRoot || typeof Element === 'undefined') return false;
	if (!(target instanceof Element)) return false;
	const control = target.closest(NATIVE_INTERACTIVE_CONTROL_SELECTOR);
	return !!control && control !== domRoot && domRoot.contains(control);
}

function findWordAtPosition(position: ViewPosition): { startOffset: number; endOffset: number } | null {
	const parent = position.parent as {
		getChildren?: () => Iterable<unknown>;
	};
	if (!parent.getChildren) return null;

	let offset = 0;
	for (const child of parent.getChildren()) {
		const contribution = viewPositionContribution(child as Parameters<typeof viewPositionContribution>[0]);
		if (child instanceof ViewText && position.offset >= offset && position.offset <= offset + child.data.length) {
			const localOffset = position.offset - offset;
			const word = findWordBounds(child.data, localOffset);
			return word ? { startOffset: offset + word.start, endOffset: offset + word.end } : null;
		}
		offset += contribution;
	}
	return null;
}

function findWordBounds(text: string, offset: number): { start: number; end: number } | null {
	const clampedOffset = Math.max(0, Math.min(offset, text.length));
	let pivot = clampedOffset < text.length && isWordCharacter(text[clampedOffset]!) ? clampedOffset : clampedOffset - 1;
	if (pivot < 0 || !isWordCharacter(text[pivot]!)) return null;

	let start = pivot;
	while (start > 0 && isWordCharacter(text[start - 1]!)) start--;

	let end = pivot + 1;
	while (end < text.length && isWordCharacter(text[end]!)) end++;

	return start === end ? null : { start, end };
}

function isWordCharacter(char: string): boolean {
	return /[\p{L}\p{N}_]/u.test(char);
}
