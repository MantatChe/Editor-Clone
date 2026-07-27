// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Observable } from '@editor-clone/utils';
import { Template } from '../src/index.js';

describe('Template', () => {
	it('renders static element tree', () => {
		const template = new Template({
			tag: 'div',
			attributes: { class: 'ck-test' },
			children: [{ tag: 'span', children: [{ text: 'hello' }] }],
		});

		const { element } = template.render();
		expect(element.tagName).toBe('DIV');
		expect(element.className).toBe('ck-test');
		expect(element.textContent).toBe('hello');
	});

	it('binds text and attributes to observable sources', () => {
		const obs = new Observable();
		obs.set('label', 'A');
		const bind = Template.bind(obs);

		const template = new Template({
			tag: 'button',
			attributes: {
				class: bind.to('label', value => `ck-${String(value)}`),
				disabled: bind.to('isOn'),
			},
			children: [{ text: bind.to('label') }],
		});

		const { element } = template.render();
		expect(element.className).toBe('ck-A');
		expect(element.textContent).toBe('A');
		expect(element.hasAttribute('disabled')).toBe(false);

		obs.set('label', 'B');
		expect(element.className).toBe('ck-B');
		expect(element.textContent).toBe('B');

		obs.set('isOn', true);
		expect(element.getAttribute('disabled')).toBe('true');
	});

	it('stops updating DOM after destroy (audit arch M5)', () => {
		const obs = new Observable();
		obs.set('label', 'A');
		const bind = Template.bind(obs);

		const template = new Template({
			tag: 'span',
			children: [{ text: bind.to('label') }],
		});

		const { element } = template.render();
		expect(element.textContent).toBe('A');
		template.destroy();
		obs.set('label', 'B');
		expect(element.textContent).toBe('A');
	});

	it('binds events to observable fire()', () => {
		const obs = new Observable();
		const bind = Template.bind(obs);
		const handler = vi.fn();
		obs.on('execute', handler);

		const template = new Template({
			tag: 'button',
			on: { click: bind.to('execute') },
		});

		const { element } = template.render();
		element.click();
		expect(handler).toHaveBeenCalledTimes(1);
	});

	it('supports if/else child blocks and repeat child blocks', () => {
		const view = new Observable();
		view.set({ visible: false, items: ['a', 'b'] });
		const bind = Template.bind(view);
		const template = new Template({
			tag: 'div',
			children: [
				{
					if: bind.to('visible'),
					then: [{ text: 'shown' }],
					else: [{ text: 'hidden' }],
				},
				{
					forEach: bind.to('items'),
					render: item => ({ tag: 'span', children: [{ text: String(item) }] }),
					empty: [{ text: 'empty' }],
				},
			],
		});

		const { element } = template.render();
		expect(element.textContent).toBe('hiddenab');

		view.set({ visible: true, items: [] });
		expect(element.textContent).toBe('shownempty');

		template.destroy();
	});
});
