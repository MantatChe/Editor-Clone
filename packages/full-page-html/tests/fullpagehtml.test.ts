// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { FullPageHtml, FullPageHtmlDataProcessor, parseFullPageHtml, serializeFullPageHtml } from '../src/index.js';

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../tests/fixtures/full-page');

const originalDomParser = globalThis.DOMParser;

afterEach(() => {
	vi.unstubAllGlobals();
	vi.stubGlobal('DOMParser', originalDomParser);
});

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, FullPageHtml],
	): Promise<TestEditor> {
		const editor = new TestEditor({
			fullPageHtml: { enabled: true },
			...config,
		});
		await editor._bootstrap(plugins);
		return editor;
	}
}

function readFixture(caseName: string, fileName: string): string {
	return readFileSync(resolve(FIXTURE_ROOT, caseName, fileName), 'utf8').trimEnd();
}

describe('parseFullPageHtml', () => {
	it('splits head metadata from body HTML', () => {
		const parsed = parseFullPageHtml(readFixture('basic-head-metadata', 'input.html'));
		expect(parsed.snapshot.isFullPage).toBe(true);
		expect(parsed.snapshot.headHtml).toContain('<title>Page</title>');
		expect(parsed.snapshot.htmlAttributes).toContain('lang="en"');
		expect(parsed.bodyHtml).toBe('<p>Hello</p>');
	});

	it('does not use DOMParser for full-page envelope parsing', () => {
		let parseCalls = 0;
		vi.stubGlobal(
			'DOMParser',
			class {
				parseFromString(): Document {
					parseCalls += 1;
					throw new Error('DOMParser should not be used for full-page parsing');
				}
			} as typeof DOMParser,
		);

		const parsed = parseFullPageHtml(readFixture('basic-head-metadata', 'input.html'));

		expect(parseCalls).toBe(0);
		expect(parsed.snapshot.headHtml).toContain('<link rel="stylesheet" href="/app.css">');
		expect(parsed.bodyHtml).toBe('<p>Hello</p>');
	});

	it('preserves a minimal full-page envelope even when all envelope fields are empty', () => {
		const parsed = parseFullPageHtml('<html><head></head><body><p>Body</p></body></html>');

		expect(parsed.snapshot).toMatchObject({
			isFullPage: true,
			doctype: null,
			htmlAttributes: '',
			headHtml: '',
			bodyAttributes: '',
		});
		expect(serializeFullPageHtml(parsed.snapshot, parsed.bodyHtml)).toBe(
			'<html><head></head><body><p>Body</p></body></html>',
		);
	});
});

describe('FullPageHtmlDataProcessor', () => {
	it('round-trips body HTML through the envelope', () => {
		const processor = new FullPageHtmlDataProcessor();
		const input = readFixture('basic-head-metadata', 'input.html');
		const view = processor.toView(input);
		const output = processor.toData(view);
		expect(output).toContain('<link rel="stylesheet" href="/app.css">');
		expect(output).toContain('<p>Hello</p>');
		expect(output).toContain('<!DOCTYPE html>');
	});

	it('round-trips minimal full-page input through the envelope', () => {
		const processor = new FullPageHtmlDataProcessor();
		const input = '<html><head></head><body><p>Body</p></body></html>';
		const view = processor.toView(input);

		expect(processor.toData(view)).toBe(input);
	});
});

describe('FullPageHtmlEditing integration', () => {
	it('round-trips basic-head-metadata fixture', async () => {
		const editor = await TestEditor.create();
		const input = readFixture('basic-head-metadata', 'input.html');
		editor.setData(input);
		const output = editor.getData();
		expect(output).toContain('<title>Page</title>');
		expect(output).toContain('<link rel="stylesheet" href="/app.css">');
		expect(output).toContain('<p>Hello</p>');
		await editor.destroy();
	});

	it('preserves head metadata after body edits', async () => {
		const editor = await TestEditor.create();
		editor.setData(readFixture('meta-viewport', 'input.html'));
		editor.setData(editor.getData().replace('<p>Body copy</p>', '<p>Updated body</p>'));
		const output = editor.getData();
		expect(output).toContain('<meta name="viewport" content="width=device-width, initial-scale=1">');
		expect(output).toContain('<p>Updated body</p>');
		await editor.destroy();
	});

	it('preserves a minimal full-page envelope through editor data I/O', async () => {
		const editor = await TestEditor.create();
		editor.setData('<html><head></head><body><p>Body</p></body></html>');

		const output = editor.getData();
		expect(output).toBe('<html><head></head><body><p>Body</p></body></html>');
		await editor.destroy();
	});

	it('row 12303 / reference-editor#12950: full-page mode preserves html, head, and body envelope metadata', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<!DOCTYPE html><html lang="en"><head><title>Full page</title><meta name="description" content="Demo"></head>' +
				'<body class="document-body"><p>Body</p></body></html>',
		);

		const output = editor.getData();

		expect(output).toContain('<!DOCTYPE html>');
		expect(output).toContain('<html lang="en">');
		expect(output).toContain('<title>Full page</title>');
		expect(output).toContain('<meta name="description" content="Demo">');
		expect(output).toContain('<body class="document-body"><p>Body</p></body>');
		await editor.destroy();
	});

	it('serializes fragment input when no html envelope is present', () => {
		const parsed = parseFullPageHtml('<p>Fragment</p>');
		expect(parsed.snapshot.isFullPage).toBe(false);
		expect(serializeFullPageHtml(parsed.snapshot, parsed.bodyHtml)).toBe('<p>Fragment</p>');
	});

	it('row 28079 / tinymce#5896: fragment setData after a full-page document resets the preserved envelope', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<!DOCTYPE html><html lang="en"><head><title>Old page</title><meta name="x" content="old"></head>' +
				'<body class="old-body"><p>Old body</p></body></html>',
		);
		expect(editor.getData()).toContain('<title>Old page</title>');

		editor.setData('<p>New fragment</p>');

		expect(editor.getData()).toBe('<p>New fragment</p>');
		expect(editor.getData()).not.toContain('<title>Old page</title>');
		expect(editor.getData()).not.toContain('old-body');
		await editor.destroy();
	});
});
