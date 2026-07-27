// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { EditorCloneError } from '@editor-clone/utils';
import { Element, Text } from '../../src/model/index.js';
import DataController from '../../src/controller/datacontroller.js';
import { createControllerTestStack } from './_helpers.js';

describe('DataController input limits', () => {
	it('rejects oversized setData input before mutating the model', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion, undefined, {
			inputLimits: { maxInputBytes: 8 },
		});

		expect(() => dc.set('<p>abcdef</p>')).toThrow(EditorCloneError);
		expect(model.getRoot('main')!.isEmpty).toBe(true);
	});

	it('allows normal data within the configured limits', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion, undefined, {
			inputLimits: { maxInputBytes: 128, maxHtmlNodes: 8, maxTreeDepth: 4 },
		});

		dc.set('<p>ok</p>');

		const root = model.getRoot('main')!;
		const paragraph = root.getChild(0) as Element;
		expect(paragraph.name).toBe('paragraph');
		expect((paragraph.getChild(0) as Text).data).toBe('ok');
	});

	it('rejects too many HTML elements before sanitize/parse can grow unbounded', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion, undefined, {
			inputLimits: { maxInputBytes: 1024, maxHtmlNodes: 1, maxTreeDepth: 10 },
		});

		expect(() => dc.set('<p><span>x</span></p>')).toThrow(EditorCloneError);
		expect(model.getRoot('main')!.isEmpty).toBe(true);
	});

	it('rejects excessive HTML nesting depth', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion, undefined, {
			inputLimits: { maxInputBytes: 1024, maxHtmlNodes: 20, maxTreeDepth: 2 },
		});

		expect(() => dc.set('<div><div><div>x</div></div></div>')).toThrow(EditorCloneError);
		expect(model.getRoot('main')!.isEmpty).toBe(true);
	});
});
