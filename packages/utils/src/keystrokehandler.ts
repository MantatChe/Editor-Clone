// SPDX-License-Identifier: MIT

import { isImeCompositionKeyEvent, isMacOs, keystrokeFromKeyboardEvent, MODIFIER_CODES, parseKeystroke } from './keyboard.js';
import { priorities, priorityWeight, type PriorityString } from './priorities.js';

export interface KeystrokeHandlerOptions {
	readonly priority?: PriorityString;
}

interface KeystrokeBinding {
	codes: number[];
	callback: (event: KeyboardEvent, cancel: () => void) => boolean | void;
	suppressMacRemap: boolean;
	priority: number;
}

function codesEqual(a: number[], b: number[]): boolean {
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) {
		if (a[i] !== b[i]) return false;
	}
	return true;
}

/** On macOS, map pressed `Meta` codes to the registered `Ctrl` binding key. */
function macCmdToCtrlLookup(codes: number[]): number[] | null {
	if (!isMacOs()) return null;
	let remapped = false;
	const aliased = codes.map(code => {
		if (code === MODIFIER_CODES.Cmd) {
			remapped = true;
			return MODIFIER_CODES.Ctrl;
		}
		return code;
	});
	return remapped ? aliased.sort((a, b) => a - b) : null;
}

function bindingKey(codes: number[]): string {
	return codes.join(',');
}

export class KeystrokeHandler {
	private readonly _bindingsByKey = new Map<string, KeystrokeBinding[]>();

	set(
		keystroke: string,
		callback: (event: KeyboardEvent, cancel: () => void) => boolean | void,
		options?: KeystrokeHandlerOptions,
	): void {
		const suppressMacRemap = keystroke.includes('Ctrl!');
		const normalized = keystroke.replace(/Ctrl!/g, 'Ctrl');
		const codes = parseKeystroke(normalized);
		const binding: KeystrokeBinding = {
			codes,
			callback,
			suppressMacRemap,
			priority: priorityWeight(options?.priority ?? priorities.normal),
		};
		const key = bindingKey(codes);
		const list = this._bindingsByKey.get(key);
		if (!list) {
			this._bindingsByKey.set(key, [binding]);
			return;
		}
		let i = 0;
		while (i < list.length && list[i]!.priority >= binding.priority) i++;
		list.splice(i, 0, binding);
	}

	press(event: KeyboardEvent): boolean {
		if (isImeCompositionKeyEvent(event)) {
			return false;
		}

		const pressedWithRemap = keystrokeFromKeyboardEvent(event, true);
		const pressedNoRemap = keystrokeFromKeyboardEvent(event, false);
		const macCtrlLookup = macCmdToCtrlLookup(pressedWithRemap);
		const shiftedPrintableWithRemap = withoutLayoutRequiredShift(event, pressedWithRemap);
		const shiftedPrintableNoRemap = withoutLayoutRequiredShift(event, pressedNoRemap);
		const shiftedPrintableMacCtrlLookup = shiftedPrintableWithRemap
			? macCmdToCtrlLookup(shiftedPrintableWithRemap)
			: null;
		const lookupKeys = [
			bindingKey(pressedWithRemap),
			bindingKey(pressedNoRemap),
			...(macCtrlLookup ? [bindingKey(macCtrlLookup)] : []),
			...(shiftedPrintableWithRemap ? [bindingKey(shiftedPrintableWithRemap)] : []),
			...(shiftedPrintableNoRemap ? [bindingKey(shiftedPrintableNoRemap)] : []),
			...(shiftedPrintableMacCtrlLookup ? [bindingKey(shiftedPrintableMacCtrlLookup)] : []),
		];

		const seen = new Set<string>();
		for (const key of lookupKeys) {
			if (seen.has(key)) continue;
			seen.add(key);
			const bindings = this._bindingsByKey.get(key);
			if (!bindings) continue;

			for (const binding of bindings) {
				const pressed = binding.suppressMacRemap ? pressedNoRemap : pressedWithRemap;
				let matches = codesEqual(pressed, binding.codes);
				const shiftedPrintable = binding.suppressMacRemap
					? shiftedPrintableNoRemap
					: shiftedPrintableWithRemap;
				if (!matches && shiftedPrintable) {
					matches = codesEqual(shiftedPrintable, binding.codes);
				}
				if (!matches && !binding.suppressMacRemap && macCtrlLookup) {
					matches = codesEqual(macCtrlLookup, binding.codes);
				}
				if (!matches && !binding.suppressMacRemap && shiftedPrintableMacCtrlLookup) {
					matches = codesEqual(shiftedPrintableMacCtrlLookup, binding.codes);
				}
				if (!matches) continue;
				const handled = binding.callback(event, () => event.preventDefault());
				if (handled === false) continue;
				return true;
			}
		}
		return false;
	}

	destroy(): void {
		this._bindingsByKey.clear();
	}
}

/**
 * A printable number or punctuation may require Shift on the active layout.
 * Match the produced character rather than making that layout-only Shift part
 * of the public shortcut. Letters keep strict Shift semantics.
 */
function withoutLayoutRequiredShift(event: KeyboardEvent, codes: number[]): number[] | null {
	if (!event.shiftKey || event.key.length !== 1 || /^[a-z]$/iu.test(event.key)) return null;
	const withoutShift = codes.filter(code => code !== MODIFIER_CODES.Shift);
	return withoutShift.length === codes.length ? null : withoutShift;
}
