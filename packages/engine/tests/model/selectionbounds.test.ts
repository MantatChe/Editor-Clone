// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import Conversion from '../../src/conversion/conversion.js';
import EditingController from '../../src/controller/editingcontroller.js';
import { Document, Element, Position, Range } from '../../src/model/index.js';
import { clampDocumentSelectionToBounds } from '../../src/model/selectionbounds.js';

describe('clampDocumentSelectionToBounds', () => {
	it('clamps an expanded root selection whose end overshoots maxOffset', () => {
		const doc = new Document();
		doc.createRoot();
		const root = doc.getRoot('main')!;

		doc.change(writer => {
			for (let i = 0; i < 3; i++) {
				const paragraph = writer.createElement('paragraph');
				writer.appendText(`p${i}`, paragraph);
				writer.append(paragraph, root);
			}
		});

		let changed = false;
		doc.change(writer => {
			writer.remove(root.getChild(2)!);
			writer.setSelection(
				new Range(Position.fromParentAndOffset(root, 0), Position.fromParentAndOffset(root, 3)),
			);
			changed = clampDocumentSelectionToBounds(writer, doc.selection);
		});

		expect(changed).toBe(true);
		expect(doc.selection.getLastPosition()!.offset).toBe(root.maxOffset);
	});

	it('clamps a text caret that overshoots a shortened paragraph', () => {
		const doc = new Document();
		doc.createRoot();
		const root = doc.getRoot('main')!;

		let paragraph!: Element;
		doc.change(writer => {
			paragraph = writer.createElement('paragraph');
			writer.appendText('Hello world.', paragraph);
			writer.append(paragraph, root);
			writer.setSelection(writer.createPositionAt(paragraph, 12));
		});

		doc.change(writer => {
			writer.remove(writer.createRangeIn(paragraph));
			writer.appendText('Hi', paragraph);
			writer.setSelection(writer.createPositionAt(paragraph, 12));
		});

		expect(doc.selection.getFirstPosition()!.offset).toBeGreaterThan(paragraph.maxOffset);

		doc.change(writer => {
			clampDocumentSelectionToBounds(writer, doc.selection);
		});

		expect(doc.selection.getFirstPosition()!.offset).toBe(paragraph.maxOffset);
	});

	it('registers automatically on EditingController and fixes stale ranges after change', () => {
		const doc = new Document();
		doc.createRoot();
		const conversion = new Conversion();
		conversion.for('editingDowncast').elementToElement({ model: 'paragraph', view: 'p' });
		const editing = new EditingController(doc, conversion);
		editing.init();

		const root = doc.getRoot('main')!;
		doc.change(writer => {
			for (let i = 0; i < 4; i++) {
				const paragraph = writer.createElement('paragraph');
				writer.appendText(`block-${i}`, paragraph);
				writer.append(paragraph, root);
			}
		});

		doc.change(writer => {
			writer.remove(root.getChild(3)!);
			writer.setSelection(
				new Range(Position.fromParentAndOffset(root, 1), Position.fromParentAndOffset(root, 4)),
			);
		});

		expect(doc.selection.getLastPosition()!.offset).toBe(root.maxOffset);
		editing.destroy();
	});
});
