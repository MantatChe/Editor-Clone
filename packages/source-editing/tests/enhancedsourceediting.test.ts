// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { Paragraph } from '@editor-clone/paragraph';
import {
	ENHANCED_SOURCE_EDITING_COMMAND,
	EnhancedSourceEditing,
	EnhancedSourceEditingEditing,
	assertSourceEditingConfigCompatible,
	validateHtmlSource,
} from '../src/index.js';

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../tests/fixtures/source-editing/enhanced');

function readFixture(...parts: string[]): string {
	return readFileSync(resolve(FIXTURE_ROOT, ...parts), 'utf8').trim();
}

describe('validateHtmlSource', () => {
	it('rejects script tags', () => {
		expect(validateHtmlSource(readFixture('invalid/script-tag', 'input.html')).valid).toBe(false);
	});

	it('accepts basic paragraph HTML', () => {
		expect(validateHtmlSource(readFixture('basic-paragraph', 'input.html')).valid).toBe(true);
	});
});

describe('EnhancedSourceEditing ClassicEditor integration', () => {
	let container: HTMLDivElement;
	let wrapper: HTMLDivElement | null = null;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
		if (wrapper?.parentNode) wrapper.parentNode.removeChild(wrapper);
		wrapper = null;
	});

	async function createEditor(initialData: string): Promise<ClassicEditor> {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, EnhancedSourceEditing],
			toolbar: { items: [ENHANCED_SOURCE_EDITING_COMMAND] },
			initialData,
		});
		return editor;
	}

	function getModal(editorInstance: ClassicEditor): HTMLElement {
		const modal = editorInstance.ui.view.element?.ownerDocument.body.querySelector(
			'.ck-enhanced-source-editing-modal',
		);
		expect(modal).toBeTruthy();
		return modal as HTMLElement;
	}

	it('round-trips basic-paragraph fixture through apply', async () => {
		const editorInstance = await createEditor(readFixture('basic-paragraph', 'input.html'));
		const prior = editorInstance.getData();

		editorInstance.execute(ENHANCED_SOURCE_EDITING_COMMAND);
		const modal = getModal(editorInstance);
		expect(modal.hidden).toBe(false);

		const apply = modal.querySelector('button.ck-button-action') as HTMLButtonElement;
		apply.click();

		expect(modal.hidden).toBe(true);
		expect(editorInstance.getData()).toBe(prior);
	});

	it('row 13580 / reference-editor#14967: enhanced source editing mounts a CodeMirror editor for HTML source', async () => {
		const editorInstance = await createEditor('<p>Highlighted source</p>');

		editorInstance.execute(ENHANCED_SOURCE_EDITING_COMMAND);
		const modal = getModal(editorInstance);
		const codeMirror = modal.querySelector<HTMLElement>('.cm-editor');

		expect(codeMirror).toBeTruthy();
		expect(codeMirror?.textContent).toContain('Highlighted source');
	});

	it('shows validation error and keeps data for invalid script-tag fixture', async () => {
		const editorInstance = await createEditor('<p>Safe</p>');
		const prior = editorInstance.getData();
		const editing = editorInstance.plugins.get('EnhancedSourceEditingEditing') as EnhancedSourceEditingEditing;

		editorInstance.execute(ENHANCED_SOURCE_EDITING_COMMAND);
		const modal = getModal(editorInstance);
		editing.controller.modalView?.setValue(readFixture('invalid/script-tag', 'input.html'));

		const apply = modal.querySelector('button.ck-button-action') as HTMLButtonElement;
		apply.click();

		expect(modal.hidden).toBe(false);
		expect(modal.querySelector('.ck-enhanced-source-editing-modal__error')?.textContent).toContain('Script tags');
		expect(editorInstance.getData()).toBe(prior);
	});

	it('reverse row 29000 / tinymce#7814: source modal mounts outside the editor stacking context', async () => {
		wrapper = document.createElement('div');
		Object.assign(wrapper.style, {
			position: 'relative',
			zIndex: '1',
			transform: 'translateZ(0)',
		});
		document.body.appendChild(wrapper);
		container = document.createElement('div');
		wrapper.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, EnhancedSourceEditing],
			toolbar: { items: [ENHANCED_SOURCE_EDITING_COMMAND] },
			initialData: '<p>Stacking</p>',
		});

		editor.execute(ENHANCED_SOURCE_EDITING_COMMAND);
		const modal = getModal(editor);

		expect(modal.parentElement).toBe(document.body);
		expect(editor.ui.view.element?.contains(modal)).toBe(false);
		expect(wrapper.contains(modal)).toBe(false);
		expect(modal.style.position).toBe('fixed');
		expect(modal.style.zIndex).toBe('10000');
	});

	it('rejects incompatible plain source editing configuration', () => {
		expect(() => assertSourceEditingConfigCompatible({ enabled: true }, { enabled: true })).toThrow(
			'SourceEditing cannot be enabled together with Enhanced Source Editing (P8-S06).',
		);
	});
});
