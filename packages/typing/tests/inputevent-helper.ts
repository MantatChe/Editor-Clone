// SPDX-License-Identifier: MIT

/**
 * Optional collapsed/expanded DOM range for `beforeinput`.
 * Mirrors {@link InputEvent.getTargetRanges} (Input Events Level 2).
 *
 * @see https://www.w3.org/TR/input-events-2/#dom-inputevent-gettargetranges
 */
export interface InputEventTargetRange {
	readonly start: number;
	readonly end: number;
	readonly textNode?: Text;
}

export function dispatchInputEvent(
	target: HTMLElement,
	type: 'beforeinput' | 'input',
	init: {
		inputType: string;
		data?: string | null;
		targetRange?: InputEventTargetRange;
	},
): void {
	const event = new InputEvent(type, {
		inputType: init.inputType,
		data: init.data ?? null,
		bubbles: true,
		cancelable: type === 'beforeinput',
	});
	if ((event as InputEvent).inputType !== init.inputType) {
		Object.defineProperty(event, 'inputType', { value: init.inputType, configurable: true });
	}
	if (event.data !== (init.data ?? null)) {
		Object.defineProperty(event, 'data', { value: init.data ?? null, configurable: true });
	}
	if (type === 'beforeinput' && init.targetRange) {
		const text = init.targetRange.textNode ?? (target.querySelector('p')?.firstChild as Text | null);
		if (text) {
			const { start, end } = init.targetRange;
			const range = {
				collapsed: start === end,
				startContainer: text,
				startOffset: start,
				endContainer: text,
				endOffset: end,
			};
			Object.defineProperty(event, 'getTargetRanges', {
				value: () => [range],
				configurable: true,
			});
		}
	}
	target.dispatchEvent(event);
}

export function dispatchCompositionEvent(
	target: HTMLElement,
	type: 'compositionstart' | 'compositionupdate' | 'compositionend',
	data = '',
): void {
	const event = new CompositionEvent(type, { data, bubbles: true, cancelable: true });
	if (event.data !== data) {
		Object.defineProperty(event, 'data', { value: data, configurable: true });
	}
	target.dispatchEvent(event);
}
