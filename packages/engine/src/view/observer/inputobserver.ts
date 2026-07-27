// SPDX-License-Identifier: MIT

import { describeViewSelection, inputProbe, isInputProbesEnabled } from '../../debug/inputprobes.js';
import Observer from '../observer.js';
import type ViewDocument from '../document.js';
import type DomConverter from '../domconverter.js';
import type ViewSelection from '../selection.js';
import { resolveBeforeInputViewSelection, readNativeSelectionToViewSelection } from '../nativedomselection.js';
import { shouldSuppressCompositionInputForDocument } from './compositionobserver.js';

/**
 * Composition-time `inputType` values that browsers emit alongside
 * `compositionupdate`. The Input Events Level 2 spec
 * (https://www.w3.org/TR/input-events-2/) describes both events as parallel
 * representations of the same IME edit, so consumers that listen to
 * `compositionupdate` must NOT also see the matching `beforeinput`.
 */
const COMPOSITION_INPUT_TYPES = new Set(['insertCompositionText', 'deleteCompositionText']);
const NATIVE_INTERACTIVE_INPUT_SELECTOR =
	'input,textarea,select,[data-editor-clone-native-focus="true"]';

/**
 * Observes `beforeinput` and `input` events on the editable DOM root.
 *
 * - `beforeinput` fires BEFORE the browser modifies the DOM — this is where
 *   the typing plugin intercepts and converts the intent into model operations.
 * - `input` fires AFTER the browser has modified the DOM — used as a
 *   fallback on engines without `beforeinput` / `getTargetRanges` (legacy
 *   Firefox) and when `beforeinput` was not cancelled.
 *
 * ## IME dedup (I2)
 * While {@link ViewDocument.isComposing} is `true`, this observer suppresses
 * `beforeinput` events whose `inputType` is `insertCompositionText` or
 * `deleteCompositionText`. They are duplicates of the `compositionupdate`
 * that {@link CompositionObserver} already fired and double-handling them
 * causes characters to be inserted twice on Chromium / WebKit.
 *
 * @see https://www.w3.org/TR/input-events-2/
 */
export default class InputObserver extends Observer {
	private readonly _domConverter: DomConverter | null;
	private _domRoot: HTMLElement | null = null;
	private _onBeforeInput: ((event: Event) => void) | null = null;
	private _onInput: ((event: Event) => void) | null = null;
	private _onClipboardSync: ((event: Event) => void) | null = null;
	private _onCompositionEndSync: ((event: Event) => void) | null = null;

	constructor(viewDocument: ViewDocument, domConverter: DomConverter | null = null) {
		super(viewDocument);
		this._domConverter = domConverter;
		this.delegateEvents(['beforeinput', 'input', 'selectionchange']);
	}

	override observe(domRoot: HTMLElement): void {
		this._domRoot = domRoot;
		this._onBeforeInput = (event: Event) => {
			if (!this.isEnabled) return;
			if (shouldSuppressCompositionInputForDocument(this.viewDocument, event)) {
				if (event.cancelable) event.preventDefault();
				return;
			}
			if (this._isCompositionDuplicate(event)) return;
			if (isNativeInteractiveInputTarget(event.target, this._domRoot)) return;
			// Sync DOM → view → model selection *before* typing handlers run.
			// SelectionObserver defers to a microtask, which is too late: the
			// browser fires `beforeinput` synchronously and Typing would read a
			// stale model caret (e.g. offset 0 while text still exists).
			this._syncSelectionFromDom(event);
			this.fire('beforeinput', event);
		};
		this._onInput = (event: Event) => {
			if (!this.isEnabled) return;
			if (shouldSuppressCompositionInputForDocument(this.viewDocument, event)) return;
			if (this._isCompositionDuplicate(event)) return;
			if (isNativeInteractiveInputTarget(event.target, this._domRoot)) return;
			const inputEvent = event as InputEvent;
			// Gecko / legacy paths without a usable `beforeinput` need a DOM → view
			// sync before Typing's `input` fallback runs. Skip when `beforeinput`
			// already handled the keystroke (`defaultPrevented`).
			if (!inputEvent.defaultPrevented) {
				this._syncSelectionFromDom(inputEvent);
			}
			this.fire('input', event);
		};
		// Paste/cut handlers read model.selection; sync DOM → view first (capture
		// so this runs before ClipboardPipeline's bubble-phase paste listener).
		this._onClipboardSync = () => {
			if (!this.isEnabled) return;
			this._syncSelectionFromDom();
		};
		domRoot.addEventListener('beforeinput', this._onBeforeInput);
		domRoot.addEventListener('input', this._onInput);
		this._onCompositionEndSync = () => {
			if (!this.isEnabled) return;
			this._syncSelectionFromDom();
		};
		domRoot.addEventListener('paste', this._onClipboardSync, true);
		domRoot.addEventListener('cut', this._onClipboardSync, true);
		domRoot.addEventListener('compositionend', this._onCompositionEndSync, true);
		super.observe(domRoot);
	}

	stopObserving(): void {
		if (this._domRoot) {
			if (this._onBeforeInput) this._domRoot.removeEventListener('beforeinput', this._onBeforeInput);
			if (this._onInput) this._domRoot.removeEventListener('input', this._onInput);
			if (this._onClipboardSync) {
				this._domRoot.removeEventListener('paste', this._onClipboardSync, true);
				this._domRoot.removeEventListener('cut', this._onClipboardSync, true);
			}
			if (this._onCompositionEndSync) {
				this._domRoot.removeEventListener('compositionend', this._onCompositionEndSync, true);
			}
		}
		this._domRoot = null;
	}

	private _isCompositionDuplicate(event: Event): boolean {
		if (!this.viewDocument.isComposing) return false;
		const inputType = (event as InputEvent).inputType;
		return typeof inputType === 'string' && COMPOSITION_INPUT_TYPES.has(inputType);
	}

	private _syncSelectionFromDom(event?: Event): void {
		if (this.viewDocument.isComposing) return;
		if (!this._domRoot || !this._domConverter) return;

		const inputEvent = event as InputEvent | undefined;
		// Enter owns the authoritative model caret; syncing a lagging DOM/target
		// range first would rewind nested limit editables (details/admonition).
		if (inputEvent?.inputType === 'insertParagraph') return;

		const viewSelection =
			inputEvent != null
				? resolveBeforeInputViewSelection(
						this._domRoot,
						this._domConverter,
						inputEvent,
						this.viewDocument.selection.getSelection(),
					)
				: readNativeSelectionToViewSelection(this._domRoot, this._domConverter);
		if (!viewSelection) return;

		if (isInputProbesEnabled()) {
			const inputEvent = event as InputEvent | undefined;
			inputProbe('inputObserver:syncSelection', {
				phase: inputEvent ? 'beforeinput' : 'manual',
				inputType: inputEvent?.inputType ?? null,
				data: inputEvent?.data ?? null,
				viewBefore: describeViewSelection(this.viewDocument.selection.getSelection()),
				viewAfter: describeViewSelection(viewSelection),
			});
		}

		if (viewSelectionsEqual(this.viewDocument.selection.getSelection(), viewSelection)) {
			return;
		}

		this.viewDocument.selection._setSelection(viewSelection);
		if (inputEvent?.inputType === 'insertReplacementText' && !viewSelection.isCollapsed) {
			this.viewDocument._setUserInitiatedSelection(true);
		}
		this.fire('selectionchange', viewSelection);
	}
}

function viewSelectionsEqual(a: ViewSelection, b: ViewSelection): boolean {
	if (a.isBackward !== b.isBackward) return false;
	if (!a.anchor || !a.focus || !b.anchor || !b.focus) return false;
	return a.anchor.isEqual(b.anchor) && a.focus.isEqual(b.focus);
}

function isNativeInteractiveInputTarget(target: EventTarget | null, domRoot: HTMLElement | null): boolean {
	if (!domRoot || typeof Element === 'undefined') return false;
	if (!(target instanceof Element)) return false;
	const control = target.closest(NATIVE_INTERACTIVE_INPUT_SELECTOR);
	return !!control && control !== domRoot && domRoot.contains(control);
}
