// SPDX-License-Identifier: MIT

import { describe, expect, it, afterEach, vi } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { Plugin } from '@editor-clone/core';
import { ButtonView } from '@editor-clone/ui';
import { getEnvKeystroke } from '@editor-clone/utils';
import { Paragraph } from '@editor-clone/paragraph';
import { Enter } from '@editor-clone/enter';
import { Bold } from '@editor-clone/basic-styles';
import { RemoveFormat } from '@editor-clone/remove-format';
import { SourceEditing } from '../../source-editing/src/index.js';
import { ClassicEditor } from '../src/index.js';

describe('ClassicEditor', () => {
	let container: HTMLDivElement;
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		if (container?.parentNode) container.parentNode.removeChild(container);
	});


	it('row 12220 / reference-editor#12817: editor creation ignores enumerable Object.prototype pollution', async () => {
		(Object.prototype as { editorClonePollutedEnumerable?: unknown }).editorClonePollutedEnumerable = ['not-a-toolbar-item'];
		try {
			container = document.createElement('div');
			container.innerHTML = '<p>Hello world.</p>';
			document.body.appendChild(container);

			await expect(
				ClassicEditor.create(container, {
					plugins: [Paragraph],
					toolbar: { items: [] },
				}),
			).resolves.toBeInstanceOf(ClassicEditor);
		} finally {
			delete (Object.prototype as { editorClonePollutedEnumerable?: unknown }).editorClonePollutedEnumerable;
		}
	});

	it('create() mounts toolbar and editable', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container);
		expect(editor.isReady).toBe(true);
		expect(editor.ui.view.toolbar?.element).toBeTruthy();
		expect(editor.ui.view.editableView.element?.getAttribute('contenteditable')).toBe('true');
		expect(editor.editing.view.getDomRoot('main')).toBe(editor.ui.view.editableView.element);
		expect(editor.ui.view.editableView.element?.style.whiteSpace).toBe('pre-wrap');
		expect(editor.ui.view.editableView.element?.getAttribute('spellcheck')).toBe('false');
		expect(editor.ui.view.editableView.element?.getAttribute('autocorrect')).toBe('off');
		expect(editor.ui.view.editableView.element?.getAttribute('autocapitalize')).toBe('off');
		expect(editor.ui.view.editableView.element?.getAttribute('autocomplete')).toBe('off');
		expect(editor.ui.view.editableView.element?.getAttribute('data-slate-editor')).toBe('true');
	});

	it('row 14155 / reference-editor#15853: exposes toolbar height programmatically', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});
		const toolbarElement = editor.ui.view.toolbar!.element!;
		Object.defineProperty(toolbarElement, 'offsetHeight', { configurable: true, value: 31 });

		expect(editor.ui.getToolbarHeight()).toBe(31);

		toolbarElement.getBoundingClientRect = () => ({ height: 44 }) as DOMRect;
		expect(editor.ui.getToolbarHeight()).toBe(44);
	});

	it('row 13609 / reference-editor#15009: destroy does not serialize editor data when source sync is not needed', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Do not serialize on destroy</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});
		const dataGet = vi.spyOn(editor.data, 'get');

		await editor.destroy();
		editor = null;

		expect(dataGet).not.toHaveBeenCalled();
	});

	it('row 13426 / reference-editor#14734: ClassicEditor enables block drag handles by default', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Draggable</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container);

		expect(editor.plugins.has('DragHandleEditing')).toBe(true);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const viewParagraph = editor.editing.mapper.toViewElement(paragraph)!;
		expect(viewParagraph.getAttribute('data-editor-clone-block-handle')).toBe('true');
	});

	it('row 29014 / tinymce#7841: forwards dragleave from the editable to the editing view', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			initialData: '<p>Drag</p>',
			toolbar: { items: [] },
		});
		const seen = vi.fn();
		editor.editing.view.on('dragleave', (_info, event) => seen(event));

		const event = new DragEvent('dragleave', { bubbles: true, cancelable: true });
		editor.ui.view.editableView.element!.dispatchEvent(event);

		expect(seen).toHaveBeenCalledTimes(1);
		expect(seen).toHaveBeenCalledWith(event);
	});

	it('reverse row 29412 / tinymce#8914: editable textbox exposes role and an accessible name by default', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		const editable = editor.ui.view.editableView.element!;
		expect(editable.getAttribute('role')).toBe('textbox');
		expect(editable.getAttribute('aria-multiline')).toBe('true');
		expect(editable.getAttribute('aria-label') || editable.getAttribute('aria-labelledby')).toBeTruthy();
	});

	it('row 13736 / reference-editor#15208: editor title config labels the editable for screen readers', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Comment body.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			title: 'Comment',
		});

		const editable = editor.ui.view.editableView.element!;
		expect(editable.getAttribute('aria-label')).toBe('Comment');
		expect(editor.ui.view.element?.getAttribute('aria-label')).toContain('Comment');
	});

	it('row 12791 / reference-editor#13740: create() accepts Element|null querySelector results but rejects missing or non-HTML elements', async () => {
		container = document.createElement('div');
		container.dataset.editorHost = 'true';
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		const queried: Element | null = document.querySelector('[data-editor-host="true"]');
		editor = await ClassicEditor.create(queried, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});
		expect(editor.isReady).toBe(true);

		await editor.destroy();
		editor = null;

		await expect(
			ClassicEditor.create(document.querySelector('[data-editor-host="missing"]'), {
				plugins: [Paragraph],
				toolbar: { items: [] },
			}),
		).rejects.toThrow(/source element/i);

		await expect(
			ClassicEditor.create(document.createElementNS('http://www.w3.org/2000/svg', 'svg'), {
				plugins: [Paragraph],
				toolbar: { items: [] },
			}),
		).rejects.toThrow(/HTMLElement/i);
	});

	it('row 12513 / reference-editor#13245: UI exposes getEditableElement() for mounted classic editors', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		const ui = editor.ui as unknown as { getEditableElement?: (rootName?: string) => HTMLElement | null };
		expect(ui.getEditableElement?.()).toBe(editor.ui.view.editableView.element);
		expect(ui.getEditableElement?.('main')).toBe(editor.ui.view.editableView.element);
		expect(ui.getEditableElement?.('missing')).toBeNull();
	});

	it('row 2411 copies safe content attributes from the replaced source element to the editable', async () => {
		container = document.createElement('div');
		container.setAttribute('dir', 'rtl');
		container.setAttribute('lang', 'ar');
		container.setAttribute('title', 'Original title');
		container.setAttribute('id', 'source-id-should-not-be-copied');
		container.setAttribute('style', 'color: red');
		container.innerHTML = '<p>مرحبا</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [],
			toolbar: { items: [] },
		});
		const editable = editor.ui.view.editableView.element!;

		expect(editable.getAttribute('dir')).toBe('rtl');
		expect(editable.getAttribute('lang')).toBe('ar');
		expect(editable.getAttribute('title')).toBe('Original title');
		expect(editable.getAttribute('id')).not.toBe('source-id-should-not-be-copied');
		expect(editable.getAttribute('style')).not.toContain('color: red');
	});

	it('row 12287 / reference-editor#12925: forwards preventScroll to editable focus', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});
		const editable = editor.ui.view.editableView.element!;
		const calls: unknown[] = [];
		const originalFocus = editable.focus.bind(editable);
		editable.focus = ((options?: FocusOptions) => {
			calls.push(options);
			originalFocus(options);
		}) as typeof editable.focus;

		editor.focus({ offset: 0, preventScroll: true });

		expect(calls).toEqual([{ preventScroll: true }]);
	});

	it('row 15616 / quill#2479: defaults focus to preventScroll true', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		const editable = editor.ui.view.editableView.element!;
		const calls: unknown[] = [];
		const originalFocus = editable.focus.bind(editable);
		editable.focus = ((options?: FocusOptions) => {
			calls.push(options);
			originalFocus(options);
		}) as typeof editable.focus;

		editor.focus();

		expect(calls).toEqual([{ preventScroll: true }]);
	});


	it('row 11365 / reference-editor#11636: reverts direct DOM mutations not produced by the editing view', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Stable text</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});
		const editable = editor.ui.view.editableView.element!;
		expect(editable.textContent).toBe('Stable text');

		editable.querySelector('p')!.textContent = 'External rewrite';
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect(editable.textContent).toBe('Stable text');
		expect(editor.getData()).toBe('<p>Stable text</p>');
	});

	it('row 11368 / reference-editor#11640: editor main container does not add an extra tab stop', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});
		const main = editor.ui.view.element?.querySelector<HTMLElement>('.ck-editor__main');

		expect(main).toBeTruthy();
		expect(main?.hasAttribute('tabindex')).toBe(false);
		expect(main?.tabIndex).toBe(-1);
		expect(editor.ui.view.editableView.element?.getAttribute('contenteditable')).toBe('true');
	});

	it('row 12656 / reference-editor#13489: preserves textarea tabindex on the editable element', async () => {
		const textarea = document.createElement('textarea');
		textarea.tabIndex = 7;
		textarea.value = '<p>Tab order</p>';
		document.body.appendChild(textarea);
		container = textarea as unknown as HTMLDivElement;

		editor = await ClassicEditor.create(textarea, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		expect(editor.ui.view.editableView.element?.getAttribute('tabindex')).toBe('7');
		expect(editor.ui.view.element?.querySelector<HTMLElement>('.ck-editor__main')?.hasAttribute('tabindex')).toBe(
			false,
		);
	});

	it('row 11517 / reference-editor#11828: classic editor chrome can shrink inside CSS grid parents', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		const shell = editor.ui.view.element!;
		const main = shell.querySelector<HTMLElement>('.ck-editor__main')!;

		expect(shell.style.minWidth).toBe('0px');
		expect(shell.style.maxWidth).toBe('100%');
		expect(main.style.minWidth).toBe('0px');
		expect(main.style.maxWidth).toBe('100%');
	});

	it('row 11545 / reference-editor#11863: multiple editor application labels are unique', async () => {
		const sources = [document.createElement('div'), document.createElement('div')];
		const editors: ClassicEditor[] = [];
		sources[0]!.innerHTML = '<p>Article</p>';
		sources[1]!.innerHTML = '<p>Aside</p>';
		document.body.append(...sources);

		try {
			editors.push(
				await ClassicEditor.create(sources[0]!, {
					plugins: [Paragraph],
					toolbar: { items: [] },
					ariaLabel: 'Article body',
				}),
			);
			editors.push(
				await ClassicEditor.create(sources[1]!, {
					plugins: [Paragraph],
					toolbar: { items: [] },
					ariaLabel: 'Aside note',
				}),
			);

			const labels = editors.map(instance => instance.ui.view.element?.getAttribute('aria-label'));
			expect(editors.map(instance => instance.ui.view.element?.getAttribute('role'))).toEqual([
				'application',
				'application',
			]);
			expect(labels).toEqual(['Rich Text Editor, Article body', 'Rich Text Editor, Aside note']);
			expect(new Set(labels).size).toBe(labels.length);
		} finally {
			for (const instance of editors.reverse()) await instance.destroy();
			for (const source of sources) source.remove();
		}
	});

	it('row 11562 / reference-editor#11890: remove-format and source buttons execute in an en-gb custom build', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p><strong>Bold text</strong></p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Bold, RemoveFormat, SourceEditing],
			toolbar: { items: ['removeFormat', 'sourceEditing'] },
			language: 'en-gb',
		});
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		editor.ui.view.toolbar?.element?.querySelector<HTMLButtonElement>('button[aria-label="Remove format"]')?.click();
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p>Bold text</p>');

		editor.ui.view.toolbar?.element
			?.querySelector<HTMLButtonElement>('button[aria-label="Source editing"]')
			?.click();
		expect(editor.ui.view.element?.querySelector('textarea[data-editor-clone-source-editing="true"]')).not.toBeNull();
	});

	it('create() respects subclass constructors', async () => {
		class CustomClassicEditor extends ClassicEditor {
			readonly customMarker = 'custom-classic-editor';
		}

		container = document.createElement('div');
		container.innerHTML = '<p>Custom world.</p>';
		document.body.appendChild(container);

		editor = await CustomClassicEditor.create(container, {
			plugins: [],
			toolbar: { items: [] },
		});

		expect(editor).toBeInstanceOf(CustomClassicEditor);
		expect((editor as CustomClassicEditor).customMarker).toBe('custom-classic-editor');
	});

	it('row 13256 / reference-editor#14475: mounted classic editors can be found and destroyed by source element id', async () => {
		const first = document.createElement('textarea');
		const second = document.createElement('textarea');
		first.id = 'article-editor';
		second.id = 'aside-editor';
		first.value = '<p>Article</p>';
		second.value = '<p>Aside</p>';
		document.body.append(first, second);
		container = document.createElement('div');
		document.body.appendChild(container);
		const editors: ClassicEditor[] = [];

		try {
			editors.push(
				await ClassicEditor.create(first, {
					plugins: [Paragraph],
					toolbar: { items: [] },
				}),
			);
			editors.push(
				await ClassicEditor.create(second, {
					plugins: [Paragraph],
					toolbar: { items: [] },
				}),
			);
			editor = editors[1]!;

			expect(ClassicEditor.getInstanceById('article-editor')).toBe(editors[0]);
			expect(ClassicEditor.getInstanceById('aside-editor')).toBe(editors[1]);
			expect(await ClassicEditor.destroyById('article-editor')).toBe(true);
			editors.shift();

			expect(ClassicEditor.getInstanceById('article-editor')).toBeNull();
			expect(ClassicEditor.getInstanceById('aside-editor')).toBe(editors[0]);
			expect(first.style.display).toBe('');
			expect(first.isConnected).toBe(true);
		} finally {
			for (const instance of editors.reverse()) await instance.destroy();
			first.remove();
			second.remove();
		}
	});

	it('focuses toolbar with Alt+F10 and returns to editable with Escape', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container);
		const editable = editor.ui.view.editableView.element!;
		const toolbar = editor.ui.view.toolbar!.element!;

		editable.focus();
		editable.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'F10', altKey: true, bubbles: true, cancelable: true }),
		);

		expect(toolbar.contains(document.activeElement)).toBe(true);

		document.activeElement?.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
		);

		expect(document.activeElement).toBe(editable);
	});

	it('row 14926 / reference-editor#17200: Alt+F10 does not move focus from an open modal dialog to the toolbar', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container);
		const editable = editor.ui.view.editableView.element!;
		const toolbar = editor.ui.view.toolbar!.element!;
		const modal = document.createElement('div');
		modal.setAttribute('role', 'dialog');
		modal.setAttribute('aria-modal', 'true');
		modal.tabIndex = -1;
		document.body.appendChild(modal);

		try {
			modal.focus();
			editable.dispatchEvent(
				new KeyboardEvent('keydown', { key: 'F10', altKey: true, bubbles: true, cancelable: true }),
			);

			expect(document.activeElement).toBe(modal);
			expect(toolbar.contains(document.activeElement)).toBe(false);
		} finally {
			modal.remove();
		}
	});

	it('row 13706 / reference-editor#15164: toolbar exposes a tabbable keyboard entry point next to the editable', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Bold],
			toolbar: { items: ['bold'] },
		});
		const toolbar = editor.ui.view.toolbar!.element!;
		const editable = editor.ui.view.editableView.element!;
		const tabbableToolbarButton = toolbar.querySelector<HTMLButtonElement>('button:not([tabindex="-1"])');

		expect(tabbableToolbarButton?.getAttribute('aria-label')).toContain('Bold');
		expect(tabbableToolbarButton?.disabled).toBe(false);
		expect(editor.ui.view.element!.contains(toolbar)).toBe(true);
		expect(editor.ui.view.element!.contains(editable)).toBe(true);
		expect(toolbar.compareDocumentPosition(editable) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('preserves editable chrome attributes when the editing root receives feature classes', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello world.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container);
		const editable = editor.ui.view.editableView.element!;
		const root = editor.editing.view.getRoot('main')!;

		editor.editing.view.change(writer => {
			const current = root.getAttribute('class') ?? '';
			writer.setAttribute(root, 'class', `${current} editor-show-blocks`.trim());
		});

		expect(editable.getAttribute('data-editor-clone-editable')).toBe('true');
		expect(editable.getAttribute('spellcheck')).toBe('false');
		expect(editable.getAttribute('autocorrect')).toBe('off');
		expect(editable.classList.contains('ck')).toBe(true);
		expect(editable.classList.contains('ck-content')).toBe(true);
		expect(editable.classList.contains('ck-editor__editable')).toBe(true);
		expect(editable.classList.contains('editor-show-blocks')).toBe(true);
	});

	it('wires mobile touch and mobile selection observers into the live editable', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>Hello touch.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container);
		const observers = [...editor.editing.view.getObservers()];
		expect(observers.some(observer => observer instanceof view.TouchObserver)).toBe(true);
		expect(observers.some(observer => observer instanceof view.MobileSelectionObserver)).toBe(true);

		let touches = 0;
		let pointers = 0;
		editor.listenTo(editor.editing.view, 'touchstart', () => {
			touches += 1;
		});
		editor.listenTo(editor.editing.view, 'pointerdown', () => {
			pointers += 1;
		});

		const editable = editor.ui.view.editableView.element!;
		editable.dispatchEvent(new Event('touchstart', { bubbles: true, cancelable: true }));
		editable.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));

		expect(touches).toBe(1);
		expect(pointers).toBe(1);
	});

	it('destroy() cleans up symmetrically', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>x</p>' });
		const el = editor.ui.view.element;
		const viewDoc = editor.editing.view;
		await editor.destroy();
		editor = null;
		expect(el?.isConnected).toBe(false);
		expect(viewDoc._getRenderer()).toBeNull();
	});

	it('reverse row 28747 / tinymce#7145: destroying a non-textarea source element does not auto-save editor data', async () => {
		const source = document.createElement('div');
		source.innerHTML = '<p>Original</p>';
		document.body.appendChild(source);
		container = source;

		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});

		editor.setData('<p>Edited</p>');

		expect(source.innerHTML).toBe('<p>Original</p>');

		editor.updateSourceElement();
		expect(source.innerHTML).toBe('<p>Edited</p>');

		editor.setData('<p>Unsaved</p>');
		expect(source.innerHTML).toBe('<p>Edited</p>');

		await editor.destroy();
		editor = null;

		expect(source.innerHTML).toBe('<p>Edited</p>');
	});

	it('getData/setData round-trip', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>hi</p>' });
		expect(editor.getData()).toContain('hi');
		editor.setData('<p>bye</p>');
		expect(editor.getData()).toContain('bye');
	});

	it('row 12413 / reference-editor#13096: keeps the source textarea fresh for ajax form submit handlers', async () => {
		container = document.createElement('div');
		const form = document.createElement('form');
		const textarea = document.createElement('textarea');
		textarea.name = 'content';
		textarea.value = '<p>Initial</p>';
		form.append(textarea);
		container.append(form);
		document.body.appendChild(container);

		editor = await ClassicEditor.create(textarea, {
			plugins: [Paragraph],
			toolbar: { items: [] },
		});
		editor.setData('<p>Edited</p>');
		expect(textarea.value).toBe('<p>Edited</p>');
		expect(textarea.isConnected).toBe(true);
		expect(textarea.style.display).toBe('none');

		textarea.value = '<p>Stale</p>';
		let submittedValue = '';
		form.addEventListener('submit', event => {
			event.preventDefault();
			submittedValue = textarea.value;
		});
		form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

		expect(submittedValue).toBe('<p>Edited</p>');
	});

	it('row 10694 / reference-editor#10702 focuses the editable and positions the cursor by text offset', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			initialData: '<p>Hello world.</p>',
			plugins: [Paragraph],
			toolbar: { items: [] },
		});
		const editable = editor.ui.view.editableView.element!;

		editor.focus(5);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(document.activeElement).toBe(editable);
		expect(editor.model.selection.focus?.parent).toBe(paragraph);
		expect(editor.model.selection.focus?.offset).toBe(5);
	});

	it('row 10660 / reference-editor#10648 initializes when all image plugins are removed', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			initialData: '<p>No images here.</p>',
			removePlugins: [
				'Image',
				'ImageEditing',
				'ImageUI',
				'ImageAlt',
				'ImageAltEditing',
				'ImageAltUI',
				'ImageLink',
				'ImageLinkEditing',
				'ImageLinkUI',
				'ImageOptimizer',
				'ImageOptimizerEditing',
				'ImageOptimizerUI',
			],
			toolbar: { items: [] },
		});

		expect(editor.isReady).toBe(true);
		expect(editor.plugins.has('ImageEditing')).toBe(false);
		expect(editor.commands.get('insertImage')).toBeUndefined();
		expect(editor.getData()).toBe('<p>No images here.</p>');
	});

	it('row 6010 toggles read-only mode with the selection inside the editor without view-tree errors', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>toggle me</p>' });
		const editable = editor.ui.view.editableView.element!;
		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 3)));

		expect(() => {
			editor!.isReadOnly = true;
			editor!.isReadOnly = false;
			editor!.isReadOnly = true;
		}).not.toThrow();

		expect(editor.isReadOnly).toBe(true);
		expect(editable.getAttribute('contenteditable')).toBe('false');
		expect(editable.getAttribute('aria-readonly')).toBe('true');

		editor.isReadOnly = false;
		expect(editable.getAttribute('contenteditable')).toBe('true');
		expect(editable.getAttribute('aria-readonly')).toBe('false');
	});

	it('does not style a stale selection after an outside click clears the visible selection (#2432)', async () => {
		container = document.createElement('div');
		const outside = document.createElement('button');
		outside.type = 'button';
		outside.textContent = 'outside';
		document.body.appendChild(container);
		document.body.appendChild(outside);
		editor = await ClassicEditor.create(container, { initialData: '<p>one two</p>' });

		const paragraph = editor.model.getRoot('main')!.getChild(0)!;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 3)),
			);
		});
		editor.editing.forceRender();

		outside.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
		editor.ui.view.toolbar!.element!.querySelector<HTMLButtonElement>('button[aria-label^="Bold"]')!.click();

		expect(editor.getData()).toBe('<p>one two</p>');
		expect(editor.model.selection.isCollapsed).toBe(true);

		outside.remove();
	});

	it('emits an observable Enter keypress even though Enter keydown is editor-handled (#4334)', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>enter probe</p>' });
		const editable = editor.ui.view.editableView.element!;
		const events: Array<{ type: string; key: string }> = [];
		editable.addEventListener('keydown', event => events.push({ type: event.type, key: event.key }));
		editable.addEventListener('keypress', event => events.push({ type: event.type, key: event.key }));
		editable.addEventListener('keyup', event => events.push({ type: event.type, key: event.key }));

		editable.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }),
		);
		await new Promise<void>(resolve => queueMicrotask(resolve));
		editable.dispatchEvent(
			new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }),
		);

		expect(events).toContainEqual({ type: 'keypress', key: 'Enter' });
		expect(editor.getData()).toBe('<p>enter probe</p><p></p>');
	});

	it('create() with initial content places selection at end of first paragraph', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, { initialData: '<p>hello</p>' });

		const pos = editor.model.selection.getFirstPosition()!;
		const root = editor.model.getRoot('main')!;
		const firstP = root.getChild(0);
		expect(pos.parent).toBe(firstP);
		expect(pos.offset).toBe(firstP!.maxOffset);
	});

	it('applies zh-CN UI catalog labels with RTL chrome independent from LTR content', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			language: {
				uiLanguage: 'zh-CN',
				contentLanguage: 'en',
				uiLanguageDirection: 'rtl',
				contentLanguageDirection: 'ltr',
			},
		});

		const shell = editor.ui.view.element;
		const toolbar = editor.ui.view.toolbar?.element;
		const editable = editor.ui.view.editableView.element;

		expect(shell?.getAttribute('lang')).toBe('zh-CN');
		expect(shell?.getAttribute('dir')).toBe('rtl');
		expect(shell?.getAttribute('data-editor-clone-ui-direction')).toBe('rtl');
		expect(toolbar?.getAttribute('aria-label')).toBe('编辑器工具栏');
		expect(toolbar?.querySelector(`button[aria-label="加粗 - ${getEnvKeystroke('Ctrl+B')}"]`)).toBeTruthy();
		expect(editable?.getAttribute('lang')).toBe('en');
		expect(editable?.getAttribute('dir')).toBe('ltr');
		expect(editable?.getAttribute('data-editor-clone-content-direction')).toBe('ltr');
	});

	it('row 9167 / reference-editor#8510: object language shorthand applies to editor.locale content language', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			language: { language: 'zh-cn' },
		});

		expect(editor.locale.uiLanguage).toBe('zh-cn');
		expect(editor.locale.contentLanguage).toBe('zh-cn');
		expect(editor.ui.view.editableView.element?.getAttribute('lang')).toBe('zh-cn');
	});

	it('row 9504 / reference-editor#8974: explicit empty initialData wins over source element DOM data', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>DOM data must not be loaded.</p>';
		document.body.appendChild(container);

		editor = await ClassicEditor.create(container, {
			initialData: '',
			plugins: [],
			toolbar: { items: [] },
		});

		expect(editor.getData()).toBe('');
		expect(editor.getData()).not.toContain('DOM data must not be loaded.');
	});

	it('row 10032 / reference-editor#9744: detached source elements do not hit defaultView null on Enter handling', async () => {
		container = document.createElement('div');
		container.innerHTML = '<p>detached</p>';

		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph, Enter],
			toolbar: { items: [] },
		});
		const editable = editor.ui.view.editableView.element!;

		expect(editable.ownerDocument.defaultView).not.toBeNull();
		expect(() =>
			editable.dispatchEvent(
				new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }),
			),
		).not.toThrow();
		await new Promise<void>(resolve => queueMicrotask(resolve));
		expect(editor.getData()).toBe('<p>detached</p><p></p>');
	});

	it('default toolbar renders curated everyday controls', async () => {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container);
		const toolbar = editor.ui.view.toolbar?.element;
		const buttons = toolbar?.querySelectorAll('.ck-button') ?? [];
		expect(toolbar?.querySelector(`button[aria-label="Undo - ${getEnvKeystroke('Ctrl+Z')}"]`)).toBeTruthy();
		expect(toolbar?.querySelector(`button[aria-label="Bold - ${getEnvKeystroke('Ctrl+B')}"]`)).toBeTruthy();
		expect(toolbar?.querySelector(`button[aria-label="Italic - ${getEnvKeystroke('Ctrl+I')}"]`)).toBeTruthy();
		expect(toolbar?.querySelector('button[aria-label="Link"]')).toBeTruthy();
		expect(toolbar?.querySelector('button[aria-label="Insert 2×2 table"]')).toBeTruthy();
		expect(toolbar?.querySelector('button[aria-label="Remove format"]')).toBeTruthy();
		expect(toolbar?.querySelector('button[aria-label="Insert row below"]')).toBeFalsy();
		expect(buttons.length).toBeGreaterThanOrEqual(7);
		expect(buttons.length).toBeLessThanOrEqual(30);
	});

	it('defers oversized toolbar item hydration until the overflow activator is used', async () => {
		class ManyToolbarItems extends Plugin {
			static override readonly pluginName = 'ManyToolbarItems';

			override init(): void {
				const ui = (this.editor as ClassicEditor).ui;
				for (let i = 0; i < 40; i += 1) {
					const index = i;
					ui.componentFactory.add(`bulk-${index}`, locale => {
						const button = new ButtonView(locale);
						button.set({ label: `Bulk ${index}` });
						return button;
					});
				}
			}
		}

		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [ManyToolbarItems],
			toolbar: { items: Array.from({ length: 40 }, (_, index) => `bulk-${index}`) },
		});

		const toolbar = editor.ui.view.toolbar?.element;
		expect(toolbar).toBeTruthy();
		expect(toolbar?.querySelector('button[aria-label="Bulk 0"]')).toBeTruthy();
		expect(toolbar?.querySelector('button[aria-label="Bulk 39"]')).toBeNull();

		await new Promise(resolve => setTimeout(resolve, 0));
		expect(toolbar?.querySelector('button[aria-label="Bulk 39"]')).toBeNull();

		const hydrator = [...(toolbar?.querySelectorAll('button') ?? [])].find(button =>
			button.textContent?.includes('Show all toolbar items'),
		) as HTMLButtonElement | undefined;
		expect(hydrator).toBeTruthy();
		hydrator?.click();

		expect(toolbar?.querySelector('button[aria-label="Bulk 39"]')).toBeTruthy();
	});

	it('renders every oversized toolbar item when lazy hydration is disabled', async () => {
		class ManyToolbarItems extends Plugin {
			static override readonly pluginName = 'ManyToolbarItemsNoLazy';

			override init(): void {
				const ui = (this.editor as ClassicEditor).ui;
				for (let i = 0; i < 40; i += 1) {
					const index = i;
					ui.componentFactory.add(`full-${index}`, locale => {
						const button = new ButtonView(locale);
						button.set({ label: `Full ${index}` });
						return button;
					});
				}
			}
		}

		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [ManyToolbarItems],
			toolbar: { items: Array.from({ length: 40 }, (_, index) => `full-${index}`), lazy: false },
		});

		const toolbar = editor.ui.view.toolbar?.element;
		expect(toolbar).toBeTruthy();
		expect(toolbar?.querySelector('button[aria-label="Full 0"]')).toBeTruthy();
		expect(toolbar?.querySelector('button[aria-label="Full 39"]')).toBeTruthy();
		expect(toolbar?.textContent).not.toContain('Show all toolbar items');
	});
});
