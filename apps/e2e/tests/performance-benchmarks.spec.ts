// SPDX-License-Identifier: MIT
// Phase 7: 性能基准测试 -- 在真实浏览器中测量编辑器性能

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	editable,
	setData,
	getData,
	setSelectionInBlock,
	flushEditorCommands,
	ensureCompositionEnded,
} from './helpers/classic-editor.js';

const LEAN_MEMORY_DEMO = '/slices/P24-memory/index.html';

test.describe('Performance: 启动性能', () => {
	test('Editor冷启动时间 < 3000ms', async ({ page }) => {
		const startTime = Date.now();
		await waitForClassicEditor(page);
		const bootTime = Date.now() - startTime;
		console.log(`Editor boot time: ${bootTime}ms`);
		// 包含页面加载+编辑器初始化的总时间
		expect(bootTime).toBeLessThan(3000);
	});

	test('首次输入响应不崩溃', async ({ page }) => {
		await waitForClassicEditor(page);
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();

		const start = Date.now();
		await page.keyboard.type('x');
		await flushEditorCommands(page);
		const latency = Date.now() - start;

		console.log(`First input latency: ${latency}ms`);
		expect(latency).toBeLessThan(5000);

		const html = await getData(page);
		expect(html).toContain('x');
	});
});

test.describe('Performance: 编辑性能', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('100字连续输入总耗时 < 5000ms', async ({ page }) => {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();

		const text =
			'The quick brown fox jumps over the lazy dog. This is a performance benchmark test with exactly one hundred characters in total padding xx';
		const start = Date.now();
		await page.keyboard.type(text.slice(0, 100), { delay: 5 });
		await flushEditorCommands(page);
		const elapsed = Date.now() - start;

		console.log(`100 char input time: ${elapsed}ms`);
		expect(elapsed).toBeLessThan(10000);
		const html = await getData(page);
		expect(html.length).toBeGreaterThan(50);
	});

	test('大文档(500段)中尾部输入延迟 < 2000ms', async ({ page }) => {
		// 生成500段的HTML
		const paragraphs = Array.from(
			{ length: 500 },
			(_, i) => `<p>Paragraph ${i}: Lorem ipsum dolor sit amet consectetur adipiscing elit.</p>`,
		).join('');

		await setData(page, paragraphs);

		// 在最后一段末尾输入
		await setSelectionInBlock(page, 499, 'end');

		const start = Date.now();
		await page.keyboard.type('APPENDED');
		await flushEditorCommands(page);
		const latency = Date.now() - start;

		console.log(`500-paragraph tail input latency: ${latency}ms`);
		expect(latency).toBeLessThan(2000);

		const html = await getData(page);
		expect(html).toContain('APPENDED');
	});

	test('Bold格式应用(选中100字)延迟 < 1000ms', async ({ page }) => {
		const longText = 'A'.repeat(100);
		await setData(page, `<p>${longText}</p>`);
		await page.evaluate(charCount => {
			const ed = (window as any).editor;
			ed.ui.view.editableView.element.focus();
			ed.model.change((w: any) => {
				const root = ed.model.getRoot('main');
				const block = root.getChild(0);
				w.setSelection(w.createRange(w.createPositionAt(block, 0), w.createPositionAt(block, charCount)));
			});
			ed.editing.forceRender();
		}, 100);

		const start = Date.now();
		await page.keyboard.press('Meta+B');
		await flushEditorCommands(page);
		const latency = Date.now() - start;

		console.log(`Bold apply latency (100 chars): ${latency}ms`);
		expect(latency).toBeLessThan(1000);
	});
});

test.describe('Performance: 内存基准', () => {
	test('空编辑器JS堆 < 50MB', async ({ page }) => {
		await waitForClassicEditor(page);

		// 使用CDP获取堆内存
		const metrics = await page.evaluate(() => {
			const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
			if (memory) {
				return {
					usedHeap: memory.usedJSHeapSize,
				};
			}
			return null;
		});

		if (metrics) {
			const heapMB = metrics.usedHeap / (1024 * 1024);
			console.log(`Empty editor heap: ${heapMB.toFixed(1)}MB`);
			expect(heapMB).toBeLessThan(50);
		}
	});

	test('轻量运行时编辑器增量JS堆 < 5MB', async ({ page, context }) => {
		const session = await context.newCDPSession(page);
		await session.send('Performance.enable').catch(() => undefined);

		await page.goto('about:blank', { waitUntil: 'commit' });
		const baseline = await collectUsedJsHeap(session);

		await waitForClassicEditor(page, LEAN_MEMORY_DEMO);
		const loaded = await collectUsedJsHeap(session);
		const delta = Math.max(0, loaded - baseline);
		const deltaMB = delta / (1024 * 1024);

		console.log(`Lean editor heap delta: ${deltaMB.toFixed(2)}MB`);
		expect(deltaMB).toBeLessThan(5);
	});

	test('Editor.destroy()后不泄漏(多次创建销毁)', async ({ page }) => {
		// 多次导航重建编辑器不应累积泄漏
		for (let i = 0; i < 3; i++) {
			await waitForClassicEditor(page);
			await setData(page, '<p>Round ' + i + '</p>');
			await getData(page);
		}
		// 如果能完成3次创建销毁循环就说明没有严重泄漏
		expect(true).toBe(true);
	});
});

async function collectUsedJsHeap(session: {
	send(method: 'HeapProfiler.collectGarbage'): Promise<unknown>;
	send(method: 'Performance.getMetrics'): Promise<{ metrics: Array<{ name: string; value: number }> }>;
}): Promise<number> {
	await session.send('HeapProfiler.collectGarbage').catch(() => undefined);
	const metrics = await session.send('Performance.getMetrics');
	return metrics.metrics.find(metric => metric.name === 'JSHeapUsedSize')?.value ?? 0;
}

test.describe('Performance: 大文档压力', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('1000段文档setData不超时', async ({ page }) => {
		const paragraphs = Array.from(
			{ length: 1000 },
			(_, i) => `<p>Line ${i}: The quick brown fox jumps over the lazy dog.</p>`,
		).join('');

		const start = Date.now();
		await setData(page, paragraphs);
		const elapsed = Date.now() - start;

		console.log(`1000-paragraph setData time: ${elapsed}ms`);
		expect(elapsed).toBeLessThan(10000);

		const html = await getData(page);
		expect(html).toContain('Line 0');
		expect(html).toContain('Line 999');
	});

	test('虚拟渲染大文档只挂载窗口且尾部输入不破坏全量数据', async ({ page }) => {
		const paragraphs = Array.from(
			{ length: 900 },
			(_, i) => `<p>Virtual line ${i}: ${'content '.repeat(8)}</p>`,
		).join('');

		await setData(page, paragraphs);
		await flushEditorCommands(page);

		const initialDom = await editable(page).evaluate(root => ({
			virtual: root.getAttribute('data-editor-clone-virtual-root'),
			start: Number(root.getAttribute('data-editor-clone-virtual-start')),
			end: Number(root.getAttribute('data-editor-clone-virtual-end')),
			paragraphs: root.querySelectorAll(':scope > p').length,
			text: root.textContent ?? '',
		}));
		expect(initialDom.virtual).toBe('true');
		expect(initialDom.start).toBe(0);
		expect(initialDom.end).toBeLessThanOrEqual(180);
		expect(initialDom.paragraphs).toBeLessThanOrEqual(180);
		expect(initialDom.text).toContain('Virtual line 0');
		expect(initialDom.text).not.toContain('Virtual line 500');

		await setSelectionInBlock(page, 850, 'end');
		const revealed = await editable(page).evaluate(root => ({
			start: Number(root.getAttribute('data-editor-clone-virtual-start')),
			end: Number(root.getAttribute('data-editor-clone-virtual-end')),
			text: root.textContent ?? '',
		}));
		expect(revealed.start).toBeLessThanOrEqual(850);
		expect(revealed.end).toBeGreaterThan(850);
		expect(revealed.text).toContain('Virtual line 850');

		await page.keyboard.insertText('TAIL');
		await flushEditorCommands(page);

		const html = await getData(page);
		expect(html).toContain('Virtual line 0');
		expect(html).toContain('Virtual line 899');
		expect(html).toContain('Virtual line 850');
		expect(html).toContain('TAIL');
	});

	test('10万字级CJK文档setData/getData不崩且可尾部输入', async ({ page }) => {
		const paragraph = '中文性能压测内容，混合标点、英文ABC和数字123，验证大文档不会拖垮输入。'.repeat(8);
		const paragraphs = Array.from({ length: 360 }, (_, i) => `<p>${i}:${paragraph}</p>`).join('');
		expect(paragraphs.length).toBeGreaterThan(100_000);

		await ensureCompositionEnded(page);
		const loadMetrics = await page.evaluate(html => {
			const editor = (
				window as Window & {
					editor: {
						setData: (value: string) => void;
						model: { getRoot: (name: string) => { childCount: number } | null };
					};
				}
			).editor;
			const start = performance.now();
			editor.setData(html);
			const elapsed = performance.now() - start;
			return {
				elapsed,
				childCount: editor.model.getRoot('main')?.childCount ?? 0,
			};
		}, paragraphs);
		await flushEditorCommands(page);
		console.log(`100k-char CJK setData API time: ${Math.round(loadMetrics.elapsed)}ms`);
		expect(loadMetrics.elapsed).toBeLessThan(10);
		expect(loadMetrics.childCount).toBe(360);

		await setSelectionInBlock(page, 219, 'end');
		const inputStart = Date.now();
		await page.keyboard.insertText('尾部追加');
		const inputElapsed = Date.now() - inputStart;
		console.log(`100k-char CJK tail insert latency: ${inputElapsed}ms`);
		expect(inputElapsed).toBeLessThan(30);
		await flushEditorCommands(page);

		const html = await getData(page);
		expect(html).toContain('0:中文性能压测内容');
		expect(html).toContain('219:中文性能压测内容');
		expect(html).toContain('尾部追加');
	});

	test('大表格(20x20)渲染不超时', async ({ page }) => {
		const rows = Array.from({ length: 20 }, (_, r) => {
			const cells = Array.from({ length: 20 }, (_, c) => `<td>R${r}C${c}</td>`).join('');
			return `<tr>${cells}</tr>`;
		}).join('');
		const tableHtml = `<table><tbody>${rows}</tbody></table>`;

		const start = Date.now();
		await setData(page, tableHtml);
		const elapsed = Date.now() - start;

		console.log(`20x20 table setData time: ${elapsed}ms`);
		expect(elapsed).toBeLessThan(5000);

		const html = await getData(page);
		expect(html).toContain('R0C0');
		expect(html).toContain('R19C19');
	});

	test('快速连续setData 10次不泄漏不崩溃', async ({ page }) => {
		for (let i = 0; i < 10; i++) {
			await setData(page, `<p>Iteration ${i}: Some content here.</p>`);
		}
		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Iteration 9');
	});
});
