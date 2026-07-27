// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../src/index.js';
import { TestEditor } from './_helpers.js';

describe('reverse row 20074 / reference-editor#20074', () => {
	it('preserves separate tbody sections during data round-trip', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /^(?:tbody|thead|tfoot)$/u, attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Table, GeneralHtmlSupport],
		);
		editor.setData(
			'<table><thead><tr><th>Year</th></tr></thead>' +
				'<tbody data-section="research"><tr><td>Research</td></tr></tbody>' +
				'<tbody data-section="sales"><tr><td>Sales</td></tr></tbody></table>',
		);

		expect(editor.getData()).toBe(
			'<table><thead><tr><th scope="col"><p>Year</p></th></tr></thead>' +
				'<tbody data-section="research"><tr><td><p>Research</p></td></tr></tbody>' +
				'<tbody data-section="sales"><tr><td><p>Sales</p></td></tr></tbody></table>',
		);
		await editor.destroy();
	});
});
