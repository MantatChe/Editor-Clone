// SPDX-License-Identifier: MIT

import type { AiQuickActionDiffPart } from './types.js';

/** Character-level LCS diff for compact inline preview. */
export function diffText(original: string, replacement: string): readonly AiQuickActionDiffPart[] {
	if (original === replacement) return original ? [{ kind: 'equal', text: original }] : [];
	const a = [...original];
	const b = [...replacement];
	const rows = a.length + 1;
	const cols = b.length + 1;
	const table = Array.from({ length: rows }, () => new Uint16Array(cols));
	for (let i = a.length - 1; i >= 0; i--) {
		for (let j = b.length - 1; j >= 0; j--) {
			table[i]![j] = a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
		}
	}
	const parts: AiQuickActionDiffPart[] = [];
	let i = 0;
	let j = 0;
	while (i < a.length && j < b.length) {
		if (a[i] === b[j]) {
			pushPart(parts, 'equal', a[i]!);
			i++;
			j++;
		} else if (table[i + 1]![j]! >= table[i]![j + 1]!) {
			pushPart(parts, 'delete', a[i++]!);
		} else {
			pushPart(parts, 'insert', b[j++]!);
		}
	}
	while (i < a.length) pushPart(parts, 'delete', a[i++]!);
	while (j < b.length) pushPart(parts, 'insert', b[j++]!);
	return parts;
}

function pushPart(parts: AiQuickActionDiffPart[], kind: AiQuickActionDiffPart['kind'], text: string): void {
	const previous = parts[parts.length - 1];
	if (previous?.kind === kind) {
		parts[parts.length - 1] = { kind, text: previous.text + text };
		return;
	}
	parts.push({ kind, text });
}
