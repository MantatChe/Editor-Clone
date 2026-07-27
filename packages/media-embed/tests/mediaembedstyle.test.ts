// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	MEDIA_EMBED_CLASS,
	MEDIA_EMBED_MARKER,
	MEDIA_EMBED_MODEL,
	MEDIA_EMBED_STYLE,
	MEDIA_EMBED_STYLE_COMMAND,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

const YOUTUBE_URL = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

function mediaHtml(className = MEDIA_EMBED_CLASS): string {
	return (
		`<div class="${className}" ${MEDIA_EMBED_MARKER}="true" data-url="${YOUTUBE_URL}" data-provider="youtube">` +
		'<iframe src="about:blank" frameborder="0" allowfullscreen loading="lazy"></iframe></div>'
	);
}

function firstEmbed(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

function selectEmbed(editor: TestEditor, embed: model.Element): void {
	editor.model.change(writer => writer.setSelection(writer.createRangeOn(embed)));
}

async function flushCommandRefresh(): Promise<void> {
	await new Promise<void>(resolve => queueMicrotask(resolve));
}

describe('MediaEmbedStyle', () => {
	it('round-trips media embed side style through data output', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml(`${MEDIA_EMBED_CLASS} media-embed-style-side`));

		const embed = firstEmbed(editor);
		expect(embed.name).toBe(MEDIA_EMBED_MODEL);
		expect(embed.getAttribute(MEDIA_EMBED_STYLE)).toBe('side');
		expect(editor.getData()).toContain('media-embed-style-side');
		await editor.destroy();
	});

	it('mediaEmbedStyle command applies and toggles off a preset on a selected media embed', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml());
		const embed = firstEmbed(editor);
		selectEmbed(editor, embed);
		await flushCommandRefresh();

		expect(editor.commands.get(MEDIA_EMBED_STYLE_COMMAND)?.isEnabled).toBe(true);
		editor.execute(MEDIA_EMBED_STYLE_COMMAND, { value: 'side' });
		expect(embed.getAttribute(MEDIA_EMBED_STYLE)).toBe('side');
		expect(editor.getData()).toContain('media-embed-style-side');

		editor.execute(MEDIA_EMBED_STYLE_COMMAND, { value: 'side' });
		expect(embed.hasAttribute(MEDIA_EMBED_STYLE)).toBe(false);
		expect(editor.getData()).not.toContain('media-embed-style-side');
		await editor.destroy();
	});

	it('replaces only managed style classes while preserving media embed base class', async () => {
		const editor = await TestEditor.create();
		editor.setData(mediaHtml(`${MEDIA_EMBED_CLASS} media-embed-style-side`));
		const embed = firstEmbed(editor);
		selectEmbed(editor, embed);
		await flushCommandRefresh();

		editor.execute(MEDIA_EMBED_STYLE_COMMAND, { value: 'alignCenter' });
		const data = editor.getData();
		expect(data).toContain(MEDIA_EMBED_CLASS);
		expect(data).toContain('media-embed-style-align-center');
		expect(data).not.toContain('media-embed-style-side');
		await editor.destroy();
	});

	it('registers mediaEmbedStyle toolbar dropdown with configured definitions', async () => {
		const editor = await TestEditor.create({
			mediaEmbed: {
				styles: [
					{ name: 'poster', title: 'Poster frame', className: 'media-embed-style-poster' },
					{ name: 'poster', title: 'Duplicate skipped', className: 'duplicate' },
					{ name: '__proto__', title: 'Invalid', className: 'invalid' },
				],
			},
		});
		expect(editor.ui.componentFactory.has(MEDIA_EMBED_STYLE_COMMAND)).toBe(true);
		const dropdown = editor.ui.componentFactory.create(MEDIA_EMBED_STYLE_COMMAND);
		dropdown.render();
		const options = [...(dropdown.element?.querySelectorAll('option') ?? [])].map(option => ({
			value: option.value,
			label: option.textContent,
		}));
		expect(options).toEqual([
			{ value: '', label: 'Default' },
			{ value: 'poster', label: 'Poster frame' },
		]);
		await editor.destroy();
	});

	it('disables mediaEmbedStyle outside selected media embeds', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Paragraph</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		await flushCommandRefresh();

		expect(editor.commands.get(MEDIA_EMBED_STYLE_COMMAND)?.isEnabled).toBe(false);
		await editor.destroy();
	});
});
