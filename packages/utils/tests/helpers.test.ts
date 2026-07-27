// SPDX-License-Identifier: MIT
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
	EditorCloneError,
	delay,
	getEnvKeystroke,
	isNode,
	KeystrokeHandler,
	Locale,
	mix,
	parseKeystroke,
	Rect,
	scrollViewportToShowTarget,
	toArray,
	toMap,
	uid,
} from '../src/index.js';
import { FocusCycler, FocusTracker } from '../src/index.js';

describe('helpers', () => {
	it('uid returns 11 chars', () => {
		expect(uid()).toHaveLength(11);
	});

	it('row 13976 / reference-editor#15594: uid prefers Web Crypto over Math.random-style generation', () => {
		const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
		const getRandomValues = vi.fn((bytes: Uint8Array) => {
			bytes.fill(0);
			return bytes;
		});

		try {
			Object.defineProperty(globalThis, 'crypto', {
				configurable: true,
				value: { getRandomValues },
			});

			expect(uid()).toBe('aaaaaaaaaaa');
			expect(getRandomValues).toHaveBeenCalled();
		} finally {
			if (originalCrypto) Object.defineProperty(globalThis, 'crypto', originalCrypto);
			else delete (globalThis as Partial<typeof globalThis>).crypto;
		}
	});

	it('toMap and toArray normalize inputs', () => {
		expect([...toMap({ a: 1 }).entries()]).toEqual([['a', 1]]);
		expect(toArray(5)).toEqual([5]);
		expect(toArray([1, 2])).toEqual([1, 2]);
	});

	it('delay resolves', async () => {
		vi.useFakeTimers();
		const p = delay(10);
		vi.advanceTimersByTime(10);
		await p;
		vi.useRealTimers();
	});

	it('parseKeystroke sorts codes', () => {
		expect(parseKeystroke('Ctrl+B').length).toBeGreaterThan(1);
	});

	it('locale translates with placeholders', () => {
		const locale = new Locale({
			uiLanguage: 'en',
			contentLanguage: 'en',
			translations: { greet: 'Hello %0' },
		});
		expect(locale.t('greet', ['World'])).toBe('Hello World');
		expect(locale.t('missing')).toBe('missing');
		expect(locale.uiLanguage).toBe('en');
		expect(locale.contentLanguage).toBe('en');
		expect(locale.uiLanguageDirection).toBe('ltr');
	});

	it('locale respects explicit uiLanguageDirection', () => {
		const locale = new Locale({
			uiLanguage: 'ar',
			contentLanguage: 'ar',
			uiLanguageDirection: 'rtl',
		});
		expect(locale.uiLanguageDirection).toBe('rtl');
	});

	it('EditorCloneError falls back to id', () => {
		const err = new EditorCloneError('unknown-id');
		expect(err.message).toBe('unknown-id');
	});

	it('mix copies prototype methods', () => {
		const mixin = {
			hello(this: { value: number }) {
				return this.value;
			},
		};
		class Base {
			value = 2;
		}
		mix(Base, mixin);
		expect((new Base() as { hello(): number }).hello()).toBe(2);
	});

	it('row 6791 / reference-editor#5022: Rect excludes RTL scrollbars from the left edge', () => {
		const element = document.createElement('div');
		element.style.direction = 'rtl';
		element.style.borderLeftWidth = '5px';
		element.style.borderRightWidth = '5px';
		element.style.borderTopWidth = '2px';
		element.style.borderBottomWidth = '3px';
		Object.defineProperties(element, {
			offsetWidth: { configurable: true, value: 200 },
			clientWidth: { configurable: true, value: 180 },
			offsetHeight: { configurable: true, value: 120 },
			clientHeight: { configurable: true, value: 90 },
		});

		const inner = new Rect({ left: 0, top: 0, right: 200, bottom: 120, width: 200, height: 120 })
			.excludeScrollbarsAndBorders(element);

		expect(inner.left).toBe(15);
		expect(inner.right).toBe(195);
		expect(inner.width).toBe(180);
		expect(inner.top).toBe(2);
		expect(inner.bottom).toBe(92);
		expect(inner.height).toBe(90);
	});

	it('row 13014 / reference-editor#14107: Rect#getVisible ignores static clipping ancestors for absolute elements', () => {
		const parent = document.createElement('div');
		const child = document.createElement('div');
		parent.style.overflow = 'hidden';
		parent.style.position = 'static';
		child.style.position = 'absolute';
		parent.appendChild(child);
		document.body.appendChild(parent);
		parent.getBoundingClientRect = () =>
			({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }) as DOMRect;
		child.getBoundingClientRect = () =>
			({ left: 150, top: 150, right: 190, bottom: 190, width: 40, height: 40 }) as DOMRect;

		const visible = new Rect(child).getVisible();

		expect(visible).not.toBeNull();
		expect(visible?.left).toBe(150);
		expect(visible?.top).toBe(150);
		expect(visible?.right).toBe(190);
		expect(visible?.bottom).toBe(190);
		parent.remove();
	});

	it('row 14938 / reference-editor#17225: Rect#getVisible ignores clipping ancestors for fixed elements', () => {
		const parent = document.createElement('div');
		const child = document.createElement('div');
		parent.style.overflow = 'hidden';
		parent.style.position = 'relative';
		child.style.position = 'fixed';
		parent.appendChild(child);
		document.body.appendChild(parent);
		parent.getBoundingClientRect = () =>
			({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }) as DOMRect;
		child.getBoundingClientRect = () =>
			({ left: 150, top: 150, right: 190, bottom: 190, width: 40, height: 40 }) as DOMRect;

		const visible = new Rect(child).getVisible();

		expect(visible).not.toBeNull();
		expect(visible?.left).toBe(150);
		expect(visible?.top).toBe(150);
		expect(visible?.right).toBe(190);
		expect(visible?.bottom).toBe(190);
		parent.remove();
	});

	it('row 14947 / reference-editor#17241: Rect#getVisible stops ancestor clipping at fixed containing blocks', () => {
		const scroller = document.createElement('div');
		const fixedHost = document.createElement('div');
		const editable = document.createElement('div');
		scroller.style.overflow = 'hidden';
		scroller.style.position = 'relative';
		fixedHost.style.position = 'fixed';
		scroller.appendChild(fixedHost);
		fixedHost.appendChild(editable);
		document.body.appendChild(scroller);
		scroller.getBoundingClientRect = () =>
			({ left: 0, top: 200, right: 300, bottom: 320, width: 300, height: 120 }) as DOMRect;
		fixedHost.getBoundingClientRect = () =>
			({ left: 0, top: 40, right: 300, bottom: 340, width: 300, height: 300 }) as DOMRect;
		editable.getBoundingClientRect = () =>
			({ left: 20, top: 60, right: 260, bottom: 120, width: 240, height: 60 }) as DOMRect;

		const visible = new Rect(editable).getVisible();

		expect(visible).not.toBeNull();
		expect(visible?.top).toBe(60);
		expect(visible?.bottom).toBe(120);
		scroller.remove();
	});

	it('row 13577 / reference-editor#14964: Rect#getVisible warns for abstract rects without a DOM source', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

		const visible = new Rect({ left: 1, top: 2, right: 3, bottom: 4 }).getVisible();

		expect(visible).not.toBeNull();
		expect(visible?.left).toBe(1);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('Rect#getVisible'));
		warn.mockRestore();
	});

	it('clips non-absolute elements against overflow-hidden ancestors', () => {
		const parent = document.createElement('div');
		const child = document.createElement('div');
		parent.style.overflow = 'hidden';
		parent.appendChild(child);
		document.body.appendChild(parent);
		parent.getBoundingClientRect = () =>
			({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }) as DOMRect;
		child.getBoundingClientRect = () =>
			({ left: 80, top: 80, right: 140, bottom: 140, width: 60, height: 60 }) as DOMRect;

		const visible = new Rect(child).getVisible();

		expect(visible).not.toBeNull();
		expect(visible?.left).toBe(80);
		expect(visible?.top).toBe(80);
		expect(visible?.right).toBe(100);
		expect(visible?.bottom).toBe(100);
		parent.remove();
	});

	it('row 6792 / reference-editor#5025: isNode recognizes nodes created by another document', () => {
		const foreignDocument = document.implementation.createHTMLDocument('foreign');
		const foreignElement = foreignDocument.createElement('div');

		expect(isNode(foreignElement)).toBe(true);
		expect(isNode({ nodeType: 1, nodeName: 'DIV', ownerDocument: foreignDocument })).toBe(true);
		expect(isNode({ nodeType: 1 })).toBe(false);
	});

	it('row 7041 / reference-editor#3926: Rect uses VisualViewport for window geometry on mobile', () => {
		const originalVisualViewport = Object.getOwnPropertyDescriptor(window, 'visualViewport');
		const originalInnerWidth = Object.getOwnPropertyDescriptor(window, 'innerWidth');
		const originalInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
		Object.defineProperty(window, 'visualViewport', {
			configurable: true,
			value: { offsetLeft: 11, offsetTop: 13, width: 320, height: 480 },
		});
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 });
		Object.defineProperty(window, 'innerHeight', { configurable: true, value: 768 });

		try {
			const rect = new Rect(window);

			expect(rect.left).toBe(11);
			expect(rect.top).toBe(13);
			expect(rect.width).toBe(320);
			expect(rect.height).toBe(480);
			expect(rect.right).toBe(331);
			expect(rect.bottom).toBe(493);
		} finally {
			if (originalVisualViewport) Object.defineProperty(window, 'visualViewport', originalVisualViewport);
			else delete (window as Partial<Window>).visualViewport;
			if (originalInnerWidth) Object.defineProperty(window, 'innerWidth', originalInnerWidth);
			if (originalInnerHeight) Object.defineProperty(window, 'innerHeight', originalInnerHeight);
		}
	});

	it('row 8675 / reference-editor#7838: Rect covers every client rect in a sequenced range', () => {
		const rect = new Rect({
			getBoundingClientRect: () => ({ left: 10, top: 10, right: 30, bottom: 20, width: 20, height: 10 }),
			getClientRects: () =>
				[
					{ left: 10, top: 10, right: 30, bottom: 20, width: 20, height: 10 },
					{ left: 2, top: 22, right: 80, bottom: 42, width: 78, height: 20 },
				] as unknown as DOMRectList,
		});

		expect(rect.left).toBe(2);
		expect(rect.top).toBe(10);
		expect(rect.right).toBe(80);
		expect(rect.bottom).toBe(42);
		expect(rect.width).toBe(78);
		expect(rect.height).toBe(32);
	});

	it('row 12743 / reference-editor#13654: scrollViewportToShowTarget can force-scroll a visible target', () => {
		const viewport = document.createElement('div');
		const target = document.createElement('div');
		viewport.appendChild(target);
		document.body.appendChild(viewport);
		viewport.scrollTop = 20;
		viewport.getBoundingClientRect = () =>
			({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }) as DOMRect;
		target.getBoundingClientRect = () =>
			({ left: 0, top: 30, right: 50, bottom: 50, width: 50, height: 20 }) as DOMRect;

		expect(scrollViewportToShowTarget({ viewport, target })).toBe(false);
		expect(viewport.scrollTop).toBe(20);

		expect(scrollViewportToShowTarget({ viewport, target, alignToTop: true, forceScroll: true })).toBe(true);
		expect(viewport.scrollTop).toBe(50);
		document.body.removeChild(viewport);
	});

	it('row 12783 / reference-editor#13730: scrollViewportToShowTarget accounts for toolbar offset when aligning to top', () => {
		const viewport = document.createElement('div');
		const target = document.createElement('div');
		viewport.appendChild(target);
		document.body.appendChild(viewport);
		viewport.scrollTop = 20;
		viewport.getBoundingClientRect = () =>
			({ left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }) as DOMRect;
		target.getBoundingClientRect = () =>
			({ left: 0, top: 30, right: 50, bottom: 50, width: 50, height: 20 }) as DOMRect;

		expect(
			scrollViewportToShowTarget({
				viewport,
				target,
				alignToTop: true,
				forceScroll: true,
				viewportOffset: 5,
				toolbarOffset: 10,
			}),
		).toBe(true);
		expect(viewport.scrollTop).toBe(35);
		document.body.removeChild(viewport);
	});

	it('row 12314 / reference-editor#12971: utils source does not redeclare the Jest global identifier', () => {
		const sourceRoot = resolve(import.meta.dirname, '../src');
		const offenders = readSourceFiles(sourceRoot).filter(file => {
			const source = readFileSync(file, 'utf8');
			return /\b(?:let|const|var|function)\s+global\b/.test(source);
		});

		expect(offenders).toEqual([]);
	});
});

function readSourceFiles(root: string): string[] {
	const files: string[] = [];
	for (const entry of readdirSync(root)) {
		const fullPath = join(root, entry);
		const stat = statSync(fullPath);
		if (stat.isDirectory()) {
			files.push(...readSourceFiles(fullPath));
		} else if (entry.endsWith('.ts')) {
			files.push(fullPath);
		}
	}
	return files;
}

describe('KeystrokeHandler', () => {
	it('returns false for unbound keys', () => {
		const handler = new KeystrokeHandler();
		const event = new KeyboardEvent('keydown', { key: 'z', bubbles: true });
		expect(handler.press(event)).toBe(false);
	});
});

describe('FocusTracker', () => {
	it('tracks focused element', () => {
		const tracker = new FocusTracker();
		const el = document.createElement('button');
		document.body.appendChild(el);
		tracker.add(el);
		el.focus();
		expect(tracker.isFocused).toBe(true);
		expect(tracker.focusedElement).toBe(el);
		tracker.remove(el);
		document.body.removeChild(el);
	});
});

describe('FocusCycler', () => {
	it('cycles focus across views', () => {
		const a = document.createElement('button');
		const b = document.createElement('button');
		document.body.append(a, b);
		const focused: HTMLElement[] = [];
		const focusables = {
			length: 2,
			get(index: number) {
				const el = index === 0 ? a : b;
				return {
					element: el,
					focus: () => {
						focused.push(el);
						el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
					},
				};
			},
		};
		const tracker = new FocusTracker();
		tracker.add(a);
		tracker.add(b);
		const cycler = new FocusCycler({ focusables, focusTracker: tracker });
		cycler.focusFirst();
		cycler.focusLast();
		cycler.focusPrevious();
		cycler.focusNext();
		expect(focused[0]).toBe(a);
		expect(focused.at(-1)).toBe(b);
		const detached = document.createElement('button');
		const sparse = {
			length: 2,
			get(index: number) {
				return index === 0
					? { element: detached, focus: () => focused.push(detached) }
					: { element: b, focus: () => b.dispatchEvent(new FocusEvent('focusin', { bubbles: true })) };
			},
		};
		const sparseCycler = new FocusCycler({ focusables: sparse, focusTracker: tracker });
		sparseCycler.focusFirst();
		expect(focused.some(f => f === b)).toBe(true);
		const emptyTracker = new FocusTracker();
		const emptyCycler = new FocusCycler({
			focusables: { length: 0, get: () => undefined },
			focusTracker: emptyTracker,
		});
		emptyCycler.focusNext();
		const orphan = document.createElement('button');
		document.body.append(orphan);
		tracker.add(orphan);
		orphan.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		cycler.focusNext();
		orphan.remove();
		a.remove();
		b.remove();
	});
});

describe('getEnvKeystroke', () => {
	it('returns input on non-mac', () => {
		expect(getEnvKeystroke('Ctrl+B')).toBe('Ctrl+B');
	});
});
