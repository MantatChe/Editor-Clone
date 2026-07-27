// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../../clipboard/src/index.js';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Table } from '../../table/src/index.js';
import {
	MEDIA_EMBED_CLASS,
	MEDIA_EMBED_COMMAND,
	MEDIA_EMBED_MARKER,
	MEDIA_EMBED_MODEL,
	MEDIA_PROVIDER_ATTRIBUTE,
	MEDIA_URL_ATTRIBUTE,
	MediaEmbed,
	MediaEmbedEditing,
	DEFAULT_MEDIA_EMBED_PROVIDERS,
	installMediaEmbedStyles,
	resolveMediaEmbed,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

const YOUTUBE_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
const VIMEO_URL = 'https://vimeo.com/123456789';

function createPlainPasteEvent(text: string): ClipboardEvent {
	return {
		preventDefault: vi.fn(),
		clipboardData: {
			getData: (type: string) => (type === 'text/plain' ? text : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('installMediaEmbedStyles', () => {
	it('installs widget stylesheet rules', () => {
		installMediaEmbedStyles();
		const style = document.getElementById('editor-clone-media-embed-styles');
		expect(style?.textContent).toContain('editor-media-embed');
	});
});

describe('MediaEmbedEditing', () => {
	it('registers a block object schema element', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbedEditing]);
		const schema = editor.model.schema;
		expect(schema.isRegistered(MEDIA_EMBED_MODEL)).toBe(true);
		expect(schema.isBlock(MEDIA_EMBED_MODEL)).toBe(true);
		expect(schema.isObject(MEDIA_EMBED_MODEL)).toBe(true);
		await editor.destroy();
	});

	it('inserts a media embed from a supported URL', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbedEditing]);
		editor.setData('<p>Intro</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.execute(MEDIA_EMBED_COMMAND, { url: YOUTUBE_URL });

		const embed = root.getChild(1) as model.Element;
		expect(embed.name).toBe(MEDIA_EMBED_MODEL);
		expect(embed.getAttribute(MEDIA_PROVIDER_ATTRIBUTE)).toBe('youtube');
		const html = editor.getData();
		expect(html).toContain(MEDIA_EMBED_CLASS);
		expect(html).toContain('youtube.com/embed/dQw4w9WgXcQ');
		await editor.destroy();
	});

	it('row 11314 / reference-editor#11566: plain YouTube URL paste creates a media embed instead of a link', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Clipboard, MediaEmbedEditing]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const event = createPlainPasteEvent(YOUTUBE_URL);

		editor.editing.view.fire('paste', event);

		expect(event.preventDefault).toHaveBeenCalled();
		expect(editor.getData()).toContain('class="media-embed"');
		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		expect(editor.getData()).not.toContain(`<a href="${YOUTUBE_URL}"`);
		await editor.destroy();
	});

	it('row 6277 / reference-editor#1684: inserting media into an empty placeholder paragraph removes the empty source block', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbedEditing]);
		editor.setData('<p></p>');
		const root = editor.model.getRoot('main')!;
		const emptyParagraph = root.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(emptyParagraph, 0)));

		editor.execute(MEDIA_EMBED_COMMAND, { url: YOUTUBE_URL });

		expect(root.childCount).toBe(1);
		expect((root.getChild(0) as model.Element).name).toBe(MEDIA_EMBED_MODEL);
		expect(editor.getData()).not.toContain('<p></p>');
		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		await editor.destroy();
	});

	it('row 8118 / reference-editor#6699: inserting media into a blank editor does not leave placeholder paragraphs', async () => {
		const editor = await TestEditor.create({ placeholder: 'Type here' }, [Paragraph, MediaEmbedEditing]);
		editor.setData('<p></p>');
		const emptyParagraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(emptyParagraph, 0)));

		editor.execute(MEDIA_EMBED_COMMAND, { url: YOUTUBE_URL });

		expect(editor.getData()).not.toContain('<p></p>');
		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		await editor.destroy();
	});

	it('row 5532 keeps media embed disabled inside table cells', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, MediaEmbedEditing]);
		editor.setData('<table><tr><td><p>Cell</p></td></tr></table>');
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});
		editor.commands.get(MEDIA_EMBED_COMMAND)?.refresh();

		expect(editor.commands.get(MEDIA_EMBED_COMMAND)?.isEnabled).toBe(false);
		editor.execute(MEDIA_EMBED_COMMAND, { url: YOUTUBE_URL });

		expect(editor.getData()).toBe('<table><tr><td><p>Cell</p></td></tr></table>');
		await editor.destroy();
	});

	it('row 8509 / reference-editor#7604: selected media in a table cell can update its URL', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, MediaEmbedEditing]);
		editor.setData(
			`<table><tr><td><div class="${MEDIA_EMBED_CLASS}" ${MEDIA_EMBED_MARKER}="true" data-url="${YOUTUBE_URL}" data-provider="youtube">` +
				'<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe></div></td></tr></table>',
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const embed = [...cell.getChildren()].find(
			child => child instanceof model.Element && child.name === MEDIA_EMBED_MODEL,
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(embed)));
		editor.commands.get(MEDIA_EMBED_COMMAND)?.refresh();

		expect(editor.commands.get(MEDIA_EMBED_COMMAND)?.isEnabled).toBe(true);

		editor.execute(MEDIA_EMBED_COMMAND, { url: VIMEO_URL });

		expect(embed.getAttribute(MEDIA_URL_ATTRIBUTE)).toBe(VIMEO_URL);
		expect(embed.getAttribute(MEDIA_PROVIDER_ATTRIBUTE)).toBe('vimeo');
		expect(editor.getData()).toContain('player.vimeo.com/video/123456789');
		await editor.destroy();
	});

	it('row 11192 / reference-editor#11386: inserting media inside a list item keeps the embed in that item', async () => {
		const { List } = await import('../../list/src/index.js');
		const editor = await TestEditor.create({}, [Paragraph, List, MediaEmbedEditing]);
		editor.setData('<ul><li><p>Before</p></li><li>After</li></ul>');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const paragraph = item.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(MEDIA_EMBED_COMMAND, { url: YOUTUBE_URL });

		const embed = item.getChild(1) as model.Element;
		expect(embed.name).toBe(MEDIA_EMBED_MODEL);
		expect(editor.getData()).toContain('<ul><li><p>Before</p><div class="media-embed"');
		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		expect(editor.getData()).toContain('</div></li><li>After</li></ul>');
		await editor.destroy();
	});

	it('row 11200 / reference-editor#11396: iframe sandbox does not combine allow-scripts with allow-same-origin', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbedEditing]);
		editor.setData('<p>Intro</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(MEDIA_EMBED_COMMAND, { url: YOUTUBE_URL });

		const data = editor.getData();
		expect(data).toContain('sandbox="allow-scripts allow-popups allow-presentation"');
		expect(data).not.toContain('allow-same-origin');
		await editor.destroy();
	});

	it('does not call custom provider iframe resolver more than once for one inserted URL (#2779 corpus replay)', async () => {
		let calls = 0;
		const editor = await TestEditor.create(
			{
				mediaEmbed: {
					previewInEditing: true,
					providers: [
						{
							id: 'custom',
							name: 'Custom',
							test: (url: URL) => url.hostname === 'media.example.test',
							getIframeSrc: (url: URL) => {
								calls++;
								return `https://media.example.test/embed${url.pathname}`;
							},
						},
					],
				},
			},
			[Paragraph, MediaEmbedEditing],
		);
		editor.setData('<p>Intro</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.execute(MEDIA_EMBED_COMMAND, { url: 'https://media.example.test/item-1' });

		expect(calls).toBe(1);
		expect(editor.getData()).toContain('https://media.example.test/embed/item-1');
		expect(calls).toBe(1);
		await editor.destroy();
	});

	it('row 12097 / reference-editor#12643: CK-style extraProviders keep RegExp URL matching and HTML iframe output', async () => {
		const editor = await TestEditor.create(
			{
				mediaEmbed: {
					extraProviders: [
						{
							name: 'test',
							url: /^test\.abc(.*)/,
							html: (match: RegExpMatchArray) =>
								`<div><iframe src="https://test.abc${match[1]}" allowfullscreen></iframe></div>`,
						},
					],
				},
			},
			[Paragraph, MediaEmbedEditing],
		);
		editor.setData('<p>Intro</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(MEDIA_EMBED_COMMAND, { url: 'https://test.abc/video-1' });

		expect(editor.getData()).toContain('data-provider="test"');
		expect(editor.getData()).toContain('src="https://test.abc/video-1"');
		await editor.destroy();
	});

	it('row 14530 / reference-editor#16504: extraProviders can override default provider resolution', async () => {
		const editor = await TestEditor.create(
			{
				mediaEmbed: {
					extraProviders: [
						{
							id: 'custom-instagram',
							name: 'Custom Instagram',
							test: (url: URL) => url.hostname === 'www.instagram.com',
							getIframeSrc: () => 'https://embed.example.test/custom-instagram',
						},
					],
				},
			},
			[Paragraph, MediaEmbedEditing],
		);

		editor.execute(MEDIA_EMBED_COMMAND, { url: 'https://www.instagram.com/p/ABC123/' });

		expect(editor.getData()).toContain('data-provider="custom-instagram"');
		expect(editor.getData()).toContain('src="https://embed.example.test/custom-instagram"');
		expect(editor.getData()).not.toContain('instagram.com/p/ABC123/embed');
		await editor.destroy();
	});

	it('recognizes Google Maps shared URL variants (#2762 corpus replay)', () => {
		const urls = [
			'https://www.google.com/maps/place/the upstream vendor/@52.2551735,20.986658,18z/data=!4m13',
			'https://maps.google.com/?cid=15466752940393540901',
			'https://goo.gl/maps/f1TKzBWv1wx',
			'https://maps.app.goo.gl/TbE48BEThGu4VeAu7',
		];

		for (const url of urls) {
			const resolution = resolveMediaEmbed(url, DEFAULT_MEDIA_EMBED_PROVIDERS);

			expect(resolution?.provider).toBe('googleMaps');
			expect(resolution?.iframeSrc).toContain('maps.google.com/maps?');
			expect(resolution?.iframeSrc).toContain('output=embed');
		}
	});

	it('row 13991 / reference-editor#15610: YouTube share URLs keep timestamps after si parameters', () => {
		const resolution = resolveMediaEmbed(
			'https://youtu.be/X4rVkCuTvzY?si=8WwKLx9NOnOCxS_b&t=103',
			DEFAULT_MEDIA_EMBED_PROVIDERS,
		);

		expect(resolution?.provider).toBe('youtube');
		expect(resolution?.iframeSrc).toBe('https://www.youtube.com/embed/X4rVkCuTvzY?start=103');
	});

	it('row 14868 / reference-editor#17090: YouTube Shorts URLs resolve and paste as media embeds', async () => {
		const shortsUrl = 'https://www.youtube.com/shorts/abc123XYZ_9?t=42';
		const resolution = resolveMediaEmbed(shortsUrl, DEFAULT_MEDIA_EMBED_PROVIDERS);

		expect(resolution?.provider).toBe('youtube');
		expect(resolution?.iframeSrc).toBe('https://www.youtube.com/embed/abc123XYZ_9?start=42');

		const editor = await TestEditor.create({}, [Paragraph, Clipboard, MediaEmbedEditing]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.editing.view.fire('paste', createPlainPasteEvent(shortsUrl));

		expect(editor.getData()).toContain('youtube.com/embed/abc123XYZ_9?start=42');
		await editor.destroy();
	});

	it('can render a no-network editing placeholder while preserving data iframe output', async () => {
		const editor = await TestEditor.create({ mediaEmbed: { previewInEditing: false } }, [
			Paragraph,
			MediaEmbedEditing,
		]);
		editor.setData('<p>Intro</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.execute(MEDIA_EMBED_COMMAND, { url: YOUTUBE_URL });

		const viewRoot = editor.editing.view.getRoot('main')!;
		const mediaView = findViewElement(viewRoot, element =>
			(element.getAttribute('class') ?? '').split(/\s+/).includes('editor-media-embed'),
		);
		expect(mediaView).toBeTruthy();
		expect(findViewElement(mediaView!, element => element.name === 'iframe')).toBeNull();
		expect(
			findViewElement(mediaView!, element =>
				(element.getAttribute('class') ?? '').split(/\s+/).includes('editor-media-embed-placeholder'),
			),
		).toBeTruthy();
		expect(editor.getData()).toContain('<iframe');
		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		await editor.destroy();
	});

	it('renders preview iframes while preserving the provider URL in the editing view', async () => {
		const editor = await TestEditor.create({ mediaEmbed: { previewInEditing: true } }, [
			Paragraph,
			MediaEmbedEditing,
		]);
		editor.setData('<p>Intro</p>');
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});

		editor.execute(MEDIA_EMBED_COMMAND, { url: YOUTUBE_URL });

		const viewRoot = editor.editing.view.getRoot('main')!;
		const iframe = findViewElement(viewRoot, element => element.name === 'iframe');
		expect(iframe?.getAttribute('src')).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ');
		expect(iframe?.getAttribute('srcdoc')).toContain('youtube media embed');
		expect(iframe?.getAttribute('data-preview-src')).toBe('https://www.youtube.com/embed/dQw4w9WgXcQ');
		expect(editor.getData()).toContain('src="https://www.youtube.com/embed/dQw4w9WgXcQ"');
		await editor.destroy();
	});

	it('round-trips serialized media embed HTML', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbedEditing]);
		const input =
			`<div class="${MEDIA_EMBED_CLASS}" ${MEDIA_EMBED_MARKER}="true" data-url="${YOUTUBE_URL}" data-provider="youtube">` +
			'<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" frameborder="0" allowfullscreen loading="lazy"></iframe></div>';
		editor.setData(`<p>Before</p>${input}`);
		const root = editor.model.getRoot('main')!;
		expect((root.getChild(1) as model.Element).name).toBe(MEDIA_EMBED_MODEL);
		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		await editor.destroy();
	});

	it('row 11446 / reference-editor#11741: preserves GHS-allowed media embed attributes in data and editing views', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
				mediaEmbed: { previewInEditing: false },
			},
			[Paragraph, MediaEmbedEditing, GeneralHtmlSupport],
		);
		editor.setData(
			`<figure class="media custom-media" style="width:300px" data-custom="kept"><oembed url="${YOUTUBE_URL}"></oembed></figure>`,
		);

		const root = editor.model.getRoot('main')!;
		const embed = root.getChild(0) as model.Element;
		expect(embed.name).toBe(MEDIA_EMBED_MODEL);

		const editingRoot = editor.editing.view.getRoot('main')!;
		const mediaView = findViewElement(editingRoot, element =>
			(element.getAttribute('class') ?? '').split(/\s+/).includes('editor-media-embed'),
		);
		expect(mediaView?.getAttribute('class')).toContain('custom-media');
		expect(mediaView?.getAttribute('style')).toBe('width:300px');
		expect(mediaView?.getAttribute('data-custom')).toBe('kept');

		const data = editor.getData();
		expect(data).toContain('custom-media');
		expect(data).toContain('style="width:300px"');
		expect(data).toContain('data-custom="kept"');
		await editor.destroy();
	});

	it('keeps following siblings after setData(getData()) round-trip', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbedEditing]);
		const input =
			`<div class="${MEDIA_EMBED_CLASS}" ${MEDIA_EMBED_MARKER}="true" data-url="${YOUTUBE_URL}" data-provider="youtube">` +
			'<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" frameborder="0" allowfullscreen loading="lazy"></iframe></div>';
		editor.setData(`<p>Before</p>${input}<p>After</p>`);

		const first = editor.getData();
		expect(first).toContain('</iframe>');
		expect(first).toContain('<p>After</p>');

		editor.setData(first);

		expect(editor.getData()).toContain('<p>After</p>');
		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		await editor.destroy();
	});

	it('upcasts marker-only media embed HTML with its data URL intact', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbedEditing]);
		editor.setData(`<p>Before</p><div ${MEDIA_EMBED_MARKER}="true" data-url="${YOUTUBE_URL}"></div><p>After</p>`);
		const root = editor.model.getRoot('main')!;
		const embed = root.getChild(1) as model.Element;

		expect(embed.name).toBe(MEDIA_EMBED_MODEL);
		expect(embed.getAttribute(MEDIA_URL_ATTRIBUTE)).toBe(YOUTUBE_URL);
		expect(embed.getAttribute(MEDIA_PROVIDER_ATTRIBUTE)).toBe('youtube');
		expect(editor.getData()).toContain(MEDIA_EMBED_MARKER);
		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		await editor.destroy();
	});

	it('registers a toolbar dialog bound to the command', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbed]);
		expect(editor.ui.componentFactory.has(MEDIA_EMBED_COMMAND)).toBe(true);
		const dialog = editor.ui.componentFactory.create(MEDIA_EMBED_COMMAND);
		dialog.render();
		expect(dialog.element?.querySelector('button[aria-label="Media embed"]')).toBeTruthy();
		await editor.destroy();
	});

	it('row 11758 / reference-editor#12186: adding media embed from toolbar returns focus to the editable', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbed]);
		editor.setData('<p>Intro</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		const dialog = editor.ui.componentFactory.create(MEDIA_EMBED_COMMAND);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Media embed"]')!.click();
		const input = dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Media URL"]')!;
		input.value = YOUTUBE_URL;
		expect(document.activeElement).toBe(input);

		dialog.element!.querySelector<HTMLButtonElement>('button[aria-label="Insert media embed"]')!.click();

		expect(editor.getData()).toContain('youtube.com/embed/dQw4w9WgXcQ');
		expect(document.activeElement).toBe(editor.ui.view.editableView.element);
		dialog.destroy();
		await editor.destroy();
	});

	it('row 7751 / reference-editor#6333: creating two mediaEmbed toolbar items does not rebind one dialog instance', async () => {
		const editor = await TestEditor.create({}, [Paragraph, MediaEmbed]);

		expect(() => {
			const first = editor.ui.componentFactory.create(MEDIA_EMBED_COMMAND);
			const second = editor.ui.componentFactory.create(MEDIA_EMBED_COMMAND);
			first.render();
			second.render();
		}).not.toThrow();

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
