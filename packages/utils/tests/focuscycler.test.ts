// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { FocusCycler, FocusTracker } from '../src/index.js';

describe('FocusCycler index lookup', () => {
	it('focusNext when focused element is outside the collection', () => {
		const a = document.createElement('button');
		const b = document.createElement('button');
		const outsider = document.createElement('button');
		document.body.append(a, b, outsider);
		const focused: HTMLElement[] = [];
		const focusables = {
			length: 2,
			get(index: number) {
				const el = index === 0 ? a : b;
				return { element: el, focus: () => focused.push(el) };
			},
		};
		const tracker = new FocusTracker();
		tracker.add(a);
		tracker.add(b);
		tracker.add(outsider);
		outsider.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		const cycler = new FocusCycler({ focusables, focusTracker: tracker });
		cycler.focusNext();
		expect(focused[0]).toBe(a);
		a.remove();
		b.remove();
		outsider.remove();
	});

	it('row 14002 / reference-editor#15631: skips collection entries that are not FocusableViews', () => {
		const a = document.createElement('button');
		const b = document.createElement('button');
		document.body.append(a, b);
		const focused: HTMLElement[] = [];
		const focusables = {
			length: 2,
			get(index: number) {
				return index === 0 ? ({ element: a } as never) : { element: b, focus: () => focused.push(b) };
			},
		};
		const tracker = new FocusTracker();
		tracker.add(a);
		tracker.add(b);
		const cycler = new FocusCycler({ focusables, focusTracker: tracker });

		expect(() => cycler.focusFirst()).not.toThrow();
		expect(focused).toEqual([b]);
		a.remove();
		b.remove();
	});
});
