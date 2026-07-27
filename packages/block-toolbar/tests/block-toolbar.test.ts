// 块级工具栏功能测试
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold } from '@editor-clone/basic-styles';
import { Heading } from '@editor-clone/heading';
import { BlockQuote } from '@editor-clone/block-quote';
import { model } from '@editor-clone/engine';
import {
	BlockToolbar,
	BlockToolbarEditing,
	BlockToolbarUI,
	DuplicateBlockCommand,
	CopyBlockLinkCommand,
	blockToolbarCommandNames,
	createBlockLinkId,
	formatBlockLink,
	normalizeBlockLinkId,
	readBlockToolbarConfig,
	normalizeOffset,
	BLOCK_TOOLBAR_PLUGIN,
	BLOCK_TOOLBAR_EDITING_PLUGIN,
	BLOCK_TOOLBAR_UI_PLUGIN,
	BLOCK_TOOLBAR_ATTRIBUTE,
	BLOCK_TOOLBAR_CLASS,
	BLOCK_TOOLBAR_DUPLICATE_COMMAND,
	BLOCK_TOOLBAR_COPY_LINK_COMMAND,
	BLOCK_LINK_ID_ATTRIBUTE,
	BLOCK_LINK_ID_PREFIX,
	DEFAULT_BLOCK_TOOLBAR_TYPES,
	FOCUS_BLOCK_TOOLBAR_KEYSTROKE,
} from '@editor-clone/block-toolbar';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [
			Paragraph, Bold, Heading, BlockQuote, BlockToolbar,
		],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('BlockToolbar: 功能测试', () => {

	// === 1. 插件名称常量 ===
	it('插件名称常量正确导出', () => {
		expect(BLOCK_TOOLBAR_PLUGIN).toBe('BlockToolbar');
		expect(BLOCK_TOOLBAR_EDITING_PLUGIN).toBe('BlockToolbarEditing');
		expect(BLOCK_TOOLBAR_UI_PLUGIN).toBe('BlockToolbarUI');
	});

	// === 2. DOM 属性和类名常量 ===
	it('DOM 属性和类名常量正确', () => {
		expect(BLOCK_TOOLBAR_ATTRIBUTE).toBe('data-editor-clone-block-toolbar');
		expect(BLOCK_TOOLBAR_CLASS).toBe('ck-block-toolbar');
	});

	// === 3. 命令名称常量 ===
	it('工具栏命令名称常量正确', () => {
		expect(BLOCK_TOOLBAR_DUPLICATE_COMMAND).toBe('blockToolbarDuplicate');
		expect(BLOCK_TOOLBAR_COPY_LINK_COMMAND).toBe('blockToolbarCopyLink');
		expect(blockToolbarCommandNames).toContain(BLOCK_TOOLBAR_DUPLICATE_COMMAND);
		expect(blockToolbarCommandNames).toContain(BLOCK_TOOLBAR_COPY_LINK_COMMAND);
	});

	// === 4. 快捷键常量 ===
	it('焦点快捷键为 Alt+F9', () => {
		expect(FOCUS_BLOCK_TOOLBAR_KEYSTROKE).toBe('Alt+F9');
	});

	// === 5. DEFAULT_BLOCK_TOOLBAR_TYPES 包含基本类型 ===
	it('默认块类型包含 paragraph 和 heading', () => {
		const models = DEFAULT_BLOCK_TOOLBAR_TYPES.map(t => t.model);
		expect(models).toContain('paragraph');
		expect(models).toContain('heading2');
		expect(models).toContain('heading3');
	});

	// === 6. createBlockLinkId 生成带前缀的 ID ===
	it('createBlockLinkId 生成以 editor-block- 开头的 ID', () => {
		const id = createBlockLinkId();
		expect(id.startsWith(BLOCK_LINK_ID_PREFIX)).toBe(true);
		expect(id.length).toBeGreaterThan(BLOCK_LINK_ID_PREFIX.length);
	});

	// === 7. normalizeBlockLinkId 正常化 ===
	it('normalizeBlockLinkId 处理带 # 前缀的 ID', () => {
		const id = createBlockLinkId();
		const withHash = `#${id}`;
		const normalized = normalizeBlockLinkId(withHash);
		expect(normalized).toBe(id);
	});

	// === 8. normalizeBlockLinkId 拒绝无效 ID ===
	it('normalizeBlockLinkId 拒绝无效输入', () => {
		expect(normalizeBlockLinkId(null)).toBeNull();
		expect(normalizeBlockLinkId('')).toBeNull();
		expect(normalizeBlockLinkId('invalid-no-prefix')).toBeNull();
		expect(normalizeBlockLinkId(123)).toBeNull();
	});

	// === 9. formatBlockLink 生成 hash 链接 ===
	it('formatBlockLink 无 baseUrl 返回 hash', () => {
		const id = 'editor-block-abc123';
		const link = formatBlockLink(id);
		expect(link).toBe('#editor-block-abc123');
	});

	// === 10. formatBlockLink 带 baseUrl ===
	it('formatBlockLink 带 baseUrl 生成完整 URL', () => {
		const id = 'editor-block-abc123';
		const link = formatBlockLink(id, 'https://example.com/doc');
		expect(link).toContain('example.com');
		expect(link).toContain('editor-block-abc123');
	});

	// === 11. readBlockToolbarConfig 处理 false ===
	it('readBlockToolbarConfig(false) 返回 false', () => {
		expect(readBlockToolbarConfig(false)).toBe(false);
	});

	// === 12. readBlockToolbarConfig 处理对象 ===
	it('readBlockToolbarConfig 返回配置对象', () => {
		const config = readBlockToolbarConfig({ enabled: true, offset: 16 });
		expect(config).not.toBe(false);
		if (config !== false) {
			expect(config.offset).toBe(16);
		}
	});

	// === 13. normalizeOffset 处理各种输入 ===
	it('normalizeOffset 非法值回退为 8', () => {
		expect(normalizeOffset(8)).toBe(8);
		expect(normalizeOffset(0)).toBe(0);
		expect(normalizeOffset(-1)).toBe(8); // 负值回退
		expect(normalizeOffset(NaN)).toBe(8);
		expect(normalizeOffset(undefined)).toBe(8);
		expect(normalizeOffset('abc')).toBe(8);
	});

	// === 14. 插件成功注册并注册命令 ===
	it('BlockToolbar 插件正确注册命令', async () => {
		const editor = await TestEditor.create();
		expect(editor.plugins.has(BlockToolbar)).toBe(true);
		expect(editor.plugins.has(BlockToolbarEditing)).toBe(true);

		// 命令注册
		expect(editor.commands.get(BLOCK_TOOLBAR_DUPLICATE_COMMAND)).toBeTruthy();
		expect(editor.commands.get(BLOCK_TOOLBAR_COPY_LINK_COMMAND)).toBeTruthy();

		await editor.destroy();
	});

	// === 15. blockLinkId schema 属性注册 ===
	it('blockLinkId 属性在 schema 上注册', async () => {
		const editor = await TestEditor.create();
		// $block 应该允许 blockLinkId 属性
		expect(editor.model.schema.checkAttribute('paragraph', BLOCK_LINK_ID_ATTRIBUTE)).toBe(true);
		await editor.destroy();
	});
});
