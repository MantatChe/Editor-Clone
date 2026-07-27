// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { CodeBlock, TestEditor } from './_helpers.js';
import { DEFAULT_CODE_BLOCK_LANGUAGES } from '../src/index.js';
import { List } from '../../list/src/index.js';
import { Paragraph } from '../../paragraph/src/index.js';
import { Typing } from '../../typing/src/index.js';
import { getHighlightStyleSheet } from '../src/highlightstyles.js';

function keyEvent(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
}

describe('CodeBlockEditing', () => {
	it('registers a text block schema with a language attribute', async () => {
		const editor = await TestEditor.create();
		const schema = editor.model.schema;
		const block = new model.Element('codeBlock');
		expect(schema.isRegistered('codeBlock')).toBe(true);
		expect(schema.isBlock('codeBlock')).toBe(true);
		expect(schema.checkChild(editor.model.getRoot('main')!, 'codeBlock')).toBe(true);
		expect(schema.checkChild(block, '$text')).toBe(true);
		expect(schema.checkAttribute('codeBlock', 'language')).toBe(true);
		expect(schema.checkAttribute('codeBlock', 'codeTitle')).toBe(true);
		expect(schema.checkAttribute('codeBlock', 'codeLineNumbers')).toBe(true);
		await editor.destroy();
	});

	it('row 15522 / reference-editor#18403: Go is available as a default code-block language', async () => {
		const editor = await TestEditor.create();
		const goOption = DEFAULT_CODE_BLOCK_LANGUAGES.find(option => option.language === 'go');

		expect(goOption).toEqual({ language: 'go', label: 'Go' });
		editor.setData('package main');
		editor.execute('codeBlock', { language: 'go' });

		expect(editor.getData()).toBe('<pre><code class="language-go">package main</code></pre>');
		await editor.destroy();
	});

	it('round-trips nested pre/code markup with language class and newlines', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-javascript">const x = 1;\nconsole.log(x);</code></pre>');
		const root = editor.model.getRoot('main')!;
		const block = root.getChild(0) as model.Element;
		expect(block.name).toBe('codeBlock');
		expect(block.getAttribute('language')).toBe('javascript');
		expect(editor.getData()).toBe(
			'<pre><code class="language-javascript">const x = 1;\nconsole.log(x);</code></pre>',
		);
		await editor.destroy();
	});

	it('row 14484 / reference-editor#16423: pasted source examples keep code block newlines', async () => {
		const editor = await TestEditor.create();
		const htmlText = '<div id="editor">\n\t<p>Here goes the initial content of the editor.</p>\n</div>';
		const jsText =
			"ClassicEditor\n\t.create( document.querySelector( '#editor' ) )\n\t.catch( error => {\n\t\tconsole.error( error );\n\t} );";
		const escapeCode = (value: string) =>
			value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

		editor.setData(
			`<pre><code class="language-html">${escapeCode(htmlText)}</code></pre>` +
				`<pre><code class="language-javascript">${escapeCode(jsText)}</code></pre>`,
		);

		const root = editor.model.getRoot('main')!;
		const htmlBlock = root.getChild(0) as model.Element;
		const jsBlock = root.getChild(1) as model.Element;

		expect(root.childCount).toBe(2);
		expect((htmlBlock.getChild(0) as model.Text).data).toBe(htmlText);
		expect((jsBlock.getChild(0) as model.Text).data).toBe(jsText);
		expect(editor.getData()).toBe(
			`<pre><code class="language-html">${escapeCode(htmlText)}</code></pre>` +
				`<pre><code class="language-javascript">${escapeCode(jsText)}</code></pre>`,
		);
		await editor.destroy();
	});

	it('row 10832 / reference-editor#10895: upcasts HTML-looking code block contents as literal code text', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<pre><code class="language-html"><div data-x="1">safe &amp; literal</div><span>tail</span></code></pre>',
		);

		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect((block.getChild(0) as model.Text).data).toBe('<div data-x="1">safe & literal</div><span>tail</span>');
		expect(editor.getData()).toBe(
			'<pre><code class="language-html">&lt;div data-x="1"&gt;safe &amp; literal&lt;/div&gt;&lt;span&gt;tail&lt;/span&gt;</code></pre>',
		);
		await editor.destroy();
	});

	it('row 10713 / reference-editor#10730: editing code blocks explicitly preserve whitespace in Firefox-style rendering', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-plaintext">a  b\tc</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewPre = editor.editing.mapper.toViewElement(block);

		expect(viewPre?.getAttribute('style')).toMatch(/white-space:\s*(pre-wrap|break-spaces)/);
		expect((block.getChild(0) as model.Text).data).toBe('a  b\tc');
		await editor.destroy();
	});

	it('row 11597 / reference-editor#11935: wrapping code blocks can break long whitespace runs instead of overflowing', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<pre><code class="language-plaintext">${' '.repeat(80)}x</code></pre>`);
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewPre = editor.editing.mapper.toViewElement(block);
		const style = viewPre?.getAttribute('style') ?? '';

		expect(style).toContain('white-space: break-spaces');
		expect(style).toContain('overflow-wrap:anywhere');
		expect((block.getChild(0) as model.Text).data).toBe(`${' '.repeat(80)}x`);
		await editor.destroy();
	});

	it('row 13041 / reference-editor#14149: editable code block colors expose CSS variable fallbacks', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-javascript">const x = 1;</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewPre = editor.editing.mapper.toViewElement(block);
		const style = viewPre?.getAttribute('style') ?? '';

		expect(style).toContain('background:var(--editor-code-block-background,#0f172a)');
		expect(style).toContain('color:var(--editor-code-block-color,#d6deeb)');
		expect(style).toContain('border:var(--editor-code-block-border,1px solid var(--editor-code-block-border-color,#334155))');
		await editor.destroy();
	});

	it('row 14271 / reference-editor#16053: editable code blocks expose an aria-label with the active language', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-javascript">const x = 1;</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewPre = editor.editing.mapper.toViewElement(block);

		expect(viewPre?.getAttribute('aria-label')).toBe('Code block (javascript)');

		editor.execute('codeBlock', { language: 'typescript' });
		expect(viewPre?.getAttribute('aria-label')).toBe('Code block (typescript)');
		await editor.destroy();
	});

	it('row 13041 / reference-editor#14149: syntax highlight stylesheet colors are overridable with CSS variables', () => {
		const css = getHighlightStyleSheet();

		expect(css).toContain('var(--editor-code-block-background, #0f172a)');
		expect(css).toContain('var(--editor-code-token-keyword, #c792ea)');
		expect(css).toContain('var(--editor-code-token-string, #c3e88d)');
	});

	it('row 14575 / reference-editor#16575: read-only code blocks remain selectable/highlightable text containers', async () => {
		const editor = await TestEditor.create({ readOnly: true });
		editor.setData('<pre><code class="language-javascript">const value = 1;</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewPre = editor.editing.mapper.toViewElement(block);
		const style = viewPre?.getAttribute('style') ?? '';

		expect(editor.isReadOnly).toBe(true);
		expect(style).not.toMatch(/user-select\s*:\s*none/i);
		expect(style).not.toMatch(/-webkit-user-select\s*:\s*none/i);
		expect(style).not.toMatch(/pointer-events\s*:\s*none/i);
		expect(style).toContain('overflow:auto');
		expect((block.getChild(0) as model.Text).data).toBe('const value = 1;');
		await editor.destroy();
	});

	it('row 11156 / reference-editor#11344: code block wrapping can be disabled for verbatim diagrams', async () => {
		const editor = await TestEditor.create({ codeBlock: { wrapText: false } });
		editor.setData('<pre><code class="language-plaintext">+---+---+---+</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewPre = editor.editing.mapper.toViewElement(block);

		expect(viewPre?.getAttribute('style')).toContain('white-space: pre');
		expect(viewPre?.getAttribute('style')).not.toContain('white-space: pre-wrap');
		expect(editor.getData()).toBe('<pre><code class="language-plaintext">+---+---+---+</code></pre>');
		await editor.destroy();
	});

	it('row 11354 / reference-editor#11616: whitespace-only pre is preserved as one code block', async () => {
		const editor = await TestEditor.create();

		editor.setData('<pre><code class="language-plaintext">   \n\t</code></pre>');

		const root = editor.model.getRoot('main')!;
		const block = root.getChild(0) as model.Element;
		expect(root.childCount).toBe(1);
		expect(block.name).toBe('codeBlock');
		expect((block.getChild(0) as model.Text).data).toBe('   \n\t');
		expect(editor.getData()).toBe('<pre><code class="language-plaintext">   \n\t</code></pre>');
		await editor.destroy();
	});

	it('row 11165 / reference-editor#11354: getData handles a code block inside a list item', async () => {
		const editor = await TestEditor.create({}, [List, CodeBlock]);

		editor.setData('<ul><li><pre><code class="language-plaintext">Second</code></pre><p>After</p></li></ul>');

		expect(() => editor.getData()).not.toThrow();
		expect(editor.getData()).toBe(
			'<ul><li><pre><code class="language-plaintext">Second</code></pre><p>After</p></li></ul>',
		);
		await editor.destroy();
	});

	it('round-trips code block metadata without adding it to editable code text', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<pre data-code-title="Runtime setup" data-code-line-numbers="true"><code class="language-bash">pnpm build\npnpm test</code></pre>',
		);
		const root = editor.model.getRoot('main')!;
		const block = root.getChild(0) as model.Element;
		let text = '';
		for (const child of block.getChildren()) {
			if (child instanceof model.Text) text += child.data;
		}

		expect(block.name).toBe('codeBlock');
		expect(block.getAttribute('language')).toBe('bash');
		expect(block.getAttribute('codeTitle')).toBe('Runtime setup');
		expect(block.getAttribute('codeLineNumbers')).toBe(true);
		expect(text).toBe('pnpm build\npnpm test');
		expect(editor.getData()).toBe(
			'<pre data-code-title="Runtime setup" data-code-line-numbers="true"><code class="language-bash">pnpm build\npnpm test</code></pre>',
		);
		await editor.destroy();
	});

	it('converts the current paragraph to a code block and updates language', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>let x = 1;</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('codeBlock', { language: 'typescript' });

		expect(editor.getData()).toBe('<pre><code class="language-typescript">let x = 1;</code></pre>');
		expect(editor.commands.get('codeBlock')?.value).toBe('typescript');

		editor.execute('codeBlock', { language: 'javascript' });
		expect(editor.getData()).toBe('<pre><code class="language-javascript">let x = 1;</code></pre>');
		await editor.destroy();
	});

	it('row 13886 / reference-editor#15453: changing code block language replaces the previous editing class', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-javascript">const x = 1;</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 'end')));

		editor.execute('codeBlock', { language: 'python' });
		await Promise.resolve();

		const viewPre = editor.editing.mapper.toViewElement(block);
		const classes = String(viewPre?.getAttribute('class') ?? '')
			.split(/\s+/)
			.filter(token => token.startsWith('language-'));
		expect(classes).toEqual(['language-python']);
		expect(editor.getData()).toBe('<pre><code class="language-python">const x = 1;</code></pre>');
		await editor.destroy();
	});

	it('updates and clears metadata on the current code block through the metadata command', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-typescript">const value = 1;</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 'end')));

		editor.execute('codeBlockMetadata', { title: 'API example', lineNumbers: true });

		expect(block.getAttribute('codeTitle')).toBe('API example');
		expect(block.getAttribute('codeLineNumbers')).toBe(true);
		expect(editor.commands.get('codeBlockMetadata')?.value).toEqual({
			title: 'API example',
			lineNumbers: true,
		});
		expect(editor.getData()).toBe(
			'<pre data-code-title="API example" data-code-line-numbers="true"><code class="language-typescript">const value = 1;</code></pre>',
		);

		editor.execute('codeBlockMetadata', { title: null, lineNumbers: false });

		expect(block.getAttribute('codeTitle')).toBeUndefined();
		expect(block.getAttribute('codeLineNumbers')).toBeUndefined();
		expect(editor.getData()).toBe('<pre><code class="language-typescript">const value = 1;</code></pre>');
		await editor.destroy();
	});

	it('inserts newlines on Enter and spaces on Tab inside a code block', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-javascript">if (ok) {</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 'end')));

		const enter = new InputEvent('beforeinput', { inputType: 'insertParagraph', cancelable: true });
		editor.editing.view.fire('beforeinput', enter);
		const tab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
		editor.editing.view.fire('keydown', tab);

		expect(enter.defaultPrevented).toBe(true);
		expect(tab.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<pre><code class="language-javascript">if (ok) {\n    </code></pre>');
		await editor.destroy();
	});

	it('row 13915 / reference-editor#15499: typing two spaces in a code block does not auto-insert a dot', async () => {
		const editor = await TestEditor.create({}, [Paragraph, CodeBlock, Typing]);
		editor.setData('<pre><code class="language-css">.foo {\n\n}</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 7)));

		editor.editing.view.fire(
			'beforeinput',
			new InputEvent('beforeinput', { inputType: 'insertText', data: ' ', cancelable: true }),
		);
		editor.editing.view.fire(
			'beforeinput',
			new InputEvent('beforeinput', { inputType: 'insertText', data: ' ', cancelable: true }),
		);

		expect(editor.getData()).toBe('<pre><code class="language-css">.foo {\n  \n}</code></pre>');
		await editor.destroy();
	});

	it('row 13432 / reference-editor#14741: backspacing pasted blank lines in a code block keeps the caret at the deletion point', async () => {
		const editor = await TestEditor.create({}, [Paragraph, CodeBlock, Typing]);
		editor.setData('<pre><code class="language-plaintext">first line\n\n</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 'end')));

		const firstBackspace = new InputEvent('beforeinput', {
			inputType: 'deleteContentBackward',
			bubbles: true,
			cancelable: true,
		});
		editor.editing.view.fire('beforeinput', firstBackspace);

		expect(firstBackspace.defaultPrevented).toBe(true);
		expect((block.getChild(0) as model.Text).data).toBe('first line\n');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe('first line\n'.length);

		const secondBackspace = new InputEvent('beforeinput', {
			inputType: 'deleteContentBackward',
			bubbles: true,
			cancelable: true,
		});
		editor.editing.view.fire('beforeinput', secondBackspace);

		expect(secondBackspace.defaultPrevented).toBe(true);
		expect((block.getChild(0) as model.Text).data).toBe('first line');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe('first line'.length);
		await editor.destroy();
	});

	it('row 10976 / reference-editor#11087: typing a normal character in a code block does not recurse or hang', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-javascript">const value = </code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(block, 'end'));
			writer.insertText('1', block, 'end');
		});
		await Promise.resolve();

		expect(editor.getData()).toBe('<pre><code class="language-javascript">const value = 1</code></pre>');
		await editor.destroy();
	});

	it('dedents the current code line on Shift-Tab', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-plaintext">one\n    two</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, block.maxOffset)));

		const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<pre><code class="language-plaintext">one\ntwo</code></pre>');
		await editor.destroy();
	});

	it('registers a language dropdown bound to the command', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('codeBlock')).toBe(true);
		const dropdown = editor.ui.componentFactory.create('codeBlock');
		dropdown.render();
		expect(dropdown.element?.querySelector('select[aria-label="Code block language"]')).toBeTruthy();
		await editor.destroy();
	});

	it('row 7318 / reference-editor#5859: code block dropdown shows the active language when opened immediately after selection change', async () => {
		const editor = await TestEditor.create();
		editor.setData('<pre><code class="language-javascript">const x = 1;</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(block, 'end')));

		const dropdown = editor.ui.componentFactory.create('codeBlock');
		dropdown.render();
		const select = dropdown.element?.querySelector<HTMLSelectElement>('select[aria-label="Code block language"]');

		expect(select?.value).toBe('javascript');
		expect(select?.selectedOptions[0]?.textContent).toBe('JavaScript');
		await editor.destroy();
	});

	it('row 7978 / reference-editor#6563: ampersands inside code blocks are not double-escaped', async () => {
		const editor = await TestEditor.create();

		editor.setData('<pre><code class="plaintext hljs">&</code></pre>');

		expect(editor.getData()).toBe('<pre><code class="language-plaintext">&amp;</code></pre>');
		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect((block.getChild(0) as model.Text).data).toBe('&');
		await editor.destroy();
	});

	it('row 8009 / reference-editor#6594: an Alt keystroke command preserves selected text content', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>some text in the first line</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 16)),
			);
		});
		editor.keystrokes.set('Alt+C', { commandName: 'codeBlock', args: [{ language: 'plaintext' }] });

		expect(editor.keystrokes.press(keyEvent('c', { altKey: true }))).toBe(true);

		expect(editor.getData()).toBe('<pre><code class="language-plaintext">some text in the first line</code></pre>');
		await editor.destroy();
	});
});
