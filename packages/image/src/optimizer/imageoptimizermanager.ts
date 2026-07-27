// SPDX-License-Identifier: MIT

import type { Editor } from '@editor-clone/core';
import { IMAGE_SRC } from '../constants.js';
import { normalizeImageSource } from '../imageutils.js';
import { findSelectedBlockImageForOptimizer, invokeImageOptimizerAction } from './imageoptimizerutils.js';
import type { ImageOptimizerAction, ImageOptimizerContext, ImageOptimizerFactory } from './imageoptimizertypes.js';

/** Resolves configured image optimizer hooks for the selected block image. */
export class ImageOptimizerManager {
	constructor(private readonly _editor: Editor) {}

	hasAdapter(): boolean {
		return typeof this._getFactory() === 'function';
	}

	async optimize(action: ImageOptimizerAction): Promise<boolean> {
		const factory = this._getFactory();
		if (!factory) return false;

		const image = findSelectedBlockImageForOptimizer(this._editor.model);
		if (!image) return false;

		const src = image.getAttribute(IMAGE_SRC);
		if (typeof src !== 'string' || !src) return false;

		const context: ImageOptimizerContext = { editor: this._editor, image, src };
		const optimizer = await Promise.resolve(factory(context));
		const result = await Promise.resolve(invokeImageOptimizerAction(optimizer, action, context));
		const nextSrc = result && typeof result.src === 'string' ? normalizeImageSource(result.src) : null;
		if (!nextSrc || nextSrc === src) return false;

		this._editor.model.change(writer => {
			writer.setAttribute(IMAGE_SRC, nextSrc, image);
			writer.setSelection(writer.createRangeOn(image));
		});
		return true;
	}

	private _getFactory(): ImageOptimizerFactory | null {
		const value = this._editor.config.get('image.optimizer.adapter');
		return typeof value === 'function' ? (value as ImageOptimizerFactory) : null;
	}
}
