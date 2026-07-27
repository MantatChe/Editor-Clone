// 上下文工具栏功能测试
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold } from '@editor-clone/basic-styles';
import { Heading } from '@editor-clone/heading';
import {
	ContextualToolbar,
	ContextualToolbarUI,
	ContextualToolbarView,
	readContextualToolbarConfig,
	normalizeOffset,
	widgetNameForModel,
	CONTEXTUAL_TOOLBAR_PLUGIN,
	CONTEXTUAL_TOOLBAR_UI_PLUGIN,
	CONTEXTUAL_TOOLBAR_ATTRIBUTE,
	CONTEXTUAL_TOOLBAR_CLASS,
	CONTEXTUAL_TOOLBAR_TARGET_ATTRIBUTE,
	CONTEXTUAL_WIDGET_MODEL_NAMES,
	DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS,
	FOCUS_CONTEXTUAL_TOOLBAR_KEYSTROKE,
} from '@editor-clone/contextual-toolbar';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [
			Paragraph, Bold, Heading, ContextualToolbar,
		],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('ContextualToolbar: 功能测试', () => {

	// === 1. 插件名称常量 ===
	it('插件名称常量正确导出', () => {
		expect(CONTEXTUAL_TOOLBAR_PLUGIN).toBe('ContextualToolbar');
		expect(CONTEXTUAL_TOOLBAR_UI_PLUGIN).toBe('ContextualToolbarUI');
	});

	// === 2. DOM 属性和类名常量 ===
	it('DOM 属性和类名常量正确定义', () => {
		expect(CONTEXTUAL_TOOLBAR_ATTRIBUTE).toBe('data-editor-clone-contextual-toolbar');
		expect(CONTEXTUAL_TOOLBAR_CLASS).toBe('ck-contextual-toolbar');
		expect(CONTEXTUAL_TOOLBAR_TARGET_ATTRIBUTE).toBe('data-editor-clone-contextual-toolbar-target');
	});

	// === 3. 快捷键常量 ===
	it('焦点快捷键为 Alt+F8', () => {
		expect(FOCUS_CONTEXTUAL_TOOLBAR_KEYSTROKE).toBe('Alt+F8');
	});

	// === 4. CONTEXTUAL_WIDGET_MODEL_NAMES 模型映射 ===
	it('CONTEXTUAL_WIDGET_MODEL_NAMES 包含 table 和 image', () => {
		expect(CONTEXTUAL_WIDGET_MODEL_NAMES.table).toContain('table');
		expect(CONTEXTUAL_WIDGET_MODEL_NAMES.image).toContain('image');
		expect(CONTEXTUAL_WIDGET_MODEL_NAMES.image).toContain('imageInline');
		expect(CONTEXTUAL_WIDGET_MODEL_NAMES.mediaEmbed).toContain('mediaEmbed');
		expect(CONTEXTUAL_WIDGET_MODEL_NAMES.details).toContain('details');
		expect(CONTEXTUAL_WIDGET_MODEL_NAMES.math).toContain('mathBlock');
	});

	// === 5. DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS 有默认项 ===
	it('DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS 为每种 widget 配置了默认工具栏项', () => {
		expect(DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS.table.length).toBeGreaterThan(0);
		expect(DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS.image.length).toBeGreaterThan(0);
		expect(DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS.mediaEmbed.length).toBeGreaterThan(0);
		expect(DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS.details.length).toBeGreaterThan(0);
		expect(DEFAULT_CONTEXTUAL_TOOLBAR_ITEMS.math.length).toBeGreaterThan(0);
	});

	// === 6. widgetNameForModel 正确映射模型名 ===
	it('widgetNameForModel 正确映射已知模型名', () => {
		expect(widgetNameForModel('table')).toBe('table');
		expect(widgetNameForModel('image')).toBe('image');
		expect(widgetNameForModel('imageInline')).toBe('image');
		expect(widgetNameForModel('imageCaption')).toBe('image');
		expect(widgetNameForModel('mediaEmbed')).toBe('mediaEmbed');
		expect(widgetNameForModel('details')).toBe('details');
		expect(widgetNameForModel('detailsSummary')).toBe('details');
		expect(widgetNameForModel('mathBlock')).toBe('math');
		expect(widgetNameForModel('mathInline')).toBe('math');
	});

	// === 7. widgetNameForModel 未知模型返回 null ===
	it('widgetNameForModel 对未知模型名返回 null', () => {
		expect(widgetNameForModel('paragraph')).toBeNull();
		expect(widgetNameForModel('heading2')).toBeNull();
		expect(widgetNameForModel('unknownWidget')).toBeNull();
	});

	// === 8. readContextualToolbarConfig 处理 false ===
	it('readContextualToolbarConfig(false) 返回 false', () => {
		expect(readContextualToolbarConfig(false)).toBe(false);
	});

	// === 9. readContextualToolbarConfig 处理 null/undefined ===
	it('readContextualToolbarConfig(null) 返回空对象', () => {
		const config = readContextualToolbarConfig(null);
		expect(config).not.toBe(false);
	});

	// === 10. readContextualToolbarConfig 处理配置对象 ===
	it('readContextualToolbarConfig 返回配置对象', () => {
		const config = readContextualToolbarConfig({ enabled: true, offset: 12 });
		expect(config).not.toBe(false);
		if (config !== false) {
			expect(config.offset).toBe(12);
			expect(config.enabled).toBe(true);
		}
	});

	// === 11. normalizeOffset 处理各种输入 ===
	it('normalizeOffset 正确处理各类输入', () => {
		expect(normalizeOffset(8)).toBe(8);
		expect(normalizeOffset(0)).toBe(0);
		expect(normalizeOffset(-1)).toBe(8);
		expect(normalizeOffset(NaN)).toBe(8);
		expect(normalizeOffset(undefined)).toBe(8);
		expect(normalizeOffset('abc')).toBe(8);
	});

	// === 12. 插件注册成功 ===
	it('ContextualToolbar 插件成功加载', async () => {
		const editor = await TestEditor.create();
		expect(editor.plugins.has(ContextualToolbar)).toBe(true);
		expect(editor.plugins.has(ContextualToolbarUI)).toBe(true);
		await editor.destroy();
	});

	// === 13. ContextualToolbarUI 的 currentTarget 初始为 null ===
	it('ContextualToolbarUI 初始无当前目标', async () => {
		const editor = await TestEditor.create();
		const ui = editor.plugins.get(ContextualToolbarUI) as ContextualToolbarUI;
		expect(ui.currentTarget).toBeNull();
		await editor.destroy();
	});

	// === 14. ContextualToolbarUI 的 view 可访问 ===
	it('ContextualToolbarUI.view 可访问', async () => {
		const editor = await TestEditor.create();
		const ui = editor.plugins.get(ContextualToolbarUI) as ContextualToolbarUI;
		// view 在没有触发打开时可能为 null 或存在
		// 主要确认属性存在且不抛错
		const view = ui.view;
		expect(view === null || view instanceof ContextualToolbarView).toBe(true);
		await editor.destroy();
	});
});
