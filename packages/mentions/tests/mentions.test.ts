// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import {
	DEFAULT_MENTION_MARKER,
	DEFAULT_MINIMUM_CHARACTERS,
	Mentions,
	MENTION_ATTRIBUTE,
	createFeedQueryFunction,
} from '../src/index.js';
import type { ItemRenderer, MentionFeed } from '../src/index.js';

describe('Mentions', () => {
	it('exports stable plugin constants', () => {
		expect(Mentions.pluginName).toBe('Mentions');
		expect(DEFAULT_MENTION_MARKER).toBe('@');
		expect(DEFAULT_MINIMUM_CHARACTERS).toBe(1);
		expect(MENTION_ATTRIBUTE).toBe('mention');
	});

	it('filters static feeds case-insensitively', async () => {
		const query = createFeedQueryFunction(['Alice', 'Bob', 'Alicia']);
		await expect(query('ali')).resolves.toEqual(['Alice', 'Alicia']);
		await expect(query('BO')).resolves.toEqual(['Bob']);
	});

	it('preserves async feed functions', async () => {
		const query = createFeedQueryFunction(async value => [`${value}-one`, `${value}-two`]);
		await expect(query('team')).resolves.toEqual(['team-one', 'team-two']);
	});

	it('row 12769 / reference-editor#13705: re-exports mention feed and item renderer extension types', async () => {
		const feed: MentionFeed = async query => [`${query}-one`];
		const renderer: ItemRenderer = item => `<span>${item}</span>`;

		await expect(createFeedQueryFunction(feed)('al')).resolves.toEqual(['al-one']);
		expect(renderer('Alice')).toBe('<span>Alice</span>');
	});
});
