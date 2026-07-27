// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import type { AiMessage, AiProvider, TextChunk } from '@editor-clone/ai-core';
import { model } from '@editor-clone/engine';
import { TrackChangesEditing } from '@editor-clone/track-changes';
import {
	AI_TRANSLATE_ACCEPT_COMMAND,
	AI_TRANSLATE_REJECT_COMMAND,
	AI_TRANSLATE_RUN_COMMAND,
	buildAiTranslatePrompt,
	parseAiTranslateResponse,
	preserveTranslationWhitespace,
} from '../src/index.js';
import type { AiTranslateSessionSnapshot } from '../src/index.js';
import { TestEditor } from './_helpers.js';

function providerFromTranslations(
	translations: Record<string, string>,
	onPrompt?: (prompt: readonly AiMessage[]) => void,
): AiProvider {
	return {
		async *generate(prompt): AsyncIterable<TextChunk> {
			onPrompt?.(prompt as readonly AiMessage[]);
			yield {
				text: JSON.stringify({
					translations: Object.entries(translations).map(([id, translatedText]) => ({ id, translatedText })),
				}),
			};
		},
	};
}

function paragraphTexts(editor: TestEditor): string[] {
	const root = editor.model.getRoot('main')!;
	const texts: string[] = [];
	for (const child of root.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		let text = '';
		for (const item of model.Range.createIn(child).getWalker()) {
			if (item.type === 'text') text += item.item.data;
		}
		texts.push(text);
	}
	return texts;
}

describe('AiTranslateEditing', () => {
	it('translates the whole document as track-changes previews while preserving block structure', async () => {
		const prompts: readonly AiMessage[][] = [];
		const onChange = vi.fn();
		const editor = await TestEditor.create({
			initialData: '<p>Hello world.</p><p>Good night.</p>',
			aiTranslate: {
				provider: providerFromTranslations(
					{
						'ai-translate-segment-1': 'Bonjour le monde.',
						'ai-translate-segment-2': 'Bonne nuit.',
					},
					onPrompt => prompts.push(onPrompt),
				),
				targetLanguage: 'French',
				onChange,
			},
		});

		const snapshot = (await editor.execute(AI_TRANSLATE_RUN_COMMAND)) as AiTranslateSessionSnapshot;

		expect(prompts[0]![0]).toMatchObject({ role: 'system' });
		expect(prompts[0]![1]!.content).toContain('Target language: French.');
		expect(prompts[0]![1]!.content).toContain('<p>Hello world.</p><p>Good night.</p>');
		expect(prompts[0]![1]!.content).toContain('{"id":"ai-translate-segment-1","text":"Hello world."}');
		expect(prompts[0]![1]!.content).not.toContain('range');
		expect(prompts[0]![1]!.content).not.toContain('attributes');
		expect(snapshot).toMatchObject({ state: 'done', targetLanguage: 'French', scope: 'document' });
		expect(snapshot.segments).toHaveLength(2);
		expect(snapshot.segments[0]).toMatchObject({ status: 'pending', translatedText: 'Bonjour le monde.' });
		expect(snapshot.segments[0]!.suggestionIds).toHaveLength(2);
		expect(editor.getData()).toContain('<suggestion-start');
		expect(paragraphTexts(editor)).toEqual(['Bonjour le monde.Hello world.', 'Bonne nuit.Good night.']);
		expect(
			(editor.plugins.get('TrackChangesEditing') as TrackChangesEditing).repository.pendingSuggestions,
		).toHaveLength(4);
		expect(onChange).toHaveBeenCalled();
		await editor.destroy();
	});

	it('accepts translated previews by keeping translated text and removing originals', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello world.</p><p>Good night.</p>',
			aiTranslate: {
				provider: providerFromTranslations({
					'ai-translate-segment-1': 'Bonjour le monde.',
					'ai-translate-segment-2': 'Bonne nuit.',
				}),
			},
		});
		await editor.execute(AI_TRANSLATE_RUN_COMMAND, { targetLanguage: 'French' });

		const accepted = editor.execute(AI_TRANSLATE_ACCEPT_COMMAND) as AiTranslateSessionSnapshot;

		expect(accepted.segments.map(segment => segment.status)).toEqual(['accepted', 'accepted']);
		expect(paragraphTexts(editor)).toEqual(['Bonjour le monde.', 'Bonne nuit.']);
		expect(editor.getData()).not.toContain('<suggestion-start');
		await editor.destroy();
	});

	it('translates only the current non-collapsed selection by default', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello world.</p><p>Good night.</p>',
			aiTranslate: { provider: providerFromTranslations({ 'ai-translate-segment-1': 'monde' }) },
		});
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				new model.Range(
					model.Position.fromParentAndOffset(paragraph, 6),
					model.Position.fromParentAndOffset(paragraph, 11),
				),
			);
		});

		const snapshot = (await editor.execute(AI_TRANSLATE_RUN_COMMAND, {
			targetLanguage: 'French',
		})) as AiTranslateSessionSnapshot;
		editor.execute(AI_TRANSLATE_ACCEPT_COMMAND, { segmentId: snapshot.segments[0]!.id });

		expect(snapshot).toMatchObject({ scope: 'selection' });
		expect(snapshot.segments).toHaveLength(1);
		expect(paragraphTexts(editor)).toEqual(['Hello monde.', 'Good night.']);
		await editor.destroy();
	});

	it('rejects translated previews by restoring the original text', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello world.</p>',
			aiTranslate: { provider: providerFromTranslations({ 'ai-translate-segment-1': 'Bonjour le monde.' }) },
		});
		const snapshot = (await editor.execute(AI_TRANSLATE_RUN_COMMAND, {
			targetLanguage: 'French',
		})) as AiTranslateSessionSnapshot;

		const rejected = editor.execute(AI_TRANSLATE_REJECT_COMMAND, {
			segmentId: snapshot.segments[0]!.id,
		}) as AiTranslateSessionSnapshot;

		expect(rejected.segments[0]).toMatchObject({ status: 'rejected' });
		expect(paragraphTexts(editor)).toEqual(['Hello world.']);
		expect(editor.getData()).not.toContain('<suggestion-start');
		await editor.destroy();
	});

	it('marks missing or unchanged translations as skipped without creating suggestions', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Hello world.</p><p>Good night.</p>',
			aiTranslate: { provider: providerFromTranslations({ 'ai-translate-segment-1': 'Hello world.' }) },
		});

		const snapshot = (await editor.execute(AI_TRANSLATE_RUN_COMMAND, {
			targetLanguage: 'English',
		})) as AiTranslateSessionSnapshot;

		expect(snapshot.segments).toEqual([
			expect.objectContaining({
				id: 'ai-translate-segment-1',
				status: 'skipped',
				reason: 'translation unchanged',
			}),
			expect.objectContaining({
				id: 'ai-translate-segment-2',
				status: 'skipped',
				reason: 'translation not returned',
			}),
		]);
		expect(editor.getData()).toBe('<p>Hello world.</p><p>Good night.</p>');
		await editor.destroy();
	});
});

describe('AI translate utilities', () => {
	it('parses fenced JSON responses and normalizes translation aliases', () => {
		expect(
			parseAiTranslateResponse(
				'```json\n{"segments":[{"segmentId":"s1","translation":"Bonjour"},{"id":"s2","replacement":"Monde"}]}\n```',
			),
		).toEqual([
			{ id: 's1', translatedText: 'Bonjour' },
			{ id: 's2', translatedText: 'Monde' },
		]);
	});

	it('builds a provider-neutral JSON-only translate prompt and preserves boundary whitespace', async () => {
		const editor = await TestEditor.create({ initialData: '<p>Hello</p>' });
		const prompt = buildAiTranslatePrompt({
			editor,
			data: editor.getData(),
			targetLanguage: 'Spanish',
			segments: [{ id: 's1', text: ' Hello ' }],
		});
		expect(prompt[0]).toMatchObject({ role: 'system' });
		expect(prompt[1]!.content).toContain('Target language: Spanish.');
		expect(prompt[1]!.content).toContain('{"id":"s1","text":" Hello "}');
		expect(preserveTranslationWhitespace(' Hello ', 'Hola')).toBe(' Hola ');
		await editor.destroy();
	});
});
