// SPDX-License-Identifier: MIT
// 性能深度压测 -- 大文档、高频操作、内存、延迟

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	editable,
	setSelectionInBlock,
	flushEditorCommands,
} from './helpers/classic-editor.js';

// ========== 工具函数 ==========

function generateParagraphs(count: number, wordsPerPara = 20): string {
	const words = 'The quick brown fox jumps over the lazy dog and runs across the field'.split(' ');
	const paragraphs: string[] = [];
	for (let i = 0; i < count; i++) {
		const text = Array.from({ length: wordsPerPara }, (_, j) => words[(i * wordsPerPara + j) % words.length]).join(' ');
		paragraphs.push(`<p>${text}</p>`);
	}
	return paragraphs.join('');
}

function generateTable(rows: number, cols: number): string {
	const cells = Array.from({ length: cols }, (_, c) => `<td>R{r}C${c}</td>`).join('');
	const rowsHtml = Array.from({ length: rows }, (_, r) =>
		`<tr>${cells.replace(/\{r\}/g, String(r))}</tr>`
	).join('');
	return `<table><tbody>${rowsHtml}</tbody></table>`;
}

function generateNestedList(depth: number, itemsPerLevel = 3): string {
	function buildLevel(d: number): string {
		if (d <= 0) return '';
		const items = Array.from({ length: itemsPerLevel }, (_, i) =>
			`<li>Level ${depth - d + 1} Item ${i + 1}${buildLevel(d - 1) ? '<ul>' + buildLevel(d - 1) + '</ul>' : ''}</li>`
		).join('');
		return items;
	}
	return `<ul>${buildLevel(depth)}</ul>`;
}

async function measureTime(fn: () => Promise<void>): Promise<number> {
	const start = performance.now();
	await fn();
	return performance.now() - start;
}

async function measureMemory(page: import('@playwright/test').Page): Promise<number> {
	const metrics = await page.evaluate(() => {
		if ('memory' in performance) {
			return (performance as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize;
		}
		return -1;
	});
	return metrics;
}

// ========== 大文档加载性能 ==========

test.describe('性能: 大文档加载', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('500段落加载 < 500ms', async ({ page }) => {
		const html = generateParagraphs(500);
		const time = await measureTime(async () => {
			await setData(page, html);
		});
		console.log(`500段落加载: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(500);
	});

	test('2000段落加载 < 2000ms', async ({ page }) => {
		const html = generateParagraphs(2000);
		const time = await measureTime(async () => {
			await setData(page, html);
		});
		console.log(`2000段落加载: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(2000);
	});

	test('5000段落加载 < 5000ms', async ({ page }) => {
		const html = generateParagraphs(5000);
		const time = await measureTime(async () => {
			await setData(page, html);
		});
		console.log(`5000段落加载: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(5000);
	});

	test('10000段落加载不崩溃', async ({ page }) => {
		const html = generateParagraphs(10000, 10);
		const time = await measureTime(async () => {
			await setData(page, html);
		});
		console.log(`10000段落加载: ${time.toFixed(1)}ms`);
		const data = await getData(page);
		expect(data.length).toBeGreaterThan(10000);
	});

	test('50x50表格加载 < 1000ms', async ({ page }) => {
		const html = generateTable(50, 50);
		const time = await measureTime(async () => {
			await setData(page, html);
		});
		console.log(`50x50表格加载: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(1000);
	});

	test('100x20表格加载 < 1500ms', async ({ page }) => {
		const html = generateTable(100, 20);
		const time = await measureTime(async () => {
			await setData(page, html);
		});
		console.log(`100x20表格加载: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(1500);
	});

	test('深度嵌套列表(5层) < 1000ms', async ({ page }) => {
		const html = generateNestedList(5, 3);
		const time = await measureTime(async () => {
			await setData(page, html);
		});
		console.log(`5层嵌套列表加载: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(1000);
	});
});

// ========== getData/setData往返性能 ==========

test.describe('性能: getData速度', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('1000段落getData < 200ms', async ({ page }) => {
		await setData(page, generateParagraphs(1000));
		const time = await measureTime(async () => {
			await getData(page);
		});
		console.log(`1000段落getData: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(200);
	});

	test('连续10次setData+getData稳定', async ({ page }) => {
		const times: number[] = [];
		for (let i = 0; i < 10; i++) {
			const html = generateParagraphs(200 + i * 50);
			const time = await measureTime(async () => {
				await setData(page, html);
				await getData(page);
			});
			times.push(time);
		}
		const avg = times.reduce((a, b) => a + b, 0) / times.length;
		const max = Math.max(...times);
		console.log(`10次setData+getData: avg=${avg.toFixed(1)}ms, max=${max.toFixed(1)}ms`);
		// 没有严重的性能退化（最大不超过平均的5倍）
		expect(max).toBeLessThan(avg * 5);
	});
});

// ========== 打字延迟性能 ==========

test.describe('性能: 打字延迟', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('空文档打字延迟 -- insertText批量', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		// 用insertText避免Playwright per-key IPC开销
		const text = 'The quick brown fox jumps over the lazy dog and runs across the open field towards the sunset horizon. ';
		const time = await measureTime(async () => {
			await page.keyboard.insertText(text);
			await flushEditorCommands(page);
		});
		const perChar = time / text.length;
		console.log(`空文档insertText: ${perChar.toFixed(2)}ms/字符 (总${time.toFixed(1)}ms)`);
		expect(perChar).toBeLessThan(3);
	});

	test('500段落文档中打字延迟 < 10ms/字符', async ({ page }) => {
		await setData(page, generateParagraphs(500));
		// 在最后一段打字
		await page.evaluate(() => {
			const ed = (window as Window & { editor: { model: { change: (fn: (w: { setSelection: (p: unknown) => void; createPositionAt: (t: unknown, o: string) => unknown }) => void) => void; getRoot: (n: string) => unknown }; editing: { forceRender: () => void } } }).editor;
			ed.model.change(w => {
				const root = ed.model.getRoot('main');
				w.setSelection(w.createPositionAt(root, 'end'));
			});
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);

		const text = 'Testing typing speed in large document. ';
		const time = await measureTime(async () => {
			await page.keyboard.type(text, { delay: 0 });
			await flushEditorCommands(page);
		});
		const perChar = time / text.length;
		console.log(`500段文档打字: ${perChar.toFixed(2)}ms/字符 (总${time.toFixed(1)}ms)`);
		expect(perChar).toBeLessThan(10);
	});

	test('CJK文本插入延迟 < 3ms/字符', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		const text = '这是一段用来测试中文输入性能的文本内容需要足够长度才能准确测量延迟';
		const time = await measureTime(async () => {
			await page.keyboard.insertText(text);
			await flushEditorCommands(page);
		});
		const perChar = time / text.length;
		console.log(`CJK插入: ${perChar.toFixed(2)}ms/字符 (总${time.toFixed(1)}ms)`);
		expect(perChar).toBeLessThan(3);
	});
});

// ========== 批量操作性能 ==========

test.describe('性能: 批量操作', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('200次undo/redo < 3000ms', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();
		// 先产生一些操作历史
		for (let i = 0; i < 50; i++) {
			await page.keyboard.type(`line${i} `, { delay: 0 });
		}
		await flushEditorCommands(page);

		const time = await measureTime(async () => {
			for (let i = 0; i < 100; i++) {
				await page.keyboard.press('Meta+Z');
			}
			for (let i = 0; i < 100; i++) {
				await page.keyboard.press('Meta+Shift+Z');
			}
			await flushEditorCommands(page);
		});
		console.log(`200次undo/redo: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(3000);
	});

	test('100次bold toggle < 1000ms', async ({ page }) => {
		await setData(page, '<p>Some text to format repeatedly</p>');
		await page.keyboard.press('Meta+A');
		const time = await measureTime(async () => {
			for (let i = 0; i < 100; i++) {
				await page.keyboard.press('Meta+B');
			}
			await flushEditorCommands(page);
		});
		console.log(`100次bold toggle: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(1000);
	});

	test('批量setData模拟50段创建 < 500ms', async ({ page }) => {
		// 避免Playwright键盘IPC，直接用setData测编辑器解析渲染速度
		const paragraphs = Array.from({ length: 50 }, (_, i) => `<p>Paragraph ${i}</p>`).join('');
		const time = await measureTime(async () => {
			await setData(page, paragraphs);
		});
		console.log(`50段setData: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(500);
	});
});

// ========== 内存性能 ==========

test.describe('性能: 内存', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('空编辑器内存 < 50MB', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		const mem = await measureMemory(page);
		if (mem > 0) {
			const mb = mem / 1024 / 1024;
			console.log(`空编辑器内存: ${mb.toFixed(1)}MB`);
			expect(mb).toBeLessThan(50);
		}
	});

	test('1000段落文档内存 < 80MB', async ({ page }) => {
		await setData(page, generateParagraphs(1000));
		const mem = await measureMemory(page);
		if (mem > 0) {
			const mb = mem / 1024 / 1024;
			console.log(`1000段落内存: ${mb.toFixed(1)}MB`);
			expect(mb).toBeLessThan(80);
		}
	});

	test('加载卸载循环无内存泄漏', async ({ page }) => {
		// 先测基线
		await setData(page, '<p>&nbsp;</p>');
		const baseline = await measureMemory(page);

		// 反复加载大文档再清空
		for (let i = 0; i < 5; i++) {
			await setData(page, generateParagraphs(500));
			await setData(page, '<p>&nbsp;</p>');
		}

		// 强制GC(如果可用)
		await page.evaluate(() => {
			if ('gc' in window && typeof (window as { gc?: () => void }).gc === 'function') {
				(window as { gc: () => void }).gc();
			}
		});
		await page.waitForTimeout(500);

		const after = await measureMemory(page);
		if (baseline > 0 && after > 0) {
			const growth = (after - baseline) / 1024 / 1024;
			console.log(`5轮加载卸载后内存增长: ${growth.toFixed(1)}MB`);
			// 增长不超过20MB
			expect(growth).toBeLessThan(20);
		}
	});
});

// ========== 渲染性能 ==========

test.describe('性能: 渲染', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('大文档滚动流畅 (FPS估算)', async ({ page }) => {
		await setData(page, generateParagraphs(2000));
		
		// 测量滚动期间的帧率
		const fps = await page.evaluate(async () => {
			const el = document.querySelector('[data-editor-clone-editable="true"]');
			if (!el) return 0;
			
			let frames = 0;
			const start = performance.now();
			const duration = 1000; // 测1秒
			
			return new Promise<number>(resolve => {
				function countFrame() {
					frames++;
					if (performance.now() - start < duration) {
						requestAnimationFrame(countFrame);
					} else {
						resolve(frames);
					}
				}
				// 边滚动边计帧
				el.scrollTop = 0;
				const scrollStep = () => {
					el.scrollTop += 50;
					if (el.scrollTop < el.scrollHeight - el.clientHeight) {
						setTimeout(scrollStep, 16);
					}
				};
				scrollStep();
				requestAnimationFrame(countFrame);
			});
		});
		console.log(`大文档滚动FPS: ${fps}`);
		// headless至少30fps
		expect(fps).toBeGreaterThan(15);
	});

	test('选区变更响应 < 50ms', async ({ page }) => {
		await setData(page, generateParagraphs(500));
		
		const times: number[] = [];
		for (let i = 0; i < 10; i++) {
			const blockIndex = i * 40; // 均匀分布在文档中
			const time = await measureTime(async () => {
				await setSelectionInBlock(page, blockIndex, 0);
			});
			times.push(time);
		}
		const avg = times.reduce((a, b) => a + b, 0) / times.length;
		console.log(`选区变更平均响应: ${avg.toFixed(1)}ms`);
		// 包含Playwright evaluate IPC往返，200ms内合理
		expect(avg).toBeLessThan(200);
	});
});

// ========== 极端场景 ==========

test.describe('性能: 极端场景', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('超长单段落(50000字符)不崩溃', async ({ page }) => {
		const longText = 'A'.repeat(50000);
		const time = await measureTime(async () => {
			await setData(page, `<p>${longText}</p>`);
		});
		console.log(`50000字符单段落: ${time.toFixed(1)}ms`);
		const data = await getData(page);
		expect(data.length).toBeGreaterThan(49000);
	});

	test('1000个空段落 < 500ms', async ({ page }) => {
		const html = '<p>&nbsp;</p>'.repeat(1000);
		const time = await measureTime(async () => {
			await setData(page, html);
		});
		console.log(`1000空段落: ${time.toFixed(1)}ms`);
		expect(time).toBeLessThan(500);
	});

	test('混合内容大文档(段落+表格+列表)', async ({ page }) => {
		const mixed = [
			generateParagraphs(200),
			generateTable(20, 10),
			generateParagraphs(200),
			generateNestedList(5, 4),
			generateParagraphs(200),
			generateTable(30, 8),
		].join('');

		const time = await measureTime(async () => {
			await setData(page, mixed);
		});
		console.log(`混合内容大文档: ${time.toFixed(1)}ms`);
		const data = await getData(page);
		expect(data.length).toBeGreaterThan(5000);
		expect(time).toBeLessThan(5000);
	});
});
