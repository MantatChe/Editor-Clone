// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { BoldEditing } from '@editor-clone/basic-styles';
import { CodeBlock } from '@editor-clone/code-block';
import { Paragraph } from '@editor-clone/paragraph';
import { TodoList } from '@editor-clone/todo-list';
import {
	Clipboard,
	detectMarkdownPlainText,
	parseMarkdownPaste,
	assertPasteMarkdownConfigCompatible,
} from '../src/index.js';

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../tests/fixtures/markdown-paste');

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, BoldEditing, Clipboard],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function readFixture(caseName: string, fileName: string): string {
	return readFileSync(resolve(FIXTURE_ROOT, caseName, fileName), 'utf8').trim();
}

function createPlainPasteEvent(text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('detectMarkdownPlainText', () => {
	it('detects inline and block Markdown markers', () => {
		expect(detectMarkdownPlainText('**bold** text')).toBe(true);
		expect(detectMarkdownPlainText('# Heading')).toBe(true);
		expect(detectMarkdownPlainText('plain sentence')).toBe(false);
	});
});

describe('parseMarkdownPaste', () => {
	it('parses mixed-inline fixture to semantic HTML', () => {
		const html = parseMarkdownPaste(readFixture('mixed-inline', 'input.md'));
		expect(html).toContain('<strong>bold</strong>');
	});
});

describe('PasteMarkdownEditing integration', () => {
	it('pastes mixed-inline Markdown through the HTML import pipeline', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const event = createPlainPasteEvent(readFixture('mixed-inline', 'input.md'));

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(readFixture('mixed-inline', 'expected-output.html'));
		await editor.destroy();
	});

	it('pastes fenced code Markdown as pre/code HTML', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
			},
			[Paragraph, CodeBlock, Clipboard],
		);
		const event = createPlainPasteEvent(readFixture('fenced-code', 'input.md'));

		editor.editing.view.fire('paste', event);

		expect(editor.getData()).toBe(readFixture('fenced-code', 'expected-output.html'));
		await editor.destroy();
	});

	it('maps GFM task markers to todo lists when TodoList is loaded', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
			},
			[Paragraph, TodoList, Clipboard],
		);
		const event = createPlainPasteEvent(readFixture('gfm-tasks', 'input.md'));

		editor.editing.view.fire('paste', event);

		expect(editor.getData()).toBe(readFixture('gfm-tasks', 'expected-output.html'));
		await editor.destroy();
	});

	it('rejects incompatible Markdown I/O configuration', () => {
		expect(() => assertPasteMarkdownConfigCompatible({ pasteMarkdown: true }, { enabled: true })).toThrow(
			'PasteMarkdown cannot be enabled together with Markdown I/O (P8-S04).',
		);
	});
});
