// SPDX-License-Identifier: MIT

import { describe, expect, it, vi } from 'vitest';
import { Alignment } from '../../alignment/src/index.js';
import { BoldEditing } from '@editor-clone/basic-styles';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Clipboard } from '../../clipboard/src/index.js';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { HardBreak } from '../../hard-break/src/index.js';
import { ImageEditing } from '../../image/src/index.js';
import { Undo } from '../../undo/src/index.js';
import { LinkEditing, LinkUI, AutoLink, LINK_HREF, manualDecoratorAttribute, normalizeLinkHref } from '../src/index.js';
import { TodoList } from '../../todo-list/src/index.js';
import { Typing } from '../../typing/src/index.js';
import LinkDialogView from '../src/linkdialogview.js';
import { TestEditor } from './_helpers.js';

function keyEvent(key: string): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
}

function createPasteEvent(html: string, plain = ''): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : type === 'text/plain' ? plain : ''),
		},
	} as unknown as ClipboardEvent;
}

describe('Link', () => {
	it('normalizes safe URLs and rejects executable schemes', () => {
		expect(normalizeLinkHref('example.com')).toBe('https://example.com');
		expect(normalizeLinkHref('#section-1')).toBe('#section-1');
		expect(normalizeLinkHref('/docs/page')).toBe('/docs/page');
		expect(normalizeLinkHref('relative-page')).toBe('relative-page');
		expect(normalizeLinkHref('tel:+1-555-0100')).toBe('tel:+1-555-0100');
		expect(normalizeLinkHref('javascript:alert(1)')).toBeNull();
		expect(normalizeLinkHref('data:text/html,boom')).toBeNull();
	});

	it('row 15603 / quill#2465: keeps file protocol links intact', () => {
		expect(normalizeLinkHref('file:///Users/Shared/report.txt')).toBe('file:///Users/Shared/report.txt');
		expect(normalizeLinkHref('file://C:/Temp/report.txt')).toBe('file://C:/Temp/report.txt');
	});

	it('row 15603 / quill#2465: applying a file link keeps file:// in serialized output', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Open report</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 11)),
			);
		});

		editor.execute('link', { href: 'file:///Users/Shared/report.txt' });
		await Promise.resolve();

		expect(editor.getData()).toContain('href="file:///Users/Shared/report.txt"');
		expect(editor.getData()).not.toContain('about:blank');
		await editor.destroy();
	});

	it('row 12819 / reference-editor#13781: default protocol recognizes Cyrillic domains', () => {
		expect(normalizeLinkHref('пример.рф')).toBe('https://пример.рф');
		expect(normalizeLinkHref('www.пример.рф/путь')).toBe('https://www.пример.рф/путь');
	});

	it('row 15267 / reference-editor#17918: mail address link action keeps mailto only in href, not label', async () => {
		expect(normalizeLinkHref('test@example.org')).toBe('mailto:test@example.org');

		const editor = await TestEditor.create();
		editor.setData('<p><a href="mailto:old@example.org">old@example.org</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 3));
		});
		editor.execute('link', { href: 'new@example.org' });
		await Promise.resolve();

		expect(editor.getData()).toBe('<p><a href="mailto:new@example.org">new@example.org</a></p>');
		await editor.destroy();
	});

	it('row 15391 / reference-editor#18156: phone-number link actions infer tel: instead of treating the number as a relative URL', async () => {
		expect(normalizeLinkHref('1234567890')).toBe('tel:1234567890');
		expect(normalizeLinkHref('+1 (555) 010-0000')).toBe('tel:+15550100000');

		const editor = await TestEditor.create();
		editor.setData('<p>Call 1234567890</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 5), writer.createPositionAt(paragraph, 15)),
			);
		});

		editor.execute('link', { href: '1234567890' });
		await Promise.resolve();

		expect(editor.getData()).toBe('<p>Call <a href="tel:1234567890">1234567890</a></p>');
		await editor.destroy();
	});

	it('row 14695 / reference-editor#16768: percent-encoded URL query data is not mojibake-decoded', async () => {
		const encodedHref = 'https://example.test/search?q=%EF%BD%B6%EF%BE%9E%EF%BD%B8%EF%BD%BC%EF%BD%AD%E9%83%A8';
		const editor = await TestEditor.create();

		expect(normalizeLinkHref(encodedHref)).toBe(encodedHref);
		editor.setData(`<p><a href="${encodedHref}">encoded</a></p>`);

		expect(editor.getData()).toBe(
			`<p><a href="${encodedHref}" target="_blank" rel="noopener noreferrer">encoded</a></p>`,
		);
		await editor.destroy();
	});

	it('row 24435 / tinymce#1651: relative query-string href preserves embedded absolute URL slashes', async () => {
		const href = 'nav.php?link=http://somewhere.com/';
		const editor = await TestEditor.create();

		expect(normalizeLinkHref(href)).toBe(href);
		editor.setData('<p>target</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(paragraph));
		});

		editor.execute('link', { href });

		expect(editor.getData()).toBe('<p><a href="nav.php?link=http://somewhere.com/">target</a></p>');
		await editor.destroy();
	});

	it('extends text schema with linkHref', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing]);
		expect(editor.model.schema.checkAttribute('$text', LINK_HREF)).toBe(true);
		await editor.destroy();
	});

	it('applies link command to selected text and serializes anchor', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 11)),
			);
		});

		editor.execute('link', { href: 'example.com' });
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<p>Hello <a href="https://example.com" target="_blank" rel="noopener noreferrer">world</a></p>',
		);
		expect(editor.model.selection.getAttribute(LINK_HREF)).toBeUndefined();
		expect(editor.commands.get('link')?.value).toMatchObject({ href: 'https://example.com' });
		await editor.destroy();
	});

	it('row 15119 / reference-editor#17606: editing a partially selected link updates the whole contiguous link', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://old.example">one two three</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 4), writer.createPositionAt(paragraph, 7)),
			);
		});

		editor.execute('link', { href: 'https://new.example' });
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<p><a href="https://new.example" target="_blank" rel="noopener noreferrer">one two three</a></p>',
		);
		expect(editor.getData().match(/<a\b/g)).toHaveLength(1);
		await editor.destroy();
	});

	it('row 13584 / reference-editor#14972: link data serialization keeps a selected soft break inside one anchor', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, HardBreak]);
		editor.setData('<p>First<br>Second</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 'end')),
			);
		});

		editor.execute('link', { href: 'https://example.com' });
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">First<br>Second</a></p>',
		);
		await editor.destroy();
	});

	it('row 13923 / reference-editor#15512 and row 13942 / reference-editor#15543: <br> inside <a> stays in one link', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, HardBreak]);

		editor.setData('<p><a href="https://www.google.com">try <br> this</a></p>');

		expect(editor.getData()).toBe(
			'<p><a href="https://www.google.com" target="_blank" rel="noopener noreferrer">try <br> this</a></p>',
		);
		await editor.destroy();
	});

	it('row 14881 / reference-editor#17112: allowed inline icon elements stay inside a link instead of splitting the anchor', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'i', classes: true, attributes: true }],
				},
			},
			[Paragraph, LinkEditing, GeneralHtmlSupport],
		);

		editor.setData('<p><a href="/docs">before <i class="custom-icon-help"></i> after</a></p>');

		expect(editor.getData()).toBe('<p><a href="/docs">before <i class="custom-icon-help"></i> after</a></p>');
		expect(editor.getData().match(/<a\b/g)).toHaveLength(1);
		await editor.destroy();
	});

	it('row 14290 / reference-editor#16098: data processor toView/toModel insertion preserves trailing link whitespace', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing]);
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.data.insertHtml('<a href="https://reference-editor.com">title </a>');

		expect(editor.getData()).toBe(
			'<p>Before<a href="https://reference-editor.com" target="_blank" rel="noopener noreferrer">title </a></p>',
		);
		await editor.destroy();
	});

	it('row 12057 / reference-editor#12588: editing a collapsed URL-only link updates the visible URL text', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://www.google.co.in">https://www.google.co.in</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 8));
		});

		editor.execute('link', { href: 'https://about.google/' });
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<p><a href="https://about.google" target="_blank" rel="noopener noreferrer">https://about.google</a></p>',
		);
		await editor.destroy();
	});

	it('row 12057 / reference-editor#12588: editing a collapsed custom-text link preserves its label', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://www.google.co.in">About Google</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 4));
		});

		editor.execute('link', { href: 'https://about.google/' });
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<p><a href="https://about.google" target="_blank" rel="noopener noreferrer">About Google</a></p>',
		);
		await editor.destroy();
	});

	it('row 11985 / reference-editor#12501: empty link URL submission does not create a hyperlink', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 11)),
			);
		});

		editor.execute('link', { href: '   ' });

		expect(editor.getData()).toBe('<p>Hello world</p>');
		expect(editor.model.selection.getAttribute(LINK_HREF)).toBeUndefined();
		await editor.destroy();
	});

	it('row 14346 / reference-editor#16191: a user Ctrl+L link shortcut overrides the alignment Ctrl+L shortcut', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, Alignment]);
		editor.setData('<p>Hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 5)),
			);
		});
		const linkCommand = editor.commands.get('link')!;
		linkCommand.refresh();
		const executeSpy = vi.spyOn(linkCommand, 'execute');

		editor.keystrokes.set('Ctrl+K', (_event, cancel) => cancel());
		editor.keystrokes.set('Ctrl+L', 'link');
		const event = new KeyboardEvent('keydown', { key: 'l', ctrlKey: true, bubbles: true, cancelable: true });

		expect(editor.keystrokes.press(event)).toBe(true);
		expect(executeSpy).toHaveBeenCalledTimes(1);
		expect(paragraph.hasAttribute('alignment')).toBe(false);
		await editor.destroy();
	});

	it('upcasts anchors and drops unsafe hrefs', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://example.com">safe</a> <a href="javascript:alert(1)">bad</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const first = paragraph.getChild(0) as model.Text;
		expect(first.getAttribute(LINK_HREF)).toBe('https://example.com');
		expect(editor.getData()).toContain(
			'<a href="https://example.com" target="_blank" rel="noopener noreferrer">safe</a>',
		);
		expect(editor.getData()).toContain('bad');
		await editor.destroy();
	});

	it('supports manual decorators in the link command', async () => {
		const editor = await TestEditor.create({
			link: {
				decorators: {
					openInNewTab: {
						mode: 'manual',
						label: 'Open in new tab',
						attributes: { target: '_blank', rel: 'noopener noreferrer' },
					},
				},
			},
		});
		editor.setData('<p>Docs</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer =>
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)),
			),
		);
		editor.execute('link', { href: '/docs', decorators: { openInNewTab: true } });
		expect(editor.getData()).toBe('<p><a href="/docs" target="_blank" rel="noopener noreferrer">Docs</a></p>');
		await editor.destroy();
	});

	it('row 14781 / reference-editor#16925: automatic decorators recompute target when a link URL changes', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: false,
				decorators: {
					internalTarget: {
						mode: 'automatic',
						callback: (url: string) => url.includes('internal.example'),
						attributes: { target: '_self', class: 'internal-link' },
					},
					externalTarget: {
						mode: 'automatic',
						callback: (url: string) => !url.includes('internal.example'),
						attributes: { target: '_blank', rel: 'noopener noreferrer' },
					},
				},
			},
		});
		editor.setData('<p><a href="https://external.example/docs">Docs</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		expect(editor.getData()).toBe(
			'<p><a href="https://external.example/docs" target="_blank" rel="noopener noreferrer">Docs</a></p>',
		);

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)),
			);
		});
		editor.execute('link', { href: 'https://internal.example/docs' });
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<p><a href="https://internal.example/docs" target="_self" class="internal-link">Docs</a></p>',
		);
		await editor.destroy();
	});

	it('row 14799 / reference-editor#16965: a selection starting above a link still exposes the link for editing', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Intro</p><p><a href="https://example.com/docs">Docs</a></p>');
		const root = editor.model.getRoot('main')!;
		const intro = root.getChild(0) as model.Element;
		const linked = root.getChild(1) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(intro, 0), writer.createPositionAt(linked, 'end')),
			);
		});
		editor.commands.get('link')?.refresh();

		expect(editor.commands.get('link')?.isEnabled).toBe(true);
		expect(editor.commands.get('link')?.value).toMatchObject({ href: 'https://example.com/docs' });
		await editor.destroy();
	});

	it('row 14620 / reference-editor#16653: link dialog exposes a manual open-in-new-tab checkbox', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: false,
				decorators: {
					openInNewTab: {
						mode: 'manual',
						label: 'Open in new tab',
						attributes: { target: '_blank', rel: 'noopener noreferrer' },
					},
				},
			},
		});
		editor.setData('<p>Docs</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer =>
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)),
			),
		);
		editor.commands.get('link')?.refresh();
		const linkUI = editor.plugins.get('LinkUI') as LinkUI;

		linkUI.openDialog();
		const input = linkUI.formView.element!.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!;
		const checkbox = linkUI.formView.element!.querySelector<HTMLInputElement>(
			'input[aria-label="Open in new tab"]',
		)!;
		input.value = '/docs';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		checkbox.checked = true;
		checkbox.dispatchEvent(new Event('change', { bubbles: true }));
		linkUI.formView.element!.querySelector<HTMLButtonElement>('button[aria-label="Apply link"]')!.click();
		await Promise.resolve();

		expect(checkbox.type).toBe('checkbox');
		expect(editor.getData()).toBe('<p><a href="/docs" target="_blank" rel="noopener noreferrer">Docs</a></p>');
		await editor.destroy();
	});

	it('row 19627 / quill#113: editing an existing link keeps the saved selection', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://old.example">Docs</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer =>
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)),
			),
		);
		const linkUI = editor.plugins.get('LinkUI') as LinkUI;
		linkUI.openDialog();
		const input = linkUI.formView.element!.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!;
		input.value = 'https://new.example';
		input.dispatchEvent(new Event('input', { bubbles: true }));
		linkUI.formView.element!.querySelector<HTMLButtonElement>('button[aria-label="Apply link"]')!.click();

		expect(editor.getData()).toBe(
			'<p><a href="https://new.example" target="_blank" rel="noopener noreferrer">Docs</a></p>',
		);
		await editor.destroy();
	});

	it('row 13800 / reference-editor#15309: toggling link properties does not replace URL-only link text', async () => {
		const editor = await TestEditor.create({
			link: {
				decorators: {
					openInNewTab: {
						mode: 'manual',
						label: 'Open in new tab',
						attributes: { target: '_blank', rel: 'noopener noreferrer' },
					},
				},
			},
		});
		editor.setData('<p><a href="/docs">/docs</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));

		editor.execute('link', { href: '/docs', decorators: { openInNewTab: true } });
		await Promise.resolve();

		expect(text.parent).toBe(paragraph);
		expect(text.data).toBe('/docs');
		expect(editor.getData()).toBe('<p><a href="/docs" target="_blank" rel="noopener noreferrer">/docs</a></p>');
		await editor.destroy();
	});

	it('row 14627 / reference-editor#16660: closing the link dialog after selecting across an empty soft-break line does not crash', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, LinkUI, HardBreak]);
		editor.setData('<p>Intro<br><br>Selected sentence</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 5), writer.createPositionAt(paragraph, 'end')),
			);
		});
		editor.commands.get('link')?.refresh();
		const linkUI = editor.plugins.get('LinkUI') as LinkUI;

		expect(() => linkUI.openDialog()).not.toThrow();
		expect(linkUI.formView.isOpen()).toBe(true);
		expect(() => linkUI.formView.close()).not.toThrow();
		expect(linkUI.formView.isOpen()).toBe(false);
		await editor.destroy();
	});

	it('row 12841 / reference-editor#13823: clicking a one-character link opens the link editing dialog', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, LinkUI]);
		editor.setData('<p><a href="https://example.com">a</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		const target = document.createElement('a');
		target.href = 'https://example.com';
		const event = new MouseEvent('click', { bubbles: true, cancelable: true });
		Object.defineProperty(event, 'target', { value: target });

		editor.editing.view.fire('click', event);

		expect(event.defaultPrevented).toBe(true);
		expect((editor.plugins.get('LinkUI') as LinkUI).formView.isOpen()).toBe(true);
		await editor.destroy();
	});

	it('row 15049 / reference-editor#17436: clicking a relative URL link opens the link dialog instead of navigating', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, LinkUI]);
		editor.setData('<p><a href="/docs/page">relative</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const openSpy = vi.spyOn(globalThis, 'open').mockImplementation(() => null);
		const target = document.createElement('a');
		target.href = '/docs/page';
		target.setAttribute('href', '/docs/page');
		const event = new MouseEvent('click', { bubbles: true, cancelable: true });
		Object.defineProperty(event, 'target', { value: target });

		try {
			editor.editing.view.fire('click', event);

			expect(event.defaultPrevented).toBe(true);
			expect(openSpy).not.toHaveBeenCalled();
			expect((editor.plugins.get('LinkUI') as LinkUI).formView.isOpen()).toBe(true);
		} finally {
			openSpy.mockRestore();
			await editor.destroy();
		}
	});

	it('row 14865 / reference-editor#17087: opening LinkUI on a selected image without an existing link is a no-op, not a crash', async () => {
		const editor = await TestEditor.create({}, [Paragraph, ImageEditing, LinkEditing, LinkUI]);
		editor.setData('<figure class="image"><img src="/sample.png" alt="Sample"></figure>');
		const image = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(image)));
		const linkUI = editor.plugins.get('LinkUI') as LinkUI;

		expect(() => linkUI.openDialog()).not.toThrow();
		expect(linkUI.formView.element?.querySelector('input[aria-label="Link URL"]')).toBeTruthy();
		await editor.destroy();
	});

	it('row 12568 / reference-editor#13326: manual decorators sharing rel merge into one anchor', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: false,
				decorators: {
					targetBlank: {
						mode: 'manual',
						label: 'Open in new tab',
						attributes: { target: '_blank', rel: 'noopener noreferrer' },
					},
					nofollow: {
						mode: 'manual',
						label: 'No follow',
						attributes: { rel: 'nofollow' },
					},
				},
			},
		});
		editor.setData('<p>Docs</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer =>
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)),
			),
		);

		editor.execute('link', {
			href: '/docs',
			decorators: { targetBlank: true, nofollow: true },
		});

		const data = editor.getData();
		expect(data).toBe('<p><a href="/docs" target="_blank" rel="noopener noreferrer nofollow">Docs</a></p>');
		expect(data.match(/<a\b/g)).toHaveLength(1);
		await editor.destroy();
	});

	it('row 14188 / reference-editor#15908: manual class decorators sharing a common class all rehydrate as selected', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: false,
				decorators: {
					buttonPrimary: {
						mode: 'manual',
						label: 'Button: Primary',
						classes: ['bttn', 'bttn-primary'],
					},
					buttonSecondary: {
						mode: 'manual',
						label: 'Button: Secondary',
						classes: ['bttn', 'bttn-secondary'],
					},
					buttonLarge: {
						mode: 'manual',
						label: 'Button size: Large',
						classes: ['bttn', 'bttn-lg'],
					},
					buttonBlock: {
						mode: 'manual',
						label: 'Button size: Full-width',
						classes: ['bttn', 'bttn-block'],
					},
				},
			},
		});
		editor.setData('<p><a class="bttn bttn-primary bttn-lg bttn-block" href="/docs">Docs</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const text = paragraph.getChild(0) as model.Text;

		expect(text.getAttribute(manualDecoratorAttribute('buttonPrimary'))).toBe(true);
		expect(text.getAttribute(manualDecoratorAttribute('buttonLarge'))).toBe(true);
		expect(text.getAttribute(manualDecoratorAttribute('buttonBlock'))).toBe(true);
		expect(text.getAttribute(manualDecoratorAttribute('buttonSecondary'))).toBeUndefined();

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));
		editor.commands.get('link')?.refresh();
		const value = editor.commands.get('link')?.value as { readonly decorators: Record<string, boolean> };
		expect(value.decorators).toMatchObject({
			buttonPrimary: true,
			buttonLarge: true,
			buttonBlock: true,
			buttonSecondary: false,
		});

		const data = editor.getData();
		expect(data).toContain('href="/docs"');
		for (const token of ['bttn', 'bttn-primary', 'bttn-lg', 'bttn-block']) {
			expect(data).toContain(token);
		}
		await editor.destroy();
	});

	it('row 7197 / reference-editor#5731: unchecked manual decorators do not force target blank', async () => {
		const editor = await TestEditor.create({
			link: {
				decorators: {
					addTargetToLinks: {
						mode: 'manual',
						label: 'Open in a new tab',
						attributes: { target: '_blank', rel: 'noopener noreferrer' },
					},
				},
			},
		});
		editor.setData('<p>Docs</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer =>
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 0), writer.createPositionAt(paragraph, 4)),
			),
		);
		editor.execute('link', { href: '/docs', decorators: { addTargetToLinks: false } });

		expect(editor.getData()).toBe('<p><a href="/docs">Docs</a></p>');
		await editor.destroy();
	});

	it('row 7245 / reference-editor#5779: linking selected text in a todo item does not link the whole item', async () => {
		const editor = await TestEditor.create({}, [Paragraph, TodoList, LinkEditing]);
		editor.setData(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled>first second</label></li></ul>',
		);
		const list = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const item = list.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(writer.createPositionAt(item, 0), writer.createPositionAt(item, 5)));
		});

		editor.execute('link', { href: 'https://example.com' });
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<ul class="todo-list"><li><label><input type="checkbox" disabled="disabled"><a href="https://example.com" target="_blank" rel="noopener noreferrer">first</a> second</label></li></ul>',
		);
		await editor.destroy();
	});

	it('reverse row 29308 / tinymce#8607: preserves explicitly self-targeted links', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing]);

		editor.setData('<p><a href="https://example.com" target="_self">Self</a></p>');

		expect(editor.getData()).toBe('<p><a href="https://example.com" target="_self">Self</a></p>');
		expect(editor.getData()).not.toContain('target="_blank"');
		await editor.destroy();
	});

	it('unlinks the whole contiguous link when the caret is inside a formatted segment (#4369)', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, BoldEditing]);
		editor.setData('<p><a href="https://example.com">open source link</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 5), writer.createPositionAt(paragraph, 11)),
			);
		});
		editor.execute('bold');

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 8));
		});
		editor.execute('unlink');

		expect(editor.getData()).toBe('<p>open <strong>source</strong> link</p>');
		await editor.destroy();
	});

	it('exposes a toolbar unlink action that removes every selected link (#5599)', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://a.example">alpha</a> plain <a href="https://b.example">beta</a></p>');
		const root = editor.model.getRoot('main')!;
		const unlink = editor.ui.componentFactory.create('unlink');
		unlink.render();

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeIn(root));
		});
		await Promise.resolve();

		expect(unlink.element?.getAttribute('aria-disabled')).not.toBe('true');
		unlink.element?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

		expect(editor.getData()).toBe('<p>alpha plain beta</p>');
		unlink.destroy();
		await editor.destroy();
	});

	it('row 11879 / reference-editor#12349: LinkUI exposes a stable formView extension hook', async () => {
		const editor = await TestEditor.create();
		const linkUI = editor.plugins.get('LinkUI') as LinkUI;
		const formView = linkUI.formView;
		const factoryView = editor.ui.componentFactory.create('link');

		expect(formView).toBeInstanceOf(LinkDialogView);
		expect(factoryView).toBe(formView);
		expect(() => formView.on('execute', () => undefined)).not.toThrow();
		await editor.destroy();
	});

	it('row 12593 / reference-editor#13374: LinkUI restores the remembered selection after an external modal roundtrip', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello world</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const linkUI = editor.plugins.get('LinkUI') as LinkUI;

		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 6), writer.createPositionAt(paragraph, 11)),
			);
		});
		linkUI.openDialog();
		linkUI.formView.close();

		// Simulate focus moving into a third-party modal and the editable selection collapsing elsewhere.
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
		});

		linkUI.formView.open();
		const input = linkUI.formView.element?.querySelector('input[aria-label="Link URL"]') as HTMLInputElement;
		input.value = 'https://cms.example/page';
		input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
		await Promise.resolve();

		expect(editor.getData()).toBe(
			'<p>Hello <a href="https://cms.example/page" target="_blank" rel="noopener noreferrer">world</a></p>',
		);
		await editor.destroy();
	});

	it('keeps separate link dialog instances for multiple toolbar surfaces', async () => {
		const editor = await TestEditor.create();
		const first = editor.ui.componentFactory.create('link');
		const second = editor.ui.componentFactory.create('link');

		expect(first).toBeInstanceOf(LinkDialogView);
		expect(second).toBeInstanceOf(LinkDialogView);
		expect(second).not.toBe(first);
		await editor.destroy();
	});

	it('row 11914 / reference-editor#12399: ampersands in href are escaped once in data HTML', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a href="https://example.com/?one=1&two=2">Foo</a></p>');

		const data = editor.getData();
		expect(data).toContain('href="https://example.com/?one=1&amp;two=2"');
		expect(data).not.toContain('&amp;amp;');
		await editor.destroy();
	});

	it('row 10938 / reference-editor#11040: autolink excludes trailing punctuation from bare-domain corrections', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink]);
		editor.setData('<p>Visit </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('example.com. ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p>Visit <a href="https://example.com" target="_blank" rel="noopener noreferrer">example.com</a>. </p>',
		);
		await editor.destroy();
	});

	it('row 11962 / reference-editor#12473: autolink excludes a trailing full stop from URL hrefs', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink]);
		editor.setData('<p>Visit </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('https://example.com. ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p>Visit <a href="https://example.com" target="_blank" rel="noopener noreferrer">https://example.com</a>. </p>',
		);
		await editor.destroy();
	});

	it('row 13269 / reference-editor#14497: autolink excludes punctuation typed after a pasted URL sentence ending', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink]);
		editor.setData('<p>Sentence: </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('https://reference-editor.com/reference-editor-5/demo/feature-rich/', paragraph, 'end');
			writer.insertText('. ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p>Sentence: <a href="https://reference-editor.com/reference-editor-5/demo/feature-rich/" target="_blank" rel="noopener noreferrer">https://reference-editor.com/reference-editor-5/demo/feature-rich/</a>. </p>',
		);
		await editor.destroy();
	});

	it('autolinks typed URLs after a trailing space and Backspace unwraps only the conversion', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink]);
		editor.setData('<p>Visit </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('example.com ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));
		expect(editor.getData()).toBe(
			'<p>Visit <a href="https://example.com" target="_blank" rel="noopener noreferrer">example.com</a> </p>',
		);

		const handled = editor.keystrokes.press(keyEvent('Backspace'));
		await Promise.resolve();
		expect(handled).toBe(true);
		expect(editor.getData()).toBe('<p>Visit example.com </p>');
		await editor.destroy();
	});

	it('row 11944 / reference-editor#12447: backspace after slow trailing-text deletion removes the space', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink, Undo]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('https://example.com ', paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));
		editor.model.change(writer => {
			writer.insertText('abc', paragraph, paragraph.maxOffset);
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});

		for (let i = 0; i < 3; i++) {
			editor.model.change(writer => {
				const end = paragraph.maxOffset;
				writer.remove(
					writer.createRange(
						writer.createPositionAt(paragraph, end - 1),
						writer.createPositionAt(paragraph, end),
					),
				);
				writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
			});
		}
		expect(editor.getData()).toBe(
			'<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">https://example.com</a> </p>',
		);
		const handled = editor.keystrokes.press(keyEvent('Backspace'));
		expect(handled).toBe(false);
		editor.model.change(writer => {
			const end = paragraph.maxOffset;
			writer.remove(
				writer.createRange(
					writer.createPositionAt(paragraph, end - 1),
					writer.createPositionAt(paragraph, end),
				),
			);
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		expect(editor.getData()).toBe(
			'<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">https://example.com</a></p>',
		);
		await editor.destroy();
	});

	it('row 10797 / reference-editor#10854: autolink applies manual decorators configured as default', async () => {
		const editor = await TestEditor.create(
			{
				link: {
					decorators: {
						openInNewTab: {
							mode: 'manual',
							label: 'Open in a new tab',
							defaultValue: true,
							attributes: { target: '_blank', rel: 'noopener noreferrer' },
						},
					},
				},
			},
			[Paragraph, LinkEditing, AutoLink],
		);
		editor.setData('<p>Visit </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.insertText('example.com ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p>Visit <a href="https://example.com" target="_blank" rel="noopener noreferrer">example.com</a> </p>',
		);
		await editor.destroy();
	});

	it('row 11079 / reference-editor#11245: manual link decorators do not force partial IME insertText commits', async () => {
		const editor = await TestEditor.create(
			{
				link: {
					decorators: {
						preserveCustom: {
							mode: 'manual',
							label: 'Custom',
							attributes: { class: 'custom-link' },
						},
					},
				},
			},
			[Paragraph, Typing, LinkEditing],
		);
		editor.setData('<p><a class="custom-link" href="/x">This</a> editor</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 4)));
		const composingEvent = new InputEvent('beforeinput', {
			inputType: 'insertText',
			data: 'h',
			cancelable: true,
		});
		Object.defineProperty(composingEvent, 'isComposing', { configurable: true, value: true });
		const compositionEnd = new CompositionEvent('compositionend', { data: '変換' });
		if (compositionEnd.data !== '変換') {
			Object.defineProperty(compositionEnd, 'data', { configurable: true, value: '変換' });
		}

		editor.editing.view.fire('beforeinput', composingEvent);
		editor.editing.view.fire('compositionend', compositionEnd);

		expect(editor.getData()).toBe('<p><a href="/x" class="custom-link">This変換</a> editor</p>');
		await editor.destroy();
	});

	it('row 10406 / reference-editor#10270: autolink keeps the caret after a soft break before the linked URL', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink, HardBreak]);
		editor.setData('<p>Line one</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute('insertHardBreak');
		editor.model.change(writer => {
			writer.insertText('example.com ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p>Line one<br><a href="https://example.com" target="_blank" rel="noopener noreferrer">example.com</a> </p>',
		);
		expect(editor.model.selection.getFirstPosition()?.parent).toBe(paragraph);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(paragraph.maxOffset);
		await editor.destroy();
	});

	it('autolinks multiple plain URL tokens inserted in one batch (#390)', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink]);
		editor.setData('<p></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.insertText('https://alpha.example\nwww.beta.example\nhttps://gamma.example/docs', paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		const linkedRuns = [...paragraph.getChildren()]
			.filter((child): child is model.Text => child instanceof model.Text)
			.filter(child => typeof child.getAttribute(LINK_HREF) === 'string')
			.map(child => ({ text: child.data, href: child.getAttribute(LINK_HREF) }));

		expect(linkedRuns).toEqual([
			{ text: 'https://alpha.example', href: 'https://alpha.example' },
			{ text: 'www.beta.example', href: 'https://www.beta.example' },
			{ text: 'https://gamma.example/docs', href: 'https://gamma.example/docs' },
		]);
		await editor.destroy();
	});

	it('row 13143 / reference-editor#14316: autolinks configured custom URL protocols', async () => {
		const editor = await TestEditor.create(
			{
				link: {
					safeUrlProtocols: ['myapp'],
				},
			},
			[Paragraph, LinkEditing, AutoLink],
		);
		editor.setData('<p>Open </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.insertText('myapp://docs/42 ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe('<p>Open <a href="myapp://docs/42">myapp://docs/42</a> </p>');
		await editor.destroy();
	});

	it('row 13143 / reference-editor#14316: autolink protocol config also authorizes downcast', async () => {
		const editor = await TestEditor.create(
			{
				autolink: {
					autoLinkableUrlProtocols: 'web+demo',
				},
			},
			[Paragraph, LinkEditing, AutoLink],
		);
		editor.setData('<p>Open </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.insertText('web+demo://ticket/42 ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe('<p>Open <a href="web+demo://ticket/42">web+demo://ticket/42</a> </p>');
		await editor.destroy();
	});

	it('row 14162 / reference-editor#15862: autolink handles URLs typed inside inline limit elements', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink]);
		editor.model.schema.register('inlineLimit', {
			allowIn: 'paragraph',
			allowChildren: '$text',
			allowAttributesOf: '$text',
			isInline: true,
			isLimit: true,
		});

		const root = editor.model.getRoot('main')!;
		let inlineLimit!: model.Element;
		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const paragraph = writer.createElement('paragraph');
			writer.append(paragraph, root);
			inlineLimit = writer.createElement('inlineLimit');
			writer.append(inlineLimit, paragraph);
			writer.insertText('Visit https://example.com ', inlineLimit, 0);
			writer.setSelection(writer.createPositionAt(inlineLimit, inlineLimit.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		const linkedText = [...inlineLimit.getChildren()]
			.filter((child): child is model.Text => child instanceof model.Text)
			.find(child => child.hasAttribute(LINK_HREF));
		expect(linkedText?.data).toBe('https://example.com');
		expect(linkedText?.getAttribute(LINK_HREF)).toBe('https://example.com');
		await editor.destroy();
	});

	it('row 12223 / reference-editor#12821: pasting a URL over selected text links the selection', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink, Clipboard]);
		editor.setData('<p>Read the documentation</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 9), writer.createPositionAt(paragraph, 22)),
			);
		});

		editor.editing.view.fire('paste', createPasteEvent('', 'https://example.com/docs'));
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p>Read the <a href="https://example.com/docs" target="_blank" rel="noopener noreferrer">documentation</a></p>',
		);
		await editor.destroy();
	});

	it('row 13899 / reference-editor#15471: pasting a localhost URL over selected text links the selection', async () => {
		expect(normalizeLinkHref('http://localhost:8080/')).toBe('http://localhost:8080');
		expect(normalizeLinkHref('http://127.0.0.1:8080/')).toBe('http://127.0.0.1:8080');

		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink, Clipboard]);
		editor.setData('<p>Read local docs</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(
				writer.createRange(writer.createPositionAt(paragraph, 5), writer.createPositionAt(paragraph, 15)),
			);
		});

		editor.editing.view.fire('paste', createPasteEvent('', 'http://localhost:8080/'));
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p>Read <a href="http://localhost:8080" target="_blank" rel="noopener noreferrer">local docs</a></p>',
		);
		await editor.destroy();
	});

	it('row 15409 / reference-editor#18185: autolink recognizes typed localhost URLs without requiring a dotted host', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink]);
		editor.setData('<p>Open </p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.insertText('http://localhost:8080 ', paragraph, 'end');
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p>Open <a href="http://localhost:8080" target="_blank" rel="noopener noreferrer">http://localhost:8080</a> </p>',
		);
		await editor.destroy();
	});

	it('row 7980 / reference-editor#6565: pasted plain URL text is re-evaluated by autolink', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing, AutoLink, Clipboard]);
		editor.setData('<p></p>');

		editor.editing.view.fire('paste', createPasteEvent('', 'https://example.com'));
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe(
			'<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">https://example.com</a></p>',
		);
		await editor.destroy();
	});

	it('row 7986 / reference-editor#6571: multiple manual class decorators survive getData/setData', async () => {
		const editor = await TestEditor.create({
			link: {
				decorators: {
					isGallery: {
						mode: 'manual',
						label: 'Gallery link',
						attributes: { class: 'gallery' },
					},
					isWhatever: {
						mode: 'manual',
						label: 'Whatever link',
						attributes: { class: 'whatever' },
					},
				},
			},
		});

		editor.setData('<p>sdf <a class="gallery whatever" href="https://example.com">sdf ds</a></p>');
		const first = editor.getData();
		editor.setData(first);

		const data = editor.getData();
		expect(data).toContain('class="gallery whatever"');
		expect(data).toContain('href="https://example.com"');
		await editor.destroy();
	});

	it('row 11138 / reference-editor#11321: manual decorator classes and styles are reproduced on load', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: false,
				decorators: [
					{
						mode: 'manual',
						label: 'Button',
						classes: 'btn btn-default',
						styles: {
							'text-decoration': 'underline',
						},
					},
				],
			},
		});

		editor.setData('<p><a href="/docs" class="btn btn-default" style="text-decoration: underline">Docs</a></p>');

		const data = editor.getData();
		expect(data).toContain('href="/docs"');
		expect(data).toContain('class="btn btn-default"');
		expect(data).toContain('style="text-decoration: underline"');
		await editor.destroy();
	});

	it('row 11671 / reference-editor#12046: decorated links stay contiguous when the caret is placed inside them', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: false,
				decorators: {
					isButton: {
						mode: 'manual',
						label: 'Button',
						attributes: { class: 'button-link', rel: 'nofollow' },
					},
				},
			},
		});
		editor.setData('<p><a href="/docs" class="button-link" rel="nofollow">DocsLink</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 4)));
		editor.editing.forceRender();

		expect(editor.getData()).toBe('<p><a href="/docs" class="button-link" rel="nofollow">DocsLink</a></p>');
		expect(editor.getData().match(/<a\b/g)).toHaveLength(1);
		await editor.destroy();
	});

	it('row 11795 / reference-editor#12232: styled manual link decorators do not create nested links on click/caret refresh', async () => {
		const editor = await TestEditor.create({
			link: {
				addTargetToExternalLinks: false,
				decorators: {
					isDecorated: {
						mode: 'manual',
						label: 'Decorated',
						attributes: { class: 'decorated-link', style: 'font-weight: 600' },
					},
				},
			},
		});
		editor.setData('<p><a href="/docs" class="decorated-link" style="font-weight: 600">DocsLink</a></p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 4)));
		editor.editing.forceRender();
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 7)));
		editor.editing.forceRender();

		expect(editor.getData()).toBe(
			'<p><a href="/docs" class="decorated-link" style="font-weight: 600">DocsLink</a></p>',
		);
		expect(editor.getData().match(/<a\b/g)).toHaveLength(1);
		await editor.destroy();
	});

	it('row 13634 / reference-editor#15051: typing at the edge of a classed GHS link keeps one preserved link', async () => {
		const editor = await TestEditor.create(
			{
				generalHtmlSupport: {
					allow: [{ name: 'a', attributes: true, classes: true, styles: true }],
				},
			},
			[Paragraph, Typing, LinkEditing, GeneralHtmlSupport],
		);
		editor.setData('<p><a href="/docs" class="button-link">Docs</a> plain</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(editor.getData()).toBe('<p><a href="/docs" class="button-link">Docs</a> plain</p>');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 4)));

		editor.editing.view.fire(
			'beforeinput',
			new InputEvent('beforeinput', {
				inputType: 'insertText',
				data: 'X',
				cancelable: true,
				bubbles: true,
			}),
		);

		expect(editor.getData()).toBe('<p><a href="/docs" class="button-link">Docs</a>X plain</p>');
		expect(editor.getData().match(/<a\b/g)).toHaveLength(1);
		await editor.destroy();
	});

	it('row 11713 / reference-editor#12109: Enter opens a focused link while the editor is read-only', async () => {
		const editor = await TestEditor.create({ link: { addTargetToExternalLinks: false } }, [Paragraph, LinkEditing]);
		const openSpy = vi.fn();
		const originalOpen = globalThis.open;
		Object.defineProperty(globalThis, 'open', { configurable: true, writable: true, value: openSpy });

		try {
			editor.enableReadOnlyMode('row-11713');
			const link = document.createElement('a');
			link.href = 'https://example.com/docs';
			link.target = '_blank';
			const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
			Object.defineProperty(event, 'target', { configurable: true, value: link });

			editor.editing.view.fire('keydown', event);

			expect(event.defaultPrevented).toBe(true);
			expect(openSpy).toHaveBeenCalledWith('https://example.com/docs', '_blank', 'noopener,noreferrer');
		} finally {
			Object.defineProperty(globalThis, 'open', { configurable: true, writable: true, value: originalOpen });
			await editor.destroy();
		}
	});

	it('row 29032 / tinymce#7881: read-only hashbang place-token links open without selector errors', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing]);
		const openSpy = vi.fn();
		const originalOpen = globalThis.open;
		Object.defineProperty(globalThis, 'open', { configurable: true, writable: true, value: openSpy });

		try {
			editor.setData('<p><a href="#!placetoken;param1=value1">Place</a></p>');
			editor.enableReadOnlyMode('row-29032');
			const link = document.createElement('a');
			link.setAttribute('href', '#!placetoken;param1=value1');
			const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
			Object.defineProperty(event, 'target', { configurable: true, value: link });

			expect(() => editor.editing.view.fire('keydown', event)).not.toThrow();
			expect(event.defaultPrevented).toBe(true);
			expect(openSpy).toHaveBeenCalledWith('#!placetoken;param1=value1', undefined, undefined);
		} finally {
			Object.defineProperty(globalThis, 'open', { configurable: true, writable: true, value: originalOpen });
			await editor.destroy();
		}
	});

	it('row 13765 / reference-editor#15258: read-only activation blocks relative action links', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing]);
		const openSpy = vi.fn();
		const originalOpen = globalThis.open;
		Object.defineProperty(globalThis, 'open', { configurable: true, writable: true, value: openSpy });

		try {
			editor.enableReadOnlyMode('row-13765');
			const link = document.createElement('a');
			link.setAttribute('href', '/admin/actions/delete-user?name=admin');

			const keydown = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
			Object.defineProperty(keydown, 'target', { configurable: true, value: link });
			editor.editing.view.fire('keydown', keydown);

			expect(keydown.defaultPrevented).toBe(true);
			expect(openSpy).not.toHaveBeenCalled();

			const click = new MouseEvent('click', { bubbles: true, cancelable: true });
			Object.defineProperty(click, 'target', { configurable: true, value: link });
			editor.editing.view.fire('click', click);

			expect(click.defaultPrevented).toBe(true);
			expect(openSpy).not.toHaveBeenCalled();
		} finally {
			Object.defineProperty(globalThis, 'open', { configurable: true, writable: true, value: originalOpen });
			await editor.destroy();
		}
	});

	it('row 13776 / reference-editor#15273: read-only click activation still opens text links', async () => {
		const editor = await TestEditor.create({}, [Paragraph, LinkEditing]);
		const openSpy = vi.fn();
		const originalOpen = globalThis.open;
		Object.defineProperty(globalThis, 'open', { configurable: true, writable: true, value: openSpy });

		try {
			editor.enableReadOnlyMode('row-13776');
			const link = document.createElement('a');
			link.href = 'https://example.com/read-only-link';

			const click = new MouseEvent('click', { bubbles: true, cancelable: true });
			Object.defineProperty(click, 'target', { configurable: true, value: link });
			editor.editing.view.fire('click', click);

			expect(click.defaultPrevented).toBe(true);
			expect(openSpy).toHaveBeenCalledWith('https://example.com/read-only-link', undefined, undefined);
		} finally {
			Object.defineProperty(globalThis, 'open', { configurable: true, writable: true, value: originalOpen });
			await editor.destroy();
		}
	});

	it('registers link dialog component with URL and bookmark controls', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('link')).toBe(true);
		const dialog = editor.ui.componentFactory.create('link');
		dialog.render();
		expect(dialog.element?.querySelector('button[aria-label="Link"]')).toBeTruthy();
		const urlInput = dialog.element?.querySelector('input[aria-label="Link URL"]');
		expect(urlInput).toBeTruthy();
		expect(urlInput?.getAttribute('inputmode')).toBe('url');
		expect(urlInput?.getAttribute('data-1p-ignore')).toBe('true');
		expect(dialog.element?.querySelector('select[aria-label="Link bookmark"]')).toBeTruthy();
		await editor.destroy();
	});

	it('row 14125 / reference-editor#15809: link dialog can append a configured query/hash field to the URL', () => {
		const dialog = new LinkDialogView(undefined, [], { queryParameters: true });
		let executed: unknown = null;
		dialog.on('execute', (_info, value) => {
			executed = value;
		});
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.open();

		const panel = document.body.querySelector('.ck-link-dialog__panel') as HTMLElement;
		panel.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!.value = 'https://example.com/docs';
		panel.querySelector<HTMLInputElement>('input[aria-label="Link query string"]')!.value = 'utm=1#section';
		panel.querySelector<HTMLButtonElement>('button[aria-label="Apply link"]')!.click();

		expect(executed).toEqual({ href: 'https://example.com/docs?utm=1#section', decorators: {} });
		dialog.destroy();
	});

	it('row 14125 / reference-editor#15809: link UI exposes the query field only when configured', async () => {
		const editor = await TestEditor.create({
			link: { queryParameters: { label: 'Tracking', placeholder: 'utm=1' } },
		});
		const dialog = editor.ui.componentFactory.create('link');
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.open();

		const queryInput = document.body.querySelector<HTMLInputElement>('input[aria-label="Link query string"]')!;
		expect(queryInput).toBeTruthy();
		expect(queryInput.placeholder).toBe('utm=1');
		dialog.destroy();
		await editor.destroy();
	});

	it('row 10748 / reference-editor#10999: opening the link dialog moves keyboard focus into the URL field', () => {
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		dialog.open();

		expect(document.activeElement).toBe(document.body.querySelector('input[aria-label="Link URL"]'));
		dialog.destroy();
	});

	it('row 15487 / reference-editor#18336: link toolbar keeps focus in the URL field after value syncs', async () => {
		const href = 'https://example.com/focus';
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.set('value', { href, decorators: {} });

		dialog.open();
		await Promise.resolve();

		const input = document.body.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!;
		expect(document.activeElement).toBe(input);
		expect(input.selectionStart).toBe(0);
		expect(input.selectionEnd).toBe(href.length);
		dialog.destroy();
	});

	it('row 11865 / reference-editor#12333: link toolbar exposes a keyboard-accessible dialog surface', () => {
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		dialog.open();
		const panel = dialog.element!.querySelector<HTMLElement>('.ck-link-dialog__panel')!;
		const focusable = panel.querySelectorAll<HTMLElement>(
			'input,select,button,[href],[tabindex]:not([tabindex="-1"])',
		);

		expect(panel.hidden).toBe(false);
		expect(panel.getAttribute('role')).toBe('dialog');
		expect(panel.getAttribute('aria-label')).toBe('Link toolbar');
		expect(document.activeElement).toBe(panel.querySelector('input[aria-label="Link URL"]'));
		expect([...focusable].map(element => element.getAttribute('aria-label') ?? element.textContent)).toEqual([
			'Link URL',
			'Link bookmark',
			'Apply link',
			'Unlink',
		]);

		panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
		expect(dialog.isOpen()).toBe(false);
		dialog.destroy();
	});

	it('row 15318 / reference-editor#18018: long manual link category labels wrap inside the balloon', () => {
		const dialog = new LinkDialogView(undefined, [
			{
				id: 'veryLongCategory',
				mode: 'manual',
				label: 'A very long custom link category label that should not extend beyond the balloon panel',
				attributes: { class: 'very-long-category' },
				defaultValue: false,
				modelAttribute: 'linkDecoratorVeryLongCategory',
			},
		]);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);

		try {
			dialog.open();

			const panel = document.body.querySelector<HTMLElement>('.ck-link-dialog__panel')!;
			const label = [...panel.querySelectorAll<HTMLLabelElement>('label')].find(element =>
				element.textContent?.includes('very long custom link category'),
			)!;
			expect(panel.style.maxWidth).toBe('min(90vw, 30rem)');
			expect(label.style.minWidth).toBe('0px');
			expect(label.style.overflowWrap).toBe('anywhere');
			expect(label.style.wordBreak).toBe('break-word');
		} finally {
			dialog.destroy();
		}
	});

	it('closes an open link dialog on the outside mousedown event', () => {
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		document.body.appendChild(dialog.element!);

		dialog.open();
		expect(dialog.isOpen()).toBe(true);

		document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));

		expect(dialog.isOpen()).toBe(false);
		dialog.destroy();
	});

	it('row 14024 / reference-editor#15664: keeps the URL selected when dialog value syncs immediately after opening', async () => {
		const href = 'https://example.com';
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.set('value', { href: null, decorators: {} });

		dialog.open();
		dialog.set('value', { href, decorators: {} });
		await Promise.resolve();

		const input = document.body.querySelector('input[aria-label="Link URL"]') as HTMLInputElement;
		expect(input.selectionStart).toBe(0);
		expect(input.selectionEnd).toBe(href.length);
		dialog.destroy();
	});

	it('row 12942 / reference-editor#13982: Ctrl+A in the URL input selects text instead of bubbling to editor select-all', () => {
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.open();

		const panel = document.body.querySelector('.ck-link-dialog__panel') as HTMLElement;
		const input = panel.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!;
		const bubbleSpy = vi.fn();
		panel.addEventListener('keydown', bubbleSpy);
		input.value = 'https://example.com/docs';
		input.focus();
		input.setSelectionRange(8, 15);

		const event = new KeyboardEvent('keydown', {
			key: 'a',
			ctrlKey: true,
			bubbles: true,
			cancelable: true,
		});
		input.dispatchEvent(event);

		expect(event.defaultPrevented).toBe(true);
		expect(bubbleSpy).not.toHaveBeenCalled();
		expect(input.selectionStart).toBe(0);
		expect(input.selectionEnd).toBe(input.value.length);
		dialog.destroy();
	});

	it('portals the URL panel outside clipping ancestors when opened (#17165)', () => {
		const clippingAncestor = document.createElement('div');
		Object.assign(clippingAncestor.style, { overflow: 'hidden', height: '40px' });
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		clippingAncestor.appendChild(dialog.element!);
		document.body.appendChild(clippingAncestor);
		dialog.set('isEnabled', true);

		dialog.open();

		const panel = document.body.querySelector('.ck-link-dialog__panel') as HTMLElement;
		expect(panel.parentElement).toBe(document.body);
		expect(dialog.element!.contains(panel)).toBe(false);

		dialog.close();
		expect(dialog.element!.contains(panel)).toBe(true);
		dialog.destroy();
		clippingAncestor.remove();
	});

	it('row 12221 / reference-editor#12818: portalled link panel remains interactive inside modal-like clipping ancestors', () => {
		const clippingAncestor = document.createElement('div');
		Object.assign(clippingAncestor.style, { overflow: 'hidden', height: '40px' });
		const dialog = new LinkDialogView(undefined, []);
		dialog.render();
		clippingAncestor.appendChild(dialog.element!);
		document.body.appendChild(clippingAncestor);
		dialog.set('isEnabled', true);

		dialog.open();
		const panel = document.body.querySelector('.ck-link-dialog__panel') as HTMLElement;
		const input = panel.querySelector<HTMLInputElement>('input[aria-label="Link URL"]')!;

		input.value = 'https://example.com';
		input.dispatchEvent(new Event('input', { bubbles: true }));

		expect(panel.parentElement).toBe(document.body);
		expect(document.activeElement).toBe(input);
		expect(input.value).toBe('https://example.com');
		expect(dialog.isOpen()).toBe(true);
		dialog.destroy();
		clippingAncestor.remove();
	});
});
