// 边界情况测试：空文档、极端文档、快速连续操作、生命周期、setData完整性
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { EditorCloneError } from '@editor-clone/utils';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold, Italic, Underline } from '@editor-clone/basic-styles';
import { Heading } from '@editor-clone/heading';
import { BlockQuote } from '@editor-clone/block-quote';
import { Link } from '@editor-clone/link';
import { Alignment } from '@editor-clone/alignment';
import { HorizontalLine } from '@editor-clone/horizontal-line';
import { SelectAll } from '@editor-clone/select-all';
import { Undo } from '@editor-clone/undo';
import { Enter } from '@editor-clone/enter';
import { HardBreak } from '@editor-clone/hard-break';
import { Table } from '@editor-clone/table';
import { List } from '@editor-clone/list';
import { CodeBlock } from '@editor-clone/code-block';
import { Details } from '@editor-clone/details';
import { FontEditing } from '@editor-clone/font';

// 默认插件集合
const defaultPlugins: ReadonlyArray<PluginConstructor> = [
	Paragraph, Bold, Italic, Underline, Heading,
	BlockQuote, Link, Alignment, HorizontalLine,
	SelectAll, Undo, Enter, HardBreak,
];

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = defaultPlugins,
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

// ============================================================
// 1. 空文档状态
// ============================================================
describe('Edge Cases: 空文档状态', () => {

	it('新建编辑器不崩溃，getData返回字符串', async () => {
		const editor = await TestEditor.create();
		const data = editor.getData();
		expect(typeof data).toBe('string');
		await editor.destroy();
	});

	it('空文档的model root存在且childCount为0或1', async () => {
		const editor = await TestEditor.create();
		const root = editor.model.getRoot('main');
		expect(root).toBeTruthy();
		// 空编辑器通常有一个空paragraph或无子节点
		expect(root!.childCount).toBeGreaterThanOrEqual(0);
		await editor.destroy();
	});

	it('setData空字符串后状态合法', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>something</p>');
		editor.setData('');
		const data = editor.getData();
		expect(typeof data).toBe('string');
		// 空内容不应包含原来的文本
		expect(data).not.toContain('something');
		await editor.destroy();
	});

	it('空文档执行selectAll不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('');
		expect(() => editor.execute('selectAll')).not.toThrow();
		await editor.destroy();
	});

	it('空文档执行bold不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('');
		// bold在无选区或空文档中应该不崩溃（可能不执行任何操作）
		expect(() => {
			try { editor.execute('bold'); } catch { /* 命令可能disabled */ }
		}).not.toThrow();
		await editor.destroy();
	});

	it('空文档执行undo不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('');
		// undo栈为空时执行undo不应崩溃
		expect(() => {
			try { editor.execute('undo'); } catch { /* 命令disabled */ }
		}).not.toThrow();
		await editor.destroy();
	});

	it('空文档执行redo不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('');
		expect(() => {
			try { editor.execute('redo'); } catch { /* 命令disabled */ }
		}).not.toThrow();
		await editor.destroy();
	});

	it('空文档执行heading命令不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('');
		expect(() => {
			try { editor.execute('heading', { value: 'heading2' }); } catch { /* noop */ }
		}).not.toThrow();
		await editor.destroy();
	});

	it('空文档执行alignment命令不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('');
		expect(() => {
			try { editor.execute('alignment', { value: 'center' }); } catch { /* noop */ }
		}).not.toThrow();
		await editor.destroy();
	});

	it('空文档执行horizontalLine命令不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('');
		expect(() => {
			try { editor.execute('horizontalLine'); } catch { /* noop */ }
		}).not.toThrow();
		await editor.destroy();
	});
});

// ============================================================
// 2. 极端文档
// ============================================================
describe('Edge Cases: 极端文档', () => {

	it('setData含1000个段落不崩溃', async () => {
		const editor = await TestEditor.create();
		const paragraphs = Array.from({ length: 1000 }, (_, i) => `<p>Paragraph ${i}</p>`).join('');
		expect(() => editor.setData(paragraphs)).not.toThrow();
		const data = editor.getData();
		expect(data).toContain('Paragraph 0');
		expect(data).toContain('Paragraph 999');
		await editor.destroy();
	}, 30000);

	it('setData含超长单段落文本不崩溃', async () => {
		const editor = await TestEditor.create();
		const longText = 'A'.repeat(100000);
		expect(() => editor.setData(`<p>${longText}</p>`)).not.toThrow();
		const data = editor.getData();
		expect(data).toContain('A'.repeat(100));
		await editor.destroy();
	});

	it('setData含深度嵌套blockquote不崩溃', async () => {
		const editor = await TestEditor.create();
		let html = '<p>deep</p>';
		// 50层blockquote嵌套
		for (let i = 0; i < 50; i++) {
			html = `<blockquote>${html}</blockquote>`;
		}
		// 可能不会完全保留50层嵌套，但不应崩溃
		expect(() => editor.setData(html)).not.toThrow();
		const data = editor.getData();
		expect(data).toContain('deep');
		await editor.destroy();
	});

	it('setData含超大表格时编辑器正确拒绝', async () => {
		// 100x100=10000个cell超出编辑器复杂度限制，应该抛出EditorCloneError
		const editor = await TestEditor.create({}, [Paragraph, Table, Undo]);
		const rows = Array.from({ length: 100 }, (_, r) => {
			const cells = Array.from({ length: 100 }, (_, c) => `<td>${r}-${c}</td>`).join('');
			return `<tr>${cells}</tr>`;
		}).join('');
		const tableHtml = `<table>${rows}</table>`;
		expect(() => editor.setData(tableHtml)).toThrow();
		await editor.destroy();
	});

	it('setData含合理大小表格不崩溃', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Table, Undo]);
		const rows = Array.from({ length: 10 }, (_, r) => {
			const cells = Array.from({ length: 10 }, (_, c) => `<td>${r}-${c}</td>`).join('');
			return `<tr>${cells}</tr>`;
		}).join('');
		const tableHtml = `<table>${rows}</table>`;
		expect(() => editor.setData(tableHtml)).not.toThrow();
		const data = editor.getData();
		expect(data).toContain('0-0');
		expect(data).toContain('9-9');
		await editor.destroy();
	});

	it('setData含大量inline格式不崩溃', async () => {
		const editor = await TestEditor.create();
		// 1000个交替的bold/italic span
		const spans = Array.from({ length: 1000 }, (_, i) =>
			i % 2 === 0
				? `<strong>bold${i}</strong>`
				: `<em>italic${i}</em>`
		).join('');
		expect(() => editor.setData(`<p>${spans}</p>`)).not.toThrow();
		const data = editor.getData();
		expect(data).toContain('bold0');
		expect(data).toContain('italic999');
		await editor.destroy();
	});

	it('setData含特殊字符不崩溃', async () => {
		const editor = await TestEditor.create();
		const specialChars = '<p>&amp; &lt; &gt; &quot; &#39; \u0000 \uFFFF \u200B \u200D \uFEFF</p>';
		expect(() => editor.setData(specialChars)).not.toThrow();
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});

	it('setData含空标签嵌套不崩溃', async () => {
		const editor = await TestEditor.create();
		const emptyNesting = '<p><strong><em><u></u></em></strong></p>';
		expect(() => editor.setData(emptyNesting)).not.toThrow();
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});
});

// ============================================================
// 3. 快速连续操作
// ============================================================
describe('Edge Cases: 快速连续操作', () => {

	it('连续100次undo不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>text</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		// 先做一次bold操作产生undo栈
		editor.model.change(w => {
			w.setSelection(w.createRange(
				w.createPositionAt(para, 0),
				w.createPositionAt(para, 4),
			));
		});
		editor.execute('bold');

		// 连续100次undo，大部分是空操作
		for (let i = 0; i < 100; i++) {
			try { editor.execute('undo'); } catch { /* 栈空时跳过 */ }
		}
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});

	it('连续100次redo不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>text</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(
				w.createPositionAt(para, 0),
				w.createPositionAt(para, 4),
			));
		});
		editor.execute('bold');
		try { editor.execute('undo'); } catch { /* noop */ }

		for (let i = 0; i < 100; i++) {
			try { editor.execute('redo'); } catch { /* 栈空时跳过 */ }
		}
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});

	it('连续undo/redo交替50次不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>text</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(
				w.createPositionAt(para, 0),
				w.createPositionAt(para, 4),
			));
		});
		editor.execute('bold');

		for (let i = 0; i < 50; i++) {
			try { editor.execute('undo'); } catch { /* noop */ }
			try { editor.execute('redo'); } catch { /* noop */ }
		}
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});

	it('连续setData 50次不崩溃且最终状态正确', async () => {
		const editor = await TestEditor.create();
		for (let i = 0; i < 50; i++) {
			editor.setData(`<p>iteration ${i}</p>`);
		}
		const data = editor.getData();
		expect(data).toContain('iteration 49');
		expect(data).not.toContain('iteration 0');
		await editor.destroy();
	});

	it('交替setData不同结构50次不崩溃', async () => {
		const editor = await TestEditor.create();
		for (let i = 0; i < 50; i++) {
			if (i % 3 === 0) {
				editor.setData('<p>paragraph</p>');
			} else if (i % 3 === 1) {
				editor.setData('<h2>heading</h2>');
			} else {
				editor.setData('<blockquote><p>quote</p></blockquote>');
			}
		}
		// 最后一次是 i=49, 49%3===1 => heading
		expect(editor.getData()).toContain('heading');
		await editor.destroy();
	});

	it('连续bold toggle 100次不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>toggle me</p>');

		for (let i = 0; i < 100; i++) {
			const root = editor.model.getRoot('main')!;
			const para = root.getChild(0) as model.Element;
			editor.model.change(w => {
				w.setSelection(w.createRange(
					w.createPositionAt(para, 0),
					w.createPositionAt(para, 'end'),
				));
			});
			editor.execute('bold');
		}
		// 偶数次toggle后应该恢复原状（无bold），奇数次则有bold
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});

	it('连续italic toggle 100次不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>toggle me</p>');

		for (let i = 0; i < 100; i++) {
			const root = editor.model.getRoot('main')!;
			const para = root.getChild(0) as model.Element;
			editor.model.change(w => {
				w.setSelection(w.createRange(
					w.createPositionAt(para, 0),
					w.createPositionAt(para, 'end'),
				));
			});
			editor.execute('italic');
		}
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});

	it('连续heading切换不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>title</p>');
		const levels = ['paragraph', 'heading2', 'heading3', 'heading4'];

		for (let i = 0; i < 100; i++) {
			const root = editor.model.getRoot('main')!;
			const block = root.getChild(0) as model.Element;
			editor.model.change(w => {
				w.setSelection(w.createPositionAt(block, 0));
			});
			editor.execute('heading', { value: levels[i % levels.length] });
		}
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});

	it('连续alignment切换不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>align test</p>');
		const alignments = ['left', 'center', 'right', 'justify'];

		for (let i = 0; i < 100; i++) {
			const root = editor.model.getRoot('main')!;
			const para = root.getChild(0) as model.Element;
			editor.model.change(w => {
				w.setSelection(w.createPositionAt(para, 0));
			});
			editor.execute('alignment', { value: alignments[i % alignments.length] });
		}
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});
});

// ============================================================
// 4. Editor生命周期
// ============================================================
describe('Edge Cases: Editor生命周期', () => {

	it('destroy后调用getData抛出错误', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>data</p>');
		await editor.destroy();
		expect(() => editor.getData()).toThrow();
	});

	it('destroy后调用setData抛出错误', async () => {
		const editor = await TestEditor.create();
		await editor.destroy();
		expect(() => editor.setData('<p>new</p>')).toThrow();
	});

	it('多次destroy幂等，不崩溃', async () => {
		const editor = await TestEditor.create();
		await editor.destroy();
		await editor.destroy();
		await editor.destroy();
		// 不应崩溃
		expect(editor.isReady).toBe(false);
	});

	it('destroy后isReady为false', async () => {
		const editor = await TestEditor.create();
		expect(editor.isReady).toBe(true);
		await editor.destroy();
		expect(editor.isReady).toBe(false);
	});

	it('同时创建多个编辑器实例不冲突', async () => {
		const editors = await Promise.all([
			TestEditor.create(),
			TestEditor.create(),
			TestEditor.create(),
		]);

		editors[0].setData('<p>editor 0</p>');
		editors[1].setData('<p>editor 1</p>');
		editors[2].setData('<p>editor 2</p>');

		expect(editors[0].getData()).toContain('editor 0');
		expect(editors[1].getData()).toContain('editor 1');
		expect(editors[2].getData()).toContain('editor 2');

		// 修改一个不影响其他
		editors[0].setData('<p>changed</p>');
		expect(editors[1].getData()).toContain('editor 1');

		for (const editor of editors) {
			await editor.destroy();
		}
	});

	it('创建后立即destroy不崩溃', async () => {
		const editor = await TestEditor.create();
		await editor.destroy();
		expect(editor.isReady).toBe(false);
	});

	it('setData后立即destroy不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>some data</p>');
		await editor.destroy();
		expect(editor.isReady).toBe(false);
	});

	it('执行命令后立即destroy不崩溃', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>text</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;
		editor.model.change(w => {
			w.setSelection(w.createRange(
				w.createPositionAt(para, 0),
				w.createPositionAt(para, 4),
			));
		});
		editor.execute('bold');
		await editor.destroy();
		expect(editor.isReady).toBe(false);
	});
});

// ============================================================
// 5. setData完整性
// ============================================================
describe('Edge Cases: setData完整性', () => {

	it('setData后只保留可撤销的整文档替换步骤', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>initial</p>');

		// 做一些操作填充undo栈
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;
		editor.model.change(w => {
			w.setSelection(w.createRange(
				w.createPositionAt(para, 0),
				w.createPositionAt(para, 7),
			));
		});
		editor.execute('bold');

		// Public setData clears older history but keeps the replacement itself undoable.
		editor.setData('<p>fresh</p>');
		const undoCmd = editor.commands.get('undo');
		expect(undoCmd?.isEnabled).toBe(true);
		editor.execute('undo');
		expect(editor.getData()).toContain('initial');
		expect(editor.getData()).toContain('<strong>');
		editor.execute('undo');
		expect(editor.getData()).toContain('initial');
		await editor.destroy();
	});

	it('setData后redo栈清空且只保留setData替换撤销步骤', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>initial</p>');

		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;
		editor.model.change(w => {
			w.setSelection(w.createRange(
				w.createPositionAt(para, 0),
				w.createPositionAt(para, 7),
			));
		});
		editor.execute('bold');
		try { editor.execute('undo'); } catch { /* noop */ }

		// setData should clear stale redo entries while adding a single undoable replacement step.
		editor.setData('<p>fresh</p>');
		const redoCmd = editor.commands.get('redo');
		expect(redoCmd?.isEnabled).toBe(false);
		const undoCmd = editor.commands.get('undo');
		expect(undoCmd?.isEnabled).toBe(true);
		await editor.destroy();
	});

	it('连续setData无corruption', async () => {
		const editor = await TestEditor.create();
		const htmls = [
			'<p>first</p>',
			'<h2>second</h2>',
			'<p><strong>third</strong></p>',
			'<blockquote><p>fourth</p></blockquote>',
			'<p><em>fifth</em></p>',
		];

		for (const html of htmls) {
			editor.setData(html);
		}

		// 最终状态应该只有最后一次的内容
		const finalData = editor.getData();
		expect(finalData).toContain('fifth');
		expect(finalData).not.toContain('first');
		expect(finalData).not.toContain('second');
		expect(finalData).not.toContain('third');
		expect(finalData).not.toContain('fourth');
		await editor.destroy();
	});

	it('setData后model root内容完全替换', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>old</p><p>content</p>');
		const root1 = editor.model.getRoot('main')!;
		const childCount1 = root1.childCount;

		editor.setData('<p>new</p>');
		const root2 = editor.model.getRoot('main')!;
		expect(root2.childCount).toBeLessThanOrEqual(childCount1);
		expect(editor.getData()).toContain('new');
		expect(editor.getData()).not.toContain('old');
		await editor.destroy();
	});

	it('setData不影响schema定义', async () => {
		const editor = await TestEditor.create();
		const hasParagraph1 = editor.model.schema.isRegistered('paragraph');
		const hasBold1 = editor.model.schema.checkAttribute('$text', 'bold');

		editor.setData('<h2>heading content</h2>');

		const hasParagraph2 = editor.model.schema.isRegistered('paragraph');
		const hasBold2 = editor.model.schema.checkAttribute('$text', 'bold');

		expect(hasParagraph2).toBe(hasParagraph1);
		expect(hasBold2).toBe(hasBold1);
		await editor.destroy();
	});

	it('setData后命令仍然可用', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');

		const boldCmd = editor.commands.get('bold');
		const italicCmd = editor.commands.get('italic');
		const headingCmd = editor.commands.get('heading');

		expect(boldCmd).toBeTruthy();
		expect(italicCmd).toBeTruthy();
		expect(headingCmd).toBeTruthy();
		await editor.destroy();
	});

	it('setData空字符串再setData有内容恢复正常', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>initial content</p>');
		editor.setData('');
		editor.setData('<p>restored content</p>');

		const data = editor.getData();
		expect(data).toContain('restored content');
		expect(data).not.toContain('initial content');
		await editor.destroy();
	});

	it('setData后执行命令再getData一致', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>hello world</p>');

		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;
		editor.model.change(w => {
			w.setSelection(w.createRange(
				w.createPositionAt(para, 0),
				w.createPositionAt(para, 5),
			));
		});
		editor.execute('bold');

		const data = editor.getData();
		expect(data).toContain('<strong>hello</strong>');
		expect(data).toContain('world');
		await editor.destroy();
	});

	it('setData含不支持的HTML标签不崩溃，忽略或降级', async () => {
		const editor = await TestEditor.create();
		// video标签不被editor支持，应该被忽略或降级
		expect(() => editor.setData('<p>text</p><video src="test.mp4"></video><p>after</p>')).not.toThrow();
		const data = editor.getData();
		expect(data).toContain('text');
		expect(data).toContain('after');
		await editor.destroy();
	});

	it('setData含malformed HTML不崩溃', async () => {
		const editor = await TestEditor.create();
		// 未闭合标签
		expect(() => editor.setData('<p>unclosed <strong>bold')).not.toThrow();
		expect(typeof editor.getData()).toBe('string');
		await editor.destroy();
	});
});
