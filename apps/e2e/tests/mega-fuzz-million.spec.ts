// SPDX-License-Identifier: MIT
// 百万级全命令Fuzz -- 动态发现编辑器所有命令，全随机跑到海枯石烂
// 跨全部浏览器引擎(Chromium/Firefox/WebKit)
// 用于后台长时间运行: npx playwright test mega-fuzz-million.spec.ts --timeout=0

import { test, expect } from '@playwright/test';
import {
	waitForClassicEditor,
	setData,
	getData,
	flushEditorCommands,
	pasteHtml,
	editable,
} from './helpers/classic-editor.js';
import {
	assertFuzzRoundHealth,
	assertNoFailures,
	assertHtmlSanity,
	assertNoConsoleErrors,
	attachPageDiagnostics,
	type FuzzFailure,
} from './helpers/fuzz-harness.js';

const MEGA_FUZZ = process.env.MEGA_FUZZ === '1';

// ========== 真实素材 ==========

const REAL_URLS = [
	'https://github.com/reference-editor/reference-editor',
	'https://stackoverflow.com/questions/tagged/reference-editor',
	'https://developer.mozilla.org/en-US/docs/Web/API/Selection',
	'https://en.wikipedia.org/wiki/WYSIWYG',
	'https://www.google.com/search?q=rich+text+editor',
	'https://news.ycombinator.com/item?id=12345',
	'https://arxiv.org/abs/2301.00001',
	'https://www.npmjs.com/package/prosemirror',
	'https://docs.google.com/document/d/1234567890',
	'https://cdn.example.com/assets/report-2024.pdf',
	'https://drive.google.com/file/d/abc123/view',
	'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
	'https://twitter.com/elonmusk/status/123456789',
	'https://medium.com/@author/article-title-abcdef',
];

const REAL_IMAGE_URLS = [
	'https://picsum.photos/200/300',
	'https://picsum.photos/400/200',
	'https://picsum.photos/600/400',
	'https://placehold.co/150x150',
	'https://placehold.co/800x600',
	'https://placehold.co/300x300/orange/white',
	'https://dummyimage.com/640x480/333/fff',
];

const PASTE_SNIPPETS = [
	// GitHub
	`<h2>Getting Started</h2><pre><code>npm install @editor-clone/core @editor-clone/engine</code></pre><p>Import and create:</p><pre><code class="language-typescript">import { ClassicEditor } from '@editor-clone/editor-classic';\nconst editor = await ClassicEditor.create(element);</code></pre>`,
	// StackOverflow
	`<div class="s-prose"><p>To handle <code>contenteditable</code> properly, you need to:</p><ol><li>Listen for <code>input</code> events</li><li>Use <code>MutationObserver</code> for DOM changes</li><li>Normalize the selection after each mutation</li></ol><p>Here's a working example:</p><pre><code>document.querySelector('[contenteditable]').addEventListener('input', e =&gt; {\n  console.log(e.target.innerHTML);\n});</code></pre></div>`,
	// Wikipedia
	`<p>A <b>rich text editor</b> (<b>RTE</b>), also known as an online rich-text editor, or a <b>WYSIWYG editor</b>, is the <a href="/wiki/User_interface">user interface</a> component that allows editing of <a href="/wiki/Rich_text">rich text</a> within web browsers. The editor converts text formatting input into valid <a href="/wiki/HTML">HTML</a> markup, which can be stored and displayed.</p><h3><span>History</span></h3><p>The first rich text editors for the web appeared in the early 2000s, with projects like <a href="/wiki/TinyMCE">TinyMCE</a> (2004) and <a href="/wiki/Reference Editor">Reference Editor</a> (2003).</p>`,
	// Google Docs
	`<meta charset="utf-8"><b style="font-weight:normal" id="docs-internal-guid-xyz"><span style="font-size:18pt;font-family:'Google Sans',sans-serif;color:#1a73e8;font-weight:700">Q3 2024 OKR Review</span><br><br><span style="font-size:11pt;font-family:Arial;font-weight:700">Objective 1: Improve Editor Performance</span><br><span style="font-size:11pt;font-family:Arial">Key Result 1.1: Reduce initial load time to under 500ms ✅</span><br><span style="font-size:11pt;font-family:Arial">Key Result 1.2: Achieve 60fps during continuous typing ✅</span><br><span style="font-size:11pt;font-family:Arial;color:#d93025">Key Result 1.3: Memory usage under 50MB for 10K word documents ❌</span></b>`,
	// MS Word
	`<p class="MsoNormal" style="margin:0;line-height:150%"><b><span style="font-size:14.0pt;line-height:150%;font-family:'Calibri',sans-serif">CONFIDENTIAL - Board Meeting Minutes</span></b></p><p class="MsoNormal"><span style="font-size:11.0pt;font-family:'Calibri'">Date: September 15, 2024</span></p><p class="MsoNormal"><span style="font-size:11.0pt;font-family:'Calibri'">Attendees: J. Smith (Chair), A. Johnson, M. Williams, R. Brown</span></p><table class="MsoTableGrid" border="1" cellpadding="0" cellspacing="0"><tr><td style="padding:3pt"><p class="MsoNormal"><b>Action Item</b></p></td><td style="padding:3pt"><p class="MsoNormal"><b>Owner</b></p></td><td style="padding:3pt"><p class="MsoNormal"><b>Due Date</b></p></td></tr><tr><td style="padding:3pt"><p class="MsoNormal">Review Q4 budget</p></td><td style="padding:3pt"><p class="MsoNormal">A. Johnson</p></td><td style="padding:3pt"><p class="MsoNormal">Oct 1</p></td></tr></table>`,
	// 淘宝
	`<div style="text-align:center"><img src="https://placehold.co/600x300" style="max-width:100%"><h2 style="color:#ff4400;font-size:28px;margin:10px 0">双十一超级大促</h2><p style="font-size:36px;color:#ff0000;font-weight:bold">¥ 99.00 <span style="font-size:14px;color:#999;text-decoration:line-through">¥399.00</span></p><ul style="text-align:left;padding:0 40px"><li style="color:#333">顺丰包邮 全国配送</li><li style="color:#333">7天无理由退换</li><li style="color:#333">正品保证 假一赔十</li></ul></div>`,
	// MDN文档
	`<div class="section-content"><h2 id="syntax">Syntax</h2><pre class="brush: js notranslate"><code>document.execCommand(aCommandName, aShowDefaultUI, aValueArgument)</code></pre><h3 id="parameters">Parameters</h3><dl><dt><code>aCommandName</code></dt><dd><p>A string specifying the name of the command to execute. See <a href="#commands">Commands</a> for a list.</p></dd><dt><code>aShowDefaultUI</code></dt><dd><p>A boolean indicating whether the default user interface should be shown.</p></dd></dl><div class="notecard warning"><p><strong>Warning:</strong> This feature is <strong>deprecated</strong>.</p></div></div>`,
	// Notion
	`<div><h1>Project Roadmap 2025</h1><div style="display:flex;gap:10px"><div style="background:#f0f0f0;padding:10px;border-radius:8px;flex:1"><h3>🎯 Q1</h3><ul><li>Launch v2.0</li><li>Mobile app beta</li></ul></div><div style="background:#e8f5e9;padding:10px;border-radius:8px;flex:1"><h3>🚀 Q2</h3><ul><li>API v3</li><li>Enterprise features</li></ul></div></div><blockquote style="border-left:3px solid #6c5ce7;padding-left:12px;color:#636e72"><p>Focus on quality over quantity this year.</p></blockquote></div>`,
	// 数学公式
	`<p>The quadratic formula is: <span class="math">x = (-b ± √(b²-4ac)) / 2a</span></p><p>For the equation <code>2x² + 3x - 5 = 0</code>, we get:</p><ul><li>a = 2, b = 3, c = -5</li><li>Discriminant: Δ = 9 + 40 = 49</li><li>x₁ = (-3 + 7) / 4 = 1</li><li>x₂ = (-3 - 7) / 4 = -2.5</li></ul>`,
	// 邮件HTML
	`<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto"><tr><td style="background:#4A90D9;padding:20px;text-align:center;color:white"><h1 style="margin:0;font-family:Arial">Welcome to Our Platform!</h1></td></tr><tr><td style="padding:20px;font-family:Arial"><p>Hi there,</p><p>Thank you for signing up. Here's what you can do:</p><ol><li><strong>Create</strong> - Build beautiful documents</li><li><strong>Collaborate</strong> - Work with your team in real-time</li><li><strong>Share</strong> - Publish anywhere with one click</li></ol><p style="text-align:center"><a href="https://example.com" style="background:#4A90D9;color:white;padding:12px 24px;text-decoration:none;border-radius:4px;display:inline-block">Get Started</a></p></td></tr></table>`,
];

const MULTILANG = [
	'The quick brown fox jumps over the lazy dog.',
	'你好世界，这是中文测试文本。富文本编辑器需要正确处理CJK字符。',
	'こんにちは世界。日本語テストテキスト。リッチテキストエディタ。',
	'안녕하세요 세계. 한국어 테스트 텍스트. 리치 텍스트 편집기.',
	'Привет мир. Тестовый текст на русском языке.',
	'مرحبا بالعالم. نص اختبار باللغة العربية. محرر النصوص الغنية.',
	'Héllo wörld! Spëcial çharacters: ñ ü ö ä ß é à ê î ô û',
	'Math: E=mc² ∑(i=1..n) ∫f(x)dx ≈ π × r² ∞ ≠ ≤ ≥',
	'Symbols: © ® ™ € £ ¥ § ¶ † ‡ • … – — ‰ ‱',
	'Mixed 混合 テスト тест اختبار 123 !@#$%^&*()',
	'Lorem ipsum dolor sit amet, consectetur adipiscing elit.',
	'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
	'', // empty
	' ', // space only
	'A', // single char
	'A'.repeat(500), // long text
];

// ========== 工具 ==========
function pick<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]!; }
function randInt(a: number, b: number) { return Math.floor(Math.random() * (b - a + 1)) + a; }
function randColor() { return '#' + Math.floor(Math.random() * 0xFFFFFF).toString(16).padStart(6, '0'); }

function randomDoc(): string {
	const blocks: string[] = [];
	for (let i = 0; i < randInt(3, 30); i++) {
		const text = pick(MULTILANG);
		const r = Math.random();
		if (r < 0.12) blocks.push(`<h${randInt(1,4)}>${text}</h${randInt(1,4)}>`);
		else if (r < 0.22) blocks.push(`<p><strong>${text}</strong></p>`);
		else if (r < 0.30) blocks.push(`<p><em><u>${text}</u></em></p>`);
		else if (r < 0.38) blocks.push(`<p><a href="${pick(REAL_URLS)}">${text}</a></p>`);
		else if (r < 0.46) {
			const items = Array.from({length: randInt(1,5)}, () => `<li>${pick(MULTILANG)}</li>`).join('');
			blocks.push(`<${pick(['ul','ol'])}>${items}</${pick(['ul','ol'])}>`);
		} else if (r < 0.54) {
			const rows = Array.from({length: randInt(1,4)}, () =>
				'<tr>' + Array.from({length: randInt(2,4)}, () => `<td>${pick(MULTILANG).slice(0,15)}</td>`).join('') + '</tr>'
			).join('');
			blocks.push(`<table><tbody>${rows}</tbody></table>`);
		} else if (r < 0.58) blocks.push(`<blockquote><p>${text}</p></blockquote>`);
		else if (r < 0.62) blocks.push(`<pre><code>${text}</code></pre>`);
		else if (r < 0.65) blocks.push(`<p><img src="${pick(REAL_IMAGE_URLS)}" alt="img${i}"></p>`);
		else if (r < 0.68) blocks.push(`<hr>`);
		else blocks.push(`<p>${text}</p>`);
	}
	return blocks.join('');
}

// ========== 核心: 浏览器内全命令fuzz ==========

// 在page.evaluate内跑N轮, 每轮M个随机操作
// 动态发现编辑器中所有注册命令
export async function runFuzzInBrowser(
	page: import('@playwright/test').Page,
	totalOps: number,
	docResetEvery: number,
	consoleErrors: string[] = [],
) {
	// 先获取所有注册命令名
	const allCommands = await page.evaluate(() => {
		const ed = (window as any).editor;
		if (!ed?.commands?._commands) return [];
		return Array.from((ed.commands._commands as Map<string, any>).keys());
	});

	// 分类命令
	const safeToggle = allCommands.filter(c =>
		['bold','italic','underline','strikethrough','code','subscript','superscript',
		 'removeFormat','selectAll'].includes(c)
	);
	const headingCmds = allCommands.filter(c => c === 'heading');
	const alignCmds = allCommands.filter(c => c === 'alignment');
	const listCmds = allCommands.filter(c => ['bulletedList','numberedList','todoList'].includes(c));
	const tableCmds = allCommands.filter(c =>
		['insertTable','deleteTableColumn','deleteTableRow','insertTableColumnLeft',
		 'insertTableColumnRight','insertTableRowAbove','insertTableRowBelow',
		 'mergeTableCells','splitTableCell','toggleTableHeaderRow',
		 'toggleTableCaption','selectTableColumn','selectTableRow',
		 'cellProperties','tableProperties'].includes(c)
	);
	const indentCmds = allCommands.filter(c => ['indent','outdent'].includes(c));
	const linkCmds = allCommands.filter(c => ['link','unlink'].includes(c));
	const insertCmds = allCommands.filter(c =>
		['blockQuote','codeBlock','horizontalLine','insertHardBreak',
		 'pageBreak','insertDetails','insertAdmonition','insertFootnote',
		 'htmlEmbed','insertTableOfContents','bookmark'].includes(c)
	);
	const histCmds = allCommands.filter(c => ['undo','redo'].includes(c));
	const fontCmds = allCommands.filter(c =>
		['fontColor','fontBackgroundColor','fontSize','fontFamily','lineHeight'].includes(c)
	);
	const findCmds = allCommands.filter(c => ['find','findReplace'].includes(c));
	const blockCmds = allCommands.filter(c =>
		['blockToolbarDuplicate','copySelectedBlocks','deleteSelectedBlocks',
		 'moveSelectedBlocksUp','moveSelectedBlocksDown','selectBlock',
		 'selectNextBlock','selectPreviousBlock'].includes(c)
	);
	const imgCmds = allCommands.filter(c =>
		['imageAltText','imageStyle','toggleImageCaption','resizeImage'].includes(c)
	);
	const styleCmds = allCommands.filter(c => ['style','textPartLanguage','specialCharacters','emoji'].includes(c));
	const sourceCmds = allCommands.filter(c => ['sourceEditing','showBlocks','invisibleCharacters'].includes(c));

	const cmdReport = {
		total: allCommands.length,
		categories: {
			toggle: safeToggle.length,
			heading: headingCmds.length,
			align: alignCmds.length,
			list: listCmds.length,
			table: tableCmds.length,
			indent: indentCmds.length,
			link: linkCmds.length,
			insert: insertCmds.length,
			history: histCmds.length,
			font: fontCmds.length,
			find: findCmds.length,
			block: blockCmds.length,
			image: imgCmds.length,
			style: styleCmds.length,
			source: sourceCmds.length,
		},
		allNames: allCommands,
	};

	// 在浏览器内跑fuzz循环
	let roundsDone = 0;
	let opsDone = 0;
	const allFailures: FuzzFailure[] = [];
	const opsPerRound = docResetEvery;
	const rounds = Math.ceil(totalOps / opsPerRound);

	for (let round = 0; round < rounds; round++) {
		const doc = randomDoc();
		await setData(page, doc);

		const result = await page.evaluate(({
			ops, toggle, heading, align, list, table, indent, link, insert,
			hist, font, find, block, img, style, source, urls, colors,
			headingVals, alignVals, fontSizes, lineHeights, roundIndex,
		}) => {
			const ed = (window as any).editor;
			if (!ed) return { ops: 0, failures: [] as FuzzFailure[] };
			const root = ed.model.getRoot('main');
			const failures: FuzzFailure[] = [];

			function tryExecute(step: number, cmd: string, payload?: unknown): void {
				if (!ed.commands?.has?.(cmd)) return;
				const command = ed.commands.get(cmd);
				if (command?.isEnabled === false) return;
				try {
					if (payload !== undefined) ed.execute(cmd, payload);
					else ed.execute(cmd);
				} catch (error) {
					failures.push({ step, op: 'execute', command: cmd, payload, error: String(error) });
				}
			}

			function tryModelChange(step: number, fn: (w: any) => void): void {
				try {
					ed.model.change(fn);
				} catch (error) {
					failures.push({ step, op: 'modelChange', error: String(error) });
				}
			}

			let ran = 0;

			for (let i = 0; i < ops; i++) {
				const step = roundIndex * ops + i;
				if (!root || root.childCount === 0) break;

				// 随机选区
				const sel = Math.random();
				tryModelChange(step, (w: any) => {
					if (sel < 0.2) {
						w.setSelection(w.createRangeIn(root));
					} else if (sel < 0.5) {
						const idx = Math.floor(Math.random() * root.childCount);
						const b = root.getChild(idx);
						if (b) w.setSelection(w.createRangeIn(b));
					} else if (sel < 0.7) {
						const f = Math.floor(Math.random() * root.childCount);
						const t = Math.min(f + Math.floor(Math.random() * 4), root.childCount - 1);
						const sb = root.getChild(f), eb = root.getChild(t);
						if (sb && eb) w.setSelection(w.createRange(
							w.createPositionAt(sb, 0), w.createPositionAt(eb, 'end')
						));
					} else if (sel < 0.85) {
						const idx = Math.floor(Math.random() * root.childCount);
						const b = root.getChild(idx);
						if (b) {
							const mo = b.maxOffset || 1;
							const s = Math.floor(Math.random() * mo);
							const e = Math.min(s + Math.floor(Math.random() * 30) + 1, mo);
							w.setSelection(w.createRange(
								w.createPositionAt(b, s), w.createPositionAt(b, e)
							));
						}
					} else {
						const idx = Math.floor(Math.random() * root.childCount);
						const b = root.getChild(idx);
						if (b) w.setSelection(w.createPositionAt(b, Math.random() > 0.5 ? 0 : 'end'));
					}
				});

				const op = Math.random();

				if (op < 0.20 && toggle.length) {
					tryExecute(step, toggle[Math.floor(Math.random() * toggle.length)]!);
				} else if (op < 0.28 && font.length) {
					const fc = font[Math.floor(Math.random() * font.length)]!;
					if (fc === 'fontColor' || fc === 'fontBackgroundColor')
						tryExecute(step, fc, colors[Math.floor(Math.random() * colors.length)]);
					else if (fc === 'fontSize')
						tryExecute(step, fc, fontSizes[Math.floor(Math.random() * fontSizes.length)]);
					else if (fc === 'lineHeight')
						tryExecute(step, fc, lineHeights[Math.floor(Math.random() * lineHeights.length)]);
					else
						tryExecute(step, fc, { value: 'Arial' });
				} else if (op < 0.34 && heading.length) {
					tryExecute(step, 'heading', headingVals[Math.floor(Math.random() * headingVals.length)]);
				} else if (op < 0.38 && align.length) {
					tryExecute(step, 'alignment', alignVals[Math.floor(Math.random() * alignVals.length)]);
				} else if (op < 0.44 && list.length) {
					tryExecute(step, list[Math.floor(Math.random() * list.length)]!);
				} else if (op < 0.50 && table.length) {
					tryExecute(step, table[Math.floor(Math.random() * table.length)]!);
				} else if (op < 0.54 && indent.length) {
					tryExecute(step, indent[Math.floor(Math.random() * indent.length)]!);
				} else if (op < 0.60 && link.length) {
					if (Math.random() > 0.5)
						tryExecute(step, 'link', { href: urls[Math.floor(Math.random() * urls.length)] });
					else
						tryExecute(step, 'unlink');
				} else if (op < 0.65 && insert.length) {
					tryExecute(step, insert[Math.floor(Math.random() * insert.length)]!);
				} else if (op < 0.72 && hist.length) {
					tryExecute(step, hist[Math.floor(Math.random() * hist.length)]!);
				} else if (op < 0.76 && block.length) {
					tryExecute(step, block[Math.floor(Math.random() * block.length)]!);
				} else if (op < 0.80) {
					tryModelChange(step, (w: any) => {
						const s = ed.model.selection;
						if (!s.isCollapsed) w.remove(s.getFirstRange());
						const p = s.getFirstPosition();
						if (p) w.insertText('F' + i, p);
					});
				} else if (op < 0.84 && source.length) {
					tryExecute(step, 'undo');
				} else if (op < 0.88) {
					tryModelChange(step, (w: any) => {
						const s = ed.model.selection;
						if (!s.isCollapsed) w.remove(s.getFirstRange());
					});
				} else if (op < 0.92 && find.length) {
					tryExecute(step, 'find', 'test');
				} else if (op < 0.96 && img.length) {
					tryExecute(step, img[Math.floor(Math.random() * img.length)]!);
				}

				ran++;
			}

			try { ed.editing.forceRender(); } catch (error) {
				failures.push({ step: roundIndex * ops + ops, op: 'forceRender', error: String(error) });
			}
			return { ops: ran, failures };
		}, {
			ops: opsPerRound,
			toggle: safeToggle,
			heading: headingCmds,
			align: alignCmds,
			list: listCmds,
			table: tableCmds,
			indent: indentCmds,
			link: linkCmds,
			insert: insertCmds,
			hist: histCmds,
			font: fontCmds,
			find: findCmds,
			block: blockCmds,
			img: imgCmds,
			style: styleCmds,
			source: sourceCmds,
			urls: REAL_URLS,
			colors: Array.from({ length: 30 }, randColor),
			headingVals: ['paragraph', 'heading1', 'heading2', 'heading3', 'heading4'],
			alignVals: ['left', 'center', 'right', 'justify'],
			fontSizes: ['10px', '12px', '14px', '16px', '18px', '24px', '36px', '48px'],
			lineHeights: ['1', '1.2', '1.5', '1.8', '2', '2.5', '3'],
			roundIndex: round,
		});

		opsDone += result.ops;
		roundsDone++;
		allFailures.push(...result.failures);
		assertNoFailures(result.failures, `mega-fuzz round ${round + 1}`);
		await assertFuzzRoundHealth(page, consoleErrors);
	}

	return { roundsDone, opsDone, cmdReport, failures: allFailures };
}

// ========== 粘贴fuzz ==========

async function runPasteFuzz(page: import('@playwright/test').Page, rounds: number, consoleErrors: string[]) {
	const allFailures: FuzzFailure[] = [];
	for (let i = 0; i < rounds; i++) {
		await setData(page, '<p>&nbsp;</p>');
		await editable(page).click();

		for (let p = 0; p < randInt(1, 3); p++) {
			await pasteHtml(page, pick(PASTE_SNIPPETS));
		}

		const result = await page.evaluate(({ cmds, urls, colors, roundIndex }) => {
			const ed = (window as any).editor;
			const failures: FuzzFailure[] = [];
			const root = ed.model.getRoot('main');

			function tryExecute(step: number, cmd: string, payload?: unknown): void {
				if (!ed.commands?.has?.(cmd)) return;
				const command = ed.commands.get(cmd);
				if (command?.isEnabled === false) return;
				try {
					if (payload !== undefined) ed.execute(cmd, payload);
					else ed.execute(cmd);
				} catch (error) {
					failures.push({ step, op: 'execute', command: cmd, payload, error: String(error) });
				}
			}

			for (let j = 0; j < 20; j++) {
				const step = roundIndex * 20 + j;
				try {
					ed.model.change((w: any) => {
						if (root.childCount > 0) {
							const idx = Math.floor(Math.random() * root.childCount);
							const b = root.getChild(idx);
							if (b) w.setSelection(w.createRangeIn(b));
						}
					});
				} catch (error) {
					failures.push({ step, op: 'modelChange', error: String(error) });
				}
				const r = Math.random();
				if (r < 0.3) tryExecute(step, cmds[Math.floor(Math.random() * cmds.length)]!);
				else if (r < 0.5) tryExecute(step, 'fontColor', { value: colors[Math.floor(Math.random() * colors.length)] });
				else if (r < 0.65) tryExecute(step, 'heading', ['paragraph','heading1','heading2'][Math.floor(Math.random()*3)]);
				else if (r < 0.75) tryExecute(step, 'link', { href: urls[Math.floor(Math.random() * urls.length)] });
				else if (r < 0.85) tryExecute(step, 'undo');
				else tryExecute(step, 'redo');
			}
			try {
				ed.editing.forceRender();
			} catch (error) {
				failures.push({ step: roundIndex * 20 + 20, op: 'forceRender', error: String(error) });
			}
			return failures;
		}, {
			cmds: ['bold','italic','underline','strikethrough','removeFormat','blockQuote','codeBlock'],
			urls: REAL_URLS,
			colors: Array.from({length: 10}, randColor),
			roundIndex: i,
		});

		allFailures.push(...result);
		assertNoFailures(result, `paste-fuzz round ${i + 1}`);
		await assertFuzzRoundHealth(page, consoleErrors);
	}
	return allFailures;
}

// ========== 测试套件 ==========

test.describe('百万级Fuzz: 全命令随机', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('strict smoke: 500 ops with zero recorded failures', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		const result = await runFuzzInBrowser(page, 500, 50, consoleErrors);
		expect(result.opsDone).toBeGreaterThan(400);
		assertNoFailures(result.failures);
	});
});

(MEGA_FUZZ ? test.describe : test.describe.skip)('百万级Fuzz: 全命令随机 (overnight)', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('1M ops: 10000轮 x 100操作', async ({ page }) => {
		test.setTimeout(0);
		const { consoleErrors } = attachPageDiagnostics(page);
		const result = await runFuzzInBrowser(page, 1_000_000, 100, consoleErrors);
		expect(result.opsDone).toBeGreaterThan(500_000);
		assertNoFailures(result.failures);
		console.log(`[1M] rounds=${result.roundsDone} ops=${result.opsDone} commands=${result.cmdReport.total}`);
		console.log(`[1M] categories:`, JSON.stringify(result.cmdReport.categories));
	});

	test('5M ops: 50000轮 x 100操作', async ({ page }) => {
		test.setTimeout(0);
		const { consoleErrors } = attachPageDiagnostics(page);
		const result = await runFuzzInBrowser(page, 5_000_000, 100, consoleErrors);
		expect(result.opsDone).toBeGreaterThan(2_000_000);
		assertNoFailures(result.failures);
		console.log(`[5M] rounds=${result.roundsDone} ops=${result.opsDone}`);
	});

	test('10M ops: 100000轮 x 100操作', async ({ page }) => {
		test.setTimeout(0);
		const { consoleErrors } = attachPageDiagnostics(page);
		const result = await runFuzzInBrowser(page, 10_000_000, 100, consoleErrors);
		expect(result.opsDone).toBeGreaterThan(5_000_000);
		assertNoFailures(result.failures);
		console.log(`[10M] rounds=${result.roundsDone} ops=${result.opsDone}`);
	});
});

test.describe('百万级Fuzz: 粘贴风暴', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('strict smoke: 20 paste rounds', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		const failures = await runPasteFuzz(page, 20, consoleErrors);
		assertNoFailures(failures);
	});
});

(MEGA_FUZZ ? test.describe : test.describe.skip)('百万级Fuzz: 粘贴风暴 (overnight)', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('100000轮真实网站粘贴 + 格式操作', async ({ page }) => {
		test.setTimeout(0);
		const { consoleErrors } = attachPageDiagnostics(page);
		const failures = await runPasteFuzz(page, 100_000, consoleErrors);
		assertNoFailures(failures);
	});
});

test.describe('百万级Fuzz: 往返稳定性', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('strict smoke: 50 random setData/getData round trips', async ({ page }) => {
		const { consoleErrors } = attachPageDiagnostics(page);
		for (let i = 0; i < 50; i++) {
			const doc = randomDoc();
			await setData(page, doc);
			const html = await getData(page);
			assertHtmlSanity(html);
			await assertFuzzRoundHealth(page, consoleErrors);
		}
	});
});

(MEGA_FUZZ ? test.describe : test.describe.skip)('百万级Fuzz: 往返稳定性 (overnight)', () => {
	test.beforeEach(async ({ page }) => {
		await waitForClassicEditor(page);
	});

	test('1000000次 setData/getData 随机文档往返', async ({ page }) => {
		test.setTimeout(0);
		const { consoleErrors } = attachPageDiagnostics(page);
		for (let i = 0; i < 1_000_000; i++) {
			const doc = randomDoc();
			await setData(page, doc);
			const html = await getData(page);
			assertHtmlSanity(html);
			await setData(page, html);
			const roundTripped = await getData(page);
			assertHtmlSanity(roundTripped);
			expect(roundTripped, `setData(getData()) must be idempotent at iteration ${i}`).toBe(html);
			if (i % 10_000 === 0) assertNoConsoleErrors(consoleErrors);
			if (i % 50_000 === 0) console.log(`[往返] ${i}/1000000`);
		}
	});
});

