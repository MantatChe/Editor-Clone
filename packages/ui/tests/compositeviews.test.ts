// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import {
	BalloonPanelView,
	DialogView,
	DropdownView,
	ListView,
	ModalView,
	TooltipManager,
	applyThemeTo,
} from '../src/index.js';

describe('UI composite primitives', () => {
	it('DropdownView/ListView/ListItemView execute selected values and support keyboard focus', () => {
		const dropdown = new DropdownView(undefined, [
			{ label: 'Paragraph', value: 'paragraph' },
			{ label: 'Heading', value: 'heading2' },
		]);
		const execute = vi.fn();
		dropdown.on('execute', (_info, value) => execute(value));
		dropdown.render();
		document.body.appendChild(dropdown.element!);

		dropdown.open();
		expect(dropdown.isOpen).toBe(true);
		dropdown.listView.items[1]!.element!.click();

		expect(execute).toHaveBeenCalledWith('heading2');
		expect(dropdown.isOpen).toBe(false);
		dropdown.destroy();
	});

	it('row 14659 / reference-editor#16712: dropdown list items render their labels for custom lists', () => {
		const dropdown = new DropdownView(undefined, [
			{ label: 'Translate', value: 'translate' },
			{ label: 'Summarize', value: 'summarize' },
		]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);

		dropdown.open();

		expect(dropdown.buttonView.element?.textContent).toContain('Dropdown');
		expect(dropdown.listView.items.map(item => item.element?.textContent?.trim())).toEqual([
			'Translate',
			'Summarize',
		]);
		expect(document.body.querySelector('.ck-dropdown__panel')?.textContent).toContain('Translate');
		dropdown.destroy();
	});

	it('row 11315 / reference-editor#11568: DropdownView closes on Escape and returns focus to the button', () => {
		const dropdown = new DropdownView(undefined, [{ label: 'Paragraph', value: 'paragraph' }]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		dropdown.open();

		expect(dropdown.isOpen).toBe(true);
		dropdown.listView.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

		expect(dropdown.isOpen).toBe(false);
		expect(document.activeElement).toBe(dropdown.buttonView.element);
		dropdown.destroy();
	});

	it('row 11811 / reference-editor#12258: DropdownView button exposes aria-expanded semantics', () => {
		const dropdown = new DropdownView(undefined, [{ label: 'Paragraph', value: 'paragraph' }]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);

		expect(dropdown.buttonView.element?.getAttribute('aria-haspopup')).toBe('listbox');
		expect(dropdown.buttonView.element?.getAttribute('aria-expanded')).toBe('false');
		dropdown.open();
		expect(dropdown.buttonView.element?.getAttribute('aria-expanded')).toBe('true');
		dropdown.close();
		expect(dropdown.buttonView.element?.getAttribute('aria-expanded')).toBe('false');
		dropdown.destroy();
	});

	it('row 11976 / reference-editor#12492: TooltipManager hides an active tooltip on Escape', () => {
		const manager = new TooltipManager();
		const button = document.createElement('button');
		button.setAttribute('aria-label', 'Edit link');
		document.body.appendChild(button);

		const tooltip = manager.attach(button, true)!;
		button.dispatchEvent(new FocusEvent('focus'));
		expect(tooltip.hidden).toBe(false);
		expect(button.getAttribute('aria-describedby')).toBe(tooltip.id);

		button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

		expect(tooltip.hidden).toBe(true);
		expect(button.hasAttribute('aria-describedby')).toBe(false);
		manager.detach(button);
		button.remove();
	});

	it('row 12067 / reference-editor#12602: detaching one tooltip host does not disable another host', () => {
		const manager = new TooltipManager();
		const first = document.createElement('button');
		const second = document.createElement('button');
		first.setAttribute('aria-label', 'First editor button');
		second.setAttribute('aria-label', 'Second editor button');
		document.body.append(first, second);

		const firstTooltip = manager.attach(first, true)!;
		const secondTooltip = manager.attach(second, true)!;
		first.dispatchEvent(new FocusEvent('focus'));
		expect(firstTooltip.hidden).toBe(false);

		manager.detach(first);
		second.dispatchEvent(new FocusEvent('focus'));

		expect(secondTooltip.hidden).toBe(false);
		expect(second.getAttribute('aria-describedby')).toBe(secondTooltip.id);
		manager.detach(second);
		first.remove();
		second.remove();
	});

	it('row 12519 / reference-editor#13257: tooltip hover/focus handlers do not throw caught exceptions', () => {
		const manager = new TooltipManager();
		const host = document.createElement('button');
		const child = document.createElement('span');
		host.setAttribute('aria-label', 'Debug-safe tooltip');
		host.appendChild(child);
		document.body.appendChild(host);

		const tooltip = manager.attach(host, true)!;

		expect(() => host.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }))).not.toThrow();
		expect(() => child.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))).not.toThrow();
		expect(tooltip.hidden).toBe(false);
		manager.detach(host);
		host.remove();
	});

	it('row 11527 / reference-editor#11838: DropdownView places focus on the first enabled item when opened', () => {
		const dropdown = new DropdownView(undefined, [
			{ label: 'Disabled', value: 'disabled', isEnabled: false },
			{ label: 'Paragraph', value: 'paragraph' },
		]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);

		dropdown.buttonView.focus();
		dropdown.open();

		expect(dropdown.isOpen).toBe(true);
		expect(document.activeElement).toBe(dropdown.listView.items[1]!.element);
		dropdown.destroy();
	});

	it('row 13698 / reference-editor#15152: DropdownView panel is portaled to body so overflow-hidden editors do not clip it', () => {
		const host = document.createElement('div');
		host.style.overflow = 'hidden';
		document.body.appendChild(host);
		const dropdown = new DropdownView(undefined, [{ label: 'Paragraph', value: 'paragraph' }]);
		dropdown.render();
		host.appendChild(dropdown.element!);

		dropdown.open();
		const panel = document.body.querySelector<HTMLElement>('.ck-dropdown__panel')!;

		expect(panel.parentElement).toBe(document.body);
		expect(panel.style.position).toBe('fixed');
		expect(host.contains(panel)).toBe(false);
		dropdown.destroy();
		host.remove();
	});

	it('rows 14823/14828 / reference-editor#17002/#17009: dropdown panels close when their scrollable limiter scrolls', () => {
		const host = document.createElement('div');
		Object.assign(host.style, { maxHeight: '300px', maxWidth: '400px', overflow: 'auto' });
		document.body.appendChild(host);
		const dropdown = new DropdownView(undefined, [{ label: 'Paragraph', value: 'paragraph' }]);
		dropdown.render();
		host.appendChild(dropdown.element!);

		dropdown.open();
		expect(dropdown.isOpen).toBe(true);

		host.dispatchEvent(new Event('scroll', { bubbles: false }));

		expect(dropdown.isOpen).toBe(false);
		dropdown.destroy();
		host.remove();
	});

	it('row 14561 / reference-editor#16551: DropdownView flips into the visible viewport instead of being cropped', () => {
		const dropdown = new DropdownView(undefined, [
			{ label: 'Article category', value: 'category' },
			{ label: 'Document title', value: 'title' },
		]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		const panel = document.body.querySelector<HTMLElement>('.ck-dropdown__panel')!;
		const originalHeight = Object.getOwnPropertyDescriptor(document.documentElement, 'clientHeight');
		const originalWidth = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth');
		Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: 600 });
		Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 800 });
		Object.defineProperty(dropdown.buttonView.element!, 'getBoundingClientRect', {
			configurable: true,
			value: () => new DOMRect(120, 560, 180, 30),
		});
		Object.defineProperty(panel, 'offsetHeight', { configurable: true, value: 180 });
		Object.defineProperty(panel, 'offsetWidth', { configurable: true, value: 220 });

		try {
			dropdown.open();

			expect(panel.dataset.editorCloneDropdownPlacement).toBe('top');
			expect(panel.style.top).toBe('378px');
			expect(Number.parseInt(panel.style.top, 10) + panel.offsetHeight).toBeLessThanOrEqual(600);
		} finally {
			dropdown.destroy();
			if (originalHeight) Object.defineProperty(document.documentElement, 'clientHeight', originalHeight);
			if (originalWidth) Object.defineProperty(document.documentElement, 'clientWidth', originalWidth);
		}
	});

	it('row 14840 / reference-editor#17039: wide dropdown panels clamp against the viewport right edge', () => {
		const dropdown = new DropdownView(undefined, [
			{ label: 'Red', value: 'red' },
			{ label: 'Blue', value: 'blue' },
		]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		const panel = document.body.querySelector<HTMLElement>('.ck-dropdown__panel')!;
		const originalWidth = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth');
		Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 400 });
		Object.defineProperty(dropdown.buttonView.element!, 'getBoundingClientRect', {
			configurable: true,
			value: () => new DOMRect(350, 20, 32, 24),
		});
		Object.defineProperty(panel, 'offsetWidth', { configurable: true, value: 0 });
		Object.defineProperty(panel, 'scrollWidth', { configurable: true, value: 320 });

		try {
			dropdown.open();

			expect(Number.parseInt(panel.style.left, 10)).toBeLessThanOrEqual(80);
		} finally {
			dropdown.destroy();
			if (originalWidth) Object.defineProperty(document.documentElement, 'clientWidth', originalWidth);
		}
	});

	it('row 14375 / reference-editor#16235: toolbar dropdown panels layer above editor balloons', () => {
		const balloon = new BalloonPanelView();
		balloon.render();
		document.body.appendChild(balloon.element!);
		balloon.open({
			rect: new DOMRect(0, 0, 20, 20),
			containerRect: new DOMRect(0, 0, 300, 200),
			viewportWidth: 300,
			viewportHeight: 200,
		});

		const dropdown = new DropdownView(undefined, [{ label: 'Comment thread action', value: 'comment' }]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		dropdown.open();

		const dropdownPanel = document.body.querySelector<HTMLElement>('.ck-dropdown__panel')!;

		expect(Number(dropdownPanel.style.zIndex)).toBeGreaterThan(Number(balloon.element!.style.zIndex));
		dropdown.destroy();
		balloon.destroy();
	});

	it('row 11643 / reference-editor#12005: DropdownView closes when focus leaves the opened panel', () => {
		const dropdown = new DropdownView(undefined, [
			{ label: 'Paragraph', value: 'paragraph' },
			{ label: 'Heading', value: 'heading2' },
		]);
		const outside = document.createElement('button');
		outside.textContent = 'Outside';
		document.body.appendChild(outside);
		dropdown.render();
		document.body.appendChild(dropdown.element!);

		dropdown.open();
		expect(dropdown.isOpen).toBe(true);
		expect(document.activeElement).toBe(dropdown.listView.items[0]!.element);

		dropdown.listView.items[0]!.element!.dispatchEvent(
			new FocusEvent('focusout', {
				bubbles: true,
				relatedTarget: outside,
			}),
		);

		expect(dropdown.isOpen).toBe(false);
		outside.remove();
		dropdown.destroy();
	});

	it('row 13317 / reference-editor#14570: BalloonPanelView accounts for horizontal scroll of its container', () => {
		const panel = new BalloonPanelView();
		panel.render();
		document.body.appendChild(panel.element!);
		Object.defineProperty(panel.element!, 'offsetWidth', { configurable: true, value: 100 });
		Object.defineProperty(panel.element!, 'offsetHeight', { configurable: true, value: 40 });

		panel.open({
			rect: { left: 180, top: 80, right: 220, bottom: 100, width: 40, height: 20 },
			containerRect: { left: 100, top: 20, right: 400, bottom: 220, width: 300, height: 200 },
			containerScrollLeft: 250,
			viewportWidth: 800,
			viewportHeight: 600,
		});

		expect(panel.lastPosition?.left).toBe(300);
		expect(panel.element?.style.left).toBe('300px');
		panel.destroy();
	});

	it('row 13908 / reference-editor#15484: BalloonPanelView compensates for CSS zoomed viewport rects', () => {
		const panel = new BalloonPanelView();
		panel.render();
		document.body.appendChild(panel.element!);
		Object.defineProperty(panel.element!, 'offsetWidth', { configurable: true, value: 100 });
		Object.defineProperty(panel.element!, 'offsetHeight', { configurable: true, value: 40 });

		panel.open({
			rect: { left: 240, top: 300, right: 300, bottom: 332, width: 60, height: 32 },
			containerRect: { left: 40, top: 60, right: 840, bottom: 860, width: 800, height: 800 },
			viewportWidth: 1000,
			viewportHeight: 800,
			offset: 8,
			viewportScaleX: 2,
			viewportScaleY: 2,
		});

		expect(panel.lastPosition).toEqual({ left: 65, top: 72, placement: 'top' });
		expect(panel.element?.style.left).toBe('65px');
		expect(panel.element?.style.top).toBe('72px');
		panel.destroy();
	});

	it('row 13330 / reference-editor#14587: BalloonPanelView closes when its target is clipped horizontally', () => {
		const panel = new BalloonPanelView();
		panel.render();
		document.body.appendChild(panel.element!);

		panel.open({
			rect: { left: 80, top: 80, right: 160, bottom: 110, width: 80, height: 30 },
			containerRect: { left: 100, top: 20, right: 400, bottom: 220, width: 300, height: 200 },
			viewportWidth: 800,
			viewportHeight: 600,
			closeWhenAnchorOutsideContainer: true,
		});

		expect(panel.isOpen).toBe(false);
		panel.destroy();
	});

	it('row 13384 / reference-editor#14668: BalloonPanelView clamps the left edge inside its visible container', () => {
		const panel = new BalloonPanelView();
		panel.render();
		document.body.appendChild(panel.element!);
		Object.defineProperty(panel.element!, 'offsetWidth', { configurable: true, value: 160 });
		Object.defineProperty(panel.element!, 'offsetHeight', { configurable: true, value: 40 });

		panel.open({
			rect: { left: -20, top: 80, right: 20, bottom: 100, width: 40, height: 20 },
			containerRect: { left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300 },
			viewportWidth: 300,
			viewportHeight: 300,
		});

		expect(panel.isOpen).toBe(true);
		expect(panel.lastPosition?.left).toBe(0);
		expect(panel.element?.style.left).toBe('0px');
		panel.destroy();
	});

	it('row 13373 / reference-editor#14652: BalloonPanelView tip uses the panel background color', () => {
		const panel = new BalloonPanelView();
		panel.render();
		document.body.appendChild(panel.element!);
		Object.defineProperty(panel.element!, 'offsetWidth', { configurable: true, value: 120 });
		Object.defineProperty(panel.element!, 'offsetHeight', { configurable: true, value: 40 });

		panel.open({
			rect: { left: 80, top: 80, right: 120, bottom: 100, width: 40, height: 20 },
			containerRect: { left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300 },
			viewportWidth: 300,
			viewportHeight: 300,
		});

		const tip = panel.element!.querySelector<HTMLElement>('.ck-balloon-panel__tip')!;
		expect(tip).toBeTruthy();
		expect(tip.style.getPropertyValue('--editor-clone-balloon-tip-background')).toContain(
			'--editor-clone-panel-background',
		);
		expect(tip.style.bottom).toBe('-5px');
		panel.destroy();
	});

	it('row 29080 / tinymce#8030: DropdownView closes when clicking outside the open panel', () => {
		const dropdown = new DropdownView(undefined, [{ label: 'Paragraph', value: 'paragraph' }]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		const outside = document.createElement('button');
		document.body.appendChild(outside);

		dropdown.open();
		expect(dropdown.isOpen).toBe(true);
		outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));

		expect(dropdown.isOpen).toBe(false);
		outside.remove();
		dropdown.destroy();
	});

	it('reverse row 29193 / tinymce#8316: DropdownView closes when the page scrolls', () => {
		const dropdown = new DropdownView(undefined, [{ label: 'Paragraph', value: 'paragraph' }]);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		dropdown.open();

		expect(dropdown.isOpen).toBe(true);
		window.dispatchEvent(new Event('scroll'));

		expect(dropdown.isOpen).toBe(false);
		dropdown.destroy();
	});

	it('row 13288 / reference-editor#14527: DropdownView keeps a scrollable panel open when its own scrollbar is used', () => {
		const dropdown = new DropdownView(
			undefined,
			Array.from({ length: 20 }, (_, index) => ({ label: `Item ${index}`, value: index })),
		);
		dropdown.render();
		document.body.appendChild(dropdown.element!);
		dropdown.open();
		const panel = document.querySelector<HTMLElement>('.ck-dropdown__panel')!;
		Object.assign(panel.style, { maxHeight: '40px', overflowY: 'scroll' });

		expect(dropdown.isOpen).toBe(true);
		panel.dispatchEvent(new Event('scroll', { bubbles: false }));
		panel.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		panel.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));

		expect(dropdown.isOpen).toBe(true);
		window.dispatchEvent(new Event('scroll'));
		expect(dropdown.isOpen).toBe(false);
		dropdown.destroy();
	});

	it('ListView wraps arrow navigation across enabled items', () => {
		const list = new ListView(undefined, [
			{ label: 'A', value: 'a' },
			{ label: 'B', value: 'b' },
		]);
		list.render();
		document.body.appendChild(list.element!);
		list.items[0]!.focus();
		list.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
		expect(document.activeElement).toBe(list.items[1]!.element);
		list.destroy();
	});

	it('row 11884 / reference-editor#12357: ListView skips invisible items during focus navigation', () => {
		const list = new ListView(undefined, [
			{ label: 'Visible A', value: 'a' },
			{ label: 'Hidden B', value: 'b', isVisible: false },
			{ label: 'Visible C', value: 'c' },
		]);
		list.render();
		document.body.appendChild(list.element!);

		expect(list.items[1]!.element?.hidden).toBe(true);
		list.focus();
		expect(document.activeElement).toBe(list.items[0]!.element);

		list.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
		expect(document.activeElement).toBe(list.items[2]!.element);

		list.items[2]!.set('isVisible', false);
		list.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
		expect(document.activeElement).toBe(list.items[0]!.element);
		list.destroy();
	});

	it('DialogView closes on Escape and ModalView traps tab at the edges', () => {
		const modal = new ModalView({ title: 'Settings' });
		modal.render();
		modal.element!.append(document.createElement('button'), document.createElement('button'));
		document.body.appendChild(modal.element!);
		modal.open();
		expect(modal.element!.getAttribute('aria-modal')).toBe('true');
		const buttons = modal.element!.querySelectorAll('button');
		buttons[1]!.focus();
		modal.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
		expect(document.activeElement).toBe(buttons[0]);
		modal.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(modal.isOpen).toBe(false);
		modal.destroy();

		const dialog = new DialogView({ title: 'Panel' });
		dialog.render();
		expect(dialog.element!.getAttribute('aria-modal')).toBeNull();
		dialog.destroy();
	});

	it('row 15490 / reference-editor#18339: modal dialogs expose aria-modal without marking non-modal panels modal', () => {
		const modal = new ModalView({ title: 'Insert image' });
		modal.render();
		expect(modal.element!.getAttribute('role')).toBe('dialog');
		expect(modal.element!.getAttribute('aria-modal')).toBe('true');

		const nonModal = new DialogView({ title: 'Link toolbar' });
		nonModal.render();
		expect(nonModal.element!.getAttribute('role')).toBe('dialog');
		expect(nonModal.element!.getAttribute('aria-modal')).toBeNull();
		modal.destroy();
		nonModal.destroy();
	});

	it('row 13585 / reference-editor#14973: DialogView provides an accessible modal surface for complex plugin forms', () => {
		const opener = document.createElement('button');
		opener.textContent = 'Open settings';
		document.body.appendChild(opener);
		opener.focus();
		const dialog = new DialogView({ title: 'Plugin settings', modal: true });
		dialog.render();
		const input = document.createElement('input');
		const submit = document.createElement('button');
		submit.textContent = 'Apply';
		dialog.element!.append(input, submit);
		document.body.appendChild(dialog.element!);
		const opened = vi.fn();
		const closed = vi.fn();
		dialog.on('open', opened);
		dialog.on('close', closed);

		dialog.open();
		expect(dialog.isOpen).toBe(true);
		expect(dialog.element!.getAttribute('role')).toBe('dialog');
		expect(dialog.element!.getAttribute('aria-modal')).toBe('true');
		expect(dialog.element!.getAttribute('aria-label')).toBe('Plugin settings');
		expect(document.activeElement).toBe(input);
		expect(opened).toHaveBeenCalledTimes(1);

		dialog.close();
		expect(dialog.isOpen).toBe(false);
		expect(document.activeElement).toBe(opener);
		expect(closed).toHaveBeenCalledTimes(1);
		dialog.destroy();
		opener.remove();
	});

	it('row 14871 / reference-editor#17093 and row 14979 / reference-editor#17298: modal dialogs lock and restore page scrolling while open', () => {
		const previousOverflow = document.body.style.overflow;
		const previousHtmlOverflow = document.documentElement.style.overflow;
		document.body.style.overflow = 'auto';
		document.documentElement.style.overflow = 'scroll';
		const modal = new ModalView({ title: 'Locked modal' });
		modal.render();
		document.body.appendChild(modal.element!);

		modal.open();
		expect(document.body.style.overflow).toBe('hidden');
		expect(document.documentElement.style.overflow).toBe('hidden');

		modal.close();
		expect(document.body.style.overflow).toBe('auto');
		expect(document.documentElement.style.overflow).toBe('scroll');
		modal.destroy();
		document.body.style.overflow = previousOverflow;
		document.documentElement.style.overflow = previousHtmlOverflow;
	});

	it('row 15106 / reference-editor#17585: destroying another modal dialog does not unlock page scroll while one remains open', () => {
		const previousOverflow = document.body.style.overflow;
		const previousHtmlOverflow = document.documentElement.style.overflow;
		document.body.style.overflow = 'auto';
		document.documentElement.style.overflow = 'scroll';
		const first = new ModalView({ title: 'Insert media' });
		const second = new ModalView({ title: 'Other editor dialog' });
		first.render();
		second.render();
		document.body.append(first.element!, second.element!);

		first.open();
		second.open();
		expect(document.body.style.overflow).toBe('hidden');
		expect(document.documentElement.style.overflow).toBe('hidden');

		second.destroy();
		expect(first.isOpen).toBe(true);
		expect(document.body.style.overflow).toBe('hidden');
		expect(document.documentElement.style.overflow).toBe('hidden');

		first.close();
		expect(document.body.style.overflow).toBe('auto');
		expect(document.documentElement.style.overflow).toBe('scroll');
		first.destroy();
		document.body.style.overflow = previousOverflow;
		document.documentElement.style.overflow = previousHtmlOverflow;
	});

	it('row 29089 / tinymce#8051: ModalView restores opener focus after Escape from a focused input', () => {
		const opener = document.createElement('button');
		opener.textContent = 'Open dialog';
		document.body.appendChild(opener);
		opener.focus();
		const modal = new ModalView({ title: 'Link' });
		modal.render();
		const input = document.createElement('input');
		modal.element!.append(input);
		document.body.appendChild(modal.element!);

		modal.open();
		expect(document.activeElement).toBe(input);
		modal.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

		expect(modal.isOpen).toBe(false);
		expect(document.activeElement).toBe(opener);
		modal.destroy();
		opener.remove();
	});

	it('row 15001 / reference-editor#17343: DialogView leaves Escape to guest views that already consumed it', () => {
		const dialog = new DialogView({ title: 'Guest owns Escape', modal: true });
		dialog.render();
		const guestInput = document.createElement('input');
		guestInput.addEventListener('keydown', event => {
			if (event.key === 'Escape') event.preventDefault();
		});
		dialog.element!.append(guestInput);
		document.body.appendChild(dialog.element!);
		dialog.open();
		guestInput.focus();

		guestInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

		expect(dialog.isOpen).toBe(true);
		expect(document.activeElement).toBe(guestInput);
		dialog.destroy();
	});

	it('BalloonPanelView positions against an anchor rect', () => {
		const panel = new BalloonPanelView();
		panel.render();
		document.body.appendChild(panel.element!);
		panel.open({
			rect: new DOMRect(100, 100, 50, 20),
			containerRect: new DOMRect(0, 0, 500, 300),
			viewportWidth: 500,
			viewportHeight: 300,
			offset: 4,
		});
		expect(panel.isOpen).toBe(true);
		expect(panel.lastPosition?.placement).toBe('top');
		panel.destroy();
	});

	it('TooltipManager renders hover/focus tooltip and theme tokens install CSS variables', () => {
		const host = document.createElement('button');
		host.setAttribute('aria-label', 'Bold');
		document.body.appendChild(host);
		const manager = new TooltipManager();
		const tooltip = manager.attach(host, true)!;
		expect(host.getAttribute('aria-describedby')).toBeNull();
		host.dispatchEvent(new Event('focus'));
		expect(tooltip.hidden).toBe(false);
		expect(host.getAttribute('aria-describedby')).toBe(tooltip.id);
		manager.detach(host);
		expect(host.getAttribute('aria-describedby')).toBeNull();
		applyThemeTo(host, { buttonBackground: '#fafafa' });
		expect(host.style.getPropertyValue('--editor-clone-button-background')).toBe('#fafafa');
	});

	it('row 14955 / reference-editor#17256: moving back over a visible tooltip cancels the pending hide', () => {
		vi.useFakeTimers();
		const host = document.createElement('button');
		host.setAttribute('aria-label', 'Bold');
		document.body.appendChild(host);
		const manager = new TooltipManager();
		const tooltip = manager.attach(host, true)!;

		try {
			host.dispatchEvent(new Event('mouseenter'));
			expect(tooltip.hidden).toBe(false);

			host.dispatchEvent(new Event('mouseleave'));
			expect(tooltip.hidden).toBe(false);
			host.dispatchEvent(new Event('mouseenter'));
			vi.runAllTimers();

			expect(tooltip.hidden).toBe(false);
			expect(host.getAttribute('aria-describedby')).toBe(tooltip.id);
		} finally {
			manager.detach(host);
			host.remove();
			vi.useRealTimers();
		}
	});

	it('row 7269 / reference-editor#5805: long localized tooltips are constrained to the viewport', () => {
		const host = document.createElement('button');
		host.setAttribute('aria-label', 'Очень длинная подсказка панели инструментов');
		host.getBoundingClientRect = () => new DOMRect(0, 20, 20, 20);
		document.body.appendChild(host);
		const originalInnerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth');
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 160 });

		try {
			const manager = new TooltipManager();
			const tooltip = manager.attach(host, true)!;
			host.dispatchEvent(new Event('focus'));

			expect(tooltip.hidden).toBe(false);
			expect(tooltip.style.whiteSpace).toBe('normal');
			expect(tooltip.style.maxWidth).toBe('calc(100vw - 16px)');
			expect(tooltip.style.overflowWrap).toBe('break-word');
			manager.detach(host);
		} finally {
			if (originalInnerWidth) Object.defineProperty(window, 'innerWidth', originalInnerWidth);
			host.remove();
		}
	});
});
