// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { LINK_HREF, manualDecoratorAttribute } from '@editor-clone/link';
import { List } from '../../list/src/index.js';
import { IMAGE_BLOCK, IMAGE_INLINE, IMAGE_LINK_ATTRIBUTES } from '../src/constants.js';
import { Image, ImageLink } from '../src/index.js';
import { flushCommandRefresh, TestEditor } from './_helpers.js';

const PNG =
	'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AARQAFTAL7Ikf+WQAAAABJRU5ErkJggg==';

describe('ImageLink', () => {
	it('round-trips block image link through data output', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="image"><a href="https://example.com/banner"><img src="${PNG}" alt="Banner"></a></figure>`,
		);

		expect(editor.getData()).toBe(
			`<figure class="image"><a href="https://example.com/banner"><img src="${PNG}" alt="Banner"></a></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/banner');
		await editor.destroy();
	});

	it('row 8380 / reference-editor#7429: link command reads and updates a selected linked block image', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="image"><a href="https://example.com/banner"><img src="${PNG}" alt="Banner"></a></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		expect(editor.commands.get('link')?.isEnabled).toBe(true);
		expect(editor.commands.get('link')?.value).toMatchObject({ href: 'https://example.com/banner' });

		editor.execute('link', { href: 'https://example.com/updated' });

		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/updated');
		expect(editor.getData()).toBe(
			`<figure class="image"><a href="https://example.com/updated"><img src="${PNG}" alt="Banner"></a></figure>`,
		);
		await editor.destroy();
	});

	it('row 14607 / reference-editor#16637: read-only linked images activate the wrapped link on a single click', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="image image-style-side"><a href="https://www.youtube.com/"><img style="aspect-ratio:50/35;" src="${PNG}" width="50" height="35" alt="Youtube"></a></figure>`,
		);
		editor.enableReadOnlyMode('row-14607');

		const anchor = document.createElement('a');
		anchor.setAttribute('href', 'https://www.youtube.com/');
		const img = document.createElement('img');
		img.src = PNG;
		img.alt = 'Youtube';
		anchor.append(img);
		const click = new MouseEvent('click', { button: 0, bubbles: true, cancelable: true });
		Object.defineProperty(click, 'target', { configurable: true, value: img });
		const originalOpen = globalThis.open;
		const open = vi.fn();

		try {
			globalThis.open = open as unknown as typeof globalThis.open;
			editor.editing.view.fire('click', click);

			expect(click.defaultPrevented).toBe(true);
			expect(open).toHaveBeenCalledWith('https://www.youtube.com', undefined, undefined);
		} finally {
			if (originalOpen) globalThis.open = originalOpen;
			else delete (globalThis as { open?: unknown }).open;
			await editor.destroy();
		}
	});

	it('row 9098 / reference-editor#8401: unlink command removes a selected linked block image without crashing', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="image"><a href="https://example.com/banner"><img src="${PNG}" alt="Banner"></a></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		expect(editor.commands.get('unlink')?.isEnabled).toBe(true);
		expect(() => editor.execute('unlink')).not.toThrow();
		expect(image.getAttribute(LINK_HREF)).toBeUndefined();
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="Banner"></figure>`);
		await editor.destroy();
	});

	it('row 7433 / reference-editor#6000: inserting a top-level linked image creates a linked block image', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.data.insertHtml(
			`<a href="http://spaces.test/original.png"><img src="${PNG}" alt="" width="300" height="208" class="alignnone size-medium wp-image-864"></a>`,
		);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(LINK_HREF)).toBe('http://spaces.test/original.png');
		const data = editor.getData();
		expect(data).toContain('<figure class="image"><a href="http://spaces.test/original.png"><img ');
		expect(data).toContain(`src="${PNG}"`);
		expect(data).toContain('width="300"');
		expect(data).toContain('height="208"');
		expect(data).toContain('alt=""');
		await editor.destroy();
	});

	it('round-trips inline image link through data output', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<p><a href="https://example.com/click"><img src="${PNG}" alt="Clickable"></a></p>`,
		);

		expect(editor.getData()).toBe(
			`<p><a href="https://example.com/click"><img src="${PNG}" alt="Clickable"></a></p>`,
		);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const image = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/click');
		await editor.destroy();
	});

	it('linkImage command applies and removes href on a selected block image', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('linkImage', { href: 'https://example.com/promo' });
		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/promo');
		expect(editor.getData()).toContain('<a href="https://example.com/promo">');

		editor.execute('linkImage', { href: null });
		expect(image.getAttribute(LINK_HREF)).toBeUndefined();
		expect(editor.getData()).not.toContain('<a href=');
		await editor.destroy();
	});

	it('row 13995 / reference-editor#15617: loading ImageLink before Image does not crash or miss image schema', async () => {
		const editor = await TestEditor.create({}, [ImageLink, Image]);
		editor.setData(`<figure class="image"><img src="${PNG}" alt=""></figure>`);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		expect(editor.commands.get('linkImage')?.isEnabled).toBe(true);
		editor.execute('linkImage', { href: 'https://example.com/promo' });

		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/promo');
		expect(editor.getData()).toBe(
			`<figure class="image"><a href="https://example.com/promo"><img src="${PNG}" alt=""></a></figure>`,
		);
		await editor.destroy();
	});

	it('row 15453 / reference-editor#18265: link command removes manual properties from centered linked images', async () => {
		const editor = await TestEditor.create(
			{
				link: {
					decorators: {
						downloadable: {
							mode: 'manual',
							label: 'Downloadable',
							attributes: { download: 'download' },
						},
						openInNewTab: {
							mode: 'manual',
							label: 'Open in a new tab',
							attributes: { target: '_blank', rel: 'noopener noreferrer' },
						},
					},
				},
			},
			[...TestEditor.builtinPlugins, ImageLink],
		);
		editor.setData(
			`<figure class="image image-style-align-center"><a href="https://example.com/banner" download="download" target="_blank" rel="noopener noreferrer"><img src="${PNG}" alt="Banner"></a></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		expect(image.getAttribute(manualDecoratorAttribute('downloadable'))).toBe(true);
		expect(image.getAttribute(manualDecoratorAttribute('openInNewTab'))).toBe(true);

		editor.execute('link', {
			href: 'https://example.com/banner',
			decorators: { downloadable: false, openInNewTab: false },
		});

		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/banner');
		expect(image.hasAttribute(manualDecoratorAttribute('downloadable'))).toBe(false);
		expect(image.hasAttribute(manualDecoratorAttribute('openInNewTab'))).toBe(false);
		expect(editor.getData()).toBe(
			`<figure class="image"><a href="https://example.com/banner"><img src="${PNG}" alt="Banner"></a></figure>`,
		);
		await editor.destroy();
	});

	it('row 10762 / reference-editor#10800: unlink removes the anchor around an inline image when GHS is enabled', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'a', attributes: true, classes: true, styles: true }],
				},
			},
			[...TestEditor.builtinPlugins, GeneralHtmlSupport],
		);
		editor.setData(`<p><a href="https://example.com/click"><img src="${PNG}" alt="Clickable"></a></p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const image = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		editor.execute('unlink');

		expect(image.getAttribute(LINK_HREF)).toBeUndefined();
		expect(editor.getData()).toBe(`<p><img src="${PNG}" alt="Clickable"></p>`);
		await editor.destroy();
	});

	it('row 10779 / reference-editor#10828: manual link decorators survive upcast on linked inline images', async () => {
		const editor = await TestEditor.create({
			link: {
				decorators: {
					foobarize: {
						mode: 'manual',
						label: 'Foobarize',
						attributes: { foo: 'bar' },
					},
				},
			},
		});

		editor.setData(
			`<p><a href="https://example.com/text" foo="bar">text link</a> and ` +
				`<a href="https://example.com/image" foo="bar"><img src="${PNG}" alt="Clickable"></a></p>`,
		);

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const image = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;

		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/image');
		expect(image.getAttribute('linkDecorator:foobarize')).toBe(true);
		const data = editor.getData();
		expect(data).toContain('<a href="https://example.com/text" foo="bar">text link</a>');
		expect(data).toContain('<a foo="bar" href="https://example.com/image">');
		expect(data).toContain(`src="${PNG}"`);
		expect(data).toContain('alt="Clickable"');
		await editor.destroy();
	});

	it('row 10800 / reference-editor#10857: unlink removes automatic decorator wrappers from selected block images', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: true,
			},
		});
		editor.setData(
			`<figure class="image"><a href="https://example.com/banner"><img src="${PNG}" alt="Banner"></a></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		await flushCommandRefresh();

		const linkedData = editor.getData();
		expect(linkedData).toContain('<figure class="image"><a ');
		expect(linkedData).toContain('href="https://example.com/banner"');
		expect(linkedData).toContain('target="_blank"');
		expect(linkedData).toContain('rel="noopener noreferrer"');
		expect(linkedData).toContain(`src="${PNG}"`);
		expect(() => editor.execute('unlink')).not.toThrow();

		expect(image.getAttribute(LINK_HREF)).toBeUndefined();
		expect(editor.getData()).toBe(`<figure class="image"><img src="${PNG}" alt="Banner"></figure>`);
		await editor.destroy();
	});


	it('row 12231 / reference-editor#12831: linked block images survive setData(getData()) with GHS allow-all', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[...TestEditor.builtinPlugins, GeneralHtmlSupport],
		);
		editor.setData(`<figure class="image"><a href="https://example.com/banner"><img src="${PNG}" alt="Banner"></a></figure>`);

		const firstData = editor.getData();
		editor.setData(firstData);

		expect(editor.getData()).toBe(
			`<figure class="image"><a href="https://example.com/banner"><img src="${PNG}" alt="Banner"></a></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/banner');
		await editor.destroy();
	});

	it('row 13192 / reference-editor#14380: GHS attributes on image link wrappers survive round-trip', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'a', attributes: ['data-id'], classes: true, styles: { color: true } }],
				},
			},
			[...TestEditor.builtinPlugins, GeneralHtmlSupport],
		);
		editor.setData(
			`<figure class="image"><a href="https://example.com/banner" class="tracked cta" data-id="42" style="color: red"><img src="${PNG}" alt="Banner"></a></figure>`,
		);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/banner');
		expect(image.getAttribute(IMAGE_LINK_ATTRIBUTES)).toEqual({
			class: 'tracked cta',
			'data-id': '42',
			style: 'color: red',
		});
		expect(editor.getData()).toBe(
			`<figure class="image"><a class="tracked cta" data-id="42" style="color: red" href="https://example.com/banner"><img src="${PNG}" alt="Banner"></a></figure>`,
		);
		await editor.destroy();
	});

	it('row 13355 / reference-editor#14622: GHS does not steal href from linked block images', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: /.*/, attributes: true, classes: true, styles: true }],
				},
			},
			[...TestEditor.builtinPlugins, GeneralHtmlSupport],
		);

		editor.setData(`<figure class="image"><a href="test" data-id="1"><img src="${PNG}" alt="Google Play"></a></figure>`);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(LINK_HREF)).toBe('test');
		expect(image.getAttribute(IMAGE_LINK_ATTRIBUTES)).toEqual({ 'data-id': '1' });
		expect(editor.getData()).toBe(
			`<figure class="image"><a data-id="1" href="test"><img src="${PNG}" alt="Google Play"></a></figure>`,
		);
		await editor.destroy();
	});

	it('row 14625 / reference-editor#16658: reloading HTML keeps <a> tags inside image figures', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			`<figure class="image"><a href="https://example.com/image"><img src="${PNG}" alt="Linked image" width="50" height="35"></a></figure>`,
		);

		const first = editor.getData();
		editor.setData(first);

		expect(editor.getData()).toBe(
			`<figure class="image"><a href="https://example.com/image"><img src="${PNG}" alt="Linked image" width="50" height="35" loading="lazy"></a></figure>`,
		);
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.getAttribute(LINK_HREF)).toBe('https://example.com/image');
		await editor.destroy();
	});

	it('row 14662 / reference-editor#16718: a top-level anchor-wrapped image stays linked after ImageBlock upcast', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: true,
			},
		});

		editor.setData(
			`<a href="https://www.google.com" target="_blank" rel="noopener noreferrer"><img src="${PNG}" height="100px" width="100px" alt=""></a>`,
		);

		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(image.name).toBe(IMAGE_BLOCK);
		expect(image.getAttribute(LINK_HREF)).toBe('https://www.google.com');
		const data = editor.getData();
		expect(data).toContain('<figure class="image"><a ');
		expect(data).toContain('href="https://www.google.com"');
		expect(data).toContain('target="_blank"');
		expect(data).toContain('rel="noopener noreferrer"');
		expect(data).toContain(`src="${PNG}"`);
		expect(data).not.toContain('blob:');
		await editor.destroy();
	});

	it('row 14704 / reference-editor#16778: LinkImageEditing keeps an ImageBlock link inside a list item', async () => {
		const editor = await TestEditor.create(
			{
				link: {
					addTargetToExternalLinks: true,
				},
			},
			[...TestEditor.builtinPlugins, List],
		);

		editor.setData(
			`<ul><li><a href="https://reference-editor.com" target="_blank" rel="noopener noreferrer"><img src="${PNG}" height="100px" width="100px" alt=""></a></li></ul>`,
		);

		const data = editor.getData();
		expect(data).toContain('<ul><li>');
		expect(data).toContain('<figure class="image"><a ');
		expect(data).toContain('href="https://reference-editor.com"');
		expect(data).toContain('target="_blank"');
		expect(data).toContain('rel="noopener noreferrer"');
		expect(data).toContain(`src="${PNG}"`);
		expect(data).toContain('height="100px"');
		expect(data).toContain('width="100px"');
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		const image = [...item.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_BLOCK,
		) as model.Element;
		expect(image.getAttribute(LINK_HREF)).toBe('https://reference-editor.com');
		await editor.destroy();
	});

	it('disables linkImage for inline images', async () => {
		const editor = await TestEditor.create();
		editor.setData(`<p>A<img src="${PNG}" alt="inline">B</p>`);
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const inline = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === IMAGE_INLINE,
		) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(inline)));
		await flushCommandRefresh();

		expect(editor.commands.get('linkImage')?.isEnabled).toBe(false);
		await editor.destroy();
	});
});
