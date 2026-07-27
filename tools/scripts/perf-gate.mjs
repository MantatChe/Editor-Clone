#!/usr/bin/env node
// SPDX-License-Identifier: MIT

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { Window } from 'happy-dom';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const THRESHOLDS_PATH = join(ROOT, 'benchmarks/perf-thresholds.json');
const STRICT =
	process.env.CI === 'true' ||
	process.env.GITHUB_ACTIONS === 'true' ||
	process.env.GITHUB_REF_PROTECTED === 'true' ||
	process.env.EDITOR_CLONE_RELEASE === '1' ||
	process.env.EDITOR_CLONE_PERF_STRICT === '1';

function installDomGlobals() {
	if (typeof globalThis.HTMLElement !== 'undefined') return;
	const window = new Window();
	Object.assign(globalThis, {
		window,
		document: window.document,
		HTMLElement: window.HTMLElement,
		KeyboardEvent: window.KeyboardEvent,
		InputEvent: window.InputEvent,
		CompositionEvent: window.CompositionEvent,
		MouseEvent: window.MouseEvent,
		DataTransfer: window.DataTransfer,
		ClipboardEvent: window.ClipboardEvent,
		DOMParser: window.DOMParser,
		Node: window.Node,
		Element: window.Element,
		Text: window.Text,
		Document: window.Document,
		DocumentFragment: window.DocumentFragment,
		Event: window.Event,
		CustomEvent: window.CustomEvent,
		MutationObserver: window.MutationObserver,
	});
}

function importDist(relativePath) {
	const absolutePath = join(ROOT, relativePath);
	if (!existsSync(absolutePath)) {
		throw new Error(`Missing ${relativePath}; run pnpm build before pnpm test:performance.`);
	}
	return import(pathToFileURL(absolutePath).href);
}

function parseArgs(argv) {
	const out = { json: '' };
	for (let index = 0; index < argv.length; index++) {
		if (argv[index] === '--json') out.json = argv[++index] ?? '';
	}
	return out;
}

function makeLargeDocument(paragraphs) {
	return Array.from({ length: paragraphs }, (_unused, index) => `<p>Paragraph ${index} alpha beta gamma.</p>`).join(
		'',
	);
}

async function measure(name, run) {
	await run();
	const start = performance.now();
	await run();
	const durationMs = performance.now() - start;
	return { name, durationMs: Number(durationMs.toFixed(3)) };
}

async function main() {
	installDomGlobals();
	const args = parseArgs(process.argv.slice(2));
	const thresholds = JSON.parse(readFileSync(THRESHOLDS_PATH, 'utf8'));
	const { HeadlessEditor } = await importDist('packages/headless-editor/dist/index.js');
	const { documentFromJson, documentToJson } = await importDist('packages/json-data/dist/index.js');
	const { renderHtml } = await importDist('packages/static-renderer/dist/index.js');
	const largeDocument = makeLargeDocument(120);
	const pastedDocument = makeLargeDocument(40);

	const cases = [
		measure('typing-insert-200', async () => {
			const editor = await HeadlessEditor.create('<p></p>');
			try {
				for (let index = 0; index < 200; index++) {
					editor.model.change(writer => {
						const paragraph = editor.model.getRoot('main').getChild(0);
						writer.insertText('x', {}, paragraph, 'end');
					});
				}
			} finally {
				await editor.destroy();
			}
		}),
		measure('selection-move-1000', async () => {
			const editor = await HeadlessEditor.create('<p>abcdefghijklmnopqrstuvwxyz</p>');
			try {
				for (let index = 0; index < 1_000; index++) {
					editor.model.change(writer => {
						const paragraph = editor.model.getRoot('main').getChild(0);
						writer.setSelection(writer.createPositionAt(paragraph, index % 26));
					});
				}
			} finally {
				await editor.destroy();
			}
		}),
		measure('downcast-large-document', async () => {
			const editor = await HeadlessEditor.create(largeDocument);
			try {
				const data = editor.getData();
				if (!data.includes('Paragraph 119')) throw new Error('large downcast lost tail paragraph');
			} finally {
				await editor.destroy();
			}
		}),
		measure('large-paste-40-paragraphs', async () => {
			const editor = await HeadlessEditor.create('<p></p>');
			try {
				editor.data.insertHtml(pastedDocument);
				if (!editor.getData().includes('Paragraph 39')) throw new Error('large paste lost tail paragraph');
			} finally {
				await editor.destroy();
			}
		}),
		measure('json-snapshot-roundtrip', async () => {
			const editor = await HeadlessEditor.create(largeDocument);
			try {
				const json = documentToJson(editor.model);
				const restored = documentFromJson(json);
				if (restored.version !== editor.model.version) throw new Error('json roundtrip lost model version');
			} finally {
				await editor.destroy();
			}
		}),
		measure('static-render-large-document', async () => {
			const data = await renderHtml(largeDocument);
			if (!data.includes('Paragraph 119')) throw new Error('static render lost tail paragraph');
		}),
	];

	const results = await Promise.all(cases);
	const failures = results.filter(
		result => result.durationMs > Number(thresholds[result.name] ?? Number.POSITIVE_INFINITY),
	);
	const report = {
		format: 'editor-clone-performance-report',
		formatVersion: 1,
		strict: STRICT,
		thresholds,
		results,
		failures,
	};

	for (const result of results) {
		const threshold = thresholds[result.name];
		const marker = failures.includes(result) ? 'FAIL' : 'OK';
		console.log(`${marker} ${result.name}: ${result.durationMs}ms <= ${threshold}ms`);
	}

	if (args.json) writeFileSync(resolve(ROOT, args.json), `${JSON.stringify(report, null, 2)}\n`);

	if (STRICT && failures.length > 0) {
		console.error(`Performance gate failed: ${failures.map(failure => failure.name).join(', ')}`);
		process.exit(1);
	}
	if (!STRICT && failures.length > 0) {
		console.warn(
			`Performance warnings (non-strict local run): ${failures.map(failure => failure.name).join(', ')}`,
		);
	}
}

main().catch(error => {
	console.error(error);
	process.exit(1);
});
