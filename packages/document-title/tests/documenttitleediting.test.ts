// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { DocumentTitleEditing, FullPageHtml, Heading, Paragraph, ParagraphEditing, TestEditor } from './_helpers.js';

describe('DocumentTitleEditing', () => {
	it('reads and preserves full-page title metadata', async () => {
		const editor = await TestEditor.create({ fullPageHtml: { enabled: true } }, [
			Paragraph,
			FullPageHtml,
			DocumentTitleEditing,
		]);
		editor.setData('<!doctype html><html><head><title>Original</title></head><body><p>Hello</p></body></html>');

		const plugin = editor.plugins.get('DocumentTitleEditing') as DocumentTitleEditing;
		expect(plugin.title).toBe('Original');
		expect(editor.getData()).toContain('<title>Original</title>');
		expect(editor.getData()).toContain('<p>Hello</p>');
		await editor.destroy();
	});

	it('updates full-page title through the documentTitle command', async () => {
		const editor = await TestEditor.create({ fullPageHtml: { enabled: true } }, [
			Paragraph,
			FullPageHtml,
			DocumentTitleEditing,
		]);
		editor.setData('<html><head><title>Old</title></head><body><p>Hello</p></body></html>');

		editor.execute('documentTitle', { title: 'New Title' });
		expect(editor.getData()).toContain('<title>New Title</title>');
		expect(editor.commands.get('documentTitle')?.get('value')).toBe('New Title');
		await editor.destroy();
	});

	it('inserts title into a previously empty full-page head', async () => {
		const editor = await TestEditor.create({ fullPageHtml: { enabled: true } }, [
			Paragraph,
			FullPageHtml,
			DocumentTitleEditing,
		]);
		editor.setData('<html><head></head><body><p>Hello</p></body></html>');

		editor.execute('documentTitle', { title: 'A < B & C' });
		expect(editor.getData()).toContain('<title>A &lt; B &amp; C</title>');
		expect(editor.getData()).toContain('<p>Hello</p>');
		await editor.destroy();
	});

	it('removes full-page title when command receives an empty title', async () => {
		const editor = await TestEditor.create({ fullPageHtml: { enabled: true } }, [
			Paragraph,
			FullPageHtml,
			DocumentTitleEditing,
		]);
		editor.setData('<html><head><title>Old</title></head><body><p>Hello</p></body></html>');

		editor.execute('documentTitle', { title: '' });
		expect((editor.plugins.get('DocumentTitleEditing') as DocumentTitleEditing).title).toBeNull();
		expect(editor.getData()).not.toContain('<title>');
		await editor.destroy();
	});

	it('infers title from the first heading while no manual title is set', async () => {
		const updates: Array<string | null> = [];
		const editor = await TestEditor.create(
			{ documentTitle: { onUpdate: (title: string | null) => updates.push(title) } },
			[ParagraphEditing, Heading, DocumentTitleEditing],
		);
		editor.setData('<h2>Launch Plan</h2><p>Body</p>');
		await new Promise<void>(resolve => queueMicrotask(resolve));

		const plugin = editor.plugins.get('DocumentTitleEditing') as DocumentTitleEditing;
		expect(plugin.title).toBe('Launch Plan');
		expect(updates).toContain('Launch Plan');
		await editor.destroy();
	});

	it('keeps manual title stable when heading changes later', async () => {
		const editor = await TestEditor.create({}, [ParagraphEditing, Heading, DocumentTitleEditing]);
		editor.setData('<h2>First</h2>');
		editor.execute('documentTitle', 'Manual');

		const heading = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(heading));
			writer.insertText('Changed', heading, 0);
		});
		await new Promise<void>(resolve => queueMicrotask(resolve));

		expect((editor.plugins.get('DocumentTitleEditing') as DocumentTitleEditing).title).toBe('Manual');
		await editor.destroy();
	});
});
