// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { type EditorCreateConfig } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { GeneralHtmlSupport } from '../../general-html-support/src/index.js';
import { Clipboard } from '../src/index.js';
import { prepareImportedHtml } from '../src/html/prepareimportedhtml.js';
import { TestEditor } from './_helpers.js';

interface UnsafeEmbedCompatibilityConfig extends EditorCreateConfig {
	readonly convert_unsafe_embeds?: boolean;
	readonly invalid_elements?: string;
}

describe('reverse row 29673 / tinymce#9516 unsafe object conversion', () => {
	it('discards the object instead of creating an iframe when iframe is invalid', async () => {
		const editor = await createEditor({
			convert_unsafe_embeds: true,
			invalid_elements: 'applet,canvas,form,iframe',
		});

		const prepared = prepareImportedHtml(
			editor,
			'<object data="https://developer.mozilla.org/en-US/docs/Web/HTML/Element/object" ' +
				'type="text/html" width="600" height="400">Fallback</object>',
		);

		expect(prepared ?? '').not.toContain('<object');
		expect(prepared ?? '').not.toContain('<iframe');
		await editor.destroy();
	});

	it('converts an opted-in generic object to a restricted iframe when iframe is valid', async () => {
		const editor = await createEditor({
			convert_unsafe_embeds: true,
			invalid_elements: 'applet,canvas,form',
		});

		const prepared = prepareImportedHtml(
			editor,
			'<object data="https://example.com/embed" type="text/html" width="640" height="360" title="Demo">' +
				'Fallback</object>',
		);

		expect(prepared).toBe(
			'<iframe src="https://example.com/embed" title="Demo" width="640" height="360" ' +
				'sandbox="" loading="lazy" referrerpolicy="no-referrer"></iframe>',
		);
		await editor.destroy();
	});

	it('never converts media objects or unsafe URL protocols', async () => {
		const editor = await createEditor({ convert_unsafe_embeds: true });

		const prepared = prepareImportedHtml(
			editor,
			'<object data="/movie.mp4" type="video/mp4"></object>' +
				'<object data="javascript:alert(1)" type="text/html"></object>',
		);

		expect(prepared ?? '').not.toContain('<object');
		expect(prepared ?? '').not.toContain('<iframe');
		expect(prepared ?? '').not.toContain('javascript:');
		await editor.destroy();
	});

	it('round-trips a converted iframe through the HTML paste data pipeline', async () => {
		const editor = await TestEditor.create({ convert_unsafe_embeds: true } as UnsafeEmbedCompatibilityConfig, [
			Paragraph,
			GeneralHtmlSupport,
			Clipboard,
		]);

		try {
			editor.editing.view.fire(
				'paste',
				htmlPaste('<object data="about:blank" type="text/html" title="Pasted embed"></object>'),
			);

			expect(editor.getData()).toBe(
				'<iframe src="about:blank" title="Pasted embed" sandbox="" loading="lazy" ' +
					'referrerpolicy="no-referrer"></iframe>',
			);
		} finally {
			await editor.destroy();
		}
	});
});

async function createEditor(config: UnsafeEmbedCompatibilityConfig): Promise<TestEditor> {
	return TestEditor.create(config, [Paragraph, Clipboard]);
}

function htmlPaste(html: string): ClipboardEvent {
	return {
		preventDefault: () => undefined,
		clipboardData: {
			getData: (type: string) => (type === 'text/html' ? html : ''),
		},
	} as unknown as ClipboardEvent;
}
