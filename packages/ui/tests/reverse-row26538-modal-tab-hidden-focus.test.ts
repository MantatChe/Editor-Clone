// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import DialogView from '../src/dialogview.js';

describe('reverse row 26538 / tinymce#3922 modal dialog reverse tab navigation', () => {
	it('excludes controls inside hidden tab panels from the modal focus wrap targets', () => {
		const before = document.createElement('button');
		before.textContent = 'Before dialog';
		document.body.appendChild(before);
		before.focus();

		const dialog = new DialogView({ modal: true, title: 'Table properties' });
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.element!.innerHTML = `
			<button id="advanced-tab" role="tab">Advanced</button>
			<div hidden>
				<label>Cols <input id="cols-input" value="2"></label>
			</div>
		`;

		dialog.open();
		(document.getElementById('advanced-tab') as HTMLButtonElement).focus();

		const event = new KeyboardEvent('keydown', {
			key: 'Tab',
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		});
		dialog.element!.dispatchEvent(event);

		expect(document.activeElement).toBe(document.getElementById('advanced-tab'));
		expect(document.activeElement).not.toBe(document.getElementById('cols-input'));

		dialog.destroy();
		before.remove();
	});
});
