// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse exact repro row 29836: layout-independent Alt+0 help', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	async function createEditor(): Promise<ClassicEditor> {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			initialData: '<p>Bonjour</p>',
		});
		return editor;
	}

	function key(key: string, options: KeyboardEventInit = {}): KeyboardEvent {
		return new KeyboardEvent('keydown', {
			key,
			bubbles: true,
			cancelable: true,
			...options,
		});
	}

	it('opens keyboard help for the character 0 on QWERTY and shifted AZERTY layouts', async () => {
		const instance = await createEditor();

		const qwerty = key('0', { code: 'Digit0', altKey: true });
		expect(instance.keystrokes.press(qwerty)).toBe(true);
		expect(qwerty.defaultPrevented).toBe(true);
		expect(instance.ui.accessibilityHelpElement?.hidden).toBe(false);

		instance.ui.closeAccessibilityHelp();
		const azerty = key('0', { code: 'Digit0', altKey: true, shiftKey: true });
		expect(instance.keystrokes.press(azerty)).toBe(true);
		expect(azerty.defaultPrevented).toBe(true);
		expect(instance.ui.accessibilityHelpElement?.hidden).toBe(false);
	});

	it('does not use the physical Digit0 code when that key produces à', async () => {
		const instance = await createEditor();
		const unshiftedAzerty = key('à', { code: 'Digit0', altKey: true });

		expect(instance.keystrokes.press(unshiftedAzerty)).toBe(false);
		expect(unshiftedAzerty.defaultPrevented).toBe(false);
		expect(instance.ui.accessibilityHelpElement).toBeNull();
	});

	it('renders an accessible modal shortcut reference and restores editable focus', async () => {
		const instance = await createEditor();
		const editable = instance.ui.view.editableView.element!;
		editable.focus();

		instance.ui.openAccessibilityHelp();
		const dialog = instance.ui.accessibilityHelpElement!;
		expect(dialog.getAttribute('role')).toBe('dialog');
		expect(dialog.getAttribute('aria-modal')).toBe('true');
		expect(dialog.getAttribute('aria-label')).toBe('Keyboard shortcuts');
		expect(dialog.textContent).toContain('Alt+0');
		expect(dialog.textContent).toContain('Alt+F10');
		expect(dialog.querySelector('button')?.textContent).toBe('Close');

		dialog.querySelector<HTMLButtonElement>('button')!.click();
		expect(dialog.hidden).toBe(true);
		expect(document.activeElement).toBe(editable);
	});
});
