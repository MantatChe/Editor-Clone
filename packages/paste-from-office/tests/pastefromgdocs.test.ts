// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';
import { Clipboard } from '@editor-clone/clipboard';
import { PasteFromOffice } from '../src/index.js';
import {
	detectGoogleDocsHtml,
	detectOfficeHtml,
	flattenDocsSpans,
	normalizeGoogleDocsHtml,
	stripDocsGuids,
	stripFragmentComments,
	unwrapDocsBoldWrappers,
} from '../src/index.js';

const FIXTURE_DIR = resolve(import.meta.dirname, '../../../tests/fixtures/gdocs/lists/bulleted');

class TestEditor extends Editor {
	constructor(config: EditorCreateConfig = {}) {
		super(config);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, List, Clipboard, PasteFromOffice],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function readFixture(name: string): string {
	return readFileSync(resolve(FIXTURE_DIR, name), 'utf8').trim();
}

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('detectGoogleDocsHtml', () => {
	it('detects Google Docs signatures without matching Office HTML', () => {
		const html = readFixture('input.html');
		expect(detectGoogleDocsHtml(html)).toBe(true);
		expect(detectOfficeHtml(html)).toBe(false);
		expect(detectGoogleDocsHtml('<p>plain</p>')).toBe(false);
	});
});

describe('Google Docs normalizers', () => {
	it('strips fragment boundary comments', () => {
		const html = '<!--StartFragment--><p>keep</p><!--EndFragment-->';
		expect(stripFragmentComments(html)).toBe('<p>keep</p>');
	});

	it('strips docs-internal-guid attributes', () => {
		const html = '<b id="docs-internal-guid-abc">text</b>';
		expect(stripDocsGuids(html)).toBe('<b>text</b>');
	});

	it('unwraps fake-bold Docs wrapper elements', () => {
		const html = '<b style="font-weight:normal;"><ul><li>A</li></ul></b>';
		expect(unwrapDocsBoldWrappers(html)).toBe('<ul><li>A</li></ul>');
	});

	it('flattens redundant list item spans', () => {
		const html = '<ul><li><span>Alpha</span></li></ul>';
		expect(flattenDocsSpans(html)).toBe('<ul><li>Alpha</li></ul>');
	});

	it('normalizes the bulleted fixture to semantic list markup', () => {
		const normalized = normalizeGoogleDocsHtml(readFixture('input.html'));
		expect(normalized).toContain('<ul>');
		expect(normalized).not.toMatch(/docs-internal-guid/i);
		expect(normalized).not.toMatch(/<!--StartFragment-->/i);
	});
});

describe('PasteFromOffice Google Docs integration', () => {
	it('pastes normalized Google Docs list HTML into the editor model', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const event = createHtmlPasteEvent(readFixture('input.html'));

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<ul><li>Alpha</li><li>Beta</li></ul>');

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(list.name).toBe('list');
		const first = list.getChild(0) as model.Element;
		expect(first.name).toBe('listItem');
		expect(first.getAttribute('listType')).toBe('bulleted');

		await editor.destroy();
	});
});
