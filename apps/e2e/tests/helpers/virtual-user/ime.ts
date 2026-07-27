// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import { ensureCompositionEnded, flushEditorCommands } from '../classic-editor.js';
import { pickOne, type RandomFn } from './random.js';

const IME_COMPOSITIONS: readonly { readonly roman: string; readonly commit: string }[] = [
	{ roman: 'ni hao', commit: '你好' },
	{ roman: 'shijie', commit: '世界' },
	{ roman: 'konnichiha', commit: 'こんにちは' },
	{ roman: 'annyeong', commit: '안녕' },
	{ roman: 'ceshi', commit: '测试' },
];

export function pickRandomIME(rng: RandomFn): { roman: string; commit: string } {
	return pickOne(rng, IME_COMPOSITIONS);
}

/** Dispatch compositionstart → update → beforeinput → compositionend → insertText (no body in trace). */
export async function simulateIMEComposition(
	page: Page,
	rng: RandomFn,
	payload?: { roman: string; commit: string },
): Promise<{ roman: string; commit: string }> {
	const picked = payload ?? pickRandomIME(rng);
	await page.evaluate(
		([compositionText, finalText]) => {
			const el = document.querySelector('[data-editor-clone-editable="true"]');
			if (!el) throw new Error('No editable element found');
			el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, cancelable: true, data: '' }));
			el.dispatchEvent(
				new CompositionEvent('compositionupdate', { bubbles: true, cancelable: true, data: compositionText as string }),
			);
			el.dispatchEvent(
				new InputEvent('beforeinput', {
					bubbles: true,
					cancelable: true,
					inputType: 'insertCompositionText',
					data: compositionText as string,
				}),
			);
			el.dispatchEvent(
				new CompositionEvent('compositionend', { bubbles: true, cancelable: true, data: finalText as string }),
			);
			el.dispatchEvent(
				new InputEvent('beforeinput', {
					bubbles: true,
					cancelable: true,
					inputType: 'insertText',
					data: finalText as string,
				}),
			);
		},
		[ picked.roman, picked.commit ],
	);
	await flushEditorCommands(page);
	await ensureCompositionEnded(page);
	return picked;
}

export async function simulateIMECompositionCancel(page: Page, rng: RandomFn): Promise<void> {
	const { roman } = pickRandomIME(rng);
	await page.evaluate(romanHint => {
		const el = document.querySelector('[data-editor-clone-editable="true"]');
		if (!el) return;
		el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, cancelable: true, data: '' }));
		el.dispatchEvent(
			new CompositionEvent('compositionupdate', { bubbles: true, cancelable: true, data: romanHint as string }),
		);
	}, roman);
	await page.keyboard.press('Escape');
	await flushEditorCommands(page);
	await ensureCompositionEnded(page);
}
