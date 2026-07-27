// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { getBrowserEngine, supportsInputEvent, supportsInputTargetRanges } from '../../src/env/capabilities.js';

describe('env/capabilities', () => {
	it('detects a browser engine in happy-dom', () => {
		expect(['blink', 'webkit', 'gecko', 'unknown']).toContain(getBrowserEngine());
	});

	it('reports Input Events support in happy-dom', () => {
		expect(supportsInputEvent()).toBe(true);
		expect(supportsInputTargetRanges()).toBe(typeof InputEvent.prototype.getTargetRanges === 'function');
	});
});
