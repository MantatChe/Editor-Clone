// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing } from '@editor-clone/basic-styles';
import { Paragraph } from '@editor-clone/paragraph';
import { createControllerTestStack, normalizeHtml } from './_helpers.js';
import DataController from '../../src/controller/datacontroller.js';

describe('DataController.insertHtml', () => {
	it('inserts a paragraph through upcast at the selection', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p></p>');
		dc.insertHtml('<p>hello</p>');
		expect(dc.get()).toBe('<p>hello</p>');
	});

	it('row 19298 / slate#5429: empty-block fragment insertion leaves the caret after the fragment', () => {
		const { model, conversion } = createControllerTestStack();
		const dc = new DataController(model, conversion);
		dc.set('<p></p>');
		dc.insertHtml('<p>hello</p>');

		const paragraph = model.getRoot('main')?.getChild(0);
		expect(paragraph).toBeTruthy();
		expect(model.selection.getFirstPosition()?.parent).toBe(paragraph);
		expect(model.selection.getFirstPosition()?.offset).toBe(paragraph?.maxOffset);
	});

	it('inserts bold HTML when BoldEditing converters are registered', async () => {
		const { Editor } = await import('@editor-clone/core');
		class Harness extends Editor {
			constructor() {
				super({ initialData: '<p></p>' });
			}
			static async create(): Promise<Harness> {
				const editor = new Harness();
				await editor._bootstrap([Paragraph, BoldEditing]);
				return editor;
			}
		}
		const editor = await Harness.create();
		editor.data.insertHtml('<p>Paste <strong>bold</strong> text</p>');
		expect(normalizeHtml(editor.getData())).toBe('<p>Paste <strong>bold</strong> text</p>');
		await editor.destroy();
	});

	it('replaces an empty target paragraph with a different pasted block type', () => {
		const { model, conversion } = createControllerTestStack();
		model.schema.register('heading1', { inheritAllFrom: '$block' });
		conversion.for('upcast').elementToElement({ view: 'h1', model: 'heading1' });
		conversion.for('dataDowncast').elementToElement({ view: 'h1', model: 'heading1' });
		const dc = new DataController(model, conversion);
		dc.set('<p></p>');
		dc.insertHtml('<h1>Title</h1>');
		expect(dc.get()).toBe('<h1>Title</h1>');
	});

	it('drops inter-block whitespace text nodes when inserting block HTML', () => {
		const { model, conversion } = createControllerTestStack();
		model.schema.register('testBlockWidget', { inheritAllFrom: '$blockObject' });
		conversion.for('upcast').elementToElement({ view: 'figure', model: 'testBlockWidget' });
		conversion.for('dataDowncast').elementToElement({
			model: 'testBlockWidget',
			view: (_element, { writer }) => writer.createContainerElement('figure', { 'data-test-block': 'true' }),
		});

		const dc = new DataController(model, conversion);
		dc.set('<p></p>');
		dc.insertHtml('<figure></figure>\n\t\n<figure></figure>');

		expect(dc.get()).toBe(
			'<p></p><figure data-test-block="true"></figure><figure data-test-block="true"></figure>',
		);
	});

	it('replaces selected text with inline nodes from pasted block html', async () => {
		const { Editor } = await import('@editor-clone/core');
		class Harness extends Editor {
			constructor() {
				super({ initialData: '<p>Before target after</p>' });
			}
			static async create(): Promise<Harness> {
				const editor = new Harness();
				await editor._bootstrap([Paragraph, BoldEditing]);
				return editor;
			}
		}

		const editor = await Harness.create();
		editor.model.change(writer => {
			const paragraph = editor.model.getRoot('main')!.getChild(0)!;
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 7), writer.createPositionAt(paragraph, 13)),
			);
		});

		editor.data.insertHtml('<p><strong>replacement</strong></p>');
		expect(normalizeHtml(editor.getData())).toBe('<p>Before <strong>replacement</strong> after</p>');
		await editor.destroy();
	});
});
