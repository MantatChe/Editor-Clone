// 修订追踪功能测试
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Locale } from '@editor-clone/utils';
import { TrackChangesEditing } from '../src/index.js';
import {
	normalizeSuggestionId,
	suggestionMarkerName,
	isSuggestionMarkerName,
	suggestionIdFromMarkerName,
	serializeSuggestion,
	parseSerializedSuggestion,
	extractSerializedSuggestions,
	rangesOverlap,
	extractTextFromRange,
	injectSuggestionMarkerAttributes,
	stripInternalSuggestionMarkerAttributes,
	type Suggestion,
} from '../src/index.js';
import { TrackChangesRepository } from '../src/index.js';
import { TrackChangesSidebarView } from '../src/index.js';

// 创建测试用编辑器，包含TrackChangesEditing插件
class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, TrackChangesEditing],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function expectSuggestion(value: unknown): Suggestion {
	expect(value).toBeTruthy();
	return value as Suggestion;
}

describe('TrackChanges: 修订追踪功能测试', () => {
	// === 1. 启用/禁用追踪模式 ===
	it('toggleTrackChanges 命令可以启用追踪模式', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: false },
		});
		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		expect(editing.isSuggestionModeEnabled).toBe(false);

		editor.execute('toggleTrackChanges', { enabled: true });
		expect(editing.isSuggestionModeEnabled).toBe(true);
		await editor.destroy();
	});

	it('toggleTrackChanges 命令可以禁用追踪模式', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true },
		});
		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		expect(editing.isSuggestionModeEnabled).toBe(true);

		editor.execute('toggleTrackChanges', { enabled: false });
		expect(editing.isSuggestionModeEnabled).toBe(false);
		await editor.destroy();
	});

	it('row 11483 / reference-editor#11788: track changes sidebar formats today in Chinese with 24-hour time', () => {
		const now = new Date();
		const repo = new TrackChangesRepository();
		repo.upsertSuggestion({
			id: 'zh-time-suggestion',
			type: 'insertion',
			proposedText: '新增',
			createdAt: now.toISOString(),
			author: { id: 'u1', name: 'Alice' },
		});
		const sidebar = new TrackChangesSidebarView(
			repo,
			new Locale({ uiLanguage: 'zh-CN', contentLanguage: 'zh-CN' }),
		);

		sidebar.render();
		const time = sidebar.element!.querySelector<HTMLTimeElement>('.ck-suggestion-card__time');

		expect(time).toBeTruthy();
		expect(time!.getAttribute('datetime')).toBe(now.toISOString());
		expect(time!.textContent).toMatch(/^今天 \d{2}:\d{2}$/);
		expect(time!.textContent).not.toContain('Today');
		sidebar.destroy();
	});

	it('setSuggestionMode 直接切换追踪模式', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: false },
		});
		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		expect(editing.isSuggestionModeEnabled).toBe(false);

		editing.setSuggestionMode(true);
		expect(editing.isSuggestionModeEnabled).toBe(true);

		editing.setSuggestionMode(false);
		expect(editing.isSuggestionModeEnabled).toBe(false);
		await editor.destroy();
	});

	// === 2. 插入suggestion ===
	it('suggestInsertion 创建插入类型的suggestion', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true, currentUser: { id: 'user1', name: 'Alice' } },
		});
		editor.setData('<p>hello</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		// 将光标放在段落末尾
		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		const result = expectSuggestion(editor.execute('suggestInsertion', { text: ' world' }));
		expect(result.type).toBe('insertion');
		expect(result.status).toBe('pending');
		expect(result.proposedText).toBe(' world');
		await editor.destroy();
	});

	it('suggestInsertion 带指定ID创建suggestion', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true },
		});
		editor.setData('<p>text</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		const result = expectSuggestion(editor.execute('suggestInsertion', { text: ' added', id: 'my-suggestion-1' }));
		expect(result.id).toBe('my-suggestion-1');
		await editor.destroy();
	});

	// === 3. 删除suggestion ===
	it('suggestDeletion 创建删除类型的suggestion', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true, currentUser: { id: 'user1', name: 'Alice' } },
		});
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		// 选中 "world" (offset 6 to 11)
		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 6), w.createPositionAt(para, 11)));
		});

		const result = expectSuggestion(editor.execute('suggestDeletion', {}));
		expect(result.type).toBe('deletion');
		expect(result.status).toBe('pending');
		expect(result.originalText).toBe('world');
		await editor.destroy();
	});

	it('suggestDeletion 使用 backward direction 删除一个字符', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true },
		});
		editor.setData('<p>abc</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		// 将光标放在 offset 2 ("c" 之前)
		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 2));
		});

		const result = expectSuggestion(editor.execute('suggestDeletion', { direction: 'backward' }));
		expect(result.type).toBe('deletion');
		expect(result.originalText).toBe('b');
		await editor.destroy();
	});

	// === 4. 接受suggestion ===
	it('acceptSuggestion 接受插入suggestion后内容保留', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true },
		});
		editor.setData('<p>hello</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		const suggestion = expectSuggestion(editor.execute('suggestInsertion', { text: ' world' }));

		// 接受suggestion
		const result = expectSuggestion(editor.execute('acceptSuggestion', { suggestionId: suggestion.id }));
		expect(result.status).toBe('accepted');

		// 内容应保留插入的文本
		const data = editor.getData();
		expect(data).toContain('hello');
		expect(data).toContain('world');
		await editor.destroy();
	});

	it('acceptSuggestion 接受删除suggestion后内容被删除', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true },
		});
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		// 选中 "world"
		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 6), w.createPositionAt(para, 11)));
		});

		const suggestion = expectSuggestion(editor.execute('suggestDeletion', {}));

		// 接受删除suggestion
		editor.execute('acceptSuggestion', { suggestionId: suggestion.id });

		// 内容应不再包含 "world"
		const data = editor.getData();
		expect(data).not.toContain('world');
		await editor.destroy();
	});

	// === 5. 拒绝suggestion ===
	it('rejectSuggestion 拒绝插入suggestion后插入文本被移除', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true },
		});
		editor.setData('<p>hello</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		const suggestion = expectSuggestion(editor.execute('suggestInsertion', { text: ' world' }));

		// 拒绝suggestion
		const result = expectSuggestion(editor.execute('rejectSuggestion', { suggestionId: suggestion.id }));
		expect(result.status).toBe('rejected');

		// 内容应不包含插入的文本
		const data = editor.getData();
		expect(data).not.toContain('world');
		await editor.destroy();
	});

	it('rejectSuggestion 拒绝删除suggestion后原内容保留', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true },
		});
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		// 选中 "world"
		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 6), w.createPositionAt(para, 11)));
		});

		const suggestion = expectSuggestion(editor.execute('suggestDeletion', {}));

		// 拒绝删除suggestion
		editor.execute('rejectSuggestion', { suggestionId: suggestion.id });

		// 原内容应保留
		const data = editor.getData();
		expect(data).toContain('world');
		await editor.destroy();
	});

	// === 6. Repository 管理 ===
	it('repository 跟踪所有pending suggestions', async () => {
		const editor = await TestEditor.create({
			trackChanges: { enabled: true },
		});
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});
		editor.execute('suggestInsertion', { text: ' foo', id: 'ins-1' });

		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
		});
		editor.execute('suggestDeletion', { id: 'del-1' });

		const editing = editor.plugins.get('TrackChangesEditing') as TrackChangesEditing;
		const pending = editing.repository.pendingSuggestions;
		expect(pending.length).toBe(2);
		await editor.destroy();
	});

	it('repository.getSuggestion 返回已存在的suggestion', async () => {
		const repo = new TrackChangesRepository({ currentUser: { id: 'u1', name: 'Bob' } });
		const result = repo.upsertSuggestion({
			id: 'test-id',
			type: 'insertion',
			status: 'pending',
			proposedText: 'new text',
		});
		expect(result.id).toBe('test-id');

		const found = repo.getSuggestion('test-id');
		expect(found).toBeTruthy();
		expect(found!.proposedText).toBe('new text');
	});

	// === 7. Suggestion工具函数 ===
	it('normalizeSuggestionId 清理特殊字符', () => {
		// 尾部连字符也会被去掉 (/^-+|-+$/gu)
		expect(normalizeSuggestionId('hello world!')).toBe('hello-world');
		expect(normalizeSuggestionId('suggestion:abc')).toBe('abc');
		expect(normalizeSuggestionId('valid-id')).toBe('valid-id');
	});

	it('suggestionMarkerName 和 suggestionIdFromMarkerName 互为逆操作', () => {
		const id = 'my-suggestion';
		const markerName = suggestionMarkerName(id);
		expect(isSuggestionMarkerName(markerName)).toBe(true);
		const extractedId = suggestionIdFromMarkerName(markerName);
		expect(extractedId).toBe(id);
	});

	it('isSuggestionMarkerName 正确识别非suggestion标记名', () => {
		expect(isSuggestionMarkerName('comment:thread1')).toBe(false);
		expect(isSuggestionMarkerName('suggestion:')).toBe(false);
		expect(isSuggestionMarkerName('suggestion:abc')).toBe(true);
	});

	// === 8. 序列化和反序列化 ===
	it('serializeSuggestion 和 parseSerializedSuggestion 正确往返', () => {
		const suggestion = {
			id: 'test-1',
			type: 'insertion' as const,
			status: 'pending' as const,
			author: { id: 'u1', name: 'Alice' },
			createdAt: '2024-01-01T00:00:00.000Z',
			updatedAt: '2024-01-01T00:00:00.000Z',
			proposedText: 'hello',
			conflictsWith: [] as string[],
		};

		const serialized = serializeSuggestion(suggestion);
		const parsed = parseSerializedSuggestion(serialized);
		expect(parsed).toBeTruthy();
		expect(parsed!.id).toBe('test-1');
		expect(parsed!.type).toBe('insertion');
		expect(parsed!.proposedText).toBe('hello');
	});

	it('parseSerializedSuggestion 处理无效输入返回null', () => {
		expect(parseSerializedSuggestion(null)).toBeNull();
		expect(parseSerializedSuggestion('')).toBeNull();
		expect(parseSerializedSuggestion('not-json')).toBeNull();
	});

	// === 9. extractSerializedSuggestions ===
	it('extractSerializedSuggestions 从HTML中提取suggestion数据', () => {
		const html =
			'<p><suggestion-start suggestion-id="s1" type="insertion"></suggestion-start>text<suggestion-end suggestion-id="s1"></suggestion-end></p>';
		const suggestions = extractSerializedSuggestions(html);
		expect(suggestions.length).toBe(1);
		expect(suggestions[0]!.id).toBe('s1');
		expect(suggestions[0]!.type).toBe('insertion');
	});

	// === 10. 注册所有命令 ===
	it('TrackChangesEditing 注册所有必要命令', async () => {
		const editor = await TestEditor.create();
		expect(editor.commands.get('toggleTrackChanges')).toBeTruthy();
		expect(editor.commands.get('suggestInsertion')).toBeTruthy();
		expect(editor.commands.get('suggestDeletion')).toBeTruthy();
		expect(editor.commands.get('acceptSuggestion')).toBeTruthy();
		expect(editor.commands.get('rejectSuggestion')).toBeTruthy();
		expect(editor.commands.get('resolveSuggestionConflict')).toBeTruthy();
		await editor.destroy();
	});

	// === 11. Repository accept/reject ===
	it('repository.accept 正确更改suggestion状态', () => {
		const repo = new TrackChangesRepository();
		repo.upsertSuggestion({ id: 'a1', type: 'insertion', status: 'pending' });
		const result = repo.accept('a1');
		expect(result).toBeTruthy();
		expect(result!.status).toBe('accepted');
		expect(result!.resolution).toBe('accepted');
	});

	it('repository.reject 正确更改suggestion状态', () => {
		const repo = new TrackChangesRepository();
		repo.upsertSuggestion({ id: 'b1', type: 'deletion', status: 'pending' });
		const result = repo.reject('b1', 'user rejected');
		expect(result).toBeTruthy();
		expect(result!.status).toBe('rejected');
		expect(result!.resolution).toBe('user rejected');
	});

	// === 12. injectSuggestionMarkerAttributes ===
	it('injectSuggestionMarkerAttributes 注入内部标记属性', () => {
		const html = '<suggestion-start suggestion-id="s1" type="insertion"></suggestion-start>';
		const result = injectSuggestionMarkerAttributes(html);
		expect(result).toContain('data-editor-clone-marker="suggestion"');
		expect(result).toContain('data-editor-clone-marker-name="suggestion:s1"');
	});

	// === 13. stripInternalSuggestionMarkerAttributes ===
	it('stripInternalSuggestionMarkerAttributes 移除内部标记属性', () => {
		const html =
			'<suggestion-start suggestion-id="s1" data-editor-clone-marker="suggestion" data-editor-clone-marker-name="suggestion:s1" data-editor-clone-marker-boundary="start"></suggestion-start>';
		const result = stripInternalSuggestionMarkerAttributes(html);
		expect(result).not.toContain('data-editor-clone-marker=');
		expect(result).not.toContain('data-editor-clone-marker-name=');
		expect(result).not.toContain('data-editor-clone-marker-boundary=');
		expect(result).toContain('suggestion-id="s1"');
	});

	// === 14. onChange 回调 ===
	it('onChange 回调在suggestion变化时被触发', async () => {
		const changes: unknown[] = [];
		const editor = await TestEditor.create({
			trackChanges: {
				enabled: true,
				onChange: (suggestions: unknown) => changes.push(suggestions),
			},
		});
		editor.setData('<p>hello</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});
		editor.execute('suggestInsertion', { text: ' world' });

		// onChange应该被触发
		expect(changes.length).toBeGreaterThan(0);
		await editor.destroy();
	});

	// === 15. addConflict ===
	it('repository.addConflict 双向记录冲突关系', () => {
		const repo = new TrackChangesRepository();
		repo.upsertSuggestion({ id: 'x1', type: 'insertion', status: 'pending' });
		repo.upsertSuggestion({ id: 'x2', type: 'deletion', status: 'pending' });
		repo.addConflict('x1', 'x2');

		const s1 = repo.getSuggestion('x1')!;
		const s2 = repo.getSuggestion('x2')!;
		expect(s1.conflictsWith).toContain('x2');
		expect(s2.conflictsWith).toContain('x1');
	});
});
