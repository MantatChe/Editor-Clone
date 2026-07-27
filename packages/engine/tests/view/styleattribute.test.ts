// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { ViewDocument, DowncastWriter, setMergedStyleAttribute } from '../../src/view/index.js';

describe('setMergedStyleAttribute', () => {
	it('sets non-empty style strings', () => {
		const doc = new ViewDocument();
		const writer = new DowncastWriter(doc);
		const el = writer.createContainerElement('p');
		setMergedStyleAttribute(writer, el, 'color:red');
		expect(el.getAttribute('style')).toBe('color:red');
	});

	it('removes the attribute instead of writing style=""', () => {
		const doc = new ViewDocument();
		const writer = new DowncastWriter(doc);
		const el = writer.createContainerElement('p');
		writer.setAttribute(el, 'style', 'width:120px');
		setMergedStyleAttribute(writer, el, '');
		expect(el.hasAttribute('style')).toBe(false);
	});

	it('treats whitespace-only style as empty', () => {
		const doc = new ViewDocument();
		const writer = new DowncastWriter(doc);
		const el = writer.createContainerElement('p');
		writer.setAttribute(el, 'style', 'width:120px');
		setMergedStyleAttribute(writer, el, '  \t  ');
		expect(el.hasAttribute('style')).toBe(false);
	});
});
