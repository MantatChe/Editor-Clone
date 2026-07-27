// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Plugin } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { ButtonView } from '@editor-clone/ui';
import { ClassicEditor, type ClassicEditorConfig } from '../src/index.js';

describe('row 29871 / tinymce#10063: context menu configuration', () => {
	let editor: ClassicEditor | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		document.body.innerHTML = '';
	});

	it('suppresses both custom and browser context menus when contextmenu is explicitly false', async () => {
		const source = document.createElement('div');
		source.innerHTML = '<p>Right click me</p>';
		document.body.append(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			contextmenu: false,
		} as ClassicEditorConfig);

		const event = new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: 40,
			clientY: 60,
		});
		editor.ui.view.editableView.element!.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		expect(document.querySelector('.ck-context-menu')).toBeNull();
	});

	it('opens configured actions, supports Escape, and preserves Shift+right-click native access', async () => {
		let executions = 0;
		class ContextAction extends Plugin {
			static override readonly pluginName = 'ContextAction';

			override init(): void {
				const ui = (this.editor as ClassicEditor).ui;
				ui.componentFactory.add('inspectSelection', locale => {
					const button = new ButtonView(locale);
					button.set({ label: 'Inspect selection', withText: true });
					button.on('execute', () => executions++);
					return button;
				});
			}
		}

		const source = document.createElement('div');
		source.innerHTML = '<p>Right click me</p>';
		document.body.append(source);
		editor = await ClassicEditor.create(source, {
			plugins: [Paragraph, ContextAction],
			toolbar: { items: [] },
			contextMenu: {
				items: ['inspectSelection'],
				useNativeWithShiftKey: true,
			},
		} as ClassicEditorConfig);
		const editable = editor.ui.view.editableView.element!;

		const open = new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			clientX: 40,
			clientY: 60,
		});
		editable.dispatchEvent(open);

		const menu = document.querySelector<HTMLElement>('.ck-context-menu');
		const action = menu?.querySelector<HTMLButtonElement>('[role="menuitem"]');
		expect(open.defaultPrevented).toBe(true);
		expect(menu?.hidden).toBe(false);
		expect(menu?.getAttribute('role')).toBe('menu');
		expect(action?.textContent).toContain('Inspect selection');

		action?.focus();
		action?.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
		);
		expect(menu?.hidden).toBe(true);
		expect(document.activeElement).toBe(editable);

		editable.dispatchEvent(open);
		menu?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.click();
		expect(executions).toBe(1);
		expect(menu?.hidden).toBe(true);

		const native = new MouseEvent('contextmenu', {
			bubbles: true,
			cancelable: true,
			shiftKey: true,
		});
		editable.dispatchEvent(native);
		expect(native.defaultPrevented).toBe(false);
		expect(menu?.hidden).toBe(true);
	});
});
