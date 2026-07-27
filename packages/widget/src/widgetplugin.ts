// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import WidgetEditing from './widgetediting.js';
import WidgetToolbarRepository from './widgettoolbarrepository.js';
import WidgetResize from './widgetresize.js';

/** Convenience plugin for generic widget affordances. */
export default class Widget extends Plugin {
	static override readonly pluginName = 'Widget';
	static override readonly requires = [WidgetEditing, WidgetToolbarRepository, WidgetResize];
}
