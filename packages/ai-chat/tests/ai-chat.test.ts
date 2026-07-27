// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import type { AiMessage, AiProvider, TextChunk } from '@editor-clone/ai-core';
import { model } from '@editor-clone/engine';
import {
	AI_CHAT_COMPONENT,
	AI_CHAT_INSERT_COMMAND,
	AI_CHAT_SEND_COMMAND,
	AI_CHAT_SHORTCUT_COMMAND,
	AiChatEditing,
	buildEditorContext,
	responseTextToSafeHtml,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

function providerFromCalls(calls: readonly string[], onPrompt?: (prompt: readonly AiMessage[]) => void): AiProvider {
	let index = 0;
	return {
		async *generate(prompt): AsyncIterable<TextChunk> {
			onPrompt?.(prompt as readonly AiMessage[]);
			const response = calls[index++] ?? '';
			for (const part of response.split('|')) yield { text: part };
		},
	};
}

async function waitForAssertion(assertion: () => void): Promise<void> {
	let lastError: unknown;
	for (let i = 0; i < 20; i++) {
		try {
			assertion();
			return;
		} catch (error) {
			lastError = error;
			await new Promise(resolve => setTimeout(resolve, 0));
		}
	}
	throw lastError;
}

function setSelection(editor: TestEditor, start: number, end: number): void {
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

describe('AiChatEditing', () => {
	it('streams multi-turn chat with a configurable system prompt and editor context', async () => {
		const prompts: readonly AiMessage[][] = [];
		const editor = await TestEditor.create({
			initialData: '<p>Hello world</p>',
			aiChat: {
				provider: providerFromCalls(['First |answer', 'Second answer'], prompt => prompts.push(prompt)),
				systemPrompt: 'Be precise.',
			},
		});

		const first = await editor.execute(AI_CHAT_SEND_COMMAND, { message: 'Improve it.' });
		expect(first).toMatchObject({ state: 'idle' });
		expect(prompts[0]![0]).toEqual({ role: 'system', content: 'Be precise.' });
		expect(prompts[0]![1]!.content).toContain('<p>Hello world</p>');
		expect(prompts[0]!.at(-1)).toMatchObject({ role: 'user', content: 'Improve it.' });

		await editor.execute(AI_CHAT_SEND_COMMAND, { message: 'Make it shorter.' });
		expect(prompts[1]!.map(message => `${message.role}:${message.content}`)).toContain('assistant:First answer');
		expect(prompts[1]!.at(-1)).toMatchObject({ role: 'user', content: 'Make it shorter.' });

		const editing = editor.plugins.get('AiChatEditing') as AiChatEditing;
		expect(editing.session.messages.map(message => message.content)).toEqual([
			'Improve it.',
			'First answer',
			'Make it shorter.',
			'Second answer',
		]);
		await editor.destroy();
	});

	it('inserts the latest assistant response at the current caret', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello </p>',
			aiChat: { provider: providerFromCalls(['assistant text']) },
		});
		await editor.execute(AI_CHAT_SEND_COMMAND, { message: 'Draft a phrase.' });
		editor.execute(AI_CHAT_INSERT_COMMAND);
		expect(editor.getData()).toBe('<p>Hello assistant text</p>');
		await editor.destroy();
	});

	it('includes selected text in the editor context window', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello selected world</p>' });
		setSelection(editor, 6, 14);
		const context = buildEditorContext(editor, { maxCharacters: 10, includeSelection: true });
		expect(context.truncated).toBe(true);
		expect(context.data.length).toBeLessThanOrEqual(10);
		expect(context.selectedText).toBe('selected');
		await editor.destroy();
	});

	it('escapes multiline assistant text before HTML insertion', () => {
		expect(responseTextToSafeHtml('<b>Safe</b>\nLine')).toBe('<p>&lt;b&gt;Safe&lt;/b&gt;</p><p>Line</p>');
	});

	it('runs a configured shortcut as a templated chat prompt', async () => {
		const prompts: readonly AiMessage[][] = [];
		const editor = await TestEditor.create({
			initialData: '<p>Hello selected world</p>',
			aiChat: {
				provider: providerFromCalls(['Shortcut response'], prompt => prompts.push(prompt)),
				shortcuts: [
					{
						id: 'translateFr',
						label: 'Translate FR',
						prompt: 'Translate "{{selection}}" from {{shortcutLabel}}. Content: {{content}}',
						options: { temperature: 0.1 },
					},
				],
			},
		});
		setSelection(editor, 6, 14);

		await editor.execute(AI_CHAT_SHORTCUT_COMMAND, { shortcutId: 'translateFr' });

		const latestUser = prompts[0]!.at(-1)!;
		expect(latestUser).toMatchObject({ role: 'user' });
		expect(latestUser.content).toContain('Translate "selected" from Translate FR.');
		expect(latestUser.content).toContain('<p>Hello selected world</p>');
		const editing = editor.plugins.get('AiChatEditing') as AiChatEditing;
		expect(editing.session.messages.map(message => message.content)).toEqual([
			latestUser.content,
			'Shortcut response',
		]);
		await editor.destroy();
	});
});

describe('AiChatUI', () => {
	it('renders a sidebar, sends messages, and wires insert controls', async () => {
		const container = document.createElement('section');
		const generate = vi.fn(async function* (): AsyncIterable<TextChunk> {
			yield { text: 'Inserted' };
			yield { text: ' text' };
		});
		const editor = await TestEditor.create({
			initialData: '<p>Hello </p>',
			aiChat: { provider: { generate }, container },
		});

		const sidebar = container.querySelector<HTMLElement>('.ck-ai-chat-sidebar')!;
		expect(sidebar).toBeTruthy();
		expect(editor.ui.componentFactory.has(AI_CHAT_COMPONENT)).toBe(true);

		const input = sidebar.querySelector<HTMLTextAreaElement>('.ck-ai-chat__input')!;
		input.value = 'Continue this.';
		sidebar
			.querySelector<HTMLFormElement>('.ck-ai-chat__form')!
			.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
		await waitForAssertion(() => expect(sidebar.textContent).toContain('Inserted text'));

		expect(generate).toHaveBeenCalled();
		expect(sidebar.textContent).toContain('Continue this.');

		sidebar.querySelector<HTMLButtonElement>('.ck-ai-chat-message__insert')!.click();
		expect(editor.getData()).toBe('<p>Hello Inserted text</p>');
		await editor.destroy();
		expect(container.querySelector('.ck-ai-chat-sidebar')).toBeNull();
	});

	it('shows shortcut buttons before the first chat message and launches the selected shortcut', async () => {
		const container = document.createElement('section');
		const generate = vi.fn(async function* (_prompt: unknown): AsyncIterable<TextChunk> {
			yield { text: 'Outline result' };
		});
		const editor = await TestEditor.create({
			initialData: '<p>Hello shortcut</p>',
			aiChat: {
				provider: { generate },
				container,
				shortcuts: [{ id: 'outlineCustom', label: 'Outline custom', prompt: 'Outline {{content}}' }],
			},
		});

		const sidebar = container.querySelector<HTMLElement>('.ck-ai-chat-sidebar')!;
		const shortcuts = sidebar.querySelector<HTMLElement>('.ck-ai-chat__shortcuts')!;
		const transcript = sidebar.querySelector<HTMLElement>('.ck-ai-chat__transcript')!;
		expect([...sidebar.children].indexOf(shortcuts)).toBeLessThan([...sidebar.children].indexOf(transcript));
		expect(shortcuts.hidden).toBe(false);
		expect(shortcuts.querySelector('.ck-ai-chat__shortcut')?.textContent).toBe('Outline custom');

		shortcuts.querySelector<HTMLButtonElement>('.ck-ai-chat__shortcut')!.click();
		await waitForAssertion(() => expect(sidebar.textContent).toContain('Outline result'));

		expect(generate).toHaveBeenCalled();
		const prompt = generate.mock.calls[0]![0] as readonly AiMessage[];
		expect(prompt.at(-1)).toMatchObject({ role: 'user', content: 'Outline <p>Hello shortcut</p>' });
		expect(shortcuts.hidden).toBe(true);
		await editor.destroy();
	});
});
