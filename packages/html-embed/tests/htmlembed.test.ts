// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Command, Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model, view } from '@editor-clone/engine';
import { Paragraph, type EditorUIHost } from '@editor-clone/paragraph';
import { ComponentFactory } from '@editor-clone/ui';
import { BlockQuote } from '../../block-quote/src/index.js';
import {
	HTML_CONTENT_ATTRIBUTE,
	HTML_EMBED_COMMAND,
	HtmlEmbed,
	sanitizeHtmlEmbedPreview,
	wrapHtmlEmbedMarkup,
} from '../src/index.js';

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../tests/fixtures/html-embed');

class HeadlessEditorUI implements EditorUIHost {
	readonly componentFactory: ComponentFactory;

	constructor(locale: Editor['locale']) {
		this.componentFactory = new ComponentFactory(locale);
	}
}

class TestEditor extends Editor {
	readonly ui: HeadlessEditorUI;

	constructor(config: EditorCreateConfig = {}) {
		super(config);
		this.ui = new HeadlessEditorUI(this.locale);
	}

	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, HtmlEmbed],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

class ProbeCommand extends Command {
	executeCount = 0;

	override execute(): void {
		this.executeCount++;
	}
}

function readFixture(caseName: string, fileName: string): string {
	return readFileSync(resolve(FIXTURE_ROOT, caseName, fileName), 'utf8').trim();
}

describe('sanitizeHtmlEmbedPreview', () => {
	it('strips script tags from preview HTML', () => {
		const html = wrapHtmlEmbedMarkup('<p>Safe</p><script>alert(1)</script>');
		expect(sanitizeHtmlEmbedPreview(html)).not.toContain('<script');
		expect(sanitizeHtmlEmbedPreview(html)).toContain('<p>Safe</p>');
	});
});

describe('HtmlEmbedEditing integration', () => {
	it('preserves embed outerHTML across setData/getData', async () => {
		const editor = await TestEditor.create();
		editor.setData(readFixture('basic-block', 'input.html'));
		expect(editor.getData()).toBe(readFixture('basic-block', 'expected-output.html'));
		await editor.destroy();
	});

	it('inserts an HTML embed through the command', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root.getChild(0) as model.Element, 0));
		});

		editor.execute(HTML_EMBED_COMMAND, { html: readFixture('basic-block', 'input.html') });
		expect(editor.getData()).toBe(`<p></p>${readFixture('basic-block', 'expected-output.html')}`);
		await editor.destroy();
	});

	it('updates a selected embed htmlContent from the command', async () => {
		const editor = await TestEditor.create();
		editor.setData(readFixture('basic-block', 'input.html'));
		const embed = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(embed)));

		const updated = wrapHtmlEmbedMarkup('<p>Updated</p>');
		editor.execute(HTML_EMBED_COMMAND, { html: updated });
		expect(embed.getAttribute(HTML_CONTENT_ATTRIBUTE)).toBe(updated);
		expect(editor.getData()).toBe(updated);
		await editor.destroy();
	});

	it('row 10754 / reference-editor#10787: raw embedded content stays opaque and does not bypass the conversion pipeline as editable children', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root.getChild(0) as model.Element, 0));
		});
		const raw = wrapHtmlEmbedMarkup('<section><h1>Raw title</h1><script>bad()</script><p>Raw body</p></section>');

		editor.execute(HTML_EMBED_COMMAND, { html: raw });

		const embed = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(embed.getAttribute(HTML_CONTENT_ATTRIBUTE)).toBe(raw);
		expect(embed.childCount).toBe(0);
		expect(editor.getData()).toBe(`<p></p>${raw}`);
		await editor.destroy();
	});

	it('row 9796 / reference-editor#9396: editing HTML embed wrapper clears floated/aligned blocks', async () => {
		const editor = await TestEditor.create();
		editor.setData(wrapHtmlEmbedMarkup('<p>Embedded</p>'));
		const embed = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewWrapper = editor.editing.mapper.toViewElement(embed);

		expect(viewWrapper?.getAttribute('style')).toContain('clear:both');
		await editor.destroy();
	});

	it('row 12534 / reference-editor#13278: editing preview isolates embedded styles in a sandboxed iframe', async () => {
		const editor = await TestEditor.create();
		editor.setData(wrapHtmlEmbedMarkup('<style>.custom-el{color:red}</style><p>Embedded</p>'));
		const embed = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewWrapper = editor.editing.mapper.toViewElement(embed);
		const iframe = [...(viewWrapper?.getChildren() ?? [])].find(
			(child): child is view.ViewElement => child instanceof view.ViewElement && child.name === 'iframe',
		);

		expect(iframe?.getAttribute('sandbox')).toBe('');
		expect(iframe?.getAttribute('srcdoc')).toContain('<p>Embedded</p>');
		expect(document.head.innerHTML + document.body.innerHTML).not.toContain('.custom-el{color:red}');
		expect(viewWrapper?.getAttribute('data-editor-clone-html-embed')).toBe('true');
		await editor.destroy();
	});

	it('row 15352 / reference-editor#18085: style tags inside HTML embeds are scoped to the embed wrapper', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			wrapHtmlEmbedMarkup(
				'<style data-name="default">div, p.note { margin: 0 !important; background: #fff; }</style><div>testing</div>',
			),
		);

		const data = editor.getData();
		expect(data).toContain('<style data-name="default">');
		expect(data).toContain('.raw-html-embed div');
		expect(data).toContain('.raw-html-embed p.note');
		expect(data).toContain('<div>testing</div>');
		expect(data).not.toContain('>div, p.note {');
		await editor.destroy();
	});

	it('row 9042 / reference-editor#8327: HTML embed wrapping and pasted blockquote handling are consistent', async () => {
		const editor = await TestEditor.create({}, [Paragraph, BlockQuote, HtmlEmbed]);
		const html = wrapHtmlEmbedMarkup('<p>Embedded</p>');
		editor.setData(html);
		const embed = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(embed)));

		expect(() => editor.execute('blockQuote')).not.toThrow();
		expect(editor.getData()).toBe(`<blockquote>${html}</blockquote>`);

		editor.setData(`<blockquote>${html}</blockquote>`);
		expect(editor.getData()).toBe(`<blockquote>${html}</blockquote>`);
		await editor.destroy();
	});

	it('row 11191 / reference-editor#11385: inserting an HTML embed inside a list item keeps the embed in that item', async () => {
		const { List } = await import('../../list/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, List, HtmlEmbed]);
		const html = wrapHtmlEmbedMarkup('<p>Embedded</p>');
		editor.setData('<ul><li><p>Before</p></li><li>After</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const paragraph = item.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(HTML_EMBED_COMMAND, { html });

		expect(editor.getData()).toBe(`<ul><li><p>Before</p>${html}</li><li>After</li></ul>`);
		await editor.destroy();
	});

	it('registers the toolbar UI command factory entry', async () => {
		const editor = await TestEditor.create();
		expect(editor.commands.get(HTML_EMBED_COMMAND)).toBeTruthy();
		expect(editor.ui.componentFactory.has(HTML_EMBED_COMMAND)).toBe(true);
		await editor.destroy();
	});

	it('disables unrelated editor commands while the HTML embed source panel is open', async () => {
		const editor = await TestEditor.create();
		const tableCommand = new ProbeCommand();
		editor.addCommand('insertTable', tableCommand);
		const dialog = editor.ui.componentFactory.create(HTML_EMBED_COMMAND) as unknown as {
			render(): void;
			open(initialValue?: string): void;
			close(): void;
			destroy(): void;
		};

		dialog.render();
		dialog.open('<div>raw</div>');

		expect(tableCommand.isEnabled).toBe(false);
		editor.execute('insertTable');
		expect(tableCommand.executeCount).toBe(0);

		dialog.close();

		expect(tableCommand.isEnabled).toBe(true);
		editor.execute('insertTable');
		expect(tableCommand.executeCount).toBe(1);

		dialog.destroy();
		await editor.destroy();
	});
});
