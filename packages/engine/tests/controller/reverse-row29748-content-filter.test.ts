// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import DataController from '../../src/controller/datacontroller.js';
import HtmlDataProcessor from '../../src/dataprocessor/htmldataprocessor.js';
import { ContainerElement, ViewText } from '../../src/view/index.js';
import { createControllerTestStack } from './_helpers.js';

describe('reverse row 29748 / source content filtering', () => {
	it('applies ordered remove and replace rules before HTML parsing', () => {
		const processor = new HtmlDataProcessor();
		processor.filterContent([{ pattern: /\r?\n/g }, { pattern: /\{\{secret\}\}/g, replacement: '[redacted]' }]);

		const fragment = processor.toView('<p>A\n{{secret}}B</p>');
		const paragraph = fragment.getChild(0) as ContainerElement;

		expect((paragraph.getChild(0) as ViewText).data).toBe('A[redacted]B');
		expect(processor.hasContentFilters).toBe(true);
	});

	it('disables the simple-paragraph bypass while filters are active and can reset them', () => {
		const { model, conversion } = createControllerTestStack();
		const processor = new HtmlDataProcessor();
		const controller = new DataController(model, conversion, processor);
		controller.init();

		processor.filterContent([{ pattern: /\n/g }]);
		controller.set('<p>One\nTwo</p>');
		expect(controller.get()).toBe('<p>OneTwo</p>');

		processor.filterContent([]);
		expect(processor.hasContentFilters).toBe(false);
		controller.set('<p>Three\nFour</p>');
		expect(controller.get()).toBe('<p>Three\nFour</p>');
	});
});
