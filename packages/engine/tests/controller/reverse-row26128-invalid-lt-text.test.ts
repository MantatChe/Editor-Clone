// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import DataController from '../../src/controller/datacontroller.js';
import { createControllerTestStack } from './_helpers.js';

describe('reverse row 26128 / tinymce#3463 invalid less-than source text', () => {
	it('preserves non-markup less-than runs as text instead of dropping the source payload', () => {
		const { model, conversion } = createControllerTestStack();
		const data = new DataController(model, conversion);

		data.set('<p><4 blah blah blah blah blah blah blah <7 blah blah blah blah blah blah blah</p>');

		expect(data.get()).toBe('<p>&lt;4 blah blah blah blah blah blah blah &lt;7 blah blah blah blah blah blah blah</p>');
	});
});
