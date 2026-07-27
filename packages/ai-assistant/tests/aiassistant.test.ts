// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
	ACTION_COMPLETE,
	ACTION_REWRITE,
	ACTION_TRANSLATE,
	AI_ACTIONS,
	AIAssistant,
	CustomProvider,
} from '../src/index.js';

describe('AIAssistant', () => {
	it('exports a complete built-in writing action catalog', () => {
		const ids = AI_ACTIONS.map(action => action.id);
		expect(AIAssistant.pluginName).toBe('AIAssistant');
		expect(ids).toContain(ACTION_COMPLETE.id);
		expect(ids).toContain(ACTION_REWRITE.id);
		expect(ids).toContain(ACTION_TRANSLATE.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(AI_ACTIONS.every(action => action.label && action.promptTemplate)).toBe(true);
	});

	it('wraps a custom streaming provider without dropping prompt/context/options', async () => {
		const calls: Array<{ prompt: string; context: string; maxTokens?: number }> = [];
		const provider = new CustomProvider(async function* (prompt, context, options) {
			calls.push({ prompt, context, maxTokens: options?.maxTokens });
			yield 'hello';
			yield ' world';
		});

		const chunks: string[] = [];
		for await (const chunk of provider.complete('Prompt', 'Context', { maxTokens: 7 })) {
			chunks.push(chunk);
		}

		expect(chunks.join('')).toBe('hello world');
		expect(calls).toEqual([{ prompt: 'Prompt', context: 'Context', maxTokens: 7 }]);
	});
});
