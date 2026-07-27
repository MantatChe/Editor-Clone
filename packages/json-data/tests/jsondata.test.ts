// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { HeadlessEditor } from '@editor-clone/headless-editor';
import { documentFromJson, documentToJson, validateJsonDocument } from '../src/index.js';

describe('JSON document data format', () => {
	it('exports a versioned JSON document separate from HTML and imports it back', async () => {
		const editor = await HeadlessEditor.create('<p><strong>Hello</strong> JSON</p>');

		const json = documentToJson(editor.model);
		expect(json.format).toBe('editor-clone-document');
		expect(json.formatVersion).toBe(1);
		expect(JSON.stringify(json)).not.toContain('<p>');

		const document = documentFromJson(json);
		expect(document.toSnapshot()).toEqual(editor.model.toSnapshot());

		await editor.destroy();
	});

	it('rejects unknown unsafe shapes with a recoverable validation result', () => {
		const result = validateJsonDocument(
			JSON.parse(`{
				"format": "editor-clone-document",
				"formatVersion": 1,
				"document": {
					"schemaVersion": 1,
					"version": 0,
					"roots": {
						"main": {
							"__nodeType": "rootElement",
							"rootName": "main",
							"name": "$root",
							"attributes": { "__proto__": "nope" },
							"children": []
						}
					},
					"markers": []
				}
			}`),
		);

		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.reason).toContain('engine:snapshot-invalid');
		}
	});
});
