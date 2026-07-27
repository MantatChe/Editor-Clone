// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { AttributeElement, ContainerElement, ViewDocument, ViewPosition, ViewRange, ViewText } from '../../src/view/index.js';

describe('ViewRange#getTrimmed', () => {
	it('row 11845 / reference-editor#12303: trims fully-selected nested wrappers from the docs example', () => {
		const doc = new ViewDocument();
		const root = doc.createRoot('main');
		const firstParagraph = new ContainerElement(doc, 'p');
		firstParagraph._appendChild(new ViewText(doc, 'Foo'));
		const secondParagraph = new ContainerElement(doc, 'p');
		const bold = new AttributeElement(doc, 'b', 10);
		bold._appendChild(new ViewText(doc, 'Bar'));
		secondParagraph._appendChild(bold);
		root._appendChild(firstParagraph);
		root._appendChild(secondParagraph);

		const range = new ViewRange(new ViewPosition(root, 1), new ViewPosition(secondParagraph, secondParagraph.maxOffset));
		const trimmed = range.getTrimmed();

		expect(trimmed.start.parent).toBe(bold);
		expect(trimmed.start.offset).toBe(0);
		expect(trimmed.end.parent).toBe(bold);
		expect(trimmed.end.offset).toBe(3);
		expect(range.start.parent).toBe(root);
		expect(range.end.parent).toBe(secondParagraph);
	});
});
