// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import AssetManagerEditing from './assetmanagerediting.js';
import AssetManagerUI from './assetmanagerui.js';

/** Full asset manager feature with editing commands and browser UI. */
export default class AssetManager extends Plugin {
	static override readonly pluginName = 'AssetManager';
	static override readonly requires = [AssetManagerEditing, AssetManagerUI];
}
