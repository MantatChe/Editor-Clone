// SPDX-License-Identifier: MIT
// mention功能的完整功能测试

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import {
	MENTION_ATTRIBUTE,
	MENTION_COMMAND,
	MENTION_CLASS,
	MENTION_MODEL,
	DEFAULT_MENTION_MARKERS,
	DEFAULT_MENTION_RESULT_LIMIT,
	DomWrapperView,
	MentionListItemView,
	MentionEditing,
	MentionView,
	MentionsView,
	matchMentionQuery,
	mentionLabel,
	mentionThreadId,
	normalizeMentionId,
	normalizeMentionName,
	normalizeMentionItem,
	filterStaticMentionItems,
	limitMentionItems,
	shouldSearchFeed,
	textContainsMentionMarker,
	collectTextBeforePosition,
	readMentionConfig,
} from '../src/index.js';
import type { ItemRenderer, MentionFeed, MentionFeedObjectItem } from '../src/index.js';
import { Paragraph, TestEditor, Typing } from './_helpers.js';
import { Table } from '../../table/dist/index.js';
import { HardBreak, HARD_BREAK_COMMAND } from '../../hard-break/dist/index.js';

// 辅助函数
function firstParagraph(editor: TestEditor): model.Element {
	return editor.model.getRoot('main')!.getChild(0) as model.Element;
}

function flushAsync(): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, 0));
}

describe('matchMentionQuery - @触发匹配', () => {
	it('row 12769 / reference-editor#13705: re-exports MentionFeed and ItemRenderer extension types', async () => {
		const feed: MentionFeed = async (query, marker) => [{ id: `${marker}${query}`, name: query }];
		const renderer: ItemRenderer = item => {
			const element = document.createElement('span');
			element.textContent = item.name ?? item.id;
			return element;
		};

		await expect(feed('alice', '@')).resolves.toMatchObject([{ id: '@alice' }]);
		expect(renderer({ id: '@alice', name: 'Alice' })).toBeInstanceOf(HTMLElement);
	});

	it('row 14266 / reference-editor#16044: re-exports mention dropdown view classes and object-item type', () => {
		const item: MentionFeedObjectItem = { id: '@alice', name: 'Alice' };
		const normalized = normalizeMentionItem(item, '@')!;
		const wrappedElement = document.createElement('span');
		wrappedElement.textContent = 'wrapped';

		const wrapper = new DomWrapperView(wrappedElement);
		const listItem = new MentionListItemView(normalized);
		const aliasItem = new MentionView(normalized);
		const dropdown = new MentionsView(undefined);

		wrapper.render();
		listItem.render();
		aliasItem.render();
		dropdown.render();

		expect(wrapper.element).toBe(wrappedElement);
		expect(listItem.element?.getAttribute('role')).toBe('option');
		expect(listItem.element?.getAttribute('aria-label')).toBe('@Alice');
		expect(aliasItem.element?.getAttribute('aria-label')).toBe('@Alice');
		expect(dropdown.element?.querySelector('[role="listbox"]')).toBeTruthy();

		wrapper.destroy();
		listItem.destroy();
		aliasItem.destroy();
		dropdown.destroy();
	});

	// 基本@触发匹配
	it('matches @mention query at the caret', () => {
		const result = matchMentionQuery('Hello @al', ['@', '#']);
		expect(result).toEqual({ marker: '@', query: 'al', markerStart: 6 });
	});

	// #标签触发匹配
	it('matches #tag query at the caret', () => {
		const result = matchMentionQuery('Tag #release-1', ['@', '#']);
		expect(result).toEqual({ marker: '#', query: 'release-1', markerStart: 4 });
	});

	it('row 7133 / reference-editor#5659: mention queries may contain spaces and slash characters', () => {
		expect(matchMentionQuery('Hello @Alice Bob', ['@'])).toEqual({
			marker: '@',
			query: 'Alice Bob',
			markerStart: 6,
		});
		expect(matchMentionQuery('Hello @Alice Bob/', ['@'])).toEqual({
			marker: '@',
			query: 'Alice Bob/',
			markerStart: 6,
		});
	});

	it('row 11612 / reference-editor#11957: whitespace-only mention queries after the marker do not match', () => {
		expect(matchMentionQuery('@ ', ['@'])).toBeNull();
		expect(matchMentionQuery('Hello @  ', ['@'])).toBeNull();
		expect(matchMentionQuery('Hello @Alice Bob', ['@'])).toEqual({
			marker: '@',
			query: 'Alice Bob',
			markerStart: 6,
		});
	});

	it('row 7814 / reference-editor#6398: mention queries may contain plus signs for entries like +1', () => {
		expect(matchMentionQuery('Vote @+', ['@'])).toEqual({
			marker: '@',
			query: '+',
			markerStart: 5,
		});
		expect(filterStaticMentionItems([{ id: '+1', name: '+1' }], '+', '@')).toMatchObject([
			{ id: '+1', name: '+1', marker: '@' },
		]);
	});

	it('row 12982 / reference-editor#14041: mention feeds can use a backslash marker', () => {
		expect(matchMentionQuery('Assign \\alice', ['\\'])).toEqual({
			marker: '\\',
			query: 'alice',
			markerStart: 7,
		});
		expect(filterStaticMentionItems([{ id: 'alice', name: 'Alice' }], 'ali', '\\')).toMatchObject([
			{ id: 'alice', name: 'Alice', marker: '\\' },
		]);
	});

	it('row 14726 / reference-editor#16818: backslash mention markers open suggestions without crashing', async () => {
		const feed = vi.fn(() => [{ id: 'alice', name: 'Alice' }]);
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				mention: { feeds: [{ marker: '\\', feed }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);

		for (const char of '\\al') {
			expect(() =>
				editor.model.change(
					writer => {
						writer.insertText(char, paragraph, 'end');
						writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
					},
					{ inputText: char },
				),
			).not.toThrow();
			await flushAsync();
		}
		await flushAsync();

		expect(feed).toHaveBeenCalledWith('al', '\\');
		const host = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(host).toBeTruthy();
		expect(host?.textContent).toContain('Alice');
		await editor.destroy();
	});

	it('row 12181 / reference-editor#12758: mention markers after a backtick open suggestions', () => {
		expect(matchMentionQuery('`@', ['@', '#'])).toEqual({ marker: '@', query: '', markerStart: 1 });
		expect(matchMentionQuery('`#', ['@', '#'])).toEqual({ marker: '#', query: '', markerStart: 1 });
		expect(matchMentionQuery('Use `@al', ['@'])).toEqual({ marker: '@', query: 'al', markerStart: 5 });
	});

	it('row 12276 / reference-editor#12907: mention queries may contain fediverse actor domains', () => {
		expect(matchMentionQuery('Boost @someone@somedomain.com', ['@'])).toEqual({
			marker: '@',
			query: 'someone@somedomain.com',
			markerStart: 6,
		});
		expect(filterStaticMentionItems([{ id: 'actor', name: 'someone@somedomain.com' }], 'someone@somedomain.com', '@'))
			.toMatchObject([{ id: 'actor', name: 'someone@somedomain.com', marker: '@' }]);
	});

	it('row 15505 / reference-editor#18370: mention queries allow federated actor handles', () => {
		expect(matchMentionQuery('Mention @someone@somedomain.com', ['@'])).toEqual({
			marker: '@',
			query: 'someone@somedomain.com',
			markerStart: 8,
		});
		expect(matchMentionQuery('email@example.com', ['@'])).toBeNull();
	});

	// 不匹配邮件地址中的@
	it('does not match email addresses', () => {
		expect(matchMentionQuery('email@example.com', ['@'])).toBeNull();
	});

	// 行首的@也能匹配
	it('matches marker at the beginning of text', () => {
		const result = matchMentionQuery('@user', ['@']);
		expect(result).toEqual({ marker: '@', query: 'user', markerStart: 0 });
	});

	it('row 12630 / reference-editor#13442: full-width Japanese at-mark opens the @ mention feed', () => {
		expect(matchMentionQuery('＠', ['@'])).toEqual({ marker: '@', query: '', markerStart: 0 });
		expect(matchMentionQuery('hello ＠ali', ['@'])).toEqual({
			marker: '@',
			query: 'ali',
			markerStart: 6,
		});
	});

	it('row 14420 / reference-editor#16312: mention matching supports multi-character feed markers', () => {
		expect(matchMentionQuery('{{{merge', ['{{{'])).toEqual({
			marker: '{{{',
			query: 'merge',
			markerStart: 0,
		});
		expect(matchMentionQuery('Use ABAC', ['AAA', 'ABA', 'ABAC'])).toEqual({
			marker: 'ABAC',
			query: '',
			markerStart: 4,
		});
		expect(textContainsMentionMarker('{', '{{{')).toBe(true);
		expect(textContainsMentionMarker('B', 'ABAC')).toBe(true);
	});

	it('row 12382 / reference-editor#13048: matches a bare marker so the first mention demo opens immediately', () => {
		expect(matchMentionQuery('@', ['@'])).toEqual({ marker: '@', query: '', markerStart: 0 });
	});

	// 空标记列表返回null
	it('returns null for empty markers array', () => {
		expect(matchMentionQuery('Hello @al', [])).toBeNull();
	});

	// 无匹配时返回null
	it('returns null when no marker found', () => {
		expect(matchMentionQuery('Hello world', ['@'])).toBeNull();
	});

	// 默认markers包含@和#
	it('DEFAULT_MENTION_MARKERS includes @ and #', () => {
		expect(DEFAULT_MENTION_MARKERS).toContain('@');
		expect(DEFAULT_MENTION_MARKERS).toContain('#');
	});
});

describe('mentionLabel - mention标签生成', () => {
	// 用marker+name生成标签
	it('labels mentions with their marker', () => {
		expect(mentionLabel({ marker: '@', name: 'Alice' })).toBe('@Alice');
	});

	// #标签
	it('labels # tag mentions correctly', () => {
		expect(mentionLabel({ marker: '#', name: 'release' })).toBe('#release');
	});
});

describe('normalizeMentionId - 归一化mention ID', () => {
	// 正常id
	it('returns trimmed string for valid id', () => {
		expect(normalizeMentionId('  alice  ')).toBe('alice');
	});

	// 空字符串返回null
	it('returns null for empty string', () => {
		expect(normalizeMentionId('')).toBeNull();
		expect(normalizeMentionId('   ')).toBeNull();
	});

	// 非字符串返回null
	it('returns null for non-string values', () => {
		expect(normalizeMentionId(null)).toBeNull();
		expect(normalizeMentionId(undefined)).toBeNull();
		expect(normalizeMentionId(123)).toBeNull();
	});
});

describe('normalizeMentionName - 归一化mention名称', () => {
	// 多余空白压缩为单个空格
	it('collapses whitespace in names', () => {
		expect(normalizeMentionName('  Alice   Bob  ')).toBe('Alice Bob');
	});

	// 空字符串返回null
	it('returns null for empty name', () => {
		expect(normalizeMentionName('')).toBeNull();
	});
});

describe('normalizeMentionItem - 归一化mention条目', () => {
	// 正常条目
	it('normalizes a valid mention item', () => {
		const item = normalizeMentionItem({ id: 'alice', name: 'Alice' }, '@');
		expect(item).toMatchObject({ id: 'alice', name: 'Alice', marker: '@' });
	});

	it('row 12583 / reference-editor#13354: mention feed items may use text as the rendered label', () => {
		const item = normalizeMentionItem({ id: 'alice', text: 'Alice Cooper' } as never, '@');
		expect(item).toMatchObject({ id: 'alice', name: 'Alice Cooper', marker: '@' });
		expect(mentionLabel(item!)).toBe('@Alice Cooper');
	});

	// 空id返回null
	it('returns null if id is empty', () => {
		expect(normalizeMentionItem({ id: '', name: 'Alice' }, '@')).toBeNull();
	});

	// 空name返回null
	it('returns null if name is empty', () => {
		expect(normalizeMentionItem({ id: 'alice', name: '' }, '@')).toBeNull();
	});

	// 使用item上的marker而非默认marker
	it('uses item marker over default marker', () => {
		const item = normalizeMentionItem({ id: 'tag', name: 'release', marker: '#' }, '@');
		expect(item!.marker).toBe('#');
	});
});

describe('filterStaticMentionItems - 静态feed过滤', () => {
	const items = [
		{ id: 'alice', name: 'Alice' },
		{ id: 'bob', name: 'Bob' },
		{ id: 'carol', name: 'Carol' },
	];

	// 空查询返回全部
	it('returns all items for empty query', () => {
		const result = filterStaticMentionItems(items, '', '@');
		expect(result).toHaveLength(3);
	});

	// 按名称过滤
	it('filters by name', () => {
		const result = filterStaticMentionItems(items, 'ali', '@');
		expect(result).toHaveLength(1);
		expect(result[0]!.name).toBe('Alice');
	});

	// 按id过滤
	it('filters by id', () => {
		const result = filterStaticMentionItems(items, 'bob', '@');
		expect(result).toHaveLength(1);
		expect(result[0]!.id).toBe('bob');
	});
});

describe('limitMentionItems - 限制结果数量', () => {
	// 限制结果数量
	it('limits results to the specified count', () => {
		const items = Array.from({ length: 30 }, (_, i) => ({ id: `u${i}`, name: `User ${i}` }));
		const result = limitMentionItems(items, '@', 5);
		expect(result).toHaveLength(5);
	});

	// 默认限制为DEFAULT_MENTION_RESULT_LIMIT
	it('uses DEFAULT_MENTION_RESULT_LIMIT when no limit is specified', () => {
		const items = Array.from({ length: 30 }, (_, i) => ({ id: `u${i}`, name: `User ${i}` }));
		const result = limitMentionItems(items, '@');
		expect(result).toHaveLength(DEFAULT_MENTION_RESULT_LIMIT);
	});
});

describe('shouldSearchFeed - 最小字符判断', () => {
	// 无最小字符要求时总返回true
	it('returns true when no minimumCharacters set', () => {
		expect(shouldSearchFeed({ marker: '@', feed: [] }, '')).toBe(true);
	});

	// 查询长度不够时返回false
	it('returns false when query is shorter than minimumCharacters', () => {
		expect(shouldSearchFeed({ marker: '@', feed: [], minimumCharacters: 3 }, 'ab')).toBe(false);
	});

	// 查询长度足够时返回true
	it('returns true when query meets minimumCharacters', () => {
		expect(shouldSearchFeed({ marker: '@', feed: [], minimumCharacters: 3 }, 'abc')).toBe(true);
	});
});

describe('mentionThreadId - 线程ID生成', () => {
	// 生成线程ID
	it('generates a sanitized thread id', () => {
		const id = mentionThreadId({ id: 'alice', marker: '@' });
		expect(id).toBe('mention-mention-alice');
	});
});

describe('collectTextBeforePosition - 收集光标前文本', () => {
	// 收集指定位置前的文本
	it('collects text before cursor position', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		editor.setData('<p>Hello world</p>');
		const para = firstParagraph(editor);
		const pos = model.Position.fromParentAndOffset(para, 5);
		const text = collectTextBeforePosition(pos);
		expect(text).toBe('Hello');
		await editor.destroy();
	});
});

describe('MentionEditing - mention编辑插件集成', () => {
	// 插入mention后产生内联对象
	it('inserts a mention inline object and serializes it safely', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		editor.setData('<p>Hello </p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 'end')));

		const result = editor.execute(MENTION_COMMAND, {
			item: { id: 'u1', name: 'Alice', userId: 'user-1' },
			marker: '@',
		});

		expect(result).toMatchObject({ mention: { id: 'u1', name: 'Alice', marker: '@' } });
		const mention = firstParagraph(editor).getChildAtOffset(6) as model.Element;
		expect(mention.name).toBe('mention');
		expect(mention.getAttribute(MENTION_ATTRIBUTE)).toMatchObject({ id: 'u1', name: 'Alice' });
		expect(editor.getData()).toContain('data-mention-id="u1"');
		expect(editor.getData()).toContain('data-mention-name="Alice"');
		expect(editor.getData()).toContain('data-mention-user-id="user-1"');
		await editor.destroy();
	});

	it('row 13297 / reference-editor#14539: fires configured callbacks after inserting or selecting a mention', async () => {
		const onInsert = vi.fn();
		const onSelected = vi.fn();
		const editor = await TestEditor.create(
			{
				initialData: '<p>Hello @al</p>',
				mention: {
					onInsert,
					onSelected,
					feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }],
				},
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 9)));
		await flushAsync();
		await flushAsync();

		document.querySelector<HTMLButtonElement>('.ck-mention-suggestions__item')!.click();

		expect(onSelected).toHaveBeenCalledWith(expect.objectContaining({ id: 'alice', name: 'Alice', marker: '@' }));
		expect(onInsert).toHaveBeenCalledWith(
			expect.objectContaining({
				mention: expect.objectContaining({ id: 'alice', name: 'Alice', marker: '@' }),
				range: expect.any(model.Range),
			}),
		);
		expect(editor.getData()).toContain('data-mention-id="alice"');
		await editor.destroy();
	});

	// 通过HTML加载mention后往返正确
	it('round-trips serialized mention spans through data', async () => {
		const editor = await TestEditor.create(
			{
				initialData:
					'<p>Hi <span class="mention" data-mention-id="u2" data-mention-name="Bob" data-mention-marker="@">@Bob</span></p>',
			},
			[Paragraph, Typing, MentionEditing],
		);
		const mention = firstParagraph(editor).getChildAtOffset(3) as model.Element;
		expect(mention.name).toBe('mention');
		expect(mention.getAttribute(MENTION_ATTRIBUTE)).toMatchObject({ id: 'u2', name: 'Bob', marker: '@' });
		expect(editor.getData()).toContain('data-mention-id="u2"');
		await editor.destroy();
	});

	// mention schema正确注册
	it('registers mention model schema', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		expect(editor.model.schema.isRegistered(MENTION_MODEL)).toBe(true);
		await editor.destroy();
	});

	// mention命令正确注册
	it('registers mention command', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		expect(editor.commands.get(MENTION_COMMAND)).toBeTruthy();
		await editor.destroy();
	});

	// mention命令在有效位置时是启用的
	it('mention command is enabled when caret is in a paragraph', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		editor.setData('<p>Hello</p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 'end')));
		const cmd = editor.commands.get(MENTION_COMMAND)!;
		cmd.refresh();
		expect(cmd.isEnabled).toBe(true);
		await editor.destroy();
	});

	// 使用replaceFrom/replaceTo可以替换打字的查询文本
	it('replaces typed query text using replaceFrom/replaceTo', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		editor.setData('<p>Hello @al</p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 9)));

		editor.execute(MENTION_COMMAND, {
			item: { id: 'alice', name: 'Alice' },
			marker: '@',
			replaceFrom: 6,
			replaceTo: 9,
		});

		expect(editor.getData()).toContain('data-mention-id="alice"');
		expect(editor.getData()).not.toContain('@al');
		await editor.destroy();
	});

	it('row 11119 / reference-editor#11299: mention command accepts the public mention payload and a backwards-created replacement range', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		editor.setData('<p>#</p>');
		const paragraph = firstParagraph(editor);
		let range!: model.Range;
		editor.model.change(writer => {
			const focus = writer.createPositionAt(paragraph, 1);
			writer.setSelection(focus);
			range = writer.createRange(focus, focus.getShiftedBy(-1));
		});

		const result = editor.execute(MENTION_COMMAND, {
			marker: '#',
			mention: {
				id: '#1234',
				name: 'Foo',
				title: 'Big Foo',
			},
			range,
		});

		expect(result).toMatchObject({ mention: { id: '#1234', name: 'Foo', marker: '#' } });
		expect(editor.getData()).toBe(
			'<p><span class="mention" data-mention-id="#1234" data-mention-name="Foo" data-mention-marker="#" aria-label="#Foo">#Foo</span></p>',
		);
		await editor.destroy();
	});

	it('row 11124 / reference-editor#11305: mention command accepts a marker-prefixed mention string', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		editor.setData('<p></p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 0)));

		editor.execute(MENTION_COMMAND, { marker: '@', mention: '@John' });

		expect(editor.getData()).toBe(
			'<p><span class="mention" data-mention-id="@John" data-mention-name="John" data-mention-marker="@" aria-label="@John">@John</span></p>',
		);
		await editor.destroy();
	});

	it('row 10658 / reference-editor#10644: a feed item can extend the plain autocomplete query', async () => {
		expect(matchMentionQuery('@PERSON:', ['@'])).toEqual({
			marker: '@',
			query: 'PERSON:',
			markerStart: 0,
		});
		const editor = await TestEditor.create(
			{
				initialData: '<p>@</p>',
				mention: {
					feeds: [{ marker: '@', feed: [{ id: 'person-type', name: 'PERSON:', insertText: '@PERSON:' }] }],
				},
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 1)));

		editor.execute(MENTION_COMMAND, {
			item: { id: 'person-type', name: 'PERSON:', insertText: '@PERSON:' },
			marker: '@',
			replaceFrom: 0,
			replaceTo: 1,
		});
		await flushAsync();
		await flushAsync();

		expect(editor.getData()).toBe('<p>@PERSON:</p>');
		expect([...firstParagraph(editor).getChildren()].some(child => child instanceof model.Element)).toBe(false);
		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeTruthy();
		await editor.destroy();
	});

	it('row 6206 / reference-editor#4627: accepting a mention replaces the whole query even if the caret is in the middle', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		editor.setData('<p>Hello @alic</p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 8)));

		editor.execute(MENTION_COMMAND, {
			item: { id: 'alice', name: 'Alice' },
			marker: '@',
			replaceFrom: 6,
			replaceTo: 8,
		});

		expect(editor.getData()).toContain('data-mention-id="alice"');
		expect(editor.getData()).not.toContain('</span>lic');
		expect(editor.getData()).toBe(
			'<p>Hello <span class="mention" data-mention-id="alice" data-mention-name="Alice" data-mention-marker="@" aria-label="@Alice">@Alice</span></p>',
		);
		await editor.destroy();
	});

	it('row 6244 / reference-editor#4637: up/down arrows do not trap the caret when only one mention item is visible', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>Hello @a</p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 8)));
		await flushAsync();
		await flushAsync();

		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeTruthy();
		const event = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(false);
		expect(editor.model.selection.getFirstPosition()?.offset).toBe(8);
		await editor.destroy();
	});

	it('row 12382 / reference-editor#13048: typing only the marker opens the first mention demo suggestions', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>@</p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 1)));
		await flushAsync();
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(host).toBeTruthy();
		expect(host?.textContent).toContain('Alice');
		await editor.destroy();
	});

	it('row 13994 / reference-editor#15616: Korean IME composition can open the mention dropdown before compositionend', async () => {
		const feed = vi.fn(() => [{ id: 'hong', name: '홍길동' }]);
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				mention: { feeds: [{ marker: '@', feed }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		editor.editing.view._setComposing(true);

		editor.model.change(writer => {
			writer.insertText('@홍', paragraph, 0);
			writer.setSelection(writer.createPositionAt(paragraph, 2));
		});
		await flushAsync();
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(feed).toHaveBeenCalledWith('홍', '@');
		expect(host).toBeTruthy();
		expect(host?.textContent).toContain('홍길동');
		editor.editing.view._setComposing(false);
		await editor.destroy();
	});

	it('row 13754 / reference-editor#15240: a mention trigger after Shift+Enter opens suggestions', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'bob', name: 'Bob' }] }] },
			},
			[Paragraph, Typing, HardBreak, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.execute(MENTION_COMMAND, { item: { id: 'alice', name: 'Alice' }, marker: '@' });
		editor.execute(HARD_BREAK_COMMAND);
		editor.model.change(writer => {
			writer.insertText('@', paragraph, paragraph.maxOffset);
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});
		await flushAsync();
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(host).toBeTruthy();
		expect(host?.textContent).toContain('Bob');
		expect(editor.getData()).toContain('<br>');
		await editor.destroy();
	});

	it('row 12974 / reference-editor#14025: multiple mentions in the last table cell do not break backspace handling', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<table><tr><td><p></p></td></tr></table>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'ted', name: 'Ted' }] }] },
			},
			[Paragraph, Typing, Table, MentionEditing],
		);
		const table = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const row = table.getChild(0) as model.Element;
		const cell = row.getChild(0) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute(MENTION_COMMAND, { item: { id: 'ted', name: 'Ted' }, marker: '@' });
		editor.model.change(writer => {
			writer.insertText('  ', paragraph, paragraph.maxOffset);
			writer.setSelection(writer.createPositionAt(paragraph, 'end'));
		});
		editor.execute(MENTION_COMMAND, { item: { id: 'barney', name: 'Barney' }, marker: '@' });
		editor.model.change(writer => {
			writer.insertText(' ', paragraph, paragraph.maxOffset);
			const trailingParagraph = writer.createElement('paragraph');
			writer.insert(trailingParagraph, cell, cell.childCount);
			writer.setSelection(writer.createPositionAt(trailingParagraph, 0));
		});

		const event = new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true, cancelable: true });

		expect(() =>
			collectTextBeforePosition(model.Position.fromParentAndOffset(paragraph, paragraph.maxOffset)),
		).not.toThrow();
		expect(() => editor.editing.view.fire('keydown', event)).not.toThrow();
		expect(editor.getData()).toContain('data-mention-id="ted"');
		expect(editor.getData()).toContain('data-mention-id="barney"');
		await editor.destroy();
	});

	it('row 7810 / reference-editor#6394: space does not confirm a contextual mention suggestion', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>Issue #1</p>',
				mention: { feeds: [{ marker: '#', feed: [{ id: '1000', name: '1000' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 8)));
		await flushAsync();
		await flushAsync();

		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeTruthy();
		const event = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
		editor.editing.view.fire('keydown', event);

		expect(event.defaultPrevented).toBe(false);
		expect(editor.getData()).toBe('<p>Issue #1</p>');
		await editor.destroy();
	});

	it('row 11497 / reference-editor#11803: async mention feed stops after committing a mention', async () => {
		const feed = vi.fn(async () => [{ id: 'tdog', name: 'tdog' }]);
		const editor = await TestEditor.create(
			{
				initialData: '<p>@tdog</p>',
				mention: { feeds: [{ marker: '@', feed }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 5)));
		await flushAsync();
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(host).toBeTruthy();
		expect(feed).toHaveBeenCalledTimes(1);
		editor.editing.view.fire('keydown', new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		await flushAsync();
		await flushAsync();

		const callsAfterCommit = feed.mock.calls.length;
		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeNull();
		expect(editor.getData()).toContain('data-mention-id="tdog"');

		editor.model.change(writer => {
			const paragraph = firstParagraph(editor);
			writer.insertText('x', {}, paragraph, paragraph.maxOffset);
			writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
		});
		await flushAsync();
		await flushAsync();

		expect(feed).toHaveBeenCalledTimes(callsAfterCommit);
		await editor.destroy();
	});

	it('row 6266 / reference-editor#4645: mention panel closes when the editor becomes read-only', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>Hello @a</p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 8)));
		await flushAsync();
		await flushAsync();

		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeTruthy();

		editor.isReadOnly = true;

		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeNull();
		await editor.destroy();
	});

	it('row 6301 / reference-editor#4655: moving the caret next to an existing mention does not reopen suggestions', async () => {
		const editor = await TestEditor.create(
			{
				initialData:
					'<p>Hi <span class="mention" data-mention-id="alice" data-mention-name="Alice" data-mention-marker="@">@Alice</span> there</p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		const mention = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === MENTION_MODEL,
		) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createPositionBefore(mention)));
		await flushAsync();
		await flushAsync();
		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeNull();

		editor.model.change(writer => writer.setSelection(writer.createPositionAfter(mention)));
		await flushAsync();
		await flushAsync();
		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeNull();
		await editor.destroy();
	});

	it('row 6550 / reference-editor#4663: typing before a line-start mention keeps the mention object intact', async () => {
		const editor = await TestEditor.create(
			{
				initialData:
					'<p><span class="mention" data-mention-id="alice" data-mention-name="Alice" data-mention-marker="@">@Alice</span> joined</p>',
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		const mentionBefore = paragraph.getChild(0) as model.Element;
		expect(mentionBefore.name).toBe(MENTION_MODEL);

		editor.model.change(writer => {
			writer.setSelection(writer.createPositionAt(paragraph, 0));
			writer.insertText('Say hi to ', {}, paragraph, 0);
		});

		const mentionAfter = [...paragraph.getChildren()].find(
			child => child instanceof model.Element && child.name === MENTION_MODEL,
		) as model.Element | undefined;
		expect(mentionAfter).toBeTruthy();
		expect(mentionAfter?.getAttribute(MENTION_ATTRIBUTE)).toMatchObject({
			id: 'alice',
			name: 'Alice',
			marker: '@',
		});
		expect(editor.getData()).toContain('data-mention-id="alice"');
		expect(editor.getData()).toContain('Say hi to');
		await editor.destroy();
	});

	// 加载异步feed
	it('loads async feed suggestions and replaces the typed query', async () => {
		const feed = vi.fn(async (query: string) => [{ id: 'alice', name: `Alice ${query}` }]);
		const editor = await TestEditor.create(
			{
				initialData: '<p>Hello @al</p>',
				mention: { feeds: [{ marker: '@', feed }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 9)));
		await flushAsync();
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-mention-contextual')!;
		expect(host).toBeTruthy();
		expect(feed).toHaveBeenCalledWith('al', '@');
		expect(host.textContent).toContain('@Alice al');
		host.querySelector<HTMLButtonElement>('.ck-mention-suggestions__item')!.click();
		expect(editor.getData()).toContain('data-mention-id="alice"');
		expect(editor.getData()).not.toContain('@al');
		await editor.destroy();
	});

	it('row 14395 / reference-editor#16266: mention contextual panel layers above Bootstrap modals', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>Hello @a</p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 8)));
		await flushAsync();
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-mention-contextual')!;
		expect(Number(host.style.zIndex)).toBeGreaterThan(1055);
		await editor.destroy();
	});

	it('row 14420 / reference-editor#16312: typing a multi-character marker opens the mention panel', async () => {
		const feed = vi.fn(() => [{ id: 'merge', name: 'merge' }]);
		const editor = await TestEditor.create(
			{
				initialData: '<p></p>',
				mention: { feeds: [{ marker: '{{{', feed }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);

		for (const char of '{{{') {
			editor.model.change(
				writer => {
					writer.insertText(char, paragraph, 'end');
					writer.setSelection(writer.createPositionAt(paragraph, paragraph.maxOffset));
				},
				{ inputText: char },
			);
			await flushAsync();
		}
		await flushAsync();

		expect(feed).toHaveBeenCalledWith('', '{{{');
		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeTruthy();
		await editor.destroy();
	});

	it('row 11419 / reference-editor#11710: announces mention suggestion counts through a live status region', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>Hello @a</p>',
				mention: {
					feeds: [
						{
							marker: '@',
							feed: [
								{ id: 'alice', name: 'Alice' },
								{ id: 'alex', name: 'Alex' },
							],
						},
					],
				},
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 8)));
		await flushAsync();
		await flushAsync();

		const status = document.querySelector<HTMLElement>('.ck-mention-suggestions__status');
		expect(status).toBeTruthy();
		expect(status?.getAttribute('role')).toBe('status');
		expect(status?.getAttribute('aria-live')).toBe('polite');
		expect(status?.textContent).toBe('2 mention suggestions available.');
		await editor.destroy();
	});

	it('row 12664 / reference-editor#13504: per-feed dropdownLimit overrides the default suggestion limit', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>Hello @</p>',
				mention: {
					feeds: [
						{
							marker: '@',
							dropdownLimit: 2,
							feed: [
								{ id: 'alice', name: 'Alice' },
								{ id: 'alex', name: 'Alex' },
								{ id: 'amy', name: 'Amy' },
							],
						},
					],
				},
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 7)));
		await flushAsync();
		await flushAsync();

		const items = document.querySelectorAll<HTMLElement>('.ck-mention-suggestions__item');
		expect(items).toHaveLength(2);
		expect([...items].map(item => item.textContent)).toEqual(['@Alice', '@Alex']);
		await editor.destroy();
	});

	it('row 13332 / reference-editor#14589: mention itemRenderer HTML is displayed in the suggestions list', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>Hello @a</p>',
				mention: {
					feeds: [
						{
							marker: '@',
							feed: [{ id: 'alice', name: 'Alice', description: 'Admin' }],
							itemRenderer: item => {
								const element = document.createElement('span');
								element.innerHTML = `<strong>${item.name}</strong><small>${item.description}</small>`;
								return element;
							},
						},
					],
				},
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 8)));
		await flushAsync();
		await flushAsync();

		const item = document.querySelector<HTMLElement>('.ck-mention-suggestions__item')!;
		expect(item.querySelector('strong')?.textContent).toBe('Alice');
		expect(item.querySelector('small')?.textContent).toBe('Admin');
		expect(item.getAttribute('aria-label')).toBe('@Alice');
		await editor.destroy();
	});

	it('row 11503 / reference-editor#11809: mention panel stays horizontally within narrow viewports', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>Hello @a</p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 8)));
		await flushAsync();
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(host).toBeTruthy();
		expect(host?.style.left).toBe('0.5rem');
		expect(host?.style.right).toBe('0.5rem');
		expect(host?.style.maxWidth).toBe('calc(100vw - 1rem)');
		await editor.destroy();
	});

	it('row 14084 / reference-editor#15752: mention panel follows the caret again after resize', async () => {
		const editor = await TestEditor.create(
			{
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const domRoot = document.createElement('div');
		const firstBlock = document.createElement('p');
		const selectionText = document.createTextNode('Hello @a');
		let caretRect = DOMRect.fromRect({ x: 220, y: 32, width: 0, height: 18 });
		const selectionSpy = vi.spyOn(document, 'getSelection').mockReturnValue({
			rangeCount: 1,
			getRangeAt: () => ({
				commonAncestorContainer: selectionText,
				getBoundingClientRect: () => caretRect,
				getClientRects: () => [caretRect],
			}),
		} as unknown as Selection);
		firstBlock.append(selectionText);
		domRoot.append(firstBlock);
		document.body.append(domRoot);
		domRoot.getBoundingClientRect = () =>
			({ top: 0, bottom: 300, left: 0, right: 500, width: 500, height: 300 }) as DOMRect;
		editor.editing.view.getDomRoot = () => domRoot;
		editor.setData('<p>Hello @a</p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 8)));
		await flushAsync();
		await flushAsync();

		try {
			const host = document.querySelector<HTMLElement>('.ck-mention-contextual')!;
			expect(host).toBeTruthy();
			const initialLeft = host.style.left;
			expect(initialLeft).toBe('220px');

			caretRect = DOMRect.fromRect({ x: 40, y: 84, width: 0, height: 18 });
			window.dispatchEvent(new Event('resize'));

			expect(host.style.left).toBe('40px');
			expect(host.style.top).toBe('106px');
		} finally {
			selectionSpy.mockRestore();
			domRoot.remove();
			await editor.destroy();
		}
	});

	it('row 7395 / reference-editor#5962: mention suggestions do not open when schema rejects mention insertion', async () => {
		const editor = await TestEditor.create(
			{
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const originalCheckChild = editor.model.schema.checkChild.bind(editor.model.schema);
		editor.model.schema.checkChild = (parent, child) => {
			if (child === MENTION_MODEL) return false;
			return originalCheckChild(parent, child);
		};
		editor.setData('<p>@a</p>');
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 2)));
		await flushAsync();
		await flushAsync();

		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeNull();
		await editor.destroy();
	});

	it('row 7133 / reference-editor#5659: pressing Space while matching multi-word mentions keeps suggestions open', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>@Alice </p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice-bob', name: 'Alice Bob' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 7)));
		await flushAsync();
		await flushAsync();

		const hostAfterSpace = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(hostAfterSpace).toBeTruthy();
		expect(hostAfterSpace!.textContent).toContain('@Alice Bob');

		editor.model.change(writer => {
			writer.insertText('/', {}, paragraph, 7);
			writer.setSelection(writer.createPositionAt(paragraph, 8));
		});
		await flushAsync();
		await flushAsync();

		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBe(hostAfterSpace);
		await editor.destroy();
	});

	it('row 11612 / reference-editor#11957: typing only a space after a mention marker keeps suggestions closed', async () => {
		const feed = vi.fn(async () => [{ id: 'alice', name: 'Alice' }]);
		const editor = await TestEditor.create(
			{
				initialData: '<p>@ </p>',
				mention: { feeds: [{ marker: '@', feed }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));
		await flushAsync();
		await flushAsync();

		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeNull();
		expect(feed).not.toHaveBeenCalled();
		await editor.destroy();
	});

	it('row 10848 / reference-editor#10917: typing a space inside an active mention query keeps the suggestion panel visible', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>@Alice</p>',
				mention: { feeds: [{ marker: '@', feed: [{ id: 'alice-bob', name: 'Alice Bob' }] }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 6)));
		await flushAsync();
		await flushAsync();
		const hostBeforeSpace = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(hostBeforeSpace).toBeTruthy();

		editor.model.change(writer => {
			writer.insertText(' ', {}, paragraph, 6);
			writer.setSelection(writer.createPositionAt(paragraph, 7));
		});
		await flushAsync();
		await flushAsync();

		const hostAfterSpace = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(hostAfterSpace).toBe(hostBeforeSpace);
		expect(hostAfterSpace?.textContent).toContain('@Alice Bob');
		await editor.destroy();
	});

	it('keeps the same autocomplete panel while the mention query changes', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>@b</p>',
				mention: {
					feeds: [
						{
							marker: '@',
							feed: [
								{ id: 'bob', name: 'Bob' },
								{ id: 'bonnie', name: 'Bonnie' },
							],
						},
					],
				},
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 2)));
		await flushAsync();
		await flushAsync();

		const firstHost = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(firstHost).toBeTruthy();
		expect(firstHost!.textContent).toContain('@Bob');

		editor.model.change(writer => {
			writer.insertText('o', {}, paragraph, 2);
			writer.setSelection(writer.createPositionAt(paragraph, 3));
		});
		await flushAsync();
		await flushAsync();

		const secondHost = document.querySelector<HTMLElement>('.ck-mention-contextual');
		expect(secondHost).toBe(firstHost);
		expect(secondHost!.textContent).toContain('@Bob');
		await editor.destroy();
	});

	it('row 11204 / reference-editor#11400: accepting @marry closes the contextual panel without reopening it', async () => {
		const editor = await TestEditor.create(
			{
				initialData: '<p>@mar</p>',
				mention: {
					feeds: [{ marker: '@', feed: [{ id: 'marry', name: 'marry' }] }],
				},
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 4)));
		await flushAsync();
		await flushAsync();

		const host = document.querySelector<HTMLElement>('.ck-mention-contextual')!;
		expect(host).toBeTruthy();
		host.querySelector<HTMLButtonElement>('.ck-mention-suggestions__item')!.click();
		await flushAsync();
		await flushAsync();

		expect(editor.getData()).toBe(
			'<p><span class="mention" data-mention-id="marry" data-mention-name="marry" data-mention-marker="@" aria-label="@marry">@marry</span></p>',
		);
		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeNull();
		await editor.destroy();
	});

	it('row 11298 / reference-editor#11541: typing after an accepted mention does not request the feed again', async () => {
		const feed = vi.fn(async (query: string) => [{ id: 'marry', name: query === 'mar' ? 'marry' : query }]);
		const editor = await TestEditor.create(
			{
				initialData: '<p>@mar</p>',
				mention: { feeds: [{ marker: '@', feed }] },
			},
			[Paragraph, Typing, MentionEditing],
		);
		const paragraph = firstParagraph(editor);
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 4)));
		await flushAsync();
		await flushAsync();

		expect(feed).toHaveBeenCalledTimes(1);
		document.querySelector<HTMLButtonElement>('.ck-mention-suggestions__item')!.click();
		await flushAsync();
		await flushAsync();
		const afterAcceptCalls = feed.mock.calls.length;
		const currentParagraph = firstParagraph(editor);
		editor.model.change(writer => {
			writer.insertText(' typed', {}, currentParagraph, currentParagraph.maxOffset);
			writer.setSelection(writer.createPositionAt(currentParagraph, 'end'));
		});
		await flushAsync();
		await flushAsync();

		expect(feed).toHaveBeenCalledTimes(afterAcceptCalls);
		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeNull();
		expect(editor.getData()).toContain(' typed');
		await editor.destroy();
	});

	it('hides the autocomplete panel when the selection scrolls out of the visible editing root (#19710)', async () => {
		const editor = await TestEditor.create(
			{
				mention: {
					feeds: [{ marker: '@', feed: [{ id: 'alice', name: 'Alice' }] }],
				},
			},
			[Paragraph, Typing, MentionEditing],
		);
		const domRoot = document.createElement('div');
		const firstBlock = document.createElement('p');
		const secondBlock = document.createElement('p');
		domRoot.append(firstBlock, secondBlock);
		document.body.append(domRoot);
		domRoot.getBoundingClientRect = () =>
			({ top: 0, bottom: 80, left: 0, right: 300, width: 300, height: 80 }) as DOMRect;
		firstBlock.getBoundingClientRect = () =>
			({ top: 10, bottom: 30, left: 0, right: 300, width: 300, height: 20 }) as DOMRect;
		editor.editing.view.getDomRoot = () => domRoot;
		editor.setData('<p>@al</p><p>filler</p>');

		editor.model.change(writer => writer.setSelection(writer.createPositionAt(firstParagraph(editor), 3)));
		await flushAsync();
		await flushAsync();

		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeTruthy();

		firstBlock.getBoundingClientRect = () =>
			({ top: -120, bottom: -100, left: 0, right: 300, width: 300, height: 20 }) as DOMRect;
		domRoot.dispatchEvent(new Event('scroll'));

		expect(document.querySelector<HTMLElement>('.ck-mention-contextual')).toBeNull();
		domRoot.remove();
		await editor.destroy();
	});
});

describe('readMentionConfig - 配置读取', () => {
	// 默认配置
	it('returns defaults when no mention config is provided', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Typing, MentionEditing]);
		const config = readMentionConfig(editor);
		expect(config.enabled).toBe(true);
		expect(config.trigger).toBe(true);
		expect(config.feeds).toEqual([]);
		await editor.destroy();
	});
});

describe('mention常量 - 导出常量值', () => {
	// 常量值正确
	it('exports correct constant values', () => {
		expect(MENTION_ATTRIBUTE).toBe('mention');
		expect(MENTION_COMMAND).toBe('mention');
		expect(MENTION_CLASS).toBe('mention');
		expect(MENTION_MODEL).toBe('mention');
	});
});
