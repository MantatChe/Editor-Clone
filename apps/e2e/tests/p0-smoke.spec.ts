// SPDX-License-Identifier: MIT

import { test, expect } from '@playwright/test';

const CLASSIC_DEMO = '/slices/P0-S12/index.html';
const MERGE_DEMO = '/slices/P0-S12/two-state-merge.html';

async function waitForClassicEditor(page: import('@playwright/test').Page, demoUrl = CLASSIC_DEMO) {
	const failures: string[] = [];
	for (let attempt = 1; attempt <= 3; attempt++) {
		try {
			await page.goto(demoUrl, { waitUntil: 'domcontentloaded', timeout: 15_000 });
			await page.waitForFunction(
				() => {
					const editor = (window as Window & { editor?: unknown }).editor;
					return (
						document.readyState === 'complete' &&
						!!document.querySelector('[data-editor-clone-editable="true"]') &&
						!!editor &&
						typeof (editor as { setData?: unknown }).setData === 'function'
					);
				},
				undefined,
				{ timeout: 15_000 },
			);
			await page.waitForTimeout(100);
			await page.evaluate(async () => {
				const waitForAnimationFrameOrTimer = async () => {
					await new Promise<void>(resolve => {
						let settled = false;
						const done = () => {
							if (settled) return;
							settled = true;
							resolve();
						};
						requestAnimationFrame(done);
						setTimeout(done, 50);
					});
				};
				const editor = (window as Window & { editor?: { editing?: { forceRender?: () => void } } }).editor;
				editor?.editing?.forceRender?.();
				await new Promise<void>(resolve => queueMicrotask(resolve));
				await waitForAnimationFrameOrTimer();
				editor?.editing?.forceRender?.();
			});
			return;
		} catch (error) {
			failures.push(`attempt ${attempt}: ${String((error as { message?: unknown })?.message ?? error)}`);
			if (page.isClosed() || attempt >= 3) {
				throw new Error(`ClassicEditor did not boot at ${demoUrl}.\n${failures.join('\n')}`);
			}
			await page.goto('about:blank', { waitUntil: 'domcontentloaded', timeout: 5_000 }).catch(() => undefined);
			await page.waitForTimeout(250 * attempt);
		}
	}
}

/** Deterministic empty document before keyboard-driven smoke steps. */
async function resetEmptyEditor(page: import('@playwright/test').Page) {
	await page.evaluate(() => {
		const editor = (
			window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
		).editor;
		editor.setData('<p></p>');
		editor.editing.forceRender();
	});
	// Force DOM caret inside the paragraph so contenteditable typing appends inside <p> not after it.
	await page.evaluate(() => {
		const p = document.querySelector(
			'[data-editor-clone-editable] p, [data-editor-clone-editable] .editor-paragraph, [data-editor-clone-editable] [data-editor-clone-filler]',
		);
		if (!p) return;
		const range = document.createRange();
		range.selectNodeContents(p.closest('p') ?? p);
		range.collapse(false);
		const sel = window.getSelection();
		sel?.removeAllRanges();
		sel?.addRange(range);
	});
}

function toolbarButton(page: import('@playwright/test').Page, label: string) {
	return page.getByRole('toolbar', { name: 'Editor toolbar' }).getByLabel(label, { exact: true });
}

async function clickToolbarDialogApply(page: import('@playwright/test').Page, label: string): Promise<void> {
	// Scope to the open balloon panel — never a hidden duplicate Apply in a closed panel.
	const control = page.locator(
		`.ck-editor > .ck-toolbar .ck-link-dialog__panel:not([hidden]) button[aria-label="${label}"], .ck-bookmark-dialog__panel:not([hidden]) button[aria-label="${label}"]`,
	);
	await expect(control).toHaveCount(1);
	await control.click();
}

async function waitForModelSelection(
	page: import('@playwright/test').Page,
	expected: { parent: string; offset: number },
) {
	await expect
		.poll(async () =>
			page.evaluate(() => {
				const editor = (
					window as Window & {
						editor: {
							model: {
								selection: {
									getFirstPosition: () => { parent: { name: string }; offset: number } | null;
								};
							};
						};
					}
				).editor;
				const position = editor.model.selection.getFirstPosition();
				return position ? { parent: position.parent.name, offset: position.offset } : null;
			}),
		)
		.toEqual(expected);
}

test.describe('P0-S12 browser smoke gate', () => {
	test('ClassicEditor mounts a contenteditable into the DOM', async ({ page }) => {
		await waitForClassicEditor(page);

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable).toHaveCount(1);
		await expect(editable).toHaveAttribute('contenteditable', 'true');

		const isConnected = await editable.evaluate(el => el.isConnected);
		expect(isConnected).toBe(true);
	});

	test('Toolbar buttons stay compact', async ({ page }) => {
		await waitForClassicEditor(page);

		const metrics = await page.evaluate(() => {
			const toolbar = document.querySelector('.ck-toolbar');
			const toolbarRect = toolbar?.getBoundingClientRect();
			const buttons = [...document.querySelectorAll<HTMLElement>('.ck-toolbar .ck-button')].map(el => {
				const rect = el.getBoundingClientRect();
				return {
					label: el.getAttribute('aria-label') ?? el.textContent?.trim() ?? '',
					width: rect.width,
					height: rect.height,
				};
			});
			return {
				toolbarHeight: toolbarRect?.height ?? 0,
				buttons,
			};
		});

		expect(metrics.toolbarHeight).toBeGreaterThan(0);
		expect(metrics.toolbarHeight).toBeLessThanOrEqual(96);
		expect(metrics.buttons.length).toBeGreaterThanOrEqual(7);
		for (const button of metrics.buttons) {
			expect.soft(button.height, `${button.label} height`).toBeLessThanOrEqual(40);
			expect.soft(button.width, `${button.label} width`).toBeLessThanOrEqual(120);
		}
	});

	test('Typing characters appears in the editable and in editor.getData()', async ({ page }) => {
		await waitForClassicEditor(page);
		await resetEmptyEditor(page);

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();
		await page.keyboard.type('hello');

		await expect(editable).toHaveText('hello');
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('hello');
	});

	test('Enter splits the paragraph and typing continues in the new line', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>abc</p>');
			editor.editing.forceRender();
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();
		await page.keyboard.press('End');
		await page.keyboard.press('Enter');
		await page.keyboard.type('def');

		await expect(editable.locator('p')).toHaveCount(2);
		await expect(editable.locator('p').nth(0)).toHaveText('abc');
		await expect(editable.locator('p').nth(1)).toHaveText('def');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p>abc</p><p>def</p>');
	});

	test('Code block dropdown converts a paragraph and preserves newline/indent typing', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>if (ok) { return "x"; }</p>');
			editor.editing.forceRender();
		});

		await page.locator('select[aria-label="Code block language"]').selectOption('javascript');

		const editable = page.locator('[data-editor-clone-editable="true"]');
		const pre = editable.locator('pre');
		await expect(pre).toHaveText('if (ok) { return "x"; }');
		await expect(pre).toHaveAttribute('data-language', 'javascript');
		await expect(pre).toHaveCSS('background-color', 'rgb(15, 23, 42)');
		await expect(pre).toHaveCSS('color', 'rgb(214, 222, 235)');
		await expect(pre).toHaveCSS('border-radius', '6px');
		const syntaxHighlight = await page.evaluate(() => {
			type Registry = {
				keys?: () => IterableIterator<string>;
				get: (name: string) => { size?: number } | undefined;
			};
			const css = CSS as unknown as { highlights?: Registry };
			const registry = css.highlights;
			const names = registry?.keys ? Array.from(registry.keys()) : [];
			const rangeCount = (suffix: string) =>
				names
					.filter(name => name.startsWith('editor-code-') && name.endsWith(suffix))
					.reduce((total, name) => total + (registry?.get(name)?.size ?? 0), 0);
			return {
				mode: document
					.querySelector('[data-editor-clone-editable="true"]')
					?.getAttribute('data-code-syntax-highlighting'),
				domStillPlainText: Array.from(
					document.querySelector('[data-editor-clone-editable="true"] pre')?.childNodes ?? [],
				).every(node => node.nodeType === Node.TEXT_NODE),
				keywordRanges: rangeCount('-keyword'),
				stringRanges: rangeCount('-string'),
			};
		});
		expect(syntaxHighlight).toMatchObject({
			mode: 'custom-highlight',
			domStillPlainText: true,
			stringRanges: 1,
		});
		expect(syntaxHighlight.keywordRanges).toBeGreaterThanOrEqual(2);

		await pre.click();
		await page.keyboard.press('End');
		await page.keyboard.press('Enter');
		await page.keyboard.press('Tab');
		await page.keyboard.type('return 1;');

		await expect(pre).toHaveText('if (ok) { return "x"; }\n    return 1;');
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<pre><code class="language-javascript">if (ok) { return "x"; }\n    return 1;</code></pre>');
	});

	test('Alignment dropdown applies text-align to the selected block', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>Align me</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(p, 'end'));
			});
		});

		await page.locator('select[aria-label="Alignment"]').selectOption('center');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p style="text-align:center">Align me</p>');
		await expect(page.locator('[data-editor-clone-editable="true"] p')).toHaveCSS('text-align', 'center');
	});

	test('Indent and outdent buttons update block margin-left', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>Indent me</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(p, 'end'));
			});
		});

		await toolbarButton(page, 'Increase indent').click();
		await expect(page.locator('[data-editor-clone-editable="true"] p')).toHaveCSS('margin-left', '40px');
		let data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p style="margin-left:40px">Indent me</p>');

		await toolbarButton(page, 'Decrease indent').click();
		await expect(page.locator('[data-editor-clone-editable="true"] p')).toHaveCSS('margin-left', '0px');
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe('<p>Indent me</p>');
	});

	test('Line height dropdown applies and removes block line-height', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>Line me</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(p, 'end'));
			});
		});

		await page.locator('select[aria-label="Line height"]').selectOption('1.5');
		let state = await page.evaluate(() => {
			const p = document.querySelector('[data-editor-clone-editable="true"] p');
			return {
				data: (window as Window & { editor: { getData: () => string } }).editor.getData(),
				style: p?.getAttribute('style') ?? null,
			};
		});
		expect(state).toEqual({
			data: '<p style="line-height:1.5">Line me</p>',
			style: 'line-height:1.5',
		});

		await page.locator('select[aria-label="Line height"]').selectOption('default');
		state = await page.evaluate(() => {
			const p = document.querySelector('[data-editor-clone-editable="true"] p');
			return {
				data: (window as Window & { editor: { getData: () => string } }).editor.getData(),
				style: p?.getAttribute('style') ?? null,
			};
		});
		expect(state).toEqual({
			data: '<p>Line me</p>',
			style: null,
		});
	});

	test('Style dropdown applies and removes configured named block classes', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>Style me</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(p, 'end'));
			});
		});

		await page.locator('select[aria-label="Style"]').selectOption('lead');
		let state = await page.evaluate(() => {
			const p = document.querySelector('[data-editor-clone-editable="true"] p');
			return {
				data: (window as Window & { editor: { getData: () => string } }).editor.getData(),
				className: p?.getAttribute('class') ?? null,
			};
		});
		expect(state.data).toBe('<p class="editor-style-lead">Style me</p>');
		expect(state.className).toContain('editor-style-lead');

		await page.locator('select[aria-label="Style"]').selectOption('default');
		state = await page.evaluate(() => {
			const p = document.querySelector('[data-editor-clone-editable="true"] p');
			return {
				data: (window as Window & { editor: { getData: () => string } }).editor.getData(),
				className: p?.getAttribute('class') ?? null,
			};
		});
		expect(state.data).toBe('<p>Style me</p>');
		expect(state.className).not.toContain('editor-style-lead');
	});

	test('Bulleted and numbered list toolbar creates clean list data', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>A</p><p>B</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const root = editor.model.getRoot('main')!;
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(root.getChild(0), 0),
						writer.createPositionAt(root.getChild(1), 'end'),
					),
				);
			});
		});

		await toolbarButton(page, 'Bulleted list').click();
		await expect(page.locator('[data-editor-clone-editable="true"] li')).toHaveCount(2);
		let data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<ul><li>A</li><li>B</li></ul>');

		await toolbarButton(page, 'Bulleted list').click();
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe('<p>A</p><p>B</p>');

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>One</p>');
			editor.editing.forceRender();
		});
		await page.locator('[data-editor-clone-editable="true"]').click();
		await toolbarButton(page, 'Numbered list').click();
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe('<ol><li>One</li></ol>');
	});

	test('List style dropdown applies marker styles to selected lists', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.setData('<ul><li>A</li><li>B</li></ul>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const list = editor.model.getRoot('main')!.getChild(0);
				const item = list.getChild(0);
				writer.setSelection(writer.createPositionAt(item, 'end'));
			});
		});

		const dropdown = page.locator('select[aria-label="List style"]');
		await expect(dropdown).toBeEnabled();
		await dropdown.selectOption('square');
		let state = await page.evaluate(() => {
			const ul = document.querySelector('[data-editor-clone-editable="true"] ul');
			return {
				data: (window as Window & { editor: { getData: () => string } }).editor.getData(),
				listStyleType: ul ? getComputedStyle(ul).listStyleType : null,
			};
		});
		expect(state).toEqual({
			data: '<ul style="list-style-type:square"><li>A</li><li>B</li></ul>',
			listStyleType: 'square',
		});

		await dropdown.selectOption('default');
		state = await page.evaluate(() => {
			const ul = document.querySelector('[data-editor-clone-editable="true"] ul');
			return {
				data: (window as Window & { editor: { getData: () => string } }).editor.getData(),
				listStyleType: ul ? getComputedStyle(ul).listStyleType : null,
			};
		});
		expect(state).toEqual({
			data: '<ul><li>A</li><li>B</li></ul>',
			listStyleType: 'disc',
		});

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.setData('<ol><li>One</li></ol>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const list = editor.model.getRoot('main')!.getChild(0);
				const item = list.getChild(0);
				writer.setSelection(writer.createPositionAt(item, 'end'));
			});
		});
		await expect(dropdown).toBeEnabled();
		await dropdown.selectOption('lower-roman');
		state = await page.evaluate(() => {
			const ol = document.querySelector('[data-editor-clone-editable="true"] ol');
			return {
				data: (window as Window & { editor: { getData: () => string } }).editor.getData(),
				listStyleType: ol ? getComputedStyle(ol).listStyleType : null,
			};
		});
		expect(state).toEqual({
			data: '<ol style="list-style-type:lower-roman"><li>One</li></ol>',
			listStyleType: 'lower-roman',
		});
	});

	test('List properties dialog applies numbered start and reversed attributes', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.setData('<ol><li>One</li><li>Two</li></ol>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const list = editor.model.getRoot('main')!.getChild(0);
				const item = list.getChild(0);
				writer.setSelection(writer.createPositionAt(item, 'end'));
			});
		});

		const button = toolbarButton(page, 'List properties');
		await expect(button).toBeEnabled();
		await button.click();
		await page.locator('input[aria-label="List start number"]').fill('3');
		await page.locator('input[aria-label="Reversed list"]').check();
		await page
			.locator('.ck-list-properties-dialog__panel:not([hidden]) button[aria-label="Apply list properties"]')
			.click();

		const state = await page.evaluate(() => {
			const ol = document.querySelector('[data-editor-clone-editable="true"] ol');
			return {
				data: (window as Window & { editor: { getData: () => string } }).editor.getData(),
				start: ol?.getAttribute('start'),
				reversed: ol?.getAttribute('reversed'),
			};
		});
		expect(state).toEqual({
			data: '<ol start="3" reversed="reversed"><li>One</li><li>Two</li></ol>',
			start: '3',
			reversed: 'reversed',
		});
	});

	test('Legal-style list toggle annotates multi-level numbering', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(async () => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						commands: { get: (name: string) => { refresh?: () => void } | undefined };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.setData('<ol start="2"><li>A<ol><li>B<ol><li>C</li></ol></li></ol></li></ol>');
			editor.editing.forceRender();
			await new Promise<void>(resolve => {
				let settled = false;
				const done = () => {
					if (settled) return;
					settled = true;
					resolve();
				};
				requestAnimationFrame(done);
				setTimeout(done, 50);
			});
			editor.model.change(writer => {
				const list = editor.model.getRoot('main')!.getChild(0);
				const item = list.getChild(0);
				writer.setSelection(writer.createPositionAt(item, 0));
			});
			editor.editing.forceRender();
			editor.commands.get('legalList')?.refresh?.();
		});

		const button = toolbarButton(page, 'Legal-style list');
		await expect
			.poll(async () =>
				page.evaluate(() => {
					const editor = (
						window as Window & {
							editor: {
								commands: {
									get: (name: string) => { isEnabled?: boolean; refresh?: () => void } | undefined;
								};
							};
						}
					).editor;
					const command = editor.commands.get('legalList');
					command?.refresh?.();
					return command?.isEnabled === true;
				}),
			)
			.toBe(true);
		await expect(button).toBeEnabled();
		await button.click();

		const state = await page.evaluate(() => {
			const editable = document.querySelector('[data-editor-clone-editable="true"]')!;
			const root = editable.querySelector('ol');
			const items = [...editable.querySelectorAll('li')].map(li => ({
				number: li.getAttribute('data-editor-clone-list-number'),
				before: getComputedStyle(li, '::before').content,
			}));
			return {
				data: (window as Window & { editor: { getData: () => string } }).editor.getData(),
				rootLegal: root?.getAttribute('data-editor-clone-legal-list'),
				listStyleType: root ? getComputedStyle(root).listStyleType : null,
				items,
			};
		});
		expect(state.rootLegal).toBe('true');
		expect(state.listStyleType).toBe('none');
		expect(state.items.map(item => item.number)).toEqual(['2', '2.1', '2.1.1']);
		expect(state.data).toContain('data-editor-clone-list-number="2.1.1"');
	});

	test('Todo list toolbar creates checkboxes and toggles by click and Ctrl+Enter', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>Task</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(p, 'end'));
			});
		});

		await toolbarButton(page, 'To-do list').click();
		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('ul.todo-list li')).toHaveCount(1);
		await expect(editable.locator('input[type="checkbox"]')).toBeDisabled();
		const todoVisualState = await page.evaluate(() => {
			const list = document.querySelector('[data-editor-clone-editable="true"] ul.todo-list');
			const item = list?.querySelector('li');
			const dropdown = document.querySelector<HTMLSelectElement>('select[aria-label="List style"]');
			return {
				listStyleType: list ? getComputedStyle(list).listStyleType : null,
				itemListStyleType: item ? getComputedStyle(item).listStyleType : null,
				listStyleDropdownDisabled: dropdown?.disabled ?? null,
			};
		});
		expect(todoVisualState).toEqual({
			listStyleType: 'none',
			itemListStyleType: 'none',
			listStyleDropdownDisabled: true,
		});
		let data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">Task</label></li></ul>',
		);

		await editable.locator('li label').click({ position: { x: 6, y: 6 } });
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled" checked="checked">Task</label></li></ul>',
		);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.model.change(writer => {
				const list = editor.model.getRoot('main')!.getChild(0);
				const item = list.getChild(0);
				writer.setSelection(writer.createPositionAt(item, 'end'));
			});
		});
		await editable.focus();
		await page.keyboard.press('Control+Enter');
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled">Task</label></li></ul>',
		);
	});

	test('List Enter Backspace Tab and Shift+Tab operate on list items', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<ul><li>A</li><li>B</li></ul>');
			editor.editing.forceRender();
		});

		await page.locator('[data-editor-clone-editable="true"] li').nth(1).click();
		await page.keyboard.press('End');
		await waitForModelSelection(page, { parent: 'listItem', offset: 1 });
		await page.keyboard.press('Tab');
		let data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<ul><li>A<ul><li>B</li></ul></li></ul>');

		await page.keyboard.press('Shift+Tab');
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe('<ul><li>A</li><li>B</li></ul>');

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<ul><li>AB</li></ul>');
			editor.editing.forceRender();
		});
		await page.locator('[data-editor-clone-editable="true"] li').first().click();
		await page.keyboard.press('Home');
		await page.keyboard.press('ArrowRight');
		await waitForModelSelection(page, { parent: 'listItem', offset: 1 });
		await page.keyboard.press('Enter');
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe('<ul><li>A</li><li>B</li></ul>');

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<ul><li>A</li><li></li></ul>');
			editor.editing.forceRender();
		});
		await page.locator('[data-editor-clone-editable="true"] li').first().click();
		await page.keyboard.press('End');
		await page.keyboard.press('ArrowDown');
		await waitForModelSelection(page, { parent: 'listItem', offset: 0 });
		await page.keyboard.press('Backspace');
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe('<ul><li>A</li></ul><p></p>');
	});

	test('Multi-block list items preserve paragraphs headings code blocks and nested lists', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						getData: () => string;
						editing: { forceRender: () => void };
					};
				}
			).editor;
			editor.setData(
				'<ul><li><p>A</p><h2>Head</h2><pre><code class="language-javascript">const x = 1;</code></pre><ul><li>B</li></ul></li></ul>',
			);
			editor.editing.forceRender();
		});

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe(
			'<ul><li><p>A</p><h2>Head</h2><pre><code class="language-javascript">const x = 1;</code></pre><ul><li>B</li></ul></li></ul>',
		);
		await expect(page.locator('[data-editor-clone-editable="true"] li p')).toHaveText('A');
		await expect(page.locator('[data-editor-clone-editable="true"] li h2')).toHaveText('Head');
		await expect(page.locator('[data-editor-clone-editable="true"] li pre')).toContainText('const x = 1;');
		await expect(page.locator('[data-editor-clone-editable="true"] li ul li')).toHaveText('B');
	});

	test('Enter in the middle of a text node moves the tail to the new line', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>abcdef</p>');
			editor.editing.forceRender();
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();
		await page.keyboard.press('End');
		for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
		await expect
			.poll(async () =>
				page.evaluate(
					() =>
						(
							window as Window & {
								editor: { model: { selection: { getFirstPosition: () => { offset: number } } } };
							}
						).editor.model.selection.getFirstPosition().offset,
				),
			)
			.toBe(3);
		await page.keyboard.press('Enter');

		await expect(editable.locator('p')).toHaveCount(2);
		await expect(editable.locator('p').nth(0)).toHaveText('abc');
		await expect(editable.locator('p').nth(1)).toHaveText('def');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p>abc</p><p>def</p>');
	});

	test('Bold toggle wraps selection in <strong> and aria-pressed updates', async ({ page }) => {
		await waitForClassicEditor(page);

		const boldButton = toolbarButton(page, 'Bold');

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						execute: (c: string) => unknown;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>hi</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(
					writer.createRange(writer.createPositionAt(p, 0), writer.createPositionAt(p, 'end')),
				);
			});
			editor.execute('bold');
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('strong')).toHaveText('hi');
		await expect(boldButton).toHaveAttribute('aria-pressed', 'true');
	});

	// Exercises the DOM → model selection bridge end-to-end: a *native* DOM
	// selection (keyboard-extended) must reach the model so Bold sees a
	// non-collapsed range and wraps the text — no model-driven setSelection.
	test('Native DOM selection reaches the model and Bold wraps it', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>hi</p>');
			editor.editing.forceRender();
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();

		// The click collapses the native caret at the end. Extend it over "hi"
		// purely via keyboard so the test exercises real DOM selection events
		// instead of a programmatic Range that the selection bridge may reject
		// as a stale render artifact.
		await page.keyboard.press('Shift+ArrowLeft');
		await page.keyboard.press('Shift+ArrowLeft');

		// The model selection must now be non-collapsed (set via the bridge).
		await expect
			.poll(async () =>
				page.evaluate(
					() =>
						!(window as Window & { editor: { model: { selection: { isCollapsed: boolean } } } }).editor
							.model.selection.isCollapsed,
				),
			)
			.toBe(true);

		await toolbarButton(page, 'Bold').click();
		await expect(editable.locator('strong')).toHaveText('hi');
	});

	// Catches Phase 0 undo version-drift bug: three batches must undo to empty.
	test('Multiple undos drain stack and revert to empty', async ({ page }) => {
		await waitForClassicEditor(page);
		await resetEmptyEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (
								fn: (w: {
									insertText: (t: string, p: { maxOffset: number }, o: number) => void;
								}) => void,
							) => void;
							getRoot: (n: string) => { getChild: (i: number) => { maxOffset: number } } | null;
						};
					};
				}
			).editor;
			const root = editor.model.getRoot('main')!;
			for (const ch of ['a', 'b', 'c']) {
				editor.model.change(writer => {
					const p = root.getChild(0);
					writer.insertText(ch, p, p.maxOffset);
				});
			}
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		const undoButton = toolbarButton(page, 'Undo');

		await expect(editable).toHaveText('abc');

		for (let i = 0; i < 3; i++) {
			await undoButton.click();
		}

		await expect(editable).toHaveText('');
		await expect(undoButton).toHaveAttribute('aria-disabled', 'true');
	});

	test('Keyboard undo shortcut triggers one coalesced typing undo step', async ({ page }) => {
		const undoShortcut = process.platform === 'darwin' ? 'Meta+z' : 'Control+z';

		await waitForClassicEditor(page);
		await resetEmptyEditor(page);

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();
		await page.keyboard.type('xy');

		await expect(editable).toHaveText('xy');
		await page.keyboard.press(undoShortcut);
		await expect(editable).toHaveText('');
	});

	test('Two-state OT merge demo converges', async ({ page }) => {
		await page.goto(MERGE_DEMO);
		await page.waitForFunction(() => {
			const win = window as Window & { editorA?: unknown; editorB?: unknown };
			return (
				!!win.editorA &&
				typeof (win.editorA as { setData?: unknown }).setData === 'function' &&
				!!win.editorB &&
				typeof (win.editorB as { setData?: unknown }).setData === 'function'
			);
		});

		await page.evaluate(() => {
			const w = window as unknown as Window & {
				editorA: {
					model: {
						change: (
							fn: (writer: {
								insertText: (t: string, p: { maxOffset: number }, o: number) => void;
							}) => void,
						) => void;
						getRoot: (n: string) => { getChild: (i: number) => { maxOffset: number } };
					};
				};
				editorB: {
					model: {
						change: (
							fn: (writer: {
								insertText: (t: string, p: { maxOffset: number }, o: number) => void;
							}) => void,
						) => void;
						getRoot: (n: string) => { getChild: (i: number) => { maxOffset: number } };
					};
				};
			};
			w.editorA.model.change(writer => {
				const p = w.editorA.model.getRoot('main')!.getChild(0);
				writer.insertText('A', p, p.maxOffset);
			});
			w.editorB.model.change(writer => {
				const p = w.editorB.model.getRoot('main')!.getChild(0);
				writer.insertText('B', p, p.maxOffset);
			});
		});

		await page.locator('#merge-btn').click();
		await expect(page.locator('#merge-status')).toContainText('Merge converged');
	});

	test('Bold applies only to the selected substring, not the whole paragraph', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>hello world</p>');
			editor.editing.forceRender();
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();
		await page.evaluate(() => {
			const text = document.querySelector('[data-editor-clone-editable="true"] p')!.firstChild as Text;
			const range = document.createRange();
			range.setStart(text, 0);
			range.setEnd(text, 5);
			const sel = window.getSelection()!;
			sel.removeAllRanges();
			sel.addRange(range);
		});

		await toolbarButton(page, 'Bold').click();

		await expect(editable.locator('strong')).toHaveText('hello');
		await expect(editable).toHaveText('hello world');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('<strong>hello</strong>');
		expect(data).toContain(' world');
		expect(data).not.toMatch(/<strong>hello world<\/strong>/);
	});

	test('Clicking inside bold spaces inserts at the clicked offset', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>Hello world.</p>');
			editor.editing.forceRender();
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();
		await page.keyboard.press('End');
		for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
		await toolbarButton(page, 'Bold').click();
		for (let i = 0; i < 5; i++) await page.keyboard.press('Space');

		await expect
			.poll(async () =>
				page.evaluate(
					() =>
						(
							window as Window & {
								editor: { model: { selection: { getFirstPosition: () => { offset: number } } } };
							}
						).editor.model.selection.getFirstPosition().offset,
				),
			)
			.toBe(12);

		const clickPoint = await page.evaluate(() => {
			const text = document.querySelector('[data-editor-clone-editable="true"] strong')!.firstChild as Text;
			const range = document.createRange();
			range.setStart(text, 1);
			range.setEnd(text, 2);
			const rect = range.getBoundingClientRect();
			if (rect.width > 0 && rect.height > 0) {
				return { x: rect.left + 1, y: rect.top + rect.height / 2 };
			}
			const fallback = (text.parentElement as HTMLElement).getBoundingClientRect();
			return { x: fallback.left + 6, y: fallback.top + fallback.height / 2 };
		});

		await page.mouse.click(clickPoint.x, clickPoint.y);

		await expect
			.poll(async () =>
				page.evaluate(
					() =>
						(
							window as Window & {
								editor: { model: { selection: { getFirstPosition: () => { offset: number } } } };
							}
						).editor.model.selection.getFirstPosition().offset,
				),
			)
			.toBe(8);

		await page.keyboard.press('Space');

		await expect
			.poll(async () =>
				page.evaluate(
					() =>
						(
							window as Window & {
								editor: { model: { selection: { getFirstPosition: () => { offset: number } } } };
							}
						).editor.model.selection.getFirstPosition().offset,
				),
			)
			.toBe(9);

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('<strong>      </strong>');
		await expect(editable).toHaveText('Hello w      orld.');
	});

	test('Backspace deletes a DOM selection spanning bold spaces and keeps caret stable', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>ab<strong>   </strong>cd</p>');
			editor.editing.forceRender();

			const p = document.querySelector('[data-editor-clone-editable="true"] p')!;
			const left = p.childNodes[0] as Text;
			const strongText = (p.childNodes[1] as HTMLElement).firstChild as Text;
			const right = p.childNodes[2] as Text;
			const range = document.createRange();
			range.setStart(left, 1);
			range.setEnd(right, 1);
			const sel = window.getSelection()!;
			sel.removeAllRanges();
			sel.addRange(range);

			// Keep references alive for browser engines that delay selection
			// normalization across inline wrappers until the next microtask.
			void strongText;
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await page.keyboard.press('Backspace');
		await expect(editable).toHaveText('ad');

		await expect
			.poll(async () =>
				page.evaluate(
					() =>
						(
							window as Window & {
								editor: { model: { selection: { getFirstPosition: () => { offset: number } } } };
							}
						).editor.model.selection.getFirstPosition().offset,
				),
			)
			.toBe(1);

		await page.keyboard.type('Z');
		await expect(editable).toHaveText('aZd');
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p>aZd</p>');
	});

	test('Keyboard undo shortcut drains typed bold spaces as one typing group', async ({ page }) => {
		const undoShortcut = process.platform === 'darwin' ? 'Meta+z' : 'Control+z';
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>Hello world.</p>');
			editor.editing.forceRender();
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();
		await page.keyboard.press('End');
		for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowLeft');
		await toolbarButton(page, 'Bold').click();
		for (let i = 0; i < 3; i++) await page.keyboard.press('Space');

		await expect(editable).toHaveText('Hello w   orld.');

		await page.keyboard.press(undoShortcut);
		await expect(editable).toHaveText('Hello world.');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p>Hello world.</p>');
	});

	test('Italic toggle wraps selection in <em> and combines outside bold', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						execute: (c: string) => unknown;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p><strong>hi</strong></p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(
					writer.createRange(writer.createPositionAt(p, 0), writer.createPositionAt(p, 'end')),
				);
			});
			editor.execute('italic');
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('em strong')).toHaveText('hi');
		await expect(toolbarButton(page, 'Italic')).toHaveAttribute('aria-pressed', 'true');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('<em><strong>hi</strong></em>');
		expect(data).not.toContain('<strong><em>hi</em></strong>');
	});

	test('Underline toggle wraps selection in <u> and aria-pressed updates', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						execute: (c: string) => unknown;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>hi</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(
					writer.createRange(writer.createPositionAt(p, 0), writer.createPositionAt(p, 'end')),
				);
			});
			editor.execute('underline');
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('u')).toHaveText('hi');
		await expect(toolbarButton(page, 'Underline')).toHaveAttribute('aria-pressed', 'true');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('<u>hi</u>');
	});

	test('Strikethrough toggle wraps selection in <s> and aria-pressed updates', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						execute: (c: string) => unknown;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>hi</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(
					writer.createRange(writer.createPositionAt(p, 0), writer.createPositionAt(p, 'end')),
				);
			});
			editor.execute('strikethrough');
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('s')).toHaveText('hi');
		await expect(toolbarButton(page, 'Strikethrough')).toHaveAttribute('aria-pressed', 'true');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('<s>hi</s>');
	});

	test('Subscript and Superscript toolbar toggles wrap selection and replace each other', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>H2O</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createRange(writer.createPositionAt(p, 1), writer.createPositionAt(p, 2)));
			});
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await toolbarButton(page, 'Subscript').click();
		await expect(editable.locator('sub')).toHaveText('2');
		await expect(toolbarButton(page, 'Subscript')).toHaveAttribute('aria-pressed', 'true');

		await page.evaluate(() => {
			type W = {
				createRangeOn: (t: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createRangeOn(p.getChild(1)));
			});
		});

		await toolbarButton(page, 'Superscript').click();
		await expect(editable.locator('sup')).toHaveText('2');
		await expect(editable.locator('sub')).toHaveCount(0);
		await expect(toolbarButton(page, 'Superscript')).toHaveAttribute('aria-pressed', 'true');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p>H<sup>2</sup>O</p>');
	});

	test('Underline and strikethrough spaces stay inside subscript/superscript wrappers', async ({ page }) => {
		await waitForClassicEditor(page);

		const selectFirstModelText = async () => {
			await page.evaluate(() => {
				type W = {
					createRangeOn: (t: unknown) => unknown;
					setSelection: (r: unknown) => void;
				};
				const editor = (
					window as Window & {
						editor: {
							model: {
								change: (fn: (w: W) => void) => void;
								getRoot: (
									n: string,
								) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
							};
						};
					}
				).editor;
				editor.model.change(writer => {
					const p = editor.model.getRoot('main')!.getChild(0);
					writer.setSelection(writer.createRangeOn(p.getChild(0)));
				});
			});
		};

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p><u><strong> </strong></u>x</p>');
			editor.editing.forceRender();
		});
		await selectFirstModelText();
		await toolbarButton(page, 'Superscript').click();
		await expect
			.poll(async () =>
				page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData()),
			)
			.toBe('<p><sup><u><strong> </strong></u></sup>x</p>');

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p><sup> </sup>x</p>');
			editor.editing.forceRender();
		});
		await selectFirstModelText();
		await toolbarButton(page, 'Underline').click();
		await expect
			.poll(async () =>
				page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData()),
			)
			.toBe('<p><sup><u> </u></sup>x</p>');

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p><sub> </sub>x</p>');
			editor.editing.forceRender();
		});
		await selectFirstModelText();
		await toolbarButton(page, 'Strikethrough').click();
		await expect
			.poll(async () =>
				page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData()),
			)
			.toBe('<p><sub><s> </s></sub>x</p>');
	});

	test('Bold can be applied to the first text node after creating a following superscript run', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>H2O</p>');
			editor.editing.forceRender();

			const text = document.querySelector('[data-editor-clone-editable="true"] p')!.firstChild as Text;
			const range = document.createRange();
			range.setStart(text, 1);
			range.setEnd(text, 2);
			const sel = window.getSelection()!;
			sel.removeAllRanges();
			sel.addRange(range);
		});

		await toolbarButton(page, 'Superscript').click();

		await page.evaluate(() => {
			const text = document.querySelector('[data-editor-clone-editable="true"] p')!.firstChild as Text;
			const range = document.createRange();
			range.setStart(text, 0);
			range.setEnd(text, 1);
			const sel = window.getSelection()!;
			sel.removeAllRanges();
			sel.addRange(range);
			document.dispatchEvent(new Event('selectionchange'));
		});
		await page.evaluate(async () => {
			await new Promise<void>(resolve => queueMicrotask(resolve));
		});

		await toolbarButton(page, 'Bold').click();

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p><strong>H</strong><sup>2</sup>O</p>');
	});

	test('Font family and size dropdowns apply style spans to the selected text', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>H2O</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createRange(writer.createPositionAt(p, 0), writer.createPositionAt(p, 1)));
			});
		});

		await page.locator('select[aria-label="Font Family"]').selectOption('Georgia, serif');

		await page.evaluate(() => {
			type W = { setSelection: (r: unknown) => void; createRangeOn: (n: unknown) => unknown };
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (i: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.model.change(writer => {
				const h = editor.model.getRoot('main')!.getChild(0).getChild(0);
				writer.setSelection(writer.createRangeOn(h));
			});
		});

		await page.locator('select[aria-label="Font Size"]').selectOption('20px');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe(
			'<p><span style="font-size: 20px"><span style="font-family: Georgia, serif">H</span></span>2O</p>',
		);
	});

	test('Color and Highlight dropdowns apply inline formatting to selected text', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>RGB</p>');
			editor.editing.forceRender();
		});

		const selectRange = async (start: number, end: number) => {
			await page.evaluate(
				([rangeStart, rangeEnd]: [number, number]) => {
					type W = {
						createPositionAt: (t: unknown, o: number | 'end') => unknown;
						createRange: (a: unknown, b: unknown) => unknown;
						setSelection: (r: unknown) => void;
					};
					const editor = (
						window as Window & {
							editor: {
								model: {
									change: (fn: (w: W) => void) => void;
									getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
								};
							};
						}
					).editor;
					editor.model.change(writer => {
						const p = editor.model.getRoot('main')!.getChild(0);
						writer.setSelection(
							writer.createRange(
								writer.createPositionAt(p, rangeStart),
								writer.createPositionAt(p, rangeEnd),
							),
						);
					});
				},
				[start, end] as [number, number],
			);
		};

		await selectRange(0, 1);
		await page.locator('select[aria-label="Font Color"]').selectOption('#ff0000');
		await selectRange(0, 1);
		await toolbarButton(page, 'Underline').click();

		await selectRange(1, 2);
		await page.locator('select[aria-label="Background Color"]').selectOption('#ffff00');

		await selectRange(2, 3);
		await page.locator('select[aria-label="Highlight"]').selectOption('yellowMarker');
		await selectRange(2, 3);
		await toolbarButton(page, 'Strikethrough').click();

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('<span style="color: #ff0000"><u>R</u></span>');
		expect(data).toContain('style="background-color: #ffff00"');
		expect(data).toContain(
			'<mark class="ck-highlight-marker-yellow" style="background-color: #fff59d"><s>B</s></mark>',
		);
	});

	test('Visual styles wrap the line-decoration stack so equal text has equal decoration metrics', async ({
		page,
	}) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createRangeOn: (t: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						execute: (c: string, options?: Record<string, unknown>) => unknown;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p><u><s><em><strong>oo</strong></em></s></u></p>');
			editor.editing.forceRender();

			const selectText = () => {
				editor.model.change(writer => {
					const text = editor.model.getRoot('main')!.getChild(0) as {
						getChild: (i: number) => unknown;
					};
					writer.setSelection(writer.createRangeOn(text.getChild(0)));
				});
			};

			for (const [commandName, value] of [
				['fontSize', '28px'],
				['fontFamily', 'Courier New, monospace'],
				['fontColor', '#ff0000'],
				['fontBackgroundColor', '#ffccff'],
				['highlight', 'pinkMarker'],
			] as const) {
				selectText();
				editor.execute(commandName, { value });
			}
			editor.editing.forceRender();
		});

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain(
			'<span style="font-size: 28px"><span style="font-family: Courier New, monospace"><s><u><em><strong>oo</strong></em></u></s></span></span>',
		);

		const metrics = await page.evaluate(() => {
			const editable = document.querySelector('[data-editor-clone-editable="true"]')!;
			const strike = editable.querySelector('s') as HTMLElement;
			const underline = editable.querySelector('u') as HTMLElement;
			const strikeStyle = window.getComputedStyle(strike);
			const underlineStyle = window.getComputedStyle(underline);
			return {
				strikeFontSize: strikeStyle.fontSize,
				underlineFontSize: underlineStyle.fontSize,
				strikeFamily: strikeStyle.fontFamily,
				underlineFamily: underlineStyle.fontFamily,
				strikeDecoration: strikeStyle.textDecorationLine,
				underlineDecoration: underlineStyle.textDecorationLine,
			};
		});

		expect(metrics.strikeFontSize).toBe('28px');
		expect(metrics.underlineFontSize).toBe('28px');
		expect(metrics.strikeFamily).toContain('Courier');
		expect(metrics.underlineFamily).toContain('Courier');
		expect(metrics.strikeDecoration).toContain('line-through');
		expect(metrics.underlineDecoration).toContain('underline');
	});

	test('Heading dropdown converts the current block and live view', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>Title</p><p>Body</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const first = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(first, 0));
			});
		});

		const heading = page.locator('select[aria-label="Heading"]');
		await expect(heading).toHaveCount(1);
		await heading.selectOption('heading2');

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('h2')).toHaveText('Title');
		await expect(editable.locator('p')).toHaveText('Body');
		await expect(heading).toHaveValue('heading2');

		let data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<h2>Title</h2><p>Body</p>');

		await heading.selectOption('paragraph');
		await expect(editable.locator('h2')).toHaveCount(0);
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe('<p>Title</p><p>Body</p>');
	});

	test('Heading inside a block quote converts only the current quoted line', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.setData('<blockquote><p>One</p><p>Two</p></blockquote><p>Three</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const quote = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(quote.getChild(1), 'end'));
			});
		});

		await page.locator('select[aria-label="Heading"]').selectOption('heading2');

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('blockquote')).toHaveCount(1);
		await expect(editable.locator('blockquote > p')).toHaveText('One');
		await expect(editable.locator('blockquote > h2')).toHaveText('Two');
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<blockquote><p>One</p><h2>Two</h2></blockquote><p>Three</p>');
	});

	test('Block quote toolbar wraps selected paragraphs and empty Enter exits quote', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>A</p><p>B</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const root = editor.model.getRoot('main')!;
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(root.getChild(0), 0),
						writer.createPositionAt(root.getChild(1), 'end'),
					),
				);
			});
		});

		const blockQuoteButton = toolbarButton(page, 'Block quote');
		await expect(blockQuoteButton).toHaveCount(1);
		await blockQuoteButton.click();

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('blockquote')).toHaveCount(1);
		await expect(editable.locator('blockquote p')).toHaveText(['A', 'B']);
		await expect(blockQuoteButton).toHaveAttribute('aria-pressed', 'true');

		let data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<blockquote><p>A</p><p>B</p></blockquote>');

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (
								n: string,
							) => { getChild: (i: number) => { getChild: (j: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.setData('<blockquote><p></p></blockquote>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const quote = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(quote.getChild(0), 0));
			});
			const editable = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
			editable.focus();
			const paragraph = editable.querySelector('blockquote p')!;
			const range = document.createRange();
			range.selectNodeContents(paragraph);
			range.collapse(false);
			const selection = window.getSelection()!;
			selection.removeAllRanges();
			selection.addRange(range);
		});
		await editable.click();
		await page.keyboard.press('Enter');
		await expect(editable.locator('blockquote')).toHaveCount(0);
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe('<p></p>');
	});

	test('Horizontal line toolbar inserts an <hr> block and moves caret after it', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>A</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(p, 'end'));
			});
		});

		const button = toolbarButton(page, 'Horizontal line');
		await expect(button).toHaveCount(1);
		await button.click();

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('hr')).toHaveCount(1);
		await expect(editable.locator('p')).toHaveText(['A', '']);
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p>A</p><hr><p></p>');
		const model = await page.evaluate(() => {
			const editor = (
				window as Window & {
					editor: { model: { selection: { getFirstPosition: () => { path: readonly number[] } } } };
				}
			).editor;
			return editor.model.selection.getFirstPosition().path;
		});
		expect(model).toEqual([2, 0]);
	});

	test('Remove format strips inline visual formatting from the selected text', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData(
				'<p><span style="font-size: 28px"><span style="color: #ff0000"><s><u><em><strong>Hello</strong></em></u></s></span></span> world</p>',
			);
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createRange(writer.createPositionAt(p, 0), writer.createPositionAt(p, 5)));
			});
		});

		const button = toolbarButton(page, 'Remove format');
		expect(await button.count()).toBe(1);
		await expect(button).not.toHaveAttribute('aria-disabled', 'true');
		await button.click();

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe('<p>Hello world</p>');
		await expect(page.locator('[data-editor-clone-editable="true"]')).toHaveText('Hello world');
	});

	test('Code toggle wraps selection in <code> and strips visual styles', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (t: unknown, o: number | 'end') => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						execute: (c: string) => unknown;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p><strong>hi</strong></p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(
					writer.createRange(writer.createPositionAt(p, 0), writer.createPositionAt(p, 'end')),
				);
			});
			editor.execute('code');
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable.locator('code')).toHaveText('hi');
		await expect(editable.locator('strong')).toHaveCount(0);
		await expect(toolbarButton(page, 'Code')).toHaveAttribute('aria-pressed', 'true');

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('<code>hi</code>');
		expect(data).not.toContain('<strong>');
	});

	test('Backspace with a DOM selection deletes the selected text', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (d: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p>hello</p>');
			editor.editing.forceRender();
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();
		await page.evaluate(() => {
			const text = document.querySelector('[data-editor-clone-editable="true"] p')!.firstChild as Text;
			const range = document.createRange();
			range.setStart(text, 1);
			range.setEnd(text, 4);
			const sel = window.getSelection()!;
			sel.removeAllRanges();
			sel.addRange(range);
		});

		await page.keyboard.press('Backspace');

		await expect(editable).toHaveText('ho');
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('ho');
		expect(data).not.toContain('ell');
	});

	// Catches stale full-block selection after backspace: typing must append, not wipe.
	test('Backspace at end then type appends instead of replacing paragraph', async ({ page }) => {
		await waitForClassicEditor(page);

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await expect(editable).toHaveText('Hello world.');

		await editable.click();
		await page.keyboard.press('End');

		await expect
			.poll(async () =>
				page.evaluate(() => {
					const sel = window.getSelection();
					const text = document.querySelector('[data-editor-clone-editable="true"] p')?.firstChild as
						| Text
						| undefined;
					return (
						!!sel?.isCollapsed && !!text && sel.anchorNode === text && sel.anchorOffset === text.data.length
					);
				}),
			)
			.toBe(true);

		for (let i = 0; i < 3; i++) {
			await page.keyboard.press('Backspace');
		}

		await expect(editable).toHaveText('Hello wor');
		await page.keyboard.type('d');

		await expect(editable).toHaveText('Hello word');
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('Hello word');
		expect(data).not.toBe('<p>d</p>');
	});

	test('Phase 4 link, autolink, and bookmark flows work in the browser', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				setSelection: (p: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>Visit </p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(p, 'end'));
			});
		});

		const editable = page.locator('[data-editor-clone-editable="true"]');
		await editable.click();
		await page.keyboard.press('End');
		await page.keyboard.type('example.com ');
		await expect
			.poll(async () =>
				page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData()),
			)
			.toBe(
				'<p>Visit <a href="https://example.com" target="_blank" rel="noopener noreferrer">example.com</a> </p>',
			);

		await page.keyboard.press('Backspace');
		await expect
			.poll(async () =>
				page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData()),
			)
			.toBe('<p>Visit example.com </p>');

		await page.evaluate(() => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				createRange: (start: unknown, end: unknown) => unknown;
				setSelection: (range: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => unknown } | null;
						};
					};
				}
			).editor;
			editor.setData('<p>Section target</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(p, 0));
			});
		});

		await page.locator('.ck-editor > .ck-toolbar .ck-bookmark-dialog > button[aria-label="Bookmark"]').click();
		await page.locator('input[aria-label="Bookmark name"]').fill('intro');
		await clickToolbarDialogApply(page, 'Apply bookmark');

		await page.evaluate(() => {
			type W = {
				createPositionAt: (target: unknown, offset: number) => unknown;
				createRange: (a: unknown, b: unknown) => unknown;
				setSelection: (r: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						model: {
							change: (fn: (w: W) => void) => void;
							getRoot: (n: string) => { getChild: (i: number) => { maxOffset: number } } | null;
						};
					};
				}
			).editor;
			editor.model.change(writer => {
				const p = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createRange(writer.createPositionAt(p, 9), writer.createPositionAt(p, 15)));
			});
		});
		await page.locator('.ck-editor > .ck-toolbar .ck-link-dialog > button[aria-label="Link"]').click();
		await page
			.locator('.ck-editor > .ck-toolbar .ck-link-dialog__panel:not([hidden]) select[aria-label="Link bookmark"]')
			.selectOption('intro');
		await clickToolbarDialogApply(page, 'Apply link');

		await expect
			.poll(async () =>
				page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData()),
			)
			.toBe('<p><a id="intro" class="ck-bookmark"></a>Section <a href="#intro">target</a></p>');
	});

	// Catches IME composition bugs invisible to happy-dom batching assumptions.
	test('IME composition commits a single character to model', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & {
					editor: {
						setData: (d: string) => void;
						model: { on: (e: string, cb: (...a: unknown[]) => void) => void; document: unknown };
						getData: () => string;
					};
				}
			).editor;
			editor.setData('<p></p>');
			(window as Window & { __imeOpCount?: number }).__imeOpCount = 0;
			editor.model.on('change:data', (_evt: unknown, payload: unknown) => {
				const operations = (payload as { operations?: readonly unknown[] } | undefined)?.operations ?? [];
				(window as Window & { __imeOpCount?: number }).__imeOpCount! += operations.length;
			});
		});

		const beforeCount = await page.evaluate(() => (window as Window & { __imeOpCount?: number }).__imeOpCount ?? 0);

		await page.evaluate(() => {
			const editable = document.querySelector('[data-editor-clone-editable="true"]') as HTMLElement;
			const dispatch = (type: string, data = '') => {
				const event = new CompositionEvent(type, { data, bubbles: true });
				editable.dispatchEvent(event);
			};
			dispatch('compositionstart', '');
			dispatch('compositionupdate', '你');
			dispatch('compositionend', '你');
		});

		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('你');

		const afterCount = await page.evaluate(() => (window as Window & { __imeOpCount?: number }).__imeOpCount ?? 0);
		expect(afterCount - beforeCount).toBe(1);
	});
});

test.describe('P5 table browser smoke gate', () => {
	test('Insert table toolbar button is compact and inserts without native prompts', async ({ page }) => {
		const dialogs: string[] = [];
		page.on('dialog', async dialog => {
			dialogs.push(`${dialog.type()}:${dialog.message()}`);
			await dialog.dismiss();
		});
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			const editor = (
				window as Window & {
					editor: {
						setData: (data: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (
								fn: (writer: {
									createPositionAt: (target: unknown, offset: 'end') => unknown;
									setSelection: (position: unknown) => void;
								}) => void,
							) => void;
							getRoot: (name: string) => { getChild: (index: number) => unknown };
						};
					};
				}
			).editor;
			editor.setData('<p>Hello world.</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const paragraph = editor.model.getRoot('main').getChild(0);
				writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			});
		});

		const insertButton = page.getByRole('button', { name: 'Insert 2×2 table' });
		await expect(insertButton).toBeEnabled();
		expect(
			await insertButton.evaluate(el => {
				const label = el.querySelector<HTMLElement>('.ck-button__label');
				return label ? getComputedStyle(label).display : null;
			}),
		).toBe('none');
		await expect
			.poll(async () => insertButton.evaluate(el => Math.round(el.getBoundingClientRect().width)))
			.toBeLessThanOrEqual(40);
		await insertButton.click();

		await expect(page.locator('[data-editor-clone-editable="true"] table')).toHaveCount(1);
		await expect(page.locator('[data-editor-clone-editable="true"] table tr')).toHaveCount(2);
		await expect(page.locator('[data-editor-clone-editable="true"] table td')).toHaveCount(4);
		await expect(page.locator('[data-editor-clone-editable="true"] > tr')).toHaveCount(0);
		await expect(page.locator('[data-editor-clone-editable="true"] > td')).toHaveCount(0);
		await expect(page.locator('[data-editor-clone-editable="true"] table td').first()).toHaveCSS(
			'border-top-style',
			'solid',
		);
		expect(dialogs).toEqual([]);
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe(
			'<p>Hello world.</p><table><tr><td><p></p></td><td><p></p></td></tr><tr><td><p></p></td><td><p></p></td></tr></table><p></p>',
		);

		await insertButton.click();
		await expect(page.locator('[data-editor-clone-editable="true"] > table')).toHaveCount(2);
		await expect(page.locator('[data-editor-clone-editable="true"] table table')).toHaveCount(0);
		await expect(page.locator('[data-editor-clone-editable="true"] > tr')).toHaveCount(0);
		await expect(page.locator('[data-editor-clone-editable="true"] > td')).toHaveCount(0);
		const twoTableData = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(twoTableData).toBe(
			'<p>Hello world.</p><table><tr><td><p></p></td><td><p></p></td></tr><tr><td><p></p></td><td><p></p></td></tr></table><table><tr><td><p></p></td><td><p></p></td></tr><tr><td><p></p></td><td><p></p></td></tr></table><p></p>',
		);
	});

	test('Table commands edit rows columns merge split properties captions and Tab navigation', async ({ page }) => {
		await waitForClassicEditor(page);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				setSelection: (position: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (data: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (name: string) => { getChild: (index: number) => unknown };
						};
						commands: Iterable<[string, { refresh: () => void }]>;
					};
				}
			).editor;
			editor.setData('<table><tr><td><p>A</p></td><td><p>B</p></td></tr></table>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const table = editor.model.getRoot('main')!.getChild(0) as { getChild: (index: number) => unknown };
				const row = table.getChild(0) as { getChild: (index: number) => unknown };
				const cell = row.getChild(1) as { getChild: (index: number) => unknown };
				const paragraph = cell.getChild(0);
				writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			});
			for (const [, command] of editor.commands) command.refresh();
		});

		await page.locator('[data-editor-clone-editable="true"]').focus();
		await page.keyboard.press('Tab');
		await expect
			.poll(async () =>
				page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData()),
			)
			.toBe(
				'<table><tr><td><p>A</p></td><td><p>B</p></td></tr><tr><td><p></p></td><td><p></p></td></tr></table><p></p>',
			);

		await page.evaluate(() => {
			const editor = (
				window as Window & {
					editor: {
						execute: (name: string, options?: unknown) => void;
						commands: Iterable<[string, { refresh: () => void }]>;
						getData: () => string;
					};
				}
			).editor;
			const refresh = () => {
				for (const [, command] of editor.commands) command.refresh();
			};
			refresh();
			editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
			refresh();
			editor.execute('mergeTableCells');
			refresh();
			editor.execute('splitTableCell');
			refresh();
			editor.execute('cellProperties', { background: '#ffeeaa', header: true });
			refresh();
			editor.execute('resizeTableColumn', { width: '120px', column: 1 });
			refresh();
			editor.execute('tableProperties', {
				width: '100%',
				alignment: 'center',
				layout: 'layout',
				plainOutput: true,
			});
			refresh();
			editor.execute('toggleTableCaption', { text: 'Cap' });
		});

		await expect(page.locator('[data-editor-clone-editable="true"] table')).toHaveAttribute('role', 'presentation');
		await expect(page.locator('[data-editor-clone-editable="true"] caption')).toHaveText('Cap');
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('<caption>Cap</caption>');
		expect(data).toContain('class="editor-layout-table editor-table-plain-output"');
		expect(data).toContain('background-color:#ffeeaa');
		expect(data).toContain('width:120px');
	});
});

test.describe('P6 image browser smoke gate', () => {
	test('P6 image widgets render block inline and paste image files as base64', async ({ page }) => {
		await waitForClassicEditor(page);

		const png =
			'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';
		const editable = page.locator('[data-editor-clone-editable="true"]');
		const pngBase64 = png.split(',')[1];
		if (!pngBase64) throw new Error('PNG fixture must include a base64 payload.');

		await page.evaluate(src => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				setSelection: (position: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (data: string) => void;
						execute: (name: string, options?: unknown) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (name: string) => { getChild: (index: number) => unknown };
						};
					};
				}
			).editor;
			editor.setData('<p>Hello</p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const paragraph = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(paragraph, 'end'));
			});
			editor.execute('insertImage', { src, alt: 'pixel' });
			editor.editing.forceRender();
		}, png);

		await expect(editable.locator('figure.image img')).toHaveAttribute('src', png);
		await expect(editable.locator('[data-editor-clone-widget="true"]')).toHaveCount(1);
		let data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toBe(`<p>Hello</p><figure class="image"><img src="${png}" alt="pixel"></figure><p></p>`);

		await page.evaluate(src => {
			const editor = (
				window as Window & { editor: { setData: (data: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData(`<p>A<img src="${src}" alt="inline">B</p>`);
			editor.editing.forceRender();
		}, png);

		await expect(editable.locator('span.editor-image-inline img')).toHaveAttribute('src', png);
		data = await page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
		expect(data).toBe(`<p>A<img src="${png}" alt="inline">B</p>`);

		await page.evaluate(() => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				setSelection: (position: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						setData: (data: string) => void;
						editing: { forceRender: () => void };
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (name: string) => { getChild: (index: number) => unknown };
						};
					};
				}
			).editor;
			editor.setData('<p></p>');
			editor.editing.forceRender();
			editor.model.change(writer => {
				const paragraph = editor.model.getRoot('main')!.getChild(0);
				writer.setSelection(writer.createPositionAt(paragraph, 0));
			});
		});
		await editable.focus();

		const pastedData = await page.evaluate(async base64 => {
			const editor = (
				window as Window & { editor: { getData: () => string; editing: { forceRender: () => void } } }
			).editor;
			const root = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
			const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
			const file = new File([bytes], 'pixel.png', { type: 'image/png' });
			const transfer = new DataTransfer();
			transfer.items.add(file);
			const event = new ClipboardEvent('paste', {
				clipboardData: transfer,
				bubbles: true,
				cancelable: true,
			});
			root.dispatchEvent(event);
			await new Promise<void>((resolve, reject) => {
				const deadline = performance.now() + 2000;
				let settled = false;
				let frame = 0;
				let timer = 0;
				const finish = (fn: () => void) => {
					if (settled) return;
					settled = true;
					cancelAnimationFrame(frame);
					clearTimeout(timer);
					fn();
				};
				const poll = () => {
					if (settled) return;
					const data = editor.getData();
					if (data.includes('data:image/png;base64,')) {
						editor.editing.forceRender();
						finish(resolve);
						return;
					}
					if (performance.now() > deadline) {
						finish(() => reject(new Error(`Timed out waiting for image paste; data=${data}`)));
						return;
					}
					frame = requestAnimationFrame(poll);
					timer = window.setTimeout(poll, 50);
				};
				poll();
			});
			return editor.getData();
		}, pngBase64);

		expect(pastedData).toContain('<figure class="image"><img src="data:image/png;base64,');
		await expect(editable.locator('figure.image img[src^="data:image/png;base64,"]')).toHaveCount(1);
	});

	test('P6 image upload adapter resolves pasted files and removes transient upload state from data', async ({
		page,
	}) => {
		await waitForClassicEditor(page, `${CLASSIC_DEMO}?uploadProbe=1`);

		const png =
			'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADElEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';
		const pngBase64 = png.split(',')[1];
		if (!pngBase64) throw new Error('PNG fixture must include a base64 payload.');
		const editable = page.locator('[data-editor-clone-editable="true"]');
		await page.evaluate(() => {
			const editor = (
				window as Window & { editor: { setData: (data: string) => void; editing: { forceRender: () => void } } }
			).editor;
			editor.setData('<p></p>');
			editor.editing.forceRender();
		});
		await editable.focus();

		await page.evaluate(async base64 => {
			const root = document.querySelector<HTMLElement>('[data-editor-clone-editable="true"]')!;
			const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
			const file = new File([bytes], 'pixel.png', { type: 'image/png' });
			const transfer = new DataTransfer();
			transfer.items.add(file);
			root.dispatchEvent(
				new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
			);
		}, pngBase64);

		await expect(editable.locator('figure.image img[alt="probe upload"]')).toHaveCount(1);
		await expect(editable.locator('[data-editor-clone-upload-status]')).toHaveCount(0);
		const data = await page.evaluate(() =>
			(window as Window & { editor: { getData: () => string } }).editor.getData(),
		);
		expect(data).toContain('alt="probe upload"');
		expect(data).not.toContain('data-editor-clone-upload');
	});
});
