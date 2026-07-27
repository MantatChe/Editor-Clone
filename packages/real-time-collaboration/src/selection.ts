// SPDX-License-Identifier: MIT

import { model } from '@editor-clone/engine';
import type { AwarenessLocalUpdate, AwarenessSelection } from '@editor-clone/collaboration-core';

export function selectionToAwarenessUpdate(document: model.Document): AwarenessLocalUpdate {
	const ranges = [...document.selection.getRanges()];
	const focus = document.selection.focus ?? document.selection.getLastPosition();
	const selection: AwarenessSelection | null = ranges.length
		? {
				ranges: ranges.map(range => model.operation.rangeToJSON(range)),
				isBackward: document.selection.isBackward,
			}
		: null;
	return {
		cursor: focus ? model.operation.positionToJSON(focus) : null,
		selection,
	};
}
