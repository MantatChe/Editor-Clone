// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import type { Locale } from '@editor-clone/utils';
import ComponentFactory from '../src/componentfactory.js';
import { syncPopupPortal } from '../src/popupcontainer.js';
import View from '../src/view.js';

class PopupFixtureView extends View {
	readonly trigger = document.createElement('button');
	readonly panel = document.createElement('div');

	open(): void {
		if (!this.element) this.render();
		this.panel.hidden = false;
		syncPopupPortal(this, this.panel, this.trigger, true);
	}

	protected override createElement(): HTMLElement {
		const host = document.createElement('span');
		this.panel.hidden = true;
		host.append(this.trigger, this.panel);
		return host;
	}
}

describe('reverse row 29926 / tinymce#10242 scroll-contained toolbar popup', () => {
	it('flips and clamps a configured popup inside its scrollable toolbar container', async () => {
		const scrollContainer = document.createElement('section');
		Object.assign(scrollContainer.style, {
			overflow: 'auto',
			position: 'relative',
		});
		document.body.append(scrollContainer);
		mockRect(scrollContainer, new DOMRect(100, 100, 400, 400));

		const editor = {
			config: {
				get: (key: string) => key === 'ui.popupContainer' ? scrollContainer : undefined,
			},
			fire: vi.fn(),
		};
		const factory = new ComponentFactory({} as Locale, editor);
		factory.add('popup', () => new PopupFixtureView());
		const view = factory.create('popup') as PopupFixtureView;
		view.render();
		scrollContainer.append(view.element!);
		Object.defineProperty(view.panel, 'offsetWidth', { configurable: true, value: 200 });
		Object.defineProperty(view.panel, 'offsetHeight', { configurable: true, value: 180 });
		mockRect(view.trigger, new DOMRect(460, 386, 30, 24));

		view.open();
		await Promise.resolve();

		expect(view.panel.style.left).toBe('292px');
		expect(view.panel.style.top).toBe('202px');
		expect(Number.parseInt(view.panel.style.left, 10) + view.panel.offsetWidth).toBeLessThanOrEqual(500);
		expect(Number.parseInt(view.panel.style.top, 10) + view.panel.offsetHeight).toBeLessThanOrEqual(500);

		mockRect(view.trigger, new DOMRect(120, 120, 30, 24));
		scrollContainer.dispatchEvent(new Event('scroll'));

		expect(view.panel.style.left).toBe('120px');
		expect(view.panel.style.top).toBe('148px');

		view.destroy();
		scrollContainer.remove();
	});
});

function mockRect(element: HTMLElement, rect: DOMRect): void {
	Object.defineProperty(element, 'getBoundingClientRect', {
		configurable: true,
		value: () => rect,
	});
}
