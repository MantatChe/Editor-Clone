// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalLocalStorageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');

afterEach(() => {
	vi.unstubAllGlobals();
	if (originalWindowDescriptor) {
		Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
	} else {
		Reflect.deleteProperty(globalThis, 'window');
	}
	if (originalLocalStorageDescriptor) {
		Object.defineProperty(globalThis, 'localStorage', originalLocalStorageDescriptor);
	} else {
		Reflect.deleteProperty(globalThis, 'localStorage');
	}
});

describe('input probes environment guards', () => {
	it('does not touch Node native localStorage while importing outside a browser window', async () => {
		let globalLocalStorageReads = 0;
		vi.resetModules();
		vi.stubGlobal('window', undefined);
		Object.defineProperty(globalThis, 'localStorage', {
			configurable: true,
			get() {
				globalLocalStorageReads += 1;
				return undefined;
			},
		});

		const debug = await import('../../src/debug/inputprobes.js?no-window');

		expect(debug.isInputProbesEnabled()).toBe(false);
		expect(globalLocalStorageReads).toBe(0);
	});

	it('does not touch browser-storage accessors when running under Node workers', async () => {
		let windowLocalStorageReads = 0;
		vi.resetModules();
		vi.stubGlobal('window', {
			get localStorage() {
				windowLocalStorageReads += 1;
				return undefined;
			},
		});

		const debug = await import('../../src/debug/inputprobes.js?node-worker');

		expect(debug.isInputProbesEnabled()).toBe(false);
		expect(windowLocalStorageReads).toBe(0);
	});
});
