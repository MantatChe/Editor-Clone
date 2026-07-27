// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Enter, TestEditor, enterBlock } from './_helpers.js';

class NestedBlockFixtureEditing extends Plugin {
	static override readonly pluginName = 'NestedBlockFixtureEditing';

	override init(): void {
		this.editor.model.schema.register('details', {
			allowIn: '$root',
			allowChildren: 'detailsSummary',
			isBlock: true,
		});
		this.editor.model.schema.register('detailsSummary', {
			allowIn: 'details',
			allowChildren: '$text',
		});
	}
}

class HeadingFixtureEditing extends Plugin {
	static override readonly pluginName = 'HeadingFixtureEditing';

	override init(): void {
		this.editor.model.schema.register('heading1', { inheritAllFrom: '$block' });
	}
}

class NonCopyingAttributeFixtureEditing extends Plugin {
	static override readonly pluginName = 'NonCopyingAttributeFixtureEditing';

	override init(): void {
		this.editor.model.schema.extend('$text', { allowAttributes: 'commentThread' });
		this.editor.model.schema.setAttributeProperties('commentThread', { copyOnEnter: false });
	}
}

class NonCopyingBlockAttributeFixtureEditing extends Plugin {
	static override readonly pluginName = 'NonCopyingBlockAttributeFixtureEditing';

	override init(): void {
		this.editor.model.schema.extend('paragraph', { allowAttributes: 'id' });
		this.editor.model.schema.setAttributeProperties('id', { copyOnEnter: false });
	}
}

function firstBlock(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

function setSelectionInFirstBlock(editor: TestEditor, offset: number | 'end'): void {
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(firstBlock(editor), offset));
	});
}

describe('Enter', () => {
	it('row 12266 / reference-editor#12885: exposes enterBlock utility for integrations', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello</p>' });
		setSelectionInFirstBlock(editor, 2);

		enterBlock(editor);

		expect(editor.getData()).toBe('<p>he</p><p>llo</p>');
		await editor.destroy();
	});

	it('splits the current paragraph from beforeinput insertParagraph', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello</p>' });
		setSelectionInFirstBlock(editor, 2);

		const event = new InputEvent('beforeinput', {
			inputType: 'insertParagraph',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>he</p><p>llo</p>');
		await editor.destroy();
	});

	it('row 11576 / reference-editor#11906: handles GBoard-style composing insertParagraph at block end', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello</p>' });
		setSelectionInFirstBlock(editor, 'end');

		const event = new InputEvent('beforeinput', {
			inputType: 'insertParagraph',
			cancelable: true,
			bubbles: true,
		});
		Object.defineProperty(event, 'isComposing', { configurable: true, value: true });
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>hello</p><p></p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(editor.model.getRoot('main')!.getChild(1));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);
		await editor.destroy();
	});

	it('splits on Enter keydown and prevents the native mutation', async () => {
		const editor = await TestEditor.create({ initialData: '<p>alpha</p>' });
		setSelectionInFirstBlock(editor, 3);
		let inputKey: string | null | undefined;
		let inputType: string | null | undefined;
		editor.model.on('change:data', (_info, payload) => {
			inputKey = payload.inputKey;
			inputType = payload.inputType;
		});

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p>alp</p><p>ha</p>');
		expect(inputKey).toBe('Enter');
		expect(inputType).toBe('insertParagraph');
		await editor.destroy();
	});

	it('row 13155 / reference-editor#14332: exposes Enter origin metadata in change:data payload', async () => {
		const editor = await TestEditor.create({ initialData: '<p>alpha</p>' });
		setSelectionInFirstBlock(editor, 2);
		let inputKey: string | null | undefined;
		let inputType: string | null | undefined;
		editor.model.on('change:data', (_info, payload) => {
			inputKey = payload.inputKey;
			inputType = payload.inputType;
		});

		const event = new InputEvent('beforeinput', {
			inputType: 'insertParagraph',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(inputKey).toBe('Enter');
		expect(inputType).toBe('insertParagraph');
		await editor.destroy();
	});

	it('reverse row 29324 / tinymce#8640: user keydown listeners observe data before Enter mutates it', async () => {
		const editor = await TestEditor.create({ initialData: '<p>mytext1</p>' });
		setSelectionInFirstBlock(editor, 2);
		let dataDuringKeydown = '';

		editor.editing.view.on('keydown', () => {
			dataDuringKeydown = editor.getData();
		});

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', event);

		expect(dataDuringKeydown).toBe('<p>mytext1</p>');
		expect(editor.getData()).toBe('<p>my</p><p>text1</p>');
		await editor.destroy();
	});

	it('row 2395 creates one empty paragraph when Enter replaces the whole document selection', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Alpha</p><p>Beta</p>' });
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(root));
		});

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p></p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(0));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);
		await editor.destroy();
	});

	it('places the caret inside a new empty paragraph when splitting at block end', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello</p>' });
		setSelectionInFirstBlock(editor, 'end');

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', event);

		expect(editor.getData()).toBe('<p>hello</p><p></p>');
		const caretParent = editor.model.selection.getFirstPosition()?.parent;
		expect(caretParent?.name).toBe('paragraph');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);
		expect(caretParent?.getChild(0)).toBeUndefined();
		await editor.destroy();
	});

	it('carries active text attributes to the new block when splitting at block end', async () => {
		const editor = await TestEditor.create();
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const paragraph = writer.insertElement('paragraph', root, 0);
			writer.insertText('bold', { bold: true }, paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.model.selection.getAttribute('bold')).toBe(true);

		editor.model.change(writer => {
			const caret = editor.model.selection.getFirstPosition()!;
			const attrs = Object.fromEntries(editor.model.selection.getAttributes());
			writer.insertText('x', attrs, caret.parent as model.Element, caret.offset);
		});

		const newBlock = root.getChild(1) as model.Element;
		const inserted = newBlock.getChild(0);
		expect(inserted).toBeInstanceOf(model.Text);
		expect(inserted?.getAttribute('bold')).toBe(true);
		await editor.destroy();
	});

	it('row 9114 does not carry text attributes marked copyOnEnter false to the new block', async () => {
		const editor = await TestEditor.create({ initialData: '' }, [Enter, NonCopyingAttributeFixtureEditing]);
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const paragraph = writer.insertElement('paragraph', root, 0);
			writer.insertText('annotated', { commentThread: 'thread-1' }, paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.model.selection.getAttribute('commentThread')).toBeUndefined();

		editor.model.change(writer => {
			const caret = editor.model.selection.getFirstPosition()!;
			const attrs = Object.fromEntries(editor.model.selection.getAttributes());
			writer.insertText('plain', attrs, caret.parent as model.Element, caret.offset);
		});

		const newBlock = root.getChild(1) as model.Element;
		const inserted = newBlock.getChild(0);
		expect(inserted).toBeInstanceOf(model.Text);
		expect(inserted?.getAttribute('commentThread')).toBeUndefined();
		await editor.destroy();
	});

	it('row 11285 / reference-editor#11518: does not copy block attributes marked copyOnEnter false to the split block', async () => {
		const editor = await TestEditor.create({ initialData: '' }, [Enter, NonCopyingBlockAttributeFixtureEditing]);
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const paragraph = writer.insertElement('paragraph', { id: 'my-id' }, root, 0);
			writer.insertText('Test', {}, paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect((root.getChild(0) as model.Element).getAttribute('id')).toBe('my-id');
		expect((root.getChild(1) as model.Element).getAttribute('id')).toBeUndefined();
		await editor.destroy();
	});

	it('inserts a paragraph before a non-empty block when pressing Enter at offset 0', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello</p>' });
		setSelectionInFirstBlock(editor, 0);

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		expect(() => editor.editing.view.fire('keydown', event)).not.toThrow();

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe('<p></p><p>hello</p>');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(firstBlock(editor));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);
		await editor.destroy();
	});

	it('does not throw when pressing Enter at the beginning of a heading block', async () => {
		const editor = await TestEditor.create({ initialData: '' }, [Enter, HeadingFixtureEditing]);
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const heading = writer.createElement('heading1');
			writer.append(heading, root);
			writer.insertText('Heading', {}, heading, 0);
			writer.setSelection(writer.createPositionAt(heading, 0));
		});

		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		expect(() => editor.editing.view.fire('keydown', event)).not.toThrow();

		expect(event.defaultPrevented).toBe(true);
		expect(root.childCount).toBe(2);
		expect((root.getChild(0) as model.Element).name).toBe('paragraph');
		expect((root.getChild(0) as model.Element).maxOffset).toBe(0);
		expect((root.getChild(1) as model.Element).name).toBe('heading1');
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(root.getChild(0));
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);
		await editor.destroy();
	});

	it('does not split while the keyboard event is composing', async () => {
		const editor = await TestEditor.create({ initialData: '<p>ime</p>' });
		setSelectionInFirstBlock(editor, 1);

		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			isComposing: true,
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(false);
		expect(editor.getData()).toBe('<p>ime</p>');
		await editor.destroy();
	});

	it('leaves Shift+Enter for hard-break handling', async () => {
		const editor = await TestEditor.create({ initialData: '<p>soft</p>' });
		setSelectionInFirstBlock(editor, 2);

		const event = new KeyboardEvent('keydown', {
			key: 'Enter',
			shiftKey: true,
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(false);
		expect(editor.getData()).toBe('<p>soft</p>');
		await editor.destroy();
	});

	it('ignores non-paragraph beforeinput types', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello</p>' });
		setSelectionInFirstBlock(editor, 2);

		const event = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'x',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', event);

		expect(event.defaultPrevented).toBe(false);
		expect(editor.getData()).toBe('<p>hello</p>');
		await editor.destroy();
	});

	it('handles duplicate keydown Enter and insertParagraph beforeinput at block end', async () => {
		const editor = await TestEditor.create({ initialData: '<p>hello</p>' });
		setSelectionInFirstBlock(editor, 'end');

		const keydown = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', keydown);
		const beforeinput = new InputEvent('beforeinput', {
			inputType: 'insertParagraph',
			cancelable: true,
			bubbles: true,
		});
		editor.editing.view.fire('beforeinput', beforeinput);

		expect(editor.getData()).toBe('<p>hello</p><p></p>');
		expect(editor.model.selection.getFirstPosition()?.parent?.name).toBe('paragraph');
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);

		editor.model.change(writer => {
			writer.insertText('Next', {}, editor.model.selection.getFirstPosition()!.parent as model.Element, 0);
		});
		expect(editor.getData()).toBe('<p>hello</p><p>Next</p>');
		await editor.destroy();
	});

	it('splits at a mid-paragraph caret without leaving the caret in the previous block', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello world</p>' });
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(firstBlock(editor), 5));
		});

		const keydown = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		editor.editing.view.fire('keydown', keydown);

		expect(editor.getData()).toBe('<p>Hello</p><p> world</p>');
		expect(editor.model.selection.getFirstPosition()?.parent?.index).toBe(1);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(0);

		editor.model.change(writer => {
			writer.insertText('X', {}, editor.model.selection.getFirstPosition()!.parent as model.Element, 0);
		});
		expect(editor.getData()).toBe('<p>Hello</p><p>X world</p>');
		await editor.destroy();
	});

	it('does not split a block using an offset from a nested non-block child', async () => {
		const editor = await TestEditor.create({ initialData: '' }, [Enter, NestedBlockFixtureEditing]);
		const root = editor.model.getRoot('main')!;

		editor.model.change(writer => {
			const details = writer.insertElement('details', {}, root, 0);
			const summary = writer.insertElement('detailsSummary', {}, details, 0);
			writer.insertText('Nested summary', {}, summary, 0);
			writer.setSelection(writer.createPositionAt(summary, 'end'));
		});

		const beforeNames = [...root.getChildren()].map(child =>
			child instanceof model.Element ? child.name : '$text',
		);
		const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
		expect(() => editor.editing.view.fire('keydown', event)).not.toThrow();
		expect(event.defaultPrevented).toBe(true);
		expect([...root.getChildren()].map(child => (child instanceof model.Element ? child.name : '$text'))).toEqual(
			beforeNames,
		);

		await editor.destroy();
	});
});
