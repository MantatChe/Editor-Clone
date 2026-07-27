// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { HeadlessEditor, HEADLESS_EDITOR_DEFAULT_PLUGINS } from '@editor-clone/headless-editor';
import { Diagnostics } from '../src/index.js';

async function createEditor(config: Record<string, unknown> = {}): Promise<HeadlessEditor> {
	return HeadlessEditor.create({
		initialData: '<p>Secret text</p>',
		plugins: [...HEADLESS_EDITOR_DEFAULT_PLUGINS, Diagnostics],
		...config,
	});
}

function diagnostics(editor: HeadlessEditor): Diagnostics {
	return editor.plugins.get('Diagnostics') as Diagnostics;
}

describe('Diagnostics', () => {
	it('records command and model-change metadata without document text by default', async () => {
		const editor = await createEditor({ diagnostics: { now: () => '2026-06-20T00:00:00.000Z' } });

		editor.execute('bold');
		editor.model.change(writer => {
			const paragraph = editor.model.getRoot('main')!.getChild(0);
			if (!(paragraph instanceof model.Element)) throw new Error('expected first paragraph');
			writer.insertText('!', {}, paragraph, 'end');
		});

		const report = diagnostics(editor).createBugReport()!;
		expect(report.format).toBe('editor-clone-diagnostics-report');
		expect(report.documentText).toBeUndefined();
		expect(JSON.stringify(report)).not.toContain('Secret text');
		expect(report.recentEntries.map(entry => entry.type)).toContain('command');
		expect(report.recentEntries.map(entry => entry.type)).toContain('model-change');
		expect(report.recentEntries.find(entry => entry.type === 'command')?.commandName).toBe('bold');
		expect(
			report.recentEntries.find(entry => entry.type === 'model-change')?.operationSummaries?.[0],
		).toMatchObject({
			type: 'insert',
		});
		await editor.destroy();
	});

	it('captures sanitized command errors and rethrows the original failure', async () => {
		const editor = await createEditor({ diagnostics: { includeErrorStack: false } });

		expect(() => editor.execute('missing-command')).toThrow('Command not found');

		const report = diagnostics(editor).createBugReport()!;
		const errorEntry = report.recentEntries.find(entry => entry.type === 'error');
		expect(errorEntry?.commandName).toBe('missing-command');
		expect(errorEntry?.error).toMatchObject({ name: 'EditorCloneError', code: 'core:command-not-found' });
		expect(errorEntry?.error?.stack).toBeUndefined();
		await editor.destroy();
	});

	it('keeps a bounded recent-entry buffer', async () => {
		const editor = await createEditor({ diagnostics: { maxEntries: 2 } });

		editor.execute('bold');
		editor.execute('italic');
		editor.execute('underline');

		const report = diagnostics(editor).createBugReport()!;
		expect(report.recentEntries.map(entry => entry.commandName)).toEqual(['italic', 'underline']);
		await editor.destroy();
	});

	it('can explicitly include document text for opt-in local repro reports', async () => {
		const editor = await createEditor({ diagnostics: { includeDocumentText: true } });

		const report = diagnostics(editor).createBugReport()!;
		expect(report.documentText).toBe('<p>Secret text</p>');
		await editor.destroy();
	});

	it('can be disabled without wrapping editor.execute', async () => {
		const editor = await createEditor({ diagnostics: { enabled: false } });

		expect(diagnostics(editor).recorder).toBeNull();
		editor.execute('bold');
		expect(diagnostics(editor).createBugReport()).toBeNull();
		await editor.destroy();
	});
});
