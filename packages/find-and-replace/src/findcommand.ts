// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import type FindAndReplaceEditing from './findandreplaceediting.js';
import type { FindOptions } from './findutils.js';

export interface FindCommandValue {
	readonly query: string;
	readonly matchCase: boolean;
	readonly wholeWord: boolean;
	readonly useRegex: boolean;
	readonly matchCount: number;
	readonly activeIndex: number;
}

export interface FindCommandPayload extends FindOptions {
	readonly direction?: 'next' | 'previous';
}

/** Finds text matches and materializes `findResult:N` editing markers. */
export default class FindCommand extends Command {
	override get affectsData(): boolean {
		return false;
	}

	override execute(payload: FindCommandPayload = { query: '' }): FindCommandValue | undefined {
		const editor = this.editor;
		if (!editor) return;

		const editing = editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing;
		if (payload.direction) {
			return editing.cycleActiveMatch(payload.direction);
		}

		return editing.find(payload);
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const root = editor.model.getRoot('main');
		return Boolean(root && !root.isEmpty);
	}

	protected _getValue(): FindCommandValue {
		const editor = this.editor;
		if (!editor) {
			return {
				query: '',
				matchCase: false,
				wholeWord: false,
				useRegex: false,
				matchCount: 0,
				activeIndex: -1,
			};
		}

		const editing = editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing;
		return editing.getState();
	}
}
