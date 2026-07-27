// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { List, LIST_INDENT_ATTRIBUTE, LIST_ITEM_MODEL, LIST_MODEL, LIST_TYPE_ATTRIBUTE } from '@editor-clone/list';
import { Paragraph } from '@editor-clone/paragraph';
import Enter from '../../enter/src/enter.js';
import { HardBreak } from '../../hard-break/src/index.js';
import { Heading } from '../../heading/src/index.js';
import { Image } from '../../image/src/index.js';
import { Table } from '../../table/src/index.js';
import { TODO_LIST_CHECKED_ATTRIBUTE, TODO_LIST_COMMAND } from '../src/index.js';
import { TestEditor, TodoList } from './_helpers.js';

function findDescendantElement(root: view.ViewElement, name: string): view.ViewElement | null {
	for (const child of root.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		if (child.name === name) return child;
		const nested = findDescendantElement(child, name);
		if (nested) return nested;
	}
	return null;
}

describe('TodoListEditing', () => {
	it('extends list items with the checked attribute and registers UI command', async () => {
		const editor = await TestEditor.create();
		const item = new model.Element(LIST_ITEM_MODEL);
		expect(editor.model.schema.checkAttribute(item, TODO_LIST_CHECKED_ATTRIBUTE)).toBe(true);
		expect(editor.commands.get(TODO_LIST_COMMAND)).toBeTruthy();
		expect(editor.ui.componentFactory.has(TODO_LIST_COMMAND)).toBe(true);
		await editor.destroy();
	});

	it('upcasts and downcasts unchecked and checked todo list HTML', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled>Task</label></li><li><label><input type="checkbox" disabled checked>Done</label></li></ul>',
		);

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		expect(list.name).toBe(LIST_MODEL);
		expect(first.name).toBe(LIST_ITEM_MODEL);
		expect(first.getAttribute(LIST_TYPE_ATTRIBUTE)).toBe('bulleted');
		expect(first.getAttribute(LIST_INDENT_ATTRIBUTE)).toBe(0);
		expect(first.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(false);
		expect(second.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(true);
		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">Task</label></li><li><label><input type="checkbox" disabled="disabled" checked="checked">Done</label></li></ul>',
		);
		await editor.destroy();
	});

	it('row 13380 / reference-editor#14663: todo-list items work inside document-list structures', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ul><li><p>Intro</p><ul class="todo-list"><li><label><input type="checkbox" disabled>Nested task</label></li></ul></li></ul>',
		);

		const outerList = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const outerItem = outerList.getChild(0) as model.Element;
		const nestedTodoList = outerItem.getChild(1) as model.Element;
		const nestedTodoItem = nestedTodoList.getChild(0) as model.Element;

		expect(nestedTodoList.name).toBe(LIST_MODEL);
		expect(nestedTodoItem.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(false);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(nestedTodoItem, 'end')));
		editor.execute(TODO_LIST_COMMAND);

		expect(editor.getData()).toBe('<ul><li><p>Intro</p><p>Nested task</p></li></ul>');
		await editor.destroy();
	});

	it('row 6778 / reference-editor#3020: boolean checked without a value marks todo items checked', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<ul class="todo-list">' +
				'<li>' +
				'<label class="todo-list__label todo-list__label_checked">' +
				'<input class="todo-list__label__checkmark" type="checkbox" disabled checked>' +
				'<span class="todo-list__label__description">foo</span>' +
				'</label>' +
				'</li>' +
				'</ul>',
		);

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		expect(item.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(true);
		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled" checked="checked">foo</label></li></ul>',
		);
		await editor.destroy();
	});

	it('converts selected paragraphs to todo items and toggles them back to paragraphs', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>A</p><p>B</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(
					writer.createPositionAt(root.getChild(0) as model.Element, 0),
					writer.createPositionAt(root.getChild(1) as model.Element, 'end'),
				),
			);
		});

		editor.execute(TODO_LIST_COMMAND);
		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">A</label></li><li><label><input type="checkbox" disabled="disabled">B</label></li></ul>',
		);
		expect(editor.commands.get(TODO_LIST_COMMAND)?.value).toBe(true);

		editor.execute(TODO_LIST_COMMAND);
		expect(editor.getData()).toBe('<p>A</p><p>B</p>');
		await editor.destroy();
	});

	it('hides native bullet markers in the editing view while keeping data semantic', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Task</p>');
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(root.getChild(0) as model.Element, 'end'));
		});

		editor.execute(TODO_LIST_COMMAND);

		const list = root.getChild(0) as model.Element;
		const viewList = editor.editing.conversion.mapper.toViewElement(list);
		expect(viewList?.getAttribute('style')).toBe('list-style-type:none');
		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">Task</label></li></ul>',
		);
		await editor.destroy();
	});

	it('row 13659 / reference-editor#15089: todo checkboxes stay top-aligned when the list item starts with a heading', async () => {
		const editor = await TestEditor.create({}, [TodoList, Heading]);
		editor.setData(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled><h2>Heading task</h2></label></li></ul>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const li = editor.editing.mapper.toViewElement(item)!;
		const label = findDescendantElement(li, 'label')!;
		const input = findDescendantElement(li, 'input')!;

		expect(label.getAttribute('style')).toContain('align-items:flex-start');
		expect(input.getAttribute('style')).toContain('margin-top');
		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled"><h2>Heading task</h2></label></li></ul>',
		);
		await editor.destroy();
	});

	it('row 14539 / reference-editor#16515: heading todo items keep the checkbox aligned at the heading top', async () => {
		const editor = await TestEditor.create(
			{
				heading: {
					options: [
						{ model: 'paragraph', view: 'p', title: 'Paragraph' },
						{ model: 'heading1', view: 'h1', title: 'Heading 1' },
					],
				},
			},
			[Paragraph, Heading, List, TodoList],
		);
		editor.setData('<h1>Heading task</h1>');
		const heading = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(heading, 'end')));

		editor.execute(TODO_LIST_COMMAND);

		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const li = editor.editing.mapper.toViewElement(item)!;
		const label = findDescendantElement(li, 'label')!;
		const input = findDescendantElement(li, 'input')!;

		expect(label.getAttribute('style')).toContain('align-items:flex-start');
		expect(input.getAttribute('style')).toContain('margin-top');
		expect(editor.getData()).toContain('<h1>Heading task</h1>');
		await editor.destroy();
	});

	it('row 14540 / reference-editor#16516: multi-block todo items keep top-aligned checkbox editing layout', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li><p>zzzzsdfsdf</p><p>sdfsdf</p><p>sdfsd</p></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeIn(list)));

		editor.execute(TODO_LIST_COMMAND);

		const todoList = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = todoList.getChild(0) as model.Element;
		const li = editor.editing.mapper.toViewElement(item)!;
		const label = findDescendantElement(li, 'label')!;
		const input = findDescendantElement(li, 'input')!;

		expect(label.getAttribute('style')).toContain('display:inline-flex');
		expect(label.getAttribute('style')).toContain('align-items:flex-start');
		expect(input.getAttribute('style')).toContain('margin-top');
		expect(editor.getData()).toContain('zzzzsdfsdf');
		expect(editor.getData()).toContain('sdfsdf');
		expect(editor.getData()).toContain('sdfsd');
		await editor.destroy();
	});

	it('row 13680 / reference-editor#15115: todo list editing styles do not create an overlay over adjacent floating images', async () => {
		const editor = await TestEditor.create({}, [TodoList, Image]);
		editor.setData(
			`<figure class="image"><img src="data:image/png;base64,pixel" alt="side"></figure>` +
				'<ul class="todo-list"><li><label><input type="checkbox" disabled>Task</label></li></ul>',
		);
		const list = editor.model.getRoot('main')!.getChild(1) as model.Element;
		const item = list.getChild(0) as model.Element;
		const li = editor.editing.mapper.toViewElement(item)!;
		const label = findDescendantElement(li, 'label')!;

		expect(String(li.getAttribute('style') ?? '')).not.toMatch(/position\s*:\s*relative/i);
		expect(String(label.getAttribute('style') ?? '')).not.toMatch(/position\s*:\s*relative/i);
		expect(label.getAttribute('style')).toContain('align-items:flex-start');
		await editor.destroy();
	});

	it('row 11910 / reference-editor#12395: editing todo items expose the Ctrl+Enter checkbox shortcut', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul class="todo-list"><li><label><input type="checkbox" disabled>Task</label></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const li = editor.editing.mapper.toViewElement(item)!;

		expect(li.getAttribute('role')).toBe('checkbox');
		expect(li.getAttribute('aria-keyshortcuts')).toBe('Control+Enter');
		expect(li.getAttribute('aria-label')).toContain('Press Ctrl+Enter to toggle');

		editor.model.change(writer => writer.setAttribute(TODO_LIST_CHECKED_ATTRIBUTE, true, item));
		await Promise.resolve();

		expect(li.getAttribute('aria-checked')).toBe('true');
		await editor.destroy();
	});

	it('Ctrl+Enter and Cmd+Enter toggle the current todo item checked state', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul class="todo-list"><li><label><input type="checkbox" disabled>Task</label></li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true, cancelable: true }),
		);
		expect(item.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(true);
		expect(editor.getData()).toContain('checked="checked"');

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true, cancelable: true }),
		);
		expect(item.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(false);
		await editor.destroy();
	});

	it('row 10746 / reference-editor#10777: second click of a double-click on todo text is left for text selection instead of toggling twice', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul class="todo-list"><li><label><input type="checkbox" disabled>Task</label></li></ul>');
		const domConverter = new view.DomConverter(editor.editing.view);
		const renderer = new view.Renderer(domConverter, editor.editing.view);
		editor.editing.view.attachRenderer(renderer);
		renderer.attachTo(editor.ui.view.editableView.element);
		renderer.render();
		editor.fire('ready');
		const item = (editor.model.getRoot('main')!.getChild(0) as model.Element).getChild(0) as model.Element;
		const label = editor.ui.view.editableView.element.querySelector('label')!;

		const firstClick = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
		label.dispatchEvent(firstClick);
		expect(item.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(true);
		expect(firstClick.defaultPrevented).toBe(true);

		const secondClick = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 2 });
		label.dispatchEvent(secondClick);
		expect(item.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(true);
		expect(secondClick.defaultPrevented).toBe(false);
		renderer.destroy();
		await editor.destroy();
	});

	it('row 13802 / reference-editor#15311: checkbox pointerdown is prevented so mobile does not open the keyboard', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul class="todo-list"><li><label><input type="checkbox" disabled>Task</label></li></ul>');
		const domConverter = new view.DomConverter(editor.editing.view);
		const renderer = new view.Renderer(domConverter, editor.editing.view);
		editor.editing.view.attachRenderer(renderer);
		renderer.attachTo(editor.ui.view.editableView.element);
		renderer.render();
		editor.fire('ready');
		const checkbox = editor.ui.view.editableView.element.querySelector<HTMLInputElement>('input[type="checkbox"]')!;

		const event = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, detail: 1 });
		checkbox.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">Task</label></li></ul>',
		);
		renderer.destroy();
		await editor.destroy();
	});

	it('row 11261 / reference-editor#11483: repeated todo clicks inside a table toggle without crashing', async () => {
		const editor = await TestEditor.create({}, [TodoList, Table]);
		editor.setData(
			'<table><tr><td><ul class="todo-list"><li><label><input type="checkbox" disabled>Task</label></li></ul></td></tr></table>',
		);
		const domConverter = new view.DomConverter(editor.editing.view);
		const renderer = new view.Renderer(domConverter, editor.editing.view);
		editor.editing.view.attachRenderer(renderer);
		renderer.attachTo(editor.ui.view.editableView.element);
		renderer.render();
		editor.fire('ready');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const list = [...cell.getChildren()].find(
			child => child instanceof model.Element && child.name === LIST_MODEL,
		) as model.Element;
		const item = list.getChild(0) as model.Element;

		for (let i = 0; i < 8; i++) {
			expect(() => {
				const label = editor.ui.view.editableView.element.querySelector('td label')!;
				label.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
			}).not.toThrow();
		}

		expect(item.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(false);
		expect(editor.getData()).toBe(
			'<table><tr><td><p></p><ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">Task</label></li></ul></td></tr></table>',
		);
		renderer.destroy();
		await editor.destroy();
	});

	it('row 13984 / reference-editor#15602: checked todo list state survives table and data reload round-trip', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, TodoList]);
		editor.setData(
			'<table><tr><td><ul class="todo-list"><li><label class="todo-list__label todo-list__label_without-description"><input type="checkbox" checked="checked" disabled="disabled"></label><p>Task</p></li></ul></td></tr></table>',
		);

		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const todoList = [...cell.getChildren()].find(
			child => child instanceof model.Element && child.name === LIST_MODEL,
		) as model.Element;
		const item = todoList.getChild(0) as model.Element;
		expect(item.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(true);

		const firstData = editor.getData();
		expect(firstData).toContain('checked="checked"');
		editor.setData(firstData);
		expect(editor.getData()).toContain('checked="checked"');
		await editor.destroy();
	});

	it('row 7095 / reference-editor#5620: Enter after a checked todo item creates an unchecked item', async () => {
		const editor = await TestEditor.create({}, [TodoList, Enter]);
		editor.setData(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled checked>Done</label></li></ul>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 'end')));

		editor.editing.view.fire(
			'keydown',
			new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
		);

		await Promise.resolve();

		const second = list.getChild(1) as model.Element;
		expect(first.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(true);
		expect(second.name).toBe(LIST_ITEM_MODEL);
		expect(second.getAttribute(TODO_LIST_CHECKED_ATTRIBUTE)).toBe(false);
		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled" checked="checked">Done</label></li><li><label><input type="checkbox" disabled="disabled"></label></li></ul>',
		);
		await editor.destroy();
	});

	it('row 8000 / reference-editor#6585: Enter in a todo item with a soft break does not crash', async () => {
		const editor = await TestEditor.create({}, [TodoList, HardBreak, Enter]);
		editor.setData('<p>Line one<br>Line two</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(TODO_LIST_COMMAND);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(item, 'end')));

		expect(() => {
			editor.editing.view.fire(
				'keydown',
				new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
			);
		}).not.toThrow();

		expect(editor.getData()).toContain('todo-list');
		await editor.destroy();
	});

	it('row 15499 / reference-editor#18356: Backspace at the start of the first todo item unwraps it', async () => {
		const editor = await TestEditor.create({}, [TodoList]);
		editor.setData(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled>Task</label></li><li><label><input type="checkbox" disabled>Next</label></li></ul>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = list.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(first, 0)));

		const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(true);
		expect(editor.getData()).toBe(
			'<p>Task</p><ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">Next</label></li></ul>',
		);
		await editor.destroy();
	});

	it('row 9803 / reference-editor#9403: removing multiple indented todo items does not crash', async () => {
		const editor = await TestEditor.create({}, [TodoList]);
		editor.setData(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled>Keep</label></li><li><label><input type="checkbox" disabled>Remove A</label></li><li><label><input type="checkbox" disabled>Remove B</label></li></ul>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const second = list.getChild(1) as model.Element;
		const third = list.getChild(2) as model.Element;

		expect(() => {
			editor.model.change(writer => {
				writer.setAttribute('listIndent', 1, second);
				writer.setAttribute('listIndent', 1, third);
				writer.remove(
					writer.createRange(writer.createPositionBefore(second), writer.createPositionAfter(third)),
				);
			});
		}).not.toThrow();

		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">Keep</label></li></ul>',
		);
		await editor.destroy();
	});
});
