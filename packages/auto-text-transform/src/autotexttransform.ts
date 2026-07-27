// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AutoTextTransformEditing from './autotexttransformediting.js';

/** Convenience plugin loading automatic text transformations. */
export default class AutoTextTransform extends Plugin {
	static override readonly pluginName = 'AutoTextTransform';
	static override readonly requires = [AutoTextTransformEditing];
}
