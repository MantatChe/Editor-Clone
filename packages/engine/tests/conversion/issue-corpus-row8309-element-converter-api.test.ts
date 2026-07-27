// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '../../src/index.js';
import { Conversion } from '../../src/conversion/index.js';

describe('issue corpus row 8309 / reference-editor#7334', () => {
	it('passes the upcast conversion API to a one-way element converter model callback', () => {
		const conversion = new Conversion();
		let receivedApi: unknown;
		conversion.for('upcast').elementToElement({
			view: 'article',
			model: (_element, api) => {
				receivedApi = api;
				expect(api.writer).toBeDefined();
				expect(api.consumable).toBeDefined();
				return 'paragraph';
			},
		});

		const viewDocument = new view.ViewDocument();
		const article = new view.ContainerElement(viewDocument, 'article');
		article._appendChild(new view.ViewText(viewDocument, 'content'));
		const fragment = new view.ViewDocumentFragment();
		fragment._appendChild(article);
		const document = new model.Document();
		const root = document.createRoot();

		document.change(writer => {
			conversion.upcast.convert(fragment, writer, root);
		});

		expect(receivedApi).toBeDefined();
		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect(((root.getChild(0) as model.Element).getChild(0) as model.Text).data).toBe('content');
	});
});
