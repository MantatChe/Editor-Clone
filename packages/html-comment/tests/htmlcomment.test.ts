// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Editor, Plugin, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { dataprocessor, view } from '@editor-clone/engine';
import { FullPageHtml } from '@editor-clone/full-page-html';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '../../list/src/index.js';
import { Table } from '../../table/src/index.js';
import { HtmlComment } from '../src/index.js';

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../tests/fixtures/html-comments');

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, HtmlComment],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function readFixture(caseName: string, fileName: string): string {
	return readFileSync(resolve(FIXTURE_ROOT, caseName, fileName), 'utf8').trim();
}

class PassthroughDataProcessor implements dataprocessor.DataProcessor {
	constructor(readonly innerProcessor: dataprocessor.DataProcessor) {}

	toView(data: string): view.ViewDocumentFragment {
		return this.innerProcessor.toView(data);
	}

	toData(viewFragment: view.ViewDocumentFragment | view.ViewElement): string {
		return this.innerProcessor.toData(viewFragment);
	}

	registerRawContentMatcher(matcher: dataprocessor.RawContentMatcher): void {
		this.innerProcessor.registerRawContentMatcher(matcher);
	}

	useFillerType(type: dataprocessor.FillerType): void {
		this.innerProcessor.useFillerType(type);
	}
}

class LateProcessorWrapper extends Plugin {
	static override readonly pluginName = 'LateProcessorWrapper';

	override init(): void {
		this.editor.data.useProcessor(new PassthroughDataProcessor(this.editor.data.processor));
	}
}

describe('HtmlCommentEditing integration', () => {
	it('preserves inline HTML comments inside paragraphs', async () => {
		const editor = await TestEditor.create();
		editor.setData(readFixture('inline-paragraph', 'input.html'));
		expect(editor.getData()).toBe(readFixture('inline-paragraph', 'expected-output.html'));
		await editor.destroy();
	});

	it('strips IE conditional comments by default', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Text<!--[if IE]>legacy<![endif]-->Tail</p>');
		expect(editor.getData()).toBe('<p>TextTail</p>');
		await editor.destroy();
	});

	it('row 12217 / reference-editor#12813: skips HTML comments unless the HtmlComment plugin enables preservation', async () => {
		const editor = await TestEditor.create({}, [Paragraph]);

		editor.setData('<!-- leading --><p>Text</p><!-- trailing -->');

		expect(editor.getData()).toBe('<p>Text</p>');
		await editor.destroy();
	});

	it('preserves comments when a later plugin swaps in a wrapped HTML data processor', async () => {
		const editor = await TestEditor.create({ fullPageHtml: { enabled: true } }, [
			Paragraph,
			HtmlComment,
			FullPageHtml,
			LateProcessorWrapper,
		]);

		editor.setData(readFixture('inline-paragraph', 'input.html'));

		expect(editor.getData()).toContain('<!-- note -->');
		expect(editor.getData()).toContain('Before');
		expect(editor.getData()).toContain('After');
		await editor.destroy();
	});

	it('row 10302 / reference-editor#10116: preserves a comment inside an empty table cell without crashing', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, HtmlComment]);

		editor.setData('<table><tr><td><!-- Cell comment --></td></tr></table>');

		expect(() => editor.getData()).not.toThrow();
		expect(editor.getData()).toContain('<!-- Cell comment -->');
		await editor.destroy();
	});

	it('row 11161 / reference-editor#11350: preserves an HTML comment inside a list item without getData errors', async () => {
		const editor = await TestEditor.create({}, [Paragraph, List, HtmlComment]);

		editor.setData('<ul><li>Before<!-- note -->After</li></ul>');

		expect(() => editor.getData()).not.toThrow();
		expect(editor.getData()).toBe('<ul><li>Before<!-- note -->After</li></ul>');
		await editor.destroy();
	});

	it('row 10303 / reference-editor#10117: repeated setData replaces root-boundary comments instead of duplicating them', async () => {
		const editor = await TestEditor.create();

		editor.setData('<!-- Comment --><p>Paragraph</p>');
		editor.setData('<!-- Comment --><p>Paragraph</p>');
		editor.setData('<!-- Comment --><p>Paragraph</p>');

		expect(editor.getData()).toBe('<!-- Comment --><p>Paragraph</p>');
		await editor.destroy();
	});

	it('row 10328 / reference-editor#10152: preserves documents that contain only HTML comments', async () => {
		const editor = await TestEditor.create();

		editor.setData('<!-- First --><!-- Second -->');

		expect(editor.getData()).toBe('<!-- First --><!-- Second -->');
		await editor.destroy();
	});
});
