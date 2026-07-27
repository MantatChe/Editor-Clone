// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';

export function getRangeText(range: model.Range): string {
	let out = '';
	for (const step of range.getWalker()) {
		if (step.type === 'text') out += step.item.data;
		else if (step.type === 'elementEnd' && step.item.name === 'paragraph') out += '\n';
	}
	return out.replace(/\n$/u, '');
}

export function getSelectionText(selection: model.Selection): string {
	return [...selection.getRanges()].map(getRangeText).join('\n');
}

export function rangePath(range: model.Range): { readonly start: readonly number[]; readonly end: readonly number[] } {
	return { start: range.start.path, end: range.end.path };
}
