// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { HeadlessEditor, HEADLESS_EDITOR_DEFAULT_PLUGINS } from '../src/index.js';

describe('HeadlessEditor', () => {
	it('creates a ready editor without any Classic UI surface', async () => {
		const editor = await HeadlessEditor.create('<p>Hello</p>');

		expect(editor.isReady).toBe(true);
		expect('ui' in editor).toBe(false);
		expect(editor.getData()).toBe('<p>Hello</p>');
		expect(editor.config.get('plugins')).toEqual(HEADLESS_EDITOR_DEFAULT_PLUGINS);

		await editor.destroy();
	});

	it('exposes public commands, model, data, conversion, and events without toolbar dependency', async () => {
		const editor = await HeadlessEditor.create('<p>Hello world</p>');
		let changeEvents = 0;
		editor.listenTo(editor.model, 'change:data', () => {
			changeEvents += 1;
		});

		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});

		expect(editor.commands.get('bold')?.isEnabled).toBe(true);
		editor.execute('bold');

		expect(editor.getData()).toBe('<p><strong>Hello</strong> world</p>');
		expect(changeEvents).toBeGreaterThan(0);
		expect(editor.conversion).toBeDefined();
		expect(editor.data).toBeDefined();
		expect(editor.model).toBeDefined();

		await editor.destroy();
	});

	it('lets a host attach and detach a contenteditable mount without replacing the host element', async () => {
		const host = document.createElement('div');
		host.dataset.host = 'kept';
		const editor = await HeadlessEditor.create({ initialData: '<p>Editable</p>' });

		const attachment = editor.attachEditable(host, { ariaLabel: 'Document body' });

		expect(attachment.element).toBe(host);
		expect(editor.editableElement).toBe(host);
		expect(host.dataset.host).toBe('kept');
		expect(host.getAttribute('contenteditable')).toBe('true');
		expect(host.getAttribute('data-editor-clone-headless-mounted')).toBe('true');
		expect(host.getAttribute('data-slate-editor')).toBe('true');
		expect(host.getAttribute('aria-label')).toBe('Document body');
		expect(host.innerHTML).toContain('Editable');

		editor.setData('<p>Changed</p>');
		expect(host.innerHTML).toContain('Changed');

		attachment.destroy();
		expect(editor.editableElement).toBeNull();
		expect(host.getAttribute('contenteditable')).toBeNull();
		expect(host.getAttribute('data-editor-clone-headless-mounted')).toBeNull();
		expect(host.getAttribute('data-slate-editor')).toBeNull();

		await editor.destroy();
	});

	it('attaches mobile touch and mobile selection observers on hosted editables', async () => {
		const host = document.createElement('div');
		const editor = await HeadlessEditor.create({ initialData: '<p>Touch host</p>' });

		const attachment = editor.attachEditable(host);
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

		host.dispatchEvent(new Event('touchstart', { bubbles: true, cancelable: true }));
		host.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));

		expect(touches).toBe(1);
		expect(pointers).toBe(1);

		attachment.destroy();
		await editor.destroy();
	});

	it('fully detaches a mounted editable without leaving observers or future DOM writes behind', async () => {
		const host = document.createElement('div');
		host.setAttribute('contenteditable', 'false');
		host.setAttribute('spellcheck', 'true');
		host.setAttribute('role', 'article');
		host.setAttribute('aria-multiline', 'false');
		host.setAttribute('aria-label', 'Existing label');
		host.setAttribute('data-editor-clone-headless-mounted', 'legacy');
		const editor = await HeadlessEditor.create({ initialData: '<p>Editable</p>' });

		const attachment = editor.attachEditable(host, { ariaLabel: 'Document body' });

		expect([...editor.editing.view.getObservers()]).not.toHaveLength(0);
		expect(host.getAttribute('aria-label')).toBe('Document body');
		expect(host.getAttribute('data-editor-clone-headless-mounted')).toBe('true');

		attachment.destroy();
		const detachedHtml = host.innerHTML;

		expect(editor.editableElement).toBeNull();
		expect([...editor.editing.view.getObservers()]).toHaveLength(0);
		expect(host.getAttribute('contenteditable')).toBe('false');
		expect(host.getAttribute('spellcheck')).toBe('true');
		expect(host.getAttribute('role')).toBe('article');
		expect(host.getAttribute('aria-multiline')).toBe('false');
		expect(host.getAttribute('aria-label')).toBe('Existing label');
		expect(host.getAttribute('data-editor-clone-headless-mounted')).toBe('legacy');

		editor.setData('<p>Detached mutation must stay model-only</p>');
		expect(host.innerHTML).toBe(detachedHtml);

		await editor.destroy();
	});

	it('can bootstrap directly from a host-provided editable element', async () => {
		const editable = document.createElement('section');
		editable.innerHTML = '<p>Seed</p>';

		const editor = await HeadlessEditor.create(editable);

		expect(editor.getData()).toBe('<p>Seed</p>');
		expect(editor.editableElement).toBe(editable);
		expect(editable.innerHTML).toContain('Seed');

		await editor.destroy();
		expect(editor.editableElement).toBeNull();
	});
});
