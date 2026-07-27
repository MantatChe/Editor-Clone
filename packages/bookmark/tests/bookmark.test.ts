// SPDX-License-Identifier: MIT
// bookmark功能的完整功能测试

import { describe, expect, it } from 'vitest';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Table } from '../../table/src/index.js';
import { deleteSelectionContent } from '../../typing/src/deleteutils.js';
import {
	BOOKMARK_CLASS,
	BOOKMARK_ID,
	BOOKMARK_MODEL,
	collectBookmarkIds,
	normalizeBookmarkId,
	BookmarkEditing,
} from '../src/index.js';
import BookmarkDialogView from '../src/bookmarkdialogview.js';
import { TestEditor } from './_helpers.js';

describe('normalizeBookmarkId - 书签ID归一化', () => {
	// 正常ID归一化
	it('normalizes bookmark names into safe ids', () => {
		expect(normalizeBookmarkId(' Section 1 ')).toBe('Section-1');
	});

	// 以#开头的处理
	it('strips leading # from id', () => {
		expect(normalizeBookmarkId('#intro')).toBe('intro');
	});

	// 数字开头自动加前缀
	it('prepends b- for ids starting with a digit', () => {
		expect(normalizeBookmarkId('#2')).toBe('b-2');
		expect(normalizeBookmarkId('123')).toBe('b-123');
	});

	// 空字符串返回null
	it('returns null for empty string', () => {
		expect(normalizeBookmarkId('')).toBeNull();
	});

	// 只有空白的返回null
	it('returns null for whitespace-only string', () => {
		expect(normalizeBookmarkId('   ')).toBeNull();
	});

	// 非字符串返回null
	it('returns null for non-string values', () => {
		expect(normalizeBookmarkId(null)).toBeNull();
		expect(normalizeBookmarkId(undefined)).toBeNull();
		expect(normalizeBookmarkId(42)).toBeNull();
	});

	// 特殊字符被移除
	it('removes special characters from id', () => {
		const id = normalizeBookmarkId('sec!@#$%tion');
		expect(id).toBe('section');
	});

	// 空格转为连字符
	it('converts spaces to hyphens', () => {
		expect(normalizeBookmarkId('my section')).toBe('my-section');
	});

	// 截断到128字符
	it('truncates to 128 characters', () => {
		const long = 'A' + 'x'.repeat(200);
		const id = normalizeBookmarkId(long);
		expect(id).not.toBeNull();
		expect(id!.length).toBeLessThanOrEqual(128);
	});
});

function findFirstModelElement(root: model.Element | model.DocumentFragment, name: string): model.Element | null {
	for (const child of root.getChildren()) {
		if (child instanceof model.Element) {
			if (child.name === name) return child;
			const nested = findFirstModelElement(child, name);
			if (nested) return nested;
		}
	}
	return null;
}

describe('constants - 书签常量', () => {
	// 常量值正确
	it('exports correct constant values', () => {
		expect(BOOKMARK_MODEL).toBe('bookmark');
		expect(BOOKMARK_ID).toBe('bookmarkId');
		expect(BOOKMARK_CLASS).toBe('ck-bookmark');
	});
});

describe('BookmarkDialogView', () => {
	it('row 15487 / reference-editor#18336: bookmark toolbar moves focus into the name field', () => {
		const dialog = new BookmarkDialogView(undefined);
		dialog.render();
		document.body.appendChild(dialog.element!);
		dialog.set('isEnabled', true);
		dialog.set('value', 'chapter-1');

		dialog.open();

		const input = dialog.element!.querySelector<HTMLInputElement>('input[aria-label="Bookmark name"]')!;
		expect(document.activeElement).toBe(input);
		expect(input.selectionStart).toBe(0);
		expect(input.selectionEnd).toBe('chapter-1'.length);
		dialog.destroy();
	});
});

describe('BookmarkEditing - 书签编辑插件', () => {
	// schema注册正确
	it('registers bookmark schema', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isRegistered(BOOKMARK_MODEL)).toBe(true);
		await editor.destroy();
	});

	// bookmark允许在block中
	it('allows bookmark in block elements', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		const para = editor.model.getRoot('main')!.getChild(0) as model.Element;
		expect(editor.model.schema.checkChild(para, BOOKMARK_MODEL)).toBe(true);
		await editor.destroy();
	});

	// bookmark命令注册正确
	it('registers bookmark command', async () => {
		const editor = await TestEditor.create();
		expect(editor.commands.get('bookmark')).toBeTruthy();
		await editor.destroy();
	});

	// 插入书签
	it('inserts bookmark at caret position', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.execute('bookmark', { id: 'intro' });
		const bookmark = paragraph.getChild(0) as model.Element;
		expect(bookmark.name).toBe(BOOKMARK_MODEL);
		expect(bookmark.getAttribute(BOOKMARK_ID)).toBe('intro');
		await editor.destroy();
	});

	// getData输出正确的HTML
	it('serializes bookmark as anchor element', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		editor.execute('bookmark', { id: 'intro' });
		expect(editor.getData()).toBe('<p><a id="intro" class="ck-bookmark" tabindex="-1"></a>Hello</p>');
		await editor.destroy();
	});

	it('row 15551 / reference-editor#18465: bookmark destinations are programmatically focusable only by script', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Heading</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('bookmark', { id: 'heading' });

		expect(editor.getData()).toContain('<a id="heading" class="ck-bookmark" tabindex="-1"></a>');
		await editor.destroy();
	});

	// upcast - 从HTML加载书签
	it('upcasts bookmark anchors from HTML', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a id="sec-1" class="ck-bookmark"></a>Section</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const bookmark = paragraph.getChild(0) as model.Element;
		expect(bookmark.name).toBe(BOOKMARK_MODEL);
		expect(bookmark.getAttribute(BOOKMARK_ID)).toBe('sec-1');
		await editor.destroy();
	});

	it('row 14851 / reference-editor#17063: migrates legacy empty id/name anchors to bookmark elements', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a id="legacy-anchor"></a>One <a name="chapter 2"></a>Two</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const firstBookmark = paragraph.getChild(0) as model.Element;
		const secondBookmark = paragraph.getChild(2) as model.Element;

		expect(firstBookmark.name).toBe(BOOKMARK_MODEL);
		expect(firstBookmark.getAttribute(BOOKMARK_ID)).toBe('legacy-anchor');
		expect(secondBookmark.name).toBe(BOOKMARK_MODEL);
		expect(secondBookmark.getAttribute(BOOKMARK_ID)).toBe('chapter-2');
		expect(editor.getData()).toContain('<a id="legacy-anchor" class="ck-bookmark" tabindex="-1"></a>');
		expect(editor.getData()).toContain('<a id="chapter-2" class="ck-bookmark" tabindex="-1"></a>');
		await editor.destroy();
	});

	it('row 15553 / reference-editor#18467: anchor names with spaces are normalized before serialization', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		editor.execute('bookmark', { id: 'beforespace afterspace' });

		const bookmark = paragraph.getChild(0) as model.Element;
		expect(bookmark.getAttribute(BOOKMARK_ID)).toBe('beforespace-afterspace');
		expect(editor.getData()).toContain('id="beforespace-afterspace"');
		expect(editor.getData()).not.toContain('id="beforespace afterspace"');
		await editor.destroy();
	});

	it('row 15136 / reference-editor#17639: deleting a selected bookmark inside a table does not throw', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, BookmarkEditing]);
		editor.setData('<table><tr><td><p><a id="cell-bookmark" class="ck-bookmark"></a>Cell</p></td></tr></table>');
		const bookmark = findFirstModelElement(editor.model.getRoot('main')!, BOOKMARK_MODEL)!;

		editor.model.change(writer => {
			writer.setSelection(writer.createRangeOn(bookmark));
		});

		expect(() => {
			editor.model.change(writer => {
				deleteSelectionContent(writer, editor.model.selection);
			});
		}).not.toThrow();
		expect(editor.getData()).toBe('<table><tr><td><p>Cell</p></td></tr></table>');
		await editor.destroy();
	});

	// collectBookmarkIds收集所有书签ID
	it('collectBookmarkIds gathers all bookmark ids', async () => {
		const editor = await TestEditor.create();
		editor.setData(
			'<p><a id="sec-1" class="ck-bookmark"></a>First</p><p><a id="sec-2" class="ck-bookmark"></a>Second</p>',
		);
		const ids = collectBookmarkIds(editor.model);
		expect(ids).toEqual(['sec-1', 'sec-2']);
		await editor.destroy();
	});

	// 重命名已存在的书签
	it('renames an existing bookmark when it is selected', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a id="old-name" class="ck-bookmark"></a>Text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const bookmark = paragraph.getChild(0) as model.Element;

		// 选中书签元素
		editor.model.change(writer => writer.setSelection(writer.createRangeOn(bookmark)));
		editor.execute('bookmark', { id: 'new-name' });

		expect(bookmark.getAttribute(BOOKMARK_ID)).toBe('new-name');
		expect(editor.getData()).toContain('id="new-name"');
		await editor.destroy();
	});

	// 空id不执行操作
	it('does nothing when id is empty', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		const dataBefore = editor.getData();
		editor.execute('bookmark', { id: '' });
		expect(editor.getData()).toBe(dataBefore);
		await editor.destroy();
	});

	// null id不执行操作
	it('does nothing when id is null', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));

		const dataBefore = editor.getData();
		editor.execute('bookmark', { id: null });
		expect(editor.getData()).toBe(dataBefore);
		await editor.destroy();
	});

	// command的value反映当前选中的书签
	it('bookmark command value reflects selected bookmark', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p><a id="test-bm" class="ck-bookmark"></a>Text</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const bookmark = paragraph.getChild(0) as model.Element;

		editor.model.change(writer => writer.setSelection(writer.createRangeOn(bookmark)));
		const cmd = editor.commands.get('bookmark')!;
		cmd.refresh();
		expect(cmd.value).toBe('test-bm');
		await editor.destroy();
	});

	// 没有选中书签时command value为null
	it('bookmark command value is null when no bookmark is selected', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;
		editor.model.change(writer => writer.setSelection(writer.createPositionAt(paragraph, 0)));
		const cmd = editor.commands.get('bookmark')!;
		cmd.refresh();
		expect(cmd.value).toBeNull();
		await editor.destroy();
	});

	// 在选中文本起点插入书签且保留选中文本
	it('preserves selection text when inserting bookmark', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>Hello World</p>');
		const paragraph = editor.model.getRoot('main')!.getChild(0) as model.Element;

		// 选中 "World"
		editor.model.change(writer => {
			writer.setSelection(writer.createRange(
				writer.createPositionAt(paragraph, 6),
				writer.createPositionAt(paragraph, 11),
			));
		});

		editor.execute('bookmark', { id: 'replaced' });
		expect(editor.getData()).toBe('<p>Hello <a id="replaced" class="ck-bookmark" tabindex="-1"></a>World</p>');
		await editor.destroy();
	});

	// 注册了toolbar组件
	it('registers bookmark dialog component', async () => {
		const editor = await TestEditor.create();
		expect(editor.ui.componentFactory.has('bookmark')).toBe(true);
		await editor.destroy();
	});

	// 书签对话框包含正确的UI元素
	it('bookmark dialog has correct UI elements', async () => {
		const editor = await TestEditor.create();
		const dialog = editor.ui.componentFactory.create('bookmark');
		dialog.render();
		expect(dialog.element?.querySelector('button[aria-label="Bookmark"]')).toBeTruthy();
		expect(dialog.element?.querySelector('input[aria-label="Bookmark name"]')).toBeTruthy();
		await editor.destroy();
	});

	// 无书签时collectBookmarkIds返回空数组
	it('collectBookmarkIds returns empty array when no bookmarks exist', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>No bookmarks here</p>');
		const ids = collectBookmarkIds(editor.model);
		expect(ids).toEqual([]);
		await editor.destroy();
	});
});
