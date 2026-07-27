// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import {
	RICH_EMBED_CARD_COMMAND,
	RICH_EMBED_CARD_MARKER,
	RICH_EMBED_CARD_MODEL,
	RICH_EMBED_CARD_TITLE_ATTRIBUTE,
	RICH_EMBED_CARD_URL_ATTRIBUTE,
	RichEmbedCard,
	RichEmbedCardEditing,
	normalizePastedRichCardUrl,
	normalizeRichCardImage,
	normalizeRichCardTitle,
	normalizeRichCardUrl,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

const CARD_URL = 'https://example.test/articles/intro';
const CARD_IMAGE = 'https://example.test/og/intro.jpg';

function createPlainPasteEvent(text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}

async function flushAsyncPaste(): Promise<void> {
	await Promise.resolve();
	await Promise.resolve();
}

describe('RichEmbedCard', () => {
	it('normalizes safe card URLs and text while rejecting scriptable sources', () => {
		expect(normalizeRichCardUrl(' https://example.test/path ')).toBe('https://example.test/path');
		expect(normalizeRichCardUrl('/local/card')).toBe('/local/card');
		expect(normalizePastedRichCardUrl('/local/card')).toBeNull();
		expect(normalizeRichCardUrl('javascript:alert(1)')).toBeNull();
		expect(normalizeRichCardUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
		expect(normalizeRichCardUrl('//example.test/card')).toBeNull();
		expect(normalizeRichCardUrl('/uploads/%2e%2e/secret')).toBeNull();
		expect(normalizeRichCardImage('https://example.test/og.png')).toBe('https://example.test/og.png');
		expect(normalizeRichCardImage('data:image/svg+xml,<svg></svg>')).toBeNull();
		expect(normalizeRichCardTitle('  Hello\nWorld\u0000 ')).toBe('Hello World');
	});

	it('registers rich card schema and command', async () => {
		const editor = await TestEditor.create({}, [Paragraph, RichEmbedCardEditing]);
		expect(editor.model.schema.isRegistered(RICH_EMBED_CARD_MODEL)).toBe(true);
		expect(editor.model.schema.isBlock(RICH_EMBED_CARD_MODEL)).toBe(true);
		expect(editor.model.schema.isObject(RICH_EMBED_CARD_MODEL)).toBe(true);
		expect(editor.model.schema.checkAttribute(RICH_EMBED_CARD_MODEL, RICH_EMBED_CARD_URL_ATTRIBUTE)).toBe(true);
		expect(editor.commands.get(RICH_EMBED_CARD_COMMAND)).toBeTruthy();
		await editor.destroy();
	});

	it('inserts metadata-backed cards as sanitized fallback HTML and editing widgets', async () => {
		const editor = await TestEditor.create({}, [Paragraph, RichEmbedCardEditing]);
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		await editor.execute(RICH_EMBED_CARD_COMMAND, {
			url: CARD_URL,
			title: 'Intro Article',
			description: 'A compact summary',
			image: CARD_IMAGE,
			provider: 'Example',
		});

		const card = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(card.name).toBe(RICH_EMBED_CARD_MODEL);
		expect(card.getAttribute(RICH_EMBED_CARD_URL_ATTRIBUTE)).toBe(CARD_URL);
		expect(card.getAttribute(RICH_EMBED_CARD_TITLE_ATTRIBUTE)).toBe('Intro Article');
		const html = editor.getData();
		expect(html).toContain(`<figure class="rich-embed-card" ${RICH_EMBED_CARD_MARKER}="true"`);
		expect(html).toContain(`data-card-url="${CARD_URL}"`);
		expect(html).toContain(`data-card-image="${CARD_IMAGE}"`);
		expect(html).toContain(`<a class="rich-embed-card__title" href="${CARD_URL}">Intro Article</a>`);
		expect(html).not.toContain('<script');

		const wrapper = findViewElement(editor.editing.view.getRoot('main')!, element =>
			(element.getAttribute('class') ?? '').split(/\s+/).includes('editor-rich-embed-card'),
		);
		expect(wrapper?.getAttribute(RICH_EMBED_CARD_MARKER)).toBe('true');
		const editingImage = findViewElement(wrapper!, element => element.name === 'img');
		expect(editingImage?.getAttribute('src')).toMatch(/^data:image\/gif;base64,/);
		expect(editingImage?.getAttribute('data-preview-src')).toBe(CARD_IMAGE);
		await editor.destroy();
	});

	it('resolves metadata through the integrator hook before inserting a card', async () => {
		const resolver = vi.fn(async ({ url }: { url: string }) => ({
			title: `Resolved ${url}`,
			description: 'Resolved description',
			image: 'javascript:alert(1)',
			provider: 'Resolver',
		}));
		const editor = await TestEditor.create({ richEmbedCard: { metadataResolver: resolver } }, [
			Paragraph,
			RichEmbedCardEditing,
		]);

		await editor.execute(RICH_EMBED_CARD_COMMAND, { url: CARD_URL });
		expect(resolver).toHaveBeenCalledWith({ url: CARD_URL });
		const card = findModelChild(editor, RICH_EMBED_CARD_MODEL)!;
		expect(card.name).toBe(RICH_EMBED_CARD_MODEL);
		expect(card.getAttribute(RICH_EMBED_CARD_TITLE_ATTRIBUTE)).toBe(`Resolved ${CARD_URL}`);
		expect(editor.getData()).not.toContain('javascript:alert');
		await editor.destroy();
	});

	it('degrades command insertion to a plain link-shaped paragraph when metadata is missing', async () => {
		const editor = await TestEditor.create({}, [Paragraph, RichEmbedCardEditing]);
		await editor.execute(RICH_EMBED_CARD_COMMAND, { url: CARD_URL });
		expect(editor.model.getRoot('main')!.getChild(0)?.name).toBe('paragraph');
		expect(editor.getData()).toBe(`<p></p><p>${CARD_URL}</p>`);
		await editor.destroy();
	});

	it('converts pasted single URLs to cards when resolver metadata exists', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				richEmbedCard: {
					metadataResolver: () => ({
						title: 'Pasted title',
						description: 'Pasted description',
						provider: 'Paste',
					}),
				},
			},
			[Paragraph, RichEmbedCardEditing],
		);
		const event = createPlainPasteEvent(CARD_URL);

		editor.editing.view.fire('paste', event);
		await flushAsyncPaste();

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.model.getRoot('main')!.getChild(1)?.name).toBe(RICH_EMBED_CARD_MODEL);
		expect(editor.getData()).toContain('Pasted title');
		await editor.destroy();
	});

	it('degrades pasted single URLs to normal text when resolver metadata is missing', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' }, [Paragraph, RichEmbedCardEditing]);
		const event = createPlainPasteEvent(CARD_URL);

		editor.editing.view.fire('paste', event);
		await flushAsyncPaste();

		expect(event.preventDefault).toHaveBeenCalledTimes(1);
		expect(editor.getData()).toBe(`<p></p><p>${CARD_URL}</p>`);
		await editor.destroy();
	});

	it('does not steal URL paste while content is selected for replacement', async () => {
		const editor = await TestEditor.create({}, [Paragraph, RichEmbedCardEditing]);
		editor.setData('<p>Replace me entirely</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});
		const event = createPlainPasteEvent(CARD_URL);

		editor.editing.view.fire('paste', event);
		await flushAsyncPaste();

		expect(event.preventDefault).not.toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>Replace me entirely</p>');
		await editor.destroy();
	});

	it('round-trips rich card HTML through upcast and downcast', async () => {
		const editor = await TestEditor.create({}, [Paragraph, RichEmbedCardEditing]);
		editor.setData(
			`<figure class="rich-embed-card" data-editor-clone-rich-embed-card="true" data-card-url="${CARD_URL}" data-card-title="Intro" data-card-description="Desc" data-card-image="${CARD_IMAGE}" data-card-provider="Example"><img src="${CARD_IMAGE}"><a href="${CARD_URL}">Intro</a></figure>`,
		);
		const card = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(card.name).toBe(RICH_EMBED_CARD_MODEL);
		expect(card.getAttribute(RICH_EMBED_CARD_URL_ATTRIBUTE)).toBe(CARD_URL);
		expect(card.getAttribute(RICH_EMBED_CARD_TITLE_ATTRIBUTE)).toBe('Intro');
		expect(editor.getData()).toContain('data-card-provider="Example"');
		await editor.destroy();
	});

	it('registers a rich card toolbar component and pre-fills selected card values', async () => {
		const editor = await TestEditor.create({}, [Paragraph, RichEmbedCard]);
		expect(editor.ui.componentFactory.has(RICH_EMBED_CARD_COMMAND)).toBe(true);
		await editor.execute(RICH_EMBED_CARD_COMMAND, {
			url: CARD_URL,
			title: 'Intro Article',
			description: 'A compact summary',
			image: CARD_IMAGE,
			provider: 'Example',
		});
		const card = findModelChild(editor, RICH_EMBED_CARD_MODEL)!;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(card)));

		const dialog = editor.ui.componentFactory.create(RICH_EMBED_CARD_COMMAND) as {
			render: () => void;
			open: () => void;
			element: HTMLElement | null;
		};
		dialog.render();
		dialog.open();
		expect((dialog.element?.querySelector('input[aria-label="Rich card URL"]') as HTMLInputElement).value).toBe(
			CARD_URL,
		);
		expect((dialog.element?.querySelector('input[aria-label="Rich card title"]') as HTMLInputElement).value).toBe(
			'Intro Article',
		);
		expect(
			(dialog.element?.querySelector('input[aria-label="Rich card image URL"]') as HTMLInputElement).value,
		).toBe(CARD_IMAGE);
		await editor.destroy();
	});
});

function findViewElement(
	root: view.ViewElement,
	predicate: (element: view.ViewElement) => boolean,
): view.ViewElement | null {
	if (predicate(root)) return root;
	for (const child of root.getChildren()) {
		if (!(child instanceof view.ViewElement)) continue;
		const found = findViewElement(child, predicate);
		if (found) return found;
	}
	return null;
}

function findModelChild(editor: TestEditor, name: string): model.Element | null {
	for (const child of editor.model.getRoot('main')!.getChildren()) {
		if (child instanceof model.Element && child.name === name) return child;
	}
	return null;
}
