// SPDX-License-Identifier: MIT
import { describe, expect, it, afterEach } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Undo } from '../../undo/src/index.js';
import { Table } from '../../table/src/index.js';
import { TypingTestEditor, Typing, Paragraph, mountViewObservers } from './_helpers.js';
import { dispatchInputEvent } from './inputevent-helper.js';
import { findLastTextPosition } from '../src/insertutils.js';

class Heading2FixtureEditing extends Plugin {
	static override readonly pluginName = 'Heading2FixtureEditing';

	override init(): void {
		this.editor.model.schema.register('heading2', { inheritAllFrom: '$block' });
	}
}

class InlineWidgetFixtureEditing extends Plugin {
	static override readonly pluginName = 'InlineWidgetFixtureEditing';

	override init(): void {
		this.editor.model.schema.register('inlineWidget', {
			inheritTypesFrom: '$inlineObject',
			allowIn: '$block',
		});
	}
}

function focusParagraphEnd(ed: TypingTestEditor): model.Element {
	const paragraph = ed.model.getRoot('main')!.getChild(0) as model.Element;
	ed.model.change(writer => {
		const pos = findLastTextPosition(paragraph) ?? writer.createPositionAt(paragraph, 0);
		writer.setSelection(pos);
	});
	return paragraph;
}

function textContent(element: model.Element): string {
	return [...element.getChildren()]
		.filter((child): child is model.Text => child instanceof model.Text)
		.map(child => child.data)
		.join('');
}

describe('issue corpus typing P0/P1 regressions', () => {
	let domRoot: HTMLDivElement;

	afterEach(() => {
		if (domRoot?.parentNode) domRoot.parentNode.removeChild(domRoot);
	});

	it('rows 2141/2155: backward delete removes one Unicode code point, not the whole combining sequence', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>a\u0301</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		focusParagraphEnd(editor);

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(editor.getData()).toBe('<p>a</p>');
		destroy();
		await editor.destroy();
	});

	it('row 14736 / reference-editor#16839: Android Chrome-style repeated Backspace keeps the caret after remaining text', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>Delete this</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = focusParagraphEnd(editor);

		for (const expected of ['Delete thi', 'Delete th', 'Delete t', 'Delete ', 'Delete']) {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			expect(textContent(paragraph)).toBe(expected);
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(expected.length);
		}

		destroy();
		await editor.destroy();
	});

	it('row 14738 / reference-editor#16851: Arabic combining marks are deleted one code point at a time', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p>جيِّد</p>' });
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = focusParagraphEnd(editor);

		for (const expected of ['جيِّ', 'جيّ', 'جي', 'ج']) {
			dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });
			expect(textContent(paragraph)).toBe(expected);
			expect(editor.model.selection.getFirstPosition()?.offset).toBe(expected.length);
		}

		destroy();
		await editor.destroy();
	});

	it('row 2040: moving the caret starts a fresh typing undo group', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [Paragraph, Typing, Undo]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = focusParagraphEnd(editor);

		for (const ch of 'aaa') dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ch });
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 1)));
		for (const ch of 'bbb') dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ch });
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset)));
		for (const ch of 'ccc') dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: ch });

		expect(editor.getData()).toBe('<p>abbbaaccc</p>');
		editor.execute('undo');
		expect(editor.getData()).toBe('<p>abbbaa</p>');

		destroy();
		await editor.destroy();
	});

	it('row 2194: deleting a selection spanning heading and paragraph merges the paragraph tail into the heading', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			Typing,
			Heading2FixtureEditing,
		]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const heading = writer.createElement('heading2');
			const paragraph = writer.createElement('paragraph');
			writer.append(heading, root);
			writer.append(paragraph, root);
			writer.insertText('Hello world!', heading, 0);
			writer.insertText('This is a paragraph.', paragraph, 0);
			writer.setSelection(
				writer.createRange(writer.createPositionAt(heading, 8), writer.createPositionAt(paragraph, 2)),
			);
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'deleteContentBackward' });

		expect(root.childCount).toBe(1);
		const heading = root.getChild(0) as model.Element;
		expect(heading.name).toBe('heading2');
		expect(textContent(heading)).toBe('Hello wois is a paragraph.');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(heading);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(8);

		destroy();
		await editor.destroy();
	});

	it('row 6034 / reference-editor#1548: typing over a selected inline widget replaces it at the same offset', async () => {
		const editor = await TypingTestEditor.create({ initialData: '<p></p>' }, [
			Paragraph,
			Typing,
			InlineWidgetFixtureEditing,
		]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		const paragraph = focusParagraphEnd(editor);
		editor.model.change(writer => {
			writer.insertText('A', {}, paragraph, 0);
			const widget = writer.createElement('inlineWidget');
			writer.insert(widget, paragraph, 1);
			writer.insertText('B', {}, paragraph, 2);
			writer.setSelection(writer.createRangeOn(widget));
		});

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'X' });

		expect(textContent(paragraph)).toBe('AXB');
		expect([...paragraph.getChildren()].some(child => child instanceof model.Element && child.name === 'inlineWidget')).toBe(
			false,
		);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(2);
		destroy();
		await editor.destroy();
	});

	it('row 13090 / reference-editor#14232: insertText overwrites select-all content when a table is last', async () => {
		const editor = await TypingTestEditor.create({}, [Paragraph, Table, Typing]);
		domRoot = document.createElement('div');
		document.body.appendChild(domRoot);
		const { destroy } = mountViewObservers(editor, domRoot);
		editor.setData('<p>Before</p><table><tr><td><p>Cell</p></td></tr></table>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(root)));

		dispatchInputEvent(domRoot, 'beforeinput', { inputType: 'insertText', data: 'X' });

		expect(editor.getData()).toBe('<p>X</p>');
		destroy();
		await editor.destroy();
	});
});
