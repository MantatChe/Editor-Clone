// SPDX-License-Identifier: MIT

import { conversion, model } from '@editor-clone/engine';
import Editor, { type EditorCreateConfig } from '../src/editor.js';

/**
 * Minimal schema + converters for core integration tests.
 */
export function registerParagraphConverters(conv: conversion.Conversion): void {
	conv.for('upcast').elementToElement({ view: 'p', model: 'paragraph' });
	conv.for('dataDowncast').elementToElement({ view: 'p', model: 'paragraph' });
	conv.for('editingDowncast').elementToElement({ view: 'p', model: 'paragraph' });
}

export function createTestModel(): model.Document {
	const doc = new model.Document();
	doc.createRoot();
	doc.schema.register('paragraph', { inheritAllFrom: '$block' });
	return doc;
}

export class TestEditor extends Editor {
	static async create(config: EditorCreateConfig = {}): Promise<TestEditor> {
		const editor = new TestEditor(config);
		registerParagraphConverters(editor.conversion);
		await editor._bootstrap(config.plugins);
		return editor;
	}
}
