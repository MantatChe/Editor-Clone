// 评论系统功能测试
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { BoldEditing } from '@editor-clone/basic-styles';
import { Table } from '@editor-clone/table';
import { Locale } from '@editor-clone/utils';
import { Comments, CommentsEditing, CommentsRepository, CommentsSidebarView, CommentsUI } from '../src/index.js';
import {
	normalizeCommentThreadId,
	commentMarkerName,
	isCommentMarkerName,
	threadIdFromCommentMarkerName,
	serializeCommentThread,
	parseSerializedCommentThread,
	extractSerializedCommentThreads,
	injectCommentMarkerAttributes,
	stripInternalCommentMarkerAttributes,
	type CommentThread,
} from '@editor-clone/comments';

// 创建测试用编辑器，包含CommentsEditing插件
class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, CommentsEditing],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

function expectCommentThread(value: unknown): CommentThread {
	expect(value).toBeTruthy();
	return value as CommentThread;
}

describe('Comments: 评论系统功能测试', () => {
	// === 1. 创建评论线程 ===
	it('addCommentThread 命令创建评论线程并关联文本标记', async () => {
		const editor = await TestEditor.create({
			comments: { currentUser: { id: 'user1', name: 'Alice' } },
		});
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		// 选中 "hello"
		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
		});

		const result = expectCommentThread(
			editor.execute('addCommentThread', {
				id: 'thread-1',
				body: 'This is a comment',
			}),
		);
		expect(result.id).toBe('thread-1');
		expect(result.comments.length).toBe(1);
		expect(result.comments[0]!.body).toBe('This is a comment');
		await editor.destroy();
	});

	it('addCommentThread 不带body时创建空评论线程', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 4)));
		});

		const result = expectCommentThread(editor.execute('addCommentThread', { id: 'thread-empty' }));
		expect(result.comments.length).toBe(0);
		await editor.destroy();
	});

	it('row 13073 / reference-editor#14198: empty minimized comment threads stay visible as unsaved until submitted', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
		});
		editor.execute('addCommentThread', { id: 'draft-comment' });

		const unsavedData = editor.getData();
		expect(unsavedData).toContain('<comment-start');
		expect(unsavedData).toContain('thread-id="draft-comment"');
		expect(unsavedData).toContain('data-comment-unsaved="true"');

		editor.execute('replyCommentThread', { threadId: 'draft-comment', body: 'Submitted' });

		const savedData = editor.getData();
		expect(savedData).toContain('thread-id="draft-comment"');
		expect(savedData).not.toContain('data-comment-unsaved="true"');
		expect(savedData).toContain('Submitted');
		await editor.destroy();
	});

	it('row 14584 / reference-editor#16598: comment markers around bold table-cell text keep formatting after repeated data round-trips', async () => {
		const editor = await TestEditor.create({}, [Paragraph, BoldEditing, Table, CommentsEditing]);
		const data =
			'<table><tr><td>' +
			'<comment-start thread-id="roundtrip-table-bold"></comment-start>' +
			'<strong>1234</strong>' +
			'<comment-end thread-id="roundtrip-table-bold"></comment-end>' +
			'</td></tr></table>';

		editor.setData(data);
		editor.setData(editor.getData());

		const output = editor.getData();
		expect(output).toContain('<strong>1234</strong>');
		expect(output).toContain('<comment-start');
		expect(output).toContain('thread-id="roundtrip-table-bold"');
		expect(output).toContain('<comment-end');
		expect(output).toContain('<table>');
		await editor.destroy();
	});

	it('row 10669 / reference-editor#10660: comments sidebar accepts a React ref-like container', async () => {
		const host = document.createElement('div');
		const reactRef = { current: host };
		const editor = await TestEditor.create(
			{ comments: { sidebar: { container: reactRef } } },
			[Paragraph, Comments],
		);

		expect(host.querySelector('.ck-comments-sidebar')).toBeTruthy();

		const lateHost = document.createElement('div');
		const commentsUI = editor.plugins.get('CommentsUI') as CommentsUI;
		expect(commentsUI.attachToContainer({ current: lateHost })).toBe(true);
		expect(lateHost.querySelector('.ck-comments-sidebar')).toBeTruthy();
		await editor.destroy();
	});

	it('row 12885 / reference-editor#13889: added comments expose a delete button in the sidebar', async () => {
		const host = document.createElement('div');
		document.body.append(host);
		const editor = await TestEditor.create(
			{ comments: { sidebar: { container: host } } },
			[Paragraph, Comments],
		);
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;
		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
		});
		editor.execute('addCommentThread', { id: 'thread-delete-ui', body: 'Remove me' });

		const button = host.querySelector<HTMLButtonElement>(
			'button.ck-comment-thread__delete[aria-label="Delete comment thread thread-delete-ui"]',
		);
		expect(button).toBeTruthy();
		button!.click();

		const editing = editor.plugins.get('CommentsEditing') as CommentsEditing;
		expect(editing.repository.getThread('thread-delete-ui')).toBeNull();
		expect(host.querySelector('[data-comment-thread-id="thread-delete-ui"]')).toBeNull();
		await editor.destroy();
		host.remove();
	});

	it('row 10869 / reference-editor#10942: comments sidebar exposes a full long author name', () => {
		const longName = 'Alexandria Josephine Maria-Christina van der Very Long Surname';
		const repo = new CommentsRepository();
		repo.upsertThread({
			id: 'long-author',
			comments: [{ body: 'Please keep my whole display name visible.', author: { id: 'u1', name: longName } }],
		});
		const sidebar = new CommentsSidebarView(repo);

		sidebar.render();
		const author = sidebar.element!.querySelector<HTMLElement>('.ck-comment__author');

		expect(author).toBeTruthy();
		expect(author!.textContent).toBe(longName);
		expect(author!.getAttribute('title')).toBe(longName);
		expect(author!.style.overflowWrap).toBe('anywhere');
		sidebar.destroy();
	});

	it('row 11483 / reference-editor#11788: comments sidebar formats today in Chinese with 24-hour time', () => {
		const now = new Date();
		const repo = new CommentsRepository();
		repo.upsertThread({
			id: 'zh-time',
			comments: [
				{
					body: '检查中文时间格式',
					author: { id: 'u1', name: 'Alice' },
					createdAt: now.toISOString(),
				},
			],
		});
		const sidebar = new CommentsSidebarView(
			repo,
			new Locale({ uiLanguage: 'zh-CN', contentLanguage: 'zh-CN' }),
		);

		sidebar.render();
		const time = sidebar.element!.querySelector<HTMLTimeElement>('.ck-comment__time');

		expect(time).toBeTruthy();
		expect(time!.getAttribute('datetime')).toBe(now.toISOString());
		expect(time!.textContent).toMatch(/^今天 \d{2}:\d{2}$/);
		expect(time!.textContent).not.toContain('Today');
		sidebar.destroy();
	});

	it('row 11564 / reference-editor#11892: comments sidebar supports custom thread HTML templates', () => {
		const repo = new CommentsRepository();
		repo.upsertThread({
			id: 'custom-thread',
			comments: [{ body: 'Custom body', author: { id: 'u1', name: 'Alice' } }],
		});
		const sidebar = new CommentsSidebarView(repo, undefined, {
			threadTemplate: thread => {
				const section = document.createElement('section');
				section.className = 'custom-comment-thread';
				section.dataset.thread = thread.id;
				section.innerHTML = `<h3>${thread.id}</h3><div class="custom-comment-body">${thread.comments[0]?.body}</div>`;
				return section;
			},
		});

		sidebar.render();

		expect(sidebar.element!.querySelector<HTMLElement>('.custom-comment-thread')?.dataset.thread).toBe(
			'custom-thread',
		);
		expect(sidebar.element!.querySelector('.ck-comment-thread')).toBeNull();
		expect(sidebar.element!.querySelector('.custom-comment-body')?.textContent).toBe('Custom body');
		sidebar.destroy();
	});

	it('row 11603 / reference-editor#11948: adding comments outside the editor without currentUser does not read null name', () => {
		const repo = new CommentsRepository();
		expect(() =>
			repo.upsertThread({
				id: 'outside-editor',
				comments: [{ body: 'Comment from external UI' }],
			}),
		).not.toThrow();
		const sidebar = new CommentsSidebarView(repo);

		expect(() => sidebar.render()).not.toThrow();
		expect(sidebar.element!.querySelector('.ck-comment__author')?.textContent).toBe('anonymous');
		sidebar.destroy();
	});

	// === 2. 添加回复 ===
	it('replyCommentThread 命令添加回复到已有线程', async () => {
		const editor = await TestEditor.create({
			comments: { currentUser: { id: 'user1', name: 'Alice' } },
		});
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
		});

		editor.execute('addCommentThread', { id: 'thread-reply', body: 'Initial comment' });

		const result = expectCommentThread(
			editor.execute('replyCommentThread', {
				threadId: 'thread-reply',
				body: 'This is a reply',
			}),
		);
		expect(result.comments.length).toBe(2);
		expect(result.comments[1]!.body).toBe('This is a reply');
		await editor.destroy();
	});

	it('replyCommentThread 对不存在的线程返回null', async () => {
		const editor = await TestEditor.create();
		const result = editor.execute('replyCommentThread', {
			threadId: 'nonexistent',
			body: 'reply to nothing',
		});
		expect(result).toBeNull();
		await editor.destroy();
	});

	// === 3. 删除评论线程 ===
	it('removeCommentThread 命令删除评论线程', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
		});

		editor.execute('addCommentThread', { id: 'thread-del', body: 'To be deleted' });

		const editing = editor.plugins.get('CommentsEditing') as CommentsEditing;
		expect(editing.repository.getThread('thread-del')).toBeTruthy();

		// removeCommentThread 会先删除marker（触发syncWithMarkerNames删除线程），再调用repository.remove
		// 此时repository.remove返回false，因为线程已被同步删除
		const result = editor.execute('removeCommentThread', { threadId: 'thread-del' });
		// 无论返回值如何，线程应从数据中移除
		expect(editing.repository.getThread('thread-del')).toBeNull();
		await editor.destroy();
	});

	// === 4. 解决线程 ===
	it('resolveCommentThread 命令标记线程为已解决', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hello</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
		});

		editor.execute('addCommentThread', { id: 'thread-resolve', body: 'Needs review' });

		const result = expectCommentThread(editor.execute('resolveCommentThread', { threadId: 'thread-resolve' }));
		expect(result.resolved).toBe(true);
		await editor.destroy();
	});

	it('resolveCommentThread 可以重新打开已解决的线程', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hello</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
		});

		editor.execute('addCommentThread', { id: 'thread-reopen', body: 'Comment' });
		editor.execute('resolveCommentThread', { threadId: 'thread-reopen' });

		const result = expectCommentThread(
			editor.execute('resolveCommentThread', { threadId: 'thread-reopen', resolved: false }),
		);
		expect(result.resolved).toBe(false);
		await editor.destroy();
	});

	// === 5. 评论与文本标记关联 ===
	it('addCommentThread 创建模型标记(marker)关联文本范围', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hello world</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(w.createPositionAt(para, 0), w.createPositionAt(para, 5)));
		});

		editor.execute('addCommentThread', { id: 'thread-marker' });

		// 验证模型中存在对应的marker
		const markerName = commentMarkerName('thread-marker');
		const marker = editor.model.markers.get(markerName);
		expect(marker).toBeTruthy();
		await editor.destroy();
	});

	// === 6. Repository 管理 ===
	it('repository.upsertThread 创建和更新线程', () => {
		const repo = new CommentsRepository({ currentUser: { id: 'u1', name: 'Alice' } });
		const thread = repo.upsertThread({
			id: 'r-thread',
			comments: [{ body: 'first comment' }],
		});
		expect(thread.id).toBe('r-thread');
		expect(thread.comments.length).toBe(1);

		// 更新线程
		const updated = repo.upsertThread({
			id: 'r-thread',
			comments: [{ body: 'updated comment' }],
		});
		expect(updated.comments.length).toBe(1);
		expect(updated.comments[0]!.body).toBe('updated comment');
	});

	it('repository.reply 添加回复', () => {
		const repo = new CommentsRepository({ currentUser: { id: 'u1', name: 'Bob' } });
		repo.upsertThread({ id: 'reply-thread', comments: [{ body: 'initial' }] });

		const result = repo.reply('reply-thread', { body: 'reply text' });
		expect(result).toBeTruthy();
		expect(result!.comments.length).toBe(2);
		expect(result!.comments[1]!.body).toBe('reply text');
	});

	it('row 10879 / reference-editor#10953: addComment event data includes isFromAdapter=false for local comments', () => {
		const repo = new CommentsRepository({ currentUser: { id: 'u1', name: 'Bob' } });
		const events: unknown[] = [];
		repo.on('addComment', (_info, event) => events.push(event));

		repo.upsertThread({ id: 'docs-event', comments: [{ body: 'initial' }] });
		repo.reply('docs-event', { body: 'reply text' });

		expect(events).toHaveLength(2);
		for (const event of events as Array<{ isFromAdapter?: unknown; comment?: { body?: string } }>) {
			expect(event.isFromAdapter).toBe(false);
			expect(event.comment?.body).toBeTruthy();
		}
	});

	it('repository.resolve 正确更改线程状态', () => {
		const repo = new CommentsRepository();
		repo.upsertThread({ id: 'res-thread' });

		const result = repo.resolve('res-thread', true);
		expect(result).toBeTruthy();
		expect(result!.resolved).toBe(true);
	});

	it('repository.remove 删除线程', () => {
		const repo = new CommentsRepository();
		repo.upsertThread({ id: 'rm-thread' });
		expect(repo.getThread('rm-thread')).toBeTruthy();

		const removed = repo.remove('rm-thread');
		expect(removed).toBe(true);
		expect(repo.getThread('rm-thread')).toBeNull();
	});

	// === 7. 工具函数 ===
	it('normalizeCommentThreadId 清理特殊字符', () => {
		// 尾部连字符也会被去掉 (/^-+|-+$/gu)
		expect(normalizeCommentThreadId('hello world!')).toBe('hello-world');
		expect(normalizeCommentThreadId('comment:abc')).toBe('abc');
		expect(normalizeCommentThreadId('valid-id')).toBe('valid-id');
	});

	it('commentMarkerName 和 threadIdFromCommentMarkerName 互为逆操作', () => {
		const id = 'my-thread';
		const markerName = commentMarkerName(id);
		expect(isCommentMarkerName(markerName)).toBe(true);
		const extractedId = threadIdFromCommentMarkerName(markerName);
		expect(extractedId).toBe(id);
	});

	it('isCommentMarkerName 正确识别非comment标记名', () => {
		expect(isCommentMarkerName('suggestion:abc')).toBe(false);
		expect(isCommentMarkerName('comment:')).toBe(false);
		expect(isCommentMarkerName('comment:abc')).toBe(true);
	});

	// === 8. 序列化 ===
	it('serializeCommentThread 和 parseSerializedCommentThread 正确往返', () => {
		const thread = {
			id: 'ct-1',
			comments: [
				{ id: 'c1', author: { id: 'u1', name: 'Alice' }, body: 'hello', createdAt: '2024-01-01T00:00:00.000Z' },
			],
			resolved: false,
			createdAt: '2024-01-01T00:00:00.000Z',
			updatedAt: '2024-01-01T00:00:00.000Z',
		};

		const serialized = serializeCommentThread(thread);
		const parsed = parseSerializedCommentThread(serialized);
		expect(parsed).toBeTruthy();
		expect(parsed!.id).toBe('ct-1');
		expect(parsed!.resolved).toBe(false);
	});

	it('parseSerializedCommentThread 处理无效输入返回null', () => {
		expect(parseSerializedCommentThread(null)).toBeNull();
		expect(parseSerializedCommentThread('')).toBeNull();
		expect(parseSerializedCommentThread('not-json')).toBeNull();
	});

	// === 9. extractSerializedCommentThreads ===
	it('extractSerializedCommentThreads 从HTML中提取线程数据', () => {
		const html =
			'<p><comment-start thread-id="t1"></comment-start>text<comment-end thread-id="t1"></comment-end></p>';
		const threads = extractSerializedCommentThreads(html);
		expect(threads.length).toBe(1);
		expect(threads[0]!.id).toBe('t1');
	});

	// === 10. 注入和移除内部标记属性 ===
	it('injectCommentMarkerAttributes 注入内部标记属性', () => {
		const html = '<comment-start thread-id="t1"></comment-start>';
		const result = injectCommentMarkerAttributes(html);
		expect(result).toContain('data-editor-clone-marker="comment"');
		expect(result).toContain('data-editor-clone-marker-name="comment:t1"');
	});

	it('stripInternalCommentMarkerAttributes 移除内部标记属性', () => {
		const html =
			'<comment-start thread-id="t1" data-editor-clone-marker="comment" data-editor-clone-marker-name="comment:t1" data-editor-clone-marker-boundary="start"></comment-start>';
		const result = stripInternalCommentMarkerAttributes(html);
		expect(result).not.toContain('data-editor-clone-marker=');
		expect(result).not.toContain('data-editor-clone-marker-name=');
		expect(result).not.toContain('data-editor-clone-marker-boundary=');
		expect(result).toContain('thread-id="t1"');
	});

	// === 11. 注册所有命令 ===
	it('CommentsEditing 注册所有必要命令', async () => {
		const editor = await TestEditor.create();
		expect(editor.commands.get('addCommentThread')).toBeTruthy();
		expect(editor.commands.get('replyCommentThread')).toBeTruthy();
		expect(editor.commands.get('resolveCommentThread')).toBeTruthy();
		expect(editor.commands.get('removeCommentThread')).toBeTruthy();
		await editor.destroy();
	});

	// === 12. threads 快照 ===
	it('repository.threads 返回所有线程的有序快照', () => {
		const repo = new CommentsRepository();
		repo.upsertThread({ id: 'z-thread', createdAt: '2024-01-03T00:00:00.000Z' });
		repo.upsertThread({ id: 'a-thread', createdAt: '2024-01-01T00:00:00.000Z' });
		repo.upsertThread({ id: 'm-thread', createdAt: '2024-01-02T00:00:00.000Z' });

		const threads = repo.threads;
		expect(threads.length).toBe(3);
		// 按createdAt排序
		expect(threads[0]!.id).toBe('a-thread');
		expect(threads[1]!.id).toBe('m-thread');
		expect(threads[2]!.id).toBe('z-thread');
	});
});
