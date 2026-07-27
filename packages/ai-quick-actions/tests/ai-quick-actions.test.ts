// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import type { AiProvider, TextChunk } from '@editor-clone/ai-core';
import { model } from '@editor-clone/engine';
import {
	AI_QUICK_ACTION_COMMAND,
	AI_QUICK_ACTION_PREVIEW_MARKER,
	AI_QUICK_ACTIONS_COMPONENT,
	AiQuickActionSession,
	AiQuickActionsEditing,
	diffText,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function providerFromChunks(chunks: readonly string[], onPrompt?: (prompt: unknown) => void): AiProvider {
	return {
		async *generate(prompt): AsyncIterable<TextChunk> {
			onPrompt?.(prompt);
			for (const text of chunks) yield { text };
		},
	};
}

function selectText(editor: TestEditor, start: number, end: number): void {
	const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
	editor.model.change(writer => {
		writer.setSelection(
			new model.Range(
				model.Position.fromParentAndOffset(paragraph, start),
				model.Position.fromParentAndOffset(paragraph, end),
			),
		);
	});
}

describe('AiQuickActionsEditing', () => {
	it('streams provider chunks into the selected range and keeps a diff preview marker', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello unclear sentence</p>',
			aiQuickActions: { provider: providerFromChunks(['clearer', ' sentence']) },
		});
		selectText(editor, 6, 22);
		await Promise.resolve();

		const session = (await editor.execute(AI_QUICK_ACTION_COMMAND, {
			actionId: 'simplify',
		})) as AiQuickActionSession;

		expect(editor.getData()).toBe('<p>Hello clearer sentence</p>');
		expect(session.snapshot()).toMatchObject({
			actionId: 'simplify',
			state: 'done',
			originalText: 'unclear sentence',
			replacementText: 'clearer sentence',
		});
		expect(session.diff.some(part => part.kind === 'delete')).toBe(true);
		expect(session.diff.some(part => part.kind === 'insert')).toBe(true);
		const marker = editor.model.markers.get(AI_QUICK_ACTION_PREVIEW_MARKER)!;
		expect(marker.affectsData).toBe(false);
		expect(marker.getStart().offset).toBe(6);
		expect(marker.getEnd().offset).toBe(22);
		expect(editor.getData()).not.toContain('aiQuickAction');
		await editor.destroy();
	});

	it('rejects the active session by restoring the original selection text', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello bad text</p>',
			aiQuickActions: { provider: providerFromChunks(['good text']) },
		});
		selectText(editor, 6, 14);
		await Promise.resolve();
		await editor.execute(AI_QUICK_ACTION_COMMAND, { actionId: 'fixGrammar' });
		expect(editor.getData()).toBe('<p>Hello good text</p>');

		const editing = editor.plugins.get('AiQuickActionsEditing') as AiQuickActionsEditing;
		const rejected = editing.rejectActiveSession();
		expect(rejected?.state).toBe('rejected');
		expect(editor.getData()).toBe('<p>Hello bad text</p>');
		expect(editor.model.markers.has(AI_QUICK_ACTION_PREVIEW_MARKER)).toBe(false);
		await editor.destroy();
	});

	it('builds predefined translate prompts with the configured language', async () => {
		const prompts: unknown[] = [];
		const editor = await TestEditor.create({
			initialData: '<p>Hello</p>',
			aiQuickActions: {
				provider: providerFromChunks(['Bonjour'], prompt => prompts.push(prompt)),
				defaultLanguage: 'French',
			},
		});
		selectText(editor, 0, 5);
		await Promise.resolve();

		await editor.execute(AI_QUICK_ACTION_COMMAND, { actionId: 'translate' });

		expect(String(prompts[0])).toContain('French');
		expect(String(prompts[0])).toContain('Hello');
		expect(editor.getData()).toBe('<p>Bonjour</p>');
		await editor.destroy();
	});

	it('keeps commands disabled for collapsed selections', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello</p>',
			aiQuickActions: { provider: providerFromChunks(['Hi']) },
		});
		const command = editor.commands.get(AI_QUICK_ACTION_COMMAND)!;
		expect(command.isEnabled).toBe(false);
		selectText(editor, 0, 5);
		await Promise.resolve();
		expect(command.isEnabled).toBe(true);
		await editor.destroy();
	});
});

describe('AiQuickActionsUI', () => {
	it('renders a selection-anchored balloon and wires action buttons', async () => {
		const container = document.createElement('section');
		const generate = vi.fn(async function* (): AsyncIterable<TextChunk> {
			yield { text: 'clear' };
		});
		const editor = await TestEditor.create({
			initialData: '<p>unclear</p>',
			aiQuickActions: { provider: { generate }, container },
		});
		selectText(editor, 0, 7);
		await Promise.resolve();

		const balloon = container.querySelector<HTMLElement>('.ck-ai-quick-actions')!;
		expect(balloon).toBeTruthy();
		expect(balloon.dataset.editorCloneAiQuickActionsAnchor).toBe('selection');
		expect(balloon.textContent).toContain('Simplify');
		expect(editor.ui.componentFactory.has(AI_QUICK_ACTIONS_COMPONENT)).toBe(true);

		balloon.querySelector<HTMLButtonElement>('button[data-action-id="simplify"]')!.click();
		await Promise.resolve();
		await Promise.resolve();
		expect(generate).toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>clear</p>');
		expect(balloon.querySelector<HTMLElement>('.ck-ai-quick-actions__panel')!.hidden).toBe(false);
		expect(balloon.querySelector('.ck-ai-quick-actions__preview')?.textContent).toContain('clear');

		balloon.querySelector<HTMLButtonElement>('.ck-ai-quick-actions__reject')!.click();
		expect(editor.getData()).toBe('<p>unclear</p>');
		expect(editor.model.markers.has(AI_QUICK_ACTION_PREVIEW_MARKER)).toBe(false);
		await editor.destroy();
		expect(container.querySelector('.ck-ai-quick-actions')).toBeNull();
	});
});

describe('diffText', () => {
	it('creates compact insertion/deletion/equal runs', () => {
		expect(diffText('abc', 'axc')).toEqual([
			{ kind: 'equal', text: 'a' },
			{ kind: 'delete', text: 'b' },
			{ kind: 'insert', text: 'x' },
			{ kind: 'equal', text: 'c' },
		]);
	});
});
