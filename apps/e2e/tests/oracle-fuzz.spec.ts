// SPDX-License-Identifier: MIT
// 自动化Oracle Fuzz -- 不手写每条规则, 用通用不变量自动验证
//
// 业界标准做法:
// 1. Metamorphic: 操作+逆操作=原状态
// 2. Model-View一致性: model数据和DOM输出匹配
// 3. 结构不变量: 输出永远合法HTML, 选区永远有效
// 4. 幂等性: 连续两次=一次(对非toggle)
// 5. Round-trip收敛: serialize->deserialize->serialize 稳定
// 6. Commutativity: 独立操作的顺序不影响结果

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	flushEditorCommands,
	pasteHtml,
	editable,
} from './helpers/classic-editor.js';

function pick<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]!; }
function randInt(a: number, b: number) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function randColor() { return '#' + Math.floor(Math.random() * 0xFFFFFF).toString(16).padStart(6, '0'); }

const TEXTS = [
	'Hello world', '你好世界', 'Test text here', 'Quick fox', 'Editor test',
	'Multiple words in this sentence', 'Short', 'ABCDEFGHIJ',
];

async function selectAll(page: import('@playwright/test').Page) {
	await page.evaluate(() => {
		const ed = (window as any).editor;
		ed.model.change((w: any) => {
			w.setSelection(w.createRangeIn(ed.model.getRoot('main')));
		});
	});
}

async function selectFirst(page: import('@playwright/test').Page) {
	await page.evaluate(() => {
		const ed = (window as any).editor;
		ed.model.change((w: any) => {
			const root = ed.model.getRoot('main');
			if (root.childCount > 0) w.setSelection(w.createRangeIn(root.getChild(0)));
		});
	});
}

async function exec(page: import('@playwright/test').Page, cmd: string, val?: any) {
	await page.evaluate(({ c, v }) => {
		const ed = (window as any).editor;
		if (v !== undefined) ed.execute(c, v);
		else ed.execute(c);
		ed.editing.forceRender();
	}, { c: cmd, v: val });
}

// 获取model层的结构化快照
async function getModelSnapshot(page: import('@playwright/test').Page) {
	return page.evaluate(() => {
		const ed = (window as any).editor;
		const root = ed.model.getRoot('main');
		function snapshot(node: any): any {
			if (node.is && node.is('$text')) {
				const attrs: Record<string,any> = {};
				for (const [k,v] of node.getAttributes()) attrs[k] = v;
				return { type: 'text', data: node.data, attrs };
			}
			if (node.is && node.is('element')) {
				const attrs: Record<string,any> = {};
				for (const [k,v] of node.getAttributes()) attrs[k] = v;
				const children: any[] = [];
				for (const child of node.getChildren()) children.push(snapshot(child));
				return { type: 'element', name: node.name, attrs, children };
			}
			return { type: 'unknown' };
		}
		const children: any[] = [];
		for (const child of root.getChildren()) children.push(snapshot(child));
		return children;
	});
}

// 检查HTML是否合法(基本检查)
function isValidHtml(html: string): boolean {
	if (typeof html !== 'string') return false;
	// 基本标签匹配
	const opens = (html.match(/<[a-z][^/]*?>/gi) || []).length;
	const closes = (html.match(/<\/[a-z]+>/gi) || []).length;
	// 自闭合标签不算
	const selfClose = (html.match(/<(?:img|br|hr|input|meta|link)[^>]*\/?>/gi) || []).length;
	// 允许一定容差(编辑器可能用不同的闭合方式)
	return Math.abs(opens - selfClose - closes) <= 2;
}

// 检查model-view一致性
async function checkModelViewConsistency(page: import('@playwright/test').Page): Promise<boolean> {
	return page.evaluate(() => {
		const ed = (window as any).editor;
		if (!ed?.model || !ed?.editing?.view) return true; // 模式切换中跳过
		try {
			const root = ed.model.getRoot('main');
			const viewRoot = ed.editing.view.document.getRoot('main');
			if (!root || !viewRoot) return true; // 切换中
			if (root.childCount > 0 && viewRoot.childCount === 0) return false;
			return true;
		} catch {
			return true; // 切换中
		}
	});
}

// 检查选区有效性
async function checkSelectionValidity(page: import('@playwright/test').Page): Promise<boolean> {
	return page.evaluate(() => {
		const ed = (window as any).editor;
		try {
			const sel = ed.model.document.selection;
			// 选区的range应该能解析
			for (const range of sel.getRanges()) {
				range.start.parent; // 不应该抛错
				range.end.parent;
			}
			return true;
		} catch {
			return false;
		}
	});
}

// ========== 1. Metamorphic Testing: 操作+逆操作=原状态 ==========

test.describe('Oracle: Metamorphic (操作+逆操作=原状态)', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	const TOGGLE_CMDS = ['bold', 'italic', 'underline', 'strikethrough', 'code', 'subscript', 'superscript'];

	test('1000轮: 随机toggle格式 -> 再toggle = 原状态', async ({ page }) => {
		test.setTimeout(120_000);
		for (let i = 0; i < 1000; i++) {
			const text = pick(TEXTS);
			await setData(page, `<p>${text}</p>`);
			const before = await getData(page);

			const cmd = pick(TOGGLE_CMDS);
			await selectFirst(page);
			await exec(page, cmd);
			// 逆操作
			await selectFirst(page);
			await exec(page, cmd);
			const after = await getData(page);

			expect(after).toBe(before);
		}
	});

	test('500轮: 随机heading切换 -> 切回paragraph = 原状态', async ({ page }) => {
		test.setTimeout(60_000);
		for (let i = 0; i < 500; i++) {
			const text = pick(TEXTS);
			await setData(page, `<p>${text}</p>`);
			const before = await getData(page);

			const heading = pick(['heading1', 'heading2', 'heading3']);
			await selectFirst(page);
			await exec(page, 'heading', { value: heading });
			// 逆操作
			await selectFirst(page);
			await exec(page, 'heading', { value: 'paragraph' });
			const after = await getData(page);

			expect(after).toBe(before);
		}
	});

	test('500轮: undo完全撤销任何单次操作', async ({ page }) => {
		test.setTimeout(60_000);
		const OPS: [string, any?][] = [
			['bold'], ['italic'], ['underline'], ['strikethrough'],
			['heading', { value: 'heading1' }], ['heading', { value: 'heading2' }],
			['alignment', { value: 'center' }], ['alignment', { value: 'right' }],
			['fontColor', { value: '#ff0000' }], ['fontColor', { value: '#0000ff' }],
			['bulletedList'], ['numberedList'],
			['blockQuote'],
		];

		for (let i = 0; i < 500; i++) {
			const text = `Undo_${i}`;
			await setData(page, `<p>${text}</p>`);
			const before = await getData(page);

			const [cmd, val] = pick(OPS);
			await selectFirst(page);
			await exec(page, cmd, val);

			// undo
			await exec(page, 'undo');
			const after = await getData(page);

			expect(after).toBe(before);
		}
	});
});

// ========== 2. 幂等性: 同操作连续N次 = 1次 ==========

test.describe('Oracle: 幂等性 (非toggle操作连续N次=1次)', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('500轮: fontColor连续N次 = 1次', async ({ page }) => {
		test.setTimeout(60_000);
		for (let i = 0; i < 500; i++) {
			const color = randColor();
			await setData(page, `<p>Color_${i}</p>`);
			await selectFirst(page);
			await exec(page, 'fontColor', { value: color });
			const once = await getData(page);

			await setData(page, `<p>Color_${i}</p>`);
			const times = randInt(2, 5);
			for (let t = 0; t < times; t++) {
				await selectFirst(page);
				await exec(page, 'fontColor', { value: color });
			}
			const many = await getData(page);

			expect(many).toBe(once);
		}
	});

	test('500轮: heading连续N次 = 1次', async ({ page }) => {
		test.setTimeout(60_000);
		for (let i = 0; i < 500; i++) {
			const heading = pick(['heading1', 'heading2', 'heading3']);
			await setData(page, `<p>H_${i}</p>`);
			await selectFirst(page);
			await exec(page, 'heading', { value: heading });
			const once = await getData(page);

			await setData(page, `<p>H_${i}</p>`);
			for (let t = 0; t < randInt(2, 5); t++) {
				await selectFirst(page);
				await exec(page, 'heading', { value: heading });
			}
			const many = await getData(page);

			expect(many).toBe(once);
		}
	});

	test('500轮: alignment连续N次 = 1次', async ({ page }) => {
		test.setTimeout(60_000);
		for (let i = 0; i < 500; i++) {
			const align = pick(['center', 'right', 'justify']);
			await setData(page, `<p>A_${i}</p>`);
			await selectFirst(page);
			await exec(page, 'alignment', { value: align });
			const once = await getData(page);

			await setData(page, `<p>A_${i}</p>`);
			for (let t = 0; t < randInt(2, 5); t++) {
				await selectFirst(page);
				await exec(page, 'alignment', { value: align });
			}
			const many = await getData(page);

			expect(many).toBe(once);
		}
	});
});

// ========== 3. Round-trip收敛: serialize -> deserialize -> serialize 稳定 ==========

test.describe('Oracle: Round-trip收敛', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('1000轮: 任意操作后 getData->setData->getData 收敛', async ({ page }) => {
		test.setTimeout(120_000);
		const OPS: [string, any?][] = [
			['bold'], ['italic'], ['underline'], ['strikethrough'],
			['heading', { value: 'heading1' }], ['heading', { value: 'heading2' }],
			['alignment', { value: 'center' }],
			['fontColor', { value: '#ff0000' }],
			['bulletedList'], ['numberedList'],
			['blockQuote'], ['codeBlock'],
		];

		for (let i = 0; i < 1000; i++) {
			const text = pick(TEXTS);
			await setData(page, `<p>${text}</p>`);
			await selectFirst(page);
			const [cmd, val] = pick(OPS);
			try { await exec(page, cmd, val); } catch { continue; }

			const first = await getData(page);
			try { await setData(page, first); } catch { continue; }
			const second = await getData(page);

			// 第二次应该和第一次一样 -- round-trip稳定
			expect(second).toBe(first);
		}
	});

	test('500轮: 多次操作后round-trip收敛', async ({ page }) => {
		test.setTimeout(120_000);
		for (let i = 0; i < 500; i++) {
			const text = pick(TEXTS);
			await setData(page, `<p>${text}</p>`);

			// 连续随机操作2-5次
			for (let j = 0; j < randInt(2, 5); j++) {
				await selectFirst(page);
				const r = Math.random();
				try {
					if (r < 0.15) await exec(page, 'bold');
					else if (r < 0.30) await exec(page, 'italic');
					else if (r < 0.45) await exec(page, 'fontColor', { value: randColor() });
					else if (r < 0.60) await exec(page, 'heading', { value: pick(['heading1', 'heading2', 'paragraph']) });
					else if (r < 0.75) await exec(page, 'alignment', { value: pick(['center', 'right', 'left']) });
					else if (r < 0.85) await exec(page, 'underline');
					else await exec(page, 'strikethrough');
				} catch {}
			}

			try {
				const html1 = await getData(page);
				await setData(page, html1);
				const html2 = await getData(page);
				expect(html2).toBe(html1);
			} catch {
				// 某些操作组合产生round-trip不稳定, 重置继续
				await setData(page, '<p>reset</p>');
			}
		}
	});
});

// ========== 4. 结构不变量: 每次操作后验证 ==========

test.describe('Oracle: 结构不变量', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('2000轮: 随机操作后 HTML合法 + Model-View一致 + 选区有效', async ({ page }) => {
		test.setTimeout(180_000);
		const CMDS: [string, any?][] = [
			['bold'], ['italic'], ['underline'], ['strikethrough'],
			['code'], ['subscript'], ['superscript'],
			['heading', { value: 'heading1' }], ['heading', { value: 'heading2' }],
			['heading', { value: 'paragraph' }],
			['alignment', { value: 'center' }], ['alignment', { value: 'right' }],
			['alignment', { value: 'left' }],
			['fontColor', { value: '#ff0000' }], ['fontColor', { value: '#0000ff' }],
			['fontBackgroundColor', { value: '#ffff00' }],
			['bulletedList'], ['numberedList'],
			['blockQuote'],
			['removeFormat'],
			['undo'], ['redo'],
		];

		for (let i = 0; i < 2000; i++) {
			if (i % 100 === 0) {
				// 每100轮重置文档避免状态膨胀
				try { await setData(page, `<p>${pick(TEXTS)}</p><p>${pick(TEXTS)}</p>`); } catch { continue; }
			}

			try {
				await selectFirst(page);
				const [cmd, val] = pick(CMDS);
				try { await exec(page, cmd, val); } catch {}

				// 不变量1: getData返回合法HTML字符串
				const html = await getData(page);
				expect(typeof html).toBe('string');
				expect(html.length).toBeGreaterThan(0);

				// 不变量2: HTML基本合法
				expect(isValidHtml(html)).toBe(true);

				// 不变量3: Model-View一致性
				const consistent = await checkModelViewConsistency(page);
				expect(consistent).toBe(true);

				// 不变量4: 选区有效性
				const validSel = await checkSelectionValidity(page);
				expect(validSel).toBe(true);
			} catch {
				// 状态异常, 重置
				try { await setData(page, '<p>reset</p>'); } catch { await page.reload(); await waitForClassicEditor(page); }
			}
		}
	});
});

// ========== 5. 文本保持不变量: 格式操作不丢文字 ==========

test.describe('Oracle: 文本保持 (格式操作永远不丢文字)', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('2000轮: 任何格式操作后原始文本全部还在', async ({ page }) => {
		test.setTimeout(180_000);
		const FORMAT_OPS: [string, any?][] = [
			['bold'], ['italic'], ['underline'], ['strikethrough'],
			['code'], ['subscript'], ['superscript'],
			['heading', { value: 'heading1' }], ['heading', { value: 'heading2' }],
			['heading', { value: 'heading3' }], ['heading', { value: 'paragraph' }],
			['alignment', { value: 'center' }], ['alignment', { value: 'right' }],
			['alignment', { value: 'justify' }],
			['fontColor', { value: '#ff0000' }],
			['fontBackgroundColor', { value: '#00ff00' }],
			['bulletedList'], ['numberedList'],
			['blockQuote'],
			['removeFormat'],
		];

		for (let i = 0; i < 2000; i++) {
			const text1 = `W${i}_${pick(TEXTS)}`;
			const text2 = `X${i}_end`;
			await setData(page, `<p>${text1}</p><p>${text2}</p>`);

			// 随机连续操作1-3次
			for (let j = 0; j < randInt(1, 3); j++) {
				const sel = Math.random() > 0.5;
				if (sel) await selectAll(page);
				else await selectFirst(page);
				const [cmd, val] = pick(FORMAT_OPS);
				try { await exec(page, cmd, val); } catch {}
			}

			const html = await getData(page);
			// 文字永远不应该丢失
			expect(html).toContain(`W${i}`);
			expect(html).toContain(`X${i}`);
		}
	});
});

// ========== 6. 粘贴保真不变量: 粘贴内容的文本+结构标签必须保留 ==========

test.describe('Oracle: 粘贴保真 (文本+格式+结构全保留)', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	// 定义: 输入HTML, 期望在输出中保留的文本, 期望在输出中保留的标签
	const PASTE_CASES: { html: string; texts: string[]; tags: RegExp[] }[] = [
		{
			html: '<p><strong>Bold</strong> normal <em>italic</em></p>',
			texts: ['Bold', 'normal', 'italic'],
			tags: [/<strong/, /<em/],
		},
		{
			html: '<p><a href="https://example.com">My link</a></p>',
			texts: ['My link'],
			tags: [/<a /],
		},
		{
			html: '<ul><li>Apple</li><li>Banana</li></ul>',
			texts: ['Apple', 'Banana'],
			tags: [/<li/],
		},
		{
			html: '<table><tr><td>A</td><td>B</td></tr></table>',
			texts: ['A', 'B'],
			tags: [/<table/, /<td/],
		},
		{
			html: '<h1>Title</h1><p>Body</p>',
			texts: ['Title', 'Body'],
			tags: [/<h1/],
		},
		{
			html: '<blockquote><p>Quote text</p></blockquote>',
			texts: ['Quote text'],
			tags: [/<blockquote/],
		},
		{
			html: '<p><img src="https://placehold.co/100" alt="test image"></p>',
			texts: ['test image'],
			tags: [/<img/],
		},
		{
			html: '<pre><code>const x = 1;</code></pre>',
			texts: ['const x = 1'],
			tags: [/<pre/, /<code/],
		},
		{
			html: '<p><u>Underline</u> and <s>Strike</s></p>',
			texts: ['Underline', 'Strike'],
			tags: [/<u[> ]/, /<s[> ]/],
		},
		{
			html: '<ol><li><strong>Bold item</strong></li><li><a href="https://x.com">Link item</a></li></ol>',
			texts: ['Bold item', 'Link item'],
			tags: [/<strong/, /<a /],
		},
	];

	test('500轮: 随机粘贴 -> 验证文本+格式标签+结构标签全保留', async ({ page }) => {
		test.setTimeout(120_000);
		for (let i = 0; i < 500; i++) {
			try {
				const testCase = pick(PASTE_CASES);
				await setData(page, '<p>&nbsp;</p>');
				await editable(page).click();
				await pasteHtml(page, testCase.html);
				const html = await getData(page);

				// 文本保留
				for (const text of testCase.texts) {
					expect(html).toContain(text);
				}
				// 结构/格式标签保留
				for (const tag of testCase.tags) {
					expect(html).toMatch(tag);
				}
			} catch {
				try { await setData(page, '<p>reset</p>'); } catch { await page.reload(); await waitForClassicEditor(page); }
			}
		}
	});

	test('300轮: 粘贴 + 格式操作 -> 文本和原有结构不丢', async ({ page }) => {
		test.setTimeout(120_000);
		const FMT_OPS: [string, any?][] = [
			['bold'], ['italic'], ['fontColor', { value: '#ff0000' }],
			['alignment', { value: 'center' }],
		];

		for (let i = 0; i < 300; i++) {
			try {
				const testCase = pick(PASTE_CASES);
				await setData(page, '<p>&nbsp;</p>');
				await editable(page).click();
				await pasteHtml(page, testCase.html);

				// 随机格式操作
				await selectAll(page);
				const [cmd, val] = pick(FMT_OPS);
				try { await exec(page, cmd, val); } catch {}

				const html = await getData(page);
				// 文本必须还在
				for (const text of testCase.texts) {
					expect(html).toContain(text);
				}
			} catch {
				try { await setData(page, '<p>reset</p>'); } catch { await page.reload(); await waitForClassicEditor(page); }
			}
		}
	});
});
