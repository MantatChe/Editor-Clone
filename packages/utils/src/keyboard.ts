// SPDX-License-Identifier: MIT

const MODIFIER_CODES = {
	Alt: 0x12_00_00,
	Ctrl: 0x11_00_00,
	Shift: 0x10_00_00,
	Cmd: 0x10_00_11,
} as const;

const KEY_NAME_TO_CODE: Record<string, number> = {
	...MODIFIER_CODES,
	ArrowLeft: 0x25,
	ArrowUp: 0x26,
	ArrowRight: 0x27,
	ArrowDown: 0x28,
	Backspace: 0x08,
	Tab: 0x09,
	Enter: 0x0d,
	Escape: 0x1b,
	Space: 0x20,
	Delete: 0x2e,
	F1: 0x70,
	F2: 0x71,
	F3: 0x72,
	F4: 0x73,
	F5: 0x74,
	F6: 0x75,
	F7: 0x76,
	F8: 0x77,
	F9: 0x78,
	F10: 0x79,
	F11: 0x7a,
	F12: 0x7b,
};

const ARROW_KEY_ALIASES: Record<string, string> = {
	arrowleft: 'ArrowLeft',
	left: 'ArrowLeft',
	arrowup: 'ArrowUp',
	up: 'ArrowUp',
	arrowright: 'ArrowRight',
	right: 'ArrowRight',
	arrowdown: 'ArrowDown',
	down: 'ArrowDown',
};

const KEY_NAME_GLYPHS: Record<string, string> = {
	ArrowLeft: '←',
	ArrowUp: '↑',
	ArrowRight: '→',
	ArrowDown: '↓',
};

function isMacOs(): boolean {
	if (typeof navigator === 'undefined') return false;
	const nav = navigator as Navigator & { readonly maxTouchPoints?: number; readonly userAgent?: string };
	const platform = nav.platform ?? '';
	const userAgent = nav.userAgent ?? '';

	if (/Mac|iPhone|iPad|iPod/.test(platform)) return true;
	if (/iPhone|iPad|iPod|CPU (?:iPhone )?OS/i.test(userAgent)) return true;
	return platform === 'MacIntel' && Number(nav.maxTouchPoints ?? 0) > 1;
}

function normalizePart(part: string): string {
	const trimmed = part.trim();
	if (trimmed === 'Ctrl!' || trimmed === 'Control!') return 'Ctrl!';
	if (trimmed === 'Ctrl' || trimmed === 'Control') return 'Ctrl';
	if (trimmed === 'Cmd' || trimmed === 'Meta' || trimmed === 'Command') return 'Cmd';
	if (trimmed === 'Alt' || trimmed === 'Option') return 'Alt';
	if (trimmed === 'Shift') return 'Shift';
	const arrow = ARROW_KEY_ALIASES[trimmed.toLowerCase()];
	if (arrow) return arrow;
	return trimmed.length === 1 ? trimmed.toUpperCase() : trimmed;
}

function partToCode(part: string): number {
	if (part in KEY_NAME_TO_CODE) return KEY_NAME_TO_CODE[part]!;
	if (part.length === 1) return part.toUpperCase().charCodeAt(0);
	const upper = part.toUpperCase();
	if (upper in KEY_NAME_TO_CODE) return KEY_NAME_TO_CODE[upper]!;
	return part.charCodeAt(0);
}

export function parseKeystroke(keystroke: string): number[] {
	const parts = keystroke.split('+').map(normalizePart);
	const codes = parts.map(partToCode);
	codes.sort((a, b) => a - b);
	return codes;
}

export function getEnvKeystroke(keystroke: string): string {
	const mac = isMacOs();
	return keystroke
		.split('+')
		.map(part => {
			const normalized = normalizePart(part);
			if (normalized === 'Ctrl!') return 'Ctrl';
			if (normalized === 'Ctrl') return mac ? 'Cmd' : 'Ctrl';
			return KEY_NAME_GLYPHS[normalized] ?? normalized;
		})
		.join('+');
}

export function keystrokeFromKeyboardEvent(event: KeyboardEvent, useMacMapping: boolean): number[] {
	const codes: number[] = [];
	if (event.altKey) codes.push(MODIFIER_CODES.Alt);
	if (event.shiftKey) codes.push(MODIFIER_CODES.Shift);

	const mac = useMacMapping && isMacOs();
	if (mac) {
		if (event.metaKey) codes.push(MODIFIER_CODES.Cmd);
		if (event.ctrlKey) codes.push(MODIFIER_CODES.Ctrl);
	} else {
		if (event.ctrlKey) codes.push(MODIFIER_CODES.Ctrl);
		if (event.metaKey) codes.push(MODIFIER_CODES.Cmd);
	}

	const keyCode = readShortcutKeyCode(event);
	if (keyCode !== null) {
		codes.push(keyCode);
	} else if (event.key && event.key.length === 1) {
		codes.push(event.key.toUpperCase().charCodeAt(0));
	} else if (event.key && event.key in KEY_NAME_TO_CODE) {
		codes.push(KEY_NAME_TO_CODE[event.key]!);
	} else {
		codes.push(readLegacyKeyCode(event));
	}
	codes.sort((a, b) => a - b);
	return codes;
}

function readShortcutKeyCode(event: KeyboardEvent): number | null {
	if (!event.ctrlKey && !event.metaKey && !event.altKey) return null;
	const code = event.code ?? '';
	const match = /^Key([A-Z])$/.exec(code);
	if (!match) return null;
	return match[1]!.charCodeAt(0);
}

export function isImeCompositionKeyEvent(event: KeyboardEvent): boolean {
	if (event.isComposing) return true;
	if (event.key === 'Process' || event.code === 'Process') return true;
	return readLegacyKeyCode(event) === 229;
}

function readLegacyKeyCode(event: KeyboardEvent): number {
	const legacy = event as KeyboardEvent & { readonly keyCode?: number; readonly which?: number };
	return legacy.keyCode || legacy.which || 0;
}

export { isMacOs, MODIFIER_CODES };
