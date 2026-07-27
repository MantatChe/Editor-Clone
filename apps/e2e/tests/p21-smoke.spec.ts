// SPDX-License-Identifier: MIT

import { expect, test } from '@playwright/test';
import { HeadlessEditor } from '@editor-clone/headless-editor';
import { documentFromJson, documentToJson, validateJsonDocument } from '@editor-clone/json-data';
import { EditorCloneReactEditor, useEditorCloneCommand as useReactCommand } from '@editor-clone/react';
import { renderEditorHtml, renderHtml } from '@editor-clone/static-renderer';
import { EditorCloneVueEditor, useEditorCloneCommand as useVueCommand } from '@editor-clone/vue';

test.describe('P21 phase smoke — headless runtime and host adapters', () => {
	test('P21/S01/headless-editor-data-runtime - headless editor creates and mutates data without UI chrome', async () => {
		const editor = await HeadlessEditor.create('<p>Headless <strong>runtime</strong></p>');
		try {
			expect(editor.getData()).toBe('<p>Headless <strong>runtime</strong></p>');
			expect(editor.editableElement).toBeNull();
			expect(editor.commands.has('bold')).toBe(true);
		} finally {
			await editor.destroy();
		}
	});

	test('P21/S04/static-renderer - renderHtml reuses the data pipeline deterministically', async () => {
		await expect(renderHtml('<p>Static <em>render</em></p>')).resolves.toBe('<p>Static <em>render</em></p>');
	});

	test('P21/S05/json-document-format - JSON envelope validates and hydrates a model document', async () => {
		const editor = await HeadlessEditor.create('<p>JSON body</p>');
		try {
			const json = documentToJson(editor.model);
			expect(validateJsonDocument(json).ok).toBe(true);
			const restored = documentFromJson(json);
			expect(restored.getRoot('main')?.childCount).toBe(1);
		} finally {
			await editor.destroy();
		}
	});

	test('P21/S02/react-adapter - React adapter exposes component and command hook helpers', () => {
		expect(typeof EditorCloneReactEditor).toBe('object');
		expect(typeof useReactCommand).toBe('function');
	});

	test('P21/S03/vue-adapter - Vue adapter exposes component and command composable helpers', async () => {
		expect(typeof EditorCloneVueEditor).toBe('object');
		expect(typeof useVueCommand).toBe('function');
		const editor = await HeadlessEditor.create('<p>Adapter render</p>');
		try {
			expect(renderEditorHtml(editor)).toBe('<p>Adapter render</p>');
		} finally {
			await editor.destroy();
		}
	});
});
