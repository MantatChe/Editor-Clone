// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { model, view } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import {
	AUDIO_ASSET_ID_ATTRIBUTE,
	AUDIO_EMBED_COMMAND,
	AUDIO_EMBED_MARKER,
	AUDIO_EMBED_MODEL,
	AUDIO_MIME_TYPE_ATTRIBUTE,
	AUDIO_SOURCE_ATTRIBUTE,
	AUDIO_TITLE_ATTRIBUTE,
	AudioEmbed,
	AudioEmbedEditing,
	normalizeAudioAssetId,
	normalizeAudioMimeType,
	normalizeAudioSource,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';

const AUDIO_URL = 'https://cdn.example.test/audio/intro.mp3';

function semanticAudioHtml(): string {
	return `<audio data-editor-clone-audio-embed="true" data-audio-src="${AUDIO_URL}" data-audio-mime-type="audio/mpeg" title="Intro" controls="controls" src="${AUDIO_URL}" preload="metadata"></audio>`;
}

describe('AudioEmbed', () => {
	it('normalizes safe audio sources and rejects scriptable sources', () => {
		expect(normalizeAudioSource(' https://cdn.example.test/audio.mp3 ')).toBe('https://cdn.example.test/audio.mp3');
		expect(normalizeAudioSource('/uploads/audio/intro.mp3')).toBe('/uploads/audio/intro.mp3');
		expect(normalizeAudioSource('javascript:alert(1)')).toBeNull();
		expect(normalizeAudioSource('data:text/html,<script>alert(1)</script>')).toBeNull();
		expect(normalizeAudioSource('//cdn.example.test/audio.mp3')).toBeNull();
		expect(normalizeAudioSource('/uploads/../secret.mp3')).toBeNull();
		expect(normalizeAudioSource('/uploads/%2e%2e/secret.mp3')).toBeNull();
		expect(normalizeAudioAssetId(' asset-123/path ')).toBe('asset-123/path');
		expect(normalizeAudioAssetId('../asset')).toBeNull();
		expect(normalizeAudioAssetId('asset/../secret')).toBeNull();
		expect(normalizeAudioAssetId('asset/%2e%2e/secret')).toBeNull();
		expect(normalizeAudioMimeType(' Audio/MPEG ')).toBe('audio/mpeg');
		expect(normalizeAudioMimeType('text/html')).toBeNull();
	});

	it('registers audio embed schema and command', async () => {
		const editor = await TestEditor.create({}, [Paragraph, AudioEmbedEditing]);
		expect(editor.model.schema.isRegistered(AUDIO_EMBED_MODEL)).toBe(true);
		expect(editor.model.schema.isBlock(AUDIO_EMBED_MODEL)).toBe(true);
		expect(editor.model.schema.isObject(AUDIO_EMBED_MODEL)).toBe(true);
		expect(editor.model.schema.checkAttribute(AUDIO_EMBED_MODEL, AUDIO_SOURCE_ATTRIBUTE)).toBe(true);
		expect(editor.commands.get(AUDIO_EMBED_COMMAND)).toBeTruthy();
		await editor.destroy();
	});

	it('inserts URL audio embeds as semantic audio data and controlled editing widgets', async () => {
		const editor = await TestEditor.create({}, [Paragraph, AudioEmbedEditing]);
		editor.setData('<p>Intro</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));

		editor.execute(AUDIO_EMBED_COMMAND, {
			src: AUDIO_URL,
			mimeType: 'audio/mpeg',
			title: 'Intro',
		});

		const audio = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(audio.name).toBe(AUDIO_EMBED_MODEL);
		expect(audio.getAttribute(AUDIO_SOURCE_ATTRIBUTE)).toBe(AUDIO_URL);
		expect(audio.getAttribute(AUDIO_MIME_TYPE_ATTRIBUTE)).toBe('audio/mpeg');
		expect(audio.getAttribute(AUDIO_TITLE_ATTRIBUTE)).toBe('Intro');
		expect(editor.getData()).toBe(`<p>Intro</p>${semanticAudioHtml()}`);

		const wrapper = findViewElement(editor.editing.view.getRoot('main')!, element =>
			(element.getAttribute('class') ?? '').split(/\s+/).includes('editor-audio-embed'),
		);
		expect(wrapper?.getAttribute(AUDIO_EMBED_MARKER)).toBe('true');
		const audioControl = findViewElement(wrapper!, element => element.name === 'audio');
		expect(audioControl?.getAttribute('src')).toBeUndefined();
		expect(audioControl?.getAttribute('data-preview-src')).toBe(AUDIO_URL);
		expect(audioControl?.getAttribute('controls')).toBe('controls');
		await editor.destroy();
	});

	it('preserves uploaded asset references without requiring a playable URL', async () => {
		const editor = await TestEditor.create({}, [Paragraph, AudioEmbedEditing]);
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(AUDIO_EMBED_COMMAND, { assetId: 'asset-123', title: 'Uploaded clip' });
		const audio = editor.model.getRoot('main')!.getChild(1) as model.Element;
		expect(audio.name).toBe(AUDIO_EMBED_MODEL);
		expect(audio.getAttribute(AUDIO_ASSET_ID_ATTRIBUTE)).toBe('asset-123');
		expect(editor.getData()).toBe(
			'<p>Before</p><audio data-editor-clone-audio-embed="true" data-audio-asset-id="asset-123" title="Uploaded clip" controls="controls" preload="metadata"></audio>',
		);
		expect(findViewElement(editor.editing.view.getRoot('main')!, element => element.name === 'audio')).toBeNull();
		expect(
			findViewElement(editor.editing.view.getRoot('main')!, element =>
				(element.getAttribute('class') ?? '').split(/\s+/).includes('editor-audio-embed__placeholder'),
			),
		).toBeTruthy();
		await editor.destroy();
	});

	it('can resolve uploaded asset references to controlled audio URLs for editing and data output', async () => {
		const editor = await TestEditor.create(
			{
				mediaEmbed: {
					audio: {
						assetUrlResolver: (assetId: string) => `/assets/${assetId}.mp3`,
					},
				},
			},
			[Paragraph, AudioEmbedEditing],
		);
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(AUDIO_EMBED_COMMAND, { assetId: 'asset-456' });
		expect(editor.getData()).toBe(
			'<p>Before</p><audio data-editor-clone-audio-embed="true" data-audio-asset-id="asset-456" controls="controls" src="/assets/asset-456.mp3" preload="metadata"></audio>',
		);
		const audioControl = findViewElement(editor.editing.view.getRoot('main')!, element => element.name === 'audio');
		expect(audioControl?.getAttribute('src')).toBeUndefined();
		expect(audioControl?.getAttribute('data-preview-src')).toBe('/assets/asset-456.mp3');
		await editor.destroy();
	});

	it('can output provider embed wrappers when configured', async () => {
		const editor = await TestEditor.create({ mediaEmbed: { audio: { dataOutput: 'provider' } } }, [
			Paragraph,
			AudioEmbedEditing,
		]);
		editor.execute(AUDIO_EMBED_COMMAND, { src: AUDIO_URL, mimeType: 'audio/mpeg' });
		const html = editor.getData();
		expect(html).toContain('class="media-embed"');
		expect(html).toContain('data-editor-clone-media-embed="true"');
		expect(html).toContain('data-provider="audio"');
		expect(html).toContain(`data-url="${AUDIO_URL}"`);
		expect(html).toContain(`<audio ${AUDIO_EMBED_MARKER}="true"`);
		await editor.destroy();
	});

	it('round-trips semantic audio and provider-wrapper audio HTML', async () => {
		const editor = await TestEditor.create({}, [Paragraph, AudioEmbedEditing]);
		editor.setData(
			`<p>Before</p>${semanticAudioHtml()}<div class="media-embed" data-editor-clone-media-embed="true" data-provider="audio" data-url="${AUDIO_URL}"><audio controls src="${AUDIO_URL}"></audio></div>`,
		);
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(1) as model.Element;
		const second = root.getChild(2) as model.Element;
		expect(first.name).toBe(AUDIO_EMBED_MODEL);
		expect(second.name).toBe(AUDIO_EMBED_MODEL);
		expect(first.getAttribute(AUDIO_SOURCE_ATTRIBUTE)).toBe(AUDIO_URL);
		expect(second.getAttribute(AUDIO_SOURCE_ATTRIBUTE)).toBe(AUDIO_URL);
		expect(editor.getData()).toContain(AUDIO_EMBED_MARKER);
		await editor.destroy();
	});

	it('updates selected audio embeds through the public command', async () => {
		const editor = await TestEditor.create({}, [Paragraph, AudioEmbedEditing]);
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(AUDIO_EMBED_COMMAND, { assetId: 'asset-123', title: 'Old title' });
		const audio = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(audio)));

		editor.execute(AUDIO_EMBED_COMMAND, { src: AUDIO_URL, assetId: 'asset-123', title: 'New title' });
		expect(audio.getAttribute(AUDIO_SOURCE_ATTRIBUTE)).toBe(AUDIO_URL);
		expect(audio.getAttribute(AUDIO_ASSET_ID_ATTRIBUTE)).toBe('asset-123');
		expect(audio.getAttribute(AUDIO_TITLE_ATTRIBUTE)).toBe('New title');
		expect(editor.getData()).toContain('title="New title"');
		await editor.destroy();
	});

	it('registers an audio embed toolbar component', async () => {
		const editor = await TestEditor.create({}, [Paragraph, AudioEmbed]);
		expect(editor.ui.componentFactory.has(AUDIO_EMBED_COMMAND)).toBe(true);
		const dialog = editor.ui.componentFactory.create(AUDIO_EMBED_COMMAND);
		dialog.render();
		expect(dialog.element?.querySelector('button[aria-label="Audio embed"]')).toBeTruthy();
		expect(dialog.element?.querySelector('input[aria-label="Audio URL"]')).toBeTruthy();
		expect(dialog.element?.querySelector('input[aria-label="Audio asset ID"]')).toBeTruthy();
		await editor.destroy();
	});

	it('prefills toolbar fields from the selected audio embed command value', async () => {
		const editor = await TestEditor.create({}, [Paragraph, AudioEmbed]);
		editor.setData('<p>Before</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 'end')));
		editor.execute(AUDIO_EMBED_COMMAND, {
			src: AUDIO_URL,
			assetId: 'asset-123',
			mimeType: 'audio/mpeg',
			title: 'Intro',
		});
		const audio = editor.model.getRoot('main')!.getChild(1) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(audio)));

		const dialog = editor.ui.componentFactory.create(AUDIO_EMBED_COMMAND) as {
			render: () => void;
			open: () => void;
			element: HTMLElement | null;
		};
		dialog.render();
		dialog.open();
		expect((dialog.element?.querySelector('input[aria-label="Audio URL"]') as HTMLInputElement).value).toBe(
			AUDIO_URL,
		);
		expect((dialog.element?.querySelector('input[aria-label="Audio asset ID"]') as HTMLInputElement).value).toBe(
			'asset-123',
		);
		expect((dialog.element?.querySelector('input[aria-label="Audio MIME type"]') as HTMLInputElement).value).toBe(
			'audio/mpeg',
		);
		expect((dialog.element?.querySelector('input[aria-label="Audio title"]') as HTMLInputElement).value).toBe(
			'Intro',
		);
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
