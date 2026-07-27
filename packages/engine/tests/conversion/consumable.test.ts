// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { ElementConsumable, ModelConsumable } from '../../src/conversion/index.js';
import { Element, Text } from '../../src/model/index.js';
import { ContainerElement, ViewDocument } from '../../src/view/index.js';

describe('ElementConsumable bookkeeping', () => {
	it('consume() is atomic per (item, type)', () => {
		const doc = new ViewDocument();
		const el = new ContainerElement(doc, 'p');
		const c = new ElementConsumable();

		expect(c.consume(el, 'name')).toBe(true);
		expect(c.consume(el, 'name')).toBe(false);
		expect(c.test(el, 'name')).toBe(false);
	});

	it('revert() restores consumability', () => {
		const doc = new ViewDocument();
		const el = new ContainerElement(doc, 'p');
		const c = new ElementConsumable();

		expect(c.consume(el, 'name')).toBe(true);
		expect(c.test(el, 'name')).toBe(false);
		c.revert(el, 'name');
		expect(c.test(el, 'name')).toBe(true);
		expect(c.consume(el, 'name')).toBe(true);
	});

	it('tracks attribute, style, and class tokens independently', () => {
		const doc = new ViewDocument();
		const el = new ContainerElement(doc, 'span');
		el._setAttribute('class', 'foo bar');
		el._setAttribute('style', 'font-weight:bold');
		const c = new ElementConsumable();
		c.registerViewElement(el);

		expect(c.consume(el, 'name')).toBe(true);
		expect(c.consume(el, 'classes:foo')).toBe(true);
		expect(c.consume(el, 'styles:font-weight')).toBe(true);
		expect(c.consume(el, 'classes:foo')).toBe(false);
	});
});

describe('ModelConsumable bookkeeping', () => {
	it('consume() / test() / revert() for model nodes', () => {
		const c = new ModelConsumable();
		const text = new Text('hi');

		expect(c.consume(text, 'name')).toBe(true);
		expect(c.consume(text, 'name')).toBe(false);
		c.revert(text, 'name');
		expect(c.consume(text, 'name')).toBe(true);
	});

	it('registers element attributes', () => {
		const c = new ModelConsumable();
		const el = new Element('paragraph', { bold: true });
		c.registerModelNode(el);

		expect(c.consume(el, 'name')).toBe(true);
		expect(c.consume(el, 'attribute:bold')).toBe(true);
		expect(c.consume(el, 'attribute:bold')).toBe(false);
	});
});
