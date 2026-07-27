// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import TemplateEditing from './templateediting.js';
import TemplateUI from './templateui.js';

/** Aggregate template feature plugin. */
export default class Template extends Plugin {
	static override readonly pluginName = 'Template';
	static override readonly requires = [TemplateEditing, TemplateUI];
}
