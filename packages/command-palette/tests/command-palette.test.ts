// 命令面板功能测试
import { describe, it, expect } from 'vitest';
import { Editor, type EditorCreateConfig, type PluginConstructor } from '@editor-clone/core';
import { Paragraph } from '@editor-clone/paragraph';
import { Bold, Italic } from '@editor-clone/basic-styles';
import { Heading } from '@editor-clone/heading';
import { Undo } from '@editor-clone/undo';
import {
	CommandPalette,
	CommandPaletteRegistry,
	CommandPaletteUI,
	CommandPaletteView,
	filterCommandPaletteActions,
	humanizeCommandId,
	scoreCommandPaletteAction,
	readCommandPaletteConfig,
	BUILTIN_COMMAND_PALETTE_ACTIONS,
	COMMAND_PALETTE_PLUGIN,
	COMMAND_PALETTE_REGISTRY_PLUGIN,
	COMMAND_PALETTE_UI_PLUGIN,
	OPEN_COMMAND_PALETTE_KEYSTROKE,
	DEFAULT_COMMAND_PALETTE_MAX_RESULTS,
	COMMAND_PALETTE_DEFAULT_FEATURE_FLAGS,
} from '@editor-clone/command-palette';
import type { CommandPaletteActionDefinition, CommandPaletteResolvedAction } from '@editor-clone/command-palette';

class TestEditor extends Editor {
	static async create(
		config: EditorCreateConfig = {},
		plugins: ReadonlyArray<PluginConstructor> = [
			Paragraph, Bold, Italic, Heading, Undo, CommandPalette,
		],
	): Promise<TestEditor> {
		const editor = new TestEditor(config);
		await editor._bootstrap(plugins);
		return editor;
	}
}

// --- 辅助：构造一个 resolved action ---
function makeResolved(overrides: Partial<CommandPaletteResolvedAction> & { id: string; label: string }): CommandPaletteResolvedAction {
	return {
		group: 'Plugin',
		keywords: [],
		priority: 0,
		isEnabled: true,
		execute: () => {},
		...overrides,
	};
}

describe('CommandPalette: 功能测试', () => {

	// === 1. 插件名称常量 ===
	it('插件名称常量正确导出', () => {
		expect(COMMAND_PALETTE_PLUGIN).toBe('CommandPalette');
		expect(COMMAND_PALETTE_REGISTRY_PLUGIN).toBe('CommandPaletteRegistry');
		expect(COMMAND_PALETTE_UI_PLUGIN).toBe('CommandPaletteUI');
	});

	// === 2. Registry CRUD: 注册/查询/删除/清空 ===
	it('Registry add/getDefinitions/remove/clear 完整流程', async () => {
		const editor = await TestEditor.create();
		const registry = editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;

		const action: CommandPaletteActionDefinition = {
			id: 'test:hello',
			label: 'Hello World',
			group: 'Plugin',
		};
		registry.add(action);

		// 应能查到
		const defs = registry.getDefinitions();
		expect(defs.some(d => d.id === 'test:hello')).toBe(true);

		// 删除
		const removed = registry.remove('test:hello');
		expect(removed).toBe(true);
		expect(registry.getDefinitions().some(d => d.id === 'test:hello')).toBe(false);

		// 重新添加然后清空
		registry.add(action);
		registry.clear();
		expect(registry.getDefinitions().length).toBe(0);

		await editor.destroy();
	});

	// === 3. Registry resolveActions 解析内置动作 ===
	it('resolveActions 包含内置 bold 动作', async () => {
		const editor = await TestEditor.create();
		const registry = editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;

		const actions = registry.resolveActions();
		// 内置应该有 bold 对应的 command:bold
		const boldAction = actions.find(a => a.id === 'command:bold');
		expect(boldAction).toBeTruthy();
		expect(boldAction!.label).toBeTruthy();
		expect(boldAction!.group).toBeTruthy();

		await editor.destroy();
	});

	// === 4. Registry search 搜索功能 ===
	it('search 可按关键字搜索命令', async () => {
		const editor = await TestEditor.create();
		const registry = editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;

		// 搜索 "bold" 应该能找到
		const results = registry.search('bold');
		expect(results.length).toBeGreaterThan(0);
		expect(results[0]!.action.id).toBe('command:bold');

		// 搜索一个不存在的命令
		const noResults = registry.search('xyznonexistent999');
		expect(noResults.length).toBe(0);

		await editor.destroy();
	});

	// === 5. humanizeCommandId 将驼峰/点分命令名转为可读标签 ===
	it('humanizeCommandId 正确转换命令名', () => {
		expect(humanizeCommandId('boldText')).toBe('Bold Text');
		expect(humanizeCommandId('command:insertTable')).toBe('Insert Table');
		expect(humanizeCommandId('some.nested.command')).toBe('Some nested command');
		expect(humanizeCommandId('camelCase')).toBe('Camel Case');
	});

	// === 6. scoreCommandPaletteAction 精确匹配得分最高 ===
	it('scoreCommandPaletteAction 精确匹配 label 得分高于部分匹配', () => {
		const action = makeResolved({ id: 'cmd:bold', label: 'bold', group: 'Formatting' });
		const exactScore = scoreCommandPaletteAction(action, 'bold');
		const partialScore = scoreCommandPaletteAction(action, 'bol');
		expect(exactScore).toBeGreaterThan(partialScore);
	});

	// === 7. scoreCommandPaletteAction 完全不匹配返回 -Infinity ===
	it('scoreCommandPaletteAction 不匹配返回 -Infinity', () => {
		const action = makeResolved({ id: 'cmd:bold', label: 'Bold', group: 'Formatting' });
		const score = scoreCommandPaletteAction(action, 'zzzznowaythismatches');
		expect(score).toBe(Number.NEGATIVE_INFINITY);
	});

	// === 8. filterCommandPaletteActions 尊重 maxResults 限制 ===
	it('filterCommandPaletteActions 限制最大结果数', () => {
		const actions: CommandPaletteResolvedAction[] = [];
		for (let i = 0; i < 20; i++) {
			actions.push(makeResolved({ id: `cmd:test${i}`, label: `test${i}`, keywords: ['test'] }));
		}
		const results = filterCommandPaletteActions(actions, 'test', 5);
		expect(results.length).toBe(5);
	});

	// === 9. readCommandPaletteConfig 解析配置 ===
	it('readCommandPaletteConfig 处理 false / undefined / 对象', () => {
		expect(readCommandPaletteConfig(false)).toBe(false);
		const config = readCommandPaletteConfig({ enabled: true, maxResults: 5 });
		expect(config).not.toBe(false);
		if (config !== false) {
			expect(config.maxResults).toBe(5);
		}
		// undefined 返回空对象
		const empty = readCommandPaletteConfig(undefined);
		expect(empty).not.toBe(false);
	});

	// === 10. OPEN_COMMAND_PALETTE_KEYSTROKE 快捷键常量 ===
	it('默认快捷键为 Ctrl+K', () => {
		expect(OPEN_COMMAND_PALETTE_KEYSTROKE).toBe('Ctrl+K');
	});

	// === 11. 内置命令列表不为空 ===
	it('BUILTIN_COMMAND_PALETTE_ACTIONS 包含预定义命令', () => {
		expect(BUILTIN_COMMAND_PALETTE_ACTIONS.length).toBeGreaterThan(10);
		// 确认 bold/italic/undo 都存在
		const ids = BUILTIN_COMMAND_PALETTE_ACTIONS.map(a => a.id);
		expect(ids).toContain('command:bold');
		expect(ids).toContain('command:italic');
		expect(ids).toContain('command:undo');
	});

	// === 12. DEFAULT_COMMAND_PALETTE_MAX_RESULTS 默认值 ===
	it('默认最大结果数为 12', () => {
		expect(DEFAULT_COMMAND_PALETTE_MAX_RESULTS).toBe(12);
	});

	// === 13. COMMAND_PALETTE_DEFAULT_FEATURE_FLAGS 默认特性标志 ===
	it('默认特性标志包含所有类别', () => {
		expect(COMMAND_PALETTE_DEFAULT_FEATURE_FLAGS.formatting).toBe(true);
		expect(COMMAND_PALETTE_DEFAULT_FEATURE_FLAGS.blocks).toBe(true);
		expect(COMMAND_PALETTE_DEFAULT_FEATURE_FLAGS.history).toBe(true);
	});

	// === 14. Registry 自定义动作可被 resolveActions 解析 ===
	it('自定义注册动作出现在 resolveActions 结果中', async () => {
		const editor = await TestEditor.create();
		const registry = editor.plugins.get(CommandPaletteRegistry) as CommandPaletteRegistry;

		registry.add({
			id: 'custom:myAction',
			label: 'My Custom Action',
			group: 'Plugin',
			keywords: ['custom'],
		});

		const actions = registry.resolveActions();
		const found = actions.find(a => a.id === 'custom:myAction');
		expect(found).toBeTruthy();
		expect(found!.label).toBe('My Custom Action');

		await editor.destroy();
	});

	// === 15. filterCommandPaletteActions 空查询返回所有（受 maxResults 限制）===
	it('filterCommandPaletteActions 空查询返回所有可用动作', () => {
		const actions: CommandPaletteResolvedAction[] = [];
		for (let i = 0; i < 5; i++) {
			actions.push(makeResolved({ id: `cmd:a${i}`, label: `Action ${i}` }));
		}
		const results = filterCommandPaletteActions(actions, '', 50);
		expect(results.length).toBe(5);
	});
});
