// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Clipboard } from '@editor-clone/clipboard';
import { CodeBlock } from '@editor-clone/code-block';
import { Enter } from '@editor-clone/enter';
import { model } from '@editor-clone/engine';
import { MarkdownGfm } from '@editor-clone/markdown-gfm';
import { Paragraph } from '@editor-clone/paragraph';
import { TrackChangesEditing } from '@editor-clone/track-changes';
import { Undo } from '@editor-clone/undo';
import { priorities, priorityWeights } from '@editor-clone/utils';
import { HARD_BREAK_COMMAND, HARD_BREAK_MODEL, HardBreak } from '../src/index.js';
import { TestEditor } from './_helpers.js';

const flushCommands = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

function firstBlock(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

function firstChild(editor: TestEditor, index: number): model.Element | model.Text {
	return firstBlock(editor).getChild(index) as model.Element | model.Text;
}

function setSelectionInFirstBlock(editor: TestEditor, offset: number | 'end'): void {
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(firstBlock(editor), offset));
	});
}

function createHtmlPasteEvent(html: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('HardBreakEditing', () => {
	it('round-trips <br> as an inline hardBreak object', async () => {
		const editor = await TestEditor.create({ initialData: '<p>one<br>two</p>' });
		const block = firstBlock(editor);

		expect(block.getChild(0)).toBeInstanceOf(model.Text);
		expect((block.getChild(1) as model.Element).name).toBe(HARD_BREAK_MODEL);
		expect(block.getChild(2)).toBeInstanceOf(model.Text);
		expect(editor.getData()).toBe('<p>one<br>two</p>');
		await editor.destroy();
	});

	it('row 14875 / reference-editor#17103: configured hard break preserves <br> inside paragraphs without unsafe wrappers', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Signed,<br />Jen Eric</p>' });

		expect(editor.getData()).toBe('<p>Signed,<br>Jen Eric</p>');
		expect(editor.getData()).not.toContain('data-ck-unsafe');
		await editor.destroy();
	});

	it('row 13786 / reference-editor#15292: GHS-allowed <br> classes survive data and source round-trips', async () => {
		const { GeneralHtmlSupport } = await import('../../general-html-support/dist/index.js');
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'br', attributes: true, classes: true, styles: true }],
				},
				initialData: '<p>one<br class="tracked-break">two</p>',
			},
			[Paragraph, HardBreak, GeneralHtmlSupport],
		);
		const block = firstBlock(editor);
		const hardBreak = block.getChild(1) as model.Element;

		expect(hardBreak.name).toBe(HARD_BREAK_MODEL);
		expect(editor.getData()).toBe('<p>one<br class="tracked-break">two</p>');
		editor.setData(editor.getData());
		expect(editor.getData()).toBe('<p>one<br class="tracked-break">two</p>');
		await editor.destroy();
	});

	it('inserts a hard break at an interior text caret without splitting the block', async () => {
		const editor = await TestEditor.create({ initialData: '<p>onetwo</p>' });
		setSelectionInFirstBlock(editor, 3);

		editor.execute(HARD_BREAK_COMMAND);

		expect(editor.getData()).toBe('<p>one<br>two</p>');
		expect(firstBlock(editor).childCount).toBe(3);
		expect((firstChild(editor, 1) as model.Element).name).toBe(HARD_BREAK_MODEL);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(4);
		await editor.destroy();
	});

	it('row 7497 / reference-editor#6072: Shift+Enter is tracked in suggestion mode', async () => {
		const editor = await TestEditor.create(
			{ trackChanges: { enabled: true, currentUser: { id: 'alice', name: 'Alice' } }, initialData: '<p>one</p>' },
			[Paragraph, HardBreak, TrackChangesEditing],
		);
		setSelectionInFirstBlock(editor, 'end');

		editor.execute(HARD_BREAK_COMMAND);

		const trackChanges = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		expect(editor.getData()).toContain('<br>');
		expect(trackChanges.repository.pendingSuggestions).toHaveLength(1);
		expect(trackChanges.repository.pendingSuggestions[0]?.proposedText).toBe('line break');

		await editor.destroy();
	});

	it('row 9587 / reference-editor#9093: soft break stays inside surrounding bold attribute element', async () => {
		const { BoldEditing } = await import('../../basic-styles/dist/index.js');
		const editor = await TestEditor.create({ initialData: '<p><strong>foobar</strong></p>' }, [
			Paragraph,
			BoldEditing,
			HardBreak,
			Enter,
		]);
		setSelectionInFirstBlock(editor, 3);

		editor.execute(HARD_BREAK_COMMAND);

		expect(editor.getData()).toBe('<p><strong>foo<br>bar</strong></p>');
		await editor.destroy();
	});

	it('reverse row 29413 / tinymce#9291: Shift+Enter after bold text keeps following text bold', async () => {
		const { BoldEditing } = await import('../../basic-styles/dist/index.js');
		const editor = await TestEditor.create({ initialData: '<p><strong>bold</strong></p>' }, [
			Paragraph,
			BoldEditing,
			HardBreak,
			Enter,
		]);
		setSelectionInFirstBlock(editor, 'end');

		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			shiftKey: true,
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.model.selection.getAttribute('bold')).toBe(true);

		editor.model.change(writer => {
			const caret = editor.model.selection.getFirstPosition()!;
			const attrs = Object.fromEntries(editor.model.selection.getAttributes());
			writer.insertText('next', attrs, caret.parent as model.Element, caret.offset);
		});

		expect(editor.getData()).toBe('<p><strong>bold<br>next</strong></p>');
		await editor.destroy();
	});

	it('replaces a non-collapsed inline selection with one hard break', async () => {
		const editor = await TestEditor.create({ initialData: '<p>one middle two</p>' });
		editor.model.change(writer => {
			const block = firstBlock(editor);
			writer.setSelection(new model.Range(writer.createPositionAt(block, 4), writer.createPositionAt(block, 10)));
		});

		editor.execute(HARD_BREAK_COMMAND);

		expect(editor.getData()).toBe('<p>one <br> two</p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(5);
		await editor.destroy();
	});

	it('maps Shift+Enter keydown to hard break and leaves normal Enter to Enter plugin', async () => {
		const editor = await TestEditor.create({ initialData: '<p>onetwo</p>' }, [Paragraph, HardBreak, Enter]);
		setSelectionInFirstBlock(editor, 3);

		const soft = new KeyboardEvent('keydown', {
			key: 'Enter',
			shiftKey: true,
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('keydown', soft);

		expect(soft.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>one<br>two</p>');

		const hard = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', hard);

		expect(hard.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>one<br></p><p>two</p>');
		await editor.destroy();
	});

	it('row 15093 / reference-editor#17551: a consumed Shift+Enter keydown does not leave a native-only soft break behind', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Foo</p>' }, [Paragraph, HardBreak, Enter]);
		setSelectionInFirstBlock(editor, 'end');
		editor.editing.view.on(
			'keydown',
			(_evt, event) => {
				if ((event as KeyboardEvent).key === 'Enter' && (event as KeyboardEvent).shiftKey) {
					(event as KeyboardEvent).preventDefault();
				}
			},
			{ priority: priorityWeights[priorities.highest] + 1 },
		);

		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			shiftKey: true,
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>Foo</p>');
		await editor.destroy();
	});

	it('handles beforeinput insertLineBreak once without native mutation', async () => {
		const editor = await TestEditor.create({ initialData: '<p>onetwo</p>' }, [Paragraph, HardBreak, Enter]);
		setSelectionInFirstBlock(editor, 3);

		const event = new InputEvent('beforeinput', {
			inputType: 'insertLineBreak',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>one<br>two</p>');
		await editor.destroy();
	});

	it('row 12564 / reference-editor#13321: Safari duplicate insertParagraph after Shift+Enter does not split the block', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Something</p>' }, [Paragraph, HardBreak, Enter]);
		setSelectionInFirstBlock(editor, 'end');

		for (let i = 0; i < 3; i++) {
			const keydown = new KeyboardEvent('keydown', {
				key: 'Enter',
				shiftKey: true,
				cancelable: true,
				bubbles: true,
			});
			editor.editing.view.fire('keydown', keydown);
			expect(keydown.defaultPrevented).toBe(true);

			const safariDuplicate = new InputEvent('beforeinput', {
				inputType: 'insertParagraph',
				cancelable: true,
				bubbles: true,
			});
			editor.editing.view.fire('beforeinput', safariDuplicate);
			expect(safariDuplicate.defaultPrevented).toBe(true);
		}

		expect(editor.getData()).toBe('<p>Something<br><br><br></p>');
		await editor.destroy();
	});

	it('row 13587 / reference-editor#14976: Shift+Enter keeps a fixed-height scroll container pinned to the bottom', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Line</p>' }, [Paragraph, HardBreak, Enter]);
		const scroller = document.createElement('div');
		const editable = document.createElement('div');
		scroller.appendChild(editable);
		document.body.appendChild(scroller);
		let dynamicScrollHeight = 140;
		Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 100 });
		Object.defineProperty(scroller, 'scrollHeight', {
			configurable: true,
			get: () => dynamicScrollHeight,
		});
		Object.defineProperty(scroller, 'scrollTop', { configurable: true, writable: true, value: 40 });
		Object.defineProperty(scroller, 'scrollLeft', { configurable: true, writable: true, value: 0 });
		Object.defineProperty(editable, 'clientHeight', { configurable: true, value: 100 });
		Object.defineProperty(editable, 'scrollHeight', { configurable: true, get: () => 100 });
		(editor as unknown as { ui: { view: { editableView: { element: HTMLElement } } } }).ui = {
			view: { editableView: { element: editable } },
		};
		setSelectionInFirstBlock(editor, 'end');

		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			shiftKey: true,
			cancelable: true,
			bubbles: true,
		});
		dynamicScrollHeight = 170;
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(scroller.scrollTop).toBe(70);
		scroller.remove();
		await editor.destroy();
	});

	it('does not mutate while keydown or beforeinput is inside IME composition', async () => {
		const editor = await TestEditor.create({ initialData: '<p>onetwo</p>' }, [Paragraph, HardBreak, Enter]);
		setSelectionInFirstBlock(editor, 3);

		const keydown = new KeyboardEvent('keydown', {
			key: 'Enter',
			shiftKey: true,
			isComposing: true,
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('keydown', keydown);

		const beforeinput = new InputEvent('beforeinput', {
			inputType: 'insertLineBreak',
			isComposing: true,
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', beforeinput);

		expect(keydown.defaultPrevented).toBe(false);
		expect(beforeinput.defaultPrevented).toBe(false);
		expect(editor.getData()).toBe('<p>onetwo</p>');
		await editor.destroy();
	});

	it('keeps code-block Shift+Enter as a literal newline instead of a hardBreak object', async () => {
		const editor = await TestEditor.create({ initialData: '<pre><code>onetwo</code></pre>' }, [
			Paragraph,
			CodeBlock,
			HardBreak,
			Enter,
		]);
		setSelectionInFirstBlock(editor, 3);

		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			shiftKey: true,
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<pre><code class="language-plaintext">one\ntwo</code></pre>');
		expect(firstBlock(editor).getChild(0)).toBeInstanceOf(model.Text);
		await editor.destroy();
	});

	it('preserves hard breaks through undo and redo as one batch', async () => {
		const editor = await TestEditor.create({ initialData: '<p>onetwo</p>' }, [Paragraph, HardBreak, Undo]);
		setSelectionInFirstBlock(editor, 3);

		editor.execute(HARD_BREAK_COMMAND);
		await flushCommands();
		expect(editor.getData()).toBe('<p>one<br>two</p>');

		editor.execute('undo');
		await flushCommands();
		expect(editor.getData()).toBe('<p>onetwo</p>');

		editor.execute('redo');
		expect(editor.getData()).toBe('<p>one<br>two</p>');
		await editor.destroy();
	});

	it('pastes HTML hard breaks through the clipboard import pipeline', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, Clipboard, HardBreak]);
		setSelectionInFirstBlock(editor, 0);
		const event = createHtmlPasteEvent('<p>pasted<br>line</p>');

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe('<p>pasted<br>line</p>');
		expect((firstChild(editor, 1) as model.Element).name).toBe(HARD_BREAK_MODEL);
		await editor.destroy();
	});

	it('round-trips Markdown hard break syntax when Markdown I/O is active', async () => {
		const editor = await TestEditor.create({ markdownIo: { enabled: true } }, [Paragraph, HardBreak, MarkdownGfm]);

		editor.setData('one\\\ntwo');

		expect(editor.getData()).toBe('one\\\ntwo');
		expect((firstChild(editor, 1) as model.Element).name).toBe(HARD_BREAK_MODEL);
		await editor.destroy();
	});
});
