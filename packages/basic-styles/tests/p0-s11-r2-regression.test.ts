// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { BoldEditing, BoldUI, ParagraphEditing, TestEditor } from './_helpers.js';
import { getEnvKeystroke } from '@editor-clone/utils';

const flushMicrotasks = (): Promise<void> => new Promise(resolve => queueMicrotask(resolve));

function keyEvent(key: string, modifiers: { ctrlKey?: boolean; metaKey?: boolean } = { ctrlKey: true }): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, bubbles: true, ...modifiers });
}

function countStrongElements(viewRoot: view.ViewElement): number {
	let count = 0;
	const walk = (node: view.ViewNode): void => {
		if (node instanceof view.AttributeElement && node.name === 'strong') {
			count += 1;
		}
		if (node instanceof view.ViewElement) {
			for (const child of node.getChildren()) walk(child);
		}
	};
	for (const child of viewRoot.getChildren()) walk(child);
	return count;
}

describe('P0-S11 r2 regressions — basic-styles', () => {
	it('audit perf M1: ten change:attribute:bold events coalesce to one refresh', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		const command = editor.commands.get('bold')!;
		const refreshSpy = vi.spyOn(command, 'refresh');

		editor.setData('<p>hi</p>');
		const selection = editor.model.selection;
		for (let i = 0; i < 10; i++) {
			if (i % 2 === 0) selection.setAttribute('bold', true);
			else selection.removeAttribute('bold');
		}

		expect(refreshSpy).toHaveBeenCalledTimes(0);
		await flushMicrotasks();
		expect(refreshSpy).toHaveBeenCalledTimes(1);
		await editor.destroy();
	});

	it('audit perf M2: ten bold characters share one <strong> wrapper', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			const text = writer.createText('xxxxxxxxxx');
			writer.append(text, paragraph);
			writer.setAttribute('bold', true, text);
		});
		await flushMicrotasks();
		editor.editing.forceRender();

		const viewRoot = editor.editing.view.getRoot('main')! as view.ViewElement;
		expect(countStrongElements(viewRoot)).toBe(1);
		expect(editor.getData()).toBe('<p><strong>xxxxxxxxxx</strong></p>');
		await editor.destroy();
	});

	it('audit a11y G6-B1: toolbar click during composition does not flip aria-pressed', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, BoldUI]);
		editor.setData('<p>hi</p>');
		(editor.editing.view as { _setComposing(value: boolean): void })._setComposing(true);

		const button = editor.ui.componentFactory.create('bold');
		button.render();
		expect(button.element?.getAttribute('aria-pressed')).toBe('false');

		const executeSpy = vi.spyOn(editor, 'execute');
		button.element?.click();
		await flushMicrotasks();

		expect(executeSpy).not.toHaveBeenCalled();
		expect(button.element?.getAttribute('aria-pressed')).toBe('false');
		await editor.destroy();
	});

	it('audit a11y M3: BoldUI DOM exposes aria-label, aria-pressed, aria-keyshortcuts', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing, BoldUI]);
		editor.setData('<p><strong>x</strong></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(text));
		});
		await flushMicrotasks();

		const button = editor.ui.componentFactory.create('bold');
		button.render();
		expect(button.element?.getAttribute('aria-label')).toBe(`Bold - ${getEnvKeystroke('Ctrl+B')}`);
		expect(button.element?.getAttribute('aria-pressed')).toBe('true');
		expect(button.element?.getAttribute('aria-keyshortcuts')).toBe(getEnvKeystroke('Ctrl+B'));
		await editor.destroy();
	});

	it('audit a11y A1: metaKey+B fires bold on macOS', async () => {
		vi.stubGlobal('navigator', { platform: 'MacIntel' });
		const editor = await TestEditor.create({}, [ParagraphEditing, BoldEditing]);
		editor.setData('<p>hi</p>');
		const handled = editor.keystrokes.press(keyEvent('b', { metaKey: true }));
		expect(handled).toBe(true);
		await flushMicrotasks();
		expect(editor.model.selection.hasAttribute('bold')).toBe(true);
		vi.unstubAllGlobals();
		await editor.destroy();
	});
});
