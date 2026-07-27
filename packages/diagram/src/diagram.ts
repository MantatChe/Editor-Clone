// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import DiagramEditing from './diagramediting.js';
import DiagramUI from './diagramui.js';

/** Convenience plugin enabling diagram editing and toolbar UI. */
export default class Diagram extends Plugin {
	static override readonly pluginName = 'Diagram';
	static override readonly requires = [DiagramEditing, DiagramUI];
}
