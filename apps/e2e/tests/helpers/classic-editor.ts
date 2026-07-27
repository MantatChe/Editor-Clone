// SPDX-License-Identifier: MIT

import { expect, type Locator, type Page } from '@playwright/test';

export const CLASSIC_DEMO = '/slices/P0-S12/index.html';
export const EDITABLE_SELECTOR = '[data-editor-clone-editable="true"]';
const EDITOR_BOOT_ATTEMPTS = Number(process.env.EDITOR_CLONE_EDITOR_BOOT_ATTEMPTS ?? 5);
const EDITOR_NAVIGATION_TIMEOUT = Number(process.env.EDITOR_CLONE_EDITOR_NAVIGATION_TIMEOUT ?? 25_000);
const EDITOR_READY_TIMEOUT = Number(process.env.EDITOR_CLONE_EDITOR_READY_TIMEOUT ?? 25_000);

function clampPositiveInteger(value: number, fallback: number): number {
	return Math.max(1, Math.floor(Number.isFinite(value) ? value : fallback));
}

function clampPositiveTimeout(value: number, fallback: number): number {
	return Math.max(1_000, Math.floor(Number.isFinite(value) ? value : fallback));
}

export async function waitForClassicEditor(page: Page, demoUrl = CLASSIC_DEMO): Promise<void> {
	const maxAttempts = clampPositiveInteger(EDITOR_BOOT_ATTEMPTS, 3);
	const navigationTimeout = clampPositiveTimeout(EDITOR_NAVIGATION_TIMEOUT, 15_000);
	const readyTimeout = clampPositiveTimeout(EDITOR_READY_TIMEOUT, 15_000);
	const failures: string[] = [];

	for (let attempt = 1; attempt <= maxAttempts; attempt++) {
		try {
			await page.goto(demoUrl, { waitUntil: 'commit', timeout: navigationTimeout });
			await waitForEditorApi(page, readyTimeout);
			await page.waitForTimeout(100);
			await flushEditorCommands(page);
			return;
		} catch (error) {
			failures.push(`attempt ${attempt}: ${String((error as { message?: unknown })?.message ?? error)}`);
			if (page.isClosed() || attempt >= maxAttempts) {
				throw new Error(
					`ClassicEditor did not boot after ${maxAttempts} attempt(s) at ${demoUrl}.\n${failures.join('\n')}`,
				);
			}
			await page.goto('about:blank', { waitUntil: 'commit', timeout: 5_000 }).catch(() => undefined);
			await page.waitForTimeout(250 * attempt);
		}
	}
}

export function editable(page: Page): Locator {
	return page.locator(EDITABLE_SELECTOR);
}

export function toolbarButton(page: Page, label: string): Locator {
	return page.getByRole('toolbar', { name: 'Editor toolbar' }).getByLabel(label, { exact: true });
}

export async function getToolbarPressed(page: Page, label: string): Promise<boolean> {
	return (await toolbarButton(page, label).getAttribute('aria-pressed')) === 'true';
}

export async function getEditablePlainText(page: Page): Promise<string> {
	await waitForEditorApi(page);
	return page.evaluate(() => {
		const el = document.querySelector('[data-editor-clone-editable="true"]');
		return (el?.textContent ?? '').replace(/\u200b/g, '').replace(/\u00a0/g, ' ').trim();
	});
}

async function waitForEditorApi(page: Page, timeout = 15_000): Promise<void> {
	await page.waitForFunction(
		() => {
			const editor = (window as Window & { editor?: unknown }).editor;
			return (
				document.readyState !== 'loading' &&
				!!document.querySelector('[data-editor-clone-editable="true"]') &&
				!!editor &&
				typeof (editor as { setData?: unknown }).setData === 'function' &&
				typeof (editor as { getData?: unknown }).getData === 'function'
			);
		},
		undefined,
		{ timeout },
	);
}

function isTransientEditorReadinessError(error: unknown): boolean {
	const message = String((error as { message?: unknown })?.message ?? error);
	return (
		message.includes('Execution context was destroyed') ||
		message.includes('Cannot read properties of undefined') ||
		message.includes('editor.setData is not a function')
	);
}

export async function ensureCompositionEnded(page: Page): Promise<void> {
	const composing = await page.evaluate(() => {
		const editor = (window as Window & { editor?: { editing?: { view?: { isComposing?: boolean } } } }).editor;
		return Boolean(editor?.editing?.view?.isComposing);
	});
	if (!composing) return;

	await page.evaluate(() => {
		const el = document.querySelector('[data-editor-clone-editable="true"]');
		if (el) {
			el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, cancelable: true, data: '' }));
		}
		const editor = (
			window as Window & {
				editor?: { editing?: { view?: { isComposing?: boolean; _setComposing?: (value: boolean) => void } } };
			}
		).editor;
		if (editor?.editing?.view?.isComposing) {
			editor.editing.view._setComposing?.(false);
		}
	});
	await flushEditorCommands(page);
}

export async function setData(page: Page, data: string): Promise<void> {
	for (let attempt = 1; attempt <= 3; attempt++) {
		await waitForEditorApi(page);
		await ensureCompositionEnded(page);
		try {
			await page.evaluate(html => {
				const editor = (
					window as Window & {
						editor: { setData: (value: string) => void };
					}
				).editor;
				editor.setData(html);
			}, data);
			await flushEditorCommands(page);
			return;
		} catch (error) {
			if (attempt >= 3 || !isTransientEditorReadinessError(error)) throw error;
			await page.waitForTimeout(250 * attempt);
		}
	}
}

export async function getData(page: Page): Promise<string> {
	await waitForEditorApi(page);
	return page.evaluate(() => (window as Window & { editor: { getData: () => string } }).editor.getData());
}

/** Dispatches a synthetic HTML paste into the editable (P7 clipboard probes). */
export async function pasteHtml(page: Page, html: string): Promise<void> {
	await waitForEditorApi(page);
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
		const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
		// Firefox ignores clipboardData in ClipboardEvent constructor -- force it
		Object.defineProperty(event, 'clipboardData', { value: transfer, writable: false });
		editableEl.dispatchEvent(event);
		editor.editing.forceRender();
	}, html);
	await flushEditorCommands(page);
}

/** Dispatches a synthetic plain-text paste (Markdown-shaped clipboard probes). */
export async function pastePlainText(page: Page, text: string): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(plainText => {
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
		transfer.setData('text/plain', plainText);
		const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
		// Firefox ignores clipboardData in ClipboardEvent constructor -- force it
		Object.defineProperty(event, 'clipboardData', { value: transfer, writable: false });
		editableEl.dispatchEvent(event);
		editor.editing.forceRender();
	}, text);
	await flushEditorCommands(page);
}

export async function selectBlockRange(page: Page, blockIndex: number, start: number, end: number): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(
		([index, rangeStart, rangeEnd]: [number, number, number]) => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				createRange: (start: unknown, end: unknown) => unknown;
				setSelection: (range: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						ui: { view: { editableView: { element: HTMLElement } } };
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (name: string) => { getChild: (index: number) => unknown } | null;
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			editor.ui.view.editableView.element.focus();
			editor.model.change(writer => {
				const block = editor.model.getRoot('main')!.getChild(index);
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(block, rangeStart),
						writer.createPositionAt(block, rangeEnd),
					),
				);
			});
			editor.editing.forceRender();
		},
		[blockIndex, start, end] as [number, number, number],
	);
	await flushEditorCommands(page);
}

export async function selectTextInBlock(page: Page, blockIndex: number, text: string, occurrence = 0): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(
		([index, needle, expectedOccurrence]: [number, string, number]) => {
			type ModelNode = {
				readonly data?: string;
				readonly offsetSize: number;
				getChildren?: () => Iterable<ModelNode>;
			};
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				createRange: (start: unknown, end: unknown) => unknown;
				setSelection: (range: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						ui: { view: { editableView: { element: HTMLElement } } };
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (name: string) => { getChild: (index: number) => ModelNode | undefined } | null;
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			const block = editor.model.getRoot('main')!.getChild(index);
			if (!block) throw new Error(`Block ${index} was not found`);

			let modelOffset = 0;
			let seen = 0;
			let selectedStart: number | null = null;

			const visit = (node: ModelNode): boolean => {
				if (typeof node.data === 'string') {
					let searchFrom = 0;
					while (true) {
						const match = node.data.indexOf(needle, searchFrom);
						if (match === -1) break;
						if (seen === expectedOccurrence) {
							selectedStart = modelOffset + match;
							return true;
						}
						seen += 1;
						searchFrom = match + Math.max(needle.length, 1);
					}
					modelOffset += node.offsetSize;
					return false;
				}
				modelOffset += node.offsetSize;
				return false;
			};

			for (const child of block.getChildren?.() ?? []) {
				if (visit(child)) break;
			}
			if (selectedStart === null) {
				throw new Error(`Text ${JSON.stringify(needle)} occurrence ${expectedOccurrence} was not found`);
			}

			editor.ui.view.editableView.element.focus();
			editor.model.change(writer => {
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(block, selectedStart!),
						writer.createPositionAt(block, selectedStart! + needle.length),
					),
				);
			});
			editor.editing.forceRender();
		},
		[blockIndex, text, occurrence] as [number, string, number],
	);
	await flushEditorCommands(page);
}

export async function setSelectionInBlock(
	page: Page,
	blockIndex: number,
	offset: number | 'end' = 'end',
): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(
		([index, selectionOffset]) => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				setSelection: (position: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						ui: { view: { editableView: { element: HTMLElement } } };
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (name: string) => { getChild: (index: number) => unknown } | null;
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			editor.ui.view.editableView.element.focus();
			editor.model.change(writer => {
				const block = editor.model.getRoot('main')!.getChild(index as number);
				writer.setSelection(writer.createPositionAt(block, selectionOffset as number | 'end'));
			});
			editor.editing.forceRender();
		},
		[blockIndex, offset],
	);
	await flushEditorCommands(page);
}

export async function setSelectionInListItem(
	page: Page,
	listIndex: number,
	itemIndex: number,
	offset: number | 'end' = 'end',
): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(
		([listOffset, itemOffset, selectionOffset]) => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				setSelection: (position: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						ui: { view: { editableView: { element: HTMLElement } } };
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (
								name: string,
							) => { getChild: (index: number) => { getChild: (index: number) => unknown } } | null;
						};
					};
				}
			).editor;
			editor.ui.view.editableView.element.focus();
			editor.model.change(writer => {
				const list = editor.model.getRoot('main')!.getChild(listOffset as number);
				const item = list.getChild(itemOffset as number);
				writer.setSelection(writer.createPositionAt(item, selectionOffset as number | 'end'));
			});
		},
		[listIndex, itemIndex, offset],
	);
	await flushEditorCommands(page);
}

export async function waitForModelSelection(
	page: Page,
	expected: { parent: string; offset: number },
): Promise<void> {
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

export async function setSelectionInTableCellParagraph(
	page: Page,
	row: number,
	column: number,
	charOffset: number | 'end',
): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(
		([rowIndex, columnIndex, offset]) => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				setSelection: (position: unknown) => void;
			};
			type ModelElement = {
				readonly name: string;
				getChild: (index: number) => ModelElement;
				getChildren: () => Iterable<ModelElement>;
			};
			const editor = (
				window as Window & {
					editor: {
						ui: { view: { editableView: { element: HTMLElement } } };
						model: {
							change: (fn: (writer: W) => void) => void;
							getRoot: (name: string) => { getChildren: () => Iterable<ModelElement> };
						};
						editing: { forceRender: () => void };
					};
				}
			).editor;
			const table = [...editor.model.getRoot('main').getChildren()].find(child => child.name === 'table')!;
			const cell = table.getChild(rowIndex as number).getChild(columnIndex as number);
			const paragraph = cell.getChild(0);
			editor.ui.view.editableView.element.focus();
			editor.model.change(writer => {
				writer.setSelection(writer.createPositionAt(paragraph, offset as number | 'end'));
			});
			editor.editing.forceRender();
		},
		[row, column, charOffset],
	);
	await flushEditorCommands(page);
}

export async function setSelectionInBlockquoteParagraph(
	page: Page,
	charOffset: number | 'end',
): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(offset => {
		type W = {
			createPositionAt: (target: unknown, offset: number | 'end') => unknown;
			setSelection: (position: unknown) => void;
		};
		type ModelElement = {
			readonly name: string;
			getChild: (index: number) => ModelElement;
			getChildren: () => Iterable<ModelElement>;
		};
		const editor = (
			window as Window & {
				editor: {
					ui: { view: { editableView: { element: HTMLElement } } };
					model: {
						change: (fn: (writer: W) => void) => void;
						getRoot: (name: string) => { getChildren: () => Iterable<ModelElement> };
					};
					editing: { forceRender: () => void };
				};
			}
		).editor;
		const blockQuote = [...editor.model.getRoot('main').getChildren()].find(
			child => child.name === 'blockQuote',
		)!;
		const paragraph = blockQuote.getChild(0);
		editor.ui.view.editableView.element.focus();
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, offset as number | 'end'));
		});
		editor.editing.forceRender();
	}, charOffset);
	await flushEditorCommands(page);
}

export async function selectRootChildren(page: Page, startIndex: number, endIndex: number): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(
		([start, end]) => {
			type W = {
				createPositionAt: (target: unknown, offset: number | 'end') => unknown;
				createRange: (start: unknown, end: unknown) => unknown;
				setSelection: (range: unknown) => void;
			};
			const editor = (
				window as Window & {
					editor: {
						ui: { view: { editableView: { element: HTMLElement } } };
						model: { change: (fn: (writer: W) => void) => void; getRoot: (name: string) => unknown };
					};
				}
			).editor;
			editor.ui.view.editableView.element.focus();
			editor.model.change(writer => {
				const root = editor.model.getRoot('main');
				writer.setSelection(
					writer.createRange(
						writer.createPositionAt(root, start as number),
						writer.createPositionAt(root, end as number),
					),
				);
			});
		},
		[startIndex, endIndex],
	);
	await flushEditorCommands(page);
}

export async function clickToolbar(page: Page, label: string): Promise<void> {
	await clickToolbarControl(page, label);
}

/** Click an Apply/Unlink control inside an open link/bookmark/image-alt balloon panel. */
export async function clickToolbarDialogApply(page: Page, label: string): Promise<void> {
	await clickToolbarControl(page, label, true);
}

export async function fillImageAltDialog(page: Page, alt: string): Promise<void> {
	const input = page.locator('.ck-image-alt-dialog__panel:not([hidden]) input[aria-label="Image alt text"]');
	await expect(input).toHaveCount(1);
	await input.fill(alt);
}

export async function fillImageInsertUrlDialog(page: Page, url: string, alt = ''): Promise<void> {
	const urlInput = page.locator('.ck-image-insert-url-dialog__panel:not([hidden]) input[aria-label="Image URL"]');
	await expect(urlInput).toHaveCount(1);
	await urlInput.fill(url);
	if (alt) {
		const altInput = page.locator(
			'.ck-image-insert-url-dialog__panel:not([hidden]) input[aria-label="Image alt text"]',
		);
		await altInput.fill(alt);
	}
}

export async function fillImageLinkBalloon(page: Page, href: string): Promise<void> {
	const input = page.locator('.ck-image-link-dialog__panel:not([hidden]) input[aria-label="Image link URL"]');
	await expect(input).toHaveCount(1);
	await input.fill(href);
}

async function clickToolbarControl(page: Page, label: string, dialogOnly = false): Promise<void> {
	const toolbar = page.locator('.ck-editor > .ck-toolbar').first();
	if (dialogOnly) {
		const dialogApply = toolbar.locator(
			`.ck-link-dialog__panel:not([hidden]) button[aria-label="${label}"], .ck-bookmark-dialog__panel:not([hidden]) button[aria-label="${label}"], .ck-image-alt-dialog__panel:not([hidden]) button[aria-label="${label}"], .ck-image-insert-url-dialog__panel:not([hidden]) button[aria-label="${label}"], .ck-image-link-dialog__panel:not([hidden]) button[aria-label="${label}"], [data-editor-clone-image-optimizer-panel]:not([hidden]) button[aria-label="${label}"]`,
		);
		await expect(dialogApply).toHaveCount(1);
		await dialogApply.click();
		return;
	}
	const openPanelApply = toolbar.locator(
		`.ck-link-dialog__panel:not([hidden]) button[aria-label="${label}"], .ck-bookmark-dialog__panel:not([hidden]) button[aria-label="${label}"], .ck-image-alt-dialog__panel:not([hidden]) button[aria-label="${label}"], .ck-image-insert-url-dialog__panel:not([hidden]) button[aria-label="${label}"]`,
	);
	if ((await openPanelApply.count()) > 0) {
		await expect(openPanelApply).toHaveCount(1);
		await openPanelApply.click();
		return;
	}
	const dialogTrigger = toolbar.locator(
		`.ck-link-dialog > button[aria-label="${label}"], .ck-bookmark-dialog > button[aria-label="${label}"], .ck-image-alt-dialog > button[aria-label="${label}"], .ck-image-insert-url-dialog > button[aria-label="${label}"], .ck-image-link-dialog > button[aria-label="${label}"], .ck-image-optimizer-dialog > button[aria-label="${label}"]`,
	);
	if ((await dialogTrigger.count()) > 0) {
		await expect(dialogTrigger).toHaveCount(1);
		await expect(dialogTrigger).toBeVisible();
		await expect(dialogTrigger).toBeEnabled();
		await dialogTrigger.click();
		return;
	}
	const control = toolbar.locator(`button[aria-label="${label}"]`).first();
	await expect(control).toBeVisible();
	await expect(control).toBeEnabled();
	await control.click();
}

export async function selectToolbarOption(page: Page, label: string, value: string): Promise<void> {
	const control = page.locator('.ck-editor > .ck-toolbar').first().locator(`select[aria-label="${label}"]`);
	await expect(control).toHaveCount(1);
	await expect(control).toBeEnabled();
	await control.selectOption(value);
	await flushEditorCommands(page);
}

export async function selectModelElement(page: Page, rootChildIndex: number): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(index => {
		const editor = (
			window as Window & {
				editor: {
					ui: { view: { editableView: { element: HTMLElement } } };
					model: {
						change: (
							fn: (writer: {
								createRangeOn: (element: unknown) => unknown;
								setSelection: (range: unknown) => void;
							}) => void,
						) => void;
						getRoot: (name: string) => { getChild: (index: number) => unknown } | null;
					};
					editing: { forceRender: () => void };
				};
			}
		).editor;
		editor.ui.view.editableView.element.focus();
		editor.model.change(writer => {
			const element = editor.model.getRoot('main')!.getChild(index as number);
			writer.setSelection(writer.createRangeOn(element));
		});
		editor.editing.forceRender();
	}, rootChildIndex);
}

export async function selectInlineImageInParagraph(page: Page, paragraphIndex: number): Promise<void> {
	await waitForEditorApi(page);
	await page.evaluate(index => {
		const editor = (
			window as Window & {
				editor: {
					model: {
						change: (
							fn: (writer: {
								createRangeOn: (element: unknown) => unknown;
								setSelection: (range: unknown) => void;
							}) => void,
						) => void;
						getRoot: (
							name: string,
						) => { getChild: (index: number) => { getChildren: () => Iterable<unknown> } } | null;
					};
					editing: { forceRender: () => void };
				};
			}
		).editor;
		editor.model.change(writer => {
			const paragraph = editor.model.getRoot('main')!.getChild(index as number);
			for (const child of paragraph.getChildren()) {
				if (
					child &&
					typeof child === 'object' &&
					'name' in child &&
					(child as { name: string }).name === 'imageInline'
				) {
					writer.setSelection(writer.createRangeOn(child));
					break;
				}
			}
		});
		editor.editing.forceRender();
	}, paragraphIndex);
}

export async function clickImageWidget(page: Page, locator?: string): Promise<void> {
	const target = locator
		? editable(page).locator(locator)
		: editable(page).locator('figure.image, span.editor-image-inline').first();
	await expect(target).toHaveCount(1);
	await target.scrollIntoViewIfNeeded();
	await target.click();
	// Do not force-render here: image resize handles are selection overlays that
	// are added by the DOM-click selection path and a forced data render would
	// rebuild the editing view before the resize plugin has a new model change to
	// reattach them. The assertions below are the real wait for the click effect.
	await expect(editable(page).locator('[data-editor-clone-image-resize-handle]')).toHaveCount(4);
	for (const corner of ['nw', 'ne', 'se', 'sw'] as const) {
		await expect(editable(page).locator(`[data-editor-clone-image-resize-handle="${corner}"]`)).toBeVisible();
	}
}

export async function selectFirstImageWidget(page: Page): Promise<void> {
	await clickImageWidget(page);
}

export async function flushEditorCommands(page: Page): Promise<void> {
	await page.evaluate(async () => {
		const editor = (
			window as Window & {
				editor?: {
					editing?: { forceRender?: () => void };
				};
			}
		).editor;
		editor?.editing?.forceRender?.();
		// Keep this helper deterministic for long browser gates. Waiting for
		// requestAnimationFrame inside the page can stall when headless Chromium
		// throttles a page under host pressure; model/view rendering is already
		// synchronous in this clean-room editor and later assertions perform their
		// own visibility/layout waits.
		await Promise.resolve();
		editor?.editing?.forceRender?.();
		await Promise.resolve();
	});
}

export async function dragResizeHandle(page: Page, corner: 'nw' | 'ne' | 'se' | 'sw', deltaX: number): Promise<void> {
	const selector = `[data-editor-clone-image-resize-handle="${corner}"]`;
	const handle = editable(page).locator(selector);
	await expect(handle).toHaveCount(1);
	await expect(handle).toBeVisible();
	let box: { x: number; y: number; width: number; height: number } | null = null;
	for (let attempt = 0; box === null && attempt < 25; attempt++) {
		box = await page.evaluate(
			([rootSelector, handleSelector]) => {
				const root = document.querySelector(rootSelector);
				const elements = root ? [...root.querySelectorAll(handleSelector)] : [];
				for (const element of elements) {
					if (!(element instanceof HTMLElement)) continue;
					if (!element.isConnected) continue;
					const rect = element.getBoundingClientRect();
					if (rect.width <= 0 || rect.height <= 0) continue;
					return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
				}
				return null;
			},
			[EDITABLE_SELECTOR, selector] as [string, string],
		);
		if (box !== null) break;
		await page.waitForTimeout(100);
	}
	if (!box) {
		const geometry = await page.evaluate(
			([rootSelector, handleSelector]) => {
				const root = document.querySelector(rootSelector);
				const elements = root ? [...root.querySelectorAll(handleSelector)] : [];
				return elements.map(element => {
					const rect = element.getBoundingClientRect();
					const style = getComputedStyle(element);
					const parent = element.parentElement;
					const parentRect = parent?.getBoundingClientRect();
					const parentStyle = parent ? getComputedStyle(parent) : null;
					return {
						connected: element.isConnected,
						display: style.display,
						height: rect.height,
						html: element.outerHTML,
						parentDisplay: parentStyle?.display ?? null,
						parentHeight: parentRect?.height ?? null,
						parentHtml: parent?.outerHTML.slice(0, 500) ?? null,
						parentPosition: parentStyle?.position ?? null,
						parentWidth: parentRect?.width ?? null,
						position: style.position,
						visibility: style.visibility,
						width: rect.width,
					};
				});
			},
			[EDITABLE_SELECTOR, selector] as [string, string],
		);
		throw new Error(`Resize handle ${corner} has no layout box: ${JSON.stringify(geometry)}`);
	}
	const startX = box.x + box.width / 2;
	const startY = box.y + box.height / 2;
	await page.mouse.move(startX, startY);
	await page.mouse.down();
	await page.mouse.move(startX + deltaX, startY);
	await page.mouse.up();
}

export async function dragMediaEmbedHandle(
	page: Page,
	corner: 'nw' | 'ne' | 'se' | 'sw',
	deltaX: number,
): Promise<void> {
	const selector = `[data-editor-clone-media-embed-resize-handle="${corner}"]`;
	const handle = page.locator(selector);
	await expect(handle).toHaveCount(1);
	await expect(handle).toBeVisible();
	const box = await page.evaluate(
		handleSelector => {
			const element = document.querySelector(handleSelector);
			if (!(element instanceof HTMLElement)) return null;
			const rect = element.getBoundingClientRect();
			if (rect.width <= 0 || rect.height <= 0) return null;
			return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
		},
		selector,
	);
	if (!box) throw new Error(`Media embed resize handle ${corner} has no layout box`);
	const startX = box.x + box.width / 2;
	const startY = box.y + box.height / 2;
	await page.mouse.move(startX, startY);
	await page.mouse.down();
	await page.mouse.move(startX + deltaX, startY);
	await page.mouse.up();
}

export async function selectMediaEmbedInModel(page: Page): Promise<void> {
	await page.evaluate(() => {
		const ed = (window as any).editor;
		const findEmbed = (element: any): any => {
			if (element?.name === 'mediaEmbed') return element;
			for (const child of element.getChildren?.() ?? []) {
				const found = findEmbed(child);
				if (found) return found;
			}
			return null;
		};
		ed.model.change((w: any) => {
			const embed = findEmbed(ed.model.getRoot('main'));
			if (!embed) throw new Error('No mediaEmbed in document');
			w.setSelection(w.createRangeOn(embed));
		});
		ed.editing.forceRender();
	});
	await flushEditorCommands(page);
}

export async function selectFirstMediaEmbed(page: Page): Promise<void> {
	await selectMediaEmbedInModel(page);
	await expect(page.locator('[data-editor-clone-media-embed-resize-handle]')).toHaveCount(4, {
		timeout: 15_000,
	});
}

export async function nudgeMediaEmbedWidth(page: Page, direction: 'grow' | 'shrink', steps = 3): Promise<void> {
	await selectMediaEmbedInModel(page);
	await page.evaluate(dir => {
		const ed = (window as any).editor;
		const key = dir === 'grow' ? 'ArrowRight' : 'ArrowLeft';
		for (let i = 0; i < 3; i++) {
			ed.editing.view.fire(
				'keydown',
				new KeyboardEvent('keydown', { key, shiftKey: true, bubbles: true }),
			);
		}
		ed.editing.forceRender();
	}, direction);
	await flushEditorCommands(page);
}

export async function insertMediaEmbed(page: Page, url: string): Promise<void> {
	await page.evaluate(u => {
		const ed = (window as any).editor;
		ed.execute('insertMediaEmbed', { url: u });
		ed.editing.forceRender();
	}, url);
	await flushEditorCommands(page);
}

export async function expectEditorHtmlIsParseable(page: Page): Promise<void> {
	const result = await page.evaluate(() => {
		const data = (window as Window & { editor: { getData: () => string } }).editor.getData();
		const doc = new DOMParser().parseFromString(`<main>${data}</main>`, 'text/html');
		return {
			data,
			parserError: doc.querySelector('parsererror')?.textContent ?? '',
			undefinedText: data.includes('undefined'),
		};
	});
	expect(result.parserError, result.data).toBe('');
	expect(result.undefinedText, result.data).toBe(false);
}
