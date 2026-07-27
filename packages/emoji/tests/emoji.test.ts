// 表情符号插件功能测试
import { describe, it, expect, vi } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Typing } from '@editor-clone/typing';
import {
	getEmojiCatalog,
	loadEmojiCatalog,
	isEmojiCharacter,
	searchEmojis,
	matchColonEmojiQuery,
	EmojiPickerView,
	EmojiEditing,
	resolveEmojiDefinitionsUrl,
	configureEmojiCatalog,
} from '../src/index.js';
import {
	isEmojiEnabled,
	isColonTriggerEnabled,
} from '../src/index.js';
import { collectTextBeforePosition } from '../src/index.js';

async function flushAsync(): Promise<void> {
	await Promise.resolve();
	await new Promise<void>(resolve => queueMicrotask(resolve));
}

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

describe('Emoji: 功能测试', () => {

	// === emoji 命令已注册 ===
	it('emoji 命令已注册', async () => {
		const editor = await TestEditor.create();
		expect(editor.commands.get('emoji')).toBeTruthy();
		await editor.destroy();
	});

	// === emoji 插入 ===
	it('emoji 命令可以在光标位置插入 emoji', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hello </p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		editor.execute('emoji', { emoji: '😀' });
		const data = editor.getData();
		expect(data).toContain('😀');
		await editor.destroy();
	});

	it('row 15225 / reference-editor#17819: inserting an emoji replaces a non-collapsed selection', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>replace me</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.setSelection(new model.Range(
				writer.createPositionAt(paragraph, 0),
				writer.createPositionAt(paragraph, 7),
			));
		});

		editor.execute('emoji', { emoji: '😀' });

		expect(editor.getData()).toBe('<p>😀 me</p>');
		await editor.destroy();
	});

	// === 无效 emoji 不插入 ===
	it('emoji 命令拒绝非 emoji 字符', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		editor.execute('emoji', { emoji: 'abc' });
		const data = editor.getData();
		expect(data).not.toContain('abc');
		// 原始文本应该保持
		expect(data).toContain('test');
		await editor.destroy();
	});

	// === 空 emoji 不插入 ===
	it('emoji 命令忽略空字符串', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>original</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		editor.execute('emoji', { emoji: '' });
		expect(editor.getData()).toContain('original');
		await editor.destroy();
	});

	// === getEmojiCatalog 返回非空数组 ===
	it('getEmojiCatalog 返回非空的 emoji 列表', () => {
		const catalog = getEmojiCatalog();
		expect(catalog.length).toBeGreaterThan(0);
	});

	// === catalog 条目有正确字段 ===
	it('catalog 条目包含 id, name, native, keywords 字段', () => {
		const catalog = getEmojiCatalog();
		const entry = catalog[0]!;
		expect(typeof entry.id).toBe('string');
		expect(typeof entry.name).toBe('string');
		expect(typeof entry.native).toBe('string');
		expect(Array.isArray(entry.keywords)).toBe(true);
	});

	// === isEmojiCharacter 正确判断 ===
	it('isEmojiCharacter 对 emoji 返回 true', () => {
		expect(isEmojiCharacter('😀')).toBe(true);
		expect(isEmojiCharacter('❤️')).toBe(true);
		expect(isEmojiCharacter('👍')).toBe(true);
	});

	it('isEmojiCharacter 对非 emoji 返回 false', () => {
		expect(isEmojiCharacter('a')).toBe(false);
		expect(isEmojiCharacter('hello')).toBe(false);
		expect(isEmojiCharacter('')).toBe(false);
	});

	// === searchEmojis 基本搜索 ===
	it('searchEmojis 空查询返回结果', () => {
		const results = searchEmojis('');
		expect(results.length).toBeGreaterThan(0);
	});

	it('searchEmojis 按关键词搜索返回匹配结果', () => {
		const results = searchEmojis('smile');
		expect(results.length).toBeGreaterThan(0);
		// 至少一个结果应该包含 smile 相关内容
		const hasSmile = results.some(
			e => e.id.includes('smile') || e.name.toLowerCase().includes('smile') || e.keywords.some(k => k.includes('smile'))
		);
		expect(hasSmile).toBe(true);
	});

	it('row 15235 / reference-editor#17840: direct phrase matches sort before split-token matches', async () => {
		await loadEmojiCatalog();

		const results = searchEmojis('smiling eyes', 5);

		expect(results.length).toBeGreaterThan(0);
		expect(results[0]!.name.toLowerCase()).toContain('smiling eyes');
	});

	// === searchEmojis 限制结果数量 ===
	it('searchEmojis 遵守 limit 参数', () => {
		const results = searchEmojis('', 5);
		expect(results.length).toBe(5);
	});

	// === searchEmojis 不存在的查询 ===
	it('searchEmojis 对不存在的查询返回空数组', () => {
		const results = searchEmojis('xyznonexistent123');
		expect(results.length).toBe(0);
	});

	it('emoji autocomplete picker shows a no-results state for unmatched queries (#17731)', () => {
		const picker = new EmojiPickerView(undefined);
		picker.render();

		picker.setQuery('xyznonexistent123');

		expect(picker.element?.textContent).toContain('No results found');
		picker.destroy();
	});

	it('row 15204 / reference-editor#17774: emoji picker announces layout changes when search results resize', () => {
		const picker = new EmojiPickerView(undefined);
		const listener = vi.fn();
		picker.on('layoutChanged', listener);
		picker.render();

		picker.setQuery('xyznonexistent123');

		expect(listener).toHaveBeenCalled();
		picker.destroy();
	});

	it('row 15485 / reference-editor#18334: emoji picker exposes results as listbox options', () => {
		const picker = new EmojiPickerView(undefined);
		picker.render();
		picker.setQuery('smile');

		const list = picker.element!.querySelector<HTMLElement>('.ck-emoji-picker__list')!;
		const options = [...list.querySelectorAll<HTMLButtonElement>('[role="option"]')].filter(
			option => !option.hidden,
		);

		expect(list.getAttribute('role')).toBe('listbox');
		expect(list.getAttribute('aria-label')).toBe('Emoji results');
		expect(options.length).toBeGreaterThan(0);
		expect(options[0]!.getAttribute('aria-label')).toBeTruthy();
		expect(options.some(option => option.getAttribute('aria-selected') === 'true')).toBe(true);
		picker.destroy();
	});

	it('row 15205 / reference-editor#17776: emoji filtering hides existing tiles instead of recreating them', () => {
		const picker = new EmojiPickerView(undefined);
		picker.render();
		picker.setQuery('smile');
		const smileButton = picker.element!.querySelector<HTMLButtonElement>('.ck-emoji-picker__item:not([hidden])')!;
		const label = smileButton.getAttribute('aria-label')!;

		picker.setQuery('xyznonexistent123');

		expect(picker.element!.contains(smileButton)).toBe(true);
		expect(smileButton.hidden).toBe(true);

		picker.setQuery(label);

		expect(picker.element!.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)).toBe(smileButton);
		expect(smileButton.hidden).toBe(false);
		picker.destroy();
	});

	it('row 15233 / reference-editor#17837: contextual emoji balloon is clamped above the viewport bottom', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const editing = editor.plugins.get('EmojiEditing') as unknown as {
			_positionContextual: (host: HTMLElement) => void;
		};
		const host = document.createElement('div');
		Object.assign(host.style, { position: 'fixed' });
		vi.spyOn(host, 'getBoundingClientRect').mockReturnValue({
			x: 0,
			y: 0,
			top: 0,
			left: 0,
			right: 250,
			bottom: 120,
			width: 250,
			height: 120,
			toJSON: () => ({}),
		} as DOMRect);
		vi.spyOn(window, 'getSelection').mockReturnValue({
			rangeCount: 1,
			getRangeAt: () => ({
				getBoundingClientRect: () =>
					({
						x: 300,
						y: 185,
						top: 185,
						left: 300,
						right: 301,
						bottom: 198,
						width: 1,
						height: 13,
						toJSON: () => ({}),
					}) as DOMRect,
			}),
		} as unknown as Selection);
		Object.defineProperty(window, 'innerHeight', { configurable: true, value: 200 });
		Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });

		editing._positionContextual(host);

		expect(Number.parseInt(host.style.top, 10)).toBeLessThanOrEqual(72);
		expect(Number.parseInt(host.style.left, 10)).toBeLessThanOrEqual(102);
		vi.restoreAllMocks();
		await editor.destroy();
	});

	it('row 15232 / reference-editor#17836: contextual emoji balloon repositions on viewport scroll and resize', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const editing = editor.plugins.get('EmojiEditing') as unknown as {
			_attachContextualViewportListeners: (host: HTMLElement) => () => void;
			_scheduleContextualPosition: (host: HTMLElement) => void;
		};
		const host = document.createElement('div');
		const positionSpy = vi.spyOn(editing, '_scheduleContextualPosition');
		const detach = editing._attachContextualViewportListeners(host);

		window.dispatchEvent(new Event('resize'));
		window.dispatchEvent(new Event('scroll'));

		expect(positionSpy).toHaveBeenCalledWith(host);
		expect(positionSpy).toHaveBeenCalledTimes(2);

		detach();
		positionSpy.mockClear();
		window.dispatchEvent(new Event('resize'));

		expect(positionSpy).not.toHaveBeenCalled();
		vi.restoreAllMocks();
		await editor.destroy();
	});

	it('row 15098 / reference-editor#17565: emoji picker focuses search and loops Tab inside the picker', () => {
		const picker = new EmojiPickerView(undefined);
		picker.render();
		document.body.appendChild(picker.element!);
		picker.setQuery('smile');

		picker.focus();
		const search = picker.element!.querySelector<HTMLInputElement>('input[aria-label="Search emoji"]')!;
		const items = [...picker.element!.querySelectorAll<HTMLButtonElement>('.ck-emoji-picker__item')];
		expect(document.activeElement).toBe(search);
		expect(items.length).toBeGreaterThan(0);

		const backward = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
		search.dispatchEvent(backward);
		expect(backward.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(items.at(-1));

		const forward = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
		items.at(-1)!.dispatchEvent(forward);
		expect(forward.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(search);
		picker.destroy();
	});

	it('row 15249 / reference-editor#17862: emoji picker tile area uses viewport-aware max height', () => {
		const picker = new EmojiPickerView(undefined);
		picker.render();

		const list = picker.element!.querySelector<HTMLElement>('.ck-emoji-picker__list')!;

		expect(list.style.maxHeight).toBe('min(265px, 40vh)');
		picker.destroy();
	});

	// === matchColonEmojiQuery 匹配测试 ===
	it('matchColonEmojiQuery 匹配 :smile 形式的查询', () => {
		const match = matchColonEmojiQuery('hello :smile');
		expect(match).toBeTruthy();
		expect(match!.query).toBe('smile');
	});

	it('matchColonEmojiQuery 匹配 : 开头', () => {
		const match = matchColonEmojiQuery(':');
		expect(match).toBeTruthy();
		expect(match!.query).toBe('');
	});

	it('row 15243 / reference-editor#17851: double colons do not trigger emoji autocomplete', () => {
		expect(matchColonEmojiQuery('::')).toBeNull();
		expect(matchColonEmojiQuery('abc ::')).toBeNull();
		expect(matchColonEmojiQuery('abc ::smile')).toBeNull();
		expect(matchColonEmojiQuery('abc :smile')).toMatchObject({ query: 'smile' });
	});

	it('matchColonEmojiQuery 没有冒号时返回 null', () => {
		const match = matchColonEmojiQuery('no colon here');
		expect(match).toBeNull();
	});

	it('row 15103 / reference-editor#17577: a space after the emoji colon trigger cancels autocomplete matching', () => {
		expect(matchColonEmojiQuery('Say : smile')).toBeNull();
		expect(matchColonEmojiQuery('Say :smile')).toMatchObject({ query: 'smile' });
	});

	it('row 15018 / reference-editor#17379: EmojiMentionIntegration opens the emoji picker from a colon query', async () => {
		const editor = await TestEditor.create({ initialData: '<p></p>' });
		const root = editor.model.getRoot('main')!;
		const paragraph = root.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.insertText('Say :thumb', paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-emoji-contextual');
		expect(host).toBeTruthy();
		expect(host?.querySelector('[aria-label="Thumbs Up"]')).toBeTruthy();
		await editor.destroy();
	});

	// === isEmojiEnabled 配置测试 ===
	it('isEmojiEnabled 默认返回 true', () => {
		expect(isEmojiEnabled(undefined)).toBe(true);
		expect(isEmojiEnabled(null)).toBe(true);
		expect(isEmojiEnabled({})).toBe(true);
	});

	it('isEmojiEnabled 可以禁用', () => {
		expect(isEmojiEnabled({ enabled: false })).toBe(false);
	});

	// === isColonTriggerEnabled 配置测试 ===
	it('isColonTriggerEnabled 默认返回 true', () => {
		expect(isColonTriggerEnabled(undefined)).toBe(true);
		expect(isColonTriggerEnabled({})).toBe(true);
	});

	it('isColonTriggerEnabled 可以禁用', () => {
		expect(isColonTriggerEnabled({ colonTrigger: false })).toBe(false);
	});

	// === collectTextBeforePosition 测试 ===
	it('collectTextBeforePosition 收集光标前的文本', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;
		const pos = model.Position.fromParentAndOffset(para, 5);
		const text = collectTextBeforePosition(pos);
		expect(text).toBe('hello');
		await editor.destroy();
	});

	it('row 15366 / reference-editor#18116: emoji definitions can be supplied as stringified JSON', async () => {
		const customDefinitions = JSON.stringify({
			emojis: {
				lab_flask_custom: {
					id: 'lab_flask_custom',
					name: 'Lab Flask Custom',
					keywords: ['lab', 'custom'],
					skins: [{ native: '🧪' }],
				},
			},
		});

		const editor = await TestEditor.create({ emoji: { definitions: customDefinitions } });
		await loadEmojiCatalog();

		expect(searchEmojis('lab custom', 1)[0]).toMatchObject({
			id: 'lab_flask_custom',
			name: 'Lab Flask Custom',
			native: '🧪',
		});
		await editor.destroy();
	});

	it('row 15382 / reference-editor#18144: emoji definition URLs can be resolved against an explicit base URI', () => {
		expect(resolveEmojiDefinitionsUrl('emoji/native.json', 'https://cdn.example.test/assets/').toString()).toBe(
			'https://cdn.example.test/assets/emoji/native.json',
		);

		configureEmojiCatalog(undefined);
	});
});
