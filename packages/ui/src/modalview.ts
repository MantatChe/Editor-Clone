// SPDX-License-Identifier: MIT

import DialogView, { type DialogViewOptions } from './dialogview.js';

export default class ModalView extends DialogView {
	constructor(options: Omit<DialogViewOptions, 'modal'> = {}) {
		super({ ...options, modal: true });
	}
}
