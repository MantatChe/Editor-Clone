// 提示框插件功能测试
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { model } from '@editor-clone/engine';
import { Paragraph } from '@editor-clone/paragraph';
import { Admonition } from '@editor-clone/admonition';
import {
	readAdmonitionConfig,
	normalizeType,
	definitionForType,
	DEFAULT_ADMONITION_DEFINITIONS,
} from '@editor-clone/admonition';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [Paragraph, Admonition],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('Admonition: 功能测试', () => {

	// === insertAdmonition 命令创建默认 note 类型 ===
	it('insertAdmonition 创建默认 note 类型的提示框', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>before</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 'end'));
		});

		editor.execute('insertAdmonition');
		const data = editor.getData();
		expect(data).toContain('data-admonition-type="note"');
		expect(data).toContain('Note');
		await editor.destroy();
	});

	// === 创建 tip 类型 ===
	it('insertAdmonition 可以创建 tip 类型', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		editor.execute('insertAdmonition', { type: 'tip' });
		const data = editor.getData();
		expect(data).toContain('data-admonition-type="tip"');
		await editor.destroy();
	});

	// === 创建 warning 类型 ===
	it('insertAdmonition 可以创建 warning 类型', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		editor.execute('insertAdmonition', { type: 'warning' });
		const data = editor.getData();
		expect(data).toContain('data-admonition-type="warning"');
		await editor.destroy();
	});

	// === 创建 danger 类型 ===
	it('insertAdmonition 可以创建 danger 类型', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		editor.execute('insertAdmonition', { type: 'danger' });
		const data = editor.getData();
		expect(data).toContain('data-admonition-type="danger"');
		await editor.destroy();
	});

	// === 自定义标题 ===
	it('insertAdmonition 可以自定义标题', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		editor.execute('insertAdmonition', { type: 'note', title: 'Custom Title' });
		const data = editor.getData();
		expect(data).toContain('Custom Title');
		await editor.destroy();
	});

	// === 自定义内容 ===
	it('insertAdmonition 可以自定义内容', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		editor.execute('insertAdmonition', { content: 'Body content here' });
		const data = editor.getData();
		expect(data).toContain('Body content here');
		await editor.destroy();
	});

	// === setAdmonitionType 命令切换类型 ===
	it('setAdmonitionType 可以切换 admonition 类型', async () => {
		const editor = await TestEditor.create();
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;

		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});

		// 先创建 note 类型
		editor.execute('insertAdmonition', { type: 'note' });

		// 找到 admonition 并将光标放入
		const root2 = editor.model.getRoot('main')!;
		let admonitionEl: model.Element | null = null;
		for (const child of root2.getChildren()) {
			if (child instanceof model.Element && child.name === 'admonition') {
				admonitionEl = child;
				break;
			}
		}
		expect(admonitionEl).toBeTruthy();

		const title = admonitionEl!.getChild(0) as model.Element;
		editor.model.change(w => {
			w.setSelection(w.createPositionAt(title, 0));
		});

		// 切换为 warning
		editor.execute('setAdmonitionType', { type: 'warning' });
		expect(admonitionEl!.getAttribute('admonitionType')).toBe('warning');
		await editor.destroy();
	});

	// === schema 注册验证 ===
	it('admonition、admonitionTitle、admonitionContent 已在 schema 注册', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isRegistered('admonition')).toBe(true);
		expect(editor.model.schema.isRegistered('admonitionTitle')).toBe(true);
		expect(editor.model.schema.isRegistered('admonitionContent')).toBe(true);
		await editor.destroy();
	});

	// === 命令注册验证 ===
	it('insertAdmonition 和 setAdmonitionType 命令已注册', async () => {
		const editor = await TestEditor.create();
		expect(editor.commands.get('insertAdmonition')).toBeTruthy();
		expect(editor.commands.get('setAdmonitionType')).toBeTruthy();
		await editor.destroy();
	});

	// === admonition 是 block ===
	it('admonition 是 block 元素', async () => {
		const editor = await TestEditor.create();
		expect(editor.model.schema.isBlock('admonition')).toBe(true);
		await editor.destroy();
	});

	// === admonition 是 selectable ===
	it('admonition 是 selectable 元素', async () => {
		const editor = await TestEditor.create();
		const def = editor.model.schema.getDefinition('admonition');
		expect(def?.isSelectable).toBe(true);
		await editor.destroy();
	});

	// === admonitionTitle 是 limit ===
	it('admonitionTitle 是 limit 元素', async () => {
		const editor = await TestEditor.create();
		const def = editor.model.schema.getDefinition('admonitionTitle');
		expect(def?.isLimit).toBe(true);
		await editor.destroy();
	});

	// === admonitionContent 是 limit ===
	it('admonitionContent 是 limit 元素', async () => {
		const editor = await TestEditor.create();
		const def = editor.model.schema.getDefinition('admonitionContent');
		expect(def?.isLimit).toBe(true);
		await editor.destroy();
	});

	// === normalizeType 纯函数测试 ===
	it('normalizeType 正确处理各种输入', () => {
		expect(normalizeType('note')).toBe('note');
		expect(normalizeType('TIP')).toBe('tip');
		expect(normalizeType('  warning  ')).toBe('warning');
		expect(normalizeType('')).toBe(null);
		expect(normalizeType(123)).toBe(null);
		expect(normalizeType(null)).toBe(null);
	});

	// === readAdmonitionConfig 默认值 ===
	it('readAdmonitionConfig 返回合理的默认配置', () => {
		const config = readAdmonitionConfig(undefined);
		expect(config.defaultType).toBe('note');
		expect(config.definitions.length).toBeGreaterThan(0);
		expect(config.definitions.some(d => d.type === 'note')).toBe(true);
		expect(config.definitions.some(d => d.type === 'tip')).toBe(true);
		expect(config.definitions.some(d => d.type === 'warning')).toBe(true);
	});

	// === DEFAULT_ADMONITION_DEFINITIONS 包含基本类型 ===
	it('DEFAULT_ADMONITION_DEFINITIONS 包含 note/tip/warning/danger/info', () => {
		const types = DEFAULT_ADMONITION_DEFINITIONS.map(d => d.type);
		expect(types).toContain('note');
		expect(types).toContain('tip');
		expect(types).toContain('warning');
		expect(types).toContain('danger');
		expect(types).toContain('info');
	});

	// === definitionForType 获取定义 ===
	it('definitionForType 返回匹配的定义或回退值', () => {
		const config = readAdmonitionConfig(undefined);
		const noteDef = definitionForType(config, 'note');
		expect(noteDef.type).toBe('note');
		expect(noteDef.title).toBe('Note');

		// 未知类型自动生成标题
		const unknownDef = definitionForType(config, 'custom-type');
		expect(unknownDef.type).toBe('custom-type');
		expect(unknownDef.title).toBe('Custom Type');
	});

	// === admonition HTML 往返 ===
	it('admonition HTML 通过 setData/getData 往返', async () => {
		const editor = await TestEditor.create();
		editor.setData('<aside class="admonition admonition-note" data-admonition-type="note"><p class="admonition-title">Note</p><p>Some note text</p></aside>');
		const data = editor.getData();
		expect(data).toContain('note');
		expect(data).toContain('Some note text');
		await editor.destroy();
	});

	// === 嵌套 admonition ===
	it('admonition 可以嵌套在另一个 admonition 的 content 中', async () => {
		const editor = await TestEditor.create();
		// 先创建一个 admonition，然后在其 content 元素上检查嵌套合法性
		editor.setData('<p>test</p>');
		const root = editor.model.getRoot('main')!;
		const para = root.getChild(0) as model.Element;
		editor.model.change(w => {
			w.setSelection(w.createPositionAt(para, 0));
		});
		editor.execute('insertAdmonition', { type: 'note' });

		const root2 = editor.model.getRoot('main')!;
		let admonitionEl: model.Element | null = null;
		for (const child of root2.getChildren()) {
			if (child instanceof model.Element && child.name === 'admonition') {
				admonitionEl = child;
				break;
			}
		}
		expect(admonitionEl).toBeTruthy();
		const contentEl = admonitionEl!.getChild(1) as model.Element;
		expect(contentEl.name).toBe('admonitionContent');
		expect(editor.model.schema.checkChild(contentEl, 'admonition')).toBe(true);
		await editor.destroy();
	});
});
