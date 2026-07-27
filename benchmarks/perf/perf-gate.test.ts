// SPDX-License-Identifier: MIT

import { afterAll, describe, expect, it } from 'vitest';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { ClassicEditor, CLASSIC_EDITOR_PLUGINS } from '@editor-clone/classic-editor';
import { Comments } from '@editor-clone/comments';
import { transformSerializedOperation } from '@editor-clone/collaboration-core';
import { TrackChanges } from '@editor-clone/track-changes';
import { model } from '@editor-clone/engine';
import { dispatchInputEvent } from '../../packages/typing/tests/inputevent-helper.js';

type ScenarioId = keyof typeof budgets.scenarios;

type PerfResult = {
	readonly id: ScenarioId;
	readonly budgetMs: number;
	readonly iterations: number;
	readonly samples: readonly number[];
	readonly medianMs: number;
	readonly minMs: number;
	readonly maxMs: number;
	readonly passed: boolean;
};

const budgets = JSON.parse(readFileSync(resolve(process.cwd(), 'benchmarks/perf/budgets.json'), 'utf8')) as {
	readonly schemaVersion: number;
	readonly scenarios: Record<
		string,
		{
			readonly budgetMs: number;
			readonly iterations: number;
			readonly threshold: string;
		}
	>;
};

const SAMPLE_COUNT = Math.max(1, Number.parseInt(process.env.EDITOR_PERF_SAMPLES ?? '3', 10));
const results: PerfResult[] = [];

describe('P22-S04 performance gate', () => {
	afterAll(() => {
		const reportPath = process.env.EDITOR_PERF_REPORT_PATH;
		if (!reportPath) return;
		mkdirSync(dirname(reportPath), { recursive: true });
		writeFileSync(
			reportPath,
			JSON.stringify(
				{
					schemaVersion: 1,
					createdAt: new Date().toISOString(),
					enforced: process.env.EDITOR_PERF_ENFORCE === '1',
					results,
				},
				null,
				2,
			),
			'utf8',
		);
	});

	it('keeps beforeinput typing latency within budget', async () => {
		let output = '';
		await measureIsolatedEditorScenario('typing-latency', '<p>x</p>', {}, editor => {
			selectFirstBlock(editor, 'end');
			const editable = editor.ui.view.editableView.element!;
			editable.focus();
			for (let index = 0; index < iterationsFor('typing-latency'); index += 1) {
				const textNode = findLastTextNode(editable);
				const offset = textNode?.data.length ?? 0;
				if (textNode) setNativeCaret(textNode, offset);
				dispatchInputEvent(editable, 'beforeinput', {
					inputType: 'insertText',
					data: 'a',
					...(textNode ? { targetRange: { start: offset, end: offset, textNode } } : {}),
				});
				editor.editing.forceRender();
			}
			output = editor.getData();
		});

		expect(output).toContain('a'.repeat(iterationsFor('typing-latency')));
	});

	it('keeps model/view selection mapping within budget', async () => {
		const html = Array.from(
			{ length: 420 },
			(_, index) => `<p>Selection row ${index.toString().padStart(3, '0')} <strong>bold</strong> tail</p>`,
		).join('');

		await withEditor(html, {}, async editor => {
			const blocks = collectTextBlocks(editor);
			expect(blocks.length).toBeGreaterThanOrEqual(400);

			const positions = blocks.map((block, index) =>
				model.Position.fromParentAndOffset(block, Math.min(block.maxOffset, (index % 9) + 1)),
			);

			await measureScenario('selection-mapping', () => {
				for (let index = 0; index < iterationsFor('selection-mapping'); index += 1) {
					const position = positions[index % positions.length]!;
					const viewPosition = editor.editing.mapper.toViewPosition(position);
					expect(viewPosition).not.toBeNull();
				}
			});
		});
	});

	it('keeps large document downcast within budget', async () => {
		const html = Array.from(
			{ length: 900 },
			(_, index) =>
				`<h2>Heading ${index}</h2><p>Paragraph ${index} with <strong>bold</strong>, <em>emphasis</em>, and <a href="https://example.com/${index}">link</a>.</p>`,
		).join('');

		await withEditor(html, {}, async editor => {
			let output = '';
			await measureScenario('downcast-large-document', () => {
				for (let index = 0; index < iterationsFor('downcast-large-document'); index += 1) {
					output = editor.getData();
				}
			});
			expect(output).toContain('Heading 899');
			expect(output.length).toBeGreaterThan(50_000);
		});
	});

	it('keeps large HTML paste/upcast insertion within budget', async () => {
		const html = Array.from(
			{ length: 260 },
			(_, index) =>
				`<p>Paste row ${index} <strong>bold</strong> <em>emphasis</em> <a href="https://example.com/paste/${index}">link</a> marker-${index}</p>`,
		).join('');

		let output = '';
		await measureIsolatedEditorScenario('large-html-paste', '<p>Paste target.</p>', {}, editor => {
			for (let index = 0; index < iterationsFor('large-html-paste'); index += 1) {
				selectFirstBlock(editor, 'end');
				editor.data.insertHtml(html);
				editor.editing.forceRender();
				output = editor.getData();
			}
		});
		expect(output).toContain('marker-259');
	});

	it('keeps table merge/split command loops within budget', async () => {
		await withEditor('<p>Table target.</p>', {}, async editor => {
			await measureScenario('table-merge-split', () => {
				for (let index = 0; index < iterationsFor('table-merge-split'); index += 1) {
					editor.setData(tableFixture(index));
					selectTableCell(editor, 0, 0);
					refreshCommands(editor);
					editor.execute('selectTableCells', { fromRow: 0, fromColumn: 0, toRow: 1, toColumn: 1 });
					refreshCommands(editor);
					editor.execute('mergeTableCells');
					refreshCommands(editor);
					editor.execute('splitTableCell');
					editor.editing.forceRender();
				}
			});
			expect(editor.getData()).toContain('<table>');
		});
	});

	it('keeps dense comments and track-changes markers within budget', async () => {
		const html = Array.from(
			{ length: 140 },
			(_, index) => `<p>Marker density paragraph ${index.toString().padStart(3, '0')} has reviewable text.</p>`,
		).join('');

		let markerRun = 0;
		let lastCommentId = '';
		let lastDeleteId = '';
		let lastOutput = '';
		let lastCommentsText = '';
		let lastTrackChangesText = '';

		await measureIsolatedScenario(
			'marker-density',
			async () => {
				const commentsContainer = document.createElement('section');
				const trackChangesContainer = document.createElement('section');
				document.body.append(commentsContainer, trackChangesContainer);
				const fixture = await createEditor(html, {
					plugins: [...CLASSIC_EDITOR_PLUGINS, Comments, TrackChanges],
					comments: {
						container: commentsContainer,
						currentUser: { id: 'perf-commenter', name: 'Perf Commenter' },
					},
					trackChanges: {
						container: trackChangesContainer,
						currentUser: { id: 'perf-reviewer', name: 'Perf Reviewer' },
					},
				});
				return { ...fixture, commentsContainer, trackChangesContainer };
			},
			state => {
				const runId = markerRun;
				markerRun += 1;
				const paragraphs = collectTextBlocks(state.editor);
				const iterations = iterationsFor('marker-density');
				for (let index = 0; index < iterations; index += 1) {
					const paragraph = paragraphs[index]!;
					selectRangeInBlock(state.editor, paragraph, 0, Math.min(12, paragraph.maxOffset));
					if (index % 2 === 0) {
						lastCommentId = `perf-comment-${runId}-${index}`;
						state.editor.execute('addCommentThread', {
							id: lastCommentId,
							body: `Review comment ${runId}/${index}`,
							createdAt: '2026-06-20T00:00:00.000Z',
						});
					} else {
						lastDeleteId = `perf-delete-${runId}-${index}`;
						state.editor.execute('suggestDeletion', {
							id: lastDeleteId,
							createdAt: '2026-06-20T00:00:00.000Z',
						});
					}
				}
				state.editor.editing.forceRender();
				lastOutput = state.editor.getData();
				lastCommentsText = state.commentsContainer.textContent ?? '';
				lastTrackChangesText = state.trackChangesContainer.textContent ?? '';
			},
			async state => {
				await destroyEditor(state);
				state.commentsContainer.remove();
				state.trackChangesContainer.remove();
			},
		);

		expect(lastOutput).toContain(lastCommentId);
		expect(lastOutput).toContain(lastDeleteId);
		expect(lastCommentsText).toContain(lastCommentId);
		expect(lastTrackChangesText).toContain(lastDeleteId);
	});

	it('keeps collaboration transform throughput within budget', async () => {
		const doc = new model.Document();
		const root = doc.createRoot('$root', 'main');
		const local = new model.operation.InsertOperation(
			0,
			model.Position.fromParentAndOffset(root, 0),
			[new model.Text('L')],
			false,
		).toJSON();
		const remote = new model.operation.InsertOperation(
			0,
			model.Position.fromParentAndOffset(root, 0),
			[new model.Text('R')],
			false,
		).toJSON();
		let lastPath: readonly number[] = [];

		await measureScenario('collaboration-transform-throughput', () => {
			for (let index = 0; index < iterationsFor('collaboration-transform-throughput'); index += 1) {
				const [transformed] = transformSerializedOperation(local, remote, {
					document: doc,
					localClientId: 'alice',
					acceptedClientId: 'bob',
				});
				if (transformed?.__type === 'insert') lastPath = transformed.position.path;
			}
		});

		expect(lastPath).toEqual([1]);
	});
});

async function measureScenario(id: ScenarioId, run: () => void | Promise<void>): Promise<void> {
	const budget = budgetFor(id);
	await run();
	const samples: number[] = [];
	for (let index = 0; index < SAMPLE_COUNT; index += 1) {
		const started = performance.now();
		await run();
		samples.push(Number((performance.now() - started).toFixed(3)));
	}
	recordResult(id, budget, samples);
}

function budgetFor(id: ScenarioId): (typeof budgets.scenarios)[string] {
	const budget = budgets.scenarios[id];
	if (!budget) throw new Error(`Missing P22-S04 budget for ${id}`);
	return budget;
}

function iterationsFor(id: ScenarioId): number {
	return budgetFor(id).iterations;
}

async function measureIsolatedScenario<T>(
	id: ScenarioId,
	setup: () => Promise<T>,
	run: (state: T) => void | Promise<void>,
	teardown: (state: T) => Promise<void>,
): Promise<void> {
	const warmup = await setup();
	try {
		await run(warmup);
	} finally {
		await teardown(warmup);
	}

	const budget = budgetFor(id);
	const samples: number[] = [];
	for (let index = 0; index < SAMPLE_COUNT; index += 1) {
		const state = await setup();
		const started = performance.now();
		try {
			await run(state);
			samples.push(Number((performance.now() - started).toFixed(3)));
		} finally {
			await teardown(state);
		}
	}
	recordResult(id, budget, samples);
}

async function measureIsolatedEditorScenario(
	id: ScenarioId,
	initialData: string,
	config: Record<string, unknown>,
	run: (editor: ClassicEditor) => void | Promise<void>,
): Promise<void> {
	await measureIsolatedScenario(
		id,
		() => createEditor(initialData, config),
		fixture => run(fixture.editor),
		destroyEditor,
	);
}

function recordResult(id: ScenarioId, budget: (typeof budgets.scenarios)[string], samples: number[]): void {
	const sorted = [...samples].sort((left, right) => left - right);
	const medianMs = sorted[Math.floor(sorted.length / 2)]!;
	const result: PerfResult = {
		id,
		budgetMs: budget.budgetMs,
		iterations: budget.iterations,
		samples,
		medianMs,
		minMs: sorted[0]!,
		maxMs: sorted[sorted.length - 1]!,
		passed: medianMs <= budget.budgetMs,
	};
	results.push(result);
	expect(
		medianMs,
		`${id} median ${medianMs}ms exceeded budget ${budget.budgetMs}ms (samples: ${samples.join(', ')}ms)`,
	).toBeLessThanOrEqual(budget.budgetMs);
}

type EditorFixture = {
	readonly editor: ClassicEditor;
	readonly container: HTMLDivElement;
};

async function createEditor(initialData: string, config: Record<string, unknown>): Promise<EditorFixture> {
	const container = document.createElement('div');
	document.body.appendChild(container);
	const editor = await ClassicEditor.create(container, { initialData, ...config });
	editor.editing.forceRender();
	return { editor, container };
}

async function destroyEditor(fixture: EditorFixture): Promise<void> {
	await fixture.editor.destroy();
	fixture.container.remove();
}

async function withEditor(
	initialData: string,
	config: Record<string, unknown>,
	callback: (editor: ClassicEditor) => Promise<void>,
): Promise<void> {
	const fixture = await createEditor(initialData, config);
	try {
		await callback(fixture.editor);
	} finally {
		await destroyEditor(fixture);
	}
}

function selectFirstBlock(editor: ClassicEditor, offset: number | 'end'): void {
	const block = getTextBlockAt(editor, 0);
	if (!block) return;
	editor.model.change(writer => {
		writer.setSelection(
			writer.createPositionAt(block, offset === 'end' ? block.maxOffset : Math.min(offset, block.maxOffset)),
		);
	});
}

function selectRangeInBlock(editor: ClassicEditor, block: model.Element, start: number, end: number): void {
	editor.model.change(writer => {
		writer.setSelection(
			writer.createRange(
				writer.createPositionAt(block, Math.min(start, block.maxOffset)),
				writer.createPositionAt(block, Math.min(end, block.maxOffset)),
			),
		);
	});
}

function getTextBlockAt(editor: ClassicEditor, index: number): model.Element | null {
	return collectTextBlocks(editor)[index] ?? null;
}

function collectTextBlocks(editor: ClassicEditor): model.Element[] {
	const root = editor.model.getRoot('main');
	if (!root) return [];
	const blocks: model.Element[] = [];
	collectDescendants(root, element => {
		if (isTextBlock(element)) blocks.push(element);
	});
	return blocks;
}

function collectDescendants(
	parent: model.Element | model.DocumentFragment,
	visitor: (element: model.Element) => void,
): void {
	for (const child of parent.getChildren()) {
		if (!(child instanceof model.Element)) continue;
		visitor(child);
		collectDescendants(child, visitor);
	}
}

function isTextBlock(element: model.Element): boolean {
	return (
		element.name === 'paragraph' ||
		element.name === 'listItem' ||
		element.name === 'codeBlock' ||
		/^heading[1-6]$/.test(element.name)
	);
}

function findLastTextNode(root: HTMLElement): Text | null {
	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
		acceptNode(node) {
			return node.textContent && node.textContent.length > 0 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
		},
	});
	let last: Text | null = null;
	let next = walker.nextNode();
	while (next) {
		last = next as Text;
		next = walker.nextNode();
	}
	return last;
}

function setNativeCaret(textNode: Text, offset: number): void {
	const range = document.createRange();
	range.setStart(textNode, Math.min(offset, textNode.data.length));
	range.collapse(true);
	const selection = window.getSelection();
	selection?.removeAllRanges();
	selection?.addRange(range);
}

function tableFixture(index: number): string {
	return `<table><tr><td><p>A${index}</p></td><td><p>B${index}</p></td></tr><tr><td><p>C${index}</p></td><td><p>D${index}</p></td></tr></table>`;
}

function selectTableCell(editor: ClassicEditor, rowIndex: number, cellIndex: number): void {
	editor.model.change(writer => {
		const table = [...editor.model.getRoot('main')!.getChildren()].find(
			(child): child is model.Element => child instanceof model.Element && child.name === 'table',
		);
		if (!table) throw new Error('Expected benchmark table fixture to contain a table');
		const row = table.getChild(rowIndex) as model.Element;
		const cell = row.getChild(cellIndex) as model.Element;
		const paragraph = cell.getChild(0) as model.Element;
		writer.setSelection(writer.createPositionAt(paragraph, 0));
	});
}

function refreshCommands(editor: ClassicEditor): void {
	for (const [, command] of editor.commands) command.refresh();
}
