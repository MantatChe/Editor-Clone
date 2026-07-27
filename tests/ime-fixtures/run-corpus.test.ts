// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { model } from '@editor-clone/engine';
import { findLastTextPosition } from '@editor-clone/typing';
import { emitImeEvents, type ImeFixture } from '../../tools/test-helpers/ime-emitter.js';
import { TypingTestEditor, mountViewObservers } from '../../packages/typing/tests/_helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

interface InitialTextSpec {
	text: string;
	attributes?: Record<string, unknown>;
}

interface CorpusFixture extends ImeFixture {
	description?: string;
	initialModel?: InitialTextSpec[];
}

function discoverFixtures(root: string): string[] {
	const out: string[] = [];
	for (const entry of readdirSync(root)) {
		const full = join(root, entry);
		const stat = statSync(full);
		if (stat.isDirectory()) out.push(...discoverFixtures(full));
		else if (entry.endsWith('.json')) out.push(full);
	}
	return out;
}

async function setupEditor(initial: InitialTextSpec[] = []): Promise<{
	editor: TypingTestEditor;
	paragraph: model.Element;
	domRoot: HTMLDivElement;
	teardown: () => Promise<void>;
}> {
	const editor = await TypingTestEditor.create({ initialData: '<p></p>' });
	const root = editor.model.getRoot('main')!;
	const paragraph = root.getChild(0) as model.Element;

	editor.model.change(writer => {
		if (initial.length > 0) {
			while (paragraph.childCount > 0) {
				writer.remove(paragraph.getChild(0)!);
			}
			for (const t of initial) {
				writer.insertText(t.text, t.attributes ?? {}, paragraph, 'end');
			}
		}
		let lastText: model.Text | null = null;
		for (const child of paragraph.getChildren()) {
			if (child instanceof model.Text) lastText = child;
		}
		const pos = lastText
			? writer.createPositionAfter(lastText)
			: (findLastTextPosition(paragraph) ?? writer.createPositionAt(paragraph, 0));
		writer.setSelection(pos);
	});

	const domRoot = document.createElement('div');
	document.body.appendChild(domRoot);
	const { destroy: destroyObservers } = mountViewObservers(editor, domRoot);

	return {
		editor,
		paragraph,
		domRoot,
		teardown: async () => {
			destroyObservers();
			document.body.removeChild(domRoot);
			await editor.destroy();
		},
	};
}

function snapshotParagraph(paragraph: model.Element): unknown {
	const children: Array<{ text: string; attributes?: Record<string, unknown> }> = [];
	let current: { text: string; attrs: Record<string, unknown> } | null = null;
	for (const child of paragraph.getChildren()) {
		if (!(child instanceof model.Text)) continue;
		const attrs: Record<string, unknown> = {};
		for (const [k, v] of child.getAttributes()) attrs[k] = v;
		const key = JSON.stringify(attrs);
		if (current && JSON.stringify(current.attrs) === key) {
			current.text += child.data;
		} else {
			if (current) {
				children.push({
					text: current.text,
					attributes: Object.keys(current.attrs).length > 0 ? current.attrs : undefined,
				});
			}
			current = { text: child.data, attrs };
		}
	}
	if (current) {
		children.push({
			text: current.text,
			attributes: Object.keys(current.attrs).length > 0 ? current.attrs : undefined,
		});
	}
	return { children };
}

function isSuperset(actual: unknown, expected: unknown): boolean {
	if (expected === null || typeof expected !== 'object') {
		return Object.is(actual, expected);
	}
	if (Array.isArray(expected)) {
		if (!Array.isArray(actual)) return false;
		if (actual.length !== expected.length) return false;
		return expected.every((e, i) => isSuperset(actual[i], e));
	}
	if (typeof actual !== 'object' || actual === null) return false;
	const a = actual as Record<string, unknown>;
	const e = expected as Record<string, unknown>;
	return Object.keys(e).every(k => isSuperset(a[k], e[k]));
}

describe('IME corpus', () => {
	const fixtureFiles = discoverFixtures(__dirname);
	expect(fixtureFiles.length, 'corpus must have at least 50 fixtures').toBeGreaterThanOrEqual(50);

	for (const file of fixtureFiles) {
		const raw = readFileSync(file, 'utf8');
		const fixture = JSON.parse(raw) as CorpusFixture;

		it(`replays ${fixture.name}`, async () => {
			const { paragraph, domRoot, teardown } = await setupEditor(fixture.initialModel);

			emitImeEvents(domRoot, fixture);

			const actual = snapshotParagraph(paragraph);
			const expected = fixture.expectedModelJson as Record<string, unknown>;

			if (typeof expected.text === 'string' && !('children' in expected)) {
				const flat = (actual as { children: Array<{ text: string }> }).children.map(c => c.text).join('');
				expect(flat, fixture.name).toBe(expected.text);
			} else {
				expect(
					isSuperset(actual, expected),
					`${fixture.name}: ${JSON.stringify(actual)} vs ${JSON.stringify(expected)}`,
				).toBe(true);
			}

			await teardown();
		});
	}
});
