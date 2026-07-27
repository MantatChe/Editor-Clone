// SPDX-License-Identifier: MIT
import { describe, expect, it, vi } from 'vitest';
import { EditorCloneError, Emitter, FocusTracker, mix, Observable, toArray, toMap } from '../src/index.js';

describe('coverage gaps', () => {
	it('Emitter info.off removes listener', () => {
		const emitter = new Emitter();
		const cb = vi.fn();
		emitter.on('x', info => {
			cb();
			info.off();
		});
		emitter.fire('x');
		emitter.fire('x');
		expect(cb).toHaveBeenCalledTimes(1);
	});

	it('Emitter once compacts listener array', () => {
		const emitter = new Emitter();
		const seen: number[] = [];
		for (let i = 0; i < 5; i++) {
			emitter.once('x', () => seen.push(i));
		}
		emitter.fire('x');
		emitter.fire('x');
		expect(seen).toEqual([0, 1, 2, 3, 4]);
	});

	it('Emitter info.off works even when called from outer listener', () => {
		const emitter = new Emitter();
		const outerCb = vi.fn(info => info.off());
		emitter.on('y', outerCb);
		emitter.fire('y');
		emitter.fire('y');
		expect(outerCb).toHaveBeenCalledTimes(1);
	});

	it('Emitter off on never-registered event is a no-op', () => {
		const emitter = new Emitter();
		expect(() => emitter.off('never', () => {})).not.toThrow();
	});

	it('Emitter delegate forwards across multiple hops', () => {
		const root = new Emitter();
		const mid = new Emitter();
		const leaf = new Emitter();
		const seen: string[] = [];
		leaf.on('hop', info => {
			seen.push(info.path.map(() => (info.source === leaf ? 'L' : '?')).join('-'));
		});
		root.delegate('hop', mid);
		mid.delegate('hop', leaf);
		root.fire('hop');
		expect(seen.length).toBeGreaterThan(0);
	});

	it('Emitter delegation cycle does not crash', () => {
		const a = new Emitter();
		const b = new Emitter();
		const cb = vi.fn();
		a.on('loop', cb);
		b.on('loop', cb);
		a.delegate('loop', b);
		b.delegate('loop', a);
		expect(() => a.fire('loop')).not.toThrow();
		expect(cb).toHaveBeenCalled();
	});

	it('Observable applyBinding short-circuits when token already set', () => {
		const a = new Observable();
		const b = new Observable();
		b.set('x', 1);
		a.bind('y').to(b, 'x');
		b.bind('x').to(a, 'y');
		b.set('x', 7);
		a.set('y', 7);
		expect(a.get('y')).toBe(7);
		expect(b.get('x')).toBe(7);
	});

	it('Emitter stopDelegating filters events', () => {
		const from = new Emitter();
		const to = new Emitter();
		const cb = vi.fn();
		to.on('b', cb);
		from.delegate(['a', 'b'], to);
		from.stopDelegating('a', to);
		from.fire('a');
		from.fire('b', 1);
		expect(cb).toHaveBeenCalledTimes(1);
	});

	it('Observable supports object set, silent, unbind, and duplicate set', () => {
		const o = new Observable();
		const change = vi.fn();
		o.on('change:n', change);
		o.set({ n: 1, m: 2 });
		o.set('n', 1);
		o.set('n', 3, { silent: true });
		o.bind('p').to(o, 'm');
		o.unbind('p');
		o.on('_isChange:n', change);
		o.set('n', 4);
		expect(change).toHaveBeenCalled();
	});

	it('Observable decorate ignores missing methods', () => {
		const o = new Observable();
		expect(() => o.decorate('missing')).not.toThrow();
	});

	it('toMap handles map and null', () => {
		expect(toMap(null).size).toBe(0);
		expect(toMap(new Map([['a', 1]])).get('a')).toBe(1);
		expect(toMap([['b', 2]] as [string, number][]).get('b')).toBe(2);
	});

	it('toArray handles null, strings, primitives, iterables', () => {
		expect(toArray(null)).toEqual([]);
		expect(toArray(undefined)).toEqual([]);
		expect(toArray('abc')).toEqual(['abc']);
		expect(toArray(42)).toEqual([42]);
		expect(toArray(new Set([1, 2]))).toEqual([1, 2]);
	});

	it('EditorCloneError uses mapped message', () => {
		expect(new EditorCloneError('utils:invalid-bind').message).toContain('bind');
	});

	it('FocusTracker clears state on remove and destroy', () => {
		const tracker = new FocusTracker();
		const a = document.createElement('input');
		document.body.append(a);
		tracker.add(a);
		a.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		expect(tracker.isFocused).toBe(true);
		tracker.remove(a);
		expect(tracker.isFocused).toBe(false);
		tracker.add(a);
		tracker.destroy();
		a.remove();
	});

	it('mix does not overwrite existing prototype keys', () => {
		class Base {
			protoMethod() {
				return 1;
			}
		}
		mix(Base, {
			protoMethod() {
				return 2;
			},
			added() {
				return 3;
			},
		});
		expect(new Base().protoMethod()).toBe(1);
		expect((new Base() as { added(): number }).added()).toBe(3);
	});

	it('Emitter stopListening keeps unrelated externals', () => {
		const a = new Emitter();
		const b = new Emitter();
		const c = new Emitter();
		const cb = vi.fn();
		a.listenTo(b, 'e', cb);
		a.listenTo(c, 'e', vi.fn());
		a.stopListening(b, 'e', cb);
		c.fire('e');
		expect(cb).not.toHaveBeenCalled();
	});

	it('Emitter stopListening without filters clears externals', () => {
		const a = new Emitter();
		const b = new Emitter();
		const cb = vi.fn();
		a.listenTo(b, 'z', cb);
		a.stopListening();
		b.fire('z');
		expect(cb).not.toHaveBeenCalled();
	});

	it('Emitter stopDelegating removes empty delegation records', () => {
		const from = new Emitter();
		const to = new Emitter();
		from.delegate('only', to);
		from.stopDelegating('only', to);
		from.delegate('z', to);
		from.stopDelegating(undefined, to);
		expect(() => from.fire('only')).not.toThrow();
	});

	it('Observable binding propagation deduplicates cycles', () => {
		const a = new Observable();
		const b = new Observable();
		a.set('left', 1);
		b.set('right', 2);
		a.bind('left').to(b, 'right');
		b.bind('right').to(a, 'left');
		b.set('right', 9);
		expect(a.get('left')).toBe(9);
	});

	it('Observable retains reference equality and ignores duplicate decorate', () => {
		const o = new Observable() as Observable & { m(): number };
		o.m = () => 1;
		o.decorate('m');
		o.decorate('m');
		expect(o.m()).toBe(1);
		const arr = [1, { x: 2 }];
		o.set('arr', arr);
		expect(o.get('arr')).toBe(arr);
	});

	it('Observable unbind() with no args removes every binding', () => {
		const a = new Observable();
		const b = new Observable();
		b.set('x', 1);
		a.bind('y').to(b, 'x');
		a.bind('z').to(b, 'x');
		a.unbind();
		b.set('x', 99);
		expect(a.get('y')).toBe(1);
		expect(a.get('z')).toBe(1);
	});

	it('Observable rebinding the same property cleans up previous subscription', () => {
		const a = new Observable();
		const b = new Observable();
		const c = new Observable();
		b.set('x', 'b1');
		c.set('x', 'c1');
		a.bind('y').to(b, 'x');
		a.bind('y').to(c, 'x');
		b.set('x', 'b-changed');
		expect(a.get('y')).toBe('c1');
		c.set('x', 'c-changed');
		expect(a.get('y')).toBe('c-changed');
	});

	it('FocusTracker keeps focus when moving between tracked elements', () => {
		const tracker = new FocusTracker();
		const a = document.createElement('button');
		const b = document.createElement('button');
		document.body.append(a, b);
		tracker.add(a);
		tracker.add(b);
		a.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		a.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: b }));
		expect(tracker.isFocused).toBe(true);
		b.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
		expect(tracker.isFocused).toBe(false);
		a.remove();
		b.remove();
	});

	it('FocusTracker ignores duplicate add and exposes getters', () => {
		const tracker = new FocusTracker();
		const el = document.createElement('button');
		tracker.add(el);
		tracker.add(el);
		expect(tracker.isFocused).toBe(false);
		expect(tracker.focusedElement).toBeNull();
	});

	it('FocusTracker tracks child elements', () => {
		const tracker = new FocusTracker();
		const parent = document.createElement('div');
		const child = document.createElement('span');
		parent.append(child);
		document.body.append(parent);
		tracker.add(parent);
		child.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		expect(tracker.isFocused).toBe(true);
		parent.remove();
	});
});
