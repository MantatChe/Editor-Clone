// 折叠详情插件功能测试
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Details } from '@editor-clone/details';
import { Heading } from '@editor-clone/heading';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Details],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('Details: 功能测试', () => {

	// === insertDetails 命令创建 details ===
	it('insertDetails 命令创建 details 结构', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>before</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		editor.execute('insertDetails');
		const data = editor.getData();
		expect(data).toContain('<details>');
		expect(data).toContain('<summary>');
		expect(data).toContain('Summary');
		await editor.destroy();
	});

	// === 自定义 summary 文本 ===
	it('insertDetails 可以自定义 summary 文本', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>content</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		editor.execute('insertDetails', { summary: 'Click to expand' });
		const data = editor.getData();
		expect(data).toContain('Click to expand');
		await editor.destroy();
	});

	// === 自定义 content 文本 ===
	it('insertDetails 可以自定义 content 文本', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>before</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		editor.execute('insertDetails', { content: 'Hidden content' });
		const data = editor.getData();
		expect(data).toContain('Hidden content');
		await editor.destroy();
	});

	// === schema 注册验证 ===
	it('details、detailsSummary、detailsContent 已在 schema 注册', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isRegistered('details')).toBe(true);
		expect(editor.model.schema.isRegistered('detailsSummary')).toBe(true);
		expect(editor.model.schema.isRegistered('detailsContent')).toBe(true);
		await editor.destroy();
	});

	// === 命令注册验证 ===
	it('insertDetails 和 toggleDetailsCollapse 命令已注册', async () => {
		const editor = await TestEditor.create();
		expect(editor.commands.get('insertDetails')).toBeTruthy();
		expect(editor.commands.get('toggleDetailsCollapse')).toBeTruthy();
		await editor.destroy();
	});

	// === HTML 往返测试 ===
	it('details HTML 通过 setData/getData 往返', async () => {
		const editor = await TestEditor.create();
		editor.setData('<details><summary>Title</summary><p>Body text</p></details>');
		const data = editor.getData();
		expect(data).toContain('<details>');
		expect(data).toContain('<summary>');
		expect(data).toContain('Title');
		expect(data).toContain('Body text');
		await editor.destroy();
	});

	it('row 14533 / reference-editor#16507: headings inside summary stay inside the summary', async () => {
		const editor = await TestEditor.create({}, [Paragraph, Heading, Details]);

		editor.setData(
			'<details><summary><h2>Testing Headings Inside Summary</h2>Some_Summary</summary><p>Body</p></details>',
		);

		const details = editor.model.getRoot('main')!.getChild(0) as model.Element;
		const summary = details.getChild(0) as model.Element;
		expect(summary.name).toBe('detailsSummary');
		expect((summary.getChild(0) as model.Element).name).toBe('heading2');
		expect(editor.getData()).toBe(
			'<details><summary><h2>Testing Headings Inside Summary</h2>Some_Summary</summary><p>Body</p></details>',
		);
		await editor.destroy();
	});

	// === 折叠状态测试 ===
	it('toggleDetailsCollapse 可以切换折叠状态', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		editor.execute('insertDetails');

		// 找到 details 元素
		const root2 = editor.model.getRoot('main')!;
		let detailsEl: model.Element | null = null;
		for (const child of root2.getChildren()) {
			if (child instanceof model.Element && child.name === 'details') {
				detailsEl = child;
				break;
			}
		}
		expect(detailsEl).toBeTruthy();

		// 将光标放在 details 内部的 summary 中
		const summary = detailsEl!.getChild(0) as model.Element;
		editor.model.change(w => {
			w.setSelection(w.createPositionAt(summary, 0));
		});

		// 折叠
		editor.execute('toggleDetailsCollapse', { collapsed: true });
		expect(detailsEl!.getAttribute('detailsCollapsed')).toBe(true);

		// 展开
		editor.execute('toggleDetailsCollapse', { collapsed: false });
		expect(detailsEl!.getAttribute('detailsCollapsed')).toBe(false);
		await editor.destroy();
	});

	// === 初始折叠状态 ===
	it('insertDetails 可以创建初始折叠的 details', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		editor.execute('insertDetails', { collapsed: true });

		const root2 = editor.model.getRoot('main')!;
		let detailsEl: model.Element | null = null;
		for (const child of root2.getChildren()) {
			if (child instanceof model.Element && child.name === 'details') {
				detailsEl = child;
				break;
			}
		}
		expect(detailsEl).toBeTruthy();
		expect(detailsEl!.getAttribute('detailsCollapsed')).toBe(true);
		await editor.destroy();
	});

	// === details 模型结构 ===
	it('details 模型包含 detailsSummary 和 detailsContent 子节点', async () => {
		const editor = await TestEditor.create();
		editor.setData('<details><summary>S</summary><p>C</p></details>');
		const root = editor.model.getRoot('main')!;
		let detailsEl: model.Element | null = null;
		for (const child of root.getChildren()) {
			if (child instanceof model.Element && child.name === 'details') {
				detailsEl = child;
				break;
			}
		}
		expect(detailsEl).toBeTruthy();
		const first = detailsEl!.getChild(0) as model.Element;
		const second = detailsEl!.getChild(1) as model.Element;
		expect(first.name).toBe('detailsSummary');
		expect(second.name).toBe('detailsContent');
		await editor.destroy();
	});

	// === details 嵌套 ===
	it('details 可以嵌套在另一个 details 内容中', async () => {
		const editor = await TestEditor.create();
		// 先创建一个 details，然后在其 content 中插入嵌套 details
		editor.setData('<details><summary>Outer</summary><p>body</p></details>');
		const root = editor.model.getRoot('main')!;
		let detailsEl: model.Element | null = null;
		for (const child of root.getChildren()) {
			if (child instanceof model.Element && child.name === 'details') {
				detailsEl = child;
				break;
			}
		}
		expect(detailsEl).toBeTruthy();
		const contentEl = detailsEl!.getChild(1) as model.Element;
		expect(contentEl.name).toBe('detailsContent');
		// 用真实元素检查嵌套合法性
		expect(editor.model.schema.checkChild(contentEl, 'details')).toBe(true);
		await editor.destroy();
	});

	// === detailsSummary 是 limit ===
	it('detailsSummary 是 limit 元素', async () => {
		const editor = await TestEditor.create();
		const def = editor.model.schema.getDefinition('detailsSummary');
		expect(def?.isLimit).toBe(true);
		await editor.destroy();
	});

	// === detailsContent 是 limit ===
	it('detailsContent 是 limit 元素', async () => {
		const editor = await TestEditor.create();
		const def = editor.model.schema.getDefinition('detailsContent');
		expect(def?.isLimit).toBe(true);
		await editor.destroy();
	});

	// === details 是 block ===
	it('details 是 block 元素', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isBlock('details')).toBe(true);
		await editor.destroy();
	});

	// === details 允许在 $root 中 ===
	it('details 允许在 $root 中', async () => {
		const editor = await TestEditor.create();
		const root = editor.model.getRoot('main')!;
		expect(editor.model.schema.checkChild(root, 'details')).toBe(true);
		await editor.destroy();
	});

	// === fixDetailsStructure 自动修复缺少 summary ===
	it('postFixer 为缺少 summary 的 details 自动补充', async () => {
		const editor = await TestEditor.create();
		// 通过 model 操作创建一个缺少 summary 的 details
		editor.model.change(w => {
			const root = editor.model.getRoot('main')!;
			const details = w.createElement('details');
			w.insert(details, root, 'end');
			const content = w.createElement('detailsContent');
			w.insert(content, details, 0);
			const para = w.createElement('paragraph');
			w.insert(para, content, 0);
		});
		// postFixer 应该已经修复了结构
		const root = editor.model.getRoot('main')!;
		let detailsEl: model.Element | null = null;
		for (const child of root.getChildren()) {
			if (child instanceof model.Element && child.name === 'details') {
				detailsEl = child;
				break;
			}
		}
		expect(detailsEl).toBeTruthy();
		const first = detailsEl!.getChild(0) as model.Element;
		expect(first.name).toBe('detailsSummary');
		await editor.destroy();
	});

	// === summary 可以包含文本 ===
	it('detailsSummary 允许 $text 子元素', async () => {
		const editor = await TestEditor.create();
		editor.setData('<details><summary>Hello World</summary><p>content</p></details>');
		const data = editor.getData();
		expect(data).toContain('Hello World');
		await editor.destroy();
	});

	// === details 是 selectable ===
	it('details 是 selectable 元素', async () => {
		const editor = await TestEditor.create();
		const def = editor.model.schema.getDefinition('details');
		expect(def?.isSelectable).toBe(true);
		await editor.destroy();
	});
});
