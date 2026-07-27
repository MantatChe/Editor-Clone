// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { Command, Plugin } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { ButtonView } from '@editor-clone/ui';
import { Paragraph, type EditorUIHost } from '@editor-clone/paragraph';
import {
	FLOATING_TOOLBAR_CLASS,
	FloatingToolbar,
	FloatingToolbarUI,
	FloatingToolbarView,
	positionFloatingToolbar,
	readFloatingToolbarConfig,
	selectionTouchesText,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

class MockInlineCommand extends Command {
	override execute(): void {
		this.editor?.model.change(writer => writer.setSelectionAttribute('mockInline', true));
	}

	protected _checkEnabled(): boolean {
		return !!this.editor && !this.editor.model.selection.isCollapsed;
	}
}

class MockInlineButton extends Plugin {
	static override readonly pluginName = 'MockInlineButton';

	override init(): void {
		const editor = this.editor;
		editor.model.schema.extend('$text', { allowAttributes: 'mockInline' });
		editor.addCommand('mockInline', new MockInlineCommand());
		const ui = (editor as unknown as { readonly ui: EditorUIHost }).ui;
		ui.componentFactory.add('mockInline', locale => {
			const button = new ButtonView(locale);
			button.set({ label: 'Mock inline', withText: true });
			button.on('execute', () => editor.execute('mockInline'));
			return button;
		});
	}
}

function selectText(editor: TestEditor, start: number, end: number): void {
	const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
	editor.ui.view.editableView.element.focus();
	editor.model.change(writer => {
		writer.setSelection(
			new model.Range(
				model.Position.fromParentAndOffset(paragraph, start),
				model.Position.fromParentAndOffset(paragraph, end),
			),
		);
	});
}

function mockSelectionRect(rect: DOMRectReadOnly): () => void {
	const spy = vi.spyOn(document, 'getSelection').mockReturnValue({
		rangeCount: 1,
		getRangeAt: () => ({ getBoundingClientRect: () => rect }),
	} as unknown as Selection);
	return () => spy.mockRestore();
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('positionFloatingToolbar', () => {
	it('clamps horizontal overflow and flips below when the selection is near the viewport top', () => {
		expect(
			positionFloatingToolbar({
				rect: new DOMRect(280, 4, 20, 12),
				containerRect: new DOMRect(10, 0, 300, 300),
				viewportWidth: 320,
				viewportHeight: 240,
				panelWidth: 160,
				panelHeight: 40,
				offset: 6,
			}),
		).toEqual({ left: 132, top: 22, placement: 'bottom' });
	});

	it('row 15222 / reference-editor#17814: clamps horizontal overflow inside the editor container', () => {
		expect(
			positionFloatingToolbar({
				rect: new DOMRect(760, 100, 20, 12),
				containerRect: new DOMRect(600, 0, 180, 300),
				viewportWidth: 1024,
				viewportHeight: 400,
				panelWidth: 160,
				panelHeight: 40,
				offset: 6,
			}),
		).toEqual({ left: 12, top: 54, placement: 'top' });
	});

	it('uses the top placement when there is room above the selection', () => {
		expect(
			positionFloatingToolbar({
				rect: new DOMRect(120, 150, 30, 16),
				containerRect: new DOMRect(20, 30, 400, 400),
				viewportWidth: 500,
				viewportHeight: 400,
				panelWidth: 120,
				panelHeight: 36,
				offset: 8,
			}),
		).toEqual({ left: 55, top: 76, placement: 'top' });
	});

	it('row 13908 / reference-editor#15484: compensates for CSS zoom in viewport rect coordinates', () => {
		expect(
			positionFloatingToolbar({
				rect: new DOMRect(240, 300, 60, 32),
				containerRect: new DOMRect(40, 60, 800, 800),
				viewportWidth: 1000,
				viewportHeight: 800,
				panelWidth: 120,
				panelHeight: 36,
				offset: 8,
				viewportScaleX: 2,
				viewportScaleY: 2,
			}),
		).toEqual({ left: 55, top: 76, placement: 'top' });
	});

	it('flips below instead of covering reserved editor chrome above the editable', () => {
		expect(
			positionFloatingToolbar({
				rect: new DOMRect(120, 150, 30, 16),
				containerRect: new DOMRect(20, 30, 400, 400),
				viewportWidth: 500,
				viewportHeight: 400,
				panelWidth: 120,
				panelHeight: 40,
				offset: 8,
				reservedTop: 120,
			}),
		).toEqual({ left: 55, top: 144, placement: 'bottom' });
	});

	it('reverse row 29294 / tinymce#8563: includes scrollable container offsets in bubble coordinates', () => {
		const view = new FloatingToolbarView(undefined);
		view.render();
		document.body.appendChild(view.element!);

		view.open({
			rect: new DOMRect(120, 150, 30, 16),
			containerRect: new DOMRect(20, 30, 400, 400),
			viewportWidth: 500,
			viewportHeight: 400,
			offset: 8,
			containerScrollTop: 75,
			containerScrollLeft: 11,
		});

		expect(view.lastPosition).toMatchObject({ top: 147, left: 104, placement: 'top' });
		expect(view.element!.style.top).toBe('147px');
		expect(view.element!.style.left).toBe('104px');
		view.destroy();
	});
});

describe('FloatingToolbarUI', () => {
	it('opens for non-collapsed inline text selections and renders configured components', async () => {
		const restoreSelection = mockSelectionRect(new DOMRect(80, 90, 48, 18));
		const editor = await TestEditor.create(
			{ initialData: '<p>abcdef</p>', floatingToolbar: { items: ['mockInline'] } },
			[Paragraph, MockInlineButton, FloatingToolbar],
		);

		selectText(editor, 1, 5);
		await Promise.resolve();

		const toolbar = editor.testContainer.querySelector<HTMLElement>(`.${FLOATING_TOOLBAR_CLASS}`)!;
		expect(toolbar).toBeTruthy();
		expect(toolbar.hidden).toBe(false);
		expect(toolbar.dataset.editorCloneFloatingToolbarAnchor).toBe('selection');
		expect(toolbar.querySelector('button')?.textContent).toContain('Mock inline');
		expect(editor.ui.view.editableView.element.ownerDocument.activeElement).toBe(
			editor.ui.view.editableView.element,
		);

		restoreSelection();
		await editor.destroy();
	});

	it('row 29050 / tinymce#7937: closes after fast scroll moves the selected editor out of the viewport', async () => {
		const restoreSelection = mockSelectionRect(new DOMRect(80, 90, 48, 18));
		const editor = await TestEditor.create(
			{ initialData: '<p>abcdef</p>', floatingToolbar: { items: ['mockInline'] } },
			[Paragraph, MockInlineButton, FloatingToolbar],
		);
		selectText(editor, 0, 4);
		await Promise.resolve();
		const plugin = editor.plugins.get(FloatingToolbarUI)! as FloatingToolbarUI;
		expect(plugin.view!.isOpen).toBe(true);

		restoreSelection();
		const restoreOutOfViewport = mockSelectionRect(new DOMRect(80, -420, 48, 18));
		globalThis.dispatchEvent(new Event('scroll'));
		await Promise.resolve();

		expect(plugin.view!.isOpen).toBe(false);
		restoreOutOfViewport();
		await editor.destroy();
	});

	it('supports keyboard focus and closes on Escape while returning focus to the editable', async () => {
		const restoreSelection = mockSelectionRect(new DOMRect(120, 120, 40, 20));
		const editor = await TestEditor.create(
			{ initialData: '<p>abcdef</p>', floatingToolbar: { items: ['mockInline'] } },
			[Paragraph, MockInlineButton, FloatingToolbar],
		);
		selectText(editor, 0, 3);
		await Promise.resolve();

		const plugin = editor.plugins.get(FloatingToolbarUI)! as FloatingToolbarUI;
		expect(plugin.focus()).toBe(true);
		expect(document.activeElement?.textContent).toContain('Mock inline');
		plugin.view!.toolbarView.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

		expect(plugin.view!.element!.hidden).toBe(true);
		expect(document.activeElement).toBe(editor.ui.view.editableView.element);
		restoreSelection();
		await editor.destroy();
	});

	it('does not reopen an Escape-dismissed selection on deferred viewport sync', async () => {
		const restoreSelection = mockSelectionRect(new DOMRect(120, 120, 40, 20));
		const editor = await TestEditor.create(
			{ initialData: '<p>abcdef</p>', floatingToolbar: { items: ['mockInline'] } },
			[Paragraph, MockInlineButton, FloatingToolbar],
		);
		selectText(editor, 0, 3);
		await Promise.resolve();

		const plugin = editor.plugins.get(FloatingToolbarUI)! as FloatingToolbarUI;
		expect(plugin.focus()).toBe(true);
		plugin.view!.toolbarView.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(plugin.view!.element!.hidden).toBe(true);

		globalThis.dispatchEvent(new Event('resize'));
		await Promise.resolve();
		expect(plugin.view!.element!.hidden).toBe(true);

		expect(plugin.focus()).toBe(true);
		expect(plugin.view!.element!.hidden).toBe(false);

		restoreSelection();
		await editor.destroy();
	});

	it('stays closed for collapsed selections and while the editing view is composing', async () => {
		const restoreSelection = mockSelectionRect(new DOMRect(50, 50, 30, 10));
		const editor = await TestEditor.create(
			{ initialData: '<p>abcdef</p>', floatingToolbar: { items: ['mockInline'] } },
			[Paragraph, MockInlineButton, FloatingToolbar],
		);
		const plugin = editor.plugins.get(FloatingToolbarUI)! as FloatingToolbarUI;
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 1)));
		await Promise.resolve();
		expect(plugin.view!.element!.hidden).toBe(true);

		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(true);
		selectText(editor, 1, 5);
		await Promise.resolve();
		expect(plugin.view!.element!.hidden).toBe(true);

		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(false);
		selectText(editor, 1, 5);
		await Promise.resolve();
		expect(plugin.view!.element!.hidden).toBe(false);

		restoreSelection();
		await editor.destroy();
	});

	it('stays closed when a non-editable toolbar control owns focus', async () => {
		const restoreSelection = mockSelectionRect(new DOMRect(80, 90, 48, 18));
		const editor = await TestEditor.create(
			{ initialData: '<p>abcdef</p>', floatingToolbar: { items: ['mockInline'] } },
			[Paragraph, MockInlineButton, FloatingToolbar],
		);
		const plugin = editor.plugins.get(FloatingToolbarUI)! as FloatingToolbarUI;
		const toolbarInput = document.createElement('input');
		toolbarInput.setAttribute('aria-label', 'Toolbar panel field');
		editor.testContainer.insertBefore(toolbarInput, editor.ui.view.editableView.element);
		toolbarInput.focus();
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				new model.Range(
					model.Position.fromParentAndOffset(paragraph, 0),
					model.Position.fromParentAndOffset(paragraph, 3),
				),
			);
		});
		await Promise.resolve();

		expect(plugin.view!.element!.hidden).toBe(true);
		expect(document.activeElement).toBe(toolbarInput);
		restoreSelection();
		await editor.destroy();
	});

	it('row 11794 / reference-editor#12231: stays closed in read-only mode even when the editable is focusable', async () => {
		const restoreSelection = mockSelectionRect(new DOMRect(80, 90, 48, 18));
		const editor = await TestEditor.create(
			{ initialData: '<p>abcdef</p>', floatingToolbar: { items: ['mockInline'] } },
			[Paragraph, MockInlineButton, FloatingToolbar],
		);
		const plugin = editor.plugins.get(FloatingToolbarUI)! as FloatingToolbarUI;

		editor.enableReadOnlyMode('row-11794');
		editor.ui.view.editableView.element.setAttribute('tabindex', '0');
		selectText(editor, 1, 5);
		await Promise.resolve();

		expect(plugin.view!.element!.hidden).toBe(true);
		expect(plugin.focus()).toBe(false);
		restoreSelection();
		await editor.destroy();
	});

	it('exposes config and text-selection helpers', async () => {
		expect(readFloatingToolbarConfig(false)).toBe(false);
		expect(readFloatingToolbarConfig({ enabled: false })).toEqual({ enabled: false });
		const editor = await TestEditor.create({ initialData: '<p>abc</p>' }, [Paragraph, FloatingToolbar]);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				new model.Range(
					model.Position.fromParentAndOffset(paragraph, 0),
					model.Position.fromParentAndOffset(paragraph, 2),
				),
			);
		});
		expect(selectionTouchesText(editor.model.selection)).toBe(true);
		await editor.destroy();
	});
});
