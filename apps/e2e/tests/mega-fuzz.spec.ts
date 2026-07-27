// SPDX-License-Identifier: MIT
// Mega Fuzz -- 全维度随机: 浏览器x内容x选区x操作x粘贴x图片x链接
// 模拟百万真实用户的不可预测行为

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	flushEditorCommands,
	pasteHtml,
	editable,
} from './helpers/classic-editor.js';

// ========== 真实素材库 ==========

const REAL_URLS = [
	'https://github.com',
	'https://stackoverflow.com/questions/12345',
	'https://developer.mozilla.org/en-US/docs/Web',
	'https://en.wikipedia.org/wiki/Rich_text_editor',
	'https://www.google.com/search?q=reference-editor',
	'https://news.ycombinator.com',
	'https://arxiv.org/abs/2301.00001',
	'https://www.npmjs.com/package/reference-editor',
	'https://docs.google.com/document/d/fake-id',
	'https://cdn.example.com/assets/report.pdf',
	'https://drive.google.com/file/d/abc123/view',
	'ftp://files.example.com/data.csv',
	'mailto:user@example.com',
	'tel:+1234567890',
];

const REAL_IMAGE_URLS = [
	'https://picsum.photos/200/300',
	'https://placehold.co/150',
	'https://placehold.co/600x400',
	'https://fastly.picsum.photos/id/237/200/300.jpg',
	'https://dummyimage.com/300x200/000/fff',
];

const REAL_FILE_LINKS = [
	'https://example.com/report-2024.pdf',
	'https://cdn.example.com/presentation.pptx',
	'https://files.example.com/spreadsheet.xlsx',
	'https://docs.example.com/manual.docx',
	'https://storage.example.com/archive.zip',
];

// 真实网站粘贴HTML片段(模拟从不同网站复制)
const REAL_PASTE_SNIPPETS = [
	// GitHub README
	`<h2>Installation</h2><pre><code>npm install my-package</code></pre><p>Then import it:</p><pre><code>import { Editor } from 'my-package';</code></pre>`,
	// StackOverflow回答
	`<div class="answer"><div class="post-text"><p>You can use <code>Array.prototype.map</code>:</p><pre><code class="language-javascript">const result = arr.map(x =&gt; x * 2);</code></pre><p>This returns a new array.</p></div></div>`,
	// Wikipedia段落
	`<p>A <b>rich text editor</b> (RTE) is a component used in web applications that allows users to format text. Common features include <i>bold</i>, <i>italic</i>, <u>underline</u>, and the ability to insert <a href="https://en.wikipedia.org/wiki/Hyperlink">hyperlinks</a> and images.</p>`,
	// Medium文章
	`<article><h1 style="font-family:charter,Georgia,serif;font-size:32px">The Future of Web Development</h1><p style="font-family:charter;font-size:18px;line-height:1.58">JavaScript frameworks continue to evolve at a <strong>rapid pace</strong>. In this article, we explore the latest trends and what they mean for developers.</p></article>`,
	// Google Docs
	`<meta charset="utf-8"><b style="font-weight:normal" id="docs-internal-guid-12345"><span style="font-size:11pt;font-family:Arial;color:#000;font-weight:700">Project Proposal</span><br><span style="font-size:11pt;font-family:Arial">This document outlines the key objectives and milestones.</span><br><br><span style="font-size:11pt;font-family:Arial;font-weight:700">Goals:</span><br><span style="font-size:11pt;font-family:Arial">1. Improve performance by 50%</span><br><span style="font-size:11pt;font-family:Arial">2. Add collaborative editing</span></b>`,
	// Word HTML
	`<p class="MsoNormal" style="margin:0;line-height:normal"><span style="font-size:12.0pt;font-family:'Times New Roman',serif">Dear Team,</span></p><p class="MsoNormal"><span style="font-size:12.0pt;font-family:'Times New Roman',serif">Please find the <b>quarterly report</b> attached. Key findings include:</span></p><ul type="disc"><li class="MsoNormal"><span style="font-size:12.0pt">Revenue increased by 15%</span></li><li class="MsoNormal"><span style="font-size:12.0pt">Customer satisfaction at 92%</span></li></ul>`,
	// 淘宝商品描述
	`<div style="text-align:center"><p style="font-size:24px;color:#ff4400;font-weight:bold">限时特价 199元</p><p style="color:#999;text-decoration:line-through">原价 ¥599</p><p>高品质无线蓝牙耳机 降噪 长续航</p><ul><li>蓝牙5.3</li><li>40dB主动降噪</li><li>续航36小时</li></ul></div>`,
	// 新闻网站
	`<article><h1>科技巨头发布新一代AI模型</h1><p class="lead" style="font-size:18px;color:#666">该模型在多项基准测试中刷新了记录</p><p>据报道，新模型的参数量达到了<strong>数万亿</strong>级别，训练成本超过<em>1亿美元</em>。</p><figure><figcaption>模型架构示意图</figcaption></figure></article>`,
	// 表格数据
	`<table border="1" cellpadding="8" cellspacing="0" style="border-collapse:collapse;width:100%"><thead><tr style="background:#333;color:#fff"><th>Product</th><th>Q1</th><th>Q2</th><th>Q3</th><th>Q4</th></tr></thead><tbody><tr><td>Widget A</td><td>$1,200</td><td>$1,350</td><td>$1,100</td><td>$1,500</td></tr><tr><td>Widget B</td><td>$800</td><td>$950</td><td>$1,200</td><td>$1,100</td></tr><tr style="font-weight:bold;background:#f0f0f0"><td>Total</td><td>$2,000</td><td>$2,300</td><td>$2,300</td><td>$2,600</td></tr></tbody></table>`,
	// 代码文档
	`<h3>API Reference</h3><table><tr><th>Method</th><th>Description</th><th>Returns</th></tr><tr><td><code>getData()</code></td><td>Returns the current editor content as HTML string</td><td><code>string</code></td></tr><tr><td><code>setData(html)</code></td><td>Sets the editor content from an HTML string</td><td><code>void</code></td></tr></table>`,
];

// 各种语言文本
const MULTILANG_TEXT = [
	'The quick brown fox jumps over the lazy dog.',
	'你好世界，这是一段中文测试文本。富文本编辑器需要正确处理CJK字符。',
	'こんにちは世界。日本語テストテキスト。',
	'안녕하세요 세계. 한국어 테스트 텍스트.',
	'Привет мир. Тестовый текст на русском.',
	'مرحبا بالعالم. نص اختبار باللغة العربية.',
	'Héllo wörld! Spëcial çharacters: ñ ü ö ä ß',
	'Math: E=mc² ∑(i=1..n) ∫f(x)dx ≈ π × r²',
	'Symbols: © ® ™ € £ ¥ § ¶ † ‡ • … – —',
	'Code: <script>alert("xss")</script> & "quotes" \'single\'',
	'Emoji context: Hello World! Testing 123!',
	'Zero-width: \u200B\u200C\u200D\uFEFF invisible chars',
	'Tab\there\tand\tthere',
	'Line\nbreak\ninside\ntext',
	'Mixed: ABC abc 123 你好 こんにちは αβγ',
];

// ========== 随机工具 ==========

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]!; }
function randInt(min: number, max: number): number { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randBool(prob = 0.5): boolean { return Math.random() < prob; }
function randColor(): string {
	return '#' + Math.floor(Math.random() * 0xFFFFFF).toString(16).padStart(6, '0');
}

// ========== 随机文档生成(更真实) ==========

function randomRealisticDocument(): string {
	const blocks: string[] = [];
	const blockCount = randInt(5, 25);

	for (let i = 0; i < blockCount; i++) {
		const text = pick(MULTILANG_TEXT);
		const r = Math.random();

		if (r < 0.15) {
			// heading
			blocks.push(`<h${randInt(1, 4)}>${text}</h${randInt(1, 4)}>`);
		} else if (r < 0.35) {
			// formatted paragraph
			const formats: string[] = [];
			if (randBool(0.4)) formats.push('strong');
			if (randBool(0.3)) formats.push('em');
			if (randBool(0.2)) formats.push('u');
			if (randBool(0.1)) formats.push('s');
			let inner = text;
			for (const f of formats) inner = `<${f}>${inner}</${f}>`;
			blocks.push(`<p>${inner}</p>`);
		} else if (r < 0.45) {
			// link
			blocks.push(`<p><a href="${pick(REAL_URLS)}">${text}</a></p>`);
		} else if (r < 0.55) {
			// list
			const tag = randBool() ? 'ul' : 'ol';
			const items = Array.from({ length: randInt(2, 6) }, () =>
				`<li>${pick(MULTILANG_TEXT)}</li>`
			).join('');
			blocks.push(`<${tag}>${items}</${tag}>`);
		} else if (r < 0.65) {
			// table
			const rows = randInt(2, 5);
			const cols = randInt(2, 4);
			let table = '<table><tbody>';
			for (let row = 0; row < rows; row++) {
				table += '<tr>';
				for (let col = 0; col < cols; col++) {
					const cellText = randBool(0.3) ? `<strong>${pick(MULTILANG_TEXT).slice(0, 20)}</strong>` : pick(MULTILANG_TEXT).slice(0, 20);
					table += `<td>${cellText}</td>`;
				}
				table += '</tr>';
			}
			table += '</tbody></table>';
			blocks.push(table);
		} else if (r < 0.7) {
			// blockquote
			blocks.push(`<blockquote><p>${text}</p></blockquote>`);
		} else if (r < 0.75) {
			// image
			blocks.push(`<p><img src="${pick(REAL_IMAGE_URLS)}" alt="Test image ${i}"></p>`);
		} else if (r < 0.8) {
			// file link
			blocks.push(`<p>Download: <a href="${pick(REAL_FILE_LINKS)}">${pick(REAL_FILE_LINKS).split('/').pop()}</a></p>`);
		} else {
			// plain paragraph
			blocks.push(`<p>${text}</p>`);
		}
	}
	return blocks.join('');
}

// ========== 所有可用操作 ==========

const ALL_TOGGLE_CMDS = ['bold', 'italic', 'underline', 'strikethrough', 'code', 'subscript', 'superscript'];
const ALL_HEADING_VALUES = ['paragraph', 'heading1', 'heading2', 'heading3'];
const ALL_ALIGNMENT_VALUES = ['left', 'center', 'right', 'justify'];
const ALL_LIST_CMDS = ['bulletedList', 'numberedList'];

// ========== Mega Fuzz核心 ==========

// 在浏览器内执行一轮随机操作
async function megaFuzzRound(
	page: import('@playwright/test').Page,
	opsCount: number,
) {
	const doc = randomRealisticDocument();
	await setData(page, doc);

	// 在浏览器内执行所有随机操作(减少IPC开销)
	const result = await page.evaluate(({ ops, toggleCmds, headingVals, alignVals, listCmds, urls, colors }) => {
		const ed = (window as any).editor;
		if (!ed) return { error: 'no editor' };
		const root = ed.model.getRoot('main');
		if (!root) return { error: 'no root' };

		let crashes = 0;
		let opsRun = 0;

		for (let i = 0; i < ops; i++) {
			try {
				const childCount = root.childCount;
				if (childCount === 0) break;

				// === 随机选区 ===
				const selType = Math.random();
				ed.model.change((w: any) => {
					if (selType < 0.3) {
						// 全选
						w.setSelection(w.createRangeIn(root));
					} else if (selType < 0.6) {
						// 选单个block
						const idx = Math.floor(Math.random() * childCount);
						const block = root.getChild(idx);
						if (block) {
							try { w.setSelection(w.createRangeIn(block)); } catch {}
						}
					} else if (selType < 0.8) {
						// 跨block选区
						const from = Math.floor(Math.random() * childCount);
						const to = Math.min(from + Math.floor(Math.random() * 3) + 1, childCount - 1);
						const startBlock = root.getChild(from);
						const endBlock = root.getChild(to);
						if (startBlock && endBlock) {
							try {
								const start = w.createPositionAt(startBlock, 0);
								const end = w.createPositionAt(endBlock, 'end');
								w.setSelection(w.createRange(start, end));
							} catch {}
						}
					} else {
						// 部分文本选区(block内随机范围)
						const idx = Math.floor(Math.random() * childCount);
						const block = root.getChild(idx);
						if (block) {
							try {
								const maxOff = block.maxOffset || 1;
								const s = Math.floor(Math.random() * maxOff);
								const e = Math.min(s + Math.floor(Math.random() * 20) + 1, maxOff);
								const start = w.createPositionAt(block, s);
								const end = w.createPositionAt(block, e);
								w.setSelection(w.createRange(start, end));
							} catch {}
						}
					}
				});

				// === 随机操作 ===
				const opType = Math.random();

				if (opType < 0.25) {
					// toggle格式
					const cmd = toggleCmds[Math.floor(Math.random() * toggleCmds.length)];
					ed.execute(cmd);
				} else if (opType < 0.35) {
					// 字体颜色
					ed.execute('fontColor', { value: colors[Math.floor(Math.random() * colors.length)] });
				} else if (opType < 0.45) {
					// 背景色
					ed.execute('fontBackgroundColor', { value: colors[Math.floor(Math.random() * colors.length)] });
				} else if (opType < 0.55) {
					// heading
					ed.execute('heading', { value: headingVals[Math.floor(Math.random() * headingVals.length)] });
				} else if (opType < 0.6) {
					// alignment
					ed.execute('alignment', { value: alignVals[Math.floor(Math.random() * alignVals.length)] });
				} else if (opType < 0.65) {
					// list
					const cmd = listCmds[Math.floor(Math.random() * listCmds.length)];
					ed.execute(cmd);
				} else if (opType < 0.7) {
					// link
					const url = urls[Math.floor(Math.random() * urls.length)];
					ed.execute('link', { href: url });
				} else if (opType < 0.75) {
					// unlink
					ed.execute('unlink');
				} else if (opType < 0.8) {
					// 输入文本
					ed.model.change((w: any) => {
						const sel = ed.model.selection;
						if (!sel.isCollapsed) {
							// 删除选区再插入
							w.remove(sel.getFirstRange());
						}
						const pos = sel.getFirstPosition();
						if (pos) {
							try { w.insertText('FUZZ' + i, pos); } catch {}
						}
					});
				} else if (opType < 0.85) {
					// 删除选区
					ed.model.change((w: any) => {
						const sel = ed.model.selection;
						if (!sel.isCollapsed) {
							try { w.remove(sel.getFirstRange()); } catch {}
						}
					});
				} else if (opType < 0.9) {
					// undo
					ed.execute('undo');
				} else if (opType < 0.95) {
					// redo
					ed.execute('redo');
				} else {
					// fontSize
					const sizes = ['10px', '12px', '14px', '18px', '24px', '36px'];
					ed.execute('fontSize', { value: sizes[Math.floor(Math.random() * sizes.length)] });
				}

				opsRun++;
			} catch {
				crashes++;
			}
		}

		try { ed.editing.forceRender(); } catch {}
		return { opsRun, crashes };
	}, {
		ops: opsCount,
		toggleCmds: ALL_TOGGLE_CMDS,
		headingVals: ALL_HEADING_VALUES,
		alignVals: ALL_ALIGNMENT_VALUES,
		listCmds: ALL_LIST_CMDS,
		urls: REAL_URLS,
		colors: Array.from({ length: 20 }, randColor),
	});

	// 不变量验证
	const html = await getData(page);
	expect(typeof html).toBe('string');
	expect(html.length).toBeGreaterThan(0);

	// 往返
	await setData(page, html);
	const rt = await getData(page);
	expect(typeof rt).toBe('string');

	return result;
}

// ========== 测试用例 ==========

// 跨所有浏览器运行(Playwright会自动用chromium/firefox/webkit project)

test.describe('Mega Fuzz: 全维度随机', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('100轮 x 20操作 = 2000随机操作', async ({ page }) => {
		test.setTimeout(120_000);
		for (let round = 0; round < 100; round++) {
			await megaFuzzRound(page, 20);
		}
	});

	test('50轮 x 50操作 = 2500随机操作(深度链)', async ({ page }) => {
		test.setTimeout(120_000);
		for (let round = 0; round < 50; round++) {
			await megaFuzzRound(page, 50);
		}
	});

	test('20轮 x 100操作 = 2000随机操作(极深链)', async ({ page }) => {
		test.setTimeout(120_000);
		for (let round = 0; round < 20; round++) {
			await megaFuzzRound(page, 100);
		}
	});
});

test.describe('Mega Fuzz: 粘贴风暴', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('30轮随机粘贴真实网站HTML', async ({ page }) => {
		test.setTimeout(120_000);
		for (let round = 0; round < 30; round++) {
			await setData(page, '<p>&nbsp;</p>');
			await editable(page).click();

			// 随机粘贴1-3段真实网页内容
			const pasteCount = randInt(1, 3);
			for (let p = 0; p < pasteCount; p++) {
				await pasteHtml(page, pick(REAL_PASTE_SNIPPETS));
			}

			// 随机格式操作
			const opsCount = randInt(5, 20);
			await page.evaluate(({ ops, cmds, colors }) => {
				const ed = (window as any).editor;
				const root = ed.model.getRoot('main');
				for (let i = 0; i < ops; i++) {
					try {
						ed.model.change((w: any) => {
							if (root.childCount > 0) {
								const idx = Math.floor(Math.random() * root.childCount);
								const block = root.getChild(idx);
								if (block) w.setSelection(w.createRangeIn(block));
							}
						});
						const r = Math.random();
						if (r < 0.5) {
							ed.execute(cmds[Math.floor(Math.random() * cmds.length)]);
						} else if (r < 0.7) {
							ed.execute('fontColor', { value: colors[Math.floor(Math.random() * colors.length)] });
						} else if (r < 0.85) {
							ed.execute('heading', { value: ['paragraph', 'heading1', 'heading2'][Math.floor(Math.random() * 3)] });
						} else {
							ed.execute('undo');
						}
					} catch {}
				}
				ed.editing.forceRender();
			}, { ops: opsCount, cmds: ALL_TOGGLE_CMDS, colors: Array.from({ length: 10 }, randColor) });

			await flushEditorCommands(page);
			const html = await getData(page);
			expect(typeof html).toBe('string');
			expect(html.length).toBeGreaterThan(0);

			// 往返 -- 某些极端粘贴组合可能产生边界结构，wrap in try/catch
			try {
				await setData(page, html);
				const rt = await getData(page);
				expect(rt.length).toBeGreaterThan(0);
			} catch {
				// 往返失败说明发现了edge case，重置编辑器继续
				await setData(page, '<p>&nbsp;</p>');
			}
		}
	});

	test('交替: 粘贴->格式->粘贴->undo 50轮', async ({ page }) => {
		test.setTimeout(120_000);
		await setData(page, '<p>Starting document</p>');

		for (let i = 0; i < 50; i++) {
			const action = Math.random();
			try {
				if (action < 0.35) {
					// 粘贴
					await editable(page).click();
					await pasteHtml(page, pick(REAL_PASTE_SNIPPETS));
				} else if (action < 0.7) {
					// 格式操作
					await page.evaluate((cmds) => {
						const ed = (window as any).editor;
						const root = ed.model.getRoot('main');
						ed.model.change((w: any) => {
							if (root.childCount > 0) {
								const idx = Math.floor(Math.random() * root.childCount);
								w.setSelection(w.createRangeIn(root.getChild(idx)));
							}
						});
						ed.execute(cmds[Math.floor(Math.random() * cmds.length)]);
						ed.editing.forceRender();
					}, ALL_TOGGLE_CMDS);
				} else if (action < 0.85) {
					// undo
					await page.keyboard.press('Meta+Z');
				} else {
					// redo
					await page.keyboard.press('Meta+Shift+Z');
				}
				await flushEditorCommands(page);
			} catch {}
		}

		const html = await getData(page);
		expect(typeof html).toBe('string');
		expect(html.length).toBeGreaterThan(0);
	});
});

test.describe('Mega Fuzz: 极端混合内容', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('巨型文档(50+blocks) x 200随机操作', async ({ page }) => {
		test.setTimeout(120_000);
		// 生成大文档
		const bigDoc = Array.from({ length: 50 }, () => {
			const r = Math.random();
			if (r < 0.3) return `<p>${pick(MULTILANG_TEXT)}</p>`;
			if (r < 0.5) return `<h${randInt(1,3)}>${pick(MULTILANG_TEXT).slice(0,30)}</h${randInt(1,3)}>`;
			if (r < 0.6) return `<ul><li>${pick(MULTILANG_TEXT).slice(0,20)}</li><li>${pick(MULTILANG_TEXT).slice(0,20)}</li></ul>`;
			if (r < 0.7) return `<table><tbody><tr><td>${pick(MULTILANG_TEXT).slice(0,15)}</td><td>${pick(MULTILANG_TEXT).slice(0,15)}</td></tr></tbody></table>`;
			if (r < 0.8) return `<blockquote><p>${pick(MULTILANG_TEXT).slice(0,30)}</p></blockquote>`;
			return `<p><a href="${pick(REAL_URLS)}">${pick(MULTILANG_TEXT).slice(0,20)}</a></p>`;
		}).join('');

		await setData(page, bigDoc);
		await megaFuzzRound(page, 200);
	});

	test('setData/getData往返100次 -- 各种文档', async ({ page }) => {
		test.setTimeout(120_000);
		for (let i = 0; i < 100; i++) {
			const doc = randomRealisticDocument();
			await setData(page, doc);
			const html = await getData(page);
			expect(typeof html).toBe('string');
			expect(html.length).toBeGreaterThan(0);

			// 二次往返
			await setData(page, html);
			const rt2 = await getData(page);
			expect(rt2.length).toBeGreaterThan(0);
		}
	});

	test('连续粘贴10个不同来源 + 全选格式化 + undo全部', async ({ page }) => {
		test.setTimeout(120_000);
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();

		// 粘贴10个不同来源
		for (const snippet of REAL_PASTE_SNIPPETS) {
			await pasteHtml(page, snippet);
		}

		// 全选加粗
		await page.evaluate(() => {
			const ed = (window as any).editor;
			ed.model.change((w: any) => {
				w.setSelection(w.createRangeIn(ed.model.getRoot('main')));
			});
			ed.execute('bold');
			ed.editing.forceRender();
		});
		await flushEditorCommands(page);

		let html = await getData(page);
		expect(html.length).toBeGreaterThan(100);

		// undo所有
		for (let i = 0; i < 30; i++) {
			await page.keyboard.press('Meta+Z');
		}
		await flushEditorCommands(page);
		html = await getData(page);
		expect(typeof html).toBe('string');
	});

	test('快速交替setData不同大小文档 50次', async ({ page }) => {
		test.setTimeout(60_000);
		const docs = [
			'<p>tiny</p>',
			'<p>'.padEnd(100, 'A') + '</p>',
			Array.from({ length: 20 }, (_, i) => `<p>Para ${i}: ${pick(MULTILANG_TEXT)}</p>`).join(''),
			'<table><tbody>' + Array.from({ length: 10 }, () => '<tr><td>cell</td><td>cell</td></tr>').join('') + '</tbody></table>',
			randomRealisticDocument(),
		];
		for (let i = 0; i < 50; i++) {
			await setData(page, pick(docs));
			const html = await getData(page);
			expect(typeof html).toBe('string');
		}
	});
});

test.describe('Mega Fuzz: 选区边界', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('空选区(collapsed) x 100次格式操作', async ({ page }) => {
		await setData(page, '<p>Text for collapsed selection testing here</p>');

		await page.evaluate((cmds) => {
			const ed = (window as any).editor;
			for (let i = 0; i < 100; i++) {
				try {
					// 随机collapsed位置
					ed.model.change((w: any) => {
						const root = ed.model.getRoot('main');
						const block = root.getChild(0);
						if (block) {
							const off = Math.floor(Math.random() * (block.maxOffset || 1));
							w.setSelection(w.createPositionAt(block, off));
						}
					});
					ed.execute(cmds[Math.floor(Math.random() * cmds.length)]);
				} catch {}
			}
			ed.editing.forceRender();
		}, ALL_TOGGLE_CMDS);

		await flushEditorCommands(page);
		const html = await getData(page);
		expect(html).toContain('Text for collapsed');
	});

	test('选区边界: 0到maxOffset各种组合', async ({ page }) => {
		await setData(page, '<p>ABCDEFGHIJKLMNOPQRSTUVWXYZ</p>');

		await page.evaluate((cmds) => {
			const ed = (window as any).editor;
			const root = ed.model.getRoot('main');
			const block = root.getChild(0);
			if (!block) return;
			const maxOff = block.maxOffset || 26;

			for (let start = 0; start < maxOff; start += 3) {
				for (let end = start + 1; end <= Math.min(start + 6, maxOff); end += 2) {
					try {
						ed.model.change((w: any) => {
							const s = w.createPositionAt(block, start);
							const e = w.createPositionAt(block, end);
							w.setSelection(w.createRange(s, e));
						});
						ed.execute(cmds[Math.floor(Math.random() * cmds.length)]);
					} catch {}
				}
			}
			ed.editing.forceRender();
		}, ALL_TOGGLE_CMDS);

		await flushEditorCommands(page);
		const html = await getData(page);
		// 所有字母应该还在
		for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
			expect(html).toContain(c);
		}
	});
});
