// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import { flushEditorCommands } from './classic-editor.js';

export type LimitEditableKind = 'details' | 'admonition';

const LIMIT_EDITABLE: Record<
	LimitEditableKind,
	{ blockName: string; contentName: string; htmlPattern: RegExp; plainPattern: RegExp }
> = {
	details: {
		blockName: 'details',
		contentName: 'detailsContent',
		htmlPattern: /<details>[\s\S]*<p>Body<\/p><p>Next<\/p>[\s\S]*<\/details>/,
		plainPattern: /SummaryBodyNext/,
	},
	admonition: {
		blockName: 'admonition',
		contentName: 'admonitionContent',
		htmlPattern: /<aside[\s\S]*<p>Body<\/p><p>More<\/p>[\s\S]*<\/aside>/,
		plainPattern: /TitleBodyMore/,
	},
};

export function limitEditableExpectations(kind: LimitEditableKind): {
	htmlPattern: RegExp;
	plainPattern: RegExp;
} {
	const { htmlPattern, plainPattern } = LIMIT_EDITABLE[kind];
	return { htmlPattern, plainPattern };
}

/** Model caret at end of the first body paragraph inside a limit-editable block. */
export async function focusLimitEditableBodyEnd(page: Page, kind: LimitEditableKind): Promise<void> {
	const { blockName, contentName } = LIMIT_EDITABLE[kind];
	await page.evaluate(
		([block, content]) => {
			const editor = (
				window as Window & {
					editor: {
						ui: { view: { editableView: { element: HTMLElement } } };
						model: { change: Function; getRoot: Function };
						editing: { forceRender: () => void };
					};
				}
			).editor;
			editor.model.change((writer: { createPositionAt: Function; setSelection: Function }) => {
				for (const child of editor.model.getRoot('main').getChildren()) {
					if (child.name !== block) continue;
					for (const nested of child.getChildren()) {
						if (nested.name !== content) continue;
						writer.setSelection(writer.createPositionAt(nested.getChild(0), 'end'));
						return;
					}
				}
			});
			editor.ui.view.editableView.element.focus();
			editor.editing.forceRender();
		},
		[blockName, contentName] as const,
	);
	await flushEditorCommands(page);
}

export async function pressEnterAndType(page: Page, text: string): Promise<void> {
	await page.keyboard.press('Enter');
	await flushEditorCommands(page);
	await page.keyboard.type(text);
	await flushEditorCommands(page);
}

export async function getParagraphChildOrder(page: Page, blockIndex = 0): Promise<string[]> {
	return page.evaluate(index => {
		const paragraph = (window as Window & { editor: { model: { getRoot: Function } } }).editor.model
			.getRoot('main')
			.getChild(index);
		return [...paragraph.getChildren()].map((child: { name?: string; data?: string }) =>
			child.name === 'mathInline' || child.name === 'mathBlock' ? 'math' : (child.data ?? child.name ?? 'unknown'),
		);
	}, blockIndex);
}

export async function getRootChildOrder(page: Page): Promise<string[]> {
	return page.evaluate(() =>
		[...(window as Window & { editor: { model: { getRoot: Function } } }).editor.model.getRoot('main').getChildren()].map(
			(child: { name?: string }) =>
				child.name === 'mathInline' || child.name === 'mathBlock' ? 'math' : (child.name ?? 'unknown'),
		),
	);
}
