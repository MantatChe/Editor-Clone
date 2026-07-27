// 列表插件功能测试
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { List } from '@editor-clone/list';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, List],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('List: 功能测试', () => {

	// === 无序列表创建 ===
	it('bulletedList 命令将段落转换为无序列表', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>item one</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		editor.execute('bulletedList');
		const data = editor.getData();
		expect(data).toContain('<ul>');
		expect(data).toContain('<li>');
		expect(data).toContain('item one');
		await editor.destroy();
	});

	// === 有序列表创建 ===
	it('numberedList 命令将段落转换为有序列表', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>item one</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		editor.execute('numberedList');
		const data = editor.getData();
		expect(data).toContain('<ol>');
		expect(data).toContain('<li>');
		expect(data).toContain('item one');
		await editor.destroy();
	});

	// === 无序列表 HTML 往返 ===
	it('无序列表 HTML 通过 setData/getData 往返', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>alpha</li><li>beta</li></ul>');
		const data = editor.getData();
		expect(data).toContain('<ul>');
		expect(data).toContain('alpha');
		expect(data).toContain('beta');
		await editor.destroy();
	});

	// === 有序列表 HTML 往返 ===
	it('有序列表 HTML 通过 setData/getData 往返', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>first</li><li>second</li></ol>');
		const data = editor.getData();
		expect(data).toContain('<ol>');
		expect(data).toContain('first');
		expect(data).toContain('second');
		await editor.destroy();
	});

	// === 列表类型切换 ===
	it('bulletedList 和 numberedList 之间可以切换', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>switch me</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		// 先转为无序列表
		editor.execute('bulletedList');
		expect(editor.getData()).toContain('<ul>');

		// 获取列表中的 listItem 并选中
		const root2 = editor.model.getRoot('main')!;
		const listEl = root2.getChild(0) as model.Element;
		const listItem = listEl.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(listItem, 0));
		});

		// 转为有序列表
		editor.execute('numberedList');
		expect(editor.getData()).toContain('<ol>');
		await editor.destroy();
	});

	// === 取消列表 ===
	it('对已有的列表再次执行同类型命令取消列表', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>remove list</li></ul>');
		const root = editor.model.getRoot('main')!;
		const listEl = root.getChild(0) as model.Element;
		const item = listEl.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(item, 0));
		});

		editor.execute('bulletedList');
		const data = editor.getData();
		// 取消后应变回段落，不再有 <ul>
		expect(data).not.toContain('<ul>');
		expect(data).toContain('remove list');
		await editor.destroy();
	});

	// === Schema 注册验证 ===
	it('list 和 listItem 模型已在 schema 注册', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isRegistered('list')).toBe(true);
		expect(editor.model.schema.isRegistered('listItem')).toBe(true);
		await editor.destroy();
	});

	// === 命令注册验证 ===
	it('bulletedList 和 numberedList 命令已注册', async () => {
		const editor = await TestEditor.create();
		expect(editor.commands.get('bulletedList')).toBeTruthy();
		expect(editor.commands.get('numberedList')).toBeTruthy();
		await editor.destroy();
	});

	// === 多个列表项 ===
	it('多个段落可以被一起转换为列表项', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>one</p><p>two</p><p>three</p>');
		const root = editor.model.getRoot('main')!;
		const first = root.getChild(0) as model.Element;
		const last = root.getChild(2) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createRange(
				w.createPositionAt(first, 0),
				w.createPositionAt(last, 'end'),
			));
		});

		editor.execute('bulletedList');
		const data = editor.getData();
		expect(data).toContain('<ul>');
		expect(data).toContain('one');
		expect(data).toContain('two');
		expect(data).toContain('three');
		await editor.destroy();
	});

	// === 嵌套列表往返 ===
	it('嵌套列表 HTML 可以往返', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>parent<ul><li>child</li></ul></li></ul>');
		const data = editor.getData();
		expect(data).toContain('parent');
		expect(data).toContain('child');
		await editor.destroy();
	});

	// === Tab 缩进模型层测试 ===
	it('listItem 的 listIndent 属性可以通过 model 设置', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>item a</li><li>item b</li></ul>');
		const root = editor.model.getRoot('main')!;
		const listEl = root.getChild(0) as model.Element;
		const secondItem = listEl.getChild(1) as model.Element;

		// 手动设置缩进
		editor.model.change(w => {
			w.setAttribute('listIndent', 1, secondItem);
		});

		expect(secondItem.getAttribute('listIndent')).toBe(1);
		await editor.destroy();
	});

	// === 空列表项 ===
	it('空列表项在 getData 中保持正确结构', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li></li></ul>');
		const data = editor.getData();
		expect(data).toContain('<ul>');
		expect(data).toContain('<li>');
		await editor.destroy();
	});

	// === 列表包含格式化文本 ===
	it('列表内可以包含带格式文本（验证 allowChildren $text）', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>plain text</li></ul>');
		const data = editor.getData();
		expect(data).toContain('plain text');
		await editor.destroy();
	});

	// === listItem isBlock 属性 ===
	it('listItem 是 block 元素', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isBlock('listItem')).toBe(true);
		await editor.destroy();
	});

	// === list isBlock 属性 ===
	it('list 是 block 元素', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isBlock('list')).toBe(true);
		await editor.destroy();
	});

	// === listItem 允许在 list 中 ===
	it('listItem 允许作为 list 的子元素', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>test</li></ul>');
		const root = editor.model.getRoot('main')!;
		const listEl = root.getChild(0) as model.Element;
		expect(listEl.name).toBe('list');
		const item = listEl.getChild(0) as model.Element;
		expect(item.name).toBe('listItem');
		await editor.destroy();
	});

	// === listType 属性设置 ===
	it('转换后的 listItem 具有正确的 listType 属性', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ol><li>ordered</li></ol>');
		const root = editor.model.getRoot('main')!;
		const listEl = root.getChild(0) as model.Element;
		const item = listEl.getChild(0) as model.Element;
		expect(item.getAttribute('listType')).toBe('numbered');
		await editor.destroy();
	});

	// === 有序和无序混合 ===
	it('有序列表和无序列表可以独立存在', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>bullet</li></ul><ol><li>number</li></ol>');
		const data = editor.getData();
		expect(data).toContain('<ul>');
		expect(data).toContain('<ol>');
		expect(data).toContain('bullet');
		expect(data).toContain('number');
		await editor.destroy();
	});

	// === 列表后段落 ===
	it('列表后面可以跟正常段落', async () => {
		const editor = await TestEditor.create();
		editor.setData('<ul><li>in list</li></ul><p>after list</p>');
		const data = editor.getData();
		expect(data).toContain('in list');
		expect(data).toContain('after list');
		await editor.destroy();
	});
});
