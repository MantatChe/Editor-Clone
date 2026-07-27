// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import PasteFromOfficeEditing from './pastefromofficeediting.js';

/** Convenience plugin loading Office paste normalization. */
export default class PasteFromOffice extends Plugin {
	static override readonly pluginName = 'PasteFromOffice';
	static override readonly requires = [PasteFromOfficeEditing];
}
