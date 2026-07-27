// SPDX-License-Identifier: MIT

import { expect, test, type Page } from '@playwright/test';
import {
	editable,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { assertModelInvariants } from './helpers/oracles.js';

test.use({
	viewport: { width: 390, height: 844 },
	isMobile: true,
	hasTouch: true,
});

type ConsoleIssue = {
	readonly type: 'console' | 'pageerror';
	readonly message: string;
};

function collectConsoleIssues(page: Page): ConsoleIssue[] {
	const issues: ConsoleIssue[] = [];
	page.on('console', message => {
		if (message.type() === 'error') issues.push({ type: 'console', message: message.text() });
	});
	page.on('pageerror', error => issues.push({ type: 'pageerror', message: error.message }));
	return issues;
}

function expectNoConsoleIssues(issues: readonly ConsoleIssue[]): void {
	expect(issues, issues.map(issue => `${issue.type}: ${issue.message}`).join('\n')).toEqual([]);
}

async function installMobileEventProbe(page: Page): Promise<void> {
	await page.evaluate(() => {
		const win = window as Window & { __editorCloneMobileProbe?: { touchstart: number; pointerdown: number } };
		win.__editorCloneMobileProbe = { touchstart: 0, pointerdown: 0 };
		const editor = (
			window as Window & {
				editor: {
					editing: {
						view: { on: (eventName: string, callback: () => void) => void };
					};
				};
			}
		).editor;
		editor.editing.view.on('touchstart', () => {
			win.__editorCloneMobileProbe!.touchstart += 1;
		});
		editor.editing.view.on('pointerdown', () => {
			win.__editorCloneMobileProbe!.pointerdown += 1;
		});
	});
}

async function readMobileProbe(page: Page): Promise<{ readonly touchstart: number; readonly pointerdown: number }> {
	return page.evaluate(() => {
		const probe = (window as Window & { __editorCloneMobileProbe?: { touchstart: number; pointerdown: number } })
			.__editorCloneMobileProbe;
		return probe ?? { touchstart: 0, pointerdown: 0 };
	});
}

test.describe('Mobile/touch and Safari-compatible editing paths', () => {
	test('touch events reach the view layer and mobile text editing stays round-trip safe', async ({ page }) => {
		const consoleIssues = collectConsoleIssues(page);
		await waitForClassicEditor(page);
		await installMobileEventProbe(page);
		await setData(page, '<p>Mobile baseline</p>');
		await setSelectionInBlock(page, 0, 'end');

		const box = await editable(page).boundingBox();
		expect(box).not.toBeNull();
		await page.touchscreen.tap(box!.x + Math.min(80, box!.width / 2), box!.y + Math.min(40, box!.height / 2));
		await page.evaluate(() => {
			const el = document.querySelector('[data-editor-clone-editable="true"]');
			if (!el) throw new Error('editable missing');
			el.dispatchEvent(new Event('touchstart', { bubbles: true, cancelable: true }));
			el.dispatchEvent(new Event('pointerdown', { bubbles: true, cancelable: true }));
		});
		await page.keyboard.insertText(' 触屏输入');
		await flushEditorCommands(page);

		const probe = await readMobileProbe(page);
		expect(probe.touchstart).toBeGreaterThan(0);
		expect(probe.pointerdown).toBeGreaterThan(0);
		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		const html = await getData(page);
		expect(html).toContain('Mobile baseline');
		expect(html).toContain('触屏输入');
		await setData(page, html);
		expect(await getData(page)).toBe(html);
		expectNoConsoleIssues(consoleIssues);
	});

	test('WebKit/Safari-style beforeinput, CJK, table and image data survive reload', async ({ page }) => {
		const consoleIssues = collectConsoleIssues(page);
		await waitForClassicEditor(page);
		await setData(
			page,
			[
				'<p>Safari baseline</p>',
				'<table><tr><td><p>表格内容</p></td><td><p>日本語</p></td></tr></table>',
				'<figure class="image"><img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" alt="Safari image"></figure>',
			].join(''),
		);
		await setSelectionInBlock(page, 0, 'end');
		await page.evaluate(() => {
			const el = document.querySelector('[data-editor-clone-editable="true"]');
			if (!el) throw new Error('editable missing');
			el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, cancelable: true, data: '' }));
			el.dispatchEvent(
				new CompositionEvent('compositionupdate', { bubbles: true, cancelable: true, data: 'zhong' }),
			);
			el.dispatchEvent(
				new InputEvent('beforeinput', {
					bubbles: true,
					cancelable: true,
					inputType: 'insertCompositionText',
					data: 'zhong',
				}),
			);
			el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, cancelable: true, data: '中' }));
			el.dispatchEvent(
				new InputEvent('beforeinput', {
					bubbles: true,
					cancelable: true,
					inputType: 'insertText',
					data: '中',
				}),
			);
		});
		await flushEditorCommands(page);

		await expectEditorHtmlIsParseable(page);
		await assertModelInvariants(page);
		const html = await getData(page);
		expect(html.match(/中/g) ?? []).toHaveLength(1);
		expect(html).toContain('表格内容');
		expect(html).toContain('日本語');
		expect(html).toContain('alt="Safari image"');
		await setData(page, html);
		expect(await getData(page)).toBe(html);
		expectNoConsoleIssues(consoleIssues);
	});
});
