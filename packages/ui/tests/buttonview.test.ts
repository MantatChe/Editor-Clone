// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { getEnvKeystroke } from '@editor-clone/utils';
import { ButtonView } from '../src/index.js';

const BOLD_ICON =
	'<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path d="M6 4h6a3 3 0 010 6H6V4zm0 8h7a3 3 0 010 6H6v-6z"/></svg>';

describe('ButtonView', () => {
	it('renders label and icon with accessible name', () => {
		const button = new ButtonView();
		button.set({ label: 'Bold', icon: BOLD_ICON, withText: true });
		button.render();

		expect(button.element?.textContent).toContain('Bold');
		expect(button.element?.querySelector('svg')).not.toBeNull();
		expect(button.element?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
		expect(button.element?.querySelector('svg')?.getAttribute('width')).toBe('1em');
		expect(button.element?.querySelector('svg')?.getAttribute('height')).toBe('1em');
	});

	it('uses compact icon-only button styles by default', () => {
		const button = new ButtonView();
		button.set({ label: 'Bold', icon: BOLD_ICON });
		button.render();

		expect(button.element?.style.display).toBe('inline-flex');
		expect(button.element?.style.width).toBe('2rem');
		expect(button.element?.style.height).toBe('2rem');
		expect(button.element?.style.cursor).toBe('pointer');
		expect((button.element?.querySelector('.ck-button__label') as HTMLElement | null)?.style.display).toBe('none');
	});

	it('row 14880 / reference-editor#17111: enabled ButtonView exposes pointer cursor by default', () => {
		const button = new ButtonView();
		button.set({ label: 'Action' });
		button.render();

		expect(button.element?.style.cursor).toBe('pointer');
		button.set('isEnabled', false);

		return Promise.resolve().then(() => {
			expect(button.element?.style.cursor).toBe('default');
		});
	});

	it('includes the hotkey hint in the icon-only accessible name when a keystroke is configured (#19782)', () => {
		const button = new ButtonView();
		const keystroke = getEnvKeystroke('Ctrl+B');
		button.set({ label: 'Bold', icon: BOLD_ICON, tooltip: `Bold (${keystroke})`, keystroke: 'Ctrl+B' });
		button.render();

		expect(button.element?.getAttribute('data-editor-clone-tooltip')).toBe(`Bold (${keystroke})`);
		expect(button.element?.getAttribute('aria-label')).toBe(`Bold - ${keystroke}`);
		expect(button.element?.getAttribute('aria-keyshortcuts')).toBe(keystroke);
	});

	it('row 10688 / reference-editor#10687 exposes icon-only toolbar labels directly to screen readers', () => {
		const button = new ButtonView();
		button.set({ label: 'Font color', icon: BOLD_ICON });
		button.render();

		expect(button.element?.getAttribute('aria-label')).toBe('Font color');
		expect(button.element?.querySelector('.ck-button__label')?.textContent).toBe('Font color');
	});

	it('row 12286 / reference-editor#12924: buttons without labels do not expose undefined tooltips', () => {
		const button = new ButtonView();
		button.set({ label: undefined, tooltip: true });
		button.render();

		expect(button.element?.title).toBe('');
		expect(button.element?.getAttribute('data-editor-clone-tooltip')).not.toBe('undefined');
		expect(button.element?.getAttribute('aria-label')).not.toBe('undefined');
	});

	it('row 12306 / reference-editor#12953: showing a toolbar tooltip suppresses parent native titles', () => {
		const parent = document.createElement('div');
		parent.title = 'Parent tooltip';
		const button = new ButtonView();
		button.set({ label: 'Bold', icon: BOLD_ICON, tooltip: 'Bold' });
		button.render();
		document.body.appendChild(parent);
		parent.appendChild(button.element!);

		button.element!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));

		expect(parent.hasAttribute('title')).toBe(false);
		expect(parent.dataset.editorCloneSuppressedTitle).toBe('Parent tooltip');

		button.element!.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));

		expect(parent.getAttribute('title')).toBe('Parent tooltip');
		expect(parent.dataset.editorCloneSuppressedTitle).toBeUndefined();
		parent.remove();
	});

	it('row 10702 / reference-editor#10715 does not submit enclosing forms when clicked', () => {
		const form = document.createElement('form');
		const button = new ButtonView();
		const submitSpy = vi.fn((event: SubmitEvent) => event.preventDefault());
		form.addEventListener('submit', submitSpy);
		document.body.appendChild(form);
		try {
			button.set({ label: 'Toolbar action' });
			button.render();
			form.appendChild(button.element!);

			expect(button.element?.getAttribute('type')).toBe('button');
			button.element?.click();
			expect(submitSpy).not.toHaveBeenCalled();
		} finally {
			form.remove();
		}
	});

	it('row 5806 marks toggle-on state with a high-contrast non-color cue', async () => {
		const button = new ButtonView();
		button.set({ label: 'Bold', icon: BOLD_ICON, isToggleable: true, isOn: true });
		button.render();

		expect(button.element?.getAttribute('aria-pressed')).toBe('true');
		expect(button.element?.style.getPropertyValue('background')).toBe('#d7e9ff');
		expect(button.element?.style.getPropertyValue('border')).toContain('#1e5eff');
		expect(button.element?.style.getPropertyValue('border')).toContain('2px');
		expect(button.element?.style.getPropertyValue('box-shadow')).toContain('inset');

		button.set('isOn', false);
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(button.element?.style.getPropertyValue('border')).toContain('#ccced1');
		expect(button.element?.style.getPropertyValue('box-shadow')).toBe('none');
	});

	it('row 13480 / reference-editor#14823: toggle buttons expose aria-pressed, never aria-checked', async () => {
		const button = new ButtonView();
		button.set({ label: 'Show blocks', isToggleable: true, isOn: true });
		button.render();

		expect(button.element?.getAttribute('aria-pressed')).toBe('true');
		expect(button.element?.hasAttribute('aria-checked')).toBe(false);

		button.set('isOn', false);
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(button.element?.getAttribute('aria-pressed')).toBe('false');
		expect(button.element?.hasAttribute('aria-checked')).toBe(false);
	});

	it('row 14593 / reference-editor#16611: explicit checkable roles expose toggle state without isToggleable', async () => {
		const checkbox = new ButtonView();
		checkbox.set({ label: 'Track changes option', role: 'checkbox', isOn: false });
		checkbox.render();

		expect(checkbox.element?.getAttribute('aria-checked')).toBe('false');
		expect(checkbox.element?.hasAttribute('aria-pressed')).toBe(false);

		checkbox.set('isOn', true);
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(checkbox.element?.getAttribute('aria-checked')).toBe('true');
		expect(checkbox.element?.hasAttribute('aria-pressed')).toBe(false);

		const button = new ButtonView();
		button.set({ label: 'Toggle panel', role: 'button', isOn: false });
		button.render();

		expect(button.element?.getAttribute('aria-pressed')).toBe('false');
		expect(button.element?.hasAttribute('aria-checked')).toBe(false);
	});

	it('row 14501 / reference-editor#16456: disabled toggle buttons are not visually styled as active', async () => {
		const button = new ButtonView();
		button.set({ label: 'Bold', isToggleable: true, isOn: true, isEnabled: false });
		button.render();

		expect(button.element?.getAttribute('aria-pressed')).toBe('true');
		expect(button.element?.getAttribute('aria-disabled')).toBe('true');
		expect(button.element?.classList.contains('ck-button--on')).toBe(false);
		expect(button.element?.style.getPropertyValue('background')).toBe('#fff');
		expect(button.element?.style.getPropertyValue('border')).toContain('1px');
		expect(button.element?.style.getPropertyValue('box-shadow')).toBe('none');

		button.set('isEnabled', true);
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(button.element?.classList.contains('ck-button--on')).toBe(true);
		expect(button.element?.style.getPropertyValue('background')).toBe('#d7e9ff');
		expect(button.element?.style.getPropertyValue('border')).toContain('2px');
	});

	it('fires execute on click when enabled', () => {
		const button = new ButtonView();
		button.set({ label: 'Run', isEnabled: true });
		button.render();

		const handler = vi.fn();
		button.on('execute', handler);
		button.element?.click();

		expect(handler).toHaveBeenCalledTimes(1);
	});

	it('row 13717 / reference-editor#15180: toolbar button mousedown preserves editable focus before execute', () => {
		const editable = document.createElement('div');
		editable.tabIndex = 0;
		document.body.appendChild(editable);
		const button = new ButtonView();
		button.set({ label: 'Bold', icon: BOLD_ICON });
		button.render();
		document.body.appendChild(button.element!);
		editable.focus();

		const mouseDown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		button.element!.dispatchEvent(mouseDown);

		expect(mouseDown.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(editable);
		button.destroy();
		editable.remove();
	});

	it('does not fire execute when disabled', () => {
		const button = new ButtonView();
		button.set({ label: 'Run', isEnabled: false });
		button.render();

		const handler = vi.fn();
		button.on('execute', handler);
		button.element?.click();

		expect(handler).not.toHaveBeenCalled();
		expect(button.element?.getAttribute('aria-disabled')).toBe('true');
		expect((button.element as HTMLButtonElement | null)?.disabled).toBe(true);
		expect(button.element?.getAttribute('tabindex')).toBe('-1');
	});

	it('row 12439 / reference-editor#13133: disabled buttons are not focusable and re-enable cleanly', async () => {
		const button = new ButtonView();
		button.set({ label: 'Undo', isEnabled: false });
		button.render();
		document.body.appendChild(button.element!);

		button.element!.focus();

		expect(document.activeElement).not.toBe(button.element);
		expect((button.element as HTMLButtonElement).disabled).toBe(true);

		button.set('isEnabled', true);
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect((button.element as HTMLButtonElement).disabled).toBe(false);
		expect(button.element?.hasAttribute('aria-disabled')).toBe(false);
		expect(button.element?.hasAttribute('tabindex')).toBe(false);
		button.element!.remove();
	});
});
