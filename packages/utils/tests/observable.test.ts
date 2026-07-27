// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import { Observable } from '../src/index.js';

describe('Observable', () => {
	it('set fires change events', () => {
		const o = new Observable();
		const cb = vi.fn();
		o.on('change:foo', cb);
		o.set('foo', 1);
		expect(o.get('foo')).toBe(1);
		expect(cb).toHaveBeenCalled();
	});

	it('row 12152 / reference-editor#12722: set fires set:property before change:property', () => {
		const o = new Observable();
		const events: string[] = [];
		o.on('set:foo', (_info, name, value, oldValue) => {
			events.push(`set:${String(name)}:${String(value)}:${String(oldValue)}`);
		});
		o.on('change:foo', (_info, value, oldValue) => {
			events.push(`change:${String(value)}:${String(oldValue)}`);
		});

		o.set('foo', 'next');

		expect(events).toEqual(['set:foo:next:undefined', 'change:next:undefined']);
	});

	it('bind copies values and reacts to target changes without cycles', () => {
		const a = new Observable();
		const b = new Observable();
		b.set('x', 1);
		a.bind('y').to(b, 'x');
		expect(a.get('y')).toBe(1);
		b.set('x', 2);
		expect(a.get('y')).toBe(2);
		b.bind('x').to(a, 'y');
		b.set('x', 3);
		expect(a.get('y')).toBe(3);
	});


	it('row 11717 / reference-editor#12113: pre-created observable instances bind after later target setup', () => {
		const precreated = new Observable();
		precreated.set('value', 'before-editor');
		const pluginState = new Observable();
		pluginState.set('current', 'ready');

		precreated.bind('value').to(pluginState, 'current');
		pluginState.set('current', 'updated');

		expect(precreated.get('value')).toBe('updated');
	});

	it('decorate can cancel method execution', () => {
		const o = new Observable() as Observable & { run(): string };
		o.run = () => 'ok';
		o.decorate('run');
		o.on('run', info => info.stop());
		expect(o.run()).toBeUndefined();
	});
});
