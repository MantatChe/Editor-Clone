// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { BoldEditing, CodeEditing } from '@editor-clone/basic-styles';
import { CODE_BLOCK_MODEL } from '@editor-clone/code-block';
import { CodeBlockEditing } from '@editor-clone/code-block';
import { model } from '@editor-clone/engine';
import { HeadingEditing } from '@editor-clone/heading';
import { ItalicEditing } from '@editor-clone/basic-styles';
import { FontFamilyEditing } from '../../font/src/index.js';
import { List } from '@editor-clone/list';
import { Undo } from '@editor-clone/undo';
import { Paragraph } from '@editor-clone/paragraph';
import {
	Autoformat,
	AutoformatEditing,
	matchBlockCodeFence,
	matchBlockHeading,
	matchInlineBold,
	matchInlineCode,
	matchInlineItalic,
} from '../src/index.js';
import { flushAutoformat, TestEditor } from './_helpers.js';

const HEADING_OPTIONS = [
	{ model: 'paragraph', view: 'p', title: 'Paragraph' },
	{ model: 'heading1', view: 'h1', title: 'Heading 1' },
	{ model: 'heading2', view: 'h2', title: 'Heading 2' },
];

const AUTOFORMAT_PLUGINS = [
	Paragraph,
	BoldEditing,
	ItalicEditing,
	CodeEditing,
	HeadingEditing,
	CodeBlockEditing,
	AutoformatEditing,
];

describe('matchers', () => {
	it('matches inline and block triggers', () => {
		expect(matchInlineBold('hello **bold** ')).not.toBeNull();
		expect(matchInlineItalic('hello *italic* ')).not.toBeNull();
		expect(matchInlineCode('hello `code`')).not.toBeNull();
		expect(matchBlockHeading('# ', 2)).not.toEqual(null);
		expect(matchBlockCodeFence('```', 3)).not.toEqual(null);
	});
});

describe('AutoformatEditing', () => {
	it('formats **text** as bold after closing delimiter', async () => {
		const editor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('**bold**', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await flushAutoformat();

		const text = paragraph.getChild(0) as model.Text;
		expect(text.data).toBe('bold');
		expect(text.getAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('formats *text* as italic after trailing space', async () => {
		const editor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('*italic* ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await flushAutoformat();

		const text = paragraph.getChild(0) as model.Text;
		expect(text.data).toBe('italic');
		expect(text.getAttribute('italic')).toBe(true);
		await editor.destroy();
	});

	it('row 13533 / reference-editor#14897: formats inline code when the closing backtick is typed last', async () => {
		const editor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(
			writer => {
				writer.insertText('`code`', paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: '`' },
		);
		await flushAutoformat();

		expect(editor.getData()).toBe('<p><code>code</code></p>');
		const text = paragraph.getChild(0) as model.Text;
		expect(text.data).toBe('code');
		expect(text.getAttribute('code')).toBe(true);
		await editor.destroy();
	});

	it('row 13533 / reference-editor#14897: formats inline code when both backticks are typed first', async () => {
		const editor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(
			writer => {
				writer.insertText('`code`', paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, 5));
			},
			{ inputText: 'e' },
		);
		await flushAutoformat();

		expect(editor.getData()).toBe('<p><code>code</code></p>');
		const text = paragraph.getChild(0) as model.Text;
		expect(text.data).toBe('code');
		expect(text.getAttribute('code')).toBe(true);
		await editor.destroy();
	});

	it('supports underscore italic without triggering inside words (row 6591 / reference-editor#2402)', async () => {
		const editor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('_italic_ ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await flushAutoformat();

		const text = paragraph.getChild(0) as model.Text;
		expect(text.data).toBe('italic');
		expect(text.getAttribute('italic')).toBe(true);
		await editor.destroy();

		const insideWordEditor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		insideWordEditor.setData('<p></p>');
		const insideWordParagraph = insideWordEditor.model.getRoot('main')!.getChild(0) as model.Element;
		insideWordEditor.model.change(writer => {
			writer.insertText('ELEMENT_NODE_ID ', insideWordParagraph, 'end');
			writer.setSelection(writer.createPositionAt(insideWordParagraph, insideWordParagraph.maxOffset));
		});
		await flushAutoformat();

		expect((insideWordParagraph.getChild(0) as model.Text).data).toBe('ELEMENT_NODE_ID ');
		expect((insideWordParagraph.getChild(0) as model.Text).hasAttribute('italic')).toBe(false);
		await insideWordEditor.destroy();
	});

	it('converts # at block start into heading1 after trailing space', async () => {
		const editor = await TestEditor.create({ heading: { options: HEADING_OPTIONS } }, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('# ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, 2));
		});
		await flushAutoformat();

		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(block.name).toBe('heading1');
		expect(block.maxOffset).toBe(0);
		await editor.destroy();
	});

	it('treats a non-breaking space as a block autoformat trigger space (row 467 / ProseMirror#598)', async () => {
		const editor = await TestEditor.create({ heading: { options: HEADING_OPTIONS } }, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('#\u00a0', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, 2));
		});
		await flushAutoformat();

		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(block.name).toBe('heading1');
		expect(block.maxOffset).toBe(0);
		await editor.destroy();
	});

	it('opens a code block when ``` is typed at block start', async () => {
		const editor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('```', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, 3));
		});
		await flushAutoformat();

		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(block.name).toBe(CODE_BLOCK_MODEL);
		await editor.destroy();
	});

	it('row 15782 / reference-editor#18926: a keyboard-layout backtick sequence never dereferences a missing parent', async () => {
		const editor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(() => {
			editor.model.change(
				writer => {
					writer.insertText('```', paragraph, 'end');
					writer.setSelection(writer.createPositionAt(paragraph, 3));
				},
				{ inputText: '`' },
			);
		}).not.toThrow();
		await flushAutoformat();

		expect((editor.model.getRoot('main')!.getChild(0) as model.Element).name).toBe(CODE_BLOCK_MODEL);
		await editor.destroy();
	});

	it('row 11778 / reference-editor#12212: code fence autoformat preserves an optional language', async () => {
		const editor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('```typescript ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, 14));
		});
		await flushAutoformat();

		const block = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(block.name).toBe(CODE_BLOCK_MODEL);
		expect(block.getAttribute('language')).toBe('typescript');
		await editor.destroy();
	});

	it('row 9251 / reference-editor#8633: typing a code fence inside a list item leaves it as list text', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			HeadingEditing,
			CodeBlockEditing,
			List,
			AutoformatEditing,
		]);
		editor.setData('<ul><li></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(
			writer => {
				writer.insertText('```', item, 0);
				writer.setSelection(writer.createPositionAt(item, 3));
			},
			{ inputText: '`' },
		);
		await flushAutoformat();

		expect(editor.getData()).toBe('<ul><li>```</li></ul>');
		await editor.destroy();
	});

	it('respects disabled format config', async () => {
		const editor = await TestEditor.create(
			{ autoformat: { formats: { bold: false, italic: true, heading: true, codeBlock: true } } },
			AUTOFORMAT_PLUGINS,
		);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('**bold**', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await flushAutoformat();
		expect((paragraph.getChild(0) as model.Text).data).toBe('**bold**');
		await editor.destroy();
	});

	it('row 10814 / reference-editor#10875: initialization options can disable one rule without disabling all autoformat', async () => {
		const editor = await TestEditor.create(
			{ autoformat: { formats: { italic: false, bold: true } } },
			AUTOFORMAT_PLUGINS,
		);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('*italic* **bold**', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await flushAutoformat();

		expect((paragraph.getChild(0) as model.Text).data).toBe('*italic* ');
		const boldText = paragraph.getChild(1) as model.Text;
		expect(boldText.data).toBe('bold');
		expect(boldText.getAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('row 11013 / reference-editor#11146: formats adjacent inline markers without requiring preceding whitespace', async () => {
		const editor = await TestEditor.create({}, AUTOFORMAT_PLUGINS);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(
			writer => {
				writer.insertText('**one**', paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: '*' },
		);
		await flushAutoformat();

		editor.model.change(
			writer => {
				const position = editor.model.selection.getFirstPosition() ?? writer.createPositionAt(paragraph, 'end');
				writer.insertText('**two**', position);
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			},
			{ inputText: '*' },
		);
		await flushAutoformat();

		const boldData = [...paragraph.getChildren()]
			.filter((child): child is model.Text => child instanceof model.Text && child.getAttribute('bold') === true)
			.map(text => text.data)
			.join('');
		expect(boldData).toBe('onetwo');
		expect(editor.getData()).toBe('<p><strong>onetwo</strong></p>');
		await editor.destroy();
	});

	it('loads through the convenience Autoformat plugin', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			HeadingEditing,
			CodeBlockEditing,
			Autoformat,
		]);
		expect(editor.plugins.has('AutoformatEditing')).toBe(true);
		await editor.destroy();
	});

	it('undoes block list autoformat before undoing the typed marker text', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			HeadingEditing,
			CodeBlockEditing,
			List,
			Undo,
			AutoformatEditing,
		]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		for (const text of ['*', ' ']) {
			editor.model.change(
				writer => {
					const position = editor.model.selection.getFirstPosition() ?? writer.createPositionAt(paragraph, 'end');
					writer.insertText(text, position);
					writer.setSelection(writer.createPositionAt(position.parent, position.offset + text.length));
				},
				{ undoGroup: 'typing:1', inputText: text },
			);
		}
		await flushAutoformat();

		expect(editor.getData()).toBe('<li></li>');

		editor.execute('undo');
		expect(editor.getData()).toBe('<p>* </p>');

		editor.execute('undo');
		expect(editor.getData()).toBe('<p></p>');

		editor.execute('redo');
		expect(editor.getData()).toBe('<p>* </p>');

		editor.execute('redo');
		expect(editor.getData()).toBe('<li></li>');

		await editor.destroy();
	});

	it('row 14380 / reference-editor#16240: immediate Backspace after list autoformat keeps the typed marker when other content exists', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			HeadingEditing,
			CodeBlockEditing,
			List,
			Undo,
			AutoformatEditing,
		]);
		editor.setData('<p>Existing</p><p></p>');
		const markerParagraph = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(markerParagraph, 0)));

		for (const text of ['*', ' ']) {
			editor.model.change(
				writer => {
					const position = editor.model.selection.getFirstPosition() ?? writer.createPositionAt(markerParagraph, 'end');
					writer.insertText(text, position);
					writer.setSelection(writer.createPositionAt(position.parent, position.offset + text.length));
				},
				{ undoGroup: 'typing:row-14380', inputText: text },
			);
		}
		await flushAutoformat();

		expect(editor.getData()).toBe('<p>Existing</p><li></li>');
		const beforeInput = {
			inputType: 'deleteContentBackward',
			preventDefault: () => undefined,
		};
		editor.editing.view.fire('beforeinput', beforeInput);

		expect(editor.getData()).toBe('<p>Existing</p><p>* </p>');
		await editor.destroy();
	});

	it('row 13801 / reference-editor#15310: list autoformat preserves active font typing attributes', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			HeadingEditing,
			CodeBlockEditing,
			FontFamilyEditing,
			List,
			AutoformatEditing,
		]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(
			writer => {
				writer.insertText('- ', { fontFamily: 'Times New Roman, serif' }, paragraph, 'end');
				writer.setSelection(writer.createPositionAt(paragraph, 2));
				writer.setSelectionAttribute('fontFamily', 'Times New Roman, serif');
			},
			{ undoGroup: 'typing:1', inputText: ' ' },
		);
		await flushAutoformat();

		expect(editor.model.selection.getAttribute('fontFamily')).toBe('Times New Roman, serif');
		editor.model.change(writer => {
			const position = editor.model.selection.getFirstPosition()!;
			writer.insertText('Item', Object.fromEntries(editor.model.selection.getAttributes()), position);
			writer.setSelection(writer.createPositionAt(position.parent, position.offset + 4));
		});

		expect(editor.getData()).toBe(
			'<li style="font-family: Times New Roman, serif"><span style="font-family: Times New Roman, serif">Item</span></li>',
		);
		await editor.destroy();
	});

	it('row 2499 reverts the most recent autoformat when Escape is pressed immediately after it', async () => {
		const editor = await TestEditor.create({ heading: { options: HEADING_OPTIONS } }, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			HeadingEditing,
			CodeBlockEditing,
			Undo,
			AutoformatEditing,
		]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(
			writer => {
				writer.insertText('# ', paragraph, 0);
				writer.setSelection(writer.createPositionAt(paragraph, 2));
			},
			{ undoGroup: 'typing:1', inputText: '# ' },
		);
		await flushAutoformat();
		expect(editor.getData()).toBe('<h1></h1>');

		const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p># </p>');
		await editor.destroy();
	});

	it('does not turn arbitrary leading numbers into ordered lists (row 5710 / reference-editor#2399)', async () => {
		const editor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			HeadingEditing,
			CodeBlockEditing,
			List,
			AutoformatEditing,
		]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('15. ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, 4));
		});
		await flushAutoformat();

		expect(editor.getData()).toBe('<p>15. </p>');

		await editor.destroy();

		const oneEditor = await TestEditor.create({}, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			HeadingEditing,
			CodeBlockEditing,
			List,
			AutoformatEditing,
		]);
		oneEditor.setData('<p></p>');
		const oneParagraph = oneEditor.model.getRoot('main')!.getChild(0) as model.Element;
		oneEditor.model.change(writer => {
			writer.insertText('1. ', oneParagraph, 'end');
			writer.setSelection(writer.createPositionAt(oneParagraph, 3));
		});
		await flushAutoformat();

		expect(oneEditor.getData()).toBe('<li></li>');

		await oneEditor.destroy();
	});
});
