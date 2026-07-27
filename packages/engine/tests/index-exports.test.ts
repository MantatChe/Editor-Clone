// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { MarkerCollection, model, view } from '../src/index.js';

describe('engine public index exports', () => {
	it('row 11730 / reference-editor#12130: exposes MarkerCollection from the package entry point', () => {
		expect(MarkerCollection).toBe(model.MarkerCollection);
	});

	it('row 13046 / reference-editor#14158: exports ViewTreeWalker from the view namespace', () => {
		expect(view.ViewTreeWalker).toBe(view.TreeWalker);
	});
});
