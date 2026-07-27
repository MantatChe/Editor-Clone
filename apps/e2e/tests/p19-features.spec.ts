// SPDX-License-Identifier: MIT

import { expect, type Page, test } from '@playwright/test';
import {
	CLASSIC_DEMO,
	editable,
	expectEditorHtmlIsParseable,
	flushEditorCommands,
	getData,
	pastePlainText,
	selectToolbarOption,
	setData,
	setSelectionInBlock,
	waitForClassicEditor,
} from './helpers/classic-editor.js';
import { clampFeatureRounds, featureRoundSuffix } from './helpers/repeated-matrix.js';

const P19_FEATURE_ROUNDS = clampFeatureRounds(
	Number(process.env.P19_FEATURE_ROUNDS ?? process.env.P_ALL_FEATURE_ROUNDS ?? 10),
);
const P19_DEMO = `${CLASSIC_DEMO}?probes=1`;

interface P19BrowserProbe {
	readonly id: string;
	readonly phase: string;
	readonly slice: string;
	readonly title: string;
	run(page: Page): Promise<void>;
}

interface HighlightSnapshot {
	readonly status: string | null;
	readonly entries: number;
	readonly totalRanges: number;
	readonly names: readonly string[];
}

async function bootPhase19Editor(page: Page): Promise<void> {
	await waitForClassicEditor(page, P19_DEMO);
}

async function executeEditor<T>(page: Page, command: string, payload?: unknown): Promise<T> {
	return page.evaluate(
		([name, options]) => {
			const editor = (window as Window & { editor: { execute: (command: string, value?: unknown) => unknown } })
				.editor;
			return editor.execute(name as string, options);
		},
		[command, payload],
	) as Promise<T>;
}

async function getFirstModelBlock(page: Page): Promise<{
	name: string;
	language: string | null;
	title: string | null;
	lineNumbers: boolean;
}> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					model: {
						getRoot: (name: string) => {
							getChild: (index: number) => { name: string; getAttribute: (key: string) => unknown };
						} | null;
					};
				};
			}
		).editor;
		const block = editor.model.getRoot('main')!.getChild(0);
		const language = block.getAttribute('language');
		const title = block.getAttribute('codeTitle');
		return {
			name: block.name,
			language: typeof language === 'string' ? language : null,
			title: typeof title === 'string' ? title : null,
			lineNumbers: block.getAttribute('codeLineNumbers') === true,
		};
	});
}

async function getMathModelSnapshot(page: Page): Promise<Array<{ name: string; source: string | null }>> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					model: {
						getRoot: (name: string) => {
							getChildren: () => Iterable<{
								name: string;
								getAttribute: (key: string) => unknown;
								getChildren?: () => Iterable<{ name: string; getAttribute: (key: string) => unknown }>;
							}>;
						} | null;
					};
				};
			}
		).editor;
		const out: Array<{ name: string; source: string | null }> = [];
		for (const child of editor.model.getRoot('main')!.getChildren()) {
			if (child.name === 'mathBlock') {
				const source = child.getAttribute('mathSource');
				out.push({ name: child.name, source: typeof source === 'string' ? source : null });
			}
			if (child.getChildren) {
				for (const inline of child.getChildren()) {
					if (inline.name !== 'mathInline') continue;
					const source = inline.getAttribute('mathSource');
					out.push({ name: inline.name, source: typeof source === 'string' ? source : null });
				}
			}
		}
		return out;
	});
}

async function getDiagramModelSnapshot(
	page: Page,
): Promise<Array<{ name: string; language: string | null; source: string | null }>> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					model: {
						getRoot: (name: string) => {
							getChildren: () => Iterable<{
								name: string;
								getAttribute: (key: string) => unknown;
							}>;
						} | null;
					};
				};
			}
		).editor;
		const out: Array<{ name: string; language: string | null; source: string | null }> = [];
		for (const child of editor.model.getRoot('main')!.getChildren()) {
			if (child.name !== 'diagramBlock') continue;
			const language = child.getAttribute('diagramLanguage');
			const source = child.getAttribute('diagramSource');
			out.push({
				name: child.name,
				language: typeof language === 'string' ? language : null,
				source: typeof source === 'string' ? source : null,
			});
		}
		return out;
	});
}

async function getAudioModelSnapshot(
	page: Page,
): Promise<
	Array<{ name: string; src: string | null; assetId: string | null; mimeType: string | null; title: string | null }>
> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					model: {
						getRoot: (name: string) => {
							getChildren: () => Iterable<{
								name: string;
								getAttribute: (key: string) => unknown;
							}>;
						} | null;
					};
				};
			}
		).editor;
		const out: Array<{
			name: string;
			src: string | null;
			assetId: string | null;
			mimeType: string | null;
			title: string | null;
		}> = [];
		for (const child of editor.model.getRoot('main')!.getChildren()) {
			if (child.name !== 'audioEmbed') continue;
			const src = child.getAttribute('audioSrc');
			const assetId = child.getAttribute('audioAssetId');
			const mimeType = child.getAttribute('audioMimeType');
			const title = child.getAttribute('audioTitle');
			out.push({
				name: child.name,
				src: typeof src === 'string' ? src : null,
				assetId: typeof assetId === 'string' ? assetId : null,
				mimeType: typeof mimeType === 'string' ? mimeType : null,
				title: typeof title === 'string' ? title : null,
			});
		}
		return out;
	});
}

async function getRichCardModelSnapshot(page: Page): Promise<
	Array<{
		name: string;
		url: string | null;
		title: string | null;
		description: string | null;
		image: string | null;
		provider: string | null;
	}>
> {
	return page.evaluate(() => {
		const editor = (
			window as Window & {
				editor: {
					model: {
						getRoot: (name: string) => {
							getChildren: () => Iterable<{
								name: string;
								getAttribute: (key: string) => unknown;
							}>;
						} | null;
					};
				};
			}
		).editor;
		const out: Array<{
			name: string;
			url: string | null;
			title: string | null;
			description: string | null;
			image: string | null;
			provider: string | null;
		}> = [];
		for (const child of editor.model.getRoot('main')!.getChildren()) {
			if (child.name !== 'richEmbedCard') continue;
			const url = child.getAttribute('richEmbedCardUrl');
			const title = child.getAttribute('richEmbedCardTitle');
			const description = child.getAttribute('richEmbedCardDescription');
			const image = child.getAttribute('richEmbedCardImage');
			const provider = child.getAttribute('richEmbedCardProvider');
			out.push({
				name: child.name,
				url: typeof url === 'string' ? url : null,
				title: typeof title === 'string' ? title : null,
				description: typeof description === 'string' ? description : null,
				image: typeof image === 'string' ? image : null,
				provider: typeof provider === 'string' ? provider : null,
			});
		}
		return out;
	});
}

async function selectRootChild(page: Page, index: number): Promise<void> {
	await page.evaluate(childIndex => {
		type W = { createRangeOn: (target: unknown) => unknown; setSelection: (range: unknown) => void };
		const editor = (
			window as Window & {
				editor: {
					model: {
						change: (fn: (writer: W) => void) => void;
						getRoot: (name: string) => { getChild: (index: number) => unknown } | null;
					};
					editing: { forceRender: () => void };
					ui: { view: { editableView: { element: HTMLElement } } };
				};
			}
		).editor;
		editor.ui.view.editableView.element.focus();
		editor.model.change(writer => {
			const child = editor.model.getRoot('main')!.getChild(childIndex as number);
			writer.setSelection(writer.createRangeOn(child));
		});
		editor.editing.forceRender();
	}, index);
}

async function getCodeHighlightSnapshot(page: Page): Promise<HighlightSnapshot> {
	return page.evaluate(() => {
		const root = document.querySelector('[data-editor-clone-editable="true"]');
		const registry = CSS.highlights;
		const names: string[] = [];
		let totalRanges = 0;
		for (const [name, highlight] of registry.entries()) {
			if (!name.startsWith('editor-code-')) continue;
			names.push(name);
			totalRanges += highlight.size;
		}
		return {
			status: root?.getAttribute('data-code-syntax-highlighting') ?? null,
			entries: names.length,
			totalRanges,
			names,
		};
	});
}

async function waitForCodeHighlightRanges(page: Page): Promise<void> {
	await expect
		.poll(() => getCodeHighlightSnapshot(page))
		.toEqual(
			expect.objectContaining({
				status: 'custom-highlight',
			}),
		);
	await expect.poll(async () => (await getCodeHighlightSnapshot(page)).totalRanges).toBeGreaterThan(0);
}

export const P19_BROWSER_MATRIX: readonly P19BrowserProbe[] = [
	{
		id: 'code-block-language-dropdown-model-data-highlight',
		phase: 'P19',
		slice: 'S01',
		title: 'Code block dropdown applies language to model, semantic data, and CSS Highlight ranges',
		run: async page => {
			await setData(page, '<p>const answer = 42;</p>');
			await setSelectionInBlock(page, 0, 'end');
			await selectToolbarOption(page, 'Code block language', 'javascript');
			await flushEditorCommands(page);

			await expect
				.poll(() => getFirstModelBlock(page))
				.toEqual({
					name: 'codeBlock',
					language: 'javascript',
					title: null,
					lineNumbers: false,
				});
			await expect
				.poll(() => getData(page))
				.toBe('<pre><code class="language-javascript">const answer = 42;</code></pre>');
			await expect(editable(page).locator('pre.editor-code-block[data-language="javascript"]')).toHaveCount(1);
			await expect(editable(page).locator('pre.editor-code-block span')).toHaveCount(0);
			await waitForCodeHighlightRanges(page);
		},
	},
	{
		id: 'code-block-typing-after-css-highlights',
		phase: 'P19',
		slice: 'S01',
		title: 'Typing after highlighted tokens preserves text offsets and semantic data',
		run: async page => {
			await setData(page, '<pre><code class="language-javascript">const answer = 42;</code></pre>');
			await waitForCodeHighlightRanges(page);
			await setSelectionInBlock(page, 0, 'end');

			await page.keyboard.press('Enter');
			await page.keyboard.type('console.log(answer);');
			await flushEditorCommands(page);

			await expect
				.poll(() => getData(page))
				.toBe('<pre><code class="language-javascript">const answer = 42;\nconsole.log(answer);</code></pre>');
			await expect(editable(page).locator('pre.editor-code-block span')).toHaveCount(0);
			await waitForCodeHighlightRanges(page);
		},
	},
	{
		id: 'code-block-unsupported-language-plain-fallback',
		phase: 'P19',
		slice: 'S01',
		title: 'Unsupported language keeps semantic class but falls back to undecorated plain text',
		run: async page => {
			await setData(page, '<pre><code class="language-rust">fn main() {}</code></pre>');
			await flushEditorCommands(page);

			await expect
				.poll(() => getFirstModelBlock(page))
				.toEqual({
					name: 'codeBlock',
					language: 'rust',
					title: null,
					lineNumbers: false,
				});
			await expect.poll(() => getData(page)).toBe('<pre><code class="language-rust">fn main() {}</code></pre>');
			await expect(editable(page).locator('pre.editor-code-block[data-language="rust"]')).toHaveCount(1);
			await expect(editable(page).locator('pre.editor-code-block span')).toHaveCount(0);
			await expect
				.poll(() => getCodeHighlightSnapshot(page))
				.toEqual(
					expect.objectContaining({
						status: 'custom-highlight',
						entries: 0,
						totalRanges: 0,
					}),
				);

			await executeEditor(page, 'codeBlock', { language: 'javascript' });
			await waitForCodeHighlightRanges(page);
		},
	},
	{
		id: 'code-block-metadata-title-lines-copy',
		phase: 'P19',
		slice: 'S02',
		title: 'Code block title and line numbers stay outside code text while copy exports code only',
		run: async page => {
			await page.evaluate(() => {
				Object.defineProperty(window, '__editorCodeCopied', { value: '', writable: true, configurable: true });
				Object.defineProperty(navigator, 'clipboard', {
					value: {
						writeText: async (text: string) => {
							(window as Window & { __editorCodeCopied?: string }).__editorCodeCopied = text;
						},
					},
					configurable: true,
				});
			});
			await setData(
				page,
				'<pre data-code-title="Runtime setup" data-code-line-numbers="true"><code class="language-bash">pnpm build\npnpm test</code></pre>',
			);
			await flushEditorCommands(page);

			await expect
				.poll(() => getFirstModelBlock(page))
				.toEqual({
					name: 'codeBlock',
					language: 'bash',
					title: 'Runtime setup',
					lineNumbers: true,
				});
			await expect
				.poll(() => getData(page))
				.toBe(
					'<pre data-code-title="Runtime setup" data-code-line-numbers="true"><code class="language-bash">pnpm build\npnpm test</code></pre>',
				);
			const codeBlock = editable(page).locator('pre.editor-code-block');
			await expect(codeBlock).toHaveAttribute('data-code-title', 'Runtime setup');
			await expect(codeBlock).toHaveAttribute('data-code-line-numbers', 'true');
			await expect.poll(() => codeBlock.evaluate(node => node.textContent)).toBe('pnpm build\npnpm test');
			await expect(page.locator('.editor-code-block-metadata__title')).toHaveText('Runtime setup');
			await expect(page.locator('.editor-code-block-metadata__line-number')).toHaveText(['1', '2']);

			await page.locator('.editor-code-block-metadata__copy-button').click();
			await expect
				.poll(() => page.evaluate(() => (window as Window & { __editorCodeCopied?: string }).__editorCodeCopied))
				.toBe('pnpm build\npnpm test');
		},
	},
	{
		id: 'code-block-metadata-command-updates-and-clears',
		phase: 'P19',
		slice: 'S02',
		title: 'Metadata command updates and clears title and line-number data attributes',
		run: async page => {
			await setData(page, '<pre><code class="language-typescript">const value = 1;</code></pre>');
			await setSelectionInBlock(page, 0, 'end');

			await executeEditor(page, 'codeBlockMetadata', { title: 'API example', lineNumbers: true });
			await flushEditorCommands(page);

			await expect
				.poll(() => getFirstModelBlock(page))
				.toEqual({
					name: 'codeBlock',
					language: 'typescript',
					title: 'API example',
					lineNumbers: true,
				});
			await expect
				.poll(() => getData(page))
				.toBe(
					'<pre data-code-title="API example" data-code-line-numbers="true"><code class="language-typescript">const value = 1;</code></pre>',
				);
			await expect(page.locator('.editor-code-block-metadata__title')).toHaveText('API example');
			await expect(page.locator('.editor-code-block-metadata__line-number')).toHaveText(['1']);

			await executeEditor(page, 'codeBlockMetadata', { title: null, lineNumbers: false });
			await flushEditorCommands(page);

			await expect
				.poll(() => getData(page))
				.toBe('<pre><code class="language-typescript">const value = 1;</code></pre>');
			await expect(editable(page).locator('pre.editor-code-block')).not.toHaveAttribute('data-code-title', /.*/);
			await expect(page.locator('.editor-code-block-metadata__title')).toHaveCount(0);
			await expect(page.locator('.editor-code-block-metadata__line-number')).toHaveCount(0);
			await expect(page.locator('.editor-code-block-metadata__copy-button')).toHaveCount(1);
		},
	},
	{
		id: 'math-command-inline-block-preview',
		phase: 'P19',
		slice: 'S03',
		title: 'Math command inserts inline and block formulas with rendered editing previews',
		run: async page => {
			await setData(page, '<p>Area </p>');
			await setSelectionInBlock(page, 0, 'end');

			await executeEditor(page, 'math', { source: '\\pi r^2', display: 'inline' });
			await flushEditorCommands(page);
			await executeEditor(page, 'math', { source: '\\int_0^1 x dx', display: 'block' });
			await flushEditorCommands(page);

			await expect
				.poll(() => getMathModelSnapshot(page))
				.toEqual([
					{ name: 'mathInline', source: '\\pi r^2' },
					{ name: 'mathBlock', source: '\\int_0^1 x dx' },
				]);
			await expect.poll(() => getData(page)).toContain('data-editor-clone-math="inline"');
			await expect.poll(() => getData(page)).toContain('data-editor-clone-math-source="\\pi r^2"');
			await expect.poll(() => getData(page)).toContain('data-editor-clone-math="block"');
			await expect(page.locator('[data-editor-clone-math="inline"] .katex')).toHaveCount(1);
			await expect(page.locator('[data-editor-clone-math="block"] .katex')).toHaveCount(1);
		},
	},
	{
		id: 'math-invalid-tex-recoverable-error',
		phase: 'P19',
		slice: 'S03',
		title: 'Invalid TeX shows a recoverable error state and can be replaced through the math command',
		run: async page => {
			await setData(
				page,
				'<div data-editor-clone-math="block" data-editor-clone-math-source="\\frac{1">\\frac{1</div>',
			);
			await flushEditorCommands(page);

			await expect(page.locator('[data-editor-clone-math="block"]')).toHaveAttribute(
				'data-editor-clone-math-status',
				'error',
			);
			await expect.poll(() => getData(page)).toContain('data-editor-clone-math-source="\\frac{1"');

			await selectRootChild(page, 0);
			await executeEditor(page, 'math', { source: '\\frac{1}{2}', display: 'block' });
			await flushEditorCommands(page);

			await expect(page.locator('[data-editor-clone-math="block"]')).toHaveAttribute(
				'data-editor-clone-math-status',
				'ok',
			);
			await expect.poll(() => getData(page)).toContain('data-editor-clone-math-source="\\frac{1}{2}"');
		},
	},
	{
		id: 'diagram-command-source-preview-fallback',
		phase: 'P19',
		slice: 'S04',
		title: 'Diagram command inserts a safe fallback block with editing source and preview panes',
		run: async page => {
			await setData(page, '<p>Diagram target</p>');
			await setSelectionInBlock(page, 0, 'end');
			await expect(page.locator('button[aria-label="Diagram"]')).toHaveCount(1);

			await executeEditor(page, 'diagram', { language: 'mermaid', source: 'graph TD;\nA-->B;' });
			await flushEditorCommands(page);

			await expect
				.poll(() => getDiagramModelSnapshot(page))
				.toEqual([{ name: 'diagramBlock', language: 'mermaid', source: 'graph TD;\nA-->B;' }]);
			await expect
				.poll(() => getData(page))
				.toBe('<p>Diagram target</p><pre data-diagram-language="mermaid">graph TD;\nA--&gt;B;</pre><p></p>');
			await expect(editable(page).locator('[data-editor-clone-diagram="true"]')).toHaveCount(1);
			await expect(editable(page).locator('.editor-diagram__source-code')).toContainText('graph TD;');
			await expect(editable(page).locator('.editor-diagram__preview')).toHaveAttribute(
				'data-editor-clone-diagram-preview',
				'ok',
			);
			await expect(editable(page).locator('.editor-diagram__fallback')).toContainText(
				'Diagram preview renderer not configured.',
			);
		},
	},
	{
		id: 'diagram-fallback-html-round-trip-and-update',
		phase: 'P19',
		slice: 'S04',
		title: 'Diagram fallback HTML round-trips source text and command updates selected diagrams',
		run: async page => {
			await setData(page, '<pre data-diagram-language="graphviz">digraph { A -&gt; B }</pre>');
			await flushEditorCommands(page);

			await expect
				.poll(() => getDiagramModelSnapshot(page))
				.toEqual([{ name: 'diagramBlock', language: 'graphviz', source: 'digraph { A -> B }' }]);
			await expect(editable(page).locator('[data-editor-clone-diagram="true"]')).toHaveAttribute(
				'data-diagram-language',
				'graphviz',
			);

			await selectRootChild(page, 0);
			await executeEditor(page, 'diagram', { language: 'plantuml', source: '@startuml\nA -> B\n@enduml' });
			await flushEditorCommands(page);

			await expect
				.poll(() => getDiagramModelSnapshot(page))
				.toEqual([{ name: 'diagramBlock', language: 'plantuml', source: '@startuml\nA -> B\n@enduml' }]);
			await expect
				.poll(() => getData(page))
				.toBe('<pre data-diagram-language="plantuml">@startuml\nA -&gt; B\n@enduml</pre><p></p>');
			await expect(editable(page).locator('.editor-diagram__source-code')).toContainText('@startuml');
		},
	},

	{
		id: 'audio-command-url-semantic-output',
		phase: 'P19',
		slice: 'S05',
		title: 'Audio command inserts URL embeds with semantic audio output and controlled editing audio',
		run: async page => {
			const src = 'https://cdn.example.test/audio/intro.mp3';
			await setData(page, '<p>Audio target</p>');
			await setSelectionInBlock(page, 0, 'end');
			await expect(page.locator('button[aria-label="Audio embed"]')).toHaveCount(1);

			await executeEditor(page, 'insertAudioEmbed', { src, mimeType: 'audio/mpeg', title: 'Intro track' });
			await flushEditorCommands(page);

			await expect
				.poll(() => getAudioModelSnapshot(page))
				.toEqual([{ name: 'audioEmbed', src, assetId: null, mimeType: 'audio/mpeg', title: 'Intro track' }]);
			await expect
				.poll(() => getData(page))
				.toBe(
					`<p>Audio target</p><audio data-editor-clone-audio-embed="true" data-audio-src="${src}" data-audio-mime-type="audio/mpeg" title="Intro track" controls="controls" src="${src}" preload="metadata"></audio><p></p>`,
				);
			await expect(editable(page).locator('.editor-audio-embed[data-editor-clone-audio-embed="true"]')).toHaveCount(1);
			await expect(editable(page).locator('audio.editor-audio-embed__control')).not.toHaveAttribute('src');
			await expect(editable(page).locator('audio.editor-audio-embed__control')).toHaveAttribute(
				'data-preview-src',
				src,
			);
		},
	},
	{
		id: 'audio-uploaded-asset-reference-round-trip',
		phase: 'P19',
		slice: 'S05',
		title: 'Uploaded audio asset references round-trip and can be updated with a playable URL',
		run: async page => {
			await setData(
				page,
				'<audio data-editor-clone-audio-embed="true" data-audio-asset-id="asset-123" title="Uploaded clip" controls="controls"></audio>',
			);
			await flushEditorCommands(page);

			await expect
				.poll(() => getAudioModelSnapshot(page))
				.toEqual([
					{ name: 'audioEmbed', src: null, assetId: 'asset-123', mimeType: null, title: 'Uploaded clip' },
				]);
			await expect.poll(() => getData(page)).toContain('data-audio-asset-id="asset-123"');
			await expect(editable(page).locator('.editor-audio-embed__placeholder')).toContainText('asset-123');

			await selectRootChild(page, 0);
			await executeEditor(page, 'insertAudioEmbed', {
				src: '/uploads/audio/asset-123.mp3',
				assetId: 'asset-123',
				mimeType: 'audio/mpeg',
				title: 'Playable clip',
			});
			await flushEditorCommands(page);

			await expect
				.poll(() => getAudioModelSnapshot(page))
				.toEqual([
					{
						name: 'audioEmbed',
						src: '/uploads/audio/asset-123.mp3',
						assetId: 'asset-123',
						mimeType: 'audio/mpeg',
						title: 'Playable clip',
					},
				]);
			await expect.poll(() => getData(page)).toContain('src="/uploads/audio/asset-123.mp3"');
			await expect.poll(() => getData(page)).toContain('data-audio-asset-id="asset-123"');
			await expect(editable(page).locator('audio.editor-audio-embed__control')).not.toHaveAttribute('src');
			await expect(editable(page).locator('audio.editor-audio-embed__control')).toHaveAttribute(
				'data-preview-src',
				'/uploads/audio/asset-123.mp3',
			);
		},
	},
	{
		id: 'rich-card-command-semantic-output',
		phase: 'P19',
		slice: 'S06',
		title: 'Rich embed card command inserts and updates sanitized semantic fallback cards',
		run: async page => {
			const url = 'https://example.test/articles/p19-rich-card';
			const image = 'https://example.test/assets/p19-card.jpg';
			await setData(page, '<p>Card target</p>');
			await setSelectionInBlock(page, 0, 'end');
			await expect(page.locator('button[aria-label="Rich embed card"]')).toHaveCount(1);

			await executeEditor(page, 'insertRichEmbedCard', {
				url,
				title: 'Phase 19 card',
				description: 'Integrator supplied metadata',
				image,
				provider: 'Example Provider',
			});
			await flushEditorCommands(page);

			await expect
				.poll(() => getRichCardModelSnapshot(page))
				.toEqual([
					{
						name: 'richEmbedCard',
						url,
						title: 'Phase 19 card',
						description: 'Integrator supplied metadata',
						image,
						provider: 'Example Provider',
					},
				]);
			await expect.poll(() => getData(page)).toContain('data-editor-clone-rich-embed-card="true"');
			await expect.poll(() => getData(page)).toContain(`data-card-url="${url}"`);
			await expect.poll(() => getData(page)).toContain('data-card-title="Phase 19 card"');
			await expect.poll(() => getData(page)).toContain(`data-card-image="${image}"`);
			await expect.poll(() => getData(page)).not.toContain('<script');
			await expect(
				editable(page).locator('.editor-rich-embed-card[data-editor-clone-rich-embed-card="true"]'),
			).toHaveCount(1);
			await expect(editable(page).locator('.rich-embed-card__title')).toContainText('Phase 19 card');
			await expect(editable(page).locator('img.rich-embed-card__image')).toHaveAttribute(
				'data-preview-src',
				image,
			);
			await expect(editable(page).locator('img.rich-embed-card__image')).toHaveAttribute(
				'src',
				/^data:image\/gif/,
			);

			await selectRootChild(page, 1);
			await executeEditor(page, 'insertRichEmbedCard', {
				url,
				title: 'Updated Phase 19 card',
				description: 'Updated metadata',
				image: 'javascript:alert(1)',
				provider: 'Updated Provider',
				forceCard: true,
			});
			await flushEditorCommands(page);

			await expect
				.poll(() => getRichCardModelSnapshot(page))
				.toEqual([
					{
						name: 'richEmbedCard',
						url,
						title: 'Updated Phase 19 card',
						description: 'Updated metadata',
						image: null,
						provider: 'Updated Provider',
					},
				]);
			await expect.poll(() => getData(page)).toContain('data-card-title="Updated Phase 19 card"');
			await expect.poll(() => getData(page)).not.toContain('javascript:alert');
			await expect(
				editable(page).locator('.editor-rich-embed-card.editor-widget[data-editor-clone-widget="true"]'),
			).toHaveCount(1);
		},
	},
	{
		id: 'rich-card-paste-url-fallback-link',
		phase: 'P19',
		slice: 'S06',
		title: 'Single URL paste without metadata degrades to a normal link paragraph',
		run: async page => {
			const url = 'https://example.test/articles/no-metadata';
			await setData(page, '<p></p>');
			await setSelectionInBlock(page, 0, 'end');

			await pastePlainText(page, url);

			await expect.poll(() => getRichCardModelSnapshot(page)).toEqual([]);
			await expect
				.poll(() => getData(page))
				.toContain(`<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`);
			await expect(editable(page).locator('.editor-rich-embed-card')).toHaveCount(0);
		},
	},
];

test.describe(`P19 browser feature matrix (${P19_FEATURE_ROUNDS} rounds)`, () => {
	test.describe.configure({ timeout: 60_000 });

	for (let round = 1; round <= P19_FEATURE_ROUNDS; round++) {
		const suffix = featureRoundSuffix(round, P19_FEATURE_ROUNDS);
		for (const probe of P19_BROWSER_MATRIX) {
			test(`${probe.phase}/${probe.slice}/${probe.id} - ${probe.title}${suffix}`, async ({ page }) => {
				await bootPhase19Editor(page);
				await probe.run(page);
				await expectEditorHtmlIsParseable(page);
			});
		}
	}
});
