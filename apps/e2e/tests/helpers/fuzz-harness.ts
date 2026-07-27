// SPDX-License-Identifier: MIT
// Shared fuzz / monkey harness — failures must surface, not be swallowed.

import { expect, type Page } from '@playwright/test';
import { assertModelInvariants } from './oracles.js';
import { expectEditorHtmlIsParseable, flushEditorCommands, getData } from './classic-editor.js';

export interface FuzzFailure {
	readonly step: number;
	readonly op: string;
	readonly command?: string;
	readonly payload?: unknown;
	readonly error: string;
}

export interface PageDiagnostics {
	readonly consoleErrors: string[];
}

/** Collect console.error and uncaught page errors for the whole test. */
export function attachPageDiagnostics(page: Page): PageDiagnostics {
	const consoleErrors: string[] = [];
	page.on('console', message => {
		if (message.type() === 'error') consoleErrors.push(message.text());
	});
	page.on('pageerror', error => consoleErrors.push(error.message));
	return { consoleErrors };
}

export function assertHtmlSanity(html: string): void {
	expect(html).not.toMatch(/undefined|NaN|\[object Object\]/);
	expect(html).not.toContain('[object Object]');
}

export function filterBenignConsoleErrors(errors: readonly string[]): string[] {
	return errors.filter(
		message =>
			!message.includes('Failed to load resource') &&
			!message.includes('favicon.ico') &&
			!message.includes('net::ERR_'),
	);
}

export function assertNoConsoleErrors(consoleErrors: readonly string[]): void {
	const relevant = filterBenignConsoleErrors(consoleErrors);
	expect(relevant, relevant.join('\n')).toEqual([]);
}

export function assertNoFailures(failures: readonly FuzzFailure[], label = 'fuzz'): void {
	expect(
		failures,
		failures.length > 0 ? `${label} recorded ${failures.length} failure(s):\n${JSON.stringify(failures.slice(0, 10), null, 2)}` : '',
	).toEqual([]);
}

/** End-of-round health: semantic HTML, model invariants, no console noise. */
export async function assertFuzzRoundHealth(page: Page, consoleErrors: string[]): Promise<string> {
	await flushEditorCommands(page);
	const html = await getData(page);
	assertHtmlSanity(html);
	await expectEditorHtmlIsParseable(page);
	await assertModelInvariants(page);
	assertNoConsoleErrors(consoleErrors);
	return html;
}

/** Browser-side helper source injected into page.evaluate (must be self-contained). */
export const BROWSER_FUZZ_HELPERS = `
function __fuzzTryExecute(ed, failures, step, cmd, payload) {
	if (!ed?.commands?.has?.(cmd)) return;
	const command = ed.commands.get(cmd);
	if (command && command.isEnabled === false) return;
	try {
		if (payload !== undefined) ed.execute(cmd, payload);
		else ed.execute(cmd);
	} catch (error) {
		failures.push({ step, op: 'execute', command: cmd, payload, error: String(error) });
	}
}
function __fuzzTryModelChange(ed, failures, step, fn) {
	try {
		ed.model.change(fn);
	} catch (error) {
		failures.push({ step, op: 'modelChange', error: String(error) });
	}
}
`;
