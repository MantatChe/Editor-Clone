// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ImageEditing from '../imageediting.js';
import OptimizeImageCommand from './imageoptimizercommand.js';
import { ImageOptimizerManager } from './imageoptimizermanager.js';

/** Registers image optimizer config and optimizeImage command. */
export default class ImageOptimizerEditing extends Plugin {
	static override readonly pluginName = 'ImageOptimizerEditing';
	static override readonly requires = [ImageEditing];

	private _manager: ImageOptimizerManager | null = null;

	override init(): void {
		const editor = this.editor;
		editor.config.define({
			image: {
				optimizer: {
					adapter: null,
				},
			},
		});
		this._manager = new ImageOptimizerManager(editor);
		editor.addCommand('optimizeImage', new OptimizeImageCommand(this._manager));
	}

	getManager(): ImageOptimizerManager | null {
		return this._manager;
	}
}
