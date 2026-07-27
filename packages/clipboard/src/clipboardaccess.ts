// SPDX-License-Identifier: MIT

import { Command, Plugin } from '@editor-clone/core';
import ClipboardPipeline from './clipboardpipeline.js';

export type ClipboardAccessFailureReason = 'clipboard-api-unavailable' | 'permission-denied' | 'clipboard-read-failed';

export type ClipboardAccessResult =
	| { readonly status: 'success'; readonly method: 'html' | 'text' }
	| { readonly status: 'empty' }
	| { readonly status: 'failed'; readonly reason: ClipboardAccessFailureReason; readonly error?: unknown };

export interface ClipboardAccessFailureData {
	readonly operation: 'paste';
	readonly reason: ClipboardAccessFailureReason;
	readonly error?: unknown;
}

/**
 * Browser Clipboard API integration used by explicit user actions such as a
 * toolbar button. Calling `read()` or `readText()` before the first await in
 * `execute()` preserves the browser's user-activation permission request.
 */
export class PasteFromClipboardCommand extends Command {
	override async execute(): Promise<ClipboardAccessResult> {
		const editor = this.editor;
		if (!editor) {
			return { status: 'failed', reason: 'clipboard-api-unavailable' };
		}

		const clipboard = readBrowserClipboard();
		if (!clipboard?.read && !clipboard?.readText) {
			return reportFailure(editor, 'clipboard-api-unavailable');
		}

		let payload: ProgrammaticPastePayload;
		try {
			payload = clipboard.read
				? await readClipboardItems(await clipboard.read())
				: { text: (await clipboard.readText?.()) ?? '' };
		} catch (error) {
			return reportFailure(
				editor,
				isPermissionDeniedError(error) ? 'permission-denied' : 'clipboard-read-failed',
				error,
			);
		}

		if (!payload.html && !payload.text) return { status: 'empty' };

		editor.editing.view.fire('paste', createProgrammaticPasteEvent(payload));
		return { status: 'success', method: payload.html ? 'html' : 'text' };
	}

	protected _checkEnabled(): boolean {
		return Boolean(this.editor && !this.editor.isReadOnly);
	}
}

/** Registers browser clipboard access commands without requiring an editor UI. */
export default class ClipboardAccess extends Plugin {
	static override readonly pluginName = 'ClipboardAccess';
	static override readonly requires = [ClipboardPipeline];

	override init(): void {
		this.editor.addCommand('paste', new PasteFromClipboardCommand());
	}
}

interface BrowserClipboard {
	read?(): Promise<readonly BrowserClipboardItem[]>;
	readText?(): Promise<string>;
}

interface BrowserClipboardItem {
	readonly types: readonly string[];
	getType(type: string): Promise<{ text(): Promise<string> }>;
}

interface ProgrammaticPastePayload {
	readonly text: string;
	readonly html?: string;
}

function readBrowserClipboard(): BrowserClipboard | null {
	if (typeof navigator === 'undefined') return null;
	return (navigator.clipboard as BrowserClipboard | undefined) ?? null;
}

async function readClipboardItems(items: readonly BrowserClipboardItem[]): Promise<ProgrammaticPastePayload> {
	let html = '';
	let text = '';

	for (const item of items) {
		if (!html && item.types.includes('text/html')) {
			html = await readClipboardItemType(item, 'text/html');
		}
		if (!text && item.types.includes('text/plain')) {
			text = await readClipboardItemType(item, 'text/plain');
		}
		if (html && text) break;
	}

	return { html, text };
}

async function readClipboardItemType(item: BrowserClipboardItem, type: string): Promise<string> {
	try {
		return await (await item.getType(type)).text();
	} catch {
		return '';
	}
}

function createProgrammaticPasteEvent(payload: ProgrammaticPastePayload): ClipboardEvent {
	let defaultPrevented = false;
	return {
		get defaultPrevented() {
			return defaultPrevented;
		},
		preventDefault() {
			defaultPrevented = true;
		},
		clipboardData: {
			getData(format: string): string {
				if (format === 'text/html') return payload.html ?? '';
				if (format === 'text/plain') return payload.text;
				return '';
			},
		},
	} as unknown as ClipboardEvent;
}

function isPermissionDeniedError(error: unknown): boolean {
	if (!error || typeof error !== 'object') return false;
	const name = 'name' in error ? String(error.name) : '';
	return name === 'NotAllowedError' || name === 'SecurityError';
}

function reportFailure(
	editor: NonNullable<PasteFromClipboardCommand['editor']>,
	reason: ClipboardAccessFailureReason,
	error?: unknown,
): ClipboardAccessResult {
	const data: ClipboardAccessFailureData = { operation: 'paste', reason, error };
	editor.fire('clipboardAccess:failed', data);
	return { status: 'failed', reason, error };
}
