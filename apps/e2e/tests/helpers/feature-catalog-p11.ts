// SPDX-License-Identifier: MIT

import { expect, type Page } from '@playwright/test';
import { setSelectionInBlock } from './classic-editor.js';
import { clickPointerCenter, setData, type EditorEffectExpectation } from './toolbar-pointer.js';

export const P11_FEATURE_ROUNDS = Number(process.env.P11_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10);

export interface P11FeatureProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
	readonly expect: EditorEffectExpectation;
}

const YOUTUBE_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
async function selectFirstMediaEmbed(page: Page): Promise<void> {
	await page.evaluate(() => {
		type Writer = {
			createRangeOn: (target: unknown) => unknown;
			setSelection: (range: unknown) => void;
		};
		const editor = (
			window as Window & {
				editor: {
					editing: { forceRender: () => void };
					model: {
						change: (fn: (writer: Writer) => void) => void;
						getRoot: (name: string) => {
							childCount: number;
							getChild: (index: number) => { name: string } | null;
						} | null;
					};
				};
			}
		).editor;
		const root = editor.model.getRoot('main');
		if (!root) throw new Error('No main root');
		for (let i = 0; i < root.childCount; i++) {
			const child = root.getChild(i);
			if (child?.name !== 'mediaEmbed') continue;
			editor.model.change(writer => writer.setSelection(writer.createRangeOn(child)));
			return;
		}
		throw new Error('No mediaEmbed found');
	});
}

export const P11_FEATURE_MATRIX: readonly P11FeatureProbe[] = [
	{
		id: 'media-embed-youtube',
		phase: 'P11',
		slice: 'S01',
		title: 'Media embed inserts a YouTube iframe widget',
		run: async page => {
			await setData(page, '<p>Intro</p>');
			await setSelectionInBlock(page, 0, 'end');
			const trigger = page.locator('button[aria-label="Media embed"]').first();
			await clickPointerCenter(page, trigger);
			await page.locator('input[aria-label="Media URL"]').fill(YOUTUBE_URL);
			await clickPointerCenter(page, page.locator('button[aria-label="Insert media embed"]'));
		},
		expect: {
			dataContains: ['media-embed', 'youtube.com/embed/dQw4w9WgXcQ', YOUTUBE_URL],
			domSelectors: [{ selector: '.media-embed iframe', count: 1 }],
		},
	},
	{
		id: 'media-embed-vimeo',
		phase: 'P11',
		slice: 'S01',
		title: 'Media embed resolves Vimeo provider URLs',
		run: async page => {
			await setData(page, '<p>Video</p>');
			await setSelectionInBlock(page, 0, 'end');
			const trigger = page.locator('button[aria-label="Media embed"]').first();
			await clickPointerCenter(page, trigger);
			await page.locator('input[aria-label="Media URL"]').fill('https://vimeo.com/123456789');
			await clickPointerCenter(page, page.locator('button[aria-label="Insert media embed"]'));
		},
		expect: {
			dataContains: ['media-embed', 'player.vimeo.com/video/123456789', 'data-provider="vimeo"'],
		},
	},

	{
		id: 'media-embed-resize-command',
		phase: 'P11',
		slice: 'S02',
		title: 'Media embed resize persists width and shows handles',
		run: async page => {
			await setData(page, '<p>Video</p>');
			await setSelectionInBlock(page, 0, 'end');
			await page.evaluate(url => {
				const editor = (
					window as Window & {
						editor: {
							execute: (command: string, payload: unknown) => void;
							editing: { forceRender: () => void };
						};
					}
				).editor;
				editor.execute('insertMediaEmbed', { url });
				editor.editing.forceRender();
			}, YOUTUBE_URL);
			await selectFirstMediaEmbed(page);
			await expect(page.locator('[data-editor-clone-media-embed-resize-handle]')).toHaveCount(4);
			await page.evaluate(() => {
				const editor = (
					window as Window & {
						editor: {
							execute: (command: string, payload: unknown) => void;
							editing: { forceRender: () => void };
						};
					}
				).editor;
				editor.execute('resizeMediaEmbed', { width: '420px' });
				editor.editing.forceRender();
			});
		},
		expect: {
			dataContains: ['style="width:420px"', YOUTUBE_URL],
			domAttributes: [{ selector: '.media-embed', attribute: 'style', value: /width:\s*420px/ }],
		},
	},
	{
		id: 'media-embed-style-command',
		phase: 'P11',
		slice: 'S03',
		title: 'Media embed style persists a selected display preset',
		run: async page => {
			await setData(page, '<p>Video</p>');
			await setSelectionInBlock(page, 0, 'end');
			await page.evaluate(url => {
				const editor = (
					window as Window & {
						editor: {
							execute: (command: string, payload: unknown) => void;
							editing: { forceRender: () => void };
						};
					}
				).editor;
				editor.execute('insertMediaEmbed', { url });
				editor.editing.forceRender();
			}, YOUTUBE_URL);
			await selectFirstMediaEmbed(page);
			await page.evaluate(() => {
				const editor = (
					window as Window & {
						editor: {
							execute: (command: string, payload: unknown) => void;
							editing: { forceRender: () => void };
						};
					}
				).editor;
				editor.execute('mediaEmbedStyle', { value: 'side' });
				editor.editing.forceRender();
			});
		},
		expect: {
			dataContains: ['media-embed-style-side', YOUTUBE_URL],
			domAttributes: [{ selector: '.media-embed', attribute: 'class', value: /media-embed-style-side/ }],
		},
	},
];
