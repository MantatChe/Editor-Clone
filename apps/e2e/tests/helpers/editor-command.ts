// SPDX-License-Identifier: MIT

import type { Page } from '@playwright/test';
import { flushEditorCommands } from './classic-editor.js';

export async function executeEditor<T = unknown>(page: Page, command: string, payload?: unknown): Promise<T> {
	const result = (await page.evaluate(
		([name, options]) => {
			const editor = (window as Window & { editor: { execute: (command: string, value?: unknown) => unknown } })
				.editor;
			return editor.execute(name as string, options);
		},
		[command, payload],
	)) as T;
	await flushEditorCommands(page);
	return result;
}

export async function readCommandPresence(page: Page, commands: readonly string[]): Promise<Record<string, boolean>> {
	return page.evaluate(commandNames => {
		const editor = (window as Window & { editor: { commands: { has: (name: string) => boolean } } }).editor;
		return Object.fromEntries((commandNames as string[]).map(name => [name, editor.commands.has(name)]));
	}, commands as string[]);
}
