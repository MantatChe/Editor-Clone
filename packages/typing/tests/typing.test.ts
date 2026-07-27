// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { List } from '@editor-clone/list';
import { Image } from '../../image/src/index.js';
import { BoldEditing, ItalicEditing } from '../../basic-styles/src/index.js';
import { BlockQuoteEditing } from '../../block-quote/src/index.js';
import { CodeBlockEditing } from '../../code-block/src/index.js';
import { Table } from '../../table/src/index.js';
import { graphemeBoundaryAfter, graphemeBoundaryBefore } from '../src/deleteutils.js';
import { resetTypingInputProbeSink, setTypingInputProbeSink } from '../src/inputprobe.js';
import { findLastTextPosition } from '../src/insertutils.js';
import { Undo } from '../../undo/src/index.js';
import { mountViewObservers, Paragraph, Typing, TypingTestEditor } from './_helpers.js';
import { dispatchCompositionEvent, dispatchInputEvent } from './inputevent-helper.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

function focusParagraphEnd(ed: TypingTestEditor): model.Element {
	const paragraph = ed.model.getRoot('main')!.getChild(0) as model.Element;
	ed.model.change(writer => {
		const pos = findLastTextPosition(paragraph) ?? writer.createPositionAt(paragraph, 0);
		writer.setSelection(pos);
	});
	return paragraph;
}

function selectAllDom(root: HTMLElement): void {
	const range = document.createRange();
	range.selectNodeContents(root);
	const selection = window.getSelection()!;
	selection.removeAllRanges();
	selection.addRange(range);
}

function rootBlockSummary(editor: TypingTestEditor): Array<{ name: string; text: string }> {
	const root = editor.model.getRoot('main')!;
	return [...root.getChildren()].map(child => ({
		name: child instanceof model.Element ? child.name : '$text',
		text:
			child instanceof model.Element
				? [...child.getChildren()].map(grand => (grand as model.Text).data ?? '').join('')
				: '',
	}));
}

describe('Typing plugin', () => {
	let domRoot: HTMLDivElement;

	afterEach(() => {
		if (domRoot?.parentNode) domRoot.parentNode.removeChild(domRoot);
		resetTypingInputProbeSink();
	});

	it('inserts text from beforeinput insertText', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const p = focusParagraphEnd(editor);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'a' });

		expect((p.getChild(0) as model.Text).data).toBe('a');

		destroy();
		await editor.destroy();
	});

	it('row 12300 / reference-editor#12943: repeated spacebar beforeinput inserts all spaces', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>A</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ' ' });
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ' ' });
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'B' });

		expect(editor.getData()).toBe('<p>A  B</p>');
		destroy();
		await editor.destroy();
	});

	it('row 12905 / reference-editor#13926: automated fill text keeps character order in an empty editor', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		for (const character of 'Text should be in order') {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: character });
		}

		expect(editor.getData()).toBe('<p>Text should be in order</p>');
		destroy();
		await editor.destroy();
	});

	it('row 13719 / reference-editor#15182: typing after a forced blur keeps character order', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		domRoot.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
		for (const character of 'abc') {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: character });
		}

		expect(editor.getData()).toBe('<p>abc</p>');
		destroy();
		await editor.destroy();
	});

	it('row 13599 / reference-editor#14996: maxLength is enforced per editor instance during typing', async () => {
		const limited = await TypingTestEditor.create({ initialData: '<p>abc</p>', maxLength: 5 });
		const roomy = await TypingTestEditor.create({ initialData: '<p>abc</p>', maxLength: 8 });
		const limitedRoot = document.createElement('div');
		const roomyRoot = document.createElement('div');
		document.body.append(limitedRoot, roomyRoot);
		const limitedMount = mountViewObservers(limited, limitedRoot);
		const roomyMount = mountViewObservers(roomy, roomyRoot);
		focusParagraphEnd(limited);
		focusParagraphEnd(roomy);

		dispatchInputEvent(limitedRoot, 'beforeinput', { inputType: 'insertText', data: 'def' });
		dispatchInputEvent(roomyRoot, 'beforeinput', { inputType: 'insertText', data: 'def' });

		expect(limited.getData()).toBe('<p>abcde</p>');
		expect(roomy.getData()).toBe('<p>abcdef</p>');

		limitedMount.destroy();
		roomyMount.destroy();
		limitedRoot.remove();
		roomyRoot.remove();
		await limited.destroy();
		await roomy.destroy();
	});

	it('row 14035 / reference-editor#15682: misdirected Chinese IME events stay in the composing editor', async () => {
		const first = await TypingTestEditor.create({ initialData: '<p></p>' });
		const second = await TypingTestEditor.create({ initialData: '<p></p>' });
		const firstRoot = document.createElement('div');
		const secondRoot = document.createElement('div');
		document.body.append(firstRoot, secondRoot);
		const firstMount = mountViewObservers(first, firstRoot);
		const secondMount = mountViewObservers(second, secondRoot);
		focusParagraphEnd(first);

		dispatchCompositionEvent(firstRoot, 'compositionstart');
		dispatchInputEvent(secondRoot, 'beforeinput', { inputType: 'insertCompositionText', data: 'n' });
		dispatchCompositionEvent(secondRoot, 'compositionend', '你');
		dispatchInputEvent(secondRoot, 'beforeinput', { inputType: 'insertText', data: '你' });

		expect(first.getData()).toBe('<p>你</p>');
		expect(second.getData()).toBe('<p></p>');

		firstMount.destroy();
		secondMount.destroy();
		firstRoot.remove();
		secondRoot.remove();
		await first.destroy();
		await second.destroy();
	});

	it('row 13599 / reference-editor#14996: maxLength replacement frees the selected characters before truncation', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>abcde</p>', maxLength: 5 });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 3), writer.createPositionAt(paragraph, 5)));
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'XYZ' });

		expect(editor.getData()).toBe('<p>abcXY</p>');
		destroy();
		await editor.destroy();
	});

	it('row 12950 / reference-editor#13994: rapid Android-style spaces keep following text order', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		for (const character of 'word') {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: character });
		}
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ' ' });
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ' ' });
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ' ' });
		for (const character of 'next') {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: character });
		}

		expect(editor.getData()).toBe('<p>word   next</p>');
		destroy();
		await editor.destroy();
	});

	it('row 12970 / reference-editor#14020: mobile numeric insertText does not duplicate the first digit', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		for (const digit of '258') {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: digit });
		}

		expect(editor.getData()).toBe('<p>258</p>');
		destroy();
		await editor.destroy();
	});

	it('row 11234 / reference-editor#11443: multiline macOS replacement text inserts all lines', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		dispatchInputEvent(domRoot, 'beforeinput', {
			inputType: 'insertReplacementText',
			data: 'make\n\nmultiline\n\nmagic',
		});

		expect(rootBlockSummary(editor)).toEqual([
			{ name: 'paragraph', text: 'make' },
			{ name: 'paragraph', text: '' },
			{ name: 'paragraph', text: 'multiline' },
			{ name: 'paragraph', text: '' },
			{ name: 'paragraph', text: 'magic' },
		]);
		expect(editor.getData()).toBe('<p>make</p><p></p><p>multiline</p><p></p><p>magic</p>');

		destroy();
		await editor.destroy();
	});

	it('row 12242 / reference-editor#12844: extension replacement text uses beforeinput target ranges', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Ths wrng word</p>' });
		domRoot = document.createElement('div');
		domRoot.setAttribute('data-slate-editor', 'true');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const textNode = domRoot.querySelector('p')!.firstChild as Text;

		dispatchInputEvent(domRoot, 'beforeinput', {
			inputType: 'insertReplacementText',
			data: 'wrong',
			targetRange: { start: 4, end: 8, textNode },
		});

		expect(editor.getData()).toBe('<p>Ths wrong word</p>');
		destroy();
		await editor.destroy();
	});

	it('row 13110 / reference-editor#14259: Windows suggestion replacement in Firefox replaces the whole target word', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>thi</p>' });
		domRoot = document.createElement('div');
		domRoot.setAttribute('data-slate-editor', 'true');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const textNode = domRoot.querySelector('p')!.firstChild as Text;

		dispatchInputEvent(domRoot, 'beforeinput', {
			inputType: 'insertReplacementText',
			data: 'this',
			targetRange: { start: 0, end: 3, textNode },
		});

		expect(editor.getData()).toBe('<p>this</p>');
		destroy();
		await editor.destroy();
	});

	it('row 12304 / reference-editor#12951: typing a space before an existing space keeps the inserted space before the caret', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>sample editor data</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'sample editor'.length));
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ' ' });

		expect(editor.getData()).toBe('<p>sample editor  data</p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe('sample editor '.length);
		destroy();
		await editor.destroy();
	});

	it('row 12322 / reference-editor#12982: extension replacement beforeinput with stale target ranges does not crash', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Ths wrng word</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);
		const staleTextNode = document.createTextNode('wrng');
		const event = new InputEvent('beforeinput', {
			inputType: 'insertReplacementText',
			data: 'wrong',
			bubbles: true,
			cancelable: true,
		});
		Object.defineProperty(event, 'getTargetRanges', {
			value: () => [
				{
					collapsed: false,
					startContainer: staleTextNode,
					startOffset: 0,
					endContainer: staleTextNode,
					endOffset: 4,
				},
			],
			configurable: true,
		});

		expect(() => domRoot.dispatchEvent(event)).not.toThrow();

		destroy();
		await editor.destroy();
	});

	it('row 12240 / reference-editor#12841: iOS-style Japanese composition at styled word start inserts once', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><strong>word</strong></p>' }, [
			Paragraph,
			BoldEditing,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.editing.view.fire('compositionstart', new CompositionEvent('compositionstart'));
		editor.editing.view.fire('compositionend', new CompositionEvent('compositionend', { data: 'あ' }));
		editor.editing.view.fire(
			'beforeinput',
			new InputEvent('beforeinput', { inputType: 'insertText', data: 'あ', cancelable: true }),
		);

		expect(editor.getData()).toBe('<p>あ<strong>word</strong></p>');
		await editor.destroy();
	});

	it('row 12506 / reference-editor#13234: extension IME composition commits text once in the main editor', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchCompositionEvent(domRoot, 'compositionupdate', 'ni');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertCompositionText', data: 'ni' });
		dispatchCompositionEvent(domRoot, 'compositionend', '你');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '你' });

		expect(editor.getData()).toBe('<p>你</p>');
		destroy();
		await editor.destroy();
	});

	it('row 13169 / reference-editor#14350: Burmese IME composition keeps model offsets valid', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);
		const burmese = 'အားလုံးပဲ အဆင်‌ပြေကြပါစေ။';

		expect(() => {
			dispatchCompositionEvent(domRoot, 'compositionstart');
			dispatchCompositionEvent(domRoot, 'compositionupdate', 'tm;vHk;yJ tqifayjujygap>');
			dispatchInputEvent(domRoot, 'beforeinput', {
				inputType: 'insertCompositionText',
				data: 'tm;vHk;yJ tqifayjujygap>',
			});
			dispatchCompositionEvent(domRoot, 'compositionend', burmese);
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: burmese });
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ' ' });
		}).not.toThrow();

		expect(editor.getData()).toBe(`<p>${burmese} </p>`);
		destroy();
		await editor.destroy();
	});

	it('row 12873 / reference-editor#13867: composition in a newly created empty line does not throw', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>base</p><p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const second = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(second, 0)));

		expect(() => {
			dispatchCompositionEvent(domRoot, 'compositionstart');
			dispatchCompositionEvent(domRoot, 'compositionupdate', 'ni');
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertCompositionText', data: 'ni' });
			dispatchCompositionEvent(domRoot, 'compositionend', '你');
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '你' });
		}).not.toThrow();
		expect(editor.getData()).toBe('<p>base</p><p>你</p>');

		destroy();
		await editor.destroy();
	});

	it('row 12253 / reference-editor#12865: Android-style bold toggles keep subsequent typing at the end', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [Paragraph, BoldEditing, Typing]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		for (const char of 'plain ') dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: char });
		editor.execute('bold');
		for (const char of 'bold ') dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: char });
		editor.execute('bold');
		for (const char of 'end') dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: char });

		expect(editor.getData()).toBe('<p>plain <strong>bold </strong>end</p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe('plain bold end'.length);
		destroy();
		await editor.destroy();
	});

	it('row 12264 / reference-editor#12881: composition over a selected widget keeps the first character', async () => {
		const editor = await TypingTestEditor.create({ initialData: `<p><img src="${PNG}" alt="pixel"></p>` }, [
			Paragraph,
			Image,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const image = paragraph.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		const compositionEnd = new CompositionEvent('compositionend', { data: 'かな' });
		if (compositionEnd.data !== 'かな') {
			Object.defineProperty(compositionEnd, 'data', { value: 'かな', configurable: true });
		}

		editor.editing.view.fire('compositionstart', new CompositionEvent('compositionstart'));
		editor.editing.view.fire('compositionend', compositionEnd);

		expect(editor.getData()).toBe('<p>かな</p>');
		await editor.destroy();
	});

	it('tags typing-originated change:data payloads with inputText', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);
		const inputTexts: Array<string | null | undefined> = [];
		editor.model.on('change:data', (_info, payload) => {
			inputTexts.push((payload as model.ChangeDataPayload).inputText);
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '尾' });

		expect(inputTexts).toContain('尾');
		destroy();
		await editor.destroy();
	});

	it('row 14649 / reference-editor#16692: a single Korean insertText fires change and change:data events', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);
		const change = vi.fn();
		const dataPayloads: model.ChangeDataPayload[] = [];
		editor.model.on('change', change);
		editor.model.on('change:data', (_info, payload) => {
			dataPayloads.push(payload as model.ChangeDataPayload);
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '한' });

		expect(editor.getData()).toBe('<p>한</p>');
		expect(change).toHaveBeenCalled();
		expect(dataPayloads).toEqual([
			expect.objectContaining({
				inputText: '한',
				isUndoable: true,
			}),
		]);
		destroy();
		await editor.destroy();
	});

	it('starts a new undo typing group after moving the selection', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>slot1</p><p>slot2</p><p>slot3</p>' }, [
			Paragraph,
			Typing,
			Undo,
		]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		const typeAtEnd = (blockIndex: number, text: string): void => {
			const paragraph = editor.model.getRoot('main')!.getChild(blockIndex) as model.Element;
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			});
			for (const char of text) {
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: char });
			}
		};

		typeAtEnd(0, 'aaa');
		typeAtEnd(1, 'bbb');
		typeAtEnd(2, 'ccc');
		expect(editor.getData()).toBe('<p>slot1aaa</p><p>slot2bbb</p><p>slot3ccc</p>');

		editor.execute('undo');

		expect(editor.getData()).toBe('<p>slot1aaa</p><p>slot2bbb</p><p>slot3</p>');

		destroy();
		await editor.destroy();
	});

	it('row 11900 / reference-editor#12382: undo reverts only the last IME composition commit', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [Paragraph, Typing, Undo]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchCompositionEvent(domRoot, 'compositionend', '你');
		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchCompositionEvent(domRoot, 'compositionend', '好');

		expect(editor.getData()).toBe('<p>你好</p>');
		editor.execute('undo');

		expect(editor.getData()).toBe('<p>你</p>');
		destroy();
		await editor.destroy();
	});

	it('appends boundary typing as a small run instead of rewriting a large text node', async () => {
		const largeText = 'x'.repeat(2048);
		const editor = await TypingTestEditor.create({ initialData: `<p>${largeText}</p>` });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const p = focusParagraphEnd(editor);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '尾' });
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '!' });

		const textRuns = [...p.getChildren()].filter(child => child instanceof model.Text) as model.Text[];
		expect(textRuns.map(run => run.data)).toEqual([largeText, '尾!']);
		expect(editor.getData()).toBe(`<p>${largeText}尾!</p>`);

		destroy();
		await editor.destroy();
	});

	it('select-all insertText replaces all blocks in the editing DOM', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>before</p><p>after</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		domRoot.focus();
		selectAllDom(domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'clean slate' });

		expect(editor.getData()).toBe('<p>clean slate</p>');
		expect(domRoot.textContent).toBe('clean slate');
		expect(domRoot.querySelectorAll('p')).toHaveLength(1);

		destroy();
		await editor.destroy();
	});

	it('row 11577 / reference-editor#11907: insertText over paragraph-table-paragraph selection preserves prefix and suffix', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p>Before start</p><table><tr><td><p>Cell</p></td></tr></table><p>End tail</p>' },
			[Paragraph, Table, Typing],
		);
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const last = root.getChild(2) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(first, 7), writer.createPositionAt(last, 3)));
		});
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'typed' });

		expect(editor.getData()).toBe('<p>Before typed tail</p>');
		expect(root.childCount).toBe(1);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(0));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe('Before typed'.length);

		destroy();
		await editor.destroy();
	});

	it('row 7490 / reference-editor#6062: browser spellcheck replacement inside a table cell stays in bounds', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<table><tr><td><p>mispell</p></td></tr></table>' },
			[Paragraph, Table, Typing],
		);
		const root = editor.model.getRoot('main')!;
		const table = root.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 7)));
		});
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		expect(() => dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertReplacementText', data: 'misspell' })).not.toThrow();
		expect(editor.getData()).toContain('<p>misspell</p>');

		destroy();
		await editor.destroy();
	});

	it('rows 11578/11580 / reference-editor#11908/#11910: IME composition over a selected widget replaces only the widget', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p>Image</p><figure class="image"><img src="/image.png" alt=""></figure><p>Tail</p>' },
			[Paragraph, Image, Typing],
		);
		const root = editor.model.getRoot('main')!;
		const image = root.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchCompositionEvent(domRoot, 'compositionend', 'も');

		expect(editor.getData()).toBe('<p>Image</p><p>も</p><p>Tail</p>');
		expect(rootBlockSummary(editor)).toEqual([
			{ name: 'paragraph', text: 'Image' },
			{ name: 'paragraph', text: 'も' },
			{ name: 'paragraph', text: 'Tail' },
		]);

		destroy();
		await editor.destroy();
	});

	it('inherits bold selection attribute on insert', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><strong>x</strong></p>' });
		editor.model.change(writer => {
			const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
			writer.setSelection(writer.createPositionAt(p, 1));
			writer.setSelectionAttribute('bold', true);
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'y' });

		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const texts = [...p.getChildren()].filter(c => c instanceof model.Text) as model.Text[];
		const boldRun = texts.find(t => t.hasAttribute('bold'));
		expect(boldRun?.data).toContain('y');

		destroy();
		await editor.destroy();
	});

	it('row 11575 / reference-editor#11905: insertText over a selected bold word is plain unless bold is pending', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p><strong>word</strong></p>' }, [
			Paragraph,
			BoldEditing,
			Typing,
		]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'plain' });

		expect(editor.getData()).toBe('<p>plain</p>');
		const inserted = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChild(0);
		expect(inserted).toBeInstanceOf(model.Text);
		expect(inserted?.hasAttribute('bold')).toBe(false);

		destroy();
		await editor.destroy();
	});

	it('commits IME text on compositionend with inherited attributes', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>ab</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		focusParagraphEnd(editor);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchCompositionEvent(domRoot, 'compositionend', '你');
		const flat = [...p.getChildren()]
			.filter(c => c instanceof model.Text)
			.map(c => (c as model.Text).data)
			.join('');
		expect(flat).toBe('ab你');

		destroy();
		await editor.destroy();
	});

	it('does not duplicate a final CJK insertText fired after compositionend', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>ab</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		focusParagraphEnd(editor);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertCompositionText', data: 'ni' });
		dispatchCompositionEvent(domRoot, 'compositionend', '你');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '你' });
		const flat = [...p.getChildren()]
			.filter(c => c instanceof model.Text)
			.map(c => (c as model.Text).data)
			.join('');
		expect(flat).toBe('ab你');

		destroy();
		await editor.destroy();
	});

	it('row 11579 / reference-editor#11909: Chinese suggestion commit inserts once after compositionend', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertCompositionText', data: 'moji' });
		dispatchCompositionEvent(domRoot, 'compositionend', '文字');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '文字' });

		expect(editor.getData()).toBe('<p>文字</p>');

		destroy();
		await editor.destroy();
	});

	it('row 12184 / reference-editor#12762: Microsoft Pinyin Chinese dot commit inserts only once', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		dispatchCompositionEvent(domRoot, 'compositionend', '。');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '。' });

		expect(editor.getData()).toBe('<p>。</p>');

		destroy();
		await editor.destroy();
	});

	it('row 11581 / reference-editor#11911: IME composition in a non-empty paragraph inserts without throwing', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>abcd</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		expect(() => dispatchCompositionEvent(domRoot, 'compositionend', '文')).not.toThrow();

		expect(editor.getData()).toBe('<p>ab文cd</p>');

		destroy();
		await editor.destroy();
	});

	it('row 12123 / reference-editor#12690: moving the caret during composition cancels the stale composition commit', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>abcd</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		dispatchCompositionEvent(domRoot, 'compositionend', '文');

		expect(editor.getData()).toBe('<p>abcd</p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);
		destroy();
		await editor.destroy();
	});

	it('row 12124 / reference-editor#12691: selecting elsewhere during composition does not replace that selection', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>abcd</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 1), writer.createPositionAt(paragraph, 3)));
		});
		dispatchCompositionEvent(domRoot, 'compositionend', '文');

		expect(editor.getData()).toBe('<p>abcd</p>');
		expect(editor.model.selection.isCollapsed).toBe(false);
		expect(editor.model.selection.getFirstRange()?.start.offset).toBe(1);
		expect(editor.model.selection.getFirstRange()?.end.offset).toBe(3);
		destroy();
		await editor.destroy();
	});

	it('row 12196 / reference-editor#12778: arrow-moved Japanese composition does not repeat committed text', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>word</p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchCompositionEvent(domRoot, 'compositionstart');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 3)));
		dispatchCompositionEvent(domRoot, 'compositionend', '語');
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '語' });

		expect(editor.getData()).toBe('<p>word</p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(3);

		destroy();
		await editor.destroy();
	});

	it('row 11604 / reference-editor#11949: rapid typing while toggling bold/italic remains stable', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			BoldEditing,
			ItalicEditing,
			Typing,
		]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		expect(() => {
			for (const [index, char] of [...'safari spellcheck stress'].entries()) {
				if (index % 2 === 0) editor.execute('bold');
				if (index % 3 === 0) editor.execute('italic');
				dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: char });
			}
		}).not.toThrow();

		expect(editor.getData().replace(/<[^>]+>/g, '')).toBe('safari spellcheck stress');

		destroy();
		await editor.destroy();
	});

	it('row 12105 / reference-editor#12657: deleteWordBackward deletes a mixed-format word without throwing', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p><strong>fo</strong><i><strong>o</strong>bar</i></p>' },
			[Paragraph, BoldEditing, ItalicEditing, Typing],
		);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset)));

		expect(() => dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteWordBackward' })).not.toThrow();

		expect(editor.getData()).toBe('<p></p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(paragraph);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);
		destroy();
		await editor.destroy();
	});

	it('row 12860 / reference-editor#13850: mobile deleteWordBackward removes the last swiped word', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>first swiped</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteWordBackward' });

		expect(editor.getData()).toBe('<p>first </p>');
		destroy();
		await editor.destroy();
	});

	it('row 11079 / reference-editor#11245: native composing insertText is ignored until compositionend', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>ab</p>' });
		const p = focusParagraphEnd(editor);
		const composingEvent = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'h',
			cancelable: true,
		});
		Object.defineProperty(composingEvent, 'isComposing', { configurable: true, value: true });
		const compositionEnd = new CompositionEvent('compositionend', { data: '変換' });
		if (compositionEnd.data !== '変換') {
			Object.defineProperty(compositionEnd, 'data', { configurable: true, value: '変換' });
		}

		editor.editing.view.fire('beforeinput', composingEvent);
		editor.editing.view.fire('compositionend', compositionEnd);

		const flat = [...p.getChildren()]
			.filter(c => c instanceof model.Text)
			.map(c => (c as model.Text).data)
			.join('');
		expect(composingEvent.defaultPrevented).toBe(false);
		expect(flat).toBe('ab変換');
		await editor.destroy();
	});

	it('deleteContentBackward at block start (offset 0) is a no-op', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>hello</p>' });
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(p, 0));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect((p.getChild(0) as model.Text).data).toBe('hello');

		destroy();
		await editor.destroy();
	});

	it('deleteContentBackward at the start of the first heading resets it to a paragraph', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		editor.model.schema.register('heading1', { inheritAllFrom: '$block' });
		editor.conversion.for('dataDowncast').elementToElement({ model: 'heading1', view: 'h1' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'heading1', view: 'h1' });

		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.remove(root.getChild(0)!);
			const heading = writer.createElement('heading1');
			writer.appendText('Heading', heading);
			const paragraph = writer.createElement('paragraph');
			writer.appendText('Next', paragraph);
			writer.insert(heading, root, 0);
			writer.insert(paragraph, root, 1);
			writer.setSelection(writer.createPositionAt(heading, 0));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(editor.getData()).toBe('<p>Heading</p><p>Next</p>');

		destroy();
		await editor.destroy();
	});

	it('row 14146 / reference-editor#15840: backspace in an empty nested limit block does not merge across the limit boundary', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const schema = editor.model.schema;
		schema.register('outerLimit', {
			allowIn: '$root',
			allowChildren: 'innerLimit',
			isLimit: true,
		});
		schema.register('innerLimit', {
			allowIn: 'outerLimit',
			allowChildren: ['heading1', 'paragraph'],
			isLimit: true,
		});
		schema.register('heading1', {
			allowIn: 'innerLimit',
			allowChildren: '$text',
			isBlock: true,
		});
		schema.extend('paragraph', { allowIn: 'innerLimit' });
		for (const modelName of ['outerLimit', 'innerLimit']) {
			editor.conversion.for('dataDowncast').elementToElement({ model: modelName, view: 'div' });
			editor.conversion.for('editingDowncast').elementToElement({ model: modelName, view: 'div' });
		}
		editor.conversion.for('dataDowncast').elementToElement({ model: 'heading1', view: 'h1' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'heading1', view: 'h1' });

		let inner!: model.Element;
		let emptyParagraph!: model.Element;
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.remove(root.getChild(0)!);
			const outer = writer.createElement('outerLimit');
			inner = writer.createElement('innerLimit');
			const heading = writer.createElement('heading1');
			emptyParagraph = writer.createElement('paragraph');
			writer.appendText('Keep', heading);
			writer.append(heading, inner);
			writer.append(emptyParagraph, inner);
			writer.append(inner, outer);
			writer.insert(outer, root, 0);
			writer.setSelection(writer.createPositionAt(emptyParagraph, 0));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect([...inner.getChildren()].map(child => (child as model.Element).name)).toEqual(['heading1', 'paragraph']);
		expect(((inner.getChild(0) as model.Element).getChild(0) as model.Text).data).toBe('Keep');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(emptyParagraph);

		destroy();
		await editor.destroy();
	});

	it('row 15513 / reference-editor#18383: Backspace at an empty first heading resets it to a paragraph', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		editor.model.schema.register('heading2', { inheritAllFrom: '$block' });
		editor.conversion.for('dataDowncast').elementToElement({ model: 'heading2', view: 'h2' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'heading2', view: 'h2' });
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.remove(root.getChild(0)!);
			const heading = writer.createElement('heading2');
			writer.insert(heading, root, 0);
			writer.setSelection(writer.createPositionAt(heading, 0));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
		domRoot.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect(editor.getData()).toBe('<p></p>');
		destroy();
		await editor.destroy();
	});

	it('Backspace keydown at an empty first heading resets it to a paragraph (#18541)', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		editor.model.schema.register('heading2', { inheritAllFrom: '$block' });
		editor.conversion.for('dataDowncast').elementToElement({ model: 'heading2', view: 'h2' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'heading2', view: 'h2' });

		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			writer.remove(root.getChild(0)!);
			const heading = writer.createElement('heading2');
			const paragraph = writer.createElement('paragraph');
			writer.appendText('Next', paragraph);
			writer.insert(heading, root, 0);
			writer.insert(paragraph, root, 1);
			writer.setSelection(writer.createPositionAt(heading, 0));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		domRoot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));

		expect(editor.getData()).toBe('<p></p><p>Next</p>');
		expect(editor.model.selection.getFirstPosition()?.parent.name).toBe('paragraph');

		destroy();
		await editor.destroy();
	});

	it('row 13202 / reference-editor#14390: Backspace at an empty initial block quote exits the quote', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<blockquote><p></p></blockquote><p>Next</p>' }, [
			BlockQuoteEditing,
			Typing,
		]);
		const quote = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const paragraph = quote.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		domRoot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));

		expect(editor.getData()).toBe('<p></p><p>Next</p>');
		expect(editor.model.selection.getFirstPosition()?.parent.name).toBe('paragraph');

		destroy();
		await editor.destroy();
	});

	it('row 13202 / reference-editor#14390: Backspace at an empty initial code block resets it to a paragraph', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<pre><code class="language-plaintext"></code></pre><p>Next</p>' },
			[Paragraph, CodeBlockEditing, Typing],
		);
		const codeBlock = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(codeBlock, 0)));

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		domRoot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));

		expect(editor.getData()).toBe('<p></p><p>Next</p>');
		expect(editor.model.selection.getFirstPosition()?.parent.name).toBe('paragraph');

		destroy();
		await editor.destroy();
	});

	it('row 13213 / reference-editor#14411: Backspace in an empty document does not throw or lose selection', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		expect(() =>
			domRoot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true })),
		).not.toThrow();
		expect(editor.getData()).toBe('<p></p>');
		expect(editor.model.selection.getFirstPosition()?.parent.name).toBe('paragraph');

		destroy();
		await editor.destroy();
	});

	it('deleteContentBackward removes a non-collapsed selection', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>hello</p>' });
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		editor.editing.forceRender();

		const textNode = domRoot.querySelector('p')!.firstChild as Text;
		const range = document.createRange();
		range.setStart(textNode, 1);
		range.setEnd(textNode, 4);
		const sel = window.getSelection()!;
		sel.removeAllRanges();
		sel.addRange(range);

		dispatchInputEvent(domRoot, 'beforeinput', {
			inputType: 'deleteContentBackward',
		});

		expect((p.getChild(0) as model.Text).data).toBe('ho');

		destroy();
		await editor.destroy();
	});

	it('row 8023 / reference-editor#6608: select-all Backspace deletes text plus a trailing image', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData: '<p>Text before</p><figure class="image"><img src="/image.png" alt=""></figure>',
			},
			[Paragraph, Image, Typing],
		);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(editor.getData()).toBe('<p></p>');
		expect(editor.getData()).not.toContain('image.png');
		expect(editor.getData()).not.toContain('Text before');
		destroy();
		await editor.destroy();
	});

	it('row 13307 / reference-editor#14555: deleting selected content ending with an inline image restores viewport scroll', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData: '<p>Logo <img src="/logo.png" alt="logo"></p>',
			},
			[Paragraph, Image, Typing],
		);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));
		const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
		const scrollXDescriptor = Object.getOwnPropertyDescriptor(window, 'scrollX');
		const scrollYDescriptor = Object.getOwnPropertyDescriptor(window, 'scrollY');
		Object.defineProperty(window, 'scrollX', { configurable: true, value: 12 });
		Object.defineProperty(window, 'scrollY', { configurable: true, value: 345 });

		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			await new Promise<void>(resolve => queueMicrotask(resolve));

			expect(editor.getData()).toBe('<p></p>');
			expect(scrollTo).toHaveBeenCalledWith(12, 345);
		} finally {
			scrollTo.mockRestore();
			if (scrollXDescriptor) Object.defineProperty(window, 'scrollX', scrollXDescriptor);
			if (scrollYDescriptor) Object.defineProperty(window, 'scrollY', scrollYDescriptor);
		}
		destroy();
		await editor.destroy();
	});

	it('row 13312 / reference-editor#14565: Backspace on a selected word removes one adjacent space on macOS', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>This is a simple test</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(paragraph, 'This is a '.length),
					writer.createPositionAt(paragraph, 'This is a simple'.length),
				),
			);
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(editor.getData()).toBe('<p>This is a test</p>');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe('This is a '.length);
		destroy();
		await editor.destroy();
	});

	it('row 13341 / reference-editor#14604: text replacement fires the delete event before replacing selection', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>wrong word</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)));
		});
		const deleteSpy = vi.fn();
		editor.editing.view.on('delete', deleteSpy);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertReplacementText', data: 'right' });

		expect(deleteSpy).toHaveBeenCalledTimes(1);
		expect((deleteSpy.mock.calls[0]?.[1] as { direction: string }).direction).toBe('replace');
		expect(editor.getData()).toBe('<p>right word</p>');
		destroy();
		await editor.destroy();
	});

	it('row 13342 / reference-editor#14605: Backspace inside a code block restores viewport scroll', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<pre><code class="language-plaintext">line one</code></pre>' },
			[Paragraph, CodeBlockEditing, Typing],
		);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const codeBlock = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(codeBlock, codeBlock.maxOffset)));
		const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
		const scrollXDescriptor = Object.getOwnPropertyDescriptor(window, 'scrollX');
		const scrollYDescriptor = Object.getOwnPropertyDescriptor(window, 'scrollY');
		Object.defineProperty(window, 'scrollX', { configurable: true, value: 7 });
		Object.defineProperty(window, 'scrollY', { configurable: true, value: 432 });

		try {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			await new Promise<void>(resolve => queueMicrotask(resolve));

			expect(editor.getData()).toBe('<pre><code class="language-plaintext">line on</code></pre>');
			expect(scrollTo).toHaveBeenCalledWith(7, 432);
		} finally {
			scrollTo.mockRestore();
			if (scrollXDescriptor) Object.defineProperty(window, 'scrollX', scrollXDescriptor);
			if (scrollYDescriptor) Object.defineProperty(window, 'scrollY', scrollYDescriptor);
		}
		destroy();
		await editor.destroy();
	});

	it('row 13343 / reference-editor#14606: typing scrolls the new selection into view after input', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Tail</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);
		const scrollSpy = vi.spyOn(editor.editing.view, 'scrollToTheSelection').mockReturnValue(true);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: '!' });

		expect(editor.getData()).toBe('<p>Tail!</p>');
		expect(scrollSpy).toHaveBeenCalledTimes(1);
		scrollSpy.mockRestore();
		destroy();
		await editor.destroy();
	});

	it('row 12291 / reference-editor#12929: typing over a selection ending with a widget replaces the selection', async () => {
		const editor = await TypingTestEditor.create(
			{
				initialData: '<p>Text before</p><figure class="image"><img src="/image.png" alt=""></figure>',
			},
			[Paragraph, Image, Typing],
		);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'x' });

		expect(editor.getData()).toBe('<p>x</p>');
		expect(editor.getData()).not.toContain('image.png');
		destroy();
		await editor.destroy();
	});

	it('row 11574 / reference-editor#11904: select-all Delete clears content with an image widget at document boundaries', async () => {
		for (const initialData of [
			'<figure class="image"><img src="/start.png" alt=""></figure><p>Tail</p>',
			'<p>Head</p><figure class="image"><img src="/end.png" alt=""></figure>',
		]) {
			const editor = await TypingTestEditor.create({ initialData }, [Paragraph, Image, Typing]);
			domRoot = document.createElement('div');
			document.body.appendChild(domRoot);
			const { destroy } = mountViewObservers(editor, domRoot);
			const root = editor.model.getRoot('main')!;
			editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentForward' });

			expect(editor.getData()).toBe('<p></p>');
			expect(editor.getData()).not.toContain('/start.png');
			expect(editor.getData()).not.toContain('/end.png');
			destroy();
			await editor.destroy();
			domRoot.remove();
		}
	});

	it('row 11374 / reference-editor#11647: deleting from one paragraph start to the next removes the empty paragraph', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>First</p><p>Second</p><p>Third</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const second = root.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(second, 0)),
			);
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(editor.getData()).toBe('<p>Second</p><p>Third</p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(second);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);

		destroy();
		await editor.destroy();
	});

	it('row 8095 / reference-editor#6680: range deletion does not merge a trailing heading into a paragraph', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Foo</p><p>Bar</p>' }, [Paragraph, Typing]);
		editor.model.schema.register('heading1', { inheritAllFrom: '$block' });
		editor.conversion.for('upcast').elementToElement({ view: 'h1', model: 'heading1' });
		editor.conversion.for('dataDowncast').elementToElement({ model: 'heading1', view: 'h1' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'heading1', view: 'h1' });
		editor.setData('<p>Foo</p><p>Bar</p><h1>Bom</h1>');
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const heading = root.getChild(2) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(first, 0), writer.createPositionAt(heading, 0)),
			);
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(rootBlockSummary(editor)).toEqual([
			{ name: 'paragraph', text: '' },
			{ name: 'heading1', text: 'Bom' },
		]);
		expect(editor.getData()).toBe('<p></p><h1>Bom</h1>');
		destroy();
		await editor.destroy();
	});

	it('deleteContentBackward removes a list wrapper when all selected list item text is deleted (#812)', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p>Intro</p><ul><li>one</li><li>two</li></ul><p>Tail</p>' },
			[Paragraph, List, Typing],
		);

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		editor.editing.forceRender();

		const listItems = domRoot.querySelectorAll('li');
		const firstText = listItems[0]!.firstChild as Text;
		const secondText = listItems[1]!.firstChild as Text;
		const range = document.createRange();
		range.setStart(firstText, 0);
		range.setEnd(secondText, secondText.data.length);
		const sel = window.getSelection()!;
		sel.removeAllRanges();
		sel.addRange(range);

		dispatchInputEvent(domRoot, 'beforeinput', {
			inputType: 'deleteContentBackward',
		});

		expect(editor.getData()).toBe('<p>Intro</p><p></p><p>Tail</p>');
		expect(editor.model.selection.getFirstPosition()?.parent.name).toBe('paragraph');

		destroy();
		await editor.destroy();
	});

	it('row 29899 / tinymce#10146: prevented beforeinput keeps non-collapsed list selection intact', async () => {
		const editor = await TypingTestEditor.create(
			{ initialData: '<p>Intro</p><ul><li>one</li><li>two</li></ul><p>Tail</p>' },
			[Paragraph, List, Typing],
		);

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		editor.editing.forceRender();

		const listItems = domRoot.querySelectorAll('li');
		const firstText = listItems[0]!.firstChild as Text;
		const secondText = listItems[1]!.firstChild as Text;
		const range = document.createRange();
		range.setStart(firstText, 0);
		range.setEnd(secondText, secondText.data.length);
		const sel = window.getSelection()!;
		sel.removeAllRanges();
		sel.addRange(range);

		domRoot.addEventListener('beforeinput', event => event.preventDefault(), { capture: true, once: true });
		const event = new InputEvent('beforeinput', {
			inputType: 'deleteContentBackward',
			bubbles: true,
			cancelable: true,
		});

		domRoot.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>Intro</p><ul><li>one</li><li>two</li></ul><p>Tail</p>');

		destroy();
		await editor.destroy();
	});

	it('deleteContentBackward removes one grapheme at block start boundary', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>ab</p>' });
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(p, 1));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect((p.getChild(0) as model.Text).data).toBe('b');

		destroy();
		await editor.destroy();
	});

	it('deleteContentBackward keeps a collapsed marker at the new caret position', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>foobar</p>' });
		const p = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			const position = writer.createPositionAt(p, 3);
			writer.addMarker('comment:caret', {
				range: writer.createRange(position, position),
				usingOperation: true,
				affectsData: false,
			});
			writer.setSelection(position);
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		const marker = editor.model.markers.get('comment:caret')!;
		expect(editor.getData()).toBe('<p>fobar</p>');
		expect(marker).toBeTruthy();
		expect(marker.getRange().isCollapsed).toBe(true);
		expect(marker.getStart().path).toEqual([0, 2]);

		destroy();
		await editor.destroy();
	});

	it('deleteContentBackward at block start selects the previous object block', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		if (!editor.model.schema.isRegistered('objectBlock')) {
			editor.model.schema.register('objectBlock', { inheritAllFrom: '$blockObject' });
		}
		let objectBlock!: model.Element;
		let paragraph!: model.Element;
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			const existing = root.getChild(0);
			if (existing) writer.remove(existing);
			objectBlock = writer.createElement('objectBlock');
			paragraph = writer.createElement('paragraph');
			writer.appendText('x', paragraph);
			writer.insert(objectBlock, root, 0);
			writer.insert(paragraph, root, 1);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(editor.model.selection.getSelectedElement()).toBe(objectBlock);
		expect(editor.model.getRoot('main')!.childCount).toBe(2);
		expect((paragraph.getChild(0) as model.Text).data).toBe('x');

		destroy();
		await editor.destroy();
	});

	it('Backspace keydown removes an empty nested block before native selection moves (#10567)', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		editor.model.schema.register('OzDiv', {
			allowIn: '$root',
			allowChildren: '$block',
			isBlock: true,
			isContent: true,
		});
		editor.model.schema.extend('$block', { allowIn: 'OzDiv' });
		editor.conversion.for('upcast').elementToElement({ view: 'div', model: 'OzDiv' });
		editor.conversion.for('dataDowncast').elementToElement({ model: 'OzDiv', view: 'div' });
		editor.conversion.for('editingDowncast').elementToElement({ model: 'OzDiv', view: 'div' });
		editor.setData('<div><p>A</p><p></p></div>');

		const oz = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const emptyParagraph = oz.getChild(1) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(emptyParagraph, 0));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		domRoot.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true }));

		expect(editor.getData()).toBe('<div><p>A</p></div>');
		expect(editor.model.selection.getFirstPosition()?.path).toEqual([0, 0, 1]);

		destroy();
		await editor.destroy();
	});

	it('deleteContentBackward at an empty block after an object removes the empty block and selects the object', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		if (!editor.model.schema.isRegistered('objectBlock')) {
			editor.model.schema.register('objectBlock', { inheritAllFrom: '$blockObject' });
		}
		let objectBlock!: model.Element;
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			const paragraph = root.getChild(0) as model.Element;
			objectBlock = writer.createElement('objectBlock');
			writer.insert(objectBlock, root, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		const root = editor.model.getRoot('main')!;
		expect(root.childCount).toBe(1);
		expect(root.getChild(0)).toBe(objectBlock);
		expect(editor.model.selection.getSelectedElement()).toBe(objectBlock);

		destroy();
		await editor.destroy();
	});

	it('row 12194 / reference-editor#12776: deleting empty paragraphs adjacent to a widget keeps the widget', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		if (!editor.model.schema.isRegistered('objectBlock')) {
			editor.model.schema.register('objectBlock', { inheritAllFrom: '$blockObject' });
		}
		let objectBlock!: model.Element;
		let firstParagraph!: model.Element;
		let lastParagraph!: model.Element;
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			const existing = root.getChild(0);
			if (existing) writer.remove(existing);
			firstParagraph = writer.createElement('paragraph');
			objectBlock = writer.createElement('objectBlock');
			lastParagraph = writer.createElement('paragraph');
			writer.insert(firstParagraph, root, 0);
			writer.insert(objectBlock, root, 1);
			writer.insert(lastParagraph, root, 2);
			writer.setSelection(writer.createPositionAt(firstParagraph, 0));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentForward' });

		let root = editor.model.getRoot('main')!;
		expect(root.childCount).toBe(2);
		expect(root.getChild(0)).toBe(objectBlock);
		expect(root.getChild(1)).toBe(lastParagraph);

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(lastParagraph, 0)));
		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		root = editor.model.getRoot('main')!;
		expect(root.childCount).toBe(1);
		expect(root.getChild(0)).toBe(objectBlock);
		expect(editor.model.selection.getSelectedElement()).toBe(objectBlock);

		destroy();
		await editor.destroy();
	});

	it('deleteContentForward at a boundary before a selectable object removes the object (#5043)', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>before</p><p>after</p>' });
		if (!editor.model.schema.isRegistered('objectBlock')) {
			editor.model.schema.register('objectBlock', { inheritAllFrom: '$blockObject' });
		}
		let objectBlock!: model.Element;
		editor.model.change(writer => {
			const root = editor.model.getRoot('main')!;
			objectBlock = writer.createElement('objectBlock');
			writer.insert(objectBlock, root, 1);
			writer.setSelection(writer.createPositionBefore(objectBlock));
		});

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentForward' });

		const root = editor.model.getRoot('main')!;
		expect([...root.getChildren()]).not.toContain(objectBlock);
		expect(root.childCount).toBe(2);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(1));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);

		destroy();
		await editor.destroy();
	});

	it('undo restores repeated root-end backspace deletions across an object block and text blocks', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>A</p><p>B</p><p>C</p>' }, [
			Paragraph,
			Typing,
			Undo,
		]);
		if (!editor.model.schema.isRegistered('objectBlock')) {
			editor.model.schema.register('objectBlock', { inheritAllFrom: '$blockObject' });
		}

		editor.model.change(
			writer => {
				const root = editor.model.getRoot('main')!;
				writer.insert(writer.createElement('objectBlock'), root, 1);
			},
			{ isUndoable: false },
		);

		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const before = rootBlockSummary(editor);

		for (let i = 0; i < 6; i++) {
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(editor.model.getRoot('main')!, 'end'));
			});
			editor.editing.forceRender();
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
		}
		for (let i = 0; i < 6; i++) {
			editor.execute('undo');
		}

		expect(rootBlockSummary(editor)).toEqual(before);

		destroy();
		await editor.destroy();
	});

	it('row 14873 / reference-editor#17096: each empty-block Backspace merge creates a separate undo step', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Start</p><p></p><p></p><p></p>' }, [
			Paragraph,
			Typing,
			Undo,
		]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;

		for (let index = 0; index < 3; index++) {
			editor.model.change(writer => {
				const lastBlock = root.getChild(root.childCount - 1) as model.Element;
				writer.setSelection(writer.createPositionAt(lastBlock, 0));
			});
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
		}

		expect(root.childCount).toBe(1);
		editor.execute('undo');

		expect(root.childCount).toBe(2);
		expect(editor.getData()).toBe('<p>Start</p><p></p>');
		destroy();
		await editor.destroy();
	});

	it('uses the injectable typing probe sink instead of importing engine.debug', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);
		const record = vi.fn();
		setTypingInputProbeSink({ isEnabled: () => true, record });

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'z' });

		expect(record).toHaveBeenCalledWith('typing:beforeinput', expect.objectContaining({ inputType: 'insertText' }));
		expect(record).toHaveBeenCalledWith('typing:insertText', expect.objectContaining({ text: '"z"' }));

		destroy();
		await editor.destroy();
	});

	it('has an explicit Intl.Segmenter fallback path for grapheme boundaries', () => {
		expect(graphemeBoundaryBefore('ab', null)).toBe(1);
		expect(graphemeBoundaryAfter('ab', null)).toBe(1);
	});
});
