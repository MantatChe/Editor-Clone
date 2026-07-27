// SPDX-License-Identifier: MIT

/**
 * One synthetic IME event taken from a corpus fixture.
 *
 * Mirrors the W3C UI Events / Input Events specifications:
 * - `compositionstart`, `compositionupdate`, `compositionend` carry only `data`.
 * - `beforeinput`, `input` carry `data` AND `inputType`. `inputType` MUST
 *   be specified explicitly (the older corpus relied on a `startsWith('delete')`
 *   heuristic, which was wrong for `insertText` and `insertReplacementText`).
 *
 * `targetRange` (if present on a `beforeinput`/`input`) is exposed via
 * `getTargetRanges()` on the dispatched event. Note: happy-dom does not
 * implement `StaticRange`, so on jsdom-class environments we attach a
 * minimal stub object instead — see the `getTargetRanges` patch below.
 */
export interface ImeEvent {
	type: 'compositionstart' | 'compositionupdate' | 'compositionend' | 'beforeinput' | 'input';
	data?: string;
	/**
	 * Required for `beforeinput` / `input` events. Common values include
	 * `'insertText'`, `'insertCompositionText'`, `'insertReplacementText'`,
	 * `'deleteContentBackward'`, `'deleteContentForward'`,
	 * `'deleteCompositionText'`.
	 */
	inputType?: string;
	/**
	 * Optional caret-relative range to expose via `getTargetRanges()`.
	 * Offsets are in `data` units of the target text node.
	 *
	 * TODO: happy-dom lacks `StaticRange`; we attach a plain `{ start, end }`
	 * shim. Once happy-dom adds support, swap this for a real `StaticRange`.
	 */
	targetRange?: { start: number; end: number };
}

export interface ImeFixture {
	name: string;
	events: ImeEvent[];
	/**
	 * Snapshot of the model state expected after the entire `events` sequence
	 * has been processed. The corpus runner asserts a structural superset
	 * (`expectedModelJson` ⊆ actual) so fixtures can omit unrelated detail.
	 */
	expectedModelJson: unknown;
}

/**
 * Dispatch every event in the fixture against `target`. Composition events
 * always bubble (so the editable root's listener will see them). Input events
 * are bubbling and cancelable (matches Chromium / WebKit behaviour for IME).
 */
export function emitImeEvents(target: HTMLElement, fixture: ImeFixture): void {
	for (const evt of fixture.events) {
		switch (evt.type) {
			case 'compositionstart':
			case 'compositionupdate':
			case 'compositionend': {
				const e = new CompositionEvent(evt.type, {
					data: evt.data ?? '',
					bubbles: true,
					cancelable: true,
				});
				// happy-dom does not propagate `data` from the init dict to
				// the CompositionEvent instance. Force the property here so
				// listeners can read it back.
				if (e.data !== (evt.data ?? '')) {
					Object.defineProperty(e, 'data', {
						value: evt.data ?? '',
						configurable: true,
						writable: false,
					});
				}
				target.dispatchEvent(e);
				break;
			}
			case 'beforeinput':
			case 'input': {
				if (!evt.inputType) {
					throw new Error(`ime-emitter: '${evt.type}' fixture event missing required 'inputType'`);
				}
				const e = new InputEvent(evt.type, {
					inputType: evt.inputType,
					data: evt.data ?? null,
					bubbles: true,
					cancelable: evt.type === 'beforeinput',
				});
				// happy-dom: same workaround as for CompositionEvent.
				if (e.data !== (evt.data ?? null)) {
					Object.defineProperty(e, 'data', {
						value: evt.data ?? null,
						configurable: true,
						writable: false,
					});
				}
				if ((e as InputEvent).inputType !== evt.inputType) {
					Object.defineProperty(e, 'inputType', {
						value: evt.inputType,
						configurable: true,
						writable: false,
					});
				}
				if (evt.targetRange) {
					// happy-dom: patch getTargetRanges to return our shim.
					const range = evt.targetRange;
					Object.defineProperty(e, 'getTargetRanges', {
						value: () => [
							{
								startContainer: target,
								startOffset: range.start,
								endContainer: target,
								endOffset: range.end,
								collapsed: range.start === range.end,
							},
						],
					});
				}
				target.dispatchEvent(e);
				break;
			}
		}
	}
}
