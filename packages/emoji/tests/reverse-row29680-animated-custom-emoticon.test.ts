import { afterEach, describe, expect, it } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import { configureEmojiCatalog, EmojiEditing, EmojiPickerView, loadEmojiCatalog, searchEmojis } from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Typing, EmojiEditing],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('reverse row 29680 / tinymce#9537 custom animated emoticons', () => {
	afterEach(() => {
		configureEmojiCatalog(undefined);
	});

	it('renders and inserts a configured animated WebP emoticon as safe inline image content', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Celebrate </p>',
			emoji: {
				definitions: [
					{
						id: 'party-parrot',
						name: 'Party Parrot',
						keywords: ['party', 'animated', 'parrot'],
						imageUrl: 'https://cdn.example.test/emoticons/party-parrot.webp',
						alt: 'Party parrot',
						width: 28,
						height: 28,
					},
				],
			},
		});
		await loadEmojiCatalog();

		const entry = searchEmojis('animated parrot', 1)[0]!;
		expect(entry).toMatchObject({
			id: 'party-parrot',
			imageUrl: 'https://cdn.example.test/emoticons/party-parrot.webp',
			alt: 'Party parrot',
			width: 28,
			height: 28,
		});

		const picker = new EmojiPickerView(undefined);
		picker.render();
		picker.setQuery('animated parrot');
		const preview = picker.element!.querySelector<HTMLImageElement>('img');
		expect(preview?.src).toBe('https://cdn.example.test/emoticons/party-parrot.webp');
		expect(preview?.alt).toBe('Party parrot');

		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});
		editor.execute('emoji', { entry });

		const data = editor.getData();
		expect(data).toContain('class="editor-custom-emoji"');
		expect(data).toContain('data-editor-emoji-id="party-parrot"');
		expect(data).toContain('src="https://cdn.example.test/emoticons/party-parrot.webp"');
		expect(data).toContain('alt="Party parrot"');
		expect(data).toContain('width="28"');
		expect(data).toContain('height="28"');

		picker.destroy();
		await editor.destroy();
	});

	it('rejects active-content URLs instead of inserting an unsafe custom emoticon', async () => {
		const editor = await TestEditor.create({
			initialData: '<p>Safe</p>',
			emoji: {
				definitions: [
					{
						id: 'unsafe',
						name: 'Unsafe',
						keywords: ['unsafe'],
						imageUrl: 'javascript:alert(1)',
					},
				],
			},
		});
		await loadEmojiCatalog();

		expect(searchEmojis('unsafe')).toEqual([]);
		editor.execute('emoji', {
			entry: {
				id: 'unsafe',
				name: 'Unsafe',
				keywords: ['unsafe'],
				imageUrl: 'javascript:alert(1)',
			},
		});
		expect(editor.getData()).toBe('<p>Safe</p>');

		await editor.destroy();
	});

	it('round-trips serialized custom emoticons and rejects unsafe image HTML on upcast', async () => {
		const editor = await TestEditor.create();

		editor.setData(
			'<p>Before <img class="editor-custom-emoji" data-editor-emoji-id="party-parrot" ' +
				'src="/assets/party-parrot.webp" alt="Party parrot" width="32" height="30"> after</p>',
		);
		expect(editor.getData()).toContain('data-editor-emoji-id="party-parrot"');
		expect(editor.getData()).toContain('src="/assets/party-parrot.webp"');
		expect(editor.getData()).toContain('width="32"');
		expect(editor.getData()).toContain('height="30"');

		editor.setData(
			'<p>Safe <img class="editor-custom-emoji" data-editor-emoji-id="unsafe" ' +
				'src="javascript:alert(1)" alt="Unsafe"></p>',
		);
		expect(editor.getData()).toBe('<p>Safe </p>');

		await editor.destroy();
	});
});
