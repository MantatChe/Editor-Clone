// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ViewDocument } from '../../src/view/index.js';

describe('reverse row 20097 / reference-editor#20097', () => {
	it('returns all view roots in insertion order', () => {
		const document = new ViewDocument();
		const main = document.createRoot('main');
		const header = document.createRoot('header');

		expect(document.getRoots()).toEqual([main, header]);
	});
});
