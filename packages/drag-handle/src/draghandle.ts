// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import DragHandleEditing from './draghandleediting.js';
import { DRAG_HANDLE_PLUGIN } from './constants.js';

/** Convenience plugin for the P18 block drag-handle affordance. */
export default class DragHandle extends Plugin {
	static override readonly pluginName = DRAG_HANDLE_PLUGIN;
	static override readonly requires = [DragHandleEditing];
}
