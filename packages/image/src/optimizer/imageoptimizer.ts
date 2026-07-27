// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import ImageOptimizerEditing from './imageoptimizerediting.js';
import ImageOptimizerUI from './imageoptimizerui.js';

/** Convenience plugin loading image optimizer hooks and toolbar balloon. */
export default class ImageOptimizer extends Plugin {
	static override readonly pluginName = 'ImageOptimizer';
	static override readonly requires = [ImageOptimizerEditing, ImageOptimizerUI];
}
