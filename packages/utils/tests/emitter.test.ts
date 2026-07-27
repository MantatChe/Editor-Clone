// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import { Emitter, priorities } from '../src/index.js';

describe('Emitter', () => {
	it('fires listeners in priority order and supports stop()', () => {
		const emitter = new Emitter();
		const order: string[] = [];
		emitter.on('evt', () => order.push('low'), { priority: priorities.low });
		emitter.on('evt', () => order.push('high'), { priority: priorities.high });
		emitter.on(
			'evt',
			info => {
				order.push('stop');
				info.stop();
			},
			{ priority: priorities.highest },
		);
		emitter.on('evt', () => order.push('skipped'), { priority: priorities.normal });
		emitter.fire('evt');
		expect(order).toEqual(['stop']);
	});

	it('skips listener removed during fire', () => {
		const emitter = new Emitter();
		const cb = vi.fn();
		emitter.on('evt', inner => {
			emitter.off('evt', cb);
			inner.stop();
		});
		emitter.on('evt', cb);
		emitter.fire('evt');
		expect(cb).not.toHaveBeenCalled();
	});

	it('row 14221 / reference-editor#15961: compacts listeners removed outside fire to avoid stale record leaks', () => {
		const emitter = new Emitter();
		const internals = emitter as unknown as {
			readonly _listeners: Map<string, unknown[]>;
		};

		for (let index = 0; index < 1000; index++) {
			const cb = vi.fn();
			emitter.on('evt', cb);
			emitter.off('evt', cb);
		}

		expect(emitter.hasListeners('evt')).toBe(false);
		expect(internals._listeners.has('evt')).toBe(false);
	});

	it('once removes listener after fire', () => {
		const emitter = new Emitter();
		const cb = vi.fn();
		emitter.once('evt', cb);
		emitter.fire('evt');
		emitter.fire('evt');
		expect(cb).toHaveBeenCalledTimes(1);
	});

	it('listenTo and stopListening', () => {
		const a = new Emitter();
		const b = new Emitter();
		const cb = vi.fn();
		a.listenTo(b, 'x', cb);
		b.fire('x', 1);
		a.stopListening(b, 'x', cb);
		b.fire('x', 2);
		expect(cb).toHaveBeenCalledTimes(1);
		expect(cb).toHaveBeenCalledWith(expect.objectContaining({ name: 'x' }), 1);
	});

	it('stopListening without filters removes listeners registered on itself with on()', () => {
		const emitter = new Emitter();
		const cb = vi.fn();
		emitter.on('x', cb);

		emitter.stopListening();
		emitter.fire('x');

		expect(cb).not.toHaveBeenCalled();
		expect(emitter.hasListeners('x')).toBe(false);
	});

	it('delegates events to another emitter', () => {
		const from = new Emitter();
		const to = new Emitter();
		const cb = vi.fn();
		to.on('delegated', cb);
		from.delegate('delegated', to);
		from.fire('delegated', 42);
		expect(cb).toHaveBeenCalledWith(expect.anything(), 42);
	});

	it('does not delegate an event stopped by a local listener', () => {
		const from = new Emitter();
		const to = new Emitter();
		const cb = vi.fn();

		from.on('guarded', info => info.stop(), { priority: priorities.highest });
		to.on('guarded', cb);
		from.delegate('guarded', to);

		const info = from.fire('guarded');

		expect(info.stopped).toBe(true);
		expect(cb).not.toHaveBeenCalled();
	});

	it('does not continue a delegation chain after a delegated listener stops the event', () => {
		const from = new Emitter();
		const middle = new Emitter();
		const to = new Emitter();
		const cb = vi.fn();

		middle.on('guarded', info => info.stop(), { priority: priorities.highest });
		to.on('guarded', cb);
		from.delegate('guarded', middle);
		middle.delegate('guarded', to);

		from.fire('guarded');

		expect(cb).not.toHaveBeenCalled();
	});

	it('accepts numeric priorities between named bands and exposes listener presence cheaply', () => {
		const emitter = new Emitter();
		const order: string[] = [];
		const cb = () => order.push('custom');

		expect(emitter.hasListeners('evt')).toBe(false);
		emitter.on('evt', () => order.push('high'), { priority: priorities.high });
		emitter.on('evt', cb, { priority: 500 });
		emitter.on('evt', () => order.push('normal'), { priority: priorities.normal });
		expect(emitter.hasListeners('evt')).toBe(true);

		emitter.fire('evt');
		expect(order).toEqual(['high', 'custom', 'normal']);

		emitter.off('evt', cb);
		expect(emitter.hasListeners()).toBe(true);
	});
});
