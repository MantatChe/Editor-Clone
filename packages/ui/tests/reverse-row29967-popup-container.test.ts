// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import type { Locale } from '@editor-clone/utils';
import ComponentFactory from '../src/componentfactory.js';
import View from '../src/view.js';
import { syncPopupPortal, type PopupContainerContext } from '../src/popupcontainer.js';

class PopupFixtureView extends View {
	readonly trigger = document.createElement('button');
	readonly panel = document.createElement('div');

	open(): void {
		if (!this.element) this.render();
		this.panel.hidden = false;
		syncPopupPortal(this, this.panel, this.trigger, true);
	}

	close(): void {
		this.panel.hidden = true;
		syncPopupPortal(this, this.panel, this.trigger, false);
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		this.trigger.textContent = 'Open';
		this.panel.hidden = true;
		this.panel.style.position = 'absolute';
		this.panel.style.top = '2rem';
		host.append(this.trigger, this.panel);
		return host;
	}
}

describe('reverse row 29967 / tinymce#10435 configurable popup container', () => {
	it('portals built-in popup panels into a configured fullscreen host and restores ownership on close', async () => {
		const fullscreen = document.createElement('div');
		fullscreen.id = 'fullscreen-host';
		document.body.append(fullscreen);
		const config = new Map<string, unknown>([
			['ui.popupContainer', '#fullscreen-host'],
			['ui.popupZIndex', 4242],
		]);
		const editor = {
			config: { get: (key: string) => config.get(key) },
			fire: vi.fn(),
		};
		const factory = new ComponentFactory({} as Locale, editor);
		factory.add('popup', () => new PopupFixtureView());
		const view = factory.create('popup') as PopupFixtureView;
		view.render();
		document.body.append(view.element!);

		view.open();
		await Promise.resolve();

		expect(view.panel.parentElement).toBe(fullscreen);
		expect(view.panel.dataset.editorClonePopupPortal).toBe('true');
		expect(view.panel.style.zIndex).toBe('4242');
		view.close();
		expect(view.panel.parentElement).toBe(view.element);
		expect(view.panel.style.position).toBe('absolute');
		expect(view.panel.style.top).toBe('2rem');
		view.destroy();
		fullscreen.remove();
	});

	it('supports per-popup resolver functions and contains invalid targets without detaching the panel', async () => {
		const target = document.createElement('section');
		document.body.append(target);
		let received: PopupContainerContext | undefined;
		const config = new Map<string, unknown>([
			[
				'ui.popupContainer',
				(context: PopupContainerContext) => {
					received = context;
					return target;
				},
			],
		]);
		const editor = {
			config: { get: (key: string) => config.get(key) },
			fire: vi.fn(),
		};
		const factory = new ComponentFactory({} as Locale, editor);
		factory.add('popup', () => new PopupFixtureView());
		const view = factory.create('popup') as PopupFixtureView;
		view.render();
		document.body.append(view.element!);

		view.open();
		await Promise.resolve();
		expect(received).toMatchObject({ view, panel: view.panel, anchor: view.trigger });
		expect(view.panel.parentElement).toBe(target);
		view.close();

		config.set('ui.popupContainer', '#missing-popup-host');
		view.open();
		await Promise.resolve();
		expect(view.panel.parentElement).toBe(view.element);
		expect(editor.fire).toHaveBeenCalledWith(
			'ui:popupContainerError',
			expect.objectContaining({ reason: 'not-found' }),
		);
		view.destroy();
		target.remove();
	});
});
