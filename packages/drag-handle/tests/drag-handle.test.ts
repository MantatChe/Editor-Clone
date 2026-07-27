// 拖拽手柄功能测试
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold } from '@editor-clone/basic-styles';
import { Heading } from '@editor-clone/heading';
import { BlockQuote } from '@editor-clone/block-quote';
import { model } from '@editor-clone/engine';
import {
	DragHandle,
	DragHandleEditing,
	readDragHandleConfig,
	rootBlockModelNames,
	DRAG_HANDLE_PLUGIN,
	DRAG_HANDLE_EDITING_PLUGIN,
	DRAG_HANDLE_ATTRIBUTE,
	DRAG_HANDLE_CLASS,
	DRAG_HANDLE_DRAGGING_ATTRIBUTE,
	DRAG_HANDLE_DROP_BEFORE_ATTRIBUTE,
	DRAG_HANDLE_DROP_AFTER_ATTRIBUTE,
	DEFAULT_HANDLE_GUTTER_PX,
	DEFAULT_HANDLE_INSIDE_PX,
	DEFAULT_HANDLE_VERTICAL_TOLERANCE_PX,
	DEFAULT_DRAG_START_THRESHOLD_PX,
} from '../src/index.js';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [
			Paragraph, Bold, Heading, BlockQuote, DragHandle,
		],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

describe('DragHandle: 功能测试', () => {

	// === 1. 插件名称常量 ===
	it('插件名称常量正确导出', () => {
		expect(DRAG_HANDLE_PLUGIN).toBe('DragHandle');
		expect(DRAG_HANDLE_EDITING_PLUGIN).toBe('DragHandleEditing');
	});

	// === 2. data 属性常量 ===
	it('DOM 属性常量正确定义', () => {
		expect(DRAG_HANDLE_ATTRIBUTE).toBe('data-editor-clone-block-handle');
		expect(DRAG_HANDLE_CLASS).toBe('editor-block-handle');
		expect(DRAG_HANDLE_DRAGGING_ATTRIBUTE).toBe('data-editor-clone-block-dragging');
		expect(DRAG_HANDLE_DROP_BEFORE_ATTRIBUTE).toBe('data-editor-clone-block-drop-before');
		expect(DRAG_HANDLE_DROP_AFTER_ATTRIBUTE).toBe('data-editor-clone-block-drop-after');
	});

	// === 3. 默认像素值常量 ===
	it('默认像素配置值合理', () => {
		expect(DEFAULT_HANDLE_GUTTER_PX).toBe(24);
		expect(DEFAULT_HANDLE_INSIDE_PX).toBe(6);
		expect(DEFAULT_HANDLE_VERTICAL_TOLERANCE_PX).toBe(6);
		expect(DEFAULT_DRAG_START_THRESHOLD_PX).toBe(5);
	});

	// === 4. readDragHandleConfig 处理 false ===
	it('readDragHandleConfig(false) 返回 false', () => {
		expect(readDragHandleConfig(false)).toBe(false);
	});

	// === 5. readDragHandleConfig 处理 enabled: false ===
	it('readDragHandleConfig({ enabled: false }) 返回 false', () => {
		expect(readDragHandleConfig({ enabled: false })).toBe(false);
	});

	// === 6. readDragHandleConfig 使用默认值 ===
	it('readDragHandleConfig({}) 返回默认配置', () => {
		const config = readDragHandleConfig({});
		expect(config).not.toBe(false);
		if (config !== false) {
			expect(config.enabled).toBe(true);
			expect(config.gutterPx).toBe(DEFAULT_HANDLE_GUTTER_PX);
			expect(config.insidePx).toBe(DEFAULT_HANDLE_INSIDE_PX);
			expect(config.verticalTolerancePx).toBe(DEFAULT_HANDLE_VERTICAL_TOLERANCE_PX);
		}
	});

	// === 7. readDragHandleConfig 自定义值 ===
	it('readDragHandleConfig 接受自定义像素值', () => {
		const config = readDragHandleConfig({ gutterPx: 32, insidePx: 10 });
		expect(config).not.toBe(false);
		if (config !== false) {
			expect(config.gutterPx).toBe(32);
			expect(config.insidePx).toBe(10);
		}
	});

	// === 8. readDragHandleConfig 非法值回退默认 ===
	it('readDragHandleConfig 非法像素值回退默认', () => {
		const config = readDragHandleConfig({ gutterPx: -5, insidePx: NaN });
		expect(config).not.toBe(false);
		if (config !== false) {
			expect(config.gutterPx).toBe(DEFAULT_HANDLE_GUTTER_PX);
			expect(config.insidePx).toBe(DEFAULT_HANDLE_INSIDE_PX);
		}
	});

	// === 9. rootBlockModelNames 能发现 block 类型 schema ===
	it('rootBlockModelNames 列出已注册的块元素名称', async () => {
		const editor = await TestEditor.create();
		const names = rootBlockModelNames(editor.model.schema);
		expect(names).toContain('paragraph');
		// heading 也应该是 block
		expect(names.some(n => n.startsWith('heading'))).toBe(true);
		// $开头的应该被排除
		expect(names.every(n => !n.startsWith('$'))).toBe(true);
		await editor.destroy();
	});

	// === 10. DragHandle 插件正确加载 ===
	it('DragHandle 插件成功注册', async () => {
		const editor = await TestEditor.create();
		expect(editor.plugins.has(DragHandle)).toBe(true);
		expect(editor.plugins.has(DragHandleEditing)).toBe(true);
		await editor.destroy();
	});

	// === 11. readDragHandleConfig 处理 null/undefined ===
	it('readDragHandleConfig(null) 返回默认配置', () => {
		const config = readDragHandleConfig(null);
		expect(config).not.toBe(false);
		if (config !== false) {
			expect(config.enabled).toBe(true);
		}
	});

	// === 12. readDragHandleConfig(undefined) 返回默认配置 ===
	it('readDragHandleConfig(undefined) 返回默认配置', () => {
		const config = readDragHandleConfig(undefined);
		expect(config).not.toBe(false);
	});
});
