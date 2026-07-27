// SPDX-License-Identifier: MIT

import type { Locale } from '@editor-clone/utils';
import ButtonView from './buttonview.js';

/**
 * Toggle button for toolbar commands.
 *
 * Command-bound toggles should keep `optimisticToggle` `false` (default)
 * so `isOn` / `aria-pressed` track the bound command `value` after
 * `command.refresh()` — never optimistically ahead of `execute`.
 *
 * @see https://www.w3.org/WAI/ARIA/apg/patterns/button/
 */
export default class ToggleButtonView extends ButtonView {
	constructor(locale?: Locale) {
		super(locale);
		this.set({
			isToggleable: true,
			/**
			 * When `false`, click only fires `execute`; `isOn` updates from
			 * external bindings (e.g. `button.bind('isOn').to(command, 'value')`).
			 */
			optimisticToggle: false,
		});
	}

	protected override onClick(event: Event): void {
		if (!this.get('isEnabled')) {
			event.preventDefault();
			event.stopPropagation();
			return;
		}
		if (this.get('optimisticToggle')) {
			this.set('isOn', !this.get('isOn'));
		}
		this.fire('execute');
	}
}
