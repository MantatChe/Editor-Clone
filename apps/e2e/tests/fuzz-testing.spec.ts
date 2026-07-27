// SPDX-License-Identifier: MIT
// Fuzz测试 -- 随机操作序列模拟百万用户的不可预测行为
// 策略: 随机文档 x 随机选区 x 随机命令 x 随机参数, 验证不变量

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	flushEditorCommands,
} from './helpers/classic-editor.js';

// ========== 随机内容生成器 ==========

const LOREM = [
	'Lorem ipsum dolor sit amet',
	'consectetur adipiscing elit',
	'sed do eiusmod tempor',
	'incididunt ut labore',
	'et dolore magna aliqua',
	'Ut enim ad minim veniam',
	'quis nostrud exercitation',
	'ullamco laboris nisi',
	'Duis aute irure dolor',
	'in reprehenderit',
];

const CJK = [
	'你好世界',
	'富文本编辑器',
	'跨功能测试',
	'性能优化',
	'协同编辑',
	'格式化操作',
	'表格列表链接',
	'撤销重做',
];

function pick<T>(arr: T[]): T {
	return arr[Math.floor(Math.random() * arr.length)]!;
}

function randInt(min: number, max: number): number {
	return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomText(): string {
	return Math.random() > 0.3 ? pick(LOREM) : pick(CJK);
}

function randomColor(): string {
	const colors = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#333333', '#999999'];
	return pick(colors);
}

// 随机生成复杂HTML文档
function randomDocument(): string {
	const blocks: string[] = [];
	const blockCount = randInt(3, 12);

	for (let i = 0; i < blockCount; i++) {
		const blockType = randInt(0, 8);
		const text = randomText();

		switch (blockType) {
			case 0: // plain paragraph
				blocks.push(`<p>${text}</p>`);
				break;
			case 1: // heading
				blocks.push(`<h${randInt(1, 3)}>${text}</h${randInt(1, 3)}>`);
				break;
			case 2: // bold text
				blocks.push(`<p><strong>${text}</strong></p>`);
				break;
			case 3: // italic text
				blocks.push(`<p><em>${text}</em></p>`);
				break;
			case 4: // bold + italic
				blocks.push(`<p><strong><em>${text}</em></strong></p>`);
				break;
			case 5: // link
				blocks.push(`<p><a href="https://example.com/${i}">${text}</a></p>`);
				break;
			case 6: // list
				blocks.push(`<ul><li>${text}</li><li>${randomText()}</li></ul>`);
				break;
			case 7: // table
				blocks.push(`<table><tbody><tr><td>${text}</td><td>${randomText()}</td></tr></tbody></table>`);
				break;
			case 8: // blockquote
				blocks.push(`<blockquote><p>${text}</p></blockquote>`);
				break;
		}
	}
	return blocks.join('');
}

// 可执行的格式命令列表
const TOGGLE_COMMANDS = ['bold', 'italic', 'underline', 'strikethrough', 'subscript', 'superscript'];
const VALUE_COMMANDS = [
	{ cmd: 'fontColor', values: ['#ff0000', '#0000ff', '#00ff00', '#000000'] },
	{ cmd: 'fontBackgroundColor', values: ['#ffff00', '#ff9900', '#ccffcc', '#ffcccc'] },
	{ cmd: 'heading', values: [{ value: 'paragraph' }, { value: 'heading1' }, { value: 'heading2' }, { value: 'heading3' }] },
	{ cmd: 'alignment', values: [{ value: 'left' }, { value: 'center' }, { value: 'right' }] },
];

// ========== 核心Fuzz循环 ==========

test.describe('Fuzz: 随机操作序列', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	// 单轮fuzz: 加载随机文档 -> 执行N个随机操作 -> 验证不变量
	async function fuzzRound(page: import('@playwright/test').Page, ops: number) {
		const doc = randomDocument();
		await setData(page, doc);

		for (let i = 0; i < ops; i++) {
			const action = randInt(0, 6);

			await page.evaluate(({ act, toggleCmds, valueCmds, color }) => {
				const ed = (window as any).editor;
				if (!ed) return;

				try {
					// 随机选区
					const root = ed.model.getRoot('main');
					if (!root || root.childCount === 0) return;

					const selectRandom = () => {
						ed.model.change((w: any) => {
							const childCount = root.childCount;
							if (childCount === 0) return;
							const blockIdx = Math.floor(Math.random() * childCount);
							const block = root.getChild(blockIdx);
							if (!block) return;
							// 50%全选block, 50%选部分
							if (Math.random() > 0.5) {
								w.setSelection(w.createRangeIn(block));
							} else {
								w.setSelection(w.createRangeIn(root));
							}
						});
					};

					selectRandom();

					switch (act) {
						case 0: // toggle format
						case 1: {
							const cmd = toggleCmds[Math.floor(Math.random() * toggleCmds.length)];
							ed.execute(cmd);
							break;
						}
						case 2: { // font color
							ed.execute('fontColor', { value: color });
							break;
						}
						case 3: { // font background
							ed.execute('fontBackgroundColor', { value: color });
							break;
						}
						case 4: { // heading change
							const headings = ['paragraph', 'heading1', 'heading2', 'heading3'];
							ed.execute('heading', { value: headings[Math.floor(Math.random() * headings.length)] });
							break;
						}
						case 5: { // undo
							ed.execute('undo');
							break;
						}
						case 6: { // redo
							ed.execute('redo');
							break;
						}
					}
					ed.editing.forceRender();
				} catch (e) {
					// 某些命令在特定状态下可能抛错(如undo栈为空), 这是可以接受的
				}
			}, {
				act: action,
				toggleCmds: TOGGLE_COMMANDS,
				valueCmds: VALUE_COMMANDS,
				color: randomColor(),
			});
		}

		await flushEditorCommands(page);

		// === 不变量验证 ===

		// 1. getData不崩溃, 返回有效字符串
		const html = await getData(page);
		expect(typeof html).toBe('string');
		expect(html.length).toBeGreaterThan(0);

		// 2. setData(getData()) 往返不崩溃
		await setData(page, html);
		const roundTrip = await getData(page);
		expect(typeof roundTrip).toBe('string');
		expect(roundTrip.length).toBeGreaterThan(0);

		// 3. 编辑器仍然可交互 -- insertText不崩溃
		try {
			await page.evaluate(() => {
				const ed = (window as any).editor;
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					if (root.childCount > 0) {
						const block = root.getChild(root.childCount - 1);
						w.setSelection(w.createPositionAt(block, 'end'));
					}
				});
			});
			await page.keyboard.insertText('Z');
			await flushEditorCommands(page);
		} catch {
			// insertText在某些极端状态下可能失败，但不应崩溃
		}
		const afterInteract = await getData(page);
		expect(typeof afterInteract).toBe('string');

		return html;
	}

	// 50轮 x 10操作 = 500个随机操作
	test('50轮 x 10操作/轮 -- 基础fuzz', async ({ page }) => {
		for (let round = 0; round < 50; round++) {
			await fuzzRound(page, 10);
		}
	});

	// 20轮 x 30操作 = 600个随机操作, 更深的操作链
	test('20轮 x 30操作/轮 -- 深度fuzz', async ({ page }) => {
		for (let round = 0; round < 20; round++) {
			await fuzzRound(page, 30);
		}
	});

	// 10轮 x 50操作 = 500个随机操作, 极深操作链
	test('10轮 x 50操作/轮 -- 极深fuzz', async ({ page }) => {
		for (let round = 0; round < 10; round++) {
			await fuzzRound(page, 50);
		}
	});
});

// ========== Fuzz: 纯格式风暴 ==========

test.describe('Fuzz: 格式风暴', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	// 在同一文档上疯狂切换格式
	test('单段落 x 200次随机格式切换', async ({ page }) => {
		await setData(page, '<p>The quick brown fox jumps over the lazy dog</p>');

		await page.evaluate((cmds) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 200; i++) {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					const block = root.getChild(0);
					if (!block) return;
					w.setSelection(w.createRangeIn(block));
				});
				const cmd = cmds[Math.floor(Math.random() * cmds.length)];
				try { ed.execute(cmd); } catch {}
			}
			ed.editing.forceRender();
		}, TOGGLE_COMMANDS);

		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('quick brown fox');
	});

	// 多段落格式风暴
	test('10段落 x 100次随机格式+选区', async ({ page }) => {
		const paras = Array.from({ length: 10 }, (_, i) => `<p>Paragraph ${i}: ${randomText()}</p>`).join('');
		await setData(page, paras);

		await page.evaluate(({ cmds, colors }) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 100; i++) {
				const root = ed.model.getRoot('main');
				const blockIdx = Math.floor(Math.random() * root.childCount);
				ed.model.change((w: any) => {
					const block = root.getChild(blockIdx);
					if (block) w.setSelection(w.createRangeIn(block));
				});
				const r = Math.random();
				try {
					if (r < 0.6) {
						ed.execute(cmds[Math.floor(Math.random() * cmds.length)]);
					} else if (r < 0.8) {
						ed.execute('fontColor', { value: colors[Math.floor(Math.random() * colors.length)] });
					} else {
						ed.execute('fontBackgroundColor', { value: colors[Math.floor(Math.random() * colors.length)] });
					}
				} catch {}
			}
			ed.editing.forceRender();
		}, { cmds: TOGGLE_COMMANDS, colors: ['#ff0000', '#00ff00', '#0000ff', '#ffff00'] });

		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Paragraph 0');
		expect(html).toContain('Paragraph 9');

		// 往返验证
		await setData(page, html);
		const rt = await getData(page);
		expect(rt.length).toBeGreaterThan(0);
	});
});

// ========== Fuzz: Undo/Redo风暴 ==========

test.describe('Fuzz: Undo/Redo风暴', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('50次操作后随机undo/redo 100次不崩溃', async ({ page }) => {
		await setData(page, '<p>Undo redo stress test content here</p><p>Second paragraph for more context</p>');

		// 先做50次随机操作建立undo栈
		await page.evaluate((cmds) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 50; i++) {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					const block = root.getChild(Math.floor(Math.random() * root.childCount));
					if (block) w.setSelection(w.createRangeIn(block));
				});
				try { ed.execute(cmds[Math.floor(Math.random() * cmds.length)]); } catch {}
			}
			ed.editing.forceRender();
		}, TOGGLE_COMMANDS);

		// 然后随机undo/redo 100次
		await page.evaluate(() => {
			const ed = (window as any).editor;
			for (let i = 0; i < 100; i++) {
				try {
					if (Math.random() > 0.5) {
						ed.execute('undo');
					} else {
						ed.execute('redo');
					}
				} catch {}
			}
			ed.editing.forceRender();
		});

		await flushEditorCommands(page);
		const html = await getData(page);
		expect(typeof html).toBe('string');
		expect(html.length).toBeGreaterThan(0);
	});

	test('交替: 操作->undo->操作->undo 循环50次', async ({ page }) => {
		await setData(page, '<p>Interleaved undo test</p>');

		await page.evaluate((cmds) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 50; i++) {
				// 操作
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					const block = root.getChild(0);
					if (block) w.setSelection(w.createRangeIn(block));
				});
				try { ed.execute(cmds[Math.floor(Math.random() * cmds.length)]); } catch {}
				// undo
				try { ed.execute('undo'); } catch {}
			}
			ed.editing.forceRender();
		}, TOGGLE_COMMANDS);

		await flushEditorCommands(page);
		const html = await getData(page);
		// 文本应该还在(所有操作都被undo了)
		expect(html).toContain('Interleaved undo test');
	});
});

// ========== Fuzz: 混合内容类型风暴 ==========

test.describe('Fuzz: 混合内容操作', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('表格+列表+段落文档 x 100次随机全功能操作', async ({ page }) => {
		await setData(page, `
			<h1>Document Title</h1>
			<p>Introduction <strong>with bold</strong> and <em>italic</em> and <a href="https://x.com">link</a>.</p>
			<table><tbody>
				<tr><td>A1</td><td><strong>B1</strong></td></tr>
				<tr><td><em>A2</em></td><td>B2</td></tr>
			</tbody></table>
			<ul>
				<li><strong>Bold item</strong></li>
				<li><em>Italic item</em></li>
				<li><u>Underlined item</u></li>
			</ul>
			<blockquote><p>A <s>struck</s> quote</p></blockquote>
			<p>Conclusion: <sub>sub</sub> and <sup>sup</sup></p>
		`);

		await page.evaluate(({ toggleCmds, colors, headings }) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 100; i++) {
				const root = ed.model.getRoot('main');
				if (!root || root.childCount === 0) continue;

				// 随机选区: 单block或跨block
				ed.model.change((w: any) => {
					if (Math.random() > 0.3) {
						const idx = Math.floor(Math.random() * root.childCount);
						const block = root.getChild(idx);
						if (block) w.setSelection(w.createRangeIn(block));
					} else {
						w.setSelection(w.createRangeIn(root));
					}
				});

				const r = Math.random();
				try {
					if (r < 0.4) {
						ed.execute(toggleCmds[Math.floor(Math.random() * toggleCmds.length)]);
					} else if (r < 0.55) {
						ed.execute('fontColor', { value: colors[Math.floor(Math.random() * colors.length)] });
					} else if (r < 0.7) {
						ed.execute('fontBackgroundColor', { value: colors[Math.floor(Math.random() * colors.length)] });
					} else if (r < 0.8) {
						ed.execute('heading', headings[Math.floor(Math.random() * headings.length)]);
					} else if (r < 0.9) {
						ed.execute('undo');
					} else {
						ed.execute('redo');
					}
				} catch {}
			}
			ed.editing.forceRender();
		}, {
			toggleCmds: TOGGLE_COMMANDS,
			colors: ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#000000'],
			headings: [{ value: 'paragraph' }, { value: 'heading1' }, { value: 'heading2' }],
		});

		await flushEditorCommands(page);

		// 不变量
		const html = await getData(page);
		expect(typeof html).toBe('string');
		expect(html.length).toBeGreaterThan(0);

		// 往返
		await setData(page, html);
		const rt = await getData(page);
		expect(rt.length).toBeGreaterThan(0);

		// 仍然可交互
		try {
			await page.keyboard.insertText('Z');
			await flushEditorCommands(page);
		} catch {}
		const afterInteract = await getData(page);
		expect(typeof afterInteract).toBe('string');
	});

	test('setData/getData快速往返50次不崩溃', async ({ page }) => {
		for (let i = 0; i < 50; i++) {
			const doc = randomDocument();
			await setData(page, doc);
			const html = await getData(page);
			expect(typeof html).toBe('string');
			expect(html.length).toBeGreaterThan(0);

			// 用getData结果再setData
			await setData(page, html);
			const rt = await getData(page);
			expect(rt.length).toBeGreaterThan(0);
		}
	});
});

// ========== Fuzz: 极端输入 ==========

test.describe('Fuzz: 极端输入', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('空段落 x 100个 + 随机格式操作', async ({ page }) => {
		const emptyParas = Array.from({ length: 100 }, () => '<p>&nbsp;</p>').join('');
		await setData(page, emptyParas);

		await page.evaluate((cmds) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 30; i++) {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					w.setSelection(w.createRangeIn(root));
				});
				try { ed.execute(cmds[Math.floor(Math.random() * cmds.length)]); } catch {}
			}
			ed.editing.forceRender();
		}, TOGGLE_COMMANDS);

		await flushEditorCommands(page);
		const html = await getData(page);
		expect(typeof html).toBe('string');
	});

	test('特殊字符轰炸 + 格式操作', async ({ page }) => {
		const special = '<p>&lt;&gt;&amp;&quot;&#39; \u00A0\u200B\u200C\u200D\uFEFF</p>';
		await setData(page, special);

		await page.evaluate((cmds) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 20; i++) {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					const block = root.getChild(0);
					if (block) w.setSelection(w.createRangeIn(block));
				});
				try { ed.execute(cmds[Math.floor(Math.random() * cmds.length)]); } catch {}
			}
			ed.editing.forceRender();
		}, TOGGLE_COMMANDS);

		await flushEditorCommands(page);
		const html = await getData(page);
		expect(typeof html).toBe('string');
		expect(html.length).toBeGreaterThan(0);
	});

	test('超长文本段落 + 随机格式操作', async ({ page }) => {
		const longText = 'A'.repeat(10000);
		await setData(page, `<p>${longText}</p>`);

		await page.evaluate((cmds) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 20; i++) {
				ed.model.change((w: any) => {
					const root = ed.model.getRoot('main');
					const block = root.getChild(0);
					if (block) {
						// 随机部分选区
						const len = block.maxOffset || 10000;
						const start = Math.floor(Math.random() * len);
						const end = Math.min(start + Math.floor(Math.random() * 100) + 1, len);
						const s = w.createPositionAt(block, start);
						const e = w.createPositionAt(block, end);
						w.setSelection(w.createRange(s, e));
					}
				});
				try { ed.execute(cmds[Math.floor(Math.random() * cmds.length)]); } catch {}
			}
			ed.editing.forceRender();
		}, TOGGLE_COMMANDS);

		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html.length).toBeGreaterThan(5000);
	});

	test('Emoji + CJK混合文档 + 格式风暴', async ({ page }) => {
		await setData(page, `
			<p>Hello 你好 こんにちは 안녕하세요</p>
			<p>Emoji test: text here</p>
			<p>Mixed: alpha 数字123 and symbols</p>
		`);

		await page.evaluate((cmds) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 50; i++) {
				const root = ed.model.getRoot('main');
				const idx = Math.floor(Math.random() * root.childCount);
				ed.model.change((w: any) => {
					const block = root.getChild(idx);
					if (block) w.setSelection(w.createRangeIn(block));
				});
				try { ed.execute(cmds[Math.floor(Math.random() * cmds.length)]); } catch {}
			}
			ed.editing.forceRender();
		}, TOGGLE_COMMANDS);

		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('你好');
		expect(html).toContain('alpha');
	});
});
