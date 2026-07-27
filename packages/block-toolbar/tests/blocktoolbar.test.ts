// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { createUiLanguageConfig } from '@editor-clone/ui';
import { getSelectedRootBlocks, SELECT_BLOCK_COMMAND } from '@editor-clone/block-selection';
import {
	BLOCK_TOOLBAR_ACTION_ATTRIBUTE,
	BLOCK_LINK_ID_ATTRIBUTE,
	BLOCK_LINK_ID_VIEW_ATTRIBUTE,
	BLOCK_TOOLBAR_ATTRIBUTE,
	BLOCK_TOOLBAR_COPY_LINK_COMMAND,
	BLOCK_TOOLBAR_DUPLICATE_COMMAND,
	BlockToolbarView,
	BlockToolbarUI,
	type BlockToolbarConfig,
	normalizeBlockLinkId,
	readBlockToolbarConfig,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function root(editor: TestEditor): model.RootElement {
	return editor.model.getRoot('main')!;
}

function child(editor: TestEditor, index: number): model.Element {
	return root(editor).getChild(index) as model.Element;
}

function setSelectionInBlock(editor: TestEditor, index: number, offset = 0): void {
	editor.ui.view.editableView.element.focus();
	editor.model.change(writer => {
		writer.setSelection(writer.createPositionAt(child(editor, index), offset));
	});
}

async function flush(): Promise<void> {
	await Promise.resolve();
	await Promise.resolve();
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('BlockToolbarEditing', () => {
	it('duplicates selected root blocks and selects the cloned range', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><h2>B</h2><p>C</p>' });

		editor.execute(SELECT_BLOCK_COMMAND, { index: 0 });
		const clones = editor.execute(BLOCK_TOOLBAR_DUPLICATE_COMMAND) as model.Element[];

		expect(clones).toHaveLength(1);
		expect(editor.getData()).toBe('<p>A</p><p>A</p><h2>B</h2><p>C</p>');
		expect(getSelectedRootBlocks(editor.model.selection, editor.model.schema)).toEqual([child(editor, 1)]);
		await editor.destroy();
	});

	it('copies a stable hash link to the current block and persists it in data output', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		setSelectionInBlock(editor, 1);

		const link = editor.execute(BLOCK_TOOLBAR_COPY_LINK_COMMAND) as string;
		const id = normalizeBlockLinkId(link);

		expect(link).toMatch(/^#editor-block-[a-z0-9]{11}$/);
		expect(id).toBeTruthy();
		expect(child(editor, 1).getAttribute(BLOCK_LINK_ID_ATTRIBUTE)).toBe(id);
		expect(editor.getData()).toContain(`id="${id}"`);
		expect(editor.getData()).toContain(`${BLOCK_LINK_ID_VIEW_ATTRIBUTE}="${id}"`);
		await editor.destroy();
	});

	it('upcasts persisted block ids from data', async () => {
		const editor = await TestEditor.create({
			initialData: '<p data-editor-clone-block-link-id="editor-block-imported01">Imported</p>',
		});

		expect(child(editor, 0).getAttribute(BLOCK_LINK_ID_ATTRIBUTE)).toBe('editor-block-imported01');
		expect(editor.getData()).toContain('data-editor-clone-block-link-id="editor-block-imported01"');
		await editor.destroy();
	});
});

describe('BlockToolbarUI', () => {
	it('keeps inside fallback outside the active block hit area', () => {
		const view = new BlockToolbarView(undefined, [{ model: 'paragraph', label: 'Paragraph' }]);
		view.render();
		document.body.appendChild(view.element!);
		Object.defineProperty(view.element, 'getBoundingClientRect', {
			configurable: true,
			value: () => new DOMRect(0, 0, 220, 40),
		});

		view.open({
			rect: new DOMRect(10, 100, 24, 20),
			containerRect: new DOMRect(0, 0, 480, 400),
			viewportWidth: 480,
			viewportHeight: 400,
			offset: 8,
			blockName: 'paragraph',
			blockIndex: 0,
		});

		expect(view.lastPosition).toEqual({ left: 0, top: 128, placement: 'inside-left' });
		expect(view.element!.style.top).toBe('128px');
		view.destroy();
	});

	it('clamps the block toolbar inside the visible viewport when the editor container is wider', () => {
		const view = new BlockToolbarView(undefined, [{ model: 'paragraph', label: 'Paragraph' }]);
		view.render();
		document.body.appendChild(view.element!);
		Object.defineProperty(view.element, 'getBoundingClientRect', {
			configurable: true,
			value: () => new DOMRect(0, 0, 292, 40),
		});

		view.open({
			rect: new DOMRect(800, 100, 80, 20),
			containerRect: new DOMRect(0, 0, 900, 400),
			viewportWidth: 360,
			viewportHeight: 400,
			offset: 8,
			blockName: 'paragraph',
			blockIndex: 0,
		});

		expect(view.lastPosition?.left).toBeLessThanOrEqual(60);
		expect(Number.parseFloat(view.element!.style.left)).toBeLessThanOrEqual(60);
		view.destroy();
	});

	it('row 6094 / reference-editor#5496: block toolbar position follows the attached block after scroll remeasure', () => {
		const view = new BlockToolbarView(undefined, [{ model: 'paragraph', label: 'Paragraph' }]);
		view.render();
		document.body.appendChild(view.element!);
		Object.defineProperty(view.element, 'getBoundingClientRect', {
			configurable: true,
			value: () => new DOMRect(0, 0, 180, 40),
		});
		const containerRect = new DOMRect(0, 0, 480, 400);

		view.open({
			rect: new DOMRect(240, 160, 120, 30),
			containerRect,
			viewportWidth: 480,
			viewportHeight: 400,
			offset: 8,
			blockName: 'paragraph',
			blockIndex: 0,
		});
		const before = view.lastPosition!.top;

		view.updatePosition({
			rect: new DOMRect(240, 96, 120, 30),
			containerRect,
			viewportWidth: 480,
			viewportHeight: 400,
			offset: 8,
			blockName: 'paragraph',
			blockIndex: 0,
		});

		expect(view.lastPosition!.top).toBeLessThan(before);
		expect(view.element!.style.top).toBe(`${view.lastPosition!.top}px`);
		view.destroy();
	});

	it('opens beside the focused block, supports keyboard focus, and closes on Escape', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		setSelectionInBlock(editor, 0);
		await flush();

		const plugin = editor.plugins.get(BlockToolbarUI)! as BlockToolbarUI;
		expect(plugin.focus()).toBe(true);
		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${BLOCK_TOOLBAR_ATTRIBUTE}="true"]`)!;
		expect(toolbar).toBeTruthy();
		expect(toolbar.hidden).toBe(false);
		expect(toolbar.getAttribute('data-editor-clone-block-toolbar-block-index')).toBe('0');
		expect(toolbar.querySelector('select[aria-label="Block type"]')).toBe(document.activeElement);

		toolbar.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(toolbar.hidden).toBe(true);
		expect(document.activeElement).toBe(editor.ui.view.editableView.element);
		await editor.destroy();
	});

	it('row 5589 localizes block toolbar labels through the German UI catalog', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>A</p><p>B</p>',
			language: createUiLanguageConfig('de'),
		});
		setSelectionInBlock(editor, 0);
		await flush();

		const plugin = editor.plugins.get(BlockToolbarUI)! as BlockToolbarUI;
		expect(plugin.focus()).toBe(true);
		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${BLOCK_TOOLBAR_ATTRIBUTE}="true"]`)!;
		const select = toolbar.querySelector<HTMLSelectElement>(`select[${BLOCK_TOOLBAR_ACTION_ATTRIBUTE}="type"]`)!;

		expect(toolbar.getAttribute('aria-label')).toBe('Block-Werkzeugleiste');
		expect(select.getAttribute('aria-label')).toBe('Blocktyp');
		expect([...select.options].map(option => option.textContent)).toEqual([
			'Absatz',
			'Überschrift 2',
			'Überschrift 3',
			'Überschrift 4',
		]);
		expect(
			toolbar
				.querySelector<HTMLButtonElement>(`button[${BLOCK_TOOLBAR_ACTION_ATTRIBUTE}="select"]`)!
				.getAttribute('aria-label'),
		).toBe('Block auswählen');
		expect(
			toolbar
				.querySelector<HTMLButtonElement>(`button[${BLOCK_TOOLBAR_ACTION_ATTRIBUTE}="copyLink"]`)!
				.getAttribute('aria-label'),
		).toBe('Blocklink kopieren');

		await editor.destroy();
	});

	it('roves keyboard focus across the block type select and icon-only actions', async () => {
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p>' });
		setSelectionInBlock(editor, 0);
		await flush();

		const plugin = editor.plugins.get(BlockToolbarUI)! as BlockToolbarUI;
		expect(plugin.focus()).toBe(true);
		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${BLOCK_TOOLBAR_ATTRIBUTE}="true"]`)!;
		const select = toolbar.querySelector<HTMLSelectElement>('select[aria-label="Block type"]')!;
		const selectButton = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Select block"]')!;
		const copyButton = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Copy link to block"]')!;

		expect(toolbar.getAttribute('role')).toBe('toolbar');
		expect(toolbar.getAttribute('aria-orientation')).toBe('horizontal');
		expect(select.getAttribute('tabindex')).toBe('0');
		expect(selectButton.getAttribute('tabindex')).toBe('-1');

		toolbar.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
		expect(document.activeElement).toBe(selectButton);
		expect(select.getAttribute('tabindex')).toBe('-1');
		expect(selectButton.getAttribute('tabindex')).toBe('0');

		toolbar.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
		expect(document.activeElement).toBe(copyButton);
		expect(copyButton.getAttribute('tabindex')).toBe('0');

		await editor.destroy();
	});

	it('converts block type, moves blocks, duplicates blocks, and records copy-link output from the rail', async () => {
		const writeText = vi.fn().mockResolvedValue(undefined);
		vi.stubGlobal('navigator', { clipboard: { writeText } });
		const editor = await TestEditor.create({ initialData: '<p>A</p><p>B</p><p>C</p>' });
		setSelectionInBlock(editor, 0);
		await flush();
		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${BLOCK_TOOLBAR_ATTRIBUTE}="true"]`)!;

		const select = toolbar.querySelector<HTMLSelectElement>('select[aria-label="Block type"]')!;
		select.value = 'heading2';
		select.dispatchEvent(new Event('change'));
		await flush();
		expect(editor.getData()).toBe('<h2>A</h2><p>B</p><p>C</p>');

		toolbar.querySelector<HTMLButtonElement>('button[aria-label="Move block down"]')!.click();
		await flush();
		expect(editor.getData()).toBe('<p>B</p><h2>A</h2><p>C</p>');

		toolbar.querySelector<HTMLButtonElement>('button[aria-label="Duplicate block"]')!.click();
		await flush();
		expect(editor.getData()).toBe('<p>B</p><h2>A</h2><h2>A</h2><p>C</p>');

		toolbar.querySelector<HTMLButtonElement>('button[aria-label="Copy link to block"]')!.click();
		await flush();
		expect(toolbar.dataset.editorCloneBlockToolbarLastLink).toMatch(/#editor-block-[a-z0-9]{11}$/);
		expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/#editor-block-[a-z0-9]{11}$/));
		await editor.destroy();
	});

	it('normalizes config and suppresses the rail during composition', async () => {
		expect(readBlockToolbarConfig(false)).toBe(false);
		expect(readBlockToolbarConfig({ enabled: false })).toEqual({ enabled: false });
		const typedLegacyConfig: BlockToolbarConfig = { items: ['paragraph'], icon: 'plus' };
		expect(readBlockToolbarConfig(typedLegacyConfig)).toEqual({ items: ['paragraph'], icon: 'plus' });
		const editor = await TestEditor.create({ initialData: '<p>A</p>' });
		const plugin = editor.plugins.get(BlockToolbarUI)! as BlockToolbarUI;

		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(true);
		setSelectionInBlock(editor, 0);
		await flush();
		expect(plugin.view!.element!.hidden).toBe(true);

		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(false);
		setSelectionInBlock(editor, 0);
		await flush();
		expect(plugin.view!.element!.hidden).toBe(false);
		await editor.destroy();
	});
});
