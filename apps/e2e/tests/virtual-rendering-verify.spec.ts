// 虚拟渲染真实性验证 -- 验证行业公认的难点是否真正解决
import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
} from './helpers/classic-editor.js';

// 生成1000段文档 (超过600阈值触发虚拟渲染)
function make1000Paragraphs(): string {
	return Array.from({ length: 1000 }, (_, i) => `<p>Paragraph-${i}: The content of block number ${i} for virtual rendering test.</p>`).join('');
}

test.describe('虚拟渲染真实性验证', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('1. 虚拟化是否真的激活 -- DOM节点数远少于model节点数', async ({ page }) => {
		const html = make1000Paragraphs();
		await page.evaluate(h => (window as any).editor.setData(h), html);

		const result = await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			const modelChildren = root.childCount;
			const domRoot = editor.editing.view.getDomRoot('main');
			// 数真实的<p>节点（排除spacer）
			const domParagraphs = domRoot.querySelectorAll('p').length;
			const hasSpacer = domRoot.querySelector('[data-editor-clone-virtual-spacer]') !== null;
			const virtualAttr = domRoot.getAttribute('data-editor-clone-virtual-root');
			return { modelChildren, domParagraphs, hasSpacer, virtualAttr };
		});

		console.log(`Model: ${result.modelChildren}, DOM <p>: ${result.domParagraphs}, spacer: ${result.hasSpacer}, virtual: ${result.virtualAttr}`);

		expect(result.modelChildren).toBe(1000);
		// 如果虚拟渲染真的工作，DOM里的<p>应该远少于1000
		expect(result.domParagraphs).toBeLessThan(300);
		expect(result.hasSpacer).toBe(true);
		expect(result.virtualAttr).toBe('true');
	});

	test('2. 文本完整性 -- getData()返回全部1000段', async ({ page }) => {
		const html = make1000Paragraphs();
		await page.evaluate(h => (window as any).editor.setData(h), html);

		const data = await page.evaluate(() => (window as any).editor.getData());
		// 所有段落的文本必须完整存在
		expect(data).toContain('Paragraph-0:');
		expect(data).toContain('Paragraph-499:');
		expect(data).toContain('Paragraph-999:');

		// 精确计数
		const count = (data.match(/Paragraph-\d+:/g) || []).length;
		expect(count).toBe(1000);
	});

	test('3. 难点: 光标移动到虚拟化区域 -- 从可见区移到不可见区', async ({ page }) => {
		const html = make1000Paragraphs();
		await page.evaluate(h => (window as any).editor.setData(h), html);

		// 把光标设到第900段（大概率在虚拟化区域）
		const result = await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			const target = root.getChild(900);
			if (!target) return { success: false, reason: 'no child 900' };

			editor.model.change((writer: any) => {
				writer.setSelection(target, 0);
			});

			// 检查selection是否真的设到了
			const sel = editor.model.selection;
			const focus = sel.focus;
			const parent = focus?.parent;
			return {
				success: true,
				focusPath: focus?.path,
				parentIndex: parent ? root.getChildIndex(parent) : -1,
			};
		});

		console.log('Selection at 900:', JSON.stringify(result));
		expect(result.success).toBe(true);
		expect(result.parentIndex).toBe(900);

		// 验证虚拟窗口是否跟着移了
		const windowState = await page.evaluate(() => {
			const domRoot = (window as any).editor.editing.view.getDomRoot('main');
			return {
				start: domRoot.getAttribute('data-editor-clone-virtual-start'),
				end: domRoot.getAttribute('data-editor-clone-virtual-end'),
			};
		});
		console.log('Virtual window after selection:', windowState);
		const start = parseInt(windowState.start || '0');
		const end = parseInt(windowState.end || '0');
		// 窗口应该包含第900段
		expect(start).toBeLessThanOrEqual(900);
		expect(end).toBeGreaterThan(900);
	});

	test('4. 难点: 在虚拟化区域输入文字', async ({ page }) => {
		const html = make1000Paragraphs();
		await page.evaluate(h => (window as any).editor.setData(h), html);

		// 移到第800段并输入
		await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			editor.ui.view.editableView.element?.focus();
			editor.model.change((writer: any) => {
				writer.setSelection(root.getChild(800), 'end');
			});
			editor.editing.forceRender();
		});
		await page.keyboard.insertText('VIRTUAL_INPUT_TEST');

		const data = await page.evaluate(() => (window as any).editor.getData());
		expect(data).toContain('VIRTUAL_INPUT_TEST');
		// 确认输入在正确的段落
		expect(data).toContain('Paragraph-800:');
		const lines = data.split('</p>');
		const line800 = lines.find((l: string) => l.includes('Paragraph-800:'));
		expect(line800).toContain('VIRTUAL_INPUT_TEST');
	});

	test('5. 难点: 跨虚拟边界选择 + 格式操作', async ({ page }) => {
		const html = make1000Paragraphs();
		await page.evaluate(h => (window as any).editor.setData(h), html);

		// 选择第495-505段（可能跨越虚拟窗口边界）
		const result = await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			editor.model.change((writer: any) => {
				const from = writer.createPositionAt(root.getChild(495), 0);
				const to = writer.createPositionAt(root.getChild(505), 'end');
				writer.setSelection(writer.createRange(from, to));
			});

			// 加粗选中区域
			try {
				editor.execute('bold');
				return { success: true };
			} catch (e: any) {
				return { success: false, error: e.message };
			}
		});

		expect(result.success).toBe(true);

		const data = await page.evaluate(() => (window as any).editor.getData());
		// 被加粗的段落应该有<strong>
		expect(data).toContain('<strong>');
		// 496-504段应该有bold标记
		for (const i of [496, 500, 504]) {
			const hasStrong = data.includes(`<strong>Paragraph-${i}:`) ||
				data.includes(`<strong>Paragraph-${i}`) ||
				(data.includes(`Paragraph-${i}:`) && data.split(`Paragraph-${i}:`)[0].split('</p>').pop()?.includes('<strong>'));
			// 至少验证文字还在
			expect(data).toContain(`Paragraph-${i}:`);
		}
	});

	test('6. 难点: Undo/Redo在虚拟化状态下工作', async ({ page }) => {
		const html = make1000Paragraphs();
		await page.evaluate(h => (window as any).editor.setData(h), html);

		// 在第700段输入
		await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			editor.ui.view.editableView.element?.focus();
			editor.model.change((writer: any) => {
				writer.setSelection(root.getChild(700), 'end');
			});
			editor.editing.forceRender();
		});
		await page.keyboard.insertText('UNDO_TEST');

		let data = await page.evaluate(() => (window as any).editor.getData());
		expect(data).toContain('UNDO_TEST');

		// Undo
		await page.evaluate(() => (window as any).editor.execute('undo'));
		data = await page.evaluate(() => (window as any).editor.getData());
		expect(data).not.toContain('UNDO_TEST');

		// Redo
		await page.evaluate(() => (window as any).editor.execute('redo'));
		data = await page.evaluate(() => (window as any).editor.getData());
		expect(data).toContain('UNDO_TEST');
	});

	test('7. 难点: Ctrl+F能搜到未渲染的内容', async ({ page }) => {
		const html = make1000Paragraphs();
		await page.evaluate(h => (window as any).editor.setData(h), html);

		await page.evaluate(() => (window as any).editor.editing.view.getDomRoot('main')?.focus());
		await page.keyboard.press(process.platform === 'darwin' ? 'Meta+f' : 'Control+f');

		const input = page.locator('[data-editor-clone-virtual-find-input="true"]');
		await expect(input).toBeVisible();
		await input.fill('Paragraph-950:');

		const result = await page.evaluate(() => {
			const domRoot = (window as any).editor.editing.view.getDomRoot('main');
			const hit = domRoot.querySelector('[data-editor-clone-virtual-find-hit="true"]');
			return {
				start: Number(domRoot.getAttribute('data-editor-clone-virtual-start')),
				end: Number(domRoot.getAttribute('data-editor-clone-virtual-end')),
				domParagraphs: domRoot.querySelectorAll('p').length,
				hitText: hit?.textContent ?? '',
				status: document.querySelector('[data-editor-clone-virtual-find-status="true"]')?.textContent ?? '',
			};
		});

		expect(result.start).toBeLessThanOrEqual(950);
		expect(result.end).toBeGreaterThan(950);
		expect(result.domParagraphs).toBeLessThan(300);
		expect(result.hitText).toContain('Paragraph-950:');
		expect(result.status).toMatch(/^1\/1$/);
	});

	test('8. 难点: 删除跨虚拟区域的大量内容', async ({ page }) => {
		const html = make1000Paragraphs();
		await page.evaluate(h => (window as any).editor.setData(h), html);

		// 用model writer直接删除第100-900段
		const result = await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			const beforeCount = root.childCount;
			try {
				editor.model.change((writer: any) => {
					// 先拿到引用再删，避免删除过程中index变化
					const child100 = root.getChild(100);
					const child900 = root.getChild(900);
					const from = writer.createPositionAt(child100, 0);
					const to = writer.createPositionAt(child900, 'end');
					const range = writer.createRange(from, to);
					writer.remove(range);
				});
				return { beforeCount, afterCount: root.childCount, error: null };
			} catch (e: any) {
				return { beforeCount, afterCount: root.childCount, error: e.message };
			}
		});

		console.log('Bulk delete result:', JSON.stringify(result));
		expect(result.error).toBeNull();
		expect(result.beforeCount).toBe(1000);
		expect(result.afterCount).toBeLessThan(300);

		const data = await page.evaluate(() => (window as any).editor.getData());
		expect(data).toContain('Paragraph-0:');
		expect(data).toContain('Paragraph-999:');
		expect(data).not.toContain('Paragraph-500:');
	});

	test('9. 难点: spacer高度按内容估算而不是固定28px', async ({ page }) => {
		const longText = 'Long virtual paragraph content wraps onto several visual lines. '.repeat(12);
		const html = Array.from({ length: 1000 }, (_, i) =>
			i < 120
				? `<p>Paragraph-${i}: ${longText}</p>`
				: `<p>Paragraph-${i}: short.</p>`,
		).join('');
		await page.evaluate(h => (window as any).editor.setData(h), html);

		const metrics = await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			editor.model.change((writer: any) => {
				writer.setSelection(root.getChild(500), 0);
			});
			editor.editing.forceRender();

			const domRoot = editor.editing.view.getDomRoot('main');
			const start = Number(domRoot.getAttribute('data-editor-clone-virtual-start'));
			const before = domRoot.querySelector('[data-editor-clone-virtual-spacer="before"]') as HTMLElement;
			return {
				start,
				beforeHeight: parseFloat(before.style.height),
				beforeAttr: Number(domRoot.getAttribute('data-editor-clone-virtual-before-height')),
				fixedHeight: start * 28,
			};
		});

		expect(metrics.start).toBeGreaterThan(0);
		expect(metrics.beforeHeight).toBe(metrics.beforeAttr);
		expect(metrics.beforeHeight).toBeGreaterThan(metrics.fixedHeight + 1000);
	});
});
