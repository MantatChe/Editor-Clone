// SPDX-License-Identifier: MIT

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ClassicEditor } from '@editor-clone/classic-editor';
import { model } from '@editor-clone/engine';

const ROOT = join(import.meta.dirname, '..', '..');
const FIXTURE_ROOTS = [
	join(ROOT, 'packages', 'paragraph', 'tests', 'fixtures'),
	join(ROOT, 'packages', 'heading', 'tests', 'fixtures'),
	join(ROOT, 'packages', 'basic-styles', 'tests', 'fixtures'),
	join(ROOT, 'packages', 'font', 'tests', 'fixtures'),
	join(ROOT, 'packages', 'color', 'tests', 'fixtures'),
	join(ROOT, 'packages', 'highlight', 'tests', 'fixtures'),
];

function collectHtmlFixtures(dir: string): string[] {
	const out: string[] = [];
	for (const entry of readdirSync(dir)) {
		const full = join(dir, entry);
		if (statSync(full).isDirectory()) {
			out.push(...collectHtmlFixtures(full));
		} else if (entry.endsWith('.html')) {
			out.push(full);
		}
	}
	return out.sort();
}

function assertNodeAllowed(
	schema: model.Schema,
	parent: model.Element | model.DocumentFragment,
	child: model.Node,
): void {
	expect(schema.checkChild(parent, child), `${parent.name} should allow ${child.name}`).toBe(true);
	for (const [key] of child.getAttributes()) {
		const owner = child instanceof model.Text ? '$text' : child.name;
		expect(schema.checkAttribute(owner, key), `${owner} should allow @${key}`).toBe(true);
	}
	if (child instanceof model.Element) {
		for (const grandchild of child.getChildren()) {
			assertNodeAllowed(schema, child, grandchild);
		}
	}
}

describe('schema regression over historical fixtures', () => {
	const fixtures = FIXTURE_ROOTS.flatMap(collectHtmlFixtures);

	it('has fixture coverage', () => {
		expect(fixtures.length).toBeGreaterThanOrEqual(70);
	});

	for (const fixture of fixtures) {
		it(`keeps ${relative(ROOT, fixture)} schema-valid`, async () => {
			const input = readFileSync(fixture, 'utf8').trim();
			const editor = await ClassicEditor.create(input);
			const root = editor.model.getRoot('main')!;
			for (const child of root.getChildren()) {
				assertNodeAllowed(editor.model.schema, root, child);
			}
			await editor.destroy();
		});
	}
});
