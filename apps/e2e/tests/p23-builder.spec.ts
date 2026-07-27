// SPDX-License-Identifier: MIT

import { Buffer } from 'node:buffer';
import { expect, type Page, test } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

test.describe('P23 editor builder presets, sharing, and regression harness', () => {
	test('selects presets, toggles features, exports config, and reloads shared state', async ({ page }) => {
		await openBuilder(page);

		await expect(page.locator('#editor-builder-preset')).toHaveValue('minimal');
		await expect(page.getByText('Choose your editor surface')).toBeVisible();
		await expect(
			page.locator(
				'.editor-builder-config-stack > .editor-builder-preset-rail + .editor-builder-main + .editor-builder-sidebar',
			),
		).toBeVisible();
		await expect(page.locator('.editor-builder-app__preview .editor-builder-sidebar')).toHaveCount(0);
		await expect(page.locator('.editor-builder-app__preview .editor-builder-preview')).toBeVisible();
		await expect(page.getByTestId('builder-share-url')).toHaveValue(/state=/u);

		await page.locator('#editor-builder-preset').selectOption('blog');
		await expect(page.locator('#editor-builder-preset')).toHaveValue('blog');
		await expect(featureCheckbox(page, 'media-embed')).toBeChecked();
		await expect(featureCheckbox(page, 'word-count')).toBeChecked();

		await featureCheckbox(page, 'word-count').uncheck();
		await expect(featureCheckbox(page, 'word-count')).not.toBeChecked();
		await expect(page.getByText('Removed word-count')).toBeVisible();

		await page.locator('#editor-builder-search').fill('media-embed');
		await expect(page.locator('[data-editor-builder-feature-id="media-embed"]')).toBeVisible();
		const shareUrl = await page.getByTestId('builder-share-url').inputValue();
		expect(shareUrl).toContain('state=');

		const configExport = page.locator('textarea[aria-label="builder-config.json generated content"]');
		await expect(configExport).toHaveValue(/"featureIds"/u);
		await expect(configExport).toHaveValue(/"media-embed"/u);

		await page.goto(shareUrl);
		await expect(page.locator('#editor-builder-preset')).toHaveValue('blog');
		await expect(page.locator('#editor-builder-search')).toHaveValue('media-embed');
		await expect(page.getByText('Removed word-count')).toBeVisible();
		await expect(page.locator('[data-editor-builder-feature-id="media-embed"]')).toBeVisible();
	});

	test('technical-writing preset selects technical features and keeps them in shared export', async ({ page }) => {
		await openBuilder(page);
		await page.locator('#editor-builder-preset').selectOption('technical-writing');
		await expect(page.locator('#editor-builder-preset')).toHaveValue('technical-writing');
		await expect(featureCheckbox(page, 'math')).toBeChecked();
		await expect(featureCheckbox(page, 'diagram')).toBeChecked();
		await expect(featureCheckbox(page, 'code-block')).toBeChecked();

		await page.locator('#editor-builder-search').fill('math');
		await expect(page.locator('[data-editor-builder-feature-id="math"]')).toBeVisible();
		const configExport = page.locator('textarea[aria-label="builder-config.json generated content"]');
		await expect(configExport).toHaveValue(/"math"/u);
		await expect(configExport).toHaveValue(/"technical-writing"/u);

		const shareUrl = await page.getByTestId('builder-share-url').inputValue();
		await page.goto(shareUrl);
		await expect(page.locator('#editor-builder-preset')).toHaveValue('technical-writing');
		await expect(page.locator('#editor-builder-search')).toHaveValue('math');
		await expect(featureCheckbox(page, 'math')).toBeChecked();
	});

	test('feature toggles auto-select dependencies and stay searchable', async ({ page }) => {
		await openBuilder(page);
		await page.locator('#editor-builder-search').fill('image-resize');
		await featureCheckbox(page, 'image-resize').check();
		await expect(featureCheckbox(page, 'image-resize')).toBeChecked();
		await expect(featureCheckbox(page, 'image')).toBeChecked();
		await expect(page.getByText('Configuration accepted before preview.')).toBeVisible();
		const configExport = page.locator('textarea[aria-label="builder-config.json generated content"]');
		await expect(configExport).toHaveValue(/"image-resize"/u);
	});

	test('surfaces resolver errors from shared URL without a happy-path fallback', async ({ page }) => {
		const state = encodeShareState({
			presetId: 'minimal',
			featureIds: ['upload-adapter-base64', 'upload-adapter-simple'],
		});
		await page.goto(`/?state=${state}`);

		await expect(page.getByText('Configuration rejected before preview.').first()).toBeVisible();
		await expect(page.locator('.editor-builder-diagnostics .is-error')).toContainText('Cannot preview with both');
		await expect(page.getByText('Blocked by resolver.')).toBeVisible();
		await expect(page.getByText('no happy-path replacement was analyzed')).toBeVisible();
	});

	test('does not render icon-only toolbar buttons as visual blanks', async ({ page }) => {
		await openBuilder(page);
		const paragraphButton = page.locator('.ck-toolbar button[aria-label="Paragraph"]').first();
		await expect(paragraphButton).toBeVisible();
		await expect(paragraphButton.locator('svg')).toBeVisible();

		const blankToolbarButtons = await page.locator('.ck-toolbar button').evaluateAll(buttons => {
			const normalized = (value: string | null | undefined) => (value ?? '').replace(/\s+/gu, ' ').trim();
			const isVisible = (element: Element): boolean => {
				const rect = element.getBoundingClientRect();
				const style = getComputedStyle(element);
				return rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
			};
			const hasVisibleText = (button: Element): boolean =>
				[...button.childNodes].some(node => node.nodeType === Node.TEXT_NODE && normalized(node.textContent)) ||
				[...button.querySelectorAll(':scope > :not(.ck-button__label)')].some(
					child => isVisible(child) && normalized(child.textContent),
				);
			const hasGraphicSvg = (button: Element): boolean =>
				[...button.querySelectorAll('svg')].some(svg => isVisible(svg) && normalized(svg.innerHTML));

			return buttons
				.filter(button => isVisible(button) && !hasVisibleText(button) && !hasGraphicSvg(button))
				.map(button => button.getAttribute('aria-label') ?? button.textContent ?? '<unnamed>');
		});
		expect(blankToolbarButtons).toEqual([]);
	});

	test('keeps the live preview editable after preset changes', async ({ page }) => {
		await openBuilder(page);
		await page.locator('#editor-builder-preset').selectOption('blog');
		const editable = page.locator('[data-editor-clone-editable="true"]').first();
		await expect(editable).toBeVisible({ timeout: 15_000 });
		await editable.click();
		await page.keyboard.type(' Browser regression');
		await expect(editable).toContainText('Browser regression');
	});
});

async function openBuilder(page: Page): Promise<void> {
	await page.goto('/');
	await expect(page.locator('.editor-builder-title')).toHaveText('Choose your editor surface');
	await expect(page.locator('[data-editor-clone-editable="true"]').first()).toBeVisible({ timeout: 15_000 });
}

function featureCheckbox(page: Page, featureId: string) {
	return page.locator(`[data-editor-builder-feature-id="${featureId}"] input[type="checkbox"]`).first();
}

function encodeShareState(state: { readonly presetId: string; readonly featureIds: readonly string[] }): string {
	return Buffer.from(
		JSON.stringify({ featureIds: state.featureIds, presetId: state.presetId, schemaVersion: 1 }),
		'utf8',
	).toString('base64url');
}
