// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Conversion } from '../../src/conversion/index.js';
import { Document } from '../../src/model/index.js';
import { AttributeElement, ContainerElement, ViewDocument, ViewText } from '../../src/view/index.js';

describe('reverse exact row 29821 — opt-in merging of non-editable inline siblings', () => {
	it('merges adjacent identical contenteditable=false format elements when requested', () => {
		const { paragraph } = createCustomDeleteView([
			{ data: 'one', variant: 'same' },
			{ data: 'two', variant: 'same' },
		], true);

		expect(paragraph.childCount).toBe(1);
		const merged = paragraph.getChild(0) as AttributeElement;
		expect(merged.name).toBe('del');
		expect(merged.getAttribute('contenteditable')).toBe('false');
		expect(merged.childCount).toBe(2);
		expect([...merged.getChildren()].map(child => (child as ViewText).data).join('')).toBe('onetwo');
	});

	it('does not merge wrappers whose attributes differ', () => {
		const { paragraph } = createCustomDeleteView([
			{ data: 'one', variant: 'first' },
			{ data: 'two', variant: 'second' },
		], true);

		expect(paragraph.childCount).toBe(2);
		expect((paragraph.getChild(0) as AttributeElement).getAttribute('data-variant')).toBe('first');
		expect((paragraph.getChild(1) as AttributeElement).getAttribute('data-variant')).toBe('second');
	});

	it('keeps historical separate-wrapper behavior unless merging is explicitly enabled', () => {
		const { paragraph } = createCustomDeleteView([
			{ data: 'one', variant: 'same' },
			{ data: 'two', variant: 'same' },
		], false);

		expect(paragraph.childCount).toBe(2);
	});
});

function createCustomDeleteView(
	parts: ReadonlyArray<{ data: string; variant: string }>,
	mergeSiblings: boolean,
): { paragraph: ContainerElement } {
	const conversion = new Conversion();
	conversion.for('editingDowncast').elementToElement({ model: 'paragraph', view: 'p' });
	for (const variant of new Set(parts.map(part => part.variant))) {
		const modelKey = `customDelete:${variant}`;
		conversion.for('editingDowncast').attributeToElement({
			model: { key: modelKey, value: true },
			view: (_value, { writer }) =>
				writer.createAttributeElement(
					'del',
					10,
					{
						contenteditable: 'false',
						'data-variant': variant,
					},
					{
						renderUnsafeAttributes: ['contenteditable'],
					},
				),
			mergeSiblings,
		});
	}

	const model = new Document();
	const root = model.createRoot();
	model.change(writer => {
		const paragraph = writer.createElement('paragraph');
		writer.append(paragraph, root);
		for (const part of parts) {
			writer.append(
				writer.createText(part.data, {
					[`customDelete:${part.variant}`]: true,
				}),
				paragraph,
			);
		}
	});

	const viewDocument = new ViewDocument();
	const viewRoot = viewDocument.createRoot('main');
	conversion.syncModelRootToView(model, viewDocument, viewRoot, 'main', conversion.editingDowncast);

	return { paragraph: viewRoot.getChild(0) as ContainerElement };
}
