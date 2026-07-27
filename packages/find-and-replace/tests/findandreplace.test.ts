// SPDX-License-Identifier: MIT
// 查找替换功能的完整功能测试

import { describe, expect, it, vi } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Command, Plugin } from '@editor-clone/core';
import {
	FindAndReplace,
	FindAndReplaceEditing,
	buildSearchPattern,
	findResultMarkerName,
	findTextMatches,
	isFindResultMarker,
	FIND_RESULT_PREFIX,
} from '../src/index.js';
import { TestEditor } from './_helpers.js';
import { Undo } from '../../undo/src/index.js';
import { TrackChangesEditing } from '../../track-changes/src/index.js';

// 辅助函数：获取选中的纯文本
function getSelectedText(selection: model.Selection): string {
	let out = '';
	for (const range of selection.getRanges()) {
		for (const step of range.getWalker()) {
			if (step.type === 'text') out += step.item.data;
		}
	}
	return out;
}

function keyEvent(key: string, ctrlKey = true): KeyboardEvent {
	return new KeyboardEvent('keydown', { key, ctrlKey, bubbles: true, cancelable: true });
}

class SourceEditingStateCommand extends Command {
	constructor(private readonly _active: boolean) {
		super();
	}

	override execute(): void {}

	protected override _getValue(): boolean {
		return this._active;
	}
}

class ActiveSourceEditingFixture extends Plugin {
	static override readonly pluginName = 'ActiveSourceEditingFixture';

	override init(): void {
		this.editor.addCommand('sourceEditing', new SourceEditingStateCommand(true));
	}
}

describe('findTextMatches - 查找文本匹配', () => {
	// 默认大小写不敏感
	it('finds literal matches case-insensitively by default', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>Hello hello HELLO</p>');
		const root = editor.model.getRoot('main')!;
		const matches = findTextMatches(root, { query: 'hello' });
		expect(matches).toHaveLength(3);
		await editor.destroy();
	});

	// 大小写敏感模式
	it('case-sensitive search only matches exact case', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>Hello hello HELLO</p>');
		const root = editor.model.getRoot('main')!;
		const matches = findTextMatches(root, { query: 'hello', matchCase: true });
		expect(matches).toHaveLength(1);
		await editor.destroy();
	});

	// 整词匹配模式
	it('supports whole-word matching', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>cat catalog scatter</p>');
		const root = editor.model.getRoot('main')!;
		const wholeWordMatches = findTextMatches(root, { query: 'cat', wholeWord: true });
		expect(wholeWordMatches).toHaveLength(1);
		await editor.destroy();
	});

	it('row 10704 / reference-editor#10719: whole-word search finds adjacent repeated words', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>foo foo food</p>');
		const root = editor.model.getRoot('main')!;

		const matches = findTextMatches(root, { query: 'foo', wholeWord: true });

		expect(matches).toHaveLength(2);
		editor.execute('find', { query: 'foo', wholeWord: true });
		expect((editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing).getState().matchCount).toBe(2);
		await editor.destroy();
	});

	it('row 11027 / reference-editor#11162: skips inline-widget inner text while indexing visible matches after it', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.model.schema.register('inlineWidget', {
			allowIn: 'paragraph',
			allowChildren: '$text',
			isInline: true,
			isObject: true,
			isContent: true,
			isSelectable: true,
		});
		const root = editor.model.getRoot('main')!;
		editor.model.change(writer => {
			writer.remove(writer.createRangeIn(root));
			const paragraph = writer.createElement('paragraph');
			writer.append(paragraph, root);
			writer.insertText('alpha ', paragraph, 'end');
			const widget = writer.createElement('inlineWidget');
			writer.append(widget, paragraph);
			writer.insertText('hidden target', widget, 'end');
			writer.insertText(' target', paragraph, 'end');
		});

		const matches = findTextMatches(root, { query: 'target' });

		expect(matches).toHaveLength(1);
		expect(
			[...matches[0]!.range.getWalker()]
				.filter(step => step.type === 'text')
				.map(step => step.item.data)
				.join(''),
		).toBe('target');
		await editor.destroy();
	});

	// 正则搜索模式
	it('supports regex search mode', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>catalog scatter</p>');
		const root = editor.model.getRoot('main')!;
		const regexMatches = findTextMatches(root, { query: 'catalog', useRegex: true, matchCase: true });
		expect(regexMatches).toHaveLength(1);
		await editor.destroy();
	});

	// 空查询返回空结果
	it('returns empty array for empty query', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>some text</p>');
		const root = editor.model.getRoot('main')!;
		expect(findTextMatches(root, { query: '' })).toHaveLength(0);
		await editor.destroy();
	});

	// 没有匹配时返回空数组
	it('returns empty array when no matches found', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		expect(findTextMatches(root, { query: 'xyz' })).toHaveLength(0);
		await editor.destroy();
	});

	// 正则搜索模式 - 使用正则模式匹配数字
	it('regex search matches digit patterns', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>Item 123 and Item 456</p>');
		const root = editor.model.getRoot('main')!;
		const matches = findTextMatches(root, { query: '\\d+', useRegex: true });
		expect(matches).toHaveLength(2);
		await editor.destroy();
	});

	// 跨多个段落查找
	it('finds matches across multiple paragraphs', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>hello world</p><p>hello again</p><p>goodbye</p>');
		const root = editor.model.getRoot('main')!;
		const matches = findTextMatches(root, { query: 'hello' });
		expect(matches).toHaveLength(2);
		await editor.destroy();
	});

	// 特殊字符在非正则模式下被转义
	it('escapes special regex characters in literal mode', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>price is $10.00 and $20.00</p>');
		const root = editor.model.getRoot('main')!;
		const matches = findTextMatches(root, { query: '$10.00' });
		expect(matches).toHaveLength(1);
		await editor.destroy();
	});
});

describe('buildSearchPattern - 构建搜索模式', () => {
	// 非法正则返回null
	it('returns null for invalid regex', () => {
		expect(buildSearchPattern({ query: '(', useRegex: true })).toBeNull();
	});

	// 空查询返回null
	it('returns null for empty query', () => {
		expect(buildSearchPattern({ query: '' })).toBeNull();
	});

	// 大小写不敏感标志
	it('case-insensitive pattern includes "i" flag by default', () => {
		const pattern = buildSearchPattern({ query: 'test' });
		expect(pattern).not.toBeNull();
		expect(pattern!.flags).toContain('i');
		expect(pattern!.flags).toContain('g');
	});

	// 大小写敏感模式不包含 i 标志
	it('case-sensitive pattern omits "i" flag', () => {
		const pattern = buildSearchPattern({ query: 'test', matchCase: true });
		expect(pattern).not.toBeNull();
		expect(pattern!.flags).not.toContain('i');
	});
});

describe('constants - 常量和辅助函数', () => {
	// findResultMarkerName生成正确的名称
	it('findResultMarkerName generates correct marker names', () => {
		expect(findResultMarkerName(0)).toBe(`${FIND_RESULT_PREFIX}:0`);
		expect(findResultMarkerName(5)).toBe(`${FIND_RESULT_PREFIX}:5`);
	});

	// isFindResultMarker正确识别
	it('isFindResultMarker correctly identifies find result markers', () => {
		expect(isFindResultMarker('findResult:0')).toBe(true);
		expect(isFindResultMarker('findResult:10')).toBe(true);
		expect(isFindResultMarker('otherMarker:0')).toBe(false);
		expect(isFindResultMarker('findResultExtra')).toBe(false);
	});
});

describe('FindAndReplaceEditing - 编辑插件集成', () => {
	// 查找后创建marker但不影响序列化数据
	it('creates editing-only findResult markers that do not serialize', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>alpha beta alpha</p>');

		editor.execute('find', { query: 'alpha' });
		await Promise.resolve();

		const markers = [...editor.model.markers.getAll()].map(marker => marker.name);
		expect(markers).toEqual([findResultMarkerName(0), findResultMarkerName(1)]);
		expect(markers.every(isFindResultMarker)).toBe(true);
		// marker不影响getData输出
		expect(editor.getData()).toBe('<p>alpha beta alpha</p>');
		await editor.destroy();
	});

	// 替换当前匹配并刷新markers
	it('replaces the active match and refreshes markers', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>foo bar foo</p>');

		editor.execute('find', { query: 'foo' });
		editor.execute('replace', { replacement: 'baz' });
		await Promise.resolve();

		expect(editor.getData()).toBe('<p>baz bar foo</p>');
		const markers = [...editor.model.markers.getAll()].map(marker => marker.name);
		expect(markers).toEqual([findResultMarkerName(0)]);
		await editor.destroy();
	});

	it('row 14435 / reference-editor#16336: replace moves past replacement text that still matches the query', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>test test</p>');

		editor.execute('find', { query: 'test' });
		editor.execute('replace', { query: 'test', replacement: 'testt' });
		await Promise.resolve();

		expect(editor.getData()).toBe('<p>testt test</p>');
		expect(getSelectedText(editor.model.selection)).toBe('test');
		expect((editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing).getState().activeIndex).toBe(1);

		editor.execute('replace', { query: 'test', replacement: 'testt' });
		await Promise.resolve();

		expect(editor.getData()).toBe('<p>testt testt</p>');
		await editor.destroy();
	});

	it('row 14617 / reference-editor#16648: replace keeps advancing from the fifth match instead of jumping to the first', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData(
			'<p>You zero</p><p>You one</p><p>You two</p><p>You three</p>' +
				'<p>You four</p><p>You five</p><p>You six</p>',
		);

		editor.execute('find', { query: 'You' });
		for (let i = 0; i < 4; i++) editor.execute('find', { query: 'You', direction: 'next' });

		expect((editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing).getState()).toMatchObject({
			activeIndex: 4,
			matchCount: 7,
		});

		editor.execute('replace', { query: 'You', replacement: 'They' });
		await Promise.resolve();

		expect(editor.getData()).toContain('<p>They four</p>');
		expect(getSelectedText(editor.model.selection)).toBe('You');
		expect((editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing).getState()).toMatchObject({
			activeIndex: 4,
			matchCount: 6,
		});

		editor.execute('replace', { query: 'You', replacement: 'They' });
		await Promise.resolve();

		expect(editor.getData()).toContain('<p>You zero</p>');
		expect(editor.getData()).toContain('<p>They four</p>');
		expect(editor.getData()).toContain('<p>They five</p>');
		expect(editor.getData()).toContain('<p>You six</p>');
		expect(getSelectedText(editor.model.selection)).toBe('You');
		expect((editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing).getState()).toMatchObject({
			activeIndex: 4,
			matchCount: 5,
		});
		await editor.destroy();
	});

	it('row 13556 / reference-editor#14932: replace can find the current query without a prior Find action', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>alpha beta alpha</p>');

		editor.execute('replace', {
			query: 'alpha',
			replacement: 'omega',
		});
		await Promise.resolve();

		expect(editor.getData()).toBe('<p>omega beta alpha</p>');
		const state = (editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing).getState();
		expect(state.query).toBe('alpha');
		expect(state.matchCount).toBe(1);
		await editor.destroy();
	});

	// 全部替换
	it('replaceAll updates every match in one pass', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>one two one</p>');

		editor.execute('find', { query: 'one' });
		editor.execute('replaceAll', { query: 'one', replacement: 'many' });
		await Promise.resolve();

		expect(editor.getData()).toBe('<p>many two many</p>');
		editor.execute('find', { query: 'many' });
		expect([...editor.model.markers.getAll()]).toHaveLength(2);
		await editor.destroy();
	});

	it('row 14033 / reference-editor#15680: replace all skips text changed after the find markers were created', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>alpha alpha</p>');
		editor.execute('find', { query: 'alpha' });
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		editor.model.change(writer => {
			writer.remove(writer.createRange(writer.createPositionAt(paragraph, 2), writer.createPositionAt(paragraph, 4)));
			writer.insertText('XX', {}, paragraph, 2);
			writer.setSelection(writer.createPositionAt(paragraph, 4));
		});
		editor.execute('replaceAll', { query: 'alpha', replacement: 'omega' });

		expect(editor.getData()).toBe('<p>alXXa omega</p>');
		await editor.destroy();
	});

	it('row 12887 / reference-editor#13892: one undo restores all replaceAll changes, not one match at a time', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing, Undo]);
		editor.setData('<p>one two one</p><p>one</p>');

		editor.execute('find', { query: 'one' });
		editor.execute('replaceAll', { query: 'one', replacement: 'many' });
		await Promise.resolve();
		expect(editor.getData()).toBe('<p>many two many</p><p>many</p>');

		editor.execute('undo');
		await Promise.resolve();

		expect(editor.getData()).toBe('<p>one two one</p><p>one</p>');
		await editor.destroy();
	});

	// 查找后选中第一个匹配
	it('selects the first match after find', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>aa bb aa</p>');
		editor.execute('find', { query: 'aa' });

		const selectedText = getSelectedText(editor.model.selection);
		expect(selectedText).toBe('aa');
		await editor.destroy();
	});

	// 循环切换活动匹配
	it('cycleActiveMatch moves to the next match', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>ab cd ab cd ab</p>');
		editor.execute('find', { query: 'ab' });
		// 第一个匹配默认被选中
		expect(getSelectedText(editor.model.selection)).toBe('ab');

		// 使用direction切换到下一个
		editor.execute('find', { query: 'ab', direction: 'next' });
		// 获取getState来验证activeIndex移动了
		const editing = editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing;
		const state = editing.getState();
		expect(state.activeIndex).toBe(1);
		await editor.destroy();
	});

	// getState返回正确的状态信息
	it('getState returns correct search state', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>foo bar foo baz foo</p>');
		editor.execute('find', { query: 'foo', matchCase: true });

		const editing = editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing;
		const state = editing.getState();
		expect(state.query).toBe('foo');
		expect(state.matchCase).toBe(true);
		expect(state.matchCount).toBe(3);
		expect(state.activeIndex).toBe(0);
		await editor.destroy();
	});

	it('row 13636 / reference-editor#15054: find returns state while track changes is enabled', async () => {
		const editor = await TestEditor.create({ trackChanges: { enabled: true } }, [
			Paragraph,
			FindAndReplaceEditing,
			TrackChangesEditing,
		]);
		editor.setData('<p>the quick the</p>');

		const result = editor.execute('find', { query: 'the' });

		expect(result).toMatchObject({ query: 'the', matchCount: 2, activeIndex: 0 });
		expect(editor.commands.get('find')?.value).toMatchObject({ query: 'the', matchCount: 2, activeIndex: 0 });
		await editor.destroy();
	});

	it('row 14158 / reference-editor#15857 and row 14165 / reference-editor#15866: find count refreshes after undo while track changes is loaded', async () => {
		const editor = await TestEditor.create({ trackChanges: { enabled: true } }, [
			Paragraph,
			FindAndReplaceEditing,
			TrackChangesEditing,
			Undo,
		]);
		editor.setData('<p>test</p><p>test</p>');

		editor.execute('find', { query: 'test' });
		expect(editor.commands.get('find')?.value).toMatchObject({ query: 'test', matchCount: 2, activeIndex: 0 });

		editor.execute('replaceAll', { query: 'test', replacement: 'done' });
		expect(editor.commands.get('find')?.value).toMatchObject({ query: 'test', matchCount: 0, activeIndex: -1 });

		editor.execute('undo');
		await new Promise<void>(resolve => queueMicrotask(() => queueMicrotask(resolve)));

		expect(editor.getData()).toBe('<p>test</p><p>test</p>');
		expect(editor.commands.get('find')?.value).toMatchObject({ query: 'test', matchCount: 2, activeIndex: 0 });
		await editor.destroy();
	});

	// replace命令在没有活动匹配时仍可用，以便按当前查询先查找再替换
	it('replace command stays enabled without an active match when searchable content exists', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>hello world</p>');

		const replaceCmd = editor.commands.get('replace')!;
		replaceCmd.refresh();
		expect(replaceCmd.isEnabled).toBe(true);
		await editor.destroy();
	});

	// 全部替换为空字符串（删除匹配文本）
	it('replaceAll with empty replacement deletes matched text', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>ax bx cx</p>');
		editor.execute('find', { query: 'x' });
		editor.execute('replaceAll', { query: 'x', replacement: '' });
		await Promise.resolve();

		expect(editor.getData()).toBe('<p>a b c</p>');
		await editor.destroy();
	});

	// 查找不存在的文本不会产生markers
	it('find with no results creates no markers', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>hello world</p>');
		editor.execute('find', { query: 'xyz' });
		await Promise.resolve();

		const markers = [...editor.model.markers.getAll()].filter(m => isFindResultMarker(m.name));
		expect(markers).toHaveLength(0);

		const editing = editor.plugins.get('FindAndReplaceEditing') as FindAndReplaceEditing;
		expect(editing.hasActiveMatch()).toBe(false);
		await editor.destroy();
	});

	// 注册了三个命令
	it('registers find, replace, and replaceAll commands', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		expect(editor.commands.get('find')).toBeTruthy();
		expect(editor.commands.get('replace')).toBeTruthy();
		expect(editor.commands.get('replaceAll')).toBeTruthy();
		await editor.destroy();
	});

	it('row 10650 / reference-editor#10636: find remains enabled in read-only modes because it does not mutate data', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplaceEditing]);
		editor.setData('<p>alpha beta</p>');
		const findCommand = editor.commands.get('find')!;
		const replaceCommand = editor.commands.get('replace')!;

		editor.isReadOnly = true;
		findCommand.refresh();
		replaceCommand.refresh();

		expect(findCommand.affectsData).toBe(false);
		expect(findCommand.isEnabled).toBe(true);
		expect(replaceCommand.affectsData).toBe(true);
		expect(replaceCommand.isEnabled).toBe(false);

		await editor.destroy();
	});

	it('row 10659 / reference-editor#10645: Ctrl+F opens the find panel even when no toolbar component was created', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		editor.setData('<p>alpha beta</p>');

		expect(document.querySelector('.ck-find-and-replace__panel')).toBeNull();
		expect(editor.keystrokes.press(keyEvent('f'))).toBe(true);

		const panel = document.querySelector('.ck-find-and-replace__panel') as HTMLElement | null;
		expect(panel).not.toBeNull();
		expect(panel?.style.display).not.toBe('none');

		await editor.destroy();
	});

	it('row 14409 / reference-editor#16297: Ctrl+F opens find in read-only mode while replace stays disabled', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		editor.setData('<p>alpha beta</p>');
		editor.enableReadOnlyMode('row-14409');
		editor.commands.get('find')?.refresh();
		editor.commands.get('replace')?.refresh();

		expect(editor.keystrokes.press(keyEvent('f'))).toBe(true);

		const panel = document.querySelector('.ck-find-and-replace__panel') as HTMLElement | null;
		expect(panel).not.toBeNull();
		expect(panel?.style.display).not.toBe('none');
		expect(editor.commands.get('find')?.isEnabled).toBe(true);
		expect(editor.commands.get('replace')?.isEnabled).toBe(false);

		await editor.destroy();
	});

	it('row 12297 / reference-editor#12939: Ctrl+F leaves browser find alone in source editing mode', async () => {
		const editor = await TestEditor.create({}, [Paragraph, ActiveSourceEditingFixture, FindAndReplace]);
		editor.setData('<p>alpha beta</p>');

		expect(document.querySelector('.ck-find-and-replace__panel')).toBeNull();
		expect(editor.keystrokes.press(keyEvent('f'))).toBe(false);
		expect(document.querySelector('.ck-find-and-replace__panel')).toBeNull();

		await editor.destroy();
	});

	it('row 10813 / reference-editor#10874: Ctrl+F opens find even when the toolbar component is hidden in overflow', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		editor.setData('<p>alpha beta gamma</p>');
		const toolbarComponent = editor.ui.componentFactory.create('findAndReplace') as {
			element: HTMLElement | null;
			render(): void;
		};
		toolbarComponent.render();
		toolbarComponent.element!.hidden = true;
		toolbarComponent.element!.style.display = 'none';
		document.body.appendChild(toolbarComponent.element!);

		expect(editor.keystrokes.press(keyEvent('f'))).toBe(true);

		const panels = [...document.querySelectorAll<HTMLElement>('.ck-find-and-replace__panel')].filter(
			panel => panel.style.display !== 'none',
		);
		expect(panels).toHaveLength(1);
		expect(panels[0]!.closest('[hidden]')).toBeNull();

		await editor.destroy();
	});

	it('row 10690 / reference-editor#10694: find panel can be moved with a drag handle', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		const form = editor.ui.componentFactory.create('findAndReplace') as { element: HTMLElement | null; render(): void; open(): void };
		form.render();
		document.body.appendChild(form.element!);
		form.open();

		const panel = form.element!.querySelector<HTMLElement>('.ck-find-and-replace__panel')!;
		const handle = form.element!.querySelector<HTMLElement>('.ck-find-and-replace__drag-handle')!;
		const before = { left: panel.style.left, top: panel.style.top };

		handle.dispatchEvent(new MouseEvent('mousedown', { clientX: 20, clientY: 20, bubbles: true, cancelable: true }));
		document.dispatchEvent(new MouseEvent('mousemove', { clientX: 140, clientY: 100, bubbles: true }));
		document.dispatchEvent(new MouseEvent('mouseup', { clientX: 140, clientY: 100, bubbles: true }));

		expect(panel.style.left).not.toBe(before.left);
		expect(panel.style.top).not.toBe(before.top);

		await editor.destroy();
	});

	it('row 14073 / reference-editor#15738: draggable find panel chrome does not expose a native focus outline', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		const form = editor.ui.componentFactory.create('findAndReplace') as { element: HTMLElement | null; render(): void; open(): void };
		form.render();
		document.body.appendChild(form.element!);
		form.open();

		const panel = form.element!.querySelector<HTMLElement>('.ck-find-and-replace__panel')!;
		const header = form.element!.querySelector<HTMLElement>('.ck-find-and-replace__header')!;
		const handle = form.element!.querySelector<HTMLElement>('.ck-find-and-replace__drag-handle')!;

		expect(panel.style.outlineStyle).toBe('none');
		expect(header.style.outlineStyle).toBe('none');
		expect(handle.style.outlineStyle).toBe('none');
		expect(handle.tabIndex).toBe(-1);

		await editor.destroy();
	});

	it('row 14111 / reference-editor#15788: dragging the find dialog suppresses Safari page text selection', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		const form = editor.ui.componentFactory.create('findAndReplace') as { element: HTMLElement | null; render(): void; open(): void };
		form.render();
		document.body.appendChild(form.element!);
		form.open();
		document.body.style.userSelect = 'text';
		document.documentElement.style.userSelect = 'auto';

		const handle = form.element!.querySelector<HTMLElement>('.ck-find-and-replace__drag-handle')!;
		handle.dispatchEvent(new MouseEvent('mousedown', { clientX: 20, clientY: 20, bubbles: true, cancelable: true }));

		expect(document.body.style.userSelect).toBe('none');
		expect(document.documentElement.style.userSelect).toBe('none');

		document.dispatchEvent(new MouseEvent('mouseup', { clientX: 30, clientY: 30, bubbles: true }));

		expect(document.body.style.userSelect).toBe('text');
		expect(document.documentElement.style.userSelect).toBe('auto');

		document.body.style.userSelect = '';
		document.documentElement.style.userSelect = '';
		await editor.destroy();
	});

	it('row 13556 / reference-editor#14932: replacement text can be entered before running find in the UI', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		editor.setData('<p>alpha beta alpha</p>');
		const form = editor.ui.componentFactory.create('findAndReplace') as { element: HTMLElement | null; render(): void; open(): void };
		form.render();
		document.body.appendChild(form.element!);
		form.open();

		const findInput = form.element!.querySelector<HTMLInputElement>('input[aria-label="Find text"]')!;
		const replaceInput = form.element!.querySelector<HTMLInputElement>('input[aria-label="Replacement text"]')!;
		const replaceButton = form.element!.querySelector<HTMLButtonElement>('button[aria-label="Replace"]')!;
		expect(replaceInput.disabled).toBe(false);
		expect(replaceButton.disabled).toBe(false);

		findInput.value = 'alpha';
		replaceInput.value = 'omega';
		replaceButton.click();
		await Promise.resolve();

		expect(editor.getData()).toBe('<p>omega beta alpha</p>');
		await editor.destroy();
	});

	it('row 10700 / reference-editor#10712: replacement attempts with a missing query leave data unchanged', async () => {
		const editor = await TestEditor.create({}, [Paragraph, FindAndReplace]);
		editor.setData('<p>alpha beta</p>');
		editor.execute('find', { query: 'missing' });

		const replaceCommand = editor.commands.get('replace')!;
		const executeSpy = vi.spyOn(replaceCommand, 'execute');
		const form = editor.ui.componentFactory.create('findAndReplace') as { element: HTMLElement | null; render(): void; open(): void };
		form.render();
		document.body.appendChild(form.element!);
		form.open();

		const replaceInput = form.element!.querySelector<HTMLInputElement>('input[aria-label="Replacement text"]')!;
		const replaceButton = form.element!.querySelector<HTMLButtonElement>('button[aria-label="Replace"]')!;
		expect(replaceInput.disabled).toBe(false);
		expect(replaceButton.disabled).toBe(false);

		const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
		replaceInput.dispatchEvent(enter);
		replaceButton.click();

		expect(enter.defaultPrevented).toBe(true);
		expect(executeSpy).toHaveBeenCalled();
		expect(editor.getData()).toBe('<p>alpha beta</p>');

		await editor.destroy();
	});
});
