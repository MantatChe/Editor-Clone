// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { DropdownView } from '@editor-clone/ui';
import {
	CONTEXTUAL_TOOLBAR_ATTRIBUTE,
	ContextualToolbarUI,
	ContextualToolbarView,
	findContextualToolbarTarget,
	readContextualToolbarConfig,
	widgetNameForModel,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function root(editor: TestEditor): model.RootElement {
	return editor.model.getRoot('main')!;
}

function child(editor: TestEditor, index: number): model.Element {
	return root(editor).getChild(index) as model.Element;
}

function selectNode(editor: TestEditor, element: model.Element): void {
	editor.ui.view.editableView.element.focus();
	editor.model.change(writer => writer.setSelection(writer.createRangeOn(element)));
}

function setSelectionIn(editor: TestEditor, element: model.Element, offset = 0): void {
	editor.ui.view.editableView.element.focus();
	editor.model.change(writer => writer.setSelection(writer.createPositionAt(element, offset)));
}

async function flush(): Promise<void> {
	await Promise.resolve();
	await Promise.resolve();
}

afterEach(() => {
	vi.restoreAllMocks();
});

describe('ContextualToolbarUI target detection', () => {
	it('normalizes supported widget model names', () => {
		expect(widgetNameForModel('table')).toBe('table');
		expect(widgetNameForModel('imageCaption')).toBe('image');
		expect(widgetNameForModel('mediaEmbed')).toBe('mediaEmbed');
		expect(widgetNameForModel('detailsSummary')).toBe('details');
		expect(widgetNameForModel('mathBlock')).toBe('math');
		expect(widgetNameForModel('paragraph')).toBeNull();
	});

	it('detects table, image, media, details, and math targets from the model selection', async () => {
		const editor = await TestEditor.create({
			initialData:
				'<table><tbody><tr><td>A</td></tr></tbody></table>' +
				'<figure class="image"><img src="/a.png" alt="A"></figure>' +
				'<div data-editor-clone-media-embed="true" data-oembed-url="https://www.youtube.com/watch?v=dQw4w9WgXcQ"></div>' +
				'<details><summary>Summary</summary><p>Body</p></details>' +
				'<div data-editor-clone-math="block" data-editor-clone-math-source="E=mc^2"></div>',
		});

		const table = child(editor, 0);
		const tableCell = ((table.getChild(0) as model.Element).getChild(0) as model.Element).getChild(
			0,
		) as model.Element;
		const image = child(editor, 1);
		const media = child(editor, 2);
		const details = child(editor, 3);
		const summary = details.getChild(0) as model.Element;
		const math = child(editor, 4);

		setSelectionIn(editor, tableCell, 0);
		expect(findContextualToolbarTarget(editor)?.widget).toBe('table');
		selectNode(editor, image);
		expect(findContextualToolbarTarget(editor)?.widget).toBe('image');
		selectNode(editor, media);
		expect(findContextualToolbarTarget(editor)?.widget).toBe('mediaEmbed');
		setSelectionIn(editor, summary, 0);
		expect(findContextualToolbarTarget(editor)?.widget).toBe('details');
		selectNode(editor, math);
		expect(findContextualToolbarTarget(editor)?.widget).toBe('math');

		await editor.destroy();
	});

	it('does not open from a collapsed root gap adjacent to a widget', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Before</p><figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>',
		});
		const image = child(editor, 1);

		editor.model.change(writer => writer.setSelection(writer.createPositionBefore(image)));
		expect(findContextualToolbarTarget(editor)).toBeNull();
		editor.model.change(writer => writer.setSelection(writer.createPositionAfter(image)));
		expect(findContextualToolbarTarget(editor)).toBeNull();

		await editor.destroy();
	});
});

describe('ContextualToolbarUI', () => {
	it('row 12036 / reference-editor#12561: closes open dropdowns when cycling focus back to the contextual toolbar', () => {
		const view = new ContextualToolbarView();
		const dropdown = new DropdownView(undefined, [{ label: 'Merge cells', value: 'mergeCells' }]);
		view.setItems([dropdown]);
		view.open({
			widget: 'table',
			rect: new DOMRect(100, 100, 80, 30),
			containerRect: new DOMRect(0, 0, 600, 400),
			viewportWidth: 600,
			viewportHeight: 400,
			offset: 8,
		});
		document.body.appendChild(view.element!);

		dropdown.open();
		expect(dropdown.isOpen).toBe(true);

		view.focus();

		expect(dropdown.isOpen).toBe(false);
		view.destroy();
	});

	it('opens for a selected image, reflects command state, supports keyboard focus, and closes on Escape', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>',
		});
		selectNode(editor, child(editor, 0));
		await flush();

		const plugin = editor.plugins.get(ContextualToolbarUI)! as ContextualToolbarUI;
		expect(plugin.focus()).toBe(true);
		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`)!;
		expect(toolbar).toBeTruthy();
		expect(toolbar.hidden).toBe(false);
		expect(toolbar.getAttribute('data-editor-clone-contextual-toolbar-target')).toBe('image');
		const imageStyle = toolbar.querySelector<HTMLSelectElement>('select[aria-label="Image style"]')!;
		expect(imageStyle).toBeTruthy();
		expect(imageStyle.disabled).toBe(false);
		expect(document.activeElement).toBe(toolbar.querySelector('button[aria-label="Image caption"]'));

		plugin.view!.toolbarView.element!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect(toolbar.hidden).toBe(true);
		expect(document.activeElement).toBe(editor.ui.view.editableView.element);
		await editor.destroy();
	});

	it('row 13411 / reference-editor#14711: hides the contextual toolbar while dragging', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>',
		});
		selectNode(editor, child(editor, 0));
		await flush();
		const plugin = editor.plugins.get(ContextualToolbarUI)! as ContextualToolbarUI;
		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`)!;

		expect(toolbar.hidden).toBe(false);
		editor.editing.view.fire('dragstart', new DragEvent('dragstart', { bubbles: true, cancelable: true }));

		expect(plugin.view?.isOpen).toBe(false);
		expect(toolbar.hidden).toBe(true);

		editor.editing.view.fire('dragend', new DragEvent('dragend', { bubbles: true, cancelable: true }));
		await flush();

		expect(toolbar.hidden).toBe(false);
		await editor.destroy();
	});

	it('row 12434 / reference-editor#13127: linked images keep the image contextual toolbar accessible over link UI', async () => {
		const editor = await TestEditor.create({
			initialData:
				'<figure class="image"><a href="https://example.com"><img src="/a.png" alt="A"></a></figure><p>After</p>',
		});
		selectNode(editor, child(editor, 0));
		await flush();

		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`)!;
		const imageLinkButton = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Image link"]')!;
		imageLinkButton.click();
		await flush();
		const imageLinkPanel = toolbar.querySelector<HTMLElement>('.ck-image-link-dialog__panel')!;

		expect(toolbar.hidden).toBe(false);
		expect(toolbar.getAttribute('data-editor-clone-contextual-toolbar-target')).toBe('image');
		expect(Number.parseInt(toolbar.style.zIndex, 10)).toBeGreaterThan(30);
		expect(imageLinkPanel.hidden).toBe(false);
		expect(toolbar.contains(imageLinkPanel)).toBe(true);
		await editor.destroy();
	});

	it('row 11834 / reference-editor#12291: announces contextual toolbar activation to assistive tech', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>',
		});
		selectNode(editor, child(editor, 0));
		await flush();

		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`)!;
		expect(toolbar.hidden).toBe(false);
		expect(toolbar.getAttribute('aria-live')).toBe('polite');
		expect(toolbar.getAttribute('aria-hidden')).toBeNull();
		expect(toolbar.getAttribute('aria-label')).toBe('Contextual widget toolbar for image');
		await editor.destroy();
	});

	it('focuses the selected image contextual toolbar with Alt+F10 before other toolbar aliases', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>',
		});
		selectNode(editor, child(editor, 0));
		await flush();

		const event = new KeyboardEvent('keydown', {
			key: 'F10',
			altKey: true,
			bubbles: true,
			cancelable: true,
		});
		Object.defineProperty(event, 'keyCode', { value: 0x79 });

		expect(editor.keystrokes.press(event)).toBe(true);
		expect(event.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(
			editor.testContainer.querySelector('button[aria-label="Image caption"]'),
		);

		await editor.destroy();
	});

	it('keeps Tab traversal inside the focused contextual toolbar', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>',
		});
		selectNode(editor, child(editor, 0));
		await flush();

		const plugin = editor.plugins.get(ContextualToolbarUI)! as ContextualToolbarUI;
		expect(plugin.focus()).toBe(true);

		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`)!;
		const first = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Image caption"]')!;
		expect(document.activeElement).toBe(first);

		const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
		first.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		expect(toolbar.contains(document.activeElement)).toBe(true);
		expect(document.activeElement).not.toBe(first);

		await editor.destroy();
	});

	it('renders table controls and keeps their command-enabled state live', async () => {
		const editor = await TestEditor.create({
			initialData: '<table><tbody><tr><td>A</td><td>B</td></tr></tbody></table>',
		});
		const table = child(editor, 0);
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		setSelectionIn(editor, paragraph, 0);
		await flush();

		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`)!;
		expect(toolbar.getAttribute('data-editor-clone-contextual-toolbar-target')).toBe('table');
		const insertRow = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Insert row below"]')!;
		expect(insertRow.disabled).toBe(false);
		insertRow.click();
		await flush();
		expect(editor.getData()).toContain('<tr><td><p>A</p></td><td><p>B</p></td></tr><tr>');
		await editor.destroy();
	});

	it('row 10756 / reference-editor#10791: opens the table toolbar when the whole table is selected', async () => {
		const editor = await TestEditor.create({
			initialData: '<table><tbody><tr><td>A</td><td>B</td></tr></tbody></table>',
		});
		selectNode(editor, child(editor, 0));
		await flush();

		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`)!;
		expect(toolbar.hidden).toBe(false);
		expect(toolbar.getAttribute('data-editor-clone-contextual-toolbar-target')).toBe('table');
		expect(toolbar.querySelector<HTMLButtonElement>('button[aria-label="Insert row below"]')!.disabled).toBe(false);
		expect(toolbar.querySelector<HTMLButtonElement>('button[aria-label="Merge cells"]')).toBeTruthy();
		await editor.destroy();
	});

	it('row 10781 / reference-editor#10832: hides the contextual toolbar when the selected widget scrolls outside the viewport', async () => {
		const editor = await TestEditor.create({
			initialData: '<figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>',
		});
		const image = child(editor, 0);
		const viewImage = editor.editing.mapper.toViewElement(image) as { _domElement?: HTMLElement | null } | null;
		const domImage = document.createElement('figure');
		domImage.getBoundingClientRect = () => new DOMRect(0, 250, 120, 80);
		if (viewImage) viewImage._domElement = domImage;
		vi.stubGlobal('innerWidth', 640);
		vi.stubGlobal('innerHeight', 120);

		selectNode(editor, image);
		await flush();

		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`);
		expect(toolbar === null || toolbar.hidden).toBe(true);
		await editor.destroy();
	});

	it('row 10791 / reference-editor#10846: clamps contextual toolbar position for very wide table anchors', async () => {
		const editor = await TestEditor.create({
			initialData: '<table><tbody><tr><td>A</td></tr></tbody></table>',
		});
		const table = child(editor, 0);
		const viewTable = editor.editing.mapper.toViewElement(table) as { _domElement?: HTMLElement | null } | null;
		const domTable = document.createElement('table');
		domTable.getBoundingClientRect = () => new DOMRect(0, 20, 2700, 120);
		if (viewTable) viewTable._domElement = domTable;

		Object.defineProperty(editor.testContainer, 'getBoundingClientRect', {
			configurable: true,
			value: () => new DOMRect(0, 0, 320, 240),
		});
		selectNode(editor, table);
		await flush();

		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`)!;
		expect(toolbar.hidden).toBe(false);
		expect(parseInt(toolbar.style.left, 10)).toBeGreaterThanOrEqual(0);
		expect(parseInt(toolbar.style.left, 10)).toBeLessThanOrEqual(320);
		await editor.destroy();
	});

	it('row 13464 / reference-editor#14794: clamps contextual toolbar to the top of its parent container', () => {
		const view = new ContextualToolbarView();
		view.setItems([]);
		view.open({
			widget: 'table',
			rect: new DOMRect(40, -80, 160, 20),
			containerRect: new DOMRect(0, 0, 320, 240),
			viewportWidth: 320,
			viewportHeight: 240,
			offset: 8,
		});

		expect(Number.parseInt(view.element!.style.top, 10)).toBeGreaterThanOrEqual(0);
		expect(view.lastPosition?.top).toBeGreaterThanOrEqual(0);
		view.destroy();
	});

	it('row 13908 / reference-editor#15484: positions contextual toolbar in unzoomed coordinates under CSS zoom', () => {
		const view = new ContextualToolbarView();
		view.setItems([]);
		view.open({
			widget: 'table',
			rect: new DOMRect(240, 300, 60, 32),
			containerRect: new DOMRect(40, 60, 800, 800),
			viewportWidth: 1000,
			viewportHeight: 800,
			offset: 8,
			viewportScaleX: 2,
			viewportScaleY: 2,
		});

		expect(view.lastPosition).toMatchObject({ left: 67, top: 72, placement: 'top' });
		view.destroy();
	});

	it('normalizes config and suppresses the toolbar during composition', async () => {
		expect(readContextualToolbarConfig(false)).toBe(false);
		expect(readContextualToolbarConfig({ enabled: false })).toEqual({ enabled: false });
		const editor = await TestEditor.create({
			initialData: '<figure class="image"><img src="/a.png" alt="A"></figure>',
		});
		const plugin = editor.plugins.get(ContextualToolbarUI)! as ContextualToolbarUI;

		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(true);
		selectNode(editor, child(editor, 0));
		await flush();
		expect(plugin.view!.element!.hidden).toBe(true);

		(editor.editing.view as unknown as { _setComposing(value: boolean): void })._setComposing(false);
		selectNode(editor, child(editor, 0));
		await flush();
		expect(plugin.view!.element!.hidden).toBe(false);
		await editor.destroy();
	});

	it('exposes a details collapse control for selected details widgets', async () => {
		const editor = await TestEditor.create({
			initialData: '<details open><summary>Summary</summary><p>Body</p></details>',
		});
		const details = child(editor, 0);
		selectNode(editor, details);
		await flush();

		const toolbar = editor.testContainer.querySelector<HTMLElement>(`[${CONTEXTUAL_TOOLBAR_ATTRIBUTE}="true"]`)!;
		expect(toolbar.getAttribute('data-editor-clone-contextual-toolbar-target')).toBe('details');
		const toggle = toolbar.querySelector<HTMLButtonElement>('button[aria-label="Toggle details collapse"]')!;
		expect(toggle.disabled).toBe(false);
		toggle.click();
		await flush();
		expect(details.getAttribute('detailsCollapsed')).toBe(true);
		await editor.destroy();
	});
});
