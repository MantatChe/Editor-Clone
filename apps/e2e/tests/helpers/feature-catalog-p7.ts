// SPDX-License-Identifier: MIT

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import { pasteHtml, pastePlainText, selectBlockRange, setSelectionInBlock } from './classic-editor.js';
import { setData, type EditorEffectExpectation } from './toolbar-pointer.js';

export const P7_FEATURE_ROUNDS = Number(process.env.P7_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10);

const FIXTURE_ROOT = resolve(import.meta.dirname, '../../../../tests/fixtures');

export interface P7FeatureProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	readonly run: (page: Page) => Promise<void>;
	readonly expect: EditorEffectExpectation;
}

function readFixture(...parts: string[]): string {
	return readFileSync(resolve(FIXTURE_ROOT, ...parts), 'utf8').trim();
}

async function dropHtml(page: Page, html: string): Promise<void> {
	await page.evaluate(htmlContent => {
		const editor = (
			window as Window & {
				editor: {
					ui: { view: { editableView: { element: HTMLElement } } };
					editing: { forceRender: () => void };
				};
			}
		).editor;
		const editableEl = editor.ui.view.editableView.element;
		const selection = window.getSelection();
		const anchorNode = selection?.anchorNode ?? null;
		const hasEditableSelection =
			!!anchorNode &&
			(anchorNode === editableEl ||
				(anchorNode instanceof Element && editableEl.contains(anchorNode)) ||
				(anchorNode.parentElement !== null && editableEl.contains(anchorNode.parentElement)));
		if (document.activeElement !== editableEl && !hasEditableSelection) editableEl.focus();
		const transfer = new DataTransfer();
		transfer.setData('text/html', htmlContent);
		transfer.setData('text/plain', htmlContent.replace(/<[^>]+>/g, ''));
		editableEl.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
		editor.editing.forceRender();
	}, html);
}

export const P7_FEATURE_MATRIX: readonly P7FeatureProbe[] = [
	{
		id: 'html-paste',
		phase: 'P7',
		slice: 'S01',
		title: 'HTML paste preserves inline formatting',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await pasteHtml(page, readFixture('html-paste', 'basic-inline', 'input.html'));
		},
		expect: {
			dataContains: ['<strong>bold</strong>'],
		},
	},
	{
		id: 'html-paste-replaces-selected-range',
		phase: 'P7',
		slice: 'S01',
		title: 'HTML paste replaces the selected text range without appending stale text',
		run: async page => {
			await setData(page, '<p>Before target after</p>');
			await selectBlockRange(page, 0, 7, 13);
			await pasteHtml(page, '<p><strong>replacement</strong></p>');
		},
		expect: {
			dataContains: ['Before <strong>replacement</strong> after'],
			dataExcludes: ['target'],
			domTextContains: ['Before replacement after'],
		},
	},
	{
		id: 'paste-from-office',
		phase: 'P7',
		slice: 'S02',
		title: 'Word HTML paste normalizes decimal list markup',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await pasteHtml(page, readFixture('word', 'lists', 'mso-list-decimal', 'input.html'));
		},
		expect: {
			domSelectors: [{ selector: 'ol', count: 1 }],
			dataContains: ['<ol'],
		},
	},
	{
		id: 'paste-from-gdocs',
		phase: 'P7',
		slice: 'S03',
		title: 'Google Docs HTML paste normalizes bulleted lists',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await pasteHtml(page, readFixture('gdocs', 'lists', 'bulleted', 'input.html'));
		},
		expect: {
			domSelectors: [{ selector: 'ul', count: 1 }],
			dataContains: ['<ul'],
		},
	},
	{
		id: 'dragdrop-external-html',
		phase: 'P7',
		slice: 'S04',
		title: 'External HTML drop runs through the same import pipeline as paste',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await dropHtml(page, readFixture('dragdrop', 'external-html', 'basic-inline', 'input.html'));
		},
		expect: {
			dataContains: ['Drop <strong>bold</strong> text'],
			domTextContains: ['Drop bold text'],
		},
	},
	{
		id: 'paste-markdown',
		phase: 'P7',
		slice: 'S05',
		title: 'Markdown-shaped plain text paste converts to bold HTML',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await pastePlainText(page, '**bold** text');
		},
		expect: {
			dataContains: ['<strong>bold</strong>'],
		},
	},
	{
		id: 'paste-markdown-fenced-code',
		phase: 'P7',
		slice: 'S05',
		title: 'Markdown fenced code paste creates a syntax-marked code block',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await pastePlainText(page, readFixture('markdown-paste', 'fenced-code', 'input.md'));
		},
		expect: {
			dataContains: ['<pre><code class="language-javascript">', 'const value = 1;'],
			domSelectors: [{ selector: 'pre.editor-code-block.language-javascript', count: 1 }],
			domTextContains: ['const value = 1;'],
		},
	},
	{
		id: 'paste-markdown-gfm-task',
		phase: 'P7',
		slice: 'S05',
		title: 'Markdown GFM task paste creates a to-do list item',
		run: async page => {
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 0);
			await pastePlainText(page, readFixture('markdown-paste', 'gfm-tasks', 'input.md'));
		},
		expect: {
			dataContains: ['class="todo-list"', 'type="checkbox"', 'Open task'],
			domSelectors: [{ selector: 'ul.todo-list input[type="checkbox"]', count: 1 }],
			domTextContains: ['Open task'],
		},
	},
];
