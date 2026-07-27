// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import WidgetKeystrokes from './widgetkeystrokes.js';
import WidgetTypeAround from './widgettypearound.js';

/** Baseline widget editing package: type-around affordances and object keystrokes. */
export default class WidgetEditing extends Plugin {
	static override readonly pluginName = 'WidgetEditing';
	static override readonly requires = [WidgetTypeAround, WidgetKeystrokes];
}
