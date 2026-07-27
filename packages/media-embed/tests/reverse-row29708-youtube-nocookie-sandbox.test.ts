// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import {
	DEFAULT_MEDIA_EMBED_PROVIDERS,
	MEDIA_EMBED_COMMAND,
	MediaEmbedEditing,
	resolveMediaEmbed,
	shouldSandboxMediaEmbed,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

const PRIVACY_EMBED_URL = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';

describe('reverse row 29708 / tinymce#9617 youtube-nocookie sandbox exclusion', () => {
	it('supports the official privacy embed origin and excludes it from sandboxing by default', async () => {
		const resolution = resolveMediaEmbed(PRIVACY_EMBED_URL, DEFAULT_MEDIA_EMBED_PROVIDERS);
		expect(resolution).toMatchObject({
			provider: 'youtube',
			iframeSrc: PRIVACY_EMBED_URL,
		});

		const editor = await TestEditor.create({}, [Paragraph, MediaEmbedEditing]);
		editor.setData('<p>Intro</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(MEDIA_EMBED_COMMAND, { url: PRIVACY_EMBED_URL });

		const data = editor.getData();
		expect(data).toContain(`src="${PRIVACY_EMBED_URL}"`);
		expect(data).not.toContain(' sandbox=');
		await editor.destroy();
	});

	it('allows applications to restore sandboxing for the privacy host', async () => {
		const editor = await TestEditor.create({ mediaEmbed: { sandboxIframeExclusions: [] } }, [
			Paragraph,
			MediaEmbedEditing,
		]);
		editor.setData('<p>Intro</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(MEDIA_EMBED_COMMAND, { url: PRIVACY_EMBED_URL });

		expect(editor.getData()).toContain('sandbox="allow-scripts allow-popups allow-presentation"');
		await editor.destroy();
	});

	it('anchors exact and wildcard exclusions to parsed hostnames', async () => {
		const editor = await TestEditor.create(
			{
				mediaEmbed: {
					sandboxIframeExclusions: ['https://trusted-video.example/path', '*.trusted-cdn.example'],
				},
			},
			[Paragraph, MediaEmbedEditing],
		);

		expect(shouldSandboxMediaEmbed(editor, 'https://trusted-video.example/embed/1')).toBe(false);
		expect(shouldSandboxMediaEmbed(editor, 'https://edge.trusted-cdn.example/embed/1')).toBe(false);
		expect(shouldSandboxMediaEmbed(editor, 'https://trusted-video.example.evil.test/embed/1')).toBe(true);
		expect(shouldSandboxMediaEmbed(editor, 'https://youtube-nocookie.com.evil.test/embed/1')).toBe(true);
		expect(shouldSandboxMediaEmbed(editor, 'javascript:alert(1)')).toBe(true);
		await editor.destroy();
	});
});
