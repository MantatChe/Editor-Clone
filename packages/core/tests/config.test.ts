// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import Config from '../src/config.js';

describe('Config', () => {
	it('deep-merges defaults with overrides', () => {
		const config = new Config();
		config.define({
			toolbar: { items: ['bold'], shouldNotGroupWhenFull: false },
			language: 'en',
		});
		config.set({ toolbar: { items: ['italic'] } });

		expect(config.get('toolbar')).toEqual({
			items: ['italic'],
			shouldNotGroupWhenFull: false,
		});
		expect(config.get('language')).toBe('en');
	});

	it('adds later nested defaults without rewriting existing values', () => {
		const config = new Config();
		config.define({
			toolbar: { items: ['bold'], shouldNotGroupWhenFull: false },
			language: 'en',
		});
		config.set({ toolbar: { items: ['italic'] } });

		config.define({
			toolbar: { items: ['underline'], maxVisibleItems: 12 },
			language: 'zh-Hans',
			placeholder: 'Start typing',
		});

		expect(config.get('toolbar')).toEqual({
			items: ['italic'],
			shouldNotGroupWhenFull: false,
			maxVisibleItems: 12,
		});
		expect(config.get('language')).toBe('en');
		expect(config.get('placeholder')).toBe('Start typing');
	});

	it('clones defaults when defining incrementally', () => {
		const config = new Config();
		const defaults = { toolbar: { items: ['bold'] } };

		config.define(defaults);
		defaults.toolbar.items.push('italic');

		expect(config.get('toolbar.items')).toEqual(['bold']);
	});

	it('supports dotted paths', () => {
		const config = new Config();
		config.set('foo.bar', 42);
		expect(config.get('foo.bar')).toBe(42);
	});

	it('row 12235 / reference-editor#12835: nested config paths can return functions', () => {
		const config = new Config();
		const fn = () => 'foo';
		const promise = async () => 'bar';
		const nested = () => 'foobar';

		config.set({
			custom: {
				fn,
				promise,
				string: 'test',
				number: 5,
				obj: {
					foo: true,
					bar: false,
					baz: nested,
				},
			},
		});

		expect(config.get('custom.fn')).toBe(fn);
		expect(config.get('custom.promise')).toBe(promise);
		expect(config.get('custom.string')).toBe('test');
		expect(config.get('custom.number')).toBe(5);
		expect(config.get('custom.obj')).toEqual({
			foo: true,
			bar: false,
			baz: nested,
		});
		expect(config.get('custom.obj.baz')).toBe(nested);
	});

	it('freeze blocks subsequent set()', () => {
		const config = new Config();
		config.set('foo', 1);
		config.freeze();
		expect(config.isFrozen).toBe(true);
		expect(() => config.set('foo', 2)).toThrow();
	});

	it('returns frozen clones that cannot mutate internal state', () => {
		const config = new Config();
		config.set({ nested: { list: [1, 2] } });
		const snapshot = config.get('nested') as { list: number[] };
		expect(Object.isFrozen(snapshot)).toBe(true);
		expect(() => {
			snapshot.list.push(3);
		}).toThrow();
		expect((config.get('nested') as { list: number[] }).list).toEqual([1, 2]);
	});

	it('rejects dotted paths that could mutate object prototypes', () => {
		const config = new Config();

		expect(() => config.set('__proto__.polluted', true)).toThrow(/unsafe/i);
		expect(() => config.set('constructor.prototype.polluted', true)).toThrow(/unsafe/i);
		expect(() => config.set('safe.prototype.polluted', true)).toThrow(/unsafe/i);

		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});

	it('rejects deep object config keys that could mutate object prototypes', () => {
		const config = new Config();

		expect(() => config.set({ __proto__: { polluted: true } } as Record<string, unknown>)).toThrow(/unsafe/i);
		expect(() => config.set({ constructor: { prototype: { polluted: true } } })).toThrow(/unsafe/i);

		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});
});
