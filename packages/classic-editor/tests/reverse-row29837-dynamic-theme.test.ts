// SPDX-License-Identifier: MIT

import { afterEach, describe, expect, it } from 'vitest';
import { Paragraph } from '@editor-clone/paragraph';
import { ClassicEditor } from '../src/index.js';

describe('reverse exact repro row 29837: dynamic light/dark theme assets', () => {
	let editor: ClassicEditor | null = null;
	let container: HTMLDivElement | null = null;

	afterEach(async () => {
		await editor?.destroy();
		editor = null;
		container?.remove();
		container = null;
	});

	async function createEditor(): Promise<ClassicEditor> {
		container = document.createElement('div');
		document.body.appendChild(container);
		editor = await ClassicEditor.create(container, {
			plugins: [Paragraph],
			toolbar: { items: [] },
			theme: {
				name: 'project-light',
				mode: 'light',
				tokens: {
					buttonBackground: '#ffffff',
					contentBackground: '#fffef8',
					contentText: '#171717',
				},
				uiStylesheet: '/assets/editor-light-ui.css',
				contentStylesheet: '/assets/editor-light-content.css',
			},
		});
		return editor;
	}

	function themeLinks(instance: ClassicEditor): HTMLLinkElement[] {
		const owner = instance.ui.view.element?.dataset.editorCloneThemeOwner;
		expect(owner).toBeTruthy();
		return Array.from(
			document.head.querySelectorAll<HTMLLinkElement>(
				`link[data-editor-clone-theme-owner="${owner}"]`,
			),
		);
	}

	it('switches UI tokens and both stylesheet addresses without recreating the editor', async () => {
		const instance = await createEditor();
		const root = instance.ui.view.element!;
		const editable = instance.ui.view.editableView.element!;

		expect(root.dataset.editorCloneTheme).toBe('project-light');
		expect(root.dataset.editorCloneThemeMode).toBe('light');
		expect(editable.dataset.editorCloneTheme).toBe('project-light');
		expect(root.style.getPropertyValue('--editor-clone-content-background')).toBe('#fffef8');
		expect(themeLinks(instance).map(link => link.dataset.editorCloneThemeStylesheet)).toEqual([
			'ui',
			'content',
		]);
		expect(themeLinks(instance).map(link => new URL(link.href).pathname)).toEqual([
			'/assets/editor-light-ui.css',
			'/assets/editor-light-content.css',
		]);

		const originalLinks = themeLinks(instance);
		instance.ui.setTheme({
			name: 'project-dark',
			mode: 'dark',
			tokens: {
				buttonBackground: '#17191d',
				contentBackground: '#111318',
				contentText: '#f5f7fa',
			},
			uiStylesheet: {
				href: '/assets/editor-dark-ui.css',
				media: 'screen',
				crossOrigin: 'anonymous',
			},
			contentStylesheet: '/assets/editor-dark-content.css',
		});

		expect(root.dataset.editorCloneTheme).toBe('project-dark');
		expect(root.dataset.editorCloneThemeMode).toBe('dark');
		expect(root.style.colorScheme).toBe('dark');
		expect(editable.style.colorScheme).toBe('dark');
		expect(root.style.getPropertyValue('--editor-clone-content-background')).toBe('#111318');
		expect(root.style.getPropertyValue('--editor-clone-content-text')).toBe('#f5f7fa');
		const darkLinks = themeLinks(instance);
		expect(darkLinks).toEqual(originalLinks);
		expect(darkLinks.map(link => new URL(link.href).pathname)).toEqual([
			'/assets/editor-dark-ui.css',
			'/assets/editor-dark-content.css',
		]);
		expect(darkLinks[0]!.media).toBe('screen');
		expect(darkLinks[0]!.crossOrigin).toBe('anonymous');
	});

	it('supports built-in bright/light and dark themes and removes obsolete custom assets', async () => {
		const instance = await createEditor();

		instance.ui.setTheme('dark');
		expect(instance.ui.view.element?.dataset.editorCloneTheme).toBe('dark');
		expect(instance.ui.view.element?.style.colorScheme).toBe('dark');
		expect(themeLinks(instance)).toHaveLength(0);

		instance.ui.setTheme('light');
		expect(instance.ui.view.element?.dataset.editorCloneTheme).toBe('light');
		expect(instance.ui.view.element?.style.colorScheme).toBe('light');
		expect(themeLinks(instance)).toHaveLength(0);
	});

	it('rejects unsafe stylesheet protocols atomically and removes owned links on destroy', async () => {
		const instance = await createEditor();
		const before = themeLinks(instance).map(link => link.href);

		expect(() =>
			instance.ui.setTheme({
				name: 'unsafe',
				mode: 'dark',
				uiStylesheet: 'javascript:alert(1)',
				contentStylesheet: '/assets/should-not-apply.css',
			}),
		).toThrow(/theme stylesheet/i);
		expect(instance.ui.view.element?.dataset.editorCloneTheme).toBe('project-light');
		expect(themeLinks(instance).map(link => link.href)).toEqual(before);

		await instance.destroy();
		editor = null;
		expect(document.head.querySelectorAll('link[data-editor-clone-theme-owner]')).toHaveLength(0);
	});
});
