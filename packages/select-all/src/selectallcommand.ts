// SPDX-License-Identifier: MIT

import { Command } from '@editor-clone/core';
import { model } from '@editor-clone/engine';

/**
 * Selects the entire editable root content.
 */
export default class SelectAllCommand extends Command {
	override get affectsData(): boolean {
		return false;
	}

	override execute(): void {
		const editor = this.editor;
		if (!editor) return;

		editor.model.change(writer => {
			const root = editor.model.getRoot('main');
			if (!root || !hasSelectableContent(root, editor.model.schema)) return;
			const range = writer.createRangeIn(root);
			writer.setSelection(range);
		});
	}

	protected _checkEnabled(): boolean {
		const editor = this.editor;
		if (!editor) return false;
		const root = editor.model.getRoot('main');
		return Boolean(root && hasSelectableContent(root, editor.model.schema));
	}
}

function hasSelectableContent(parent: model.Element | model.DocumentFragment, schema: model.Schema): boolean {
	for (const child of parent.getChildren()) {
		if (child instanceof model.Text) {
			if (child.data.length > 0) return true;
			continue;
		}

		if (!(child instanceof model.Element)) continue;
		if (schema.isObject(child)) return true;
		if (hasSelectableContent(child, schema)) return true;
	}

	return false;
}
