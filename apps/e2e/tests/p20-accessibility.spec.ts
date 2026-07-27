// SPDX-License-Identifier: MIT

import { expect, test, type Page } from '@playwright/test';
import {
	CLASSIC_DEMO,
	editable,
	flushEditorCommands,
	getData,
	selectBlockRange,
	selectModelElement,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';

const P20_A11Y_DEMO = `${CLASSIC_DEMO}?probes=1`;

async function boot(page: Page, url = P20_A11Y_DEMO): Promise<void> {
	await waitForClassicEditor(page, url);
}

function floatingToolbar(page: Page) {
	return page.locator('[data-editor-clone-floating-toolbar="true"]');
}

function blockToolbar(page: Page) {
	return page.locator('[data-editor-clone-block-toolbar="true"]');
}

function contextualToolbar(page: Page) {
	return page.locator('[data-editor-clone-contextual-toolbar="true"]');
}

function commandPalette(page: Page) {
	return page.locator('[data-editor-clone-command-palette="true"]');
}

async function auditVisibleEditorChrome(page: Page): Promise<string[]> {
	return page.evaluate(() => {
		const root = document.querySelector('[data-editor-clone-editor-ui="true"]') ?? document.body;
		const issues: string[] = [];
		const controlSelector = [
			'button',
			'input',
			'select',
			'textarea',
			'a[href]',
			'[role="button"]',
			'[role="combobox"]',
			'[role="menuitem"]',
			'[role="option"]',
			'[tabindex]',
		].join(',');
		const toolbarFocusableSelector = [
			'button',
			'input',
			'select',
			'textarea',
			'a[href]',
			'[role="button"]',
			'[tabindex]',
		].join(',');

		function isHidden(element: Element): boolean {
			if (element.closest('[hidden], [aria-hidden="true"]')) return true;
			let current = element instanceof HTMLElement ? element : null;
			while (current) {
				const style = getComputedStyle(current);
				if (style.display === 'none' || style.visibility === 'hidden') return true;
				current = current.parentElement;
			}
			return false;
		}

		function visibleText(element: Element): string {
			let out = '';
			for (const node of element.childNodes) {
				if (node.nodeType === Node.TEXT_NODE) {
					out += node.textContent ?? '';
					continue;
				}
				if (!(node instanceof Element)) continue;
				if (node.getAttribute('aria-hidden') === 'true') continue;
				if (node instanceof HTMLElement) {
					const style = getComputedStyle(node);
					if (style.display === 'none' || style.visibility === 'hidden') continue;
				}
				out += visibleText(node);
			}
			return out.trim();
		}

		function nameOf(element: Element): string {
			const aria = element.getAttribute('aria-label')?.trim();
			if (aria) return aria;
			const labelledby = element.getAttribute('aria-labelledby')?.trim();
			if (labelledby) {
				const text = labelledby
					.split(/\s+/)
					.map(id => document.getElementById(id)?.textContent?.trim() ?? '')
					.filter(Boolean)
					.join(' ')
					.trim();
				if (text) return text;
			}
			if (
				(element instanceof HTMLInputElement ||
					element instanceof HTMLSelectElement ||
					element instanceof HTMLTextAreaElement) &&
				element.id
			) {
				const label = document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(element.id)}"]`);
				const text = label?.textContent?.trim();
				if (text) return text;
			}
			const title = element.getAttribute('title')?.trim();
			if (title) return title;
			return visibleText(element);
		}

		function describe(element: Element): string {
			const attrs = [
				'data-editor-clone-command-palette-action',
				'data-editor-clone-block-toolbar-action',
				'data-editor-clone-floating-toolbar',
				'data-editor-clone-contextual-toolbar',
				'data-editor-clone-editor-ui',
				'aria-label',
				'role',
			];
			const attr = attrs.find(name => element.hasAttribute(name));
			return `${element.tagName.toLowerCase()}${attr ? `[${attr}="${element.getAttribute(attr) ?? ''}"]` : ''}`;
		}

		for (const control of root.querySelectorAll<HTMLElement>(controlSelector)) {
			if (isHidden(control)) continue;
			if (control instanceof HTMLInputElement && control.type === 'hidden') continue;
			if (!nameOf(control)) issues.push(`missing-name:${describe(control)}`);
		}

		for (const dialog of root.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')) {
			if (!isHidden(dialog) && !nameOf(dialog)) issues.push(`missing-dialog-name:${describe(dialog)}`);
		}

		for (const toolbar of root.querySelectorAll<HTMLElement>('[role="toolbar"]')) {
			if (isHidden(toolbar)) continue;
			if (!nameOf(toolbar)) issues.push(`missing-toolbar-name:${describe(toolbar)}`);
			if (!toolbar.hasAttribute('aria-orientation'))
				issues.push(`missing-toolbar-orientation:${describe(toolbar)}`);
			const controls = [...toolbar.querySelectorAll<HTMLElement>(toolbarFocusableSelector)].filter(control => {
				if (isHidden(control)) return false;
				if (control instanceof HTMLButtonElement || control instanceof HTMLInputElement)
					return !control.disabled;
				if (control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement)
					return !control.disabled;
				return control.getAttribute('aria-disabled') !== 'true';
			});
			if (controls.length > 1) {
				const active = controls.filter(control => control.getAttribute('tabindex') === '0');
				if (active.length !== 1) issues.push(`bad-roving-active-count:${describe(toolbar)}:${active.length}`);
				for (const control of controls) {
					if (!['0', '-1'].includes(control.getAttribute('tabindex') ?? '')) {
						issues.push(`missing-roving-tabindex:${describe(control)}`);
					}
				}
			}
		}

		return issues;
	});
}

async function expectCleanChromeAudit(page: Page): Promise<void> {
	await expect.poll(() => auditVisibleEditorChrome(page), { timeout: 10_000 }).toEqual([]);
}

test.describe('P20-S06 accessibility and keyboard matrix', () => {
	test('visible P0-P20 chrome exposes names and toolbar roving state', async ({ page }) => {
		await boot(page);
		await expectCleanChromeAudit(page);

		await setData(page, '<p>abcdef</p><p>After</p>');
		await selectBlockRange(page, 0, 1, 5);
		await expect(floatingToolbar(page)).toBeVisible();
		await expectCleanChromeAudit(page);

		await setSelectionInBlock(page, 1, 0);
		await expect(blockToolbar(page)).toBeVisible();
		await expectCleanChromeAudit(page);

		await setData(page, '<figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>');
		await selectModelElement(page, 0);
		await flushEditorCommands(page);
		await expect(contextualToolbar(page)).toBeVisible();
		await expectCleanChromeAudit(page);

		await page.keyboard.press('Control+K');
		await expect(commandPalette(page)).toBeVisible();
		await expectCleanChromeAudit(page);
	});

	test('keyboard-only routes reach and exit P20 command surfaces', async ({ page }) => {
		await boot(page);

		await setData(page, '<p>abcdef</p><p>After</p>');
		await selectBlockRange(page, 0, 1, 5);
		const bubble = floatingToolbar(page);
		await expect(bubble).toBeVisible();
		await page.keyboard.press('Alt+F10');
		await expect(bubble.locator('button[aria-label="Bold"]')).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(bubble.locator('button[aria-label="Italic"]')).toBeFocused();
		await page.keyboard.press('End');
		await expect(bubble.locator('button[aria-label="Link"]')).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(bubble).toBeHidden();
		await expect(editable(page)).toBeFocused();

		await setSelectionInBlock(page, 1, 0);
		const rail = blockToolbar(page);
		await expect(rail).toBeVisible();
		await page.keyboard.press('Alt+F9');
		await expect(rail.locator('select[aria-label="Block type"]')).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(rail.locator('button[aria-label="Select block"]')).toBeFocused();
		await page.keyboard.press('End');
		await expect(rail.locator('button[aria-label="Copy link to block"]')).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(rail).toBeHidden();
		await expect(editable(page)).toBeFocused();

		await setData(page, '<figure class="image"><img src="/a.png" alt="A"></figure><p>After</p>');
		await selectModelElement(page, 0);
		await flushEditorCommands(page);
		const local = contextualToolbar(page);
		await expect(local).toBeVisible();
		await page.keyboard.press('Alt+F8');
		await expect(local.locator('button[aria-label="Image caption"]')).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(local.locator('button[aria-label="Image alt text"]')).toBeFocused();
		await page.keyboard.press('ArrowRight');
		await expect(local.locator('select[aria-label="Image style"]')).toBeFocused();
		await page.keyboard.press('Escape');
		await expect(local).toBeHidden();

		await editable(page).focus();
		await page.keyboard.press('Control+K');
		const palette = commandPalette(page);
		await expect(palette).toBeVisible();
		const input = palette.locator('input[data-editor-clone-command-palette-input="true"]');
		await expect(input).toBeFocused();
		await input.fill('select all');
		await expect(palette).toHaveAttribute('data-editor-clone-command-palette-active', 'command:selectAll');
		await page.keyboard.press('ArrowDown');
		await expect(palette).toHaveAttribute('data-editor-clone-command-palette-active', /.+/);
		await page.keyboard.press('Enter');
		await flushEditorCommands(page);
		await expect(palette).toBeHidden();
		await expect(editable(page)).toBeFocused();
	});

	test('translated RTL chrome keeps the accessibility contract', async ({ page }) => {
		await boot(page, `${P20_A11Y_DEMO}&uiLanguage=zh-CN&uiDir=rtl&contentLanguage=en&contentDir=ltr`);
		await setData(page, '<p>abcdef</p>');
		await selectBlockRange(page, 0, 1, 5);
		await expect(floatingToolbar(page)).toBeVisible();
		await expect(page.locator('[role="toolbar"][aria-label="浮动内联工具栏"]')).toBeVisible();
		await expectCleanChromeAudit(page);

		await page.keyboard.press('Alt+F10');
		await expect(floatingToolbar(page).locator('button[aria-label="加粗"]')).toBeFocused();
		await page.keyboard.press('Escape');
		await expect.poll(() => getData(page)).toBe('<p>abcdef</p>');
	});
});
