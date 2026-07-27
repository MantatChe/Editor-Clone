// 虚拟渲染压力测试 -- 不同角度验证，防止面向结果编程
import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	flushEditorCommands,
	getData,
} from './helpers/classic-editor.js';

function makeParagraphs(n: number, prefix = 'P'): string {
	return Array.from({ length: n }, (_, i) => `<p>${prefix}-${i}: content-${i}</p>`).join('');
}

test.describe('虚拟渲染压力测试', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	// ============ 阈值边界 ============

	test('599段不触发虚拟化', async ({ page }) => {
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(599));
		const result = await page.evaluate(() => {
			const editable = document.querySelector('[data-editor-clone-editable="true"]');
			return {
				domP: editable!.querySelectorAll('p').length,
				virtual: editable!.getAttribute('data-editor-clone-virtual-root'),
			};
		});
		// 599 < 600阈值，不应该虚拟化
		expect(result.domP).toBe(599);
		expect(result.virtual).toBeNull();
	});

	test('601段触发虚拟化', async ({ page }) => {
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(601));
		const result = await page.evaluate(() => {
			const editable = document.querySelector('[data-editor-clone-editable="true"]');
			return {
				domP: editable!.querySelectorAll('p').length,
				virtual: editable!.getAttribute('data-editor-clone-virtual-root'),
			};
		});
		expect(result.domP).toBeLessThan(601);
		expect(result.virtual).toBe('true');
	});

	// ============ 内容正确性 ============

	test('虚拟化后setData再设小文档，虚拟化应关闭', async ({ page }) => {
		// 先大文档触发虚拟化
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(1000));
		let result = await page.evaluate(() => {
			const editable = document.querySelector('[data-editor-clone-editable="true"]');
			return editable!.getAttribute('data-editor-clone-virtual-root');
		});
		expect(result).toBe('true');

		// 再设小文档，虚拟化应该关闭
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(10));
		result = await page.evaluate(() => {
			const editable = document.querySelector('[data-editor-clone-editable="true"]');
			return editable!.getAttribute('data-editor-clone-virtual-root');
		});
		expect(result).toBeNull();

		const data = await getData(page);
		const count = (data.match(/P-\d+:/g) || []).length;
		expect(count).toBe(10);
	});

	test('连续3次setData大文档，数据不串', async ({ page }) => {
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(800, 'ALPHA'));
		let data = await getData(page);
		expect(data).toContain('ALPHA-0:');
		expect(data).toContain('ALPHA-799:');
		expect(data).not.toContain('BETA');

		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(900, 'BETA'));
		data = await getData(page);
		expect(data).toContain('BETA-0:');
		expect(data).toContain('BETA-899:');
		expect(data).not.toContain('ALPHA');

		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(700, 'GAMMA'));
		data = await getData(page);
		expect(data).toContain('GAMMA-0:');
		expect(data).toContain('GAMMA-699:');
		expect(data).not.toContain('BETA');
	});

	// ============ 混合内容 ============

	test('虚拟化文档中间插入表格不崩', async ({ page }) => {
		const html = makeParagraphs(400, 'BEFORE')
			+ '<table><tr><td>Cell-A</td><td>Cell-B</td></tr><tr><td>Cell-C</td><td>Cell-D</td></tr></table>'
			+ makeParagraphs(400, 'AFTER');
		await page.evaluate(h => (window as any).editor.setData(h), html);

		const data = await getData(page);
		expect(data).toContain('BEFORE-0:');
		expect(data).toContain('BEFORE-399:');
		expect(data).toContain('Cell-A');
		expect(data).toContain('Cell-D');
		expect(data).toContain('AFTER-0:');
		expect(data).toContain('AFTER-399:');
	});

	test('虚拟化文档包含heading/blockquote/list混合', async ({ page }) => {
		const blocks: string[] = [];
		for (let i = 0; i < 800; i++) {
			if (i % 100 === 0) blocks.push(`<h2>Heading-${i}</h2>`);
			else if (i % 50 === 0) blocks.push(`<blockquote><p>Quote-${i}</p></blockquote>`);
			else if (i % 25 === 0) blocks.push(`<ul><li>List-${i}</li></ul>`);
			else blocks.push(`<p>Para-${i}</p>`);
		}
		await page.evaluate(h => (window as any).editor.setData(h), blocks.join(''));

		const data = await getData(page);
		expect(data).toContain('Heading-0');
		expect(data).toContain('Heading-700');
		expect(data).toContain('Quote-50');
		expect(data).toContain('Quote-750');
		expect(data).toContain('List-25');
		expect(data).toContain('Para-1');
		expect(data).toContain('Para-799');
	});

	// ============ 编辑操作 ============

	test('在虚拟化文档头部插入新段落', async ({ page }) => {
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(800));

		await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			editor.model.change((writer: any) => {
				writer.setSelection(root.getChild(0), 0);
				const p = writer.createElement('paragraph');
				writer.insert(p, root, 0);
				writer.insertText('HEAD_INSERT', p, 0);
			});
		});

		const data = await getData(page);
		expect(data).toContain('HEAD_INSERT');
		// 原来的第一段应该还在
		expect(data).toContain('P-0:');
		expect(data).toContain('P-799:');
		const count = (data.match(/P-\d+:/g) || []).length;
		expect(count).toBe(800);
	});

	test('在虚拟化文档尾部追加新段落', async ({ page }) => {
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(800));

		await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			editor.model.change((writer: any) => {
				const p = writer.createElement('paragraph');
				writer.insert(p, root, 'end');
				writer.insertText('TAIL_INSERT', p, 0);
			});
		});

		const data = await getData(page);
		expect(data).toContain('TAIL_INSERT');
		expect(data).toContain('P-799:');
	});

	test('在虚拟化文档中间插入多段', async ({ page }) => {
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(800));

		await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			editor.model.change((writer: any) => {
				for (let i = 0; i < 50; i++) {
					const p = writer.createElement('paragraph');
					writer.insert(p, root, 400);
					writer.insertText(`INSERTED-${i}`, p, 0);
				}
			});
		});

		const data = await getData(page);
		expect(data).toContain('INSERTED-0');
		expect(data).toContain('INSERTED-49');
		expect(data).toContain('P-0:');
		expect(data).toContain('P-799:');

		const result = await page.evaluate(() => {
			return (window as any).editor.model.getRoot('main').childCount;
		});
		expect(result).toBe(850);
	});

	// ============ 极端场景 ============

	test('5000段文档不崩', async ({ page }) => {
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(5000));

		const result = await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			const editable = document.querySelector('[data-editor-clone-editable="true"]');
			return {
				modelCount: root.childCount,
				domP: editable!.querySelectorAll('p').length,
				virtual: editable!.getAttribute('data-editor-clone-virtual-root'),
			};
		});

		expect(result.modelCount).toBe(5000);
		expect(result.domP).toBeLessThan(300);
		expect(result.virtual).toBe('true');

		const data = await getData(page);
		expect(data).toContain('P-0:');
		expect(data).toContain('P-2500:');
		expect(data).toContain('P-4999:');
	});

	test('虚拟化后全选加粗再undo', async ({ page }) => {
		await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(700));

		// 全选
		await page.evaluate(() => {
			const editor = (window as any).editor;
			const root = editor.model.getRoot('main');
			editor.model.change((writer: any) => {
				const from = writer.createPositionAt(root.getChild(0), 0);
				const to = writer.createPositionAt(root.getChild(root.childCount - 1), 'end');
				writer.setSelection(writer.createRange(from, to));
			});
			editor.execute('bold');
		});

		let data = await getData(page);
		expect(data).toContain('<strong>');

		// undo
		await page.evaluate(() => (window as any).editor.execute('undo'));
		data = await getData(page);
		// undo后不应该有bold
		expect(data).not.toContain('<strong>');
		// 内容完整
		expect(data).toContain('P-0:');
		expect(data).toContain('P-699:');
	});

	test('空文档 -> 大文档 -> 空文档循环', async ({ page }) => {
		for (let round = 0; round < 3; round++) {
			await page.evaluate(h => (window as any).editor.setData(h), makeParagraphs(800));
			let data = await getData(page);
			expect(data).toContain('P-799:');

			await page.evaluate(() => (window as any).editor.setData('<p>&nbsp;</p>'));
			data = await getData(page);
			expect(data).not.toContain('P-0:');

			const result = await page.evaluate(() => {
				const editable = document.querySelector('[data-editor-clone-editable="true"]');
				return editable!.getAttribute('data-editor-clone-virtual-root');
			});
			// 空文档不应该虚拟化
			expect(result).toBeNull();
		}
	});
});
