// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import type { AiTranslateScope, AiTranslateSourceSegment } from './types.js';

export interface AiTranslateTextSegment extends AiTranslateSourceSegment {
	readonly range: model.Range;
	readonly attributes: readonly (readonly [string, unknown])[];
}

export function collectAiTranslateTextSegments(
	editor: Editor,
	options: { readonly scope: AiTranslateScope; readonly maxSegments: number },
): readonly AiTranslateTextSegment[] {
	const ranges = resolveScopeRanges(editor, options.scope);
	const segments: AiTranslateTextSegment[] = [];
	for (const range of ranges) {
		for (const item of range.getWalker()) {
			if (item.type !== 'text' || !item.item.data.trim()) continue;
			segments.push({
				id: `ai-translate-segment-${segments.length + 1}`,
				text: item.item.data,
				range: new model.Range(item.previousPosition, item.nextPosition),
				attributes: [...item.item.getAttributes()],
			});
			if (segments.length >= options.maxSegments) return segments;
		}
	}
	return segments;
}

function resolveScopeRanges(editor: Editor, scope: AiTranslateScope): model.Range[] {
	if (scope === 'selection') {
		return [...editor.model.selection.getRanges()].filter(range => !range.isCollapsed);
	}
	const root = editor.model.getRoot('main');
	return root ? [model.Range.createIn(root)] : [];
}
