// SPDX-License-Identifier: MIT

import { Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { priorities } from '@editor-clone/utils';
import { ListEditing, LIST_ITEM_MODEL, LIST_MODEL } from '@editor-clone/list';
import { TODO_LIST_CHECKED_ATTRIBUTE, TODO_LIST_COMMAND } from './constants.js';
import TodoListCommand from './todolistcommand.js';
import { registerTodoListDowncast, registerTodoListUpcast } from './todolistconversion.js';
import {
	collectTodoListItems,
	isTodoListItem,
	findTodoListItemAtSelection,
	isTodoListItemChecked,
	setTodoChecked,
} from './todolistutils.js';

/** Registers to-do list schema hooks, conversion, command, and interactions. */
export default class TodoListEditing extends Plugin {
	static override readonly pluginName = 'TodoListEditing';
	static override readonly requires = [ListEditing];

	private _clickTarget: HTMLElement | null = null;
	private _clickHandler: ((event: MouseEvent) => void) | null = null;
	private _pointerDownHandler: ((event: PointerEvent) => void) | null = null;
	private _forceRenderQueued = false;

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend(LIST_ITEM_MODEL, { allowAttributes: TODO_LIST_CHECKED_ATTRIBUTE });
		editor.model.schema.extend(LIST_MODEL, { allowAttributes: TODO_LIST_CHECKED_ATTRIBUTE });

		registerTodoListUpcast(editor);
		registerTodoListDowncast(editor.conversion.dataDowncast, false);
		registerTodoListDowncast(editor.conversion.editingDowncast, true);

		editor.addCommand(TODO_LIST_COMMAND, new TodoListCommand());

		this._registerKeyboardHandler();
		this._registerStructuralRenderRepair();
		this.listenTo(editor, 'ready', () => this._tryAttachClickHandler());
	}

	override destroy(): void {
		this._detachClickHandler();
		super.destroy();
	}

	private _registerKeyboardHandler(): void {
		const view = this.editor.editing.view;
		this.listenTo(
			view,
			'keydown',
			(evt, ...args) => {
				const event = args[0] as KeyboardEvent;
				if (event.isComposing || view.isComposing) return;
				if (
					event.key === 'Enter' &&
					!event.shiftKey &&
					!event.ctrlKey &&
					!event.metaKey &&
					!event.altKey
				) {
					queueMicrotask(() => this._resetNewTodoItemAfterEnter());
				}
				if (event.key !== 'Enter' || (!event.ctrlKey && !event.metaKey)) return;
				if (!this._toggleCurrentItem()) return;
				event.preventDefault();
				evt.stop();
			},
			{ priority: priorities.highest },
		);
	}

	private _toggleCurrentItem(): boolean {
		const item = findTodoListItemAtSelection(this.editor.model.selection);
		if (!item) return false;
		this.editor.model.change(writer => {
			setTodoChecked(writer, item, !isTodoListItemChecked(item));
			writer.setSelection(
				writer.createPositionAt(
					item,
					Math.min(item.maxOffset, this.editor.model.selection.getLastPosition()?.offset ?? item.maxOffset),
				),
			);
		});
		this.editor.editing.forceRender();
		return true;
	}

	private _resetNewTodoItemAfterEnter(): void {
		const item =
			findTodoListItemAtSelection(this.editor.model.selection) ??
			findNewTodoListItemAtSelection(this.editor.model.selection);
		if (!item || item.maxOffset > 0) return;
		if (isTodoListItem(item) && !isTodoListItemChecked(item)) return;
		this.editor.model.change(writer => setTodoChecked(writer, item, false));
		this.editor.editing.forceRender();
	}

	private _registerStructuralRenderRepair(): void {
		this.listenTo(this.editor.model, 'change:data', (_evt, ...args) => {
			const payload = args[0] as { changes?: Array<{ type?: string; name?: string; key?: string }> } | undefined;
			if (
				!payload?.changes?.some(
					change =>
						change.name === LIST_MODEL ||
						change.name === LIST_ITEM_MODEL ||
						change.key === TODO_LIST_CHECKED_ATTRIBUTE,
				)
			)
				return;
			if (this._forceRenderQueued) return;
			this._forceRenderQueued = true;
			queueMicrotask(() => {
				this._forceRenderQueued = false;
				this.editor.editing.forceRender();
			});
		});
	}

	private _tryAttachClickHandler(): void {
		if (this._clickTarget) return;
		const editable = getEditableElement(this.editor);
		if (!editable) return;
		this._clickTarget = editable;
		this._clickHandler = event => this._handleDomClick(event);
		this._pointerDownHandler = event => this._handleDomPointerDown(event);
		editable.addEventListener('pointerdown', this._pointerDownHandler);
		editable.addEventListener('click', this._clickHandler);
	}

	private _detachClickHandler(): void {
		if (this._clickTarget && this._clickHandler) {
			this._clickTarget.removeEventListener('click', this._clickHandler);
		}
		if (this._clickTarget && this._pointerDownHandler) {
			this._clickTarget.removeEventListener('pointerdown', this._pointerDownHandler);
		}
		this._clickTarget = null;
		this._clickHandler = null;
		this._pointerDownHandler = null;
	}

	private _handleDomPointerDown(event: PointerEvent): void {
		const editable = this._clickTarget;
		if (!editable) return;
		const elementTarget =
			event.target instanceof Element
				? event.target
				: event.target instanceof Node
					? event.target.parentElement
					: null;
		if (!elementTarget?.closest('input[type="checkbox"]')) return;
		const li = elementTarget.closest('li[data-editor-clone-todo-list-item="true"]');
		if (!(li instanceof HTMLElement) || !editable.contains(li)) return;
		event.preventDefault();
	}

	private _handleDomClick(event: MouseEvent): void {
		const editable = this._clickTarget;
		if (!editable) return;
		const elementTarget =
			event.target instanceof Element
				? event.target
				: event.target instanceof Node
					? event.target.parentElement
					: null;
		const li = elementTarget?.closest('li[data-editor-clone-todo-list-item="true"]');
		if (!(li instanceof HTMLElement) || !editable.contains(li)) return;

		const clickedControlOrLabel = elementTarget?.closest('input[type="checkbox"], label');
		if (!clickedControlOrLabel || !li.contains(clickedControlOrLabel)) return;
		if (event.detail > 1) return;

		const index = Array.from(editable.querySelectorAll('li[data-editor-clone-todo-list-item="true"]')).indexOf(li);
		if (index < 0) return;
		const root = this.editor.model.getRoot('main');
		if (!root) return;
		const item = collectTodoListItems(root)[index];
		if (!item) return;

		event.preventDefault();
		event.stopPropagation();
		this.editor.model.change(writer => setTodoChecked(writer, item, !isTodoListItemChecked(item)));
		this.editor.editing.forceRender();
	}
}

function findNewTodoListItemAtSelection(selection: model.Selection): model.Element | null {
	const item = findListItemAtSelection(selection);
	if (!item || item.hasAttribute(TODO_LIST_CHECKED_ATTRIBUTE)) return item;
	const parent = item.parent;
	if (!(parent instanceof model.Element) || parent.name !== LIST_MODEL) return null;
	const siblings = [...parent.getChildren()].filter(
		(child): child is model.Element => child instanceof model.Element && child.name === LIST_ITEM_MODEL,
	);
	const index = siblings.indexOf(item);
	const previous = index > 0 ? siblings[index - 1] : null;
	return previous && isTodoListItem(previous) ? item : null;
}

function findListItemAtSelection(selection: model.Selection): model.Element | null {
	let current: model.Element | model.DocumentFragment | null | undefined = selection.getFirstPosition()?.parent ?? null;
	while (current instanceof model.Element) {
		if (current.name === LIST_ITEM_MODEL) return current;
		current = current.parent;
	}
	return null;
}

function getEditableElement(editor: object): HTMLElement | null {
	const candidate = editor as {
		readonly ui?: {
			readonly view?: {
				readonly editableView?: { readonly element?: unknown };
			};
		};
	};
	const element = candidate.ui?.view?.editableView?.element;
	return element instanceof HTMLElement ? element : null;
}
