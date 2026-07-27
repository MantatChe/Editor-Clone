// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { getEditorUI } from '@editor-clone/paragraph';
import ImageOptimizerDialogView, { type ImageOptimizerDialogExecuteValue } from './imageoptimizerdialogview.js';
import ImageOptimizerEditing from './imageoptimizerediting.js';

/** Registers the image optimizer toolbar balloon. */
export default class ImageOptimizerUI extends Plugin {
	static override readonly pluginName = 'ImageOptimizerUI';
	static override readonly requires = [ImageOptimizerEditing];

	override init(): void {
		const editor = this.editor;
		const ui = getEditorUI(editor);
		const command = editor.commands.get('optimizeImage');
		if (!ui || !command) return;

		ui.componentFactory.add('imageOptimizer', locale => {
			const dialog = new ImageOptimizerDialogView(locale);
			dialog.bind('isEnabled').to(command, 'isEnabled');
			dialog.on('execute', (_info, value) => {
				if (editor.editing.view.isComposing) return;
				const payload = value as ImageOptimizerDialogExecuteValue;
				editor.execute('optimizeImage', { action: payload.action });
			});
			return dialog;
		});
	}
}
